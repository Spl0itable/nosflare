import { schnorr } from "@noble/curves/secp256k1.js";
import { NostrEvent } from './types';

const HEX_64 = /^[a-f0-9]{64}$/;
const HEX_128 = /^[a-f0-9]{128}$/;
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const ZAP_PROVIDER_CACHE_TTL = 10 * 60 * 1000;

// Recipient pubkey -> key its Lightning provider signs zap receipts with
const zapProviderCache = new Map<string, { nostrPubkey: string; expires: number }>();

export function isHexPubkey(value: unknown): boolean {
  return typeof value === 'string' && HEX_64.test(value);
}

export function hexToBytes(hexString: string): Uint8Array {
  if (hexString.length % 2 !== 0 || !/^[a-f0-9]*$/.test(hexString)) throw new Error("Invalid hex string");
  const bytes = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hexString.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

// NIP-01: strict field types and lowercase hex
export function isWellFormedEvent(event: any): boolean {
  return !!event && typeof event === 'object' &&
    typeof event.id === 'string' && HEX_64.test(event.id) &&
    typeof event.pubkey === 'string' && HEX_64.test(event.pubkey) &&
    typeof event.sig === 'string' && HEX_128.test(event.sig) &&
    Number.isSafeInteger(event.created_at) && event.created_at >= 0 &&
    Number.isInteger(event.kind) && event.kind >= 0 && event.kind <= 65535 &&
    typeof event.content === 'string' &&
    Array.isArray(event.tags) &&
    event.tags.every((tag: any) => Array.isArray(tag) && tag.every((value: any) => typeof value === 'string'));
}

// Checks that the id is the hash of the event and that the signature covers it
export async function verifyEventSignature(event: NostrEvent): Promise<boolean> {
  try {
    if (!isWellFormedEvent(event)) return false;
    const serialized = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized)));
    if (bytesToHex(hash) !== event.id) return false;
    return schnorr.verify(hexToBytes(event.sig), hash, hexToBytes(event.pubkey));
  } catch (error) {
    console.error("Error verifying event signature:", error);
    return false;
  }
}

// Queries several relays at once. Ends when onEvent returns true, when every relay
// is done (EOSE, unless live is set), or at the timeout. Events are NOT verified here.
export function queryRelays(
  relays: string[],
  filter: Record<string, any>,
  options: { timeoutMs: number; live?: boolean },
  onEvent: (event: NostrEvent) => Promise<boolean>
): Promise<void> {
  return new Promise<void>((resolve) => {
    const sockets: WebSocket[] = [];
    let pending = relays.length;
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      for (const socket of sockets) {
        try { socket.close(); } catch { /* already closed */ }
      }
      resolve();
    };
    const timer = setTimeout(finish, options.timeoutMs);

    for (const url of relays) {
      let done = false;
      let queue: Promise<void> = Promise.resolve();
      const relayDone = () => {
        if (done) return;
        done = true;
        if (--pending === 0) finish();
      };

      try {
        const ws = new WebSocket(url);
        sockets.push(ws);
        ws.addEventListener('open', () => {
          ws.send(JSON.stringify(["REQ", "nosflare", filter]));
        });
        ws.addEventListener('message', (message: any) => {
          queue = queue.then(async () => {
            if (finished || typeof message.data !== 'string') return;
            const [type, , payload] = JSON.parse(message.data);
            if (type === 'EVENT') {
              if (await onEvent(payload)) finish();
            } else if (type === 'CLOSED' || (type === 'EOSE' && !options.live)) {
              relayDone();
            }
          }).catch(error => console.error(`Error handling message from ${url}:`, error));
        });
        ws.addEventListener('close', () => { queue.then(relayDone); });
        ws.addEventListener('error', () => { queue.then(relayDone); });
      } catch (error) {
        console.error(`Could not connect to ${url}:`, error);
        relayDone();
      }
    }
  });
}

// Latest kind 0 for a pubkey, with its signature verified
export async function fetchProfileFromRelays(pubkey: string, relays: string[]): Promise<NostrEvent | null> {
  const found: { profile?: NostrEvent } = {};
  await queryRelays(relays, { kinds: [0], authors: [pubkey], limit: 1 }, { timeoutMs: 5000 }, async event => {
    if (event?.kind === 0 && event.pubkey === pubkey &&
      (!found.profile || event.created_at > found.profile.created_at) &&
      await verifyEventSignature(event)) {
      found.profile = event;
    }
    return false;
  });
  return found.profile ?? null;
}

function bech32ToBytes(value: string, prefix: string): Uint8Array | null {
  const text = value.trim().toLowerCase();
  const separator = text.lastIndexOf('1');
  if (separator < 1 || text.slice(0, separator) !== prefix) return null;

  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text.slice(separator + 1, -6)) {
    const index = BECH32_CHARSET.indexOf(char);
    if (index < 0) return null;
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
      buffer &= (1 << bits) - 1;
    }
  }
  return new Uint8Array(bytes);
}

// Amount of a mainnet bolt11 invoice in millisats, or null if it has none
function invoiceMsats(invoice: string): number | null {
  const match = invoice.slice(0, Math.max(0, invoice.lastIndexOf('1'))).match(/^lnbc(\d+)([munp])$/);
  if (!match) return null;
  const amount = Number(match[1]);
  switch (match[2]) {
    case 'm': return amount * 1e8;
    case 'u': return amount * 1e5;
    case 'n': return amount * 100;
    default: return amount / 10;
  }
}

// NIP-57: the only key allowed to sign zap receipts for this recipient
async function getZapProviderPubkey(recipient: string, relays: string[]): Promise<string | null> {
  const cached = zapProviderCache.get(recipient);
  if (cached && cached.expires > Date.now()) return cached.nostrPubkey;

  const profile = await fetchProfileFromRelays(recipient, relays);
  if (!profile) return null;
  const metadata = JSON.parse(profile.content);

  let lnurl: string | null = null;
  if (typeof metadata.lud16 === 'string' && /^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(metadata.lud16.trim())) {
    const [name, domain] = metadata.lud16.trim().split('@');
    lnurl = `https://${domain}/.well-known/lnurlp/${encodeURIComponent(name)}`;
  } else if (typeof metadata.lud06 === 'string') {
    const bytes = bech32ToBytes(metadata.lud06, 'lnurl');
    lnurl = bytes ? new TextDecoder().decode(bytes) : null;
  }
  if (!lnurl || !lnurl.startsWith('https://')) return null;

  const response = await fetch(lnurl, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) return null;
  const info = await response.json() as any;
  if (info?.allowsNostr !== true || !isHexPubkey(info.nostrPubkey)) return null;

  zapProviderCache.set(recipient, { nostrPubkey: info.nostrPubkey, expires: Date.now() + ZAP_PROVIDER_CACHE_TTL });
  return info.nostrPubkey;
}

function firstTagValue(event: NostrEvent, name: string): string | undefined {
  return event.tags.find(tag => tag[0] === name)?.[1];
}

// Returns the paid invoice if the receipt proves this exact payment, otherwise null
async function verifyZapReceipt(
  receipt: NostrEvent,
  expected: { provider: string; recipient: string; payer: string; amountMsats: number; since: number }
): Promise<string | null> {
  if (!isWellFormedEvent(receipt) || receipt.kind !== 9735 || receipt.pubkey !== expected.provider ||
    receipt.created_at < expected.since || firstTagValue(receipt, 'p') !== expected.recipient) {
    return null;
  }

  const invoice = (firstTagValue(receipt, 'bolt11') || '').toLowerCase();
  if (invoiceMsats(invoice) !== expected.amountMsats) return null;

  let request: NostrEvent;
  try {
    request = JSON.parse(firstTagValue(receipt, 'description') || '');
  } catch {
    return null;
  }
  if (!isWellFormedEvent(request) || request.kind !== 9734 || request.pubkey !== expected.payer ||
    firstTagValue(request, 'p') !== expected.recipient) {
    return null;
  }

  return await verifyEventSignature(receipt) && await verifyEventSignature(request) ? invoice : null;
}

// Looks for a NIP-57 receipt proving that payer zapped npub exactly amountSats.
// Keeps listening until the timeout, since the receipt can arrive after the request.
// onInvoice decides whether the payment is accepted (e.g. not used before).
export async function findZapPayment(options: {
  npub: string;
  payer: string;
  amountSats: number;
  relays: string[];
  maxAgeSeconds: number;
  onInvoice: (invoice: string) => Promise<boolean>;
}): Promise<boolean> {
  const recipientBytes = bech32ToBytes(options.npub, 'npub');
  if (!recipientBytes || recipientBytes.length !== 32) {
    console.error('Cannot verify payment: the configured npub is invalid');
    return false;
  }
  const recipient = bytesToHex(recipientBytes);

  const provider = await getZapProviderPubkey(recipient, options.relays);
  if (!provider) {
    console.error('Cannot verify payment: the recipient has no Lightning address that supports Nostr zaps');
    return false;
  }

  const since = Math.floor(Date.now() / 1000) - options.maxAgeSeconds;
  const expected = { provider, recipient, payer: options.payer, amountMsats: options.amountSats * 1000, since };
  let accepted = false;
  await queryRelays(
    options.relays,
    { kinds: [9735], '#p': [recipient], since, limit: 500 },
    { timeoutMs: 15000, live: true },
    async receipt => {
      if (accepted) return true;
      const invoice = await verifyZapReceipt(receipt, expected);
      if (invoice && !accepted && await options.onInvoice(invoice)) accepted = true;
      return accepted;
    }
  );
  return accepted;
}
