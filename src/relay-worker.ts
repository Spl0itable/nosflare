import { schnorr } from "@noble/curves/secp256k1.js";
import {
  ArchiveShard,
  Env,
  NostrEvent,
  NostrMessage,
  Nip05Response,
  PendingEvent,
  QueryFilter,
  RateLimiter,
  SaveStatus,
  StoredEvent,
  isReplaceableKind,
  isAddressableKind
} from './types';
import * as config from './config';

// Import config values
const {
  relayInfo,
  PAY_TO_RELAY_ENABLED,
  RELAY_ACCESS_PRICE_SATS,
  relayNpub,
  nip05Users,
  enableAntiSpam,
  enableGlobalDuplicateCheck,
  antiSpamKinds,
  checkValidNip05,
  blockedNip05Domains,
  allowedNip05Domains,
  zapRelays,
  DB_PRUNING_ENABLED,
  DB_ARCHIVE_ENABLED,
  DB_SIZE_THRESHOLD_GB,
  DB_PRUNE_BATCH_SIZE,
  DB_PRUNE_TARGET_GB,
  ARCHIVE_SHARD_SIZE_GB,
  pruneProtectedKinds,
  MAX_OVERFLOW_SHARDS,
  LIMITS,
} = config;

const GIGABYTE = 1024 * 1024 * 1024;
const HEX_64 = /^[0-9a-f]{64}$/;
const HEX_128 = /^[0-9a-f]{128}$/;
const UNSTORABLE_TEXT = /\0|[\ud800-\udfff]/u;
const INDEXED_TAGS = ['p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u'];
const TAG_SELECTIVITY = ['e', 'a', 'd', 'p', 'r', 'u', 't', 's', 'L'];
const MAX_TAG_VALUE_LENGTH = 1024;
const MAX_TAG_CANDIDATES = 10000;
const MAX_RESULT_BYTES = 8 * 1024 * 1024;
const SCHEMA_REVISION = '2';
const INVOICE_LIFETIME_SECONDS = 7 * 86400;

const encoder = new TextEncoder();
const unixTime = () => Math.floor(Date.now() / 1000);
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const quoteList = (values: readonly string[]) => values.map(value => `'${value}'`).join(', ');

const ARCHIVE_TABLES = [
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    pubkey TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    kind INTEGER NOT NULL,
    tags TEXT NOT NULL,
    content TEXT NOT NULL,
    sig TEXT NOT NULL,
    tag_d TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    event_id TEXT NOT NULL,
    tag_name TEXT NOT NULL,
    tag_value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS event_tags_cache_multi (
    event_id TEXT NOT NULL,
    pubkey TEXT NOT NULL,
    kind INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    tag_type TEXT NOT NULL,
    tag_value TEXT NOT NULL,
    PRIMARY KEY (event_id, tag_type, tag_value)
  )`
];

const DATABASE_TABLES = [
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    pubkey TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    kind INTEGER NOT NULL,
    tags TEXT NOT NULL,
    content TEXT NOT NULL,
    sig TEXT NOT NULL,
    created_timestamp INTEGER DEFAULT (strftime('%s', 'now')),
    tag_p TEXT,
    tag_e TEXT,
    tag_a TEXT,
    tag_t TEXT,
    tag_d TEXT,
    tag_r TEXT,
    tag_L TEXT,
    tag_s TEXT,
    tag_u TEXT,
    reply_to_event_id TEXT,
    root_event_id TEXT,
    content_preview TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    event_id TEXT NOT NULL,
    tag_name TEXT NOT NULL,
    tag_value TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS event_tags_cache_multi (
    event_id TEXT NOT NULL,
    pubkey TEXT NOT NULL,
    kind INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    tag_type TEXT NOT NULL CHECK(tag_type IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u')),
    tag_value TEXT NOT NULL,
    PRIMARY KEY (event_id, tag_type, tag_value)
  )`,
  `CREATE TABLE IF NOT EXISTS paid_pubkeys (
    pubkey TEXT PRIMARY KEY,
    paid_at INTEGER NOT NULL,
    amount_sats INTEGER,
    created_timestamp INTEGER DEFAULT (strftime('%s', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS payment_invoices (
    invoice TEXT PRIMARY KEY,
    pubkey TEXT NOT NULL,
    verify_url TEXT,
    created_at INTEGER NOT NULL,
    checked_at INTEGER NOT NULL DEFAULT 0,
    paid_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payment_invoices_pubkey ON payment_invoices(pubkey, created_at)`,
  `CREATE TABLE IF NOT EXISTS content_hashes (
    hash TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    pubkey TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
  )`
];

const EVENT_INDEXES = [
  `CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_kind_created_at ON events(kind, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_pubkey_created_at ON events(pubkey, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_pubkey_kind_created_at ON events(pubkey, kind, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_tags_name_value_event ON tags(tag_name, tag_value, event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_tags_event_id ON tags(event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cache_multi_type_value_time ON event_tags_cache_multi(tag_type, tag_value, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_cache_multi_kind_type_value ON event_tags_cache_multi(kind, tag_type, tag_value, created_at DESC)`
];

const ADDRESS_INDEX = `CREATE INDEX IF NOT EXISTS idx_events_address ON events(pubkey, kind, tag_d) WHERE kind >= 30000 AND kind < 40000`;
const CONTENT_HASH_INDEX = `CREATE INDEX IF NOT EXISTS idx_content_hashes_event_id ON content_hashes(event_id)`;

export const ARCHIVE_SCHEMA = [...ARCHIVE_TABLES, ...EVENT_INDEXES, ADDRESS_INDEX];

const OBSOLETE_TABLES = ['event_tags_cache', 'mv_follow_graph', 'mv_recent_notes', 'mv_timeline_cache'];
const OBSOLETE_INDEXES = [
  'idx_events_pubkey',
  'idx_events_kind',
  'idx_events_created_at_kind',
  'idx_events_authors_kinds',
  'idx_events_tag_p_created_at',
  'idx_events_tag_e_created_at',
  'idx_events_tag_a_created_at',
  'idx_events_tag_t_created_at',
  'idx_events_tag_d_created_at',
  'idx_events_tag_r_created_at',
  'idx_events_tag_L_created_at',
  'idx_events_tag_s_created_at',
  'idx_events_tag_u_created_at',
  'idx_events_kind_tag_p',
  'idx_events_kind_tag_e',
  'idx_events_kind_tag_a',
  'idx_events_kind_tag_t',
  'idx_events_kind_tag_L',
  'idx_events_kind_tag_s',
  'idx_events_reply_to',
  'idx_events_root_thread',
  'idx_events_kind_created_at_covering',
  'idx_events_pubkey_kind_created_at_covering',
  'idx_events_created_at_covering',
  'idx_events_kind_pubkey_created_at_covering',
  'idx_tags_name_value',
  'idx_tags_value',
  'idx_tags_name_value_event_created',
  'idx_cache_multi_event_id',
  'idx_cache_multi_type_value_event',
  'idx_content_hashes_pubkey',
  'idx_content_hashes_created_at',
  'idx_content_hashes_pubkey_created',
];

let databaseReady: Promise<void> | null = null;
let databaseRetryAt = 0;

export function ensureDatabase(env: Env): Promise<void> {
  if (!databaseReady || databaseRetryAt <= Date.now()) {
    databaseRetryAt = Date.now() + 60000;
    databaseReady = initializeDatabase(env.RELAY_DATABASE).then(() => {
      databaseReady = Promise.resolve();
      databaseRetryAt = Infinity;
    }, error => {
      databaseRetryAt = Date.now() + 30000;
      throw error;
    });
  }
  if (databaseRetryAt === Infinity) return databaseReady;
  return Promise.race([databaseReady, delay(60000).then(() => { throw new Error('Database initialization timed out'); })]);
}

async function readSetting(session: D1DatabaseSession, key: string): Promise<string | null> {
  const row = await session.prepare('SELECT value FROM system_config WHERE key = ?').bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

async function writeSetting(session: D1DatabaseSession, key: string, value: string): Promise<void> {
  await session.prepare('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)').bind(key, value).run();
}

async function claimTask(session: D1DatabaseSession, key: string, intervalSeconds: number): Promise<boolean> {
  const now = unixTime();
  const row = await session.prepare(`
    INSERT INTO system_config (key, value) VALUES (?1, ?2)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
    WHERE CAST(system_config.value AS INTEGER) <= ?3
    RETURNING key
  `).bind(key, String(now), now - intervalSeconds).first();
  return row !== null;
}

// Database initialization
async function initializeDatabase(db: D1Database): Promise<void> {
  const marker = await readSetting(db.withSession('first-unconstrained'), 'relay_schema').catch(() => null);
  if (marker === SCHEMA_REVISION) return;

  const session = db.withSession('first-primary');
  await session.prepare(`
    CREATE TABLE IF NOT EXISTS system_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `).run();

  for (let attempt = 0; !(await claimTask(session, 'schema_lock', 120)); attempt++) {
    if (await readSetting(session, 'relay_schema') === SCHEMA_REVISION) return;
    if (attempt >= 20) throw new Error('Database initialization is still running');
    await delay(500);
  }
  if (await readSetting(session, 'relay_schema') === SCHEMA_REVISION) return;

  try {
    await session.batch(DATABASE_TABLES.map(sql => session.prepare(sql)));
    const columns = await session.prepare('SELECT name FROM pragma_table_info(?)').bind('events').all<{ name: string }>();
    if (!columns.results.some(column => column.name === 'tag_d')) {
      await session.prepare('ALTER TABLE events ADD COLUMN tag_d TEXT').run();
    }
    for (const sql of [...EVENT_INDEXES, CONTENT_HASH_INDEX]) await session.prepare(sql).run();
    for (const sql of [...OBSOLETE_TABLES.map(name => `DROP TABLE IF EXISTS ${name}`), ...OBSOLETE_INDEXES.map(name => `DROP INDEX IF EXISTS ${name}`)]) {
      await session.prepare(sql).run().catch(error => console.error(`${sql} failed:`, error));
    }

    for (let changes = 1; changes > 0;) {
      const result = await session.prepare(`
        UPDATE events SET tag_d = COALESCE((SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'd' LIMIT 1), '')
        WHERE rowid IN (SELECT rowid FROM events INDEXED BY idx_events_kind_created_at WHERE kind >= 30000 AND kind < 40000 AND tag_d IS NULL LIMIT 5000)
      `).run();
      changes = result.meta.changes;
    }
    await backfillIndexedTags(session);

    await session.batch([
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('cleanup_v1', '1'), ('db_initialized', '1'), ('schema_version', '6')`),
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('relay_schema', ?)`).bind(SCHEMA_REVISION),
    ]);
    await session.prepare(ADDRESS_INDEX).run().catch(error => console.error('Address index creation failed:', error));
    await session.prepare('PRAGMA optimize').run().catch(() => undefined);
  } finally {
    await session.prepare(`DELETE FROM system_config WHERE key = 'schema_lock'`).run().catch(() => undefined);
  }
}

async function backfillIndexedTags(session: D1DatabaseSession): Promise<void> {
  const progress = await readSetting(session, 'tag_backfill');
  if (progress === null) {
    const indexed = await session.prepare('SELECT 1 FROM event_tags_cache_multi LIMIT 1').first();
    if (indexed) return;
  }
  const last = await session.prepare('SELECT MAX(rowid) AS id FROM tags').first<{ id: number | null }>();
  const step = 20000;
  for (let start = Number(progress ?? 0); start < (last?.id ?? 0); start += step) {
    await session.batch([
      session.prepare(`
        INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
        SELECT e.id, e.pubkey, e.kind, e.created_at, t.tag_name, t.tag_value
        FROM tags t CROSS JOIN events e ON e.id = t.event_id
        WHERE t.rowid > ? AND t.rowid <= ? AND t.tag_name IN (${quoteList(INDEXED_TAGS)}) AND LENGTH(t.tag_value) <= ${MAX_TAG_VALUE_LENGTH}
      `).bind(start, start + step),
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('tag_backfill', ?)`).bind(String(start + step)),
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('schema_lock', ?)`).bind(String(unixTime())),
    ]);
  }
  await session.prepare(`DELETE FROM system_config WHERE key = 'tag_backfill'`).run();
}

// Event verification
export function parseEvent(value: any): NostrEvent | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'invalid: event object required';
  const { id, pubkey, created_at, kind, tags, content, sig } = value;
  if (typeof id !== 'string' || !HEX_64.test(id)) return 'invalid: id must be 64 lowercase hex characters';
  if (typeof pubkey !== 'string' || !HEX_64.test(pubkey)) return 'invalid: pubkey must be 64 lowercase hex characters';
  if (typeof sig !== 'string' || !HEX_128.test(sig)) return 'invalid: sig must be 128 lowercase hex characters';
  if (!Number.isSafeInteger(created_at) || created_at < 0) return 'invalid: created_at must be a unix timestamp in seconds';
  if (!Number.isInteger(kind) || kind < 0 || kind > 65535) return 'invalid: kind must be an integer between 0 and 65535';
  if (typeof content !== 'string') return 'invalid: content must be a string';
  if (!Array.isArray(tags)) return 'invalid: tags must be an array';
  if (tags.length > LIMITS.eventTags) return `invalid: too many tags (max ${LIMITS.eventTags})`;
  if (content.length > LIMITS.contentLength) return `invalid: content is too long (max ${LIMITS.contentLength})`;
  if (UNSTORABLE_TEXT.test(content)) return 'invalid: content contains unsupported characters';
  for (const tag of tags) {
    if (!Array.isArray(tag)) return 'invalid: tags must be arrays of strings';
    for (const item of tag) {
      if (typeof item !== 'string') return 'invalid: tags must be arrays of strings';
      if (UNSTORABLE_TEXT.test(item)) return 'invalid: tags contain unsupported characters';
    }
  }
  return { id, pubkey, created_at, kind, tags, content, sig };
}

export async function verifyEvent(event: NostrEvent): Promise<boolean> {
  const serialized = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(serialized)));
  if (bytesToHex(digest) !== event.id) return false;
  try {
    return schnorr.verify(hexToBytes(event.sig), digest, hexToBytes(event.pubkey));
  } catch {
    return false;
  }
}

export function countLeadingZeroBits(id: string): number {
  let bits = 0;
  for (const digit of id) {
    const value = parseInt(digit, 16);
    bits += value === 0 ? 4 : Math.clz32(value) - 28;
    if (value !== 0) break;
  }
  return bits;
}

function hexToBytes(hexString: string): Uint8Array {
  const bytes = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hexString.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

// Content hashing for anti-spam
export async function hashContent(event: NostrEvent): Promise<string | undefined> {
  if (!enableAntiSpam || !antiSpamKinds.has(event.kind)) return undefined;
  const contentToHash = enableGlobalDuplicateCheck
    ? JSON.stringify({ kind: event.kind, tags: event.tags, content: event.content })
    : JSON.stringify({ pubkey: event.pubkey, kind: event.kind, tags: event.tags, content: event.content });
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(contentToHash))));
}

// Payment handling
export async function hasPaidForRelay(pubkeys: string[], env: Env): Promise<Set<string>> {
  const session = env.RELAY_DATABASE.withSession('first-unconstrained');
  const result = await session.prepare(
    "SELECT pubkey FROM paid_pubkeys WHERE pubkey IN (SELECT value FROM json_each(?))"
  ).bind(JSON.stringify(pubkeys)).all<{ pubkey: string }>();
  return new Set(result.results.map(row => row.pubkey));
}

async function savePaidPubkey(pubkey: string, amountSats: number, env: Env): Promise<void> {
  const session = env.RELAY_DATABASE.withSession('first-primary');
  await session.prepare(`
    INSERT INTO paid_pubkeys (pubkey, paid_at, amount_sats)
    VALUES (?, ?, ?)
    ON CONFLICT(pubkey) DO UPDATE SET
      paid_at = excluded.paid_at,
      amount_sats = excluded.amount_sats
  `).bind(pubkey, unixTime(), amountSats).run();
}

const BECH32_ALPHABET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function decodeBech32(value: string, prefix: string): Uint8Array | null {
  const text = value.trim().toLowerCase();
  if (!text.startsWith(`${prefix}1`)) return null;
  const words = Array.from(text.slice(prefix.length + 1), char => BECH32_ALPHABET.indexOf(char));
  if (words.length < 7 || words.includes(-1)) return null;

  const expanded = [...Array.from(prefix, char => char.charCodeAt(0) >> 5), 0, ...Array.from(prefix, char => char.charCodeAt(0) & 31), ...words];
  let checksum = 1;
  for (const word of expanded) {
    const top = checksum >>> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ word;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((generator, i) => {
      if ((top >> i) & 1) checksum ^= generator;
    });
  }
  if (checksum !== 1) return null;

  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const word of words.slice(0, -6)) {
    buffer = ((buffer << 5) | word) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function operatorPubkey(): string {
  const decoded = decodeBech32(relayNpub, 'npub');
  return decoded?.length === 32 ? bytesToHex(decoded) : relayInfo.pubkey;
}

function invoiceMillisats(invoice: string): number {
  const match = /^ln(?:bcrt|bc|tbs|tb)(\d+)([munp]?)1/.exec(invoice.toLowerCase());
  if (!match) return 0;
  const unit = { '': 1e11, m: 1e8, u: 1e5, n: 100, p: 0.1 }[match[2]] ?? 0;
  return Math.floor(Number(match[1]) * unit);
}

async function fetchFromRelays(relays: string[], filters: object[], timeoutMs = 4000): Promise<NostrEvent[]> {
  const found = new Map<string, NostrEvent>();
  await Promise.all(relays.map(relay => new Promise<void>(resolve => {
    let socket: WebSocket;
    const finish = () => {
      clearTimeout(timer);
      try { socket?.close(); } catch { }
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    try {
      socket = new WebSocket(relay);
    } catch {
      return finish();
    }
    socket.addEventListener('open', () => socket.send(JSON.stringify(['REQ', 'lookup', ...filters])));
    socket.addEventListener('message', message => {
      try {
        const data = JSON.parse(String(message.data)) as NostrMessage;
        if (data[0] === 'EOSE' || data[0] === 'CLOSED') return finish();
        if (data[0] !== 'EVENT' || found.size >= 2000) return;
        const event = parseEvent(data[2]);
        if (typeof event !== 'string') found.set(`${event.id}:${event.sig}`, event);
      } catch { }
    });
    socket.addEventListener('error', finish);
    socket.addEventListener('close', finish);
  })));
  return Array.from(found.values());
}

// Fetch kind 0 event for pubkey
async function fetchProfile(pubkey: string, relays: string[], env: Env): Promise<Record<string, any> | null> {
  const filter: QueryFilter = { kinds: [0], authors: [pubkey], tags: [], limit: 1 };
  const [[local]] = await queryDatabase([[filter]], env).then(results => results[0].events);
  const candidates = local ? [JSON.parse(local.json) as NostrEvent] : await fetchFromRelays(relays, [{ kinds: [0], authors: [pubkey], limit: 1 }]);
  candidates.sort((a, b) => b.created_at - a.created_at);
  for (const event of candidates) {
    if (event.kind !== 0 || event.pubkey !== pubkey || !(await verifyEvent(event))) continue;
    try {
      const profile = JSON.parse(event.content);
      return typeof profile === 'object' ? profile : null;
    } catch {
      return null;
    }
  }
  return null;
}

const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

function parseInternetIdentifier(value: unknown): { name: string; domain: string } | null {
  if (typeof value !== 'string') return null;
  const parts = value.trim().toLowerCase().split('@');
  if (parts.length > 2) return null;
  const [name, domain] = parts.length === 2 ? parts : ['_', parts[0]];
  return /^[a-z0-9._+-]{1,64}$/.test(name) && DOMAIN.test(domain) ? { name, domain } : null;
}

async function fetchJson(url: string, redirect: 'manual' | 'follow' = 'manual', maxBytes = 1024 * 1024): Promise<any> {
  const response = await fetch(url, { redirect, signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
  if (!response.ok || !response.body || Number(response.headers.get('Content-Length') ?? 0) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let text = '';
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

interface ZapProvider {
  callback: string;
  pubkey: string;
}

let zapProvider: { details: ZapProvider; expires: number } | null = null;

async function getZapProvider(env: Env): Promise<ZapProvider> {
  if (zapProvider && zapProvider.expires > Date.now()) return zapProvider.details;
  const profile = await fetchProfile(operatorPubkey(), zapRelays, env);
  const address = parseInternetIdentifier(profile?.lud16);
  const lnurl = typeof profile?.lud06 === 'string' ? decodeBech32(profile.lud06, 'lnurl') : null;
  const url = address
    ? `https://${address.domain}/.well-known/lnurlp/${encodeURIComponent(address.name)}`
    : lnurl ? new TextDecoder().decode(lnurl) : '';
  const provider = url.startsWith('https://') ? await fetchJson(url, 'follow') : null;
  if (!provider?.allowsNostr || !HEX_64.test(String(provider.nostrPubkey)) || !String(provider.callback).startsWith('https://')) {
    throw new Error('Zap provider for the relay operator could not be resolved');
  }
  zapProvider = { details: { callback: provider.callback, pubkey: provider.nostrPubkey }, expires: Date.now() + 600000 };
  return zapProvider.details;
}

const tagValues = (event: NostrEvent, name: string) => event.tags.filter(tag => tag[0] === name).map(tag => tag[1]);

async function parseZapRequest(value: string | null, millisats: number): Promise<NostrEvent | null> {
  if (!value || value.length > 8192) return null;
  let event: NostrEvent | string;
  try {
    event = parseEvent(JSON.parse(value));
  } catch {
    return null;
  }
  if (typeof event === 'string' || event.kind !== 9734 || Math.abs(event.created_at - unixTime()) > 600) return null;
  if (tagValues(event, 'p').join() !== operatorPubkey() || tagValues(event, 'amount').join() !== String(millisats)) return null;
  return await verifyEvent(event) ? event : null;
}

async function createInvoice(url: URL, env: Env): Promise<string | null> {
  const millisats = RELAY_ACCESS_PRICE_SATS * 1000;
  const zapRequest = await parseZapRequest(url.searchParams.get('nostr'), millisats);
  if (!zapRequest) return null;

  await ensureDatabase(env);
  const provider = await getZapProvider(env);
  const callback = new URL(provider.callback);
  callback.searchParams.set('amount', String(millisats));
  callback.searchParams.set('nostr', JSON.stringify(zapRequest));
  const result = await fetchJson(callback.href, 'follow');
  const invoice = typeof result?.pr === 'string' ? result.pr.toLowerCase() : '';
  if (invoiceMillisats(invoice) !== millisats) throw new Error('Zap provider returned an unusable invoice');

  const verifyUrl = typeof result.verify === 'string' && result.verify.startsWith('https://') ? result.verify : null;
  const session = env.RELAY_DATABASE.withSession('first-primary');
  await session.batch([
    session.prepare('DELETE FROM payment_invoices WHERE created_at < ?').bind(unixTime() - INVOICE_LIFETIME_SECONDS),
    session.prepare('INSERT INTO payment_invoices (invoice, pubkey, verify_url, created_at) VALUES (?, ?, ?, ?)')
      .bind(invoice, zapRequest.pubkey, verifyUrl, unixTime()),
  ]);
  return invoice;
}

interface PendingInvoice {
  invoice: string;
  verify_url: string | null;
  created_at: number;
}

async function findPaidInvoice(pubkey: string, pending: PendingInvoice[], env: Env): Promise<string | undefined> {
  const settled = await Promise.all(pending.map(async ({ invoice, verify_url }) => {
    const status = verify_url ? await fetchJson(verify_url, 'follow').catch(() => null) : null;
    return status?.settled === true && String(status.pr ?? invoice).toLowerCase() === invoice;
  }));
  const index = settled.indexOf(true);
  if (index >= 0) return pending[index].invoice;

  const provider = await getZapProvider(env);
  const filter = {
    kinds: [9735],
    authors: [provider.pubkey],
    '#p': [operatorPubkey()],
    since: Math.min(...pending.map(row => row.created_at)) - 60,
  };
  const invoices = new Set(pending.map(row => row.invoice));
  for (const receipt of await fetchFromRelays(zapRelays, [{ ...filter, '#P': [pubkey], limit: 100 }, { ...filter, limit: 500 }])) {
    const invoice = tagValues(receipt, 'bolt11')[0]?.toLowerCase();
    if (receipt.kind !== 9735 || receipt.pubkey !== provider.pubkey || !invoices.has(invoice)) continue;
    if (await verifyEvent(receipt)) return invoice;
  }
}

const paymentLimiters = new Map<string, RateLimiter>();

function canRequestPayment(request: Request): boolean {
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  if (paymentLimiters.size >= 10000) paymentLimiters.clear();
  let limiter = paymentLimiters.get(ip);
  if (!limiter) paymentLimiters.set(ip, limiter = new RateLimiter(10 / 60000, 10));
  return limiter.removeToken();
}

async function confirmPayment(pubkey: string, env: Env): Promise<boolean> {
  if ((await hasPaidForRelay([pubkey], env)).has(pubkey)) return true;
  const session = env.RELAY_DATABASE.withSession('first-primary');
  const now = unixTime();
  const pending = await session.prepare(`
    UPDATE payment_invoices SET checked_at = ?1
    WHERE invoice IN (
      SELECT invoice FROM payment_invoices
      WHERE pubkey = ?2 AND paid_at IS NULL AND created_at > ?3 AND checked_at <= ?1 - 3
      ORDER BY created_at DESC LIMIT 20
    )
    RETURNING invoice, verify_url, created_at
  `).bind(now, pubkey, now - INVOICE_LIFETIME_SECONDS).all<PendingInvoice>();
  if (pending.results.length === 0) return false;

  const invoice = await findPaidInvoice(pubkey, pending.results, env);
  if (!invoice) return false;
  await savePaidPubkey(pubkey, invoiceMillisats(invoice) / 1000, env);
  await session.prepare('UPDATE payment_invoices SET paid_at = ? WHERE invoice = ?').bind(now, invoice).run();
  return true;
}

// NIP-05 validation
const nip05Results = new Map<string, { valid: boolean; expires: number }>();

export async function hasValidNip05(event: NostrEvent, env: Env): Promise<boolean> {
  if (!checkValidNip05 || event.kind === 1059 || event.kind === 0) return true;
  const cached = nip05Results.get(event.pubkey);
  if (cached && cached.expires > Date.now()) return cached.valid;
  const valid = await validateNip05(event.pubkey, env).catch(() => false);
  if (nip05Results.size >= 10000) nip05Results.clear();
  nip05Results.set(event.pubkey, { valid, expires: Date.now() + (valid ? 3600000 : 60000) });
  return valid;
}

async function validateNip05(pubkey: string, env: Env): Promise<boolean> {
  const profile = await fetchProfile(pubkey, ['wss://relay.primal.net'], env);
  const address = parseInternetIdentifier(profile?.nip05);
  if (!address || blockedNip05Domains.has(address.domain)) return false;
  if (allowedNip05Domains.size > 0 && !allowedNip05Domains.has(address.domain)) return false;
  const data = await fetchJson(`https://${address.domain}/.well-known/nostr.json?name=${encodeURIComponent(address.name)}`) as Nip05Response | null;
  return findName(data?.names, address.name) === pubkey;
}

function findName(names: Record<string, string> | undefined, name: string): string | undefined {
  return Object.entries(names ?? {}).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
}

const MAX_FILTER_IDS = 5000;

export function parseFilters(values: unknown[]): QueryFilter[] | string {
  if (values.length === 0) return 'invalid: at least one filter required';
  if (values.length > LIMITS.filtersPerRequest) return `invalid: too many filters (max ${LIMITS.filtersPerRequest})`;
  const filters: QueryFilter[] = [];
  for (const value of values) {
    const filter = parseFilter(value);
    if (typeof filter === 'string') return filter;
    if (filter) filters.push(filter);
  }
  return filters;
}

function parseFilter(value: any): QueryFilter | null | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'invalid: filter must be an object';
  const filter: QueryFilter = { tags: [], limit: LIMITS.queryLimit };
  let empty = false;

  for (const key of ['ids', 'authors', 'kinds'] as const) {
    const list = value[key];
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list)) return `invalid: ${key} must be an array`;
    const valid = key === 'kinds'
      ? list.every(item => Number.isInteger(item) && item >= 0 && item <= 65535)
      : list.every(item => typeof item === 'string' && HEX_64.test(item));
    if (!valid) return `invalid: ${key} must contain only ${key === 'kinds' ? 'integers between 0 and 65535' : '64 character lowercase hex strings'}`;
    if (key === 'ids' && list.length > MAX_FILTER_IDS) return `invalid: too many event IDs (max ${MAX_FILTER_IDS})`;
    empty ||= list.length === 0;
    (filter as any)[key] = Array.from(new Set(list)).sort();
  }

  for (const key of ['since', 'until', 'limit'] as const) {
    const number = value[key];
    if (number === undefined || number === null) continue;
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) return `invalid: ${key} must be a non-negative integer`;
    filter[key] = key === 'limit' ? Math.min(Math.floor(number), LIMITS.queryLimit) : Math.min(Math.floor(number), Number.MAX_SAFE_INTEGER);
  }

  for (const key of Object.keys(value).sort()) {
    if (!key.startsWith('#') || value[key] === undefined || value[key] === null) continue;
    if (!/^#[a-zA-Z]$/.test(key)) return 'unsupported: only single-letter tag filters are supported';
    const list = value[key];
    if (!Array.isArray(list) || !list.every(item => typeof item === 'string')) return `invalid: ${key} must be an array of strings`;
    empty ||= list.length === 0;
    filter.tags.push([key[1], Array.from(new Set<string>(list)).sort()]);
  }

  if (value.cursor !== undefined && value.cursor !== null) {
    const match = /^(\d{1,15}):([0-9a-f]{64})$/.exec(String(value.cursor));
    if (!match) return 'invalid: cursor must be formatted as timestamp:id';
    filter.cursor = [Number(match[1]), match[2]];
  }
  if (filter.since !== undefined && filter.until !== undefined && filter.since > filter.until) empty = true;
  return empty ? null : filter;
}

export function countFilterValues(filter: QueryFilter): number {
  return 1 + (filter.ids?.length ?? 0) + (filter.authors?.length ?? 0) + (filter.kinds?.length ?? 0)
    + filter.tags.reduce((total, [, values]) => total + values.length, 0);
}

// Query builder
class SqlConditions {
  private readonly clauses: string[] = [];
  private readonly values: Array<string | number> = [];

  add(clause: string, ...values: Array<string | number>): this {
    this.clauses.push(clause);
    this.values.push(...values);
    return this;
  }

  addList(column: string, list: readonly (string | number)[] | undefined): this {
    return list ? this.add(`${column} IN (SELECT value FROM json_each(?))`, JSON.stringify(list)) : this;
  }

  get sql(): string {
    return this.clauses.length > 0 ? this.clauses.join(' AND ') : '1';
  }

  get params(): Array<string | number> {
    return this.values;
  }
}

function addTimeRange(conditions: SqlConditions, filter: QueryFilter, table: string, idColumn: string): void {
  if (filter.since !== undefined) conditions.add(`${table}.created_at >= ?`, filter.since);
  if (filter.until !== undefined) conditions.add(`${table}.created_at <= ?`, filter.until);
  if (filter.cursor) {
    const [timestamp, id] = filter.cursor;
    conditions.add(`${table}.created_at <= ? AND (${table}.created_at < ? OR ${idColumn} > ?)`, timestamp, timestamp, id);
  }
}

function addTagMatches(conditions: SqlConditions, tags: Array<[string, string[]]>, idColumn: string): void {
  for (const [name, values] of tags) {
    conditions.add(
      INDEXED_TAGS.includes(name)
        ? `EXISTS (SELECT 1 FROM event_tags_cache_multi x WHERE x.event_id = ${idColumn} AND x.tag_type = ? AND x.tag_value IN (SELECT value FROM json_each(?)))`
        : `EXISTS (SELECT 1 FROM tags x WHERE x.event_id = ${idColumn} AND x.tag_name = ? AND x.tag_value IN (SELECT value FROM json_each(?)))`,
      name,
      JSON.stringify(values)
    );
  }
}

function selectEventRows(filter: QueryFilter): { sql: string; params: Array<string | number> } {
  const { ids, authors, kinds, tags } = filter;
  const conditions = new SqlConditions();
  const tieBreak = filter.cursor ? ', e.id' : '';
  const fewAuthors = authors !== undefined && authors.length <= 10;
  const identifiers = tags.find(([name]) => name === 'd');
  const addressed = authors && kinds?.every(isAddressableKind) && identifiers && authors.length * kinds.length * identifiers[1].length <= 5000;
  const driver = ids || addressed ? undefined : TAG_SELECTIVITY
    .map(name => tags.find(tag => tag[0] === name))
    .find(tag => tag && (!fewAuthors || tag[0] === 'e' || tag[0] === 'a'));

  if (driver) {
    const index = kinds ? 'idx_cache_multi_kind_type_value' : 'idx_cache_multi_type_value_time';
    conditions.add('m.tag_type = ?', driver[0]).addList('m.tag_value', driver[1]).addList('m.kind', kinds).addList('m.pubkey', authors);
    addTimeRange(conditions, filter, 'm', 'm.event_id');
    addTagMatches(conditions, tags.filter(tag => tag !== driver), 'm.event_id');
    return {
      sql: `id IN (SELECT event_id FROM (SELECT DISTINCT m.event_id, m.created_at FROM event_tags_cache_multi m INDEXED BY ${index} WHERE ${conditions.sql} ORDER BY m.created_at DESC${filter.cursor ? ', m.event_id' : ''} LIMIT ?))`,
      params: [...conditions.params, filter.limit]
    };
  }

  let source = 'events e';
  let remaining = tags;
  if (ids) {
    conditions.addList('e.id', ids);
  } else if (addressed) {
    addTimeRange(conditions, filter, 'e', 'e.id');
    addTagMatches(conditions, tags.filter(tag => tag !== identifiers), 'e.id');
    return {
      sql: `rowid IN (SELECT e.rowid FROM json_each(?) a CROSS JOIN json_each(?) k CROSS JOIN json_each(?) d CROSS JOIN events e
        WHERE e.pubkey = a.value AND e.kind = k.value AND e.tag_d = d.value AND e.kind >= 30000 AND e.kind < 40000 AND ${conditions.sql}
        ORDER BY e.created_at DESC${tieBreak} LIMIT ?)`,
      params: [authors, kinds, identifiers[1]].map(list => JSON.stringify(list) as string | number).concat(conditions.params, filter.limit)
    };
  } else if (!fewAuthors && tags.length > 0) {
    const [name, values] = tags[0];
    conditions.add(
      `e.id IN (SELECT event_id FROM (SELECT x.event_id, x.rowid AS position FROM tags x INDEXED BY idx_tags_name_value_event WHERE x.tag_name = ? AND x.tag_value IN (SELECT value FROM json_each(?)) ORDER BY position DESC LIMIT ${MAX_TAG_CANDIDATES}))`,
      name,
      JSON.stringify(values)
    );
    remaining = tags.slice(1);
  } else if (authors) {
    source += ` INDEXED BY ${kinds ? 'idx_events_pubkey_kind_created_at' : 'idx_events_pubkey_created_at'}`;
  } else {
    source += ` INDEXED BY ${kinds ? 'idx_events_kind_created_at' : 'idx_events_created_at'}`;
  }
  conditions.addList('e.pubkey', authors).addList('e.kind', kinds);
  addTimeRange(conditions, filter, 'e', 'e.id');
  addTagMatches(conditions, remaining, 'e.id');
  return {
    sql: `rowid IN (SELECT e.rowid FROM ${source} WHERE ${conditions.sql} ORDER BY e.created_at DESC${tieBreak} LIMIT ?)`,
    params: [...conditions.params, filter.limit]
  };
}

export function buildQuery(filter: QueryFilter, maxBytes: number): { sql: string; params: Array<string | number> } {
  const rows = selectEventRows(filter);
  const size = 'OCTET_LENGTH(content) + OCTET_LENGTH(tags)';
  return {
    sql: `SELECT id, pubkey, created_at, kind, tags, content, sig, total FROM (
      SELECT id, pubkey, created_at, kind, tags, content, sig, ${size} AS size,
        SUM(${size}) OVER (ORDER BY created_at DESC, id ROWS UNBOUNDED PRECEDING) AS total
      FROM events WHERE ${rows.sql}
    ) WHERE total - size < ? ORDER BY created_at DESC, id LIMIT ?`,
    params: [...rows.params, maxBytes, filter.limit]
  };
}

export interface EventRow {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string;
  content: string;
  sig: string;
  total: number;
}

export const resultBytesPerFilter = (filters: number) => Math.floor(MAX_RESULT_BYTES / Math.max(1, filters));

export const compareEvents = (a: { created_at: number; id: string }, b: { created_at: number; id: string }) =>
  b.created_at - a.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const toStoredEvent = (row: EventRow) =>
  new StoredEvent(row.id, row.pubkey, row.created_at, row.kind, row.tags, row.content, row.sig);

export interface QueryOutcome {
  events: StoredEvent[][];
  archives: ArchiveShard[];
}

export async function queryDatabase(requests: QueryFilter[][], env: Env): Promise<QueryOutcome[]> {
  const session = env.RELAY_DATABASE.withSession('first-unconstrained');
  const statements = [session.prepare(`SELECT value FROM system_config WHERE key = 'archive_shards'`)];
  for (const filters of requests) {
    for (const filter of filters) {
      const query = buildQuery(filter, resultBytesPerFilter(filters.length));
      statements.push(session.prepare(query.sql).bind(...query.params));
    }
  }
  const [manifest, ...results] = await session.batch<any>(statements);
  const archives = parseArchiveShards(manifest.results[0]?.value);
  return Promise.all(requests.map(async filters => {
    const rows = results.splice(0, filters.length).map(result => result.results as EventRow[]);
    const events = await Promise.all(filters.map((filter, i) => completeFromArchives(filter, rows[i], resultBytesPerFilter(filters.length), archives, env)));
    return { events, archives };
  }));
}

const isArchivableKind = (kind: number) =>
  kind !== 5 && !isReplaceableKind(kind) && !isAddressableKind(kind) && !pruneProtectedKinds.has(kind);

const ARCHIVABLE_SQL = `kind NOT IN (${[0, 3, 5, ...pruneProtectedKinds].join(', ')}) AND NOT (kind >= 10000 AND kind < 20000) AND NOT (kind >= 30000 AND kind < 40000)`;

function parseArchiveShards(value: unknown): ArchiveShard[] {
  return typeof value === 'string' ? JSON.parse(value) as ArchiveShard[] : [];
}

export class ArchiveUnsupportedError extends Error { }

export async function callArchive<T>(name: string, action: string, body: unknown, env: Env): Promise<T> {
  const stub = env.RELAY_WEBSOCKET.get(env.RELAY_WEBSOCKET.idFromName(name));
  const response = await stub.fetch(new Request(`https://internal/archive/${action}`, { method: 'POST', body: JSON.stringify(body) }));
  if (response.status === 501) throw new ArchiveUnsupportedError('Durable Object storage has no SQLite support');
  if (!response.ok) throw new Error(`Archive ${name} failed to ${action}: ${response.status}`);
  return await response.json() as T;
}

async function completeFromArchives(filter: QueryFilter, rows: EventRow[], maxBytes: number, archives: ArchiveShard[], env: Env): Promise<StoredEvent[]> {
  const last = rows[rows.length - 1];
  const truncated = last !== undefined && last.total >= maxBytes;
  const events = new Map(rows.map(row => [row.id, toStoredEvent(row)]));
  const searchable = !truncated && archives.length > 0 && (!filter.kinds || filter.kinds.some(isArchivableKind)) && events.size < (filter.ids?.length ?? Infinity);
  if (!searchable) return Array.from(events.values());

  const bytesLeft = maxBytes - (last?.total ?? 0);
  const oldestNeeded = () => {
    if (events.size < filter.limit) return filter.since ?? 0;
    return Math.max(filter.since ?? 0, Array.from(events.values()).sort(compareEvents)[filter.limit - 1].created_at);
  };
  const shards = archives
    .filter(shard => shard.min <= Math.min(filter.until ?? Infinity, filter.cursor?.[0] ?? Infinity))
    .sort((a, b) => b.max - a.max);
  for (let width = 1; shards.length > 0; width *= 2) {
    const since = oldestNeeded();
    const group = shards.splice(0, width).filter(shard => shard.max >= since);
    if (group.length === 0) break;
    const found = await Promise.all(group.map(shard => callArchive<EventRow[]>(shard.name, 'query', { filter: { ...filter, since }, maxBytes: bytesLeft }, env)));
    for (const row of found.flat()) events.set(row.id, toStoredEvent(row));
  }
  return Array.from(events.values()).sort(compareEvents).slice(0, filter.limit);
}

const eventClass = (kind: number) => isReplaceableKind(kind) ? 1 : isAddressableKind(kind) ? 2 : 0;
const identifierTag = (event: NostrEvent) => event.tags.find(tag => tag[0] === 'd')?.[1] ?? '';

export function eventAddress(event: NostrEvent | StoredEvent): string | null {
  switch (eventClass(event.kind)) {
    case 1: return `${event.kind}:${event.pubkey}:`;
    case 2: return `${event.kind}:${event.pubkey}:${event.tags.find(tag => tag[0] === 'd')?.[1] ?? ''}`;
    default: return null;
  }
}

const INCOMING_EVENTS = `incoming AS MATERIALIZED (
  SELECT value->>0 AS id, value->>1 AS pubkey, value->>2 AS created_at, value->>3 AS kind, value->4 AS tags, value->>5 AS content,
    value->>6 AS sig, value->>7 AS class, value->>8 AS tag_d, value->>9 AS hash
  FROM json_each(?1)
)`;

const IS_DELETED = `(i.kind != 5 AND (
  EXISTS (SELECT 1 FROM event_tags_cache_multi d INDEXED BY idx_cache_multi_kind_type_value
    WHERE d.kind = 5 AND d.tag_type = 'e' AND d.tag_value = i.id AND d.pubkey = i.pubkey)
  OR (i.class != 0 AND EXISTS (SELECT 1 FROM event_tags_cache_multi d INDEXED BY idx_cache_multi_kind_type_value
    WHERE d.kind = 5 AND d.tag_type = 'a' AND d.tag_value = i.kind || ':' || i.pubkey || ':' || i.tag_d
      AND d.created_at >= i.created_at AND d.pubkey = i.pubkey))
))`;

const IS_SUPERSEDED = `(CASE i.class
  WHEN 1 THEN EXISTS (SELECT 1 FROM events n INDEXED BY idx_events_pubkey_kind_created_at
    WHERE n.pubkey = i.pubkey AND n.kind = i.kind AND n.created_at >= i.created_at AND (n.created_at > i.created_at OR n.id < i.id))
  WHEN 2 THEN EXISTS (SELECT 1 FROM events n
    WHERE n.pubkey = i.pubkey AND n.kind = i.kind AND n.kind >= 30000 AND n.kind < 40000 AND n.tag_d = i.tag_d
      AND (n.created_at > i.created_at OR (n.created_at = i.created_at AND n.id < i.id)))
  ELSE 0 END)`;

const IS_REPEATED = `(i.hash IS NOT NULL AND EXISTS (SELECT 1 FROM content_hashes h WHERE h.hash = i.hash AND h.event_id != i.id))`;

const toIncoming = ({ event, hash }: PendingEvent, withContent: boolean) => [
  event.id, event.pubkey, event.created_at, event.kind, withContent ? event.tags : [], withContent ? event.content : '',
  withContent ? event.sig : '', eventClass(event.kind), identifierTag(event), hash ?? null
];

export async function checkEvents(pending: PendingEvent[], env: Env): Promise<Map<string, SaveStatus>> {
  const session = env.RELAY_DATABASE.withSession('first-unconstrained');
  const result = await session.prepare(`
    WITH ${INCOMING_EVENTS}
    SELECT i.id AS id, CASE
      WHEN EXISTS (SELECT 1 FROM events e WHERE e.id = i.id) THEN 'duplicate'
      WHEN ${IS_DELETED} THEN 'deleted'
      WHEN ${IS_SUPERSEDED} THEN 'superseded'
      WHEN ${IS_REPEATED} THEN 'repeated'
      ELSE 'new' END AS status
    FROM incoming i
  `).bind(JSON.stringify(pending.map(item => toIncoming(item, false)))).all<{ id: string; status: SaveStatus }>();
  return new Map(result.results.map(row => [row.id, row.status]));
}

const INSERT_EVENTS = `
  WITH ${INCOMING_EVENTS}
  INSERT INTO events (id, pubkey, created_at, kind, tags, content, sig, tag_d)
  SELECT i.id, i.pubkey, i.created_at, i.kind, i.tags, i.content, i.sig, CASE WHEN i.class = 2 THEN i.tag_d END
  FROM incoming i
  WHERE NOT ${IS_DELETED} AND NOT ${IS_SUPERSEDED} AND NOT ${IS_REPEATED}
  ON CONFLICT(id) DO NOTHING`;

const INSERT_INDEXED_TAGS = `
  INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
  SELECT i.value->>0, i.value->>1, i.value->>3, i.value->>2, t.value->>0, t.value->>1
  FROM json_each(?1) i CROSS JOIN json_each(i.value, '$[4]') t
  WHERE t.value->>0 IN (${quoteList(INDEXED_TAGS)}) AND LENGTH(t.value->>1) <= ${MAX_TAG_VALUE_LENGTH}
    AND EXISTS (SELECT 1 FROM events e WHERE e.id = i.value->>0)`;

const INSERT_OTHER_TAGS = `
  INSERT INTO tags (event_id, tag_name, tag_value)
  SELECT i.value->>0, t.value->>0, t.value->>1
  FROM json_each(?1) i CROSS JOIN json_each(i.value, '$[4]') t
  WHERE (LENGTH(t.value->>0) = 1 OR t.value->>0 = 'expiration') AND t.value->>0 NOT IN (${quoteList(INDEXED_TAGS)})
    AND LENGTH(t.value->>1) <= ${MAX_TAG_VALUE_LENGTH}
    AND EXISTS (SELECT 1 FROM events e WHERE e.id = i.value->>0)
    AND NOT EXISTS (SELECT 1 FROM tags x WHERE x.event_id = i.value->>0)`;

const INSERT_CONTENT_HASHES = `
  INSERT OR IGNORE INTO content_hashes (hash, event_id, pubkey, created_at)
  SELECT i.value->>9, i.value->>0, i.value->>1, i.value->>2 FROM json_each(?1) i
  WHERE i.value->>9 IS NOT NULL AND EXISTS (SELECT 1 FROM events e WHERE e.id = i.value->>0)`;

const SUPERSEDED_IDS = `
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o INDEXED BY idx_events_pubkey_kind_created_at
  WHERE i.value->>7 = 1 AND o.pubkey = i.value->>1 AND o.kind = i.value->>3 AND o.created_at <= i.value->>2
    AND (o.created_at < i.value->>2 OR o.id > i.value->>0) AND EXISTS (SELECT 1 FROM events n WHERE n.id = i.value->>0)
  UNION ALL
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o
  WHERE i.value->>7 = 2 AND o.pubkey = i.value->>1 AND o.kind = i.value->>3 AND o.kind >= 30000 AND o.kind < 40000 AND o.tag_d = i.value->>8
    AND (o.created_at < i.value->>2 OR (o.created_at = i.value->>2 AND o.id > i.value->>0))
    AND EXISTS (SELECT 1 FROM events n WHERE n.id = i.value->>0)`;

const DELETED_IDS = `
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o
  WHERE i.value->>0 IS NOT NULL AND o.id = i.value->>0 AND o.pubkey = i.value->>1 AND o.kind != 5
  UNION ALL
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o INDEXED BY idx_events_pubkey_kind_created_at
  WHERE i.value->>0 IS NULL AND o.pubkey = i.value->>1 AND o.kind = i.value->>2 AND o.created_at <= i.value->>4
    AND (o.kind < 30000 OR o.tag_d = i.value->>3)`;

const deleteByIds = (ids: string) => [
  `DELETE FROM event_tags_cache_multi WHERE event_id IN (${ids})`,
  `DELETE FROM events WHERE id IN (${ids})`
];

export interface DeletionTarget {
  id: string | null;
  pubkey: string;
  kind: number | null;
  identifier: string | null;
  until: number;
}

export function deletionTargets(event: NostrEvent | StoredEvent): DeletionTarget[] {
  const targets: DeletionTarget[] = [];
  for (const [name, value] of event.tags) {
    if (name === 'e' && value !== undefined && HEX_64.test(value)) {
      targets.push({ id: value, pubkey: event.pubkey, kind: null, identifier: null, until: event.created_at });
    } else if (name === 'a' && value !== undefined) {
      const [kind, pubkey, ...identifier] = value.split(':');
      if (pubkey === event.pubkey && /^\d{1,5}$/.test(kind) && eventClass(Number(kind)) !== 0) {
        targets.push({ id: null, pubkey, kind: Number(kind), identifier: identifier.join(':'), until: event.created_at });
      }
    }
  }
  return targets;
}

export async function storeEvents(pending: PendingEvent[], env: Env): Promise<void> {
  const latest = new Map<string, PendingEvent>();
  for (const item of pending) {
    const key = eventAddress(item.event) ?? item.event.id;
    const current = latest.get(key);
    if (!current || compareEvents(item.event, current.event) < 0) latest.set(key, item);
  }
  const items = Array.from(latest.values());
  const events = JSON.stringify(items.map(item => toIncoming(item, true)));
  const targets = items.filter(item => item.event.kind === 5).flatMap(item => deletionTargets(item.event));
  const session = env.RELAY_DATABASE.withSession('first-primary');
  const statements = [INSERT_EVENTS, INSERT_INDEXED_TAGS, INSERT_OTHER_TAGS].map(sql => session.prepare(sql).bind(events));
  if (items.some(item => item.hash)) statements.push(session.prepare(INSERT_CONTENT_HASHES).bind(events));
  if (items.some(item => eventClass(item.event.kind) !== 0)) {
    const replaceable = JSON.stringify(items.filter(item => eventClass(item.event.kind) !== 0).map(item => toIncoming(item, false)));
    statements.push(...deleteByIds(SUPERSEDED_IDS).map(sql => session.prepare(sql).bind(replaceable)));
  }
  if (targets.length > 0) {
    const deleted = JSON.stringify(targets.map(target => [target.id, target.pubkey, target.kind, target.identifier, target.until]));
    statements.push(...deleteByIds(DELETED_IDS).map(sql => session.prepare(sql).bind(deleted)));
  }
  await session.batch(statements);

  const archivedTargets = targets.filter(target => target.id !== null).map(target => [target.id, target.pubkey]);
  if (archivedTargets.length > 0) {
    const archives = parseArchiveShards(await readSetting(session, 'archive_shards'));
    await Promise.all(archives.map(shard => callArchive(shard.name, 'delete', archivedTargets, env)));
  }
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff'
};

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });

function handleRelayInfoRequest(url: URL): Response {
  const responseInfo = {
    ...relayInfo,
    limitation: {
      ...relayInfo.limitation,
      max_message_length: LIMITS.messageLength,
      max_subscriptions: LIMITS.subscriptions,
      max_limit: LIMITS.queryLimit,
      default_limit: LIMITS.queryLimit,
      max_subid_length: LIMITS.subscriptionIdLength,
      max_event_tags: LIMITS.eventTags,
      max_content_length: LIMITS.contentLength,
      min_pow_difficulty: LIMITS.powDifficulty,
      created_at_upper_limit: LIMITS.futureSeconds,
      auth_required: config.AUTH_REQUIRED,
      payment_required: PAY_TO_RELAY_ENABLED
    }
  };

  if (PAY_TO_RELAY_ENABLED) {
    responseInfo.payments_url = `${url.protocol}//${url.host}`;
    responseInfo.fees = {
      admission: [{ amount: RELAY_ACCESS_PRICE_SATS * 1000, unit: "msats" }]
    };
  }

  return jsonResponse(responseInfo, 200, {
    'Content-Type': 'application/nostr+json',
    'Cache-Control': 'public, max-age=300',
    'Vary': 'Accept'
  });
}

function serveLandingPage(): Response {
  const payToRelaySection = PAY_TO_RELAY_ENABLED ? `
    <div class="pay-section" id="paySection">
      <p style="margin-bottom: 1rem;">Pay to access this relay:</p>
      <button id="payButton" class="pay-button" data-npub="${relayNpub}" data-relays="${zapRelays.join(',')}" data-sats-amount="${RELAY_ACCESS_PRICE_SATS}">
        <img src="https://nosflare.com/images/pwb-button-min.png" alt="Pay with Bitcoin" style="height: 60px;">
      </button>
      <p class="price-info">${RELAY_ACCESS_PRICE_SATS.toLocaleString()} sats</p>
    </div>
    <div class="info-box" id="accessSection" style="display: none;">
      <p style="margin-bottom: 1rem;">Connect your Nostr client to:</p>
      <div class="url-display" onclick="copyToClipboard()" id="relay-url">
        <!-- URL will be inserted by JavaScript -->
      </div>
      <p class="copy-hint">Click to copy</p>
    </div>
  ` : `
    <div class="info-box">
      <p style="margin-bottom: 1rem;">Connect your Nostr client to:</p>
      <div class="url-display" onclick="copyToClipboard()" id="relay-url">
        <!-- URL will be inserted by JavaScript -->
      </div>
      <p class="copy-hint">Click to copy</p>
    </div>
  `;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="A serverless Nostr relay through Cloudflare Worker and D1 database" />
    <title>Nosflare - Nostr Relay</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            background-color: #0a0a0a;
            color: #ffffff;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            position: relative;
            overflow: hidden;
        }
        
        body::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: radial-gradient(circle at 20% 50%, rgba(255, 69, 0, 0.1) 0%, transparent 50%),
                        radial-gradient(circle at 80% 50%, rgba(255, 140, 0, 0.1) 0%, transparent 50%),
                        radial-gradient(circle at 50% 100%, rgba(255, 0, 0, 0.05) 0%, transparent 50%);
            animation: pulse 10s ease-in-out infinite;
            z-index: -1;
        }
        
        @keyframes pulse {
            0%, 100% { opacity: 0.7; }
            50% { opacity: 1; }
        }
        
        .container {
            text-align: center;
            padding: 2rem;
            max-width: 600px;
            z-index: 1;
        }
        
        .logo {
            width: 400px;
            height: auto;
            filter: drop-shadow(0 0 30px rgba(255, 69, 0, 0.5));
        }
        
        .tagline {
            font-size: 1.2rem;
            color: #999;
            margin-bottom: 3rem;
        }
        
        .info-box, .pay-section {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 12px;
            padding: 2rem;
            margin-bottom: 2rem;
            backdrop-filter: blur(10px);
        }
        
        .pay-button {
            background: none;
            border: none;
            cursor: pointer;
            padding: 0;
            margin: 1rem 0;
            transition: transform 0.3s ease;
        }
        
        .pay-button:hover {
            transform: scale(1.05);
        }
        
        .price-info {
            font-size: 1.2rem;
            color: #ff8c00;
            font-weight: 600;
        }
        
        .url-display {
            background: rgba(0, 0, 0, 0.5);
            border: 1px solid rgba(255, 69, 0, 0.3);
            border-radius: 8px;
            padding: 1rem;
            font-family: 'Courier New', monospace;
            font-size: 1.1rem;
            color: #ff8c00;
            margin: 1rem 0;
            word-break: break-all;
            cursor: pointer;
            transition: all 0.3s ease;
        }
        
        .url-display:hover {
            border-color: #ff4500;
            background: rgba(255, 69, 0, 0.1);
        }
        
        .copy-hint {
            font-size: 0.9rem;
            color: #666;
            margin-top: 0.5rem;
        }
        
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 1rem;
            margin-top: 2rem;
        }
        
        .stat-item {
            background: rgba(255, 255, 255, 0.02);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 8px;
            padding: 1rem;
        }
        
        .stat-value {
            font-size: 1.5rem;
            font-weight: 700;
            color: #ff4500;
        }
        
        .stat-label {
            font-size: 0.9rem;
            color: #999;
            margin-top: 0.25rem;
        }
        
        .links {
            margin-top: 3rem;
            display: flex;
            gap: 2rem;
            justify-content: center;
            flex-wrap: wrap;
        }
        
        .link {
            color: #ff8c00;
            text-decoration: none;
            font-size: 1rem;
            transition: color 0.3s ease;
        }
        
        .link:hover {
            color: #ff4500;
        }
        
        .toast {
            position: fixed;
            bottom: 2rem;
            background: #ff4500;
            color: white;
            padding: 1rem 2rem;
            border-radius: 8px;
            transform: translateY(100px);
            transition: transform 0.3s ease;
            z-index: 1000;
        }
        
        .toast.show {
            transform: translateY(0);
        }
    </style>
</head>
<body>
    <div class="container">
        <img src="https://nosflare.com/images/nosflare.png" alt="Nosflare Logo" class="logo">
        <p class="tagline">A serverless Nostr relay powered by Cloudflare</p>
        
        ${payToRelaySection}
        
        <div class="stats">
            <div class="stat-item">
                <div class="stat-value">${relayInfo.supported_nips.length}</div>
                <div class="stat-label">Supported NIPs</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${relayInfo.version}</div>
                <div class="stat-label">Version</div>
            </div>
        </div>
        
        <div class="links">
            <a href="https://github.com/Spl0itable/nosflare" class="link" target="_blank">GitHub</a>
            <a href="https://nostr.com" class="link" target="_blank">Learn about Nostr</a>
        </div>
    </div>
    
    <div class="toast" id="toast">Copied to clipboard!</div>
    
    <script>
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const relayUrl = protocol + '//' + window.location.host;
        const relayUrlElement = document.getElementById('relay-url');
        if (relayUrlElement) {
            relayUrlElement.textContent = relayUrl;
        }
        
        function copyToClipboard() {
            const relayUrl = document.getElementById('relay-url').textContent;
            navigator.clipboard.writeText(relayUrl).then(() => {
                const toast = document.getElementById('toast');
                toast.classList.add('show');
                setTimeout(() => {
                    toast.classList.remove('show');
                }, 2000);
            });
        }
        
        ${PAY_TO_RELAY_ENABLED ? `
        // Payment handling code
        let paymentCheckInterval;

        async function checkPaymentStatus() {
            if (!window.nostr || !window.nostr.getPublicKey) return false;
            
            try {
                const pubkey = await window.nostr.getPublicKey();
                const response = await fetch('/api/check-payment?pubkey=' + pubkey);
                const data = await response.json();
                
                if (data.paid) {
                    showRelayAccess();
                    return true;
                }
                return false;
            } catch (error) {
                console.error('Error checking payment status:', error);
                return false;
            }
        }

        function showRelayAccess() {
            const paySection = document.getElementById('paySection');
            const accessSection = document.getElementById('accessSection');
            
            if (paySection && accessSection) {
                paySection.style.transition = 'opacity 0.3s ease-out';
                paySection.style.opacity = '0';
                
                setTimeout(() => {
                    paySection.style.display = 'none';
                    accessSection.style.display = 'block';
                    accessSection.style.opacity = '0';
                    accessSection.style.transition = 'opacity 0.3s ease-in';
                    
                    void accessSection.offsetHeight;
                    
                    accessSection.style.opacity = '1';
                }, 300);
            }
            
            if (paymentCheckInterval) {
                clearInterval(paymentCheckInterval);
                paymentCheckInterval = null;
            }
        }

        window.addEventListener('payment-success', async (event) => {
            console.log('Payment success event received');
            setTimeout(() => {
                showRelayAccess();
            }, 500);
        });

        function requestInvoicesFromRelay() {
            const originalFetch = window.fetch.bind(window);
            window.fetch = async (input, options) => {
                const url = typeof input === 'string' ? new URL(input, window.location.href) : null;
                const zapRequest = url && url.searchParams.has('amount') ? url.searchParams.get('nostr') : null;
                if (!zapRequest) return originalFetch(input, options);
                if (!window.nostr || JSON.parse(zapRequest).pubkey !== await window.nostr.getPublicKey()) {
                    throw new Error('Sign in with Nostr and approve the payment request, then try again');
                }
                return originalFetch('/api/invoice?amount=' + url.searchParams.get('amount') + '&nostr=' + encodeURIComponent(zapRequest));
            };
        }

        async function initPayment() {
            requestInvoicesFromRelay();
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/gh/Spl0itable/nosflare@b8bb24acdbeea674ebfad19447fd384b561c89a5/nostr-zap.js';
            script.integrity = 'sha384-SumdwI2P8UFImJGgCitUM/2DhMB71Oe2TJ/4clwgYUM+4wVcxjFGNp6zdrJxfVNW';
            script.crossOrigin = 'anonymous';
            script.onload = () => {
                if (window.nostrZap) {
                    window.nostrZap.initTargets('#payButton');
                    
                    document.getElementById('payButton').addEventListener('click', () => {
                        if (!paymentCheckInterval) {
                            paymentCheckInterval = setInterval(async () => {
                                await checkPaymentStatus();
                            }, 3000);
                        }
                    });
                }
            };
            document.head.appendChild(script);
            
            await checkPaymentStatus();
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initPayment);
        } else {
            initPayment();
        }
        ` : ''}
    </script>
    ${PAY_TO_RELAY_ENABLED ? '<script src="https://cdn.jsdelivr.net/gh/Spl0itable/nosflare@a3b255de4d4a2a58e454851137a004a97cb1ed96/nostr-login.js" integrity="sha384-hHw5orZIk8AFLxuRAcbsm8KWq6hR0cD1mvVfjLhqufbSsfvtkUILZZ5YCJ/C0gDQ" crossorigin="anonymous" data-perms="sign_event:9734" data-methods="connect,extension,local" data-dark-mode="true"></script>' : ''}
</body>
</html>
  `;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html;charset=UTF-8',
      'Cache-Control': 'public, max-age=3600',
      'Vary': 'Accept',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    }
  });
}

async function serveFavicon(): Promise<Response> {
  const response = await fetch(relayInfo.icon, { signal: AbortSignal.timeout(5000) });
  const type = response.headers.get('Content-Type') ?? '';
  if (!response.ok || !type.startsWith('image/')) {
    await response.body?.cancel();
    return new Response(null, { status: 404 });
  }
  return new Response(response.body, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=86400',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function handleNIP05Request(url: URL): Response {
  const name = url.searchParams.get("name");
  if (!name) return jsonResponse({ error: "Missing 'name' parameter" }, 400);
  const pubkey = findName(nip05Users, name);
  if (!pubkey) return jsonResponse({ error: "User not found" }, 404);
  return jsonResponse({ names: { [name]: pubkey }, relays: { [pubkey]: [`wss://${url.host}`] } });
}

async function handleCheckPayment(url: URL, env: Env): Promise<Response> {
  const pubkey = url.searchParams.get('pubkey') ?? '';
  if (!HEX_64.test(pubkey)) return jsonResponse({ error: 'Invalid pubkey' }, 400);
  try {
    return jsonResponse({ paid: await confirmPayment(pubkey, env) }, 200, { 'Cache-Control': 'no-store' });
  } catch (error) {
    console.error('Payment lookup failed:', error);
    return jsonResponse({ error: 'Unable to verify payment status' }, 503);
  }
}

async function handlePaymentNotification(request: Request, url: URL, env: Env): Promise<Response> {
  const pubkey = url.searchParams.get('npub') ?? '';
  if (!HEX_64.test(pubkey)) return jsonResponse({ error: 'Invalid pubkey' }, 400);

  if (!canRequestPayment(request)) return jsonResponse({ success: false, message: 'Too many requests, try again in a minute' }, 429);

  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0) await delay(3000);
      if (await confirmPayment(pubkey, env)) return jsonResponse({ success: true, message: 'Payment recorded successfully' });
    }
    return jsonResponse({ success: false, message: 'No matching payment was found yet' }, 402);
  } catch (error) {
    console.error('Payment verification failed:', error);
    return jsonResponse({ success: false, message: 'Payment could not be verified, try again shortly' }, 503);
  }
}

async function handleInvoiceRequest(request: Request, url: URL, env: Env): Promise<Response> {
  if (!canRequestPayment(request)) return jsonResponse({ status: 'ERROR', reason: 'Too many requests, try again in a minute' }, 429);
  try {
    const invoice = await createInvoice(url, env);
    return invoice
      ? jsonResponse({ pr: invoice, routes: [] }, 200, { 'Cache-Control': 'no-store' })
      : jsonResponse({ status: 'ERROR', reason: 'Invalid payment request' }, 400);
  } catch (error) {
    console.error('Invoice request failed:', error);
    return jsonResponse({ status: 'ERROR', reason: 'An invoice could not be created, try again shortly' }, 503);
  }
}

// Multi-region DO selection logic with location hints
export const REGIONS = ['wnam', 'enam', 'weur', 'eeur', 'apac', 'oc', 'sam', 'afr', 'me'];

export const shardName = (region: string, index: number) =>
  `relay-${region.toUpperCase()}-${index === 0 ? 'primary' : `overflow-${index}`}`;

export function getShard(name: string, env: Env) {
  const region = name.split('-')[1].toLowerCase();
  return env.RELAY_WEBSOCKET.get(env.RELAY_WEBSOCKET.idFromName(name), { locationHint: region });
}

// Country to hint mapping
const countryToHint: Record<string, string> = {
  // North America
  'US': 'enam', 'CA': 'enam', 'MX': 'wnam',

  // Central America & Caribbean (route to WNAM)
  'GT': 'wnam', 'BZ': 'wnam', 'SV': 'wnam', 'HN': 'wnam', 'NI': 'wnam',
  'CR': 'wnam', 'PA': 'wnam', 'CU': 'wnam', 'DO': 'wnam', 'HT': 'wnam',
  'JM': 'wnam', 'PR': 'wnam', 'TT': 'wnam', 'BB': 'wnam',

  // South America
  'BR': 'sam', 'AR': 'sam', 'CL': 'sam', 'CO': 'sam', 'PE': 'sam',
  'VE': 'sam', 'EC': 'sam', 'BO': 'sam', 'PY': 'sam', 'UY': 'sam',
  'GY': 'sam', 'SR': 'sam', 'GF': 'sam',

  // Western Europe
  'GB': 'weur', 'FR': 'weur', 'DE': 'weur', 'ES': 'weur', 'IT': 'weur',
  'NL': 'weur', 'BE': 'weur', 'CH': 'weur', 'AT': 'weur', 'PT': 'weur',
  'IE': 'weur', 'LU': 'weur', 'MC': 'weur', 'AD': 'weur', 'SM': 'weur',
  'VA': 'weur', 'LI': 'weur', 'MT': 'weur',

  // Nordic countries (route to WEUR)
  'SE': 'weur', 'NO': 'weur', 'DK': 'weur', 'FI': 'weur', 'IS': 'weur',

  // Eastern Europe
  'PL': 'eeur', 'RU': 'eeur', 'UA': 'eeur', 'RO': 'eeur', 'CZ': 'eeur',
  'HU': 'eeur', 'GR': 'eeur', 'BG': 'eeur', 'SK': 'eeur', 'HR': 'eeur',
  'RS': 'eeur', 'SI': 'eeur', 'BA': 'eeur', 'AL': 'eeur', 'MK': 'eeur',
  'ME': 'eeur', 'XK': 'eeur', 'BY': 'eeur', 'MD': 'eeur', 'LT': 'eeur',
  'LV': 'eeur', 'EE': 'eeur', 'CY': 'eeur',

  // Asia-Pacific
  'JP': 'apac', 'CN': 'apac', 'KR': 'apac', 'IN': 'apac', 'SG': 'apac',
  'TH': 'apac', 'ID': 'apac', 'MY': 'apac', 'VN': 'apac', 'PH': 'apac',
  'TW': 'apac', 'HK': 'apac', 'MO': 'apac', 'KH': 'apac', 'LA': 'apac',
  'MM': 'apac', 'BD': 'apac', 'LK': 'apac', 'NP': 'apac', 'BT': 'apac',
  'MV': 'apac', 'PK': 'apac', 'AF': 'apac', 'MN': 'apac', 'KP': 'apac',
  'BN': 'apac', 'TL': 'apac', 'PG': 'apac', 'FJ': 'apac', 'SB': 'apac',
  'VU': 'apac', 'NC': 'apac', 'PF': 'apac', 'WS': 'apac', 'TO': 'apac',
  'KI': 'apac', 'PW': 'apac', 'MH': 'apac', 'FM': 'apac', 'NR': 'apac',
  'TV': 'apac', 'CK': 'apac', 'NU': 'apac', 'TK': 'apac', 'GU': 'apac',
  'MP': 'apac', 'AS': 'apac',

  // Oceania
  'AU': 'oc', 'NZ': 'oc',

  // Middle East
  'AE': 'me', 'SA': 'me', 'IL': 'me', 'TR': 'me', 'EG': 'me',
  'IQ': 'me', 'IR': 'me', 'SY': 'me', 'JO': 'me', 'LB': 'me',
  'KW': 'me', 'QA': 'me', 'BH': 'me', 'OM': 'me', 'YE': 'me',
  'PS': 'me', 'GE': 'me', 'AM': 'me', 'AZ': 'me',

  // Africa
  'ZA': 'afr', 'NG': 'afr', 'KE': 'afr', 'MA': 'afr', 'TN': 'afr',
  'DZ': 'afr', 'LY': 'afr', 'ET': 'afr', 'GH': 'afr', 'TZ': 'afr',
  'UG': 'afr', 'SD': 'afr', 'AO': 'afr', 'MZ': 'afr', 'MG': 'afr',
  'CM': 'afr', 'CI': 'afr', 'NE': 'afr', 'BF': 'afr', 'ML': 'afr',
  'MW': 'afr', 'ZM': 'afr', 'SN': 'afr', 'SO': 'afr', 'TD': 'afr',
  'ZW': 'afr', 'GN': 'afr', 'RW': 'afr', 'BJ': 'afr', 'BI': 'afr',
  'TG': 'afr', 'SL': 'afr', 'LR': 'afr', 'MR': 'afr', 'CF': 'afr',
  'ER': 'afr', 'GM': 'afr', 'BW': 'afr', 'NA': 'afr', 'GA': 'afr',
  'LS': 'afr', 'GW': 'afr', 'GQ': 'afr', 'MU': 'afr', 'SZ': 'afr',
  'DJ': 'afr', 'KM': 'afr', 'CV': 'afr', 'SC': 'afr', 'ST': 'afr',
  'SS': 'afr', 'EH': 'afr', 'CG': 'afr', 'CD': 'afr',

  // Central Asia (route to APAC)
  'KZ': 'apac', 'UZ': 'apac', 'TM': 'apac', 'TJ': 'apac', 'KG': 'apac',
};

// US state-level routing
const usStateToHint: Record<string, string> = {
  // Western states -> WNAM
  'California': 'wnam', 'Oregon': 'wnam', 'Washington': 'wnam', 'Nevada': 'wnam', 'Arizona': 'wnam',
  'Utah': 'wnam', 'Idaho': 'wnam', 'Montana': 'wnam', 'Wyoming': 'wnam', 'Colorado': 'wnam',
  'New Mexico': 'wnam', 'Alaska': 'wnam', 'Hawaii': 'wnam',

  // Eastern states -> ENAM
  'New York': 'enam', 'Florida': 'enam', 'Texas': 'enam', 'Illinois': 'enam', 'Georgia': 'enam',
  'Pennsylvania': 'enam', 'Ohio': 'enam', 'Michigan': 'enam', 'North Carolina': 'enam', 'Virginia': 'enam',
  'Massachusetts': 'enam', 'New Jersey': 'enam', 'Maryland': 'enam', 'Connecticut': 'enam', 'Maine': 'enam',
  'New Hampshire': 'enam', 'Vermont': 'enam', 'Rhode Island': 'enam', 'South Carolina': 'enam', 'Tennessee': 'enam',
  'Alabama': 'enam', 'Mississippi': 'enam', 'Louisiana': 'enam', 'Arkansas': 'enam', 'Missouri': 'enam',
  'Iowa': 'enam', 'Minnesota': 'enam', 'Wisconsin': 'enam', 'Indiana': 'enam', 'Kentucky': 'enam',
  'West Virginia': 'enam', 'Delaware': 'enam', 'Oklahoma': 'enam', 'Kansas': 'enam', 'Nebraska': 'enam',
  'South Dakota': 'enam', 'North Dakota': 'enam',

  // DC
  'District of Columbia': 'enam',
};

// Continent to hint fallback
const continentToHint: Record<string, string> = {
  'NA': 'enam',
  'SA': 'sam',
  'EU': 'weur',
  'AS': 'apac',
  'AF': 'afr',
  'OC': 'oc'
};

function selectRegion(cf: any): string {
  const country = cf?.country ?? 'US';
  if (country === 'US') return usStateToHint[cf?.region] ?? 'enam';
  return countryToHint[country] ?? continentToHint[cf?.continent] ?? 'enam';
}

const openShards = new Map<string, { index: number; expires: number }>();

async function connectWebSocket(request: Request, url: URL, env: Env): Promise<Response> {
  const region = selectRegion((request as any).cf);
  const hint = openShards.get(region);
  const first = hint && hint.expires > Date.now() ? hint.index : 0;
  for (let step = 0; step <= MAX_OVERFLOW_SHARDS; step++) {
    const index = (first + step) % (MAX_OVERFLOW_SHARDS + 1);
    const name = shardName(region, index);
    const target = new URL('https://internal/connect');
    target.searchParams.set('name', name);
    target.searchParams.set('host', url.host);
    const response = await getShard(name, env).fetch(new Request(target, request));
    if (response.status !== 503) {
      if (index !== first || !hint) openShards.set(region, { index, expires: Date.now() + 60000 });
      return response;
    }
  }
  return new Response('Relay is at capacity, try again shortly', { status: 503, headers: { 'Retry-After': '30' } });
}

// Database pruning helper functions

// Get the current database size in bytes
async function getDatabaseSizeBytes(session: D1DatabaseSession): Promise<number> {
  const result = await session.prepare('SELECT 1').run();
  return (result.meta as { size_after?: number } | undefined)?.size_after ?? 0;
}

async function deleteEvents(ids: string[], session: D1DatabaseSession): Promise<Set<string>> {
  const list = JSON.stringify(ids);
  const [, deleted] = await session.batch<{ id: string }>([
    session.prepare('DELETE FROM event_tags_cache_multi WHERE event_id IN (SELECT value FROM json_each(?))').bind(list),
    session.prepare('DELETE FROM events WHERE id IN (SELECT value FROM json_each(?)) RETURNING id').bind(list),
  ]);
  return new Set(deleted.results.map(row => row.id));
}

async function readOldestEvents(condition: string, from: number, session: D1DatabaseSession): Promise<EventRow[]> {
  const size = 'OCTET_LENGTH(content) + OCTET_LENGTH(tags) + 300';
  const result = await session.prepare(`
    SELECT id, pubkey, created_at, kind, tags, content, sig, total FROM (
      SELECT id, pubkey, created_at, kind, tags, content, sig, ${size} AS size,
        SUM(${size}) OVER (ORDER BY created_at, id ROWS UNBOUNDED PRECEDING) AS total
      FROM events WHERE rowid IN (
        SELECT rowid FROM events INDEXED BY idx_events_created_at WHERE created_at >= ? AND ${condition} ORDER BY created_at LIMIT ?
      )
    ) WHERE total - size < ? ORDER BY created_at, id
  `).bind(from, Math.max(1, Math.min(DB_PRUNE_BATCH_SIZE, 2000)), MAX_RESULT_BYTES / 2).all<EventRow>();
  return result.results;
}

const ARCHIVE_SHARD_BYTES = ARCHIVE_SHARD_SIZE_GB * GIGABYTE;
const ARCHIVE_LIMIT_BYTES = Math.min(ARCHIVE_SHARD_BYTES * 1.15, 9.5 * GIGABYTE);

function assignArchiveShard(shards: ArchiveShard[], createdAt: number): ArchiveShard {
  const active = shards[shards.length - 1];
  const add = (from: number, to: number | null) => {
    const shard: ArchiveShard = { name: `archive-${shards.length + 1}`, from, to, min: createdAt, max: createdAt, bytes: 0 };
    shards.push(shard);
    return shard;
  };
  if (!active) return add(0, null);
  const covers = (shard: ArchiveShard) => createdAt >= shard.from && (shard.to === null || createdAt < shard.to);
  const writable = shards.find(shard => covers(shard) && shard.bytes < (shard.to === null ? ARCHIVE_SHARD_BYTES : ARCHIVE_LIMIT_BYTES));
  if (writable) return writable;
  const open = shards.find(shard => shard.to === null)!;
  if (!covers(open) || createdAt <= open.max) {
    const full = shards.find(covers)!;
    return add(full.from, full.to ?? full.max + 1);
  }
  open.to = open.max + 1;
  return add(open.to, null);
}

async function archiveEvents(rows: EventRow[], shards: ArchiveShard[], session: D1DatabaseSession, env: Env): Promise<void> {
  const groups = new Map<ArchiveShard, EventRow[]>();
  for (const row of rows) {
    const shard = assignArchiveShard(shards, row.created_at);
    shard.min = Math.min(shard.min, row.created_at);
    shard.max = Math.max(shard.max, row.created_at);
    groups.set(shard, [...(groups.get(shard) ?? []), row]);
  }
  await writeSetting(session, 'archive_shards', JSON.stringify(shards));
  for (const [shard, group] of groups) {
    const { bytes } = await callArchive<{ bytes: number }>(shard.name, 'append', group, env);
    shard.bytes = bytes;
  }
  const moved = await deleteEvents(rows.map(row => row.id), session);
  for (const [shard, group] of groups) {
    const withdrawn = group.filter(row => !moved.has(row.id)).map(row => [row.id, row.pubkey]);
    if (withdrawn.length > 0) await callArchive(shard.name, 'delete', withdrawn, env);
  }
}

async function reduceDatabase(session: D1DatabaseSession, env: Env): Promise<void> {
  const target = DB_PRUNE_TARGET_GB * GIGABYTE;
  const deadline = Date.now() + 10 * 60 * 1000;
  let size = await getDatabaseSizeBytes(session);
  if (size < DB_SIZE_THRESHOLD_GB * GIGABYTE) return;

  const reduce = async (condition: string, remove: (rows: EventRow[]) => Promise<unknown>) => {
    for (let from = 0; size > target && Date.now() < deadline;) {
      const rows = await readOldestEvents(condition, from, session);
      if (rows.length === 0) return;
      await remove(rows);
      from = rows[rows.length - 1].created_at;
      size = await getDatabaseSizeBytes(session);
    }
  };

  if (DB_ARCHIVE_ENABLED) {
    const shards = parseArchiveShards(await readSetting(session, 'archive_shards'));
    try {
      await reduce(ARCHIVABLE_SQL, rows => archiveEvents(rows, shards, session, env));
    } catch (error) {
      if (!(error instanceof ArchiveUnsupportedError)) throw error;
      await session.prepare(`DELETE FROM system_config WHERE key = 'archive_shards'`).run();
      console.error('Archiving is unavailable, falling back to pruning:', error);
    }
  }
  if (DB_PRUNING_ENABLED) {
    const kinds = [5, ...pruneProtectedKinds].join(', ');
    await reduce(`kind NOT IN (${kinds})`, rows => deleteEvents(rows.map(row => row.id), session));
  }
  console.log(`Database reduced to ${(size / GIGABYTE).toFixed(2)} GB`);
}

async function removeExpiredEvents(session: D1DatabaseSession): Promise<void> {
  for (let round = 0; round < 100; round++) {
    const expired = await session.prepare(`
      SELECT DISTINCT event_id AS id FROM tags INDEXED BY idx_tags_name_value_event
      WHERE tag_name = 'expiration' AND tag_value GLOB '[0-9]*' AND CAST(tag_value AS INTEGER) <= ? LIMIT 1000
    `).bind(unixTime()).all<{ id: string }>();
    if (expired.results.length === 0) return;
    await deleteEvents(expired.results.map(row => row.id), session);
  }
}

// Main worker export with Durable Object
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);

      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Max-Age': '86400'
          }
        });
      }

      // Payment endpoints
      if (PAY_TO_RELAY_ENABLED && request.method === 'POST' && url.searchParams.has('notify-zap')) {
        return await handlePaymentNotification(request, url, env);
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: { 'Allow': 'GET, HEAD, POST, OPTIONS' } });
      }

      if (PAY_TO_RELAY_ENABLED && url.pathname === '/api/check-payment') {
        return await handleCheckPayment(url, env);
      }
      if (PAY_TO_RELAY_ENABLED && url.pathname === '/api/invoice') {
        return await handleInvoiceRequest(request, url, env);
      }

      // Main endpoints
      switch (url.pathname) {
        case '/':
          if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
            return await connectWebSocket(request, url, env);
          }
          if (request.headers.get('Accept')?.includes('application/nostr+json')) {
            return handleRelayInfoRequest(url);
          }
          ctx.waitUntil(ensureDatabase(env).catch(error => console.error('Database initialization failed:', error)));
          return serveLandingPage();
        case '/.well-known/nostr.json':
          return handleNIP05Request(url);
        case '/favicon.ico':
          return await serveFavicon();
        default:
          return new Response('Not found', { status: 404 });
      }
    } catch (error) {
      console.error('Error in fetch handler:', error);
      return new Response('Internal Server Error', { status: 500 });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    await ensureDatabase(env);
    const session = env.RELAY_DATABASE.withSession('first-primary');
    if ((DB_PRUNING_ENABLED || DB_ARCHIVE_ENABLED) && await claimTask(session, 'size_check_at', 840)) {
      await reduceDatabase(session, env);
    }
    if (await claimTask(session, 'maintenance_at', 82800)) {
      await session.prepare(ADDRESS_INDEX).run().catch(error => console.error('Address index creation failed:', error));
      await removeExpiredEvents(session);
      await session.prepare('PRAGMA optimize').run();
    }
  }
};
