var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/types.ts
var isReplaceableKind = /* @__PURE__ */ __name((kind) => kind === 0 || kind === 3 || kind >= 1e4 && kind < 2e4, "isReplaceableKind");
var isEphemeralKind = /* @__PURE__ */ __name((kind) => kind >= 2e4 && kind < 3e4, "isEphemeralKind");
var isAddressableKind = /* @__PURE__ */ __name((kind) => kind >= 3e4 && kind < 4e4, "isAddressableKind");
var _StoredEvent = class _StoredEvent {
  constructor(id, pubkey, created_at, kind, rawTags, content, sig) {
    this.id = id;
    this.pubkey = pubkey;
    this.created_at = created_at;
    this.kind = kind;
    this.rawTags = rawTags;
    this.json = `{"id":${JSON.stringify(id)},"pubkey":${JSON.stringify(pubkey)},"created_at":${created_at},"kind":${kind},"tags":${rawTags},"content":${JSON.stringify(content)},"sig":${JSON.stringify(sig)}}`;
  }
  static from(event) {
    return new _StoredEvent(event.id, event.pubkey, event.created_at, event.kind, JSON.stringify(event.tags), event.content, event.sig);
  }
  get tags() {
    return this.parsedTags ?? (this.parsedTags = JSON.parse(this.rawTags));
  }
  isExpired(now) {
    if (this.expiration === void 0) {
      this.expiration = this.rawTags.includes('"expiration"') ? getExpiration(this.tags) : null;
    }
    return this.expiration !== null && this.expiration <= now;
  }
};
__name(_StoredEvent, "StoredEvent");
var StoredEvent = _StoredEvent;
function getExpiration(tags) {
  const value = Number(tags.find((tag) => tag[0] === "expiration")?.[1]);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
__name(getExpiration, "getExpiration");
var _RateLimiter = class _RateLimiter {
  constructor(rate, capacity) {
    this.tokens = capacity;
    this.lastRefillTime = Date.now();
    this.capacity = capacity;
    this.fillRate = rate;
  }
  removeToken() {
    this.refill();
    if (this.tokens < 1) {
      return false;
    }
    this.tokens -= 1;
    return true;
  }
  isIdle() {
    this.refill();
    return this.tokens >= this.capacity;
  }
  refill() {
    const now = Date.now();
    this.tokens = Math.min(this.capacity, this.tokens + (now - this.lastRefillTime) * this.fillRate);
    this.lastRefillTime = now;
  }
};
__name(_RateLimiter, "RateLimiter");
var RateLimiter = _RateLimiter;

// src/config.ts
var config_exports = {};
__export(config_exports, {
  ARCHIVE_SHARD_SIZE_GB: () => ARCHIVE_SHARD_SIZE_GB,
  AUTH_REQUIRED: () => AUTH_REQUIRED,
  AUTH_TIMEOUT_MS: () => AUTH_TIMEOUT_MS,
  DB_ARCHIVE_ENABLED: () => DB_ARCHIVE_ENABLED,
  DB_PRUNE_BATCH_SIZE: () => DB_PRUNE_BATCH_SIZE,
  DB_PRUNE_TARGET_GB: () => DB_PRUNE_TARGET_GB,
  DB_PRUNING_ENABLED: () => DB_PRUNING_ENABLED,
  DB_SIZE_THRESHOLD_GB: () => DB_SIZE_THRESHOLD_GB,
  LIMITS: () => LIMITS,
  MAX_CONNECTIONS_PER_IP: () => MAX_CONNECTIONS_PER_IP,
  MAX_CONNECTIONS_PER_SHARD: () => MAX_CONNECTIONS_PER_SHARD,
  MAX_FILTER_VALUES_PER_SHARD: () => MAX_FILTER_VALUES_PER_SHARD,
  MAX_OVERFLOW_SHARDS: () => MAX_OVERFLOW_SHARDS,
  MESSAGE_RATE_LIMIT: () => MESSAGE_RATE_LIMIT,
  PAY_TO_RELAY_ENABLED: () => PAY_TO_RELAY_ENABLED,
  PROTECTED_READ_KINDS: () => PROTECTED_READ_KINDS,
  PUBKEY_RATE_LIMIT: () => PUBKEY_RATE_LIMIT,
  RELAY_ACCESS_PRICE_SATS: () => RELAY_ACCESS_PRICE_SATS,
  REQ_RATE_LIMIT: () => REQ_RATE_LIMIT,
  allowedEventKinds: () => allowedEventKinds,
  allowedNip05Domains: () => allowedNip05Domains,
  allowedPubkeys: () => allowedPubkeys,
  allowedTags: () => allowedTags,
  antiSpamKinds: () => antiSpamKinds,
  blockedContent: () => blockedContent,
  blockedEventKinds: () => blockedEventKinds,
  blockedNip05Domains: () => blockedNip05Domains,
  blockedPubkeys: () => blockedPubkeys,
  blockedTags: () => blockedTags,
  checkValidNip05: () => checkValidNip05,
  containsBlockedContent: () => containsBlockedContent,
  enableAntiSpam: () => enableAntiSpam,
  enableGlobalDuplicateCheck: () => enableGlobalDuplicateCheck,
  excludedRateLimitKinds: () => excludedRateLimitKinds,
  isEventKindAllowed: () => isEventKindAllowed,
  isPubkeyAllowed: () => isPubkeyAllowed,
  isTagAllowed: () => isTagAllowed,
  nip05Users: () => nip05Users,
  pruneProtectedKinds: () => pruneProtectedKinds,
  relayInfo: () => relayInfo,
  relayNpub: () => relayNpub,
  zapRelays: () => zapRelays
});
var relayNpub = "npub16jdfqgazrkapk0yrqm9rdxlnys7ck39c7zmdzxtxqlmmpxg04r0sd733sv";
var PAY_TO_RELAY_ENABLED = true;
var RELAY_ACCESS_PRICE_SATS = 212121;
var AUTH_REQUIRED = true;
var AUTH_TIMEOUT_MS = 6e5;
var relayInfo = {
  name: "Nosflare",
  description: "A serverless Nostr relay through Cloudflare Worker and D1 database",
  pubkey: "d49a9023a21dba1b3c8306ca369bf3243d8b44b8f0b6d1196607f7b0990fa8df",
  contact: "lux@fed.wtf",
  supported_nips: [1, 2, 4, 5, 9, 11, 12, 13, 15, 16, 17, 20, 22, 25, 28, 33, 40, 42, 57, 59, 70],
  software: "https://github.com/Spl0itable/nosflare",
  version: "7.9.46",
  icon: "https://raw.githubusercontent.com/Spl0itable/nosflare/main/images/flare.png",
  // Optional fields (uncomment as needed):
  // banner: "https://example.com/banner.jpg",
  // privacy_policy: "https://example.com/privacy-policy.html",
  // terms_of_service: "https://example.com/terms.html",
  // Relay limitations
  limitation: {
    max_message_length: 524288,
    max_subscriptions: 300,
    max_limit: 500,
    max_subid_length: 64,
    max_event_tags: 5e3,
    max_content_length: 262144,
    min_pow_difficulty: 0,
    auth_required: AUTH_REQUIRED,
    payment_required: PAY_TO_RELAY_ENABLED,
    restricted_writes: PAY_TO_RELAY_ENABLED,
    created_at_upper_limit: 900,
    default_limit: 500
  }
  // Event retention policies (uncomment and configure as needed):
  // retention: [
  //   { kinds: [0, 1, [5, 7], [40, 49]], time: 3600 },
  //   { kinds: [[40000, 49999]], time: 100 },
  //   { kinds: [[30000, 39999]], count: 1000 },
  //   { time: 3600, count: 10000 }
  // ],
  // Content limitations by country (uncomment as needed):
  // relay_countries: ["*"], // Use ["US", "CA", "EU"] for specific countries, ["*"] for global
  // Community preferences (uncomment as needed):
  // language_tags: ["en", "en-419"], // IETF language tags, use ["*"] for all languages
  // tags: ["sfw-only", "bitcoin-only", "anime"], // Community/content tags
  // posting_policy: "https://example.com/posting-policy.html",
  // Payment configuration (added dynamically in handleRelayInfoRequest if PAY_TO_RELAY_ENABLED):
  // payments_url: "https://my-relay/payments",
  // fees: {
  //   admission: [{ amount: 1000000, unit: "msats" }],
  //   subscription: [{ amount: 5000000, unit: "msats", period: 2592000 }],
  //   publication: [{ kinds: [4], amount: 100, unit: "msats" }],
  // }
};
var nip05Users = {
  "Luxas": "d49a9023a21dba1b3c8306ca369bf3243d8b44b8f0b6d1196607f7b0990fa8df"
  // ... more NIP-05 verified users
};
var enableAntiSpam = false;
var enableGlobalDuplicateCheck = false;
var antiSpamKinds = /* @__PURE__ */ new Set([
  0,
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  16,
  17,
  40,
  41,
  42,
  43,
  44,
  64,
  818,
  1021,
  1022,
  1040,
  1059,
  1063,
  1311,
  1617,
  1621,
  1622,
  1630,
  1633,
  1971,
  1984,
  1985,
  1986,
  1987,
  2003,
  2004,
  2022,
  4550,
  5e3,
  5999,
  6e3,
  6999,
  7e3,
  9e3,
  9030,
  9041,
  9467,
  9734,
  9735,
  9802,
  1e4,
  10001,
  10002,
  10003,
  10004,
  10005,
  10006,
  10007,
  10009,
  10015,
  10030,
  10050,
  10063,
  10096,
  13194,
  21e3,
  22242,
  23194,
  23195,
  24133,
  24242,
  27235,
  3e4,
  30001,
  30002,
  30003,
  30004,
  30005,
  30007,
  30008,
  30009,
  30015,
  30017,
  30018,
  30019,
  30020,
  30023,
  30024,
  30030,
  30040,
  30041,
  30063,
  30078,
  30311,
  30315,
  30402,
  30403,
  30617,
  30618,
  30818,
  30819,
  31890,
  31922,
  31923,
  31924,
  31925,
  31989,
  31990,
  34235,
  34236,
  34237,
  34550,
  39e3,
  39001,
  39002,
  39003,
  39004,
  39005,
  39006,
  39007,
  39008,
  39009
  // Add other kinds you want to check for duplicates
]);
var blockedPubkeys = /* @__PURE__ */ new Set([
  "3c7f5948b5d80900046a67d8e3bf4971d6cba013abece1dd542eca223cf3dd3f",
  "fed5c0c3c8fe8f51629a0b39951acdf040fd40f53a327ae79ee69991176ba058",
  "e810fafa1e89cdf80cced8e013938e87e21b699b24c8570537be92aec4b12c18",
  "05aee96dd41429a3ae97a9dac4dfc6867fdfacebca3f3bdc051e5004b0751f01",
  "53a756bb596055219d93e888f71d936ec6c47d960320476c955efd8941af4362"
]);
var allowedPubkeys = /* @__PURE__ */ new Set([
  // ... pubkeys that are explicitly allowed
]);
var blockedEventKinds = /* @__PURE__ */ new Set([
  1064
]);
var allowedEventKinds = /* @__PURE__ */ new Set([
  // ... kinds that are explicitly allowed
]);
var blockedContent = /* @__PURE__ */ new Set([
  "~~ hello world! ~~"
  // ... more blocked content
]);
var checkValidNip05 = false;
var blockedNip05Domains = /* @__PURE__ */ new Set([
  // Add domains that are explicitly blocked
  // "primal.net"
]);
var allowedNip05Domains = /* @__PURE__ */ new Set([
  // Add domains that are explicitly allowed
  // Leave empty to allow all domains (unless blocked)
]);
var blockedTags = /* @__PURE__ */ new Set([
  // ... tags that are explicitly blocked
]);
var allowedTags = /* @__PURE__ */ new Set([
  // "p", "e", "t"
  // ... tags that are explicitly allowed
]);
var PUBKEY_RATE_LIMIT = { rate: 10 / 6e4, capacity: 10 };
var REQ_RATE_LIMIT = { rate: 50 / 6e4, capacity: 50 };
var excludedRateLimitKinds = /* @__PURE__ */ new Set([
  1059
  // ... kinds to exclude from EVENT rate limiting Ex: 1, 2, 3
]);
var MESSAGE_RATE_LIMIT = { rate: 3e3 / 6e4, capacity: 1e3 };
var MAX_CONNECTIONS_PER_IP = 50;
var MAX_CONNECTIONS_PER_SHARD = 2e3;
var MAX_FILTER_VALUES_PER_SHARD = 15e5;
var MAX_OVERFLOW_SHARDS = 20;
var PROTECTED_READ_KINDS = /* @__PURE__ */ new Set([4, 1059]);
var zapRelays = ["wss://relay.damus.io", "wss://relay.primal.net", "wss://nos.lol"];
var DB_PRUNING_ENABLED = true;
var DB_SIZE_THRESHOLD_GB = 9;
var DB_PRUNE_BATCH_SIZE = 1e3;
var DB_PRUNE_TARGET_GB = 8;
var DB_ARCHIVE_ENABLED = true;
var ARCHIVE_SHARD_SIZE_GB = 8;
var pruneProtectedKinds = /* @__PURE__ */ new Set([
  0,
  // Profile metadata
  3,
  // Contact list / follows
  10002
  // Relay list metadata
]);
function isPubkeyAllowed(pubkey) {
  if (allowedPubkeys.size > 0 && !allowedPubkeys.has(pubkey)) {
    return false;
  }
  return !blockedPubkeys.has(pubkey);
}
__name(isPubkeyAllowed, "isPubkeyAllowed");
function isEventKindAllowed(kind) {
  if (allowedEventKinds.size > 0 && !allowedEventKinds.has(kind)) {
    return false;
  }
  return !blockedEventKinds.has(kind);
}
__name(isEventKindAllowed, "isEventKindAllowed");
var normalizedBlockedContent = Array.from(blockedContent, (phrase) => phrase.toLowerCase());
function containsBlockedContent(event) {
  if (normalizedBlockedContent.length === 0)
    return false;
  const haystacks = [event.content.toLowerCase(), ...event.tags.map((tag) => tag.join("").toLowerCase())];
  return normalizedBlockedContent.some((phrase) => haystacks.some((text) => text.includes(phrase)));
}
__name(containsBlockedContent, "containsBlockedContent");
function isTagAllowed(tag) {
  if (allowedTags.size > 0 && !allowedTags.has(tag)) {
    return false;
  }
  return !blockedTags.has(tag);
}
__name(isTagAllowed, "isTagAllowed");
var configuredLimits = relayInfo.limitation ?? {};
var MAX_QUERY_LIMIT = 500;
var LIMITS = {
  messageLength: configuredLimits.max_message_length ?? 524288,
  subscriptions: configuredLimits.max_subscriptions ?? 300,
  subscriptionIdLength: 64,
  filtersPerRequest: 20,
  filterValuesPerRequest: 1e4,
  filterValuesPerSession: 5e4,
  queryLimit: Math.min(configuredLimits.max_limit ?? MAX_QUERY_LIMIT, MAX_QUERY_LIMIT),
  eventTags: configuredLimits.max_event_tags ?? 5e3,
  contentLength: configuredLimits.max_content_length ?? 262144,
  powDifficulty: configuredLimits.min_pow_difficulty ?? 0,
  futureSeconds: configuredLimits.created_at_upper_limit ?? 900,
  authenticatedPubkeys: 20
};

// node_modules/@noble/hashes/esm/crypto.js
var crypto2 = typeof globalThis === "object" && "crypto" in globalThis ? globalThis.crypto : void 0;

// node_modules/@noble/hashes/esm/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array";
}
__name(isBytes, "isBytes");
function anumber(n) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new Error("positive integer expected, got " + n);
}
__name(anumber, "anumber");
function abytes(b, ...lengths) {
  if (!isBytes(b))
    throw new Error("Uint8Array expected");
  if (lengths.length > 0 && !lengths.includes(b.length))
    throw new Error("Uint8Array expected of length " + lengths + ", got length=" + b.length);
}
__name(abytes, "abytes");
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new Error("Hash should be wrapped by utils.createHasher");
  anumber(h.outputLen);
  anumber(h.blockLen);
}
__name(ahash, "ahash");
function aexists(instance, checkFinished = true) {
  if (instance.destroyed)
    throw new Error("Hash instance has been destroyed");
  if (checkFinished && instance.finished)
    throw new Error("Hash#digest() has already been called");
}
__name(aexists, "aexists");
function aoutput(out, instance) {
  abytes(out);
  const min = instance.outputLen;
  if (out.length < min) {
    throw new Error("digestInto() expects output buffer of length at least " + min);
  }
}
__name(aoutput, "aoutput");
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
__name(clean, "clean");
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
__name(createView, "createView");
function rotr(word, shift) {
  return word << 32 - shift | word >>> shift;
}
__name(rotr, "rotr");
var hasHexBuiltin = /* @__PURE__ */ (() => (
  // @ts-ignore
  typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
))();
var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function bytesToHex(bytes) {
  abytes(bytes);
  if (hasHexBuiltin)
    return bytes.toHex();
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += hexes[bytes[i]];
  }
  return hex;
}
__name(bytesToHex, "bytesToHex");
var asciis = { _0: 48, _9: 57, A: 65, F: 70, a: 97, f: 102 };
function asciiToBase16(ch) {
  if (ch >= asciis._0 && ch <= asciis._9)
    return ch - asciis._0;
  if (ch >= asciis.A && ch <= asciis.F)
    return ch - (asciis.A - 10);
  if (ch >= asciis.a && ch <= asciis.f)
    return ch - (asciis.a - 10);
  return;
}
__name(asciiToBase16, "asciiToBase16");
function hexToBytes(hex) {
  if (typeof hex !== "string")
    throw new Error("hex string expected, got " + typeof hex);
  if (hasHexBuiltin)
    return Uint8Array.fromHex(hex);
  const hl = hex.length;
  const al = hl / 2;
  if (hl % 2)
    throw new Error("hex string expected, got unpadded hex of length " + hl);
  const array = new Uint8Array(al);
  for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
    const n1 = asciiToBase16(hex.charCodeAt(hi));
    const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
    if (n1 === void 0 || n2 === void 0) {
      const char = hex[hi] + hex[hi + 1];
      throw new Error('hex string expected, got non-hex character "' + char + '" at index ' + hi);
    }
    array[ai] = n1 * 16 + n2;
  }
  return array;
}
__name(hexToBytes, "hexToBytes");
function utf8ToBytes(str) {
  if (typeof str !== "string")
    throw new Error("string expected");
  return new Uint8Array(new TextEncoder().encode(str));
}
__name(utf8ToBytes, "utf8ToBytes");
function toBytes(data) {
  if (typeof data === "string")
    data = utf8ToBytes(data);
  abytes(data);
  return data;
}
__name(toBytes, "toBytes");
function concatBytes(...arrays) {
  let sum = 0;
  for (let i = 0; i < arrays.length; i++) {
    const a = arrays[i];
    abytes(a);
    sum += a.length;
  }
  const res = new Uint8Array(sum);
  for (let i = 0, pad = 0; i < arrays.length; i++) {
    const a = arrays[i];
    res.set(a, pad);
    pad += a.length;
  }
  return res;
}
__name(concatBytes, "concatBytes");
var _Hash = class _Hash {
};
__name(_Hash, "Hash");
var Hash = _Hash;
function createHasher(hashCons) {
  const hashC = /* @__PURE__ */ __name((msg) => hashCons().update(toBytes(msg)).digest(), "hashC");
  const tmp = hashCons();
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.create = () => hashCons();
  return hashC;
}
__name(createHasher, "createHasher");
function randomBytes(bytesLength = 32) {
  if (crypto2 && typeof crypto2.getRandomValues === "function") {
    return crypto2.getRandomValues(new Uint8Array(bytesLength));
  }
  if (crypto2 && typeof crypto2.randomBytes === "function") {
    return Uint8Array.from(crypto2.randomBytes(bytesLength));
  }
  throw new Error("crypto.getRandomValues must be defined");
}
__name(randomBytes, "randomBytes");

// node_modules/@noble/hashes/esm/_md.js
function setBigUint64(view, byteOffset, value, isLE) {
  if (typeof view.setBigUint64 === "function")
    return view.setBigUint64(byteOffset, value, isLE);
  const _32n = BigInt(32);
  const _u32_max = BigInt(4294967295);
  const wh = Number(value >> _32n & _u32_max);
  const wl = Number(value & _u32_max);
  const h = isLE ? 4 : 0;
  const l = isLE ? 0 : 4;
  view.setUint32(byteOffset + h, wh, isLE);
  view.setUint32(byteOffset + l, wl, isLE);
}
__name(setBigUint64, "setBigUint64");
function Chi(a, b, c) {
  return a & b ^ ~a & c;
}
__name(Chi, "Chi");
function Maj(a, b, c) {
  return a & b ^ a & c ^ b & c;
}
__name(Maj, "Maj");
var _HashMD = class _HashMD extends Hash {
  constructor(blockLen, outputLen, padOffset, isLE) {
    super();
    this.finished = false;
    this.length = 0;
    this.pos = 0;
    this.destroyed = false;
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView(this.buffer);
  }
  update(data) {
    aexists(this);
    data = toBytes(data);
    abytes(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        const dataView = createView(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        continue;
      }
      buffer.set(data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
      }
    }
    this.length += data.length;
    this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    clean(this.buffer.subarray(pos));
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      pos = 0;
    }
    for (let i = pos; i < blockLen; i++)
      buffer[i] = 0;
    setBigUint64(view, blockLen - 8, BigInt(this.length * 8), isLE);
    this.process(view, 0);
    const oview = createView(out);
    const len = this.outputLen;
    if (len % 4)
      throw new Error("_sha2: outputLen should be aligned to 32bit");
    const outLen = len / 4;
    const state = this.get();
    if (outLen > state.length)
      throw new Error("_sha2: outputLen bigger than state");
    for (let i = 0; i < outLen; i++)
      oview.setUint32(4 * i, state[i], isLE);
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneInto(to) {
    to || (to = new this.constructor());
    to.set(...this.get());
    const { blockLen, buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (length % blockLen)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
__name(_HashMD, "HashMD");
var HashMD = _HashMD;
var SHA256_IV = /* @__PURE__ */ Uint32Array.from([
  1779033703,
  3144134277,
  1013904242,
  2773480762,
  1359893119,
  2600822924,
  528734635,
  1541459225
]);

// node_modules/@noble/hashes/esm/sha2.js
var SHA256_K = /* @__PURE__ */ Uint32Array.from([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
var SHA256_W = /* @__PURE__ */ new Uint32Array(64);
var _SHA256 = class _SHA256 extends HashMD {
  constructor(outputLen = 32) {
    super(64, outputLen, 8, false);
    this.A = SHA256_IV[0] | 0;
    this.B = SHA256_IV[1] | 0;
    this.C = SHA256_IV[2] | 0;
    this.D = SHA256_IV[3] | 0;
    this.E = SHA256_IV[4] | 0;
    this.F = SHA256_IV[5] | 0;
    this.G = SHA256_IV[6] | 0;
    this.H = SHA256_IV[7] | 0;
  }
  get() {
    const { A, B, C, D, E, F, G, H } = this;
    return [A, B, C, D, E, F, G, H];
  }
  // prettier-ignore
  set(A, B, C, D, E, F, G, H) {
    this.A = A | 0;
    this.B = B | 0;
    this.C = C | 0;
    this.D = D | 0;
    this.E = E | 0;
    this.F = F | 0;
    this.G = G | 0;
    this.H = H | 0;
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      SHA256_W[i] = view.getUint32(offset, false);
    for (let i = 16; i < 64; i++) {
      const W15 = SHA256_W[i - 15];
      const W2 = SHA256_W[i - 2];
      const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
      const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
      SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
    }
    let { A, B, C, D, E, F, G, H } = this;
    for (let i = 0; i < 64; i++) {
      const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
      const T1 = H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i] | 0;
      const sigma0 = rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22);
      const T2 = sigma0 + Maj(A, B, C) | 0;
      H = G;
      G = F;
      F = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
    }
    A = A + this.A | 0;
    B = B + this.B | 0;
    C = C + this.C | 0;
    D = D + this.D | 0;
    E = E + this.E | 0;
    F = F + this.F | 0;
    G = G + this.G | 0;
    H = H + this.H | 0;
    this.set(A, B, C, D, E, F, G, H);
  }
  roundClean() {
    clean(SHA256_W);
  }
  destroy() {
    this.set(0, 0, 0, 0, 0, 0, 0, 0);
    clean(this.buffer);
  }
};
__name(_SHA256, "SHA256");
var SHA256 = _SHA256;
var sha256 = /* @__PURE__ */ createHasher(() => new SHA256());

// node_modules/@noble/hashes/esm/hmac.js
var _HMAC = class _HMAC extends Hash {
  constructor(hash, _key) {
    super();
    this.finished = false;
    this.destroyed = false;
    ahash(hash);
    const key = toBytes(_key);
    this.iHash = hash.create();
    if (typeof this.iHash.update !== "function")
      throw new Error("Expected instance of class which extends utils.Hash");
    this.blockLen = this.iHash.blockLen;
    this.outputLen = this.iHash.outputLen;
    const blockLen = this.blockLen;
    const pad = new Uint8Array(blockLen);
    pad.set(key.length > blockLen ? hash.create().update(key).digest() : key);
    for (let i = 0; i < pad.length; i++)
      pad[i] ^= 54;
    this.iHash.update(pad);
    this.oHash = hash.create();
    for (let i = 0; i < pad.length; i++)
      pad[i] ^= 54 ^ 92;
    this.oHash.update(pad);
    clean(pad);
  }
  update(buf) {
    aexists(this);
    this.iHash.update(buf);
    return this;
  }
  digestInto(out) {
    aexists(this);
    abytes(out, this.outputLen);
    this.finished = true;
    this.iHash.digestInto(out);
    this.oHash.update(out);
    this.oHash.digestInto(out);
    this.destroy();
  }
  digest() {
    const out = new Uint8Array(this.oHash.outputLen);
    this.digestInto(out);
    return out;
  }
  _cloneInto(to) {
    to || (to = Object.create(Object.getPrototypeOf(this), {}));
    const { oHash, iHash, finished, destroyed, blockLen, outputLen } = this;
    to = to;
    to.finished = finished;
    to.destroyed = destroyed;
    to.blockLen = blockLen;
    to.outputLen = outputLen;
    to.oHash = oHash._cloneInto(to.oHash);
    to.iHash = iHash._cloneInto(to.iHash);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
  destroy() {
    this.destroyed = true;
    this.oHash.destroy();
    this.iHash.destroy();
  }
};
__name(_HMAC, "HMAC");
var HMAC = _HMAC;
var hmac = /* @__PURE__ */ __name((hash, key, message) => new HMAC(hash, key).update(message).digest(), "hmac");
hmac.create = (hash, key) => new HMAC(hash, key);

// node_modules/@noble/curves/esm/utils.js
var _0n = /* @__PURE__ */ BigInt(0);
var _1n = /* @__PURE__ */ BigInt(1);
function _abool2(value, title = "") {
  if (typeof value !== "boolean") {
    const prefix = title && `"${title}"`;
    throw new Error(prefix + "expected boolean, got type=" + typeof value);
  }
  return value;
}
__name(_abool2, "_abool2");
function _abytes2(value, length, title = "") {
  const bytes = isBytes(value);
  const len = value?.length;
  const needsLen = length !== void 0;
  if (!bytes || needsLen && len !== length) {
    const prefix = title && `"${title}" `;
    const ofLen = needsLen ? ` of length ${length}` : "";
    const got = bytes ? `length=${len}` : `type=${typeof value}`;
    throw new Error(prefix + "expected Uint8Array" + ofLen + ", got " + got);
  }
  return value;
}
__name(_abytes2, "_abytes2");
function numberToHexUnpadded(num2) {
  const hex = num2.toString(16);
  return hex.length & 1 ? "0" + hex : hex;
}
__name(numberToHexUnpadded, "numberToHexUnpadded");
function hexToNumber(hex) {
  if (typeof hex !== "string")
    throw new Error("hex string expected, got " + typeof hex);
  return hex === "" ? _0n : BigInt("0x" + hex);
}
__name(hexToNumber, "hexToNumber");
function bytesToNumberBE(bytes) {
  return hexToNumber(bytesToHex(bytes));
}
__name(bytesToNumberBE, "bytesToNumberBE");
function bytesToNumberLE(bytes) {
  abytes(bytes);
  return hexToNumber(bytesToHex(Uint8Array.from(bytes).reverse()));
}
__name(bytesToNumberLE, "bytesToNumberLE");
function numberToBytesBE(n, len) {
  return hexToBytes(n.toString(16).padStart(len * 2, "0"));
}
__name(numberToBytesBE, "numberToBytesBE");
function numberToBytesLE(n, len) {
  return numberToBytesBE(n, len).reverse();
}
__name(numberToBytesLE, "numberToBytesLE");
function ensureBytes(title, hex, expectedLength) {
  let res;
  if (typeof hex === "string") {
    try {
      res = hexToBytes(hex);
    } catch (e) {
      throw new Error(title + " must be hex string or Uint8Array, cause: " + e);
    }
  } else if (isBytes(hex)) {
    res = Uint8Array.from(hex);
  } else {
    throw new Error(title + " must be hex string or Uint8Array");
  }
  const len = res.length;
  if (typeof expectedLength === "number" && len !== expectedLength)
    throw new Error(title + " of length " + expectedLength + " expected, got " + len);
  return res;
}
__name(ensureBytes, "ensureBytes");
var isPosBig = /* @__PURE__ */ __name((n) => typeof n === "bigint" && _0n <= n, "isPosBig");
function inRange(n, min, max) {
  return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
}
__name(inRange, "inRange");
function aInRange(title, n, min, max) {
  if (!inRange(n, min, max))
    throw new Error("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
}
__name(aInRange, "aInRange");
function bitLen(n) {
  let len;
  for (len = 0; n > _0n; n >>= _1n, len += 1)
    ;
  return len;
}
__name(bitLen, "bitLen");
var bitMask = /* @__PURE__ */ __name((n) => (_1n << BigInt(n)) - _1n, "bitMask");
function createHmacDrbg(hashLen, qByteLen, hmacFn) {
  if (typeof hashLen !== "number" || hashLen < 2)
    throw new Error("hashLen must be a number");
  if (typeof qByteLen !== "number" || qByteLen < 2)
    throw new Error("qByteLen must be a number");
  if (typeof hmacFn !== "function")
    throw new Error("hmacFn must be a function");
  const u8n = /* @__PURE__ */ __name((len) => new Uint8Array(len), "u8n");
  const u8of = /* @__PURE__ */ __name((byte) => Uint8Array.of(byte), "u8of");
  let v = u8n(hashLen);
  let k = u8n(hashLen);
  let i = 0;
  const reset = /* @__PURE__ */ __name(() => {
    v.fill(1);
    k.fill(0);
    i = 0;
  }, "reset");
  const h = /* @__PURE__ */ __name((...b) => hmacFn(k, v, ...b), "h");
  const reseed = /* @__PURE__ */ __name((seed = u8n(0)) => {
    k = h(u8of(0), seed);
    v = h();
    if (seed.length === 0)
      return;
    k = h(u8of(1), seed);
    v = h();
  }, "reseed");
  const gen = /* @__PURE__ */ __name(() => {
    if (i++ >= 1e3)
      throw new Error("drbg: tried 1000 values");
    let len = 0;
    const out = [];
    while (len < qByteLen) {
      v = h();
      const sl = v.slice();
      out.push(sl);
      len += v.length;
    }
    return concatBytes(...out);
  }, "gen");
  const genUntil = /* @__PURE__ */ __name((seed, pred) => {
    reset();
    reseed(seed);
    let res = void 0;
    while (!(res = pred(gen())))
      reseed();
    reset();
    return res;
  }, "genUntil");
  return genUntil;
}
__name(createHmacDrbg, "createHmacDrbg");
function _validateObject(object, fields, optFields = {}) {
  if (!object || typeof object !== "object")
    throw new Error("expected valid options object");
  function checkField(fieldName, expectedType, isOpt) {
    const val = object[fieldName];
    if (isOpt && val === void 0)
      return;
    const current = typeof val;
    if (current !== expectedType || val === null)
      throw new Error(`param "${fieldName}" is invalid: expected ${expectedType}, got ${current}`);
  }
  __name(checkField, "checkField");
  Object.entries(fields).forEach(([k, v]) => checkField(k, v, false));
  Object.entries(optFields).forEach(([k, v]) => checkField(k, v, true));
}
__name(_validateObject, "_validateObject");
function memoized(fn) {
  const map = /* @__PURE__ */ new WeakMap();
  return (arg, ...args) => {
    const val = map.get(arg);
    if (val !== void 0)
      return val;
    const computed = fn(arg, ...args);
    map.set(arg, computed);
    return computed;
  };
}
__name(memoized, "memoized");

// node_modules/@noble/curves/esm/abstract/modular.js
var _0n2 = BigInt(0);
var _1n2 = BigInt(1);
var _2n = /* @__PURE__ */ BigInt(2);
var _3n = /* @__PURE__ */ BigInt(3);
var _4n = /* @__PURE__ */ BigInt(4);
var _5n = /* @__PURE__ */ BigInt(5);
var _7n = /* @__PURE__ */ BigInt(7);
var _8n = /* @__PURE__ */ BigInt(8);
var _9n = /* @__PURE__ */ BigInt(9);
var _16n = /* @__PURE__ */ BigInt(16);
function mod(a, b) {
  const result = a % b;
  return result >= _0n2 ? result : b + result;
}
__name(mod, "mod");
function pow2(x, power, modulo) {
  let res = x;
  while (power-- > _0n2) {
    res *= res;
    res %= modulo;
  }
  return res;
}
__name(pow2, "pow2");
function invert(number, modulo) {
  if (number === _0n2)
    throw new Error("invert: expected non-zero number");
  if (modulo <= _0n2)
    throw new Error("invert: expected positive modulus, got " + modulo);
  let a = mod(number, modulo);
  let b = modulo;
  let x = _0n2, y = _1n2, u = _1n2, v = _0n2;
  while (a !== _0n2) {
    const q = b / a;
    const r = b % a;
    const m = x - u * q;
    const n = y - v * q;
    b = a, a = r, x = u, y = v, u = m, v = n;
  }
  const gcd = b;
  if (gcd !== _1n2)
    throw new Error("invert: does not exist");
  return mod(x, modulo);
}
__name(invert, "invert");
function assertIsSquare(Fp, root, n) {
  if (!Fp.eql(Fp.sqr(root), n))
    throw new Error("Cannot find square root");
}
__name(assertIsSquare, "assertIsSquare");
function sqrt3mod4(Fp, n) {
  const p1div4 = (Fp.ORDER + _1n2) / _4n;
  const root = Fp.pow(n, p1div4);
  assertIsSquare(Fp, root, n);
  return root;
}
__name(sqrt3mod4, "sqrt3mod4");
function sqrt5mod8(Fp, n) {
  const p5div8 = (Fp.ORDER - _5n) / _8n;
  const n2 = Fp.mul(n, _2n);
  const v = Fp.pow(n2, p5div8);
  const nv = Fp.mul(n, v);
  const i = Fp.mul(Fp.mul(nv, _2n), v);
  const root = Fp.mul(nv, Fp.sub(i, Fp.ONE));
  assertIsSquare(Fp, root, n);
  return root;
}
__name(sqrt5mod8, "sqrt5mod8");
function sqrt9mod16(P) {
  const Fp_ = Field(P);
  const tn = tonelliShanks(P);
  const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
  const c2 = tn(Fp_, c1);
  const c3 = tn(Fp_, Fp_.neg(c1));
  const c4 = (P + _7n) / _16n;
  return (Fp, n) => {
    let tv1 = Fp.pow(n, c4);
    let tv2 = Fp.mul(tv1, c1);
    const tv3 = Fp.mul(tv1, c2);
    const tv4 = Fp.mul(tv1, c3);
    const e1 = Fp.eql(Fp.sqr(tv2), n);
    const e2 = Fp.eql(Fp.sqr(tv3), n);
    tv1 = Fp.cmov(tv1, tv2, e1);
    tv2 = Fp.cmov(tv4, tv3, e2);
    const e3 = Fp.eql(Fp.sqr(tv2), n);
    const root = Fp.cmov(tv1, tv2, e3);
    assertIsSquare(Fp, root, n);
    return root;
  };
}
__name(sqrt9mod16, "sqrt9mod16");
function tonelliShanks(P) {
  if (P < _3n)
    throw new Error("sqrt is not defined for small field");
  let Q = P - _1n2;
  let S = 0;
  while (Q % _2n === _0n2) {
    Q /= _2n;
    S++;
  }
  let Z = _2n;
  const _Fp = Field(P);
  while (FpLegendre(_Fp, Z) === 1) {
    if (Z++ > 1e3)
      throw new Error("Cannot find square root: probably non-prime P");
  }
  if (S === 1)
    return sqrt3mod4;
  let cc = _Fp.pow(Z, Q);
  const Q1div2 = (Q + _1n2) / _2n;
  return /* @__PURE__ */ __name(function tonelliSlow(Fp, n) {
    if (Fp.is0(n))
      return n;
    if (FpLegendre(Fp, n) !== 1)
      throw new Error("Cannot find square root");
    let M = S;
    let c = Fp.mul(Fp.ONE, cc);
    let t = Fp.pow(n, Q);
    let R = Fp.pow(n, Q1div2);
    while (!Fp.eql(t, Fp.ONE)) {
      if (Fp.is0(t))
        return Fp.ZERO;
      let i = 1;
      let t_tmp = Fp.sqr(t);
      while (!Fp.eql(t_tmp, Fp.ONE)) {
        i++;
        t_tmp = Fp.sqr(t_tmp);
        if (i === M)
          throw new Error("Cannot find square root");
      }
      const exponent = _1n2 << BigInt(M - i - 1);
      const b = Fp.pow(c, exponent);
      M = i;
      c = Fp.sqr(b);
      t = Fp.mul(t, c);
      R = Fp.mul(R, b);
    }
    return R;
  }, "tonelliSlow");
}
__name(tonelliShanks, "tonelliShanks");
function FpSqrt(P) {
  if (P % _4n === _3n)
    return sqrt3mod4;
  if (P % _8n === _5n)
    return sqrt5mod8;
  if (P % _16n === _9n)
    return sqrt9mod16(P);
  return tonelliShanks(P);
}
__name(FpSqrt, "FpSqrt");
var FIELD_FIELDS = [
  "create",
  "isValid",
  "is0",
  "neg",
  "inv",
  "sqrt",
  "sqr",
  "eql",
  "add",
  "sub",
  "mul",
  "pow",
  "div",
  "addN",
  "subN",
  "mulN",
  "sqrN"
];
function validateField(field) {
  const initial = {
    ORDER: "bigint",
    MASK: "bigint",
    BYTES: "number",
    BITS: "number"
  };
  const opts = FIELD_FIELDS.reduce((map, val) => {
    map[val] = "function";
    return map;
  }, initial);
  _validateObject(field, opts);
  return field;
}
__name(validateField, "validateField");
function FpPow(Fp, num2, power) {
  if (power < _0n2)
    throw new Error("invalid exponent, negatives unsupported");
  if (power === _0n2)
    return Fp.ONE;
  if (power === _1n2)
    return num2;
  let p = Fp.ONE;
  let d = num2;
  while (power > _0n2) {
    if (power & _1n2)
      p = Fp.mul(p, d);
    d = Fp.sqr(d);
    power >>= _1n2;
  }
  return p;
}
__name(FpPow, "FpPow");
function FpInvertBatch(Fp, nums, passZero = false) {
  const inverted = new Array(nums.length).fill(passZero ? Fp.ZERO : void 0);
  const multipliedAcc = nums.reduce((acc, num2, i) => {
    if (Fp.is0(num2))
      return acc;
    inverted[i] = acc;
    return Fp.mul(acc, num2);
  }, Fp.ONE);
  const invertedAcc = Fp.inv(multipliedAcc);
  nums.reduceRight((acc, num2, i) => {
    if (Fp.is0(num2))
      return acc;
    inverted[i] = Fp.mul(acc, inverted[i]);
    return Fp.mul(acc, num2);
  }, invertedAcc);
  return inverted;
}
__name(FpInvertBatch, "FpInvertBatch");
function FpLegendre(Fp, n) {
  const p1mod2 = (Fp.ORDER - _1n2) / _2n;
  const powered = Fp.pow(n, p1mod2);
  const yes = Fp.eql(powered, Fp.ONE);
  const zero = Fp.eql(powered, Fp.ZERO);
  const no = Fp.eql(powered, Fp.neg(Fp.ONE));
  if (!yes && !zero && !no)
    throw new Error("invalid Legendre symbol result");
  return yes ? 1 : zero ? 0 : -1;
}
__name(FpLegendre, "FpLegendre");
function nLength(n, nBitLength) {
  if (nBitLength !== void 0)
    anumber(nBitLength);
  const _nBitLength = nBitLength !== void 0 ? nBitLength : n.toString(2).length;
  const nByteLength = Math.ceil(_nBitLength / 8);
  return { nBitLength: _nBitLength, nByteLength };
}
__name(nLength, "nLength");
function Field(ORDER, bitLenOrOpts, isLE = false, opts = {}) {
  if (ORDER <= _0n2)
    throw new Error("invalid field: expected ORDER > 0, got " + ORDER);
  let _nbitLength = void 0;
  let _sqrt = void 0;
  let modFromBytes = false;
  let allowedLengths = void 0;
  if (typeof bitLenOrOpts === "object" && bitLenOrOpts != null) {
    if (opts.sqrt || isLE)
      throw new Error("cannot specify opts in two arguments");
    const _opts = bitLenOrOpts;
    if (_opts.BITS)
      _nbitLength = _opts.BITS;
    if (_opts.sqrt)
      _sqrt = _opts.sqrt;
    if (typeof _opts.isLE === "boolean")
      isLE = _opts.isLE;
    if (typeof _opts.modFromBytes === "boolean")
      modFromBytes = _opts.modFromBytes;
    allowedLengths = _opts.allowedLengths;
  } else {
    if (typeof bitLenOrOpts === "number")
      _nbitLength = bitLenOrOpts;
    if (opts.sqrt)
      _sqrt = opts.sqrt;
  }
  const { nBitLength: BITS, nByteLength: BYTES } = nLength(ORDER, _nbitLength);
  if (BYTES > 2048)
    throw new Error("invalid field: expected ORDER of <= 2048 bytes");
  let sqrtP;
  const f = Object.freeze({
    ORDER,
    isLE,
    BITS,
    BYTES,
    MASK: bitMask(BITS),
    ZERO: _0n2,
    ONE: _1n2,
    allowedLengths,
    create: (num2) => mod(num2, ORDER),
    isValid: (num2) => {
      if (typeof num2 !== "bigint")
        throw new Error("invalid field element: expected bigint, got " + typeof num2);
      return _0n2 <= num2 && num2 < ORDER;
    },
    is0: (num2) => num2 === _0n2,
    // is valid and invertible
    isValidNot0: (num2) => !f.is0(num2) && f.isValid(num2),
    isOdd: (num2) => (num2 & _1n2) === _1n2,
    neg: (num2) => mod(-num2, ORDER),
    eql: (lhs, rhs) => lhs === rhs,
    sqr: (num2) => mod(num2 * num2, ORDER),
    add: (lhs, rhs) => mod(lhs + rhs, ORDER),
    sub: (lhs, rhs) => mod(lhs - rhs, ORDER),
    mul: (lhs, rhs) => mod(lhs * rhs, ORDER),
    pow: (num2, power) => FpPow(f, num2, power),
    div: (lhs, rhs) => mod(lhs * invert(rhs, ORDER), ORDER),
    // Same as above, but doesn't normalize
    sqrN: (num2) => num2 * num2,
    addN: (lhs, rhs) => lhs + rhs,
    subN: (lhs, rhs) => lhs - rhs,
    mulN: (lhs, rhs) => lhs * rhs,
    inv: (num2) => invert(num2, ORDER),
    sqrt: _sqrt || ((n) => {
      if (!sqrtP)
        sqrtP = FpSqrt(ORDER);
      return sqrtP(f, n);
    }),
    toBytes: (num2) => isLE ? numberToBytesLE(num2, BYTES) : numberToBytesBE(num2, BYTES),
    fromBytes: (bytes, skipValidation = true) => {
      if (allowedLengths) {
        if (!allowedLengths.includes(bytes.length) || bytes.length > BYTES) {
          throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes.length);
        }
        const padded = new Uint8Array(BYTES);
        padded.set(bytes, isLE ? 0 : padded.length - bytes.length);
        bytes = padded;
      }
      if (bytes.length !== BYTES)
        throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes.length);
      let scalar = isLE ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes);
      if (modFromBytes)
        scalar = mod(scalar, ORDER);
      if (!skipValidation) {
        if (!f.isValid(scalar))
          throw new Error("invalid field element: outside of range 0..ORDER");
      }
      return scalar;
    },
    // TODO: we don't need it here, move out to separate fn
    invertBatch: (lst) => FpInvertBatch(f, lst),
    // We can't move this out because Fp6, Fp12 implement it
    // and it's unclear what to return in there.
    cmov: (a, b, c) => c ? b : a
  });
  return Object.freeze(f);
}
__name(Field, "Field");
function getFieldBytesLength(fieldOrder) {
  if (typeof fieldOrder !== "bigint")
    throw new Error("field order must be bigint");
  const bitLength = fieldOrder.toString(2).length;
  return Math.ceil(bitLength / 8);
}
__name(getFieldBytesLength, "getFieldBytesLength");
function getMinHashLength(fieldOrder) {
  const length = getFieldBytesLength(fieldOrder);
  return length + Math.ceil(length / 2);
}
__name(getMinHashLength, "getMinHashLength");
function mapHashToField(key, fieldOrder, isLE = false) {
  const len = key.length;
  const fieldLen = getFieldBytesLength(fieldOrder);
  const minLen = getMinHashLength(fieldOrder);
  if (len < 16 || len < minLen || len > 1024)
    throw new Error("expected " + minLen + "-1024 bytes of input, got " + len);
  const num2 = isLE ? bytesToNumberLE(key) : bytesToNumberBE(key);
  const reduced = mod(num2, fieldOrder - _1n2) + _1n2;
  return isLE ? numberToBytesLE(reduced, fieldLen) : numberToBytesBE(reduced, fieldLen);
}
__name(mapHashToField, "mapHashToField");

// node_modules/@noble/curves/esm/abstract/curve.js
var _0n3 = BigInt(0);
var _1n3 = BigInt(1);
function negateCt(condition, item) {
  const neg = item.negate();
  return condition ? neg : item;
}
__name(negateCt, "negateCt");
function normalizeZ(c, points) {
  const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
  return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
}
__name(normalizeZ, "normalizeZ");
function validateW(W, bits) {
  if (!Number.isSafeInteger(W) || W <= 0 || W > bits)
    throw new Error("invalid window size, expected [1.." + bits + "], got W=" + W);
}
__name(validateW, "validateW");
function calcWOpts(W, scalarBits) {
  validateW(W, scalarBits);
  const windows = Math.ceil(scalarBits / W) + 1;
  const windowSize = 2 ** (W - 1);
  const maxNumber = 2 ** W;
  const mask = bitMask(W);
  const shiftBy = BigInt(W);
  return { windows, windowSize, mask, maxNumber, shiftBy };
}
__name(calcWOpts, "calcWOpts");
function calcOffsets(n, window, wOpts) {
  const { windowSize, mask, maxNumber, shiftBy } = wOpts;
  let wbits = Number(n & mask);
  let nextN = n >> shiftBy;
  if (wbits > windowSize) {
    wbits -= maxNumber;
    nextN += _1n3;
  }
  const offsetStart = window * windowSize;
  const offset = offsetStart + Math.abs(wbits) - 1;
  const isZero = wbits === 0;
  const isNeg = wbits < 0;
  const isNegF = window % 2 !== 0;
  const offsetF = offsetStart;
  return { nextN, offset, isZero, isNeg, isNegF, offsetF };
}
__name(calcOffsets, "calcOffsets");
function validateMSMPoints(points, c) {
  if (!Array.isArray(points))
    throw new Error("array expected");
  points.forEach((p, i) => {
    if (!(p instanceof c))
      throw new Error("invalid point at index " + i);
  });
}
__name(validateMSMPoints, "validateMSMPoints");
function validateMSMScalars(scalars, field) {
  if (!Array.isArray(scalars))
    throw new Error("array of scalars expected");
  scalars.forEach((s, i) => {
    if (!field.isValid(s))
      throw new Error("invalid scalar at index " + i);
  });
}
__name(validateMSMScalars, "validateMSMScalars");
var pointPrecomputes = /* @__PURE__ */ new WeakMap();
var pointWindowSizes = /* @__PURE__ */ new WeakMap();
function getW(P) {
  return pointWindowSizes.get(P) || 1;
}
__name(getW, "getW");
function assert0(n) {
  if (n !== _0n3)
    throw new Error("invalid wNAF");
}
__name(assert0, "assert0");
var _wNAF = class _wNAF {
  // Parametrized with a given Point class (not individual point)
  constructor(Point, bits) {
    this.BASE = Point.BASE;
    this.ZERO = Point.ZERO;
    this.Fn = Point.Fn;
    this.bits = bits;
  }
  // non-const time multiplication ladder
  _unsafeLadder(elm, n, p = this.ZERO) {
    let d = elm;
    while (n > _0n3) {
      if (n & _1n3)
        p = p.add(d);
      d = d.double();
      n >>= _1n3;
    }
    return p;
  }
  /**
   * Creates a wNAF precomputation window. Used for caching.
   * Default window size is set by `utils.precompute()` and is equal to 8.
   * Number of precomputed points depends on the curve size:
   * 2^(𝑊−1) * (Math.ceil(𝑛 / 𝑊) + 1), where:
   * - 𝑊 is the window size
   * - 𝑛 is the bitlength of the curve order.
   * For a 256-bit curve and window size 8, the number of precomputed points is 128 * 33 = 4224.
   * @param point Point instance
   * @param W window size
   * @returns precomputed point tables flattened to a single array
   */
  precomputeWindow(point, W) {
    const { windows, windowSize } = calcWOpts(W, this.bits);
    const points = [];
    let p = point;
    let base = p;
    for (let window = 0; window < windows; window++) {
      base = p;
      points.push(base);
      for (let i = 1; i < windowSize; i++) {
        base = base.add(p);
        points.push(base);
      }
      p = base.double();
    }
    return points;
  }
  /**
   * Implements ec multiplication using precomputed tables and w-ary non-adjacent form.
   * More compact implementation:
   * https://github.com/paulmillr/noble-secp256k1/blob/47cb1669b6e506ad66b35fe7d76132ae97465da2/index.ts#L502-L541
   * @returns real and fake (for const-time) points
   */
  wNAF(W, precomputes, n) {
    if (!this.Fn.isValid(n))
      throw new Error("invalid scalar");
    let p = this.ZERO;
    let f = this.BASE;
    const wo = calcWOpts(W, this.bits);
    for (let window = 0; window < wo.windows; window++) {
      const { nextN, offset, isZero, isNeg, isNegF, offsetF } = calcOffsets(n, window, wo);
      n = nextN;
      if (isZero) {
        f = f.add(negateCt(isNegF, precomputes[offsetF]));
      } else {
        p = p.add(negateCt(isNeg, precomputes[offset]));
      }
    }
    assert0(n);
    return { p, f };
  }
  /**
   * Implements ec unsafe (non const-time) multiplication using precomputed tables and w-ary non-adjacent form.
   * @param acc accumulator point to add result of multiplication
   * @returns point
   */
  wNAFUnsafe(W, precomputes, n, acc = this.ZERO) {
    const wo = calcWOpts(W, this.bits);
    for (let window = 0; window < wo.windows; window++) {
      if (n === _0n3)
        break;
      const { nextN, offset, isZero, isNeg } = calcOffsets(n, window, wo);
      n = nextN;
      if (isZero) {
        continue;
      } else {
        const item = precomputes[offset];
        acc = acc.add(isNeg ? item.negate() : item);
      }
    }
    assert0(n);
    return acc;
  }
  getPrecomputes(W, point, transform) {
    let comp = pointPrecomputes.get(point);
    if (!comp) {
      comp = this.precomputeWindow(point, W);
      if (W !== 1) {
        if (typeof transform === "function")
          comp = transform(comp);
        pointPrecomputes.set(point, comp);
      }
    }
    return comp;
  }
  cached(point, scalar, transform) {
    const W = getW(point);
    return this.wNAF(W, this.getPrecomputes(W, point, transform), scalar);
  }
  unsafe(point, scalar, transform, prev) {
    const W = getW(point);
    if (W === 1)
      return this._unsafeLadder(point, scalar, prev);
    return this.wNAFUnsafe(W, this.getPrecomputes(W, point, transform), scalar, prev);
  }
  // We calculate precomputes for elliptic curve point multiplication
  // using windowed method. This specifies window size and
  // stores precomputed values. Usually only base point would be precomputed.
  createCache(P, W) {
    validateW(W, this.bits);
    pointWindowSizes.set(P, W);
    pointPrecomputes.delete(P);
  }
  hasCache(elm) {
    return getW(elm) !== 1;
  }
};
__name(_wNAF, "wNAF");
var wNAF = _wNAF;
function mulEndoUnsafe(Point, point, k1, k2) {
  let acc = point;
  let p1 = Point.ZERO;
  let p2 = Point.ZERO;
  while (k1 > _0n3 || k2 > _0n3) {
    if (k1 & _1n3)
      p1 = p1.add(acc);
    if (k2 & _1n3)
      p2 = p2.add(acc);
    acc = acc.double();
    k1 >>= _1n3;
    k2 >>= _1n3;
  }
  return { p1, p2 };
}
__name(mulEndoUnsafe, "mulEndoUnsafe");
function pippenger(c, fieldN, points, scalars) {
  validateMSMPoints(points, c);
  validateMSMScalars(scalars, fieldN);
  const plength = points.length;
  const slength = scalars.length;
  if (plength !== slength)
    throw new Error("arrays of points and scalars must have equal length");
  const zero = c.ZERO;
  const wbits = bitLen(BigInt(plength));
  let windowSize = 1;
  if (wbits > 12)
    windowSize = wbits - 3;
  else if (wbits > 4)
    windowSize = wbits - 2;
  else if (wbits > 0)
    windowSize = 2;
  const MASK = bitMask(windowSize);
  const buckets = new Array(Number(MASK) + 1).fill(zero);
  const lastBits = Math.floor((fieldN.BITS - 1) / windowSize) * windowSize;
  let sum = zero;
  for (let i = lastBits; i >= 0; i -= windowSize) {
    buckets.fill(zero);
    for (let j = 0; j < slength; j++) {
      const scalar = scalars[j];
      const wbits2 = Number(scalar >> BigInt(i) & MASK);
      buckets[wbits2] = buckets[wbits2].add(points[j]);
    }
    let resI = zero;
    for (let j = buckets.length - 1, sumI = zero; j > 0; j--) {
      sumI = sumI.add(buckets[j]);
      resI = resI.add(sumI);
    }
    sum = sum.add(resI);
    if (i !== 0)
      for (let j = 0; j < windowSize; j++)
        sum = sum.double();
  }
  return sum;
}
__name(pippenger, "pippenger");
function createField(order, field, isLE) {
  if (field) {
    if (field.ORDER !== order)
      throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
    validateField(field);
    return field;
  } else {
    return Field(order, { isLE });
  }
}
__name(createField, "createField");
function _createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
  if (FpFnLE === void 0)
    FpFnLE = type === "edwards";
  if (!CURVE || typeof CURVE !== "object")
    throw new Error(`expected valid ${type} CURVE object`);
  for (const p of ["p", "n", "h"]) {
    const val = CURVE[p];
    if (!(typeof val === "bigint" && val > _0n3))
      throw new Error(`CURVE.${p} must be positive bigint`);
  }
  const Fp = createField(CURVE.p, curveOpts.Fp, FpFnLE);
  const Fn = createField(CURVE.n, curveOpts.Fn, FpFnLE);
  const _b = type === "weierstrass" ? "b" : "d";
  const params = ["Gx", "Gy", "a", _b];
  for (const p of params) {
    if (!Fp.isValid(CURVE[p]))
      throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
  }
  CURVE = Object.freeze(Object.assign({}, CURVE));
  return { CURVE, Fp, Fn };
}
__name(_createCurveFields, "_createCurveFields");

// node_modules/@noble/curves/esm/abstract/weierstrass.js
var divNearest = /* @__PURE__ */ __name((num2, den) => (num2 + (num2 >= 0 ? den : -den) / _2n2) / den, "divNearest");
function _splitEndoScalar(k, basis, n) {
  const [[a1, b1], [a2, b2]] = basis;
  const c1 = divNearest(b2 * k, n);
  const c2 = divNearest(-b1 * k, n);
  let k1 = k - c1 * a1 - c2 * a2;
  let k2 = -c1 * b1 - c2 * b2;
  const k1neg = k1 < _0n4;
  const k2neg = k2 < _0n4;
  if (k1neg)
    k1 = -k1;
  if (k2neg)
    k2 = -k2;
  const MAX_NUM = bitMask(Math.ceil(bitLen(n) / 2)) + _1n4;
  if (k1 < _0n4 || k1 >= MAX_NUM || k2 < _0n4 || k2 >= MAX_NUM) {
    throw new Error("splitScalar (endomorphism): failed, k=" + k);
  }
  return { k1neg, k1, k2neg, k2 };
}
__name(_splitEndoScalar, "_splitEndoScalar");
function validateSigFormat(format) {
  if (!["compact", "recovered", "der"].includes(format))
    throw new Error('Signature format must be "compact", "recovered", or "der"');
  return format;
}
__name(validateSigFormat, "validateSigFormat");
function validateSigOpts(opts, def) {
  const optsn = {};
  for (let optName of Object.keys(def)) {
    optsn[optName] = opts[optName] === void 0 ? def[optName] : opts[optName];
  }
  _abool2(optsn.lowS, "lowS");
  _abool2(optsn.prehash, "prehash");
  if (optsn.format !== void 0)
    validateSigFormat(optsn.format);
  return optsn;
}
__name(validateSigOpts, "validateSigOpts");
var _DERErr = class _DERErr extends Error {
  constructor(m = "") {
    super(m);
  }
};
__name(_DERErr, "DERErr");
var DERErr = _DERErr;
var DER = {
  // asn.1 DER encoding utils
  Err: DERErr,
  // Basic building block is TLV (Tag-Length-Value)
  _tlv: {
    encode: (tag, data) => {
      const { Err: E } = DER;
      if (tag < 0 || tag > 256)
        throw new E("tlv.encode: wrong tag");
      if (data.length & 1)
        throw new E("tlv.encode: unpadded data");
      const dataLen = data.length / 2;
      const len = numberToHexUnpadded(dataLen);
      if (len.length / 2 & 128)
        throw new E("tlv.encode: long form length too big");
      const lenLen = dataLen > 127 ? numberToHexUnpadded(len.length / 2 | 128) : "";
      const t = numberToHexUnpadded(tag);
      return t + lenLen + len + data;
    },
    // v - value, l - left bytes (unparsed)
    decode(tag, data) {
      const { Err: E } = DER;
      let pos = 0;
      if (tag < 0 || tag > 256)
        throw new E("tlv.encode: wrong tag");
      if (data.length < 2 || data[pos++] !== tag)
        throw new E("tlv.decode: wrong tlv");
      const first = data[pos++];
      const isLong = !!(first & 128);
      let length = 0;
      if (!isLong)
        length = first;
      else {
        const lenLen = first & 127;
        if (!lenLen)
          throw new E("tlv.decode(long): indefinite length not supported");
        if (lenLen > 4)
          throw new E("tlv.decode(long): byte length is too big");
        const lengthBytes = data.subarray(pos, pos + lenLen);
        if (lengthBytes.length !== lenLen)
          throw new E("tlv.decode: length bytes not complete");
        if (lengthBytes[0] === 0)
          throw new E("tlv.decode(long): zero leftmost byte");
        for (const b of lengthBytes)
          length = length << 8 | b;
        pos += lenLen;
        if (length < 128)
          throw new E("tlv.decode(long): not minimal encoding");
      }
      const v = data.subarray(pos, pos + length);
      if (v.length !== length)
        throw new E("tlv.decode: wrong value length");
      return { v, l: data.subarray(pos + length) };
    }
  },
  // https://crypto.stackexchange.com/a/57734 Leftmost bit of first byte is 'negative' flag,
  // since we always use positive integers here. It must always be empty:
  // - add zero byte if exists
  // - if next byte doesn't have a flag, leading zero is not allowed (minimal encoding)
  _int: {
    encode(num2) {
      const { Err: E } = DER;
      if (num2 < _0n4)
        throw new E("integer: negative integers are not allowed");
      let hex = numberToHexUnpadded(num2);
      if (Number.parseInt(hex[0], 16) & 8)
        hex = "00" + hex;
      if (hex.length & 1)
        throw new E("unexpected DER parsing assertion: unpadded hex");
      return hex;
    },
    decode(data) {
      const { Err: E } = DER;
      if (data[0] & 128)
        throw new E("invalid signature integer: negative");
      if (data[0] === 0 && !(data[1] & 128))
        throw new E("invalid signature integer: unnecessary leading zero");
      return bytesToNumberBE(data);
    }
  },
  toSig(hex) {
    const { Err: E, _int: int, _tlv: tlv } = DER;
    const data = ensureBytes("signature", hex);
    const { v: seqBytes, l: seqLeftBytes } = tlv.decode(48, data);
    if (seqLeftBytes.length)
      throw new E("invalid signature: left bytes after parsing");
    const { v: rBytes, l: rLeftBytes } = tlv.decode(2, seqBytes);
    const { v: sBytes, l: sLeftBytes } = tlv.decode(2, rLeftBytes);
    if (sLeftBytes.length)
      throw new E("invalid signature: left bytes after parsing");
    return { r: int.decode(rBytes), s: int.decode(sBytes) };
  },
  hexFromSig(sig) {
    const { _tlv: tlv, _int: int } = DER;
    const rs = tlv.encode(2, int.encode(sig.r));
    const ss = tlv.encode(2, int.encode(sig.s));
    const seq = rs + ss;
    return tlv.encode(48, seq);
  }
};
var _0n4 = BigInt(0);
var _1n4 = BigInt(1);
var _2n2 = BigInt(2);
var _3n2 = BigInt(3);
var _4n2 = BigInt(4);
function _normFnElement(Fn, key) {
  const { BYTES: expected } = Fn;
  let num2;
  if (typeof key === "bigint") {
    num2 = key;
  } else {
    let bytes = ensureBytes("private key", key);
    try {
      num2 = Fn.fromBytes(bytes);
    } catch (error) {
      throw new Error(`invalid private key: expected ui8a of size ${expected}, got ${typeof key}`);
    }
  }
  if (!Fn.isValidNot0(num2))
    throw new Error("invalid private key: out of range [1..N-1]");
  return num2;
}
__name(_normFnElement, "_normFnElement");
function weierstrassN(params, extraOpts = {}) {
  const validated = _createCurveFields("weierstrass", params, extraOpts);
  const { Fp, Fn } = validated;
  let CURVE = validated.CURVE;
  const { h: cofactor, n: CURVE_ORDER } = CURVE;
  _validateObject(extraOpts, {}, {
    allowInfinityPoint: "boolean",
    clearCofactor: "function",
    isTorsionFree: "function",
    fromBytes: "function",
    toBytes: "function",
    endo: "object",
    wrapPrivateKey: "boolean"
  });
  const { endo } = extraOpts;
  if (endo) {
    if (!Fp.is0(CURVE.a) || typeof endo.beta !== "bigint" || !Array.isArray(endo.basises)) {
      throw new Error('invalid endo: expected "beta": bigint and "basises": array');
    }
  }
  const lengths = getWLengths(Fp, Fn);
  function assertCompressionIsSupported() {
    if (!Fp.isOdd)
      throw new Error("compression is not supported: Field does not have .isOdd()");
  }
  __name(assertCompressionIsSupported, "assertCompressionIsSupported");
  function pointToBytes2(_c, point, isCompressed) {
    const { x, y } = point.toAffine();
    const bx = Fp.toBytes(x);
    _abool2(isCompressed, "isCompressed");
    if (isCompressed) {
      assertCompressionIsSupported();
      const hasEvenY = !Fp.isOdd(y);
      return concatBytes(pprefix(hasEvenY), bx);
    } else {
      return concatBytes(Uint8Array.of(4), bx, Fp.toBytes(y));
    }
  }
  __name(pointToBytes2, "pointToBytes");
  function pointFromBytes(bytes) {
    _abytes2(bytes, void 0, "Point");
    const { publicKey: comp, publicKeyUncompressed: uncomp } = lengths;
    const length = bytes.length;
    const head = bytes[0];
    const tail = bytes.subarray(1);
    if (length === comp && (head === 2 || head === 3)) {
      const x = Fp.fromBytes(tail);
      if (!Fp.isValid(x))
        throw new Error("bad point: is not on curve, wrong x");
      const y2 = weierstrassEquation(x);
      let y;
      try {
        y = Fp.sqrt(y2);
      } catch (sqrtError) {
        const err = sqrtError instanceof Error ? ": " + sqrtError.message : "";
        throw new Error("bad point: is not on curve, sqrt error" + err);
      }
      assertCompressionIsSupported();
      const isYOdd = Fp.isOdd(y);
      const isHeadOdd = (head & 1) === 1;
      if (isHeadOdd !== isYOdd)
        y = Fp.neg(y);
      return { x, y };
    } else if (length === uncomp && head === 4) {
      const L = Fp.BYTES;
      const x = Fp.fromBytes(tail.subarray(0, L));
      const y = Fp.fromBytes(tail.subarray(L, L * 2));
      if (!isValidXY(x, y))
        throw new Error("bad point: is not on curve");
      return { x, y };
    } else {
      throw new Error(`bad point: got length ${length}, expected compressed=${comp} or uncompressed=${uncomp}`);
    }
  }
  __name(pointFromBytes, "pointFromBytes");
  const encodePoint = extraOpts.toBytes || pointToBytes2;
  const decodePoint = extraOpts.fromBytes || pointFromBytes;
  function weierstrassEquation(x) {
    const x2 = Fp.sqr(x);
    const x3 = Fp.mul(x2, x);
    return Fp.add(Fp.add(x3, Fp.mul(x, CURVE.a)), CURVE.b);
  }
  __name(weierstrassEquation, "weierstrassEquation");
  function isValidXY(x, y) {
    const left = Fp.sqr(y);
    const right = weierstrassEquation(x);
    return Fp.eql(left, right);
  }
  __name(isValidXY, "isValidXY");
  if (!isValidXY(CURVE.Gx, CURVE.Gy))
    throw new Error("bad curve params: generator point");
  const _4a3 = Fp.mul(Fp.pow(CURVE.a, _3n2), _4n2);
  const _27b2 = Fp.mul(Fp.sqr(CURVE.b), BigInt(27));
  if (Fp.is0(Fp.add(_4a3, _27b2)))
    throw new Error("bad curve params: a or b");
  function acoord(title, n, banZero = false) {
    if (!Fp.isValid(n) || banZero && Fp.is0(n))
      throw new Error(`bad point coordinate ${title}`);
    return n;
  }
  __name(acoord, "acoord");
  function aprjpoint(other) {
    if (!(other instanceof Point))
      throw new Error("ProjectivePoint expected");
  }
  __name(aprjpoint, "aprjpoint");
  function splitEndoScalarN(k) {
    if (!endo || !endo.basises)
      throw new Error("no endo");
    return _splitEndoScalar(k, endo.basises, Fn.ORDER);
  }
  __name(splitEndoScalarN, "splitEndoScalarN");
  const toAffineMemo = memoized((p, iz) => {
    const { X, Y, Z } = p;
    if (Fp.eql(Z, Fp.ONE))
      return { x: X, y: Y };
    const is0 = p.is0();
    if (iz == null)
      iz = is0 ? Fp.ONE : Fp.inv(Z);
    const x = Fp.mul(X, iz);
    const y = Fp.mul(Y, iz);
    const zz = Fp.mul(Z, iz);
    if (is0)
      return { x: Fp.ZERO, y: Fp.ZERO };
    if (!Fp.eql(zz, Fp.ONE))
      throw new Error("invZ was invalid");
    return { x, y };
  });
  const assertValidMemo = memoized((p) => {
    if (p.is0()) {
      if (extraOpts.allowInfinityPoint && !Fp.is0(p.Y))
        return;
      throw new Error("bad point: ZERO");
    }
    const { x, y } = p.toAffine();
    if (!Fp.isValid(x) || !Fp.isValid(y))
      throw new Error("bad point: x or y not field elements");
    if (!isValidXY(x, y))
      throw new Error("bad point: equation left != right");
    if (!p.isTorsionFree())
      throw new Error("bad point: not in prime-order subgroup");
    return true;
  });
  function finishEndo(endoBeta, k1p, k2p, k1neg, k2neg) {
    k2p = new Point(Fp.mul(k2p.X, endoBeta), k2p.Y, k2p.Z);
    k1p = negateCt(k1neg, k1p);
    k2p = negateCt(k2neg, k2p);
    return k1p.add(k2p);
  }
  __name(finishEndo, "finishEndo");
  const _Point = class _Point {
    /** Does NOT validate if the point is valid. Use `.assertValidity()`. */
    constructor(X, Y, Z) {
      this.X = acoord("x", X);
      this.Y = acoord("y", Y, true);
      this.Z = acoord("z", Z);
      Object.freeze(this);
    }
    static CURVE() {
      return CURVE;
    }
    /** Does NOT validate if the point is valid. Use `.assertValidity()`. */
    static fromAffine(p) {
      const { x, y } = p || {};
      if (!p || !Fp.isValid(x) || !Fp.isValid(y))
        throw new Error("invalid affine point");
      if (p instanceof _Point)
        throw new Error("projective point not allowed");
      if (Fp.is0(x) && Fp.is0(y))
        return _Point.ZERO;
      return new _Point(x, y, Fp.ONE);
    }
    static fromBytes(bytes) {
      const P = _Point.fromAffine(decodePoint(_abytes2(bytes, void 0, "point")));
      P.assertValidity();
      return P;
    }
    static fromHex(hex) {
      return _Point.fromBytes(ensureBytes("pointHex", hex));
    }
    get x() {
      return this.toAffine().x;
    }
    get y() {
      return this.toAffine().y;
    }
    /**
     *
     * @param windowSize
     * @param isLazy true will defer table computation until the first multiplication
     * @returns
     */
    precompute(windowSize = 8, isLazy = true) {
      wnaf.createCache(this, windowSize);
      if (!isLazy)
        this.multiply(_3n2);
      return this;
    }
    // TODO: return `this`
    /** A point on curve is valid if it conforms to equation. */
    assertValidity() {
      assertValidMemo(this);
    }
    hasEvenY() {
      const { y } = this.toAffine();
      if (!Fp.isOdd)
        throw new Error("Field doesn't support isOdd");
      return !Fp.isOdd(y);
    }
    /** Compare one point to another. */
    equals(other) {
      aprjpoint(other);
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = other;
      const U1 = Fp.eql(Fp.mul(X1, Z2), Fp.mul(X2, Z1));
      const U2 = Fp.eql(Fp.mul(Y1, Z2), Fp.mul(Y2, Z1));
      return U1 && U2;
    }
    /** Flips point to one corresponding to (x, -y) in Affine coordinates. */
    negate() {
      return new _Point(this.X, Fp.neg(this.Y), this.Z);
    }
    // Renes-Costello-Batina exception-free doubling formula.
    // There is 30% faster Jacobian formula, but it is not complete.
    // https://eprint.iacr.org/2015/1060, algorithm 3
    // Cost: 8M + 3S + 3*a + 2*b3 + 15add.
    double() {
      const { a, b } = CURVE;
      const b3 = Fp.mul(b, _3n2);
      const { X: X1, Y: Y1, Z: Z1 } = this;
      let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO;
      let t0 = Fp.mul(X1, X1);
      let t1 = Fp.mul(Y1, Y1);
      let t2 = Fp.mul(Z1, Z1);
      let t3 = Fp.mul(X1, Y1);
      t3 = Fp.add(t3, t3);
      Z3 = Fp.mul(X1, Z1);
      Z3 = Fp.add(Z3, Z3);
      X3 = Fp.mul(a, Z3);
      Y3 = Fp.mul(b3, t2);
      Y3 = Fp.add(X3, Y3);
      X3 = Fp.sub(t1, Y3);
      Y3 = Fp.add(t1, Y3);
      Y3 = Fp.mul(X3, Y3);
      X3 = Fp.mul(t3, X3);
      Z3 = Fp.mul(b3, Z3);
      t2 = Fp.mul(a, t2);
      t3 = Fp.sub(t0, t2);
      t3 = Fp.mul(a, t3);
      t3 = Fp.add(t3, Z3);
      Z3 = Fp.add(t0, t0);
      t0 = Fp.add(Z3, t0);
      t0 = Fp.add(t0, t2);
      t0 = Fp.mul(t0, t3);
      Y3 = Fp.add(Y3, t0);
      t2 = Fp.mul(Y1, Z1);
      t2 = Fp.add(t2, t2);
      t0 = Fp.mul(t2, t3);
      X3 = Fp.sub(X3, t0);
      Z3 = Fp.mul(t2, t1);
      Z3 = Fp.add(Z3, Z3);
      Z3 = Fp.add(Z3, Z3);
      return new _Point(X3, Y3, Z3);
    }
    // Renes-Costello-Batina exception-free addition formula.
    // There is 30% faster Jacobian formula, but it is not complete.
    // https://eprint.iacr.org/2015/1060, algorithm 1
    // Cost: 12M + 0S + 3*a + 3*b3 + 23add.
    add(other) {
      aprjpoint(other);
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = other;
      let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO;
      const a = CURVE.a;
      const b3 = Fp.mul(CURVE.b, _3n2);
      let t0 = Fp.mul(X1, X2);
      let t1 = Fp.mul(Y1, Y2);
      let t2 = Fp.mul(Z1, Z2);
      let t3 = Fp.add(X1, Y1);
      let t4 = Fp.add(X2, Y2);
      t3 = Fp.mul(t3, t4);
      t4 = Fp.add(t0, t1);
      t3 = Fp.sub(t3, t4);
      t4 = Fp.add(X1, Z1);
      let t5 = Fp.add(X2, Z2);
      t4 = Fp.mul(t4, t5);
      t5 = Fp.add(t0, t2);
      t4 = Fp.sub(t4, t5);
      t5 = Fp.add(Y1, Z1);
      X3 = Fp.add(Y2, Z2);
      t5 = Fp.mul(t5, X3);
      X3 = Fp.add(t1, t2);
      t5 = Fp.sub(t5, X3);
      Z3 = Fp.mul(a, t4);
      X3 = Fp.mul(b3, t2);
      Z3 = Fp.add(X3, Z3);
      X3 = Fp.sub(t1, Z3);
      Z3 = Fp.add(t1, Z3);
      Y3 = Fp.mul(X3, Z3);
      t1 = Fp.add(t0, t0);
      t1 = Fp.add(t1, t0);
      t2 = Fp.mul(a, t2);
      t4 = Fp.mul(b3, t4);
      t1 = Fp.add(t1, t2);
      t2 = Fp.sub(t0, t2);
      t2 = Fp.mul(a, t2);
      t4 = Fp.add(t4, t2);
      t0 = Fp.mul(t1, t4);
      Y3 = Fp.add(Y3, t0);
      t0 = Fp.mul(t5, t4);
      X3 = Fp.mul(t3, X3);
      X3 = Fp.sub(X3, t0);
      t0 = Fp.mul(t3, t1);
      Z3 = Fp.mul(t5, Z3);
      Z3 = Fp.add(Z3, t0);
      return new _Point(X3, Y3, Z3);
    }
    subtract(other) {
      return this.add(other.negate());
    }
    is0() {
      return this.equals(_Point.ZERO);
    }
    /**
     * Constant time multiplication.
     * Uses wNAF method. Windowed method may be 10% faster,
     * but takes 2x longer to generate and consumes 2x memory.
     * Uses precomputes when available.
     * Uses endomorphism for Koblitz curves.
     * @param scalar by which the point would be multiplied
     * @returns New point
     */
    multiply(scalar) {
      const { endo: endo2 } = extraOpts;
      if (!Fn.isValidNot0(scalar))
        throw new Error("invalid scalar: out of range");
      let point, fake;
      const mul = /* @__PURE__ */ __name((n) => wnaf.cached(this, n, (p) => normalizeZ(_Point, p)), "mul");
      if (endo2) {
        const { k1neg, k1, k2neg, k2 } = splitEndoScalarN(scalar);
        const { p: k1p, f: k1f } = mul(k1);
        const { p: k2p, f: k2f } = mul(k2);
        fake = k1f.add(k2f);
        point = finishEndo(endo2.beta, k1p, k2p, k1neg, k2neg);
      } else {
        const { p, f } = mul(scalar);
        point = p;
        fake = f;
      }
      return normalizeZ(_Point, [point, fake])[0];
    }
    /**
     * Non-constant-time multiplication. Uses double-and-add algorithm.
     * It's faster, but should only be used when you don't care about
     * an exposed secret key e.g. sig verification, which works over *public* keys.
     */
    multiplyUnsafe(sc) {
      const { endo: endo2 } = extraOpts;
      const p = this;
      if (!Fn.isValid(sc))
        throw new Error("invalid scalar: out of range");
      if (sc === _0n4 || p.is0())
        return _Point.ZERO;
      if (sc === _1n4)
        return p;
      if (wnaf.hasCache(this))
        return this.multiply(sc);
      if (endo2) {
        const { k1neg, k1, k2neg, k2 } = splitEndoScalarN(sc);
        const { p1, p2 } = mulEndoUnsafe(_Point, p, k1, k2);
        return finishEndo(endo2.beta, p1, p2, k1neg, k2neg);
      } else {
        return wnaf.unsafe(p, sc);
      }
    }
    multiplyAndAddUnsafe(Q, a, b) {
      const sum = this.multiplyUnsafe(a).add(Q.multiplyUnsafe(b));
      return sum.is0() ? void 0 : sum;
    }
    /**
     * Converts Projective point to affine (x, y) coordinates.
     * @param invertedZ Z^-1 (inverted zero) - optional, precomputation is useful for invertBatch
     */
    toAffine(invertedZ) {
      return toAffineMemo(this, invertedZ);
    }
    /**
     * Checks whether Point is free of torsion elements (is in prime subgroup).
     * Always torsion-free for cofactor=1 curves.
     */
    isTorsionFree() {
      const { isTorsionFree } = extraOpts;
      if (cofactor === _1n4)
        return true;
      if (isTorsionFree)
        return isTorsionFree(_Point, this);
      return wnaf.unsafe(this, CURVE_ORDER).is0();
    }
    clearCofactor() {
      const { clearCofactor } = extraOpts;
      if (cofactor === _1n4)
        return this;
      if (clearCofactor)
        return clearCofactor(_Point, this);
      return this.multiplyUnsafe(cofactor);
    }
    isSmallOrder() {
      return this.multiplyUnsafe(cofactor).is0();
    }
    toBytes(isCompressed = true) {
      _abool2(isCompressed, "isCompressed");
      this.assertValidity();
      return encodePoint(_Point, this, isCompressed);
    }
    toHex(isCompressed = true) {
      return bytesToHex(this.toBytes(isCompressed));
    }
    toString() {
      return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
    }
    // TODO: remove
    get px() {
      return this.X;
    }
    get py() {
      return this.X;
    }
    get pz() {
      return this.Z;
    }
    toRawBytes(isCompressed = true) {
      return this.toBytes(isCompressed);
    }
    _setWindowSize(windowSize) {
      this.precompute(windowSize);
    }
    static normalizeZ(points) {
      return normalizeZ(_Point, points);
    }
    static msm(points, scalars) {
      return pippenger(_Point, Fn, points, scalars);
    }
    static fromPrivateKey(privateKey) {
      return _Point.BASE.multiply(_normFnElement(Fn, privateKey));
    }
  };
  __name(_Point, "Point");
  let Point = _Point;
  Point.BASE = new Point(CURVE.Gx, CURVE.Gy, Fp.ONE);
  Point.ZERO = new Point(Fp.ZERO, Fp.ONE, Fp.ZERO);
  Point.Fp = Fp;
  Point.Fn = Fn;
  const bits = Fn.BITS;
  const wnaf = new wNAF(Point, extraOpts.endo ? Math.ceil(bits / 2) : bits);
  Point.BASE.precompute(8);
  return Point;
}
__name(weierstrassN, "weierstrassN");
function pprefix(hasEvenY) {
  return Uint8Array.of(hasEvenY ? 2 : 3);
}
__name(pprefix, "pprefix");
function getWLengths(Fp, Fn) {
  return {
    secretKey: Fn.BYTES,
    publicKey: 1 + Fp.BYTES,
    publicKeyUncompressed: 1 + 2 * Fp.BYTES,
    publicKeyHasPrefix: true,
    signature: 2 * Fn.BYTES
  };
}
__name(getWLengths, "getWLengths");
function ecdh(Point, ecdhOpts = {}) {
  const { Fn } = Point;
  const randomBytes_ = ecdhOpts.randomBytes || randomBytes;
  const lengths = Object.assign(getWLengths(Point.Fp, Fn), { seed: getMinHashLength(Fn.ORDER) });
  function isValidSecretKey(secretKey) {
    try {
      return !!_normFnElement(Fn, secretKey);
    } catch (error) {
      return false;
    }
  }
  __name(isValidSecretKey, "isValidSecretKey");
  function isValidPublicKey(publicKey, isCompressed) {
    const { publicKey: comp, publicKeyUncompressed } = lengths;
    try {
      const l = publicKey.length;
      if (isCompressed === true && l !== comp)
        return false;
      if (isCompressed === false && l !== publicKeyUncompressed)
        return false;
      return !!Point.fromBytes(publicKey);
    } catch (error) {
      return false;
    }
  }
  __name(isValidPublicKey, "isValidPublicKey");
  function randomSecretKey(seed = randomBytes_(lengths.seed)) {
    return mapHashToField(_abytes2(seed, lengths.seed, "seed"), Fn.ORDER);
  }
  __name(randomSecretKey, "randomSecretKey");
  function getPublicKey(secretKey, isCompressed = true) {
    return Point.BASE.multiply(_normFnElement(Fn, secretKey)).toBytes(isCompressed);
  }
  __name(getPublicKey, "getPublicKey");
  function keygen(seed) {
    const secretKey = randomSecretKey(seed);
    return { secretKey, publicKey: getPublicKey(secretKey) };
  }
  __name(keygen, "keygen");
  function isProbPub(item) {
    if (typeof item === "bigint")
      return false;
    if (item instanceof Point)
      return true;
    const { secretKey, publicKey, publicKeyUncompressed } = lengths;
    if (Fn.allowedLengths || secretKey === publicKey)
      return void 0;
    const l = ensureBytes("key", item).length;
    return l === publicKey || l === publicKeyUncompressed;
  }
  __name(isProbPub, "isProbPub");
  function getSharedSecret(secretKeyA, publicKeyB, isCompressed = true) {
    if (isProbPub(secretKeyA) === true)
      throw new Error("first arg must be private key");
    if (isProbPub(publicKeyB) === false)
      throw new Error("second arg must be public key");
    const s = _normFnElement(Fn, secretKeyA);
    const b = Point.fromHex(publicKeyB);
    return b.multiply(s).toBytes(isCompressed);
  }
  __name(getSharedSecret, "getSharedSecret");
  const utils = {
    isValidSecretKey,
    isValidPublicKey,
    randomSecretKey,
    // TODO: remove
    isValidPrivateKey: isValidSecretKey,
    randomPrivateKey: randomSecretKey,
    normPrivateKeyToScalar: (key) => _normFnElement(Fn, key),
    precompute(windowSize = 8, point = Point.BASE) {
      return point.precompute(windowSize, false);
    }
  };
  return Object.freeze({ getPublicKey, getSharedSecret, keygen, Point, utils, lengths });
}
__name(ecdh, "ecdh");
function ecdsa(Point, hash, ecdsaOpts = {}) {
  ahash(hash);
  _validateObject(ecdsaOpts, {}, {
    hmac: "function",
    lowS: "boolean",
    randomBytes: "function",
    bits2int: "function",
    bits2int_modN: "function"
  });
  const randomBytes2 = ecdsaOpts.randomBytes || randomBytes;
  const hmac2 = ecdsaOpts.hmac || ((key, ...msgs) => hmac(hash, key, concatBytes(...msgs)));
  const { Fp, Fn } = Point;
  const { ORDER: CURVE_ORDER, BITS: fnBits } = Fn;
  const { keygen, getPublicKey, getSharedSecret, utils, lengths } = ecdh(Point, ecdsaOpts);
  const defaultSigOpts = {
    prehash: false,
    lowS: typeof ecdsaOpts.lowS === "boolean" ? ecdsaOpts.lowS : false,
    format: void 0,
    //'compact' as ECDSASigFormat,
    extraEntropy: false
  };
  const defaultSigOpts_format = "compact";
  function isBiggerThanHalfOrder(number) {
    const HALF = CURVE_ORDER >> _1n4;
    return number > HALF;
  }
  __name(isBiggerThanHalfOrder, "isBiggerThanHalfOrder");
  function validateRS(title, num2) {
    if (!Fn.isValidNot0(num2))
      throw new Error(`invalid signature ${title}: out of range 1..Point.Fn.ORDER`);
    return num2;
  }
  __name(validateRS, "validateRS");
  function validateSigLength(bytes, format) {
    validateSigFormat(format);
    const size = lengths.signature;
    const sizer = format === "compact" ? size : format === "recovered" ? size + 1 : void 0;
    return _abytes2(bytes, sizer, `${format} signature`);
  }
  __name(validateSigLength, "validateSigLength");
  const _Signature = class _Signature {
    constructor(r, s, recovery) {
      this.r = validateRS("r", r);
      this.s = validateRS("s", s);
      if (recovery != null)
        this.recovery = recovery;
      Object.freeze(this);
    }
    static fromBytes(bytes, format = defaultSigOpts_format) {
      validateSigLength(bytes, format);
      let recid;
      if (format === "der") {
        const { r: r2, s: s2 } = DER.toSig(_abytes2(bytes));
        return new _Signature(r2, s2);
      }
      if (format === "recovered") {
        recid = bytes[0];
        format = "compact";
        bytes = bytes.subarray(1);
      }
      const L = Fn.BYTES;
      const r = bytes.subarray(0, L);
      const s = bytes.subarray(L, L * 2);
      return new _Signature(Fn.fromBytes(r), Fn.fromBytes(s), recid);
    }
    static fromHex(hex, format) {
      return this.fromBytes(hexToBytes(hex), format);
    }
    addRecoveryBit(recovery) {
      return new _Signature(this.r, this.s, recovery);
    }
    recoverPublicKey(messageHash) {
      const FIELD_ORDER = Fp.ORDER;
      const { r, s, recovery: rec } = this;
      if (rec == null || ![0, 1, 2, 3].includes(rec))
        throw new Error("recovery id invalid");
      const hasCofactor = CURVE_ORDER * _2n2 < FIELD_ORDER;
      if (hasCofactor && rec > 1)
        throw new Error("recovery id is ambiguous for h>1 curve");
      const radj = rec === 2 || rec === 3 ? r + CURVE_ORDER : r;
      if (!Fp.isValid(radj))
        throw new Error("recovery id 2 or 3 invalid");
      const x = Fp.toBytes(radj);
      const R = Point.fromBytes(concatBytes(pprefix((rec & 1) === 0), x));
      const ir = Fn.inv(radj);
      const h = bits2int_modN(ensureBytes("msgHash", messageHash));
      const u1 = Fn.create(-h * ir);
      const u2 = Fn.create(s * ir);
      const Q = Point.BASE.multiplyUnsafe(u1).add(R.multiplyUnsafe(u2));
      if (Q.is0())
        throw new Error("point at infinify");
      Q.assertValidity();
      return Q;
    }
    // Signatures should be low-s, to prevent malleability.
    hasHighS() {
      return isBiggerThanHalfOrder(this.s);
    }
    toBytes(format = defaultSigOpts_format) {
      validateSigFormat(format);
      if (format === "der")
        return hexToBytes(DER.hexFromSig(this));
      const r = Fn.toBytes(this.r);
      const s = Fn.toBytes(this.s);
      if (format === "recovered") {
        if (this.recovery == null)
          throw new Error("recovery bit must be present");
        return concatBytes(Uint8Array.of(this.recovery), r, s);
      }
      return concatBytes(r, s);
    }
    toHex(format) {
      return bytesToHex(this.toBytes(format));
    }
    // TODO: remove
    assertValidity() {
    }
    static fromCompact(hex) {
      return _Signature.fromBytes(ensureBytes("sig", hex), "compact");
    }
    static fromDER(hex) {
      return _Signature.fromBytes(ensureBytes("sig", hex), "der");
    }
    normalizeS() {
      return this.hasHighS() ? new _Signature(this.r, Fn.neg(this.s), this.recovery) : this;
    }
    toDERRawBytes() {
      return this.toBytes("der");
    }
    toDERHex() {
      return bytesToHex(this.toBytes("der"));
    }
    toCompactRawBytes() {
      return this.toBytes("compact");
    }
    toCompactHex() {
      return bytesToHex(this.toBytes("compact"));
    }
  };
  __name(_Signature, "Signature");
  let Signature = _Signature;
  const bits2int = ecdsaOpts.bits2int || /* @__PURE__ */ __name(function bits2int_def(bytes) {
    if (bytes.length > 8192)
      throw new Error("input is too large");
    const num2 = bytesToNumberBE(bytes);
    const delta = bytes.length * 8 - fnBits;
    return delta > 0 ? num2 >> BigInt(delta) : num2;
  }, "bits2int_def");
  const bits2int_modN = ecdsaOpts.bits2int_modN || /* @__PURE__ */ __name(function bits2int_modN_def(bytes) {
    return Fn.create(bits2int(bytes));
  }, "bits2int_modN_def");
  const ORDER_MASK = bitMask(fnBits);
  function int2octets(num2) {
    aInRange("num < 2^" + fnBits, num2, _0n4, ORDER_MASK);
    return Fn.toBytes(num2);
  }
  __name(int2octets, "int2octets");
  function validateMsgAndHash(message, prehash) {
    _abytes2(message, void 0, "message");
    return prehash ? _abytes2(hash(message), void 0, "prehashed message") : message;
  }
  __name(validateMsgAndHash, "validateMsgAndHash");
  function prepSig(message, privateKey, opts) {
    if (["recovered", "canonical"].some((k) => k in opts))
      throw new Error("sign() legacy options not supported");
    const { lowS, prehash, extraEntropy } = validateSigOpts(opts, defaultSigOpts);
    message = validateMsgAndHash(message, prehash);
    const h1int = bits2int_modN(message);
    const d = _normFnElement(Fn, privateKey);
    const seedArgs = [int2octets(d), int2octets(h1int)];
    if (extraEntropy != null && extraEntropy !== false) {
      const e = extraEntropy === true ? randomBytes2(lengths.secretKey) : extraEntropy;
      seedArgs.push(ensureBytes("extraEntropy", e));
    }
    const seed = concatBytes(...seedArgs);
    const m = h1int;
    function k2sig(kBytes) {
      const k = bits2int(kBytes);
      if (!Fn.isValidNot0(k))
        return;
      const ik = Fn.inv(k);
      const q = Point.BASE.multiply(k).toAffine();
      const r = Fn.create(q.x);
      if (r === _0n4)
        return;
      const s = Fn.create(ik * Fn.create(m + r * d));
      if (s === _0n4)
        return;
      let recovery = (q.x === r ? 0 : 2) | Number(q.y & _1n4);
      let normS = s;
      if (lowS && isBiggerThanHalfOrder(s)) {
        normS = Fn.neg(s);
        recovery ^= 1;
      }
      return new Signature(r, normS, recovery);
    }
    __name(k2sig, "k2sig");
    return { seed, k2sig };
  }
  __name(prepSig, "prepSig");
  function sign(message, secretKey, opts = {}) {
    message = ensureBytes("message", message);
    const { seed, k2sig } = prepSig(message, secretKey, opts);
    const drbg = createHmacDrbg(hash.outputLen, Fn.BYTES, hmac2);
    const sig = drbg(seed, k2sig);
    return sig;
  }
  __name(sign, "sign");
  function tryParsingSig(sg) {
    let sig = void 0;
    const isHex = typeof sg === "string" || isBytes(sg);
    const isObj = !isHex && sg !== null && typeof sg === "object" && typeof sg.r === "bigint" && typeof sg.s === "bigint";
    if (!isHex && !isObj)
      throw new Error("invalid signature, expected Uint8Array, hex string or Signature instance");
    if (isObj) {
      sig = new Signature(sg.r, sg.s);
    } else if (isHex) {
      try {
        sig = Signature.fromBytes(ensureBytes("sig", sg), "der");
      } catch (derError) {
        if (!(derError instanceof DER.Err))
          throw derError;
      }
      if (!sig) {
        try {
          sig = Signature.fromBytes(ensureBytes("sig", sg), "compact");
        } catch (error) {
          return false;
        }
      }
    }
    if (!sig)
      return false;
    return sig;
  }
  __name(tryParsingSig, "tryParsingSig");
  function verify(signature, message, publicKey, opts = {}) {
    const { lowS, prehash, format } = validateSigOpts(opts, defaultSigOpts);
    publicKey = ensureBytes("publicKey", publicKey);
    message = validateMsgAndHash(ensureBytes("message", message), prehash);
    if ("strict" in opts)
      throw new Error("options.strict was renamed to lowS");
    const sig = format === void 0 ? tryParsingSig(signature) : Signature.fromBytes(ensureBytes("sig", signature), format);
    if (sig === false)
      return false;
    try {
      const P = Point.fromBytes(publicKey);
      if (lowS && sig.hasHighS())
        return false;
      const { r, s } = sig;
      const h = bits2int_modN(message);
      const is = Fn.inv(s);
      const u1 = Fn.create(h * is);
      const u2 = Fn.create(r * is);
      const R = Point.BASE.multiplyUnsafe(u1).add(P.multiplyUnsafe(u2));
      if (R.is0())
        return false;
      const v = Fn.create(R.x);
      return v === r;
    } catch (e) {
      return false;
    }
  }
  __name(verify, "verify");
  function recoverPublicKey(signature, message, opts = {}) {
    const { prehash } = validateSigOpts(opts, defaultSigOpts);
    message = validateMsgAndHash(message, prehash);
    return Signature.fromBytes(signature, "recovered").recoverPublicKey(message).toBytes();
  }
  __name(recoverPublicKey, "recoverPublicKey");
  return Object.freeze({
    keygen,
    getPublicKey,
    getSharedSecret,
    utils,
    lengths,
    Point,
    sign,
    verify,
    recoverPublicKey,
    Signature,
    hash
  });
}
__name(ecdsa, "ecdsa");
function _weierstrass_legacy_opts_to_new(c) {
  const CURVE = {
    a: c.a,
    b: c.b,
    p: c.Fp.ORDER,
    n: c.n,
    h: c.h,
    Gx: c.Gx,
    Gy: c.Gy
  };
  const Fp = c.Fp;
  let allowedLengths = c.allowedPrivateKeyLengths ? Array.from(new Set(c.allowedPrivateKeyLengths.map((l) => Math.ceil(l / 2)))) : void 0;
  const Fn = Field(CURVE.n, {
    BITS: c.nBitLength,
    allowedLengths,
    modFromBytes: c.wrapPrivateKey
  });
  const curveOpts = {
    Fp,
    Fn,
    allowInfinityPoint: c.allowInfinityPoint,
    endo: c.endo,
    isTorsionFree: c.isTorsionFree,
    clearCofactor: c.clearCofactor,
    fromBytes: c.fromBytes,
    toBytes: c.toBytes
  };
  return { CURVE, curveOpts };
}
__name(_weierstrass_legacy_opts_to_new, "_weierstrass_legacy_opts_to_new");
function _ecdsa_legacy_opts_to_new(c) {
  const { CURVE, curveOpts } = _weierstrass_legacy_opts_to_new(c);
  const ecdsaOpts = {
    hmac: c.hmac,
    randomBytes: c.randomBytes,
    lowS: c.lowS,
    bits2int: c.bits2int,
    bits2int_modN: c.bits2int_modN
  };
  return { CURVE, curveOpts, hash: c.hash, ecdsaOpts };
}
__name(_ecdsa_legacy_opts_to_new, "_ecdsa_legacy_opts_to_new");
function _ecdsa_new_output_to_legacy(c, _ecdsa) {
  const Point = _ecdsa.Point;
  return Object.assign({}, _ecdsa, {
    ProjectivePoint: Point,
    CURVE: Object.assign({}, c, nLength(Point.Fn.ORDER, Point.Fn.BITS))
  });
}
__name(_ecdsa_new_output_to_legacy, "_ecdsa_new_output_to_legacy");
function weierstrass(c) {
  const { CURVE, curveOpts, hash, ecdsaOpts } = _ecdsa_legacy_opts_to_new(c);
  const Point = weierstrassN(CURVE, curveOpts);
  const signs = ecdsa(Point, hash, ecdsaOpts);
  return _ecdsa_new_output_to_legacy(c, signs);
}
__name(weierstrass, "weierstrass");

// node_modules/@noble/curves/esm/_shortw_utils.js
function createCurve(curveDef, defHash) {
  const create = /* @__PURE__ */ __name((hash) => weierstrass({ ...curveDef, hash }), "create");
  return { ...create(defHash), create };
}
__name(createCurve, "createCurve");

// node_modules/@noble/curves/esm/secp256k1.js
var secp256k1_CURVE = {
  p: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
  n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
  h: BigInt(1),
  a: BigInt(0),
  b: BigInt(7),
  Gx: BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),
  Gy: BigInt("0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8")
};
var secp256k1_ENDO = {
  beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
  basises: [
    [BigInt("0x3086d221a7d46bcde86c90e49284eb15"), -BigInt("0xe4437ed6010e88286f547fa90abfe4c3")],
    [BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), BigInt("0x3086d221a7d46bcde86c90e49284eb15")]
  ]
};
var _0n5 = /* @__PURE__ */ BigInt(0);
var _1n5 = /* @__PURE__ */ BigInt(1);
var _2n3 = /* @__PURE__ */ BigInt(2);
function sqrtMod(y) {
  const P = secp256k1_CURVE.p;
  const _3n3 = BigInt(3), _6n = BigInt(6), _11n = BigInt(11), _22n = BigInt(22);
  const _23n = BigInt(23), _44n = BigInt(44), _88n = BigInt(88);
  const b2 = y * y * y % P;
  const b3 = b2 * b2 * y % P;
  const b6 = pow2(b3, _3n3, P) * b3 % P;
  const b9 = pow2(b6, _3n3, P) * b3 % P;
  const b11 = pow2(b9, _2n3, P) * b2 % P;
  const b22 = pow2(b11, _11n, P) * b11 % P;
  const b44 = pow2(b22, _22n, P) * b22 % P;
  const b88 = pow2(b44, _44n, P) * b44 % P;
  const b176 = pow2(b88, _88n, P) * b88 % P;
  const b220 = pow2(b176, _44n, P) * b44 % P;
  const b223 = pow2(b220, _3n3, P) * b3 % P;
  const t1 = pow2(b223, _23n, P) * b22 % P;
  const t2 = pow2(t1, _6n, P) * b2 % P;
  const root = pow2(t2, _2n3, P);
  if (!Fpk1.eql(Fpk1.sqr(root), y))
    throw new Error("Cannot find square root");
  return root;
}
__name(sqrtMod, "sqrtMod");
var Fpk1 = Field(secp256k1_CURVE.p, { sqrt: sqrtMod });
var secp256k1 = createCurve({ ...secp256k1_CURVE, Fp: Fpk1, lowS: true, endo: secp256k1_ENDO }, sha256);
var TAGGED_HASH_PREFIXES = {};
function taggedHash(tag, ...messages) {
  let tagP = TAGGED_HASH_PREFIXES[tag];
  if (tagP === void 0) {
    const tagH = sha256(utf8ToBytes(tag));
    tagP = concatBytes(tagH, tagH);
    TAGGED_HASH_PREFIXES[tag] = tagP;
  }
  return sha256(concatBytes(tagP, ...messages));
}
__name(taggedHash, "taggedHash");
var pointToBytes = /* @__PURE__ */ __name((point) => point.toBytes(true).slice(1), "pointToBytes");
var Pointk1 = /* @__PURE__ */ (() => secp256k1.Point)();
var hasEven = /* @__PURE__ */ __name((y) => y % _2n3 === _0n5, "hasEven");
function schnorrGetExtPubKey(priv) {
  const { Fn, BASE } = Pointk1;
  const d_ = _normFnElement(Fn, priv);
  const p = BASE.multiply(d_);
  const scalar = hasEven(p.y) ? d_ : Fn.neg(d_);
  return { scalar, bytes: pointToBytes(p) };
}
__name(schnorrGetExtPubKey, "schnorrGetExtPubKey");
function lift_x(x) {
  const Fp = Fpk1;
  if (!Fp.isValidNot0(x))
    throw new Error("invalid x: Fail if x \u2265 p");
  const xx = Fp.create(x * x);
  const c = Fp.create(xx * x + BigInt(7));
  let y = Fp.sqrt(c);
  if (!hasEven(y))
    y = Fp.neg(y);
  const p = Pointk1.fromAffine({ x, y });
  p.assertValidity();
  return p;
}
__name(lift_x, "lift_x");
var num = bytesToNumberBE;
function challenge(...args) {
  return Pointk1.Fn.create(num(taggedHash("BIP0340/challenge", ...args)));
}
__name(challenge, "challenge");
function schnorrGetPublicKey(secretKey) {
  return schnorrGetExtPubKey(secretKey).bytes;
}
__name(schnorrGetPublicKey, "schnorrGetPublicKey");
function schnorrSign(message, secretKey, auxRand = randomBytes(32)) {
  const { Fn } = Pointk1;
  const m = ensureBytes("message", message);
  const { bytes: px, scalar: d } = schnorrGetExtPubKey(secretKey);
  const a = ensureBytes("auxRand", auxRand, 32);
  const t = Fn.toBytes(d ^ num(taggedHash("BIP0340/aux", a)));
  const rand = taggedHash("BIP0340/nonce", t, px, m);
  const { bytes: rx, scalar: k } = schnorrGetExtPubKey(rand);
  const e = challenge(rx, px, m);
  const sig = new Uint8Array(64);
  sig.set(rx, 0);
  sig.set(Fn.toBytes(Fn.create(k + e * d)), 32);
  if (!schnorrVerify(sig, m, px))
    throw new Error("sign: Invalid signature produced");
  return sig;
}
__name(schnorrSign, "schnorrSign");
function schnorrVerify(signature, message, publicKey) {
  const { Fn, BASE } = Pointk1;
  const sig = ensureBytes("signature", signature, 64);
  const m = ensureBytes("message", message);
  const pub = ensureBytes("publicKey", publicKey, 32);
  try {
    const P = lift_x(num(pub));
    const r = num(sig.subarray(0, 32));
    if (!inRange(r, _1n5, secp256k1_CURVE.p))
      return false;
    const s = num(sig.subarray(32, 64));
    if (!inRange(s, _1n5, secp256k1_CURVE.n))
      return false;
    const e = challenge(Fn.toBytes(r), pointToBytes(P), m);
    const R = BASE.multiplyUnsafe(s).add(P.multiplyUnsafe(Fn.neg(e)));
    const { x, y } = R.toAffine();
    if (R.is0() || !hasEven(y) || x !== r)
      return false;
    return true;
  } catch (error) {
    return false;
  }
}
__name(schnorrVerify, "schnorrVerify");
var schnorr = /* @__PURE__ */ (() => {
  const size = 32;
  const seedLength = 48;
  const randomSecretKey = /* @__PURE__ */ __name((seed = randomBytes(seedLength)) => {
    return mapHashToField(seed, secp256k1_CURVE.n);
  }, "randomSecretKey");
  secp256k1.utils.randomSecretKey;
  function keygen(seed) {
    const secretKey = randomSecretKey(seed);
    return { secretKey, publicKey: schnorrGetPublicKey(secretKey) };
  }
  __name(keygen, "keygen");
  return {
    keygen,
    getPublicKey: schnorrGetPublicKey,
    sign: schnorrSign,
    verify: schnorrVerify,
    Point: Pointk1,
    utils: {
      randomSecretKey,
      randomPrivateKey: randomSecretKey,
      taggedHash,
      // TODO: remove
      lift_x,
      pointToBytes,
      numberToBytesBE,
      bytesToNumberBE,
      mod
    },
    lengths: {
      secretKey: size,
      publicKey: size,
      publicKeyHasPrefix: false,
      signature: size * 2,
      seed: seedLength
    }
  };
})();

// src/relay-worker.ts
var {
  relayInfo: relayInfo2,
  PAY_TO_RELAY_ENABLED: PAY_TO_RELAY_ENABLED2,
  RELAY_ACCESS_PRICE_SATS: RELAY_ACCESS_PRICE_SATS2,
  relayNpub: relayNpub2,
  nip05Users: nip05Users2,
  enableAntiSpam: enableAntiSpam2,
  enableGlobalDuplicateCheck: enableGlobalDuplicateCheck2,
  antiSpamKinds: antiSpamKinds2,
  checkValidNip05: checkValidNip052,
  blockedNip05Domains: blockedNip05Domains2,
  allowedNip05Domains: allowedNip05Domains2,
  zapRelays: zapRelays2,
  DB_PRUNING_ENABLED: DB_PRUNING_ENABLED2,
  DB_ARCHIVE_ENABLED: DB_ARCHIVE_ENABLED2,
  DB_SIZE_THRESHOLD_GB: DB_SIZE_THRESHOLD_GB2,
  DB_PRUNE_BATCH_SIZE: DB_PRUNE_BATCH_SIZE2,
  DB_PRUNE_TARGET_GB: DB_PRUNE_TARGET_GB2,
  ARCHIVE_SHARD_SIZE_GB: ARCHIVE_SHARD_SIZE_GB2,
  pruneProtectedKinds: pruneProtectedKinds2,
  MAX_OVERFLOW_SHARDS: MAX_OVERFLOW_SHARDS2,
  LIMITS: LIMITS2
} = config_exports;
var GIGABYTE = 1024 * 1024 * 1024;
var HEX_64 = /^[0-9a-f]{64}$/;
var HEX_128 = /^[0-9a-f]{128}$/;
var UNSTORABLE_TEXT = /\0|[\ud800-\udfff]/u;
var INDEXED_TAGS = ["p", "e", "a", "t", "d", "r", "L", "s", "u"];
var TAG_SELECTIVITY = ["e", "a", "d", "p", "r", "u", "t", "s", "L"];
var MAX_TAG_VALUE_LENGTH = 1024;
var MAX_TAG_CANDIDATES = 1e4;
var MAX_RESULT_BYTES = 8 * 1024 * 1024;
var SCHEMA_REVISION = "2";
var INVOICE_LIFETIME_SECONDS = 7 * 86400;
var encoder = new TextEncoder();
var unixTime = /* @__PURE__ */ __name(() => Math.floor(Date.now() / 1e3), "unixTime");
var delay = /* @__PURE__ */ __name((ms) => new Promise((resolve) => setTimeout(resolve, ms)), "delay");
var quoteList = /* @__PURE__ */ __name((values) => values.map((value) => `'${value}'`).join(", "), "quoteList");
var ARCHIVE_TABLES = [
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
var DATABASE_TABLES = [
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
var EVENT_INDEXES = [
  `CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_kind_created_at ON events(kind, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_pubkey_created_at ON events(pubkey, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_pubkey_kind_created_at ON events(pubkey, kind, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_tags_name_value_event ON tags(tag_name, tag_value, event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_tags_event_id ON tags(event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cache_multi_type_value_time ON event_tags_cache_multi(tag_type, tag_value, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_cache_multi_kind_type_value ON event_tags_cache_multi(kind, tag_type, tag_value, created_at DESC)`
];
var ADDRESS_INDEX = `CREATE INDEX IF NOT EXISTS idx_events_address ON events(pubkey, kind, tag_d) WHERE kind >= 30000 AND kind < 40000`;
var CONTENT_HASH_INDEX = `CREATE INDEX IF NOT EXISTS idx_content_hashes_event_id ON content_hashes(event_id)`;
var ARCHIVE_SCHEMA = [...ARCHIVE_TABLES, ...EVENT_INDEXES, ADDRESS_INDEX];
var OBSOLETE_TABLES = ["event_tags_cache", "mv_follow_graph", "mv_recent_notes", "mv_timeline_cache"];
var OBSOLETE_INDEXES = [
  "idx_events_pubkey",
  "idx_events_kind",
  "idx_events_created_at_kind",
  "idx_events_authors_kinds",
  "idx_events_tag_p_created_at",
  "idx_events_tag_e_created_at",
  "idx_events_tag_a_created_at",
  "idx_events_tag_t_created_at",
  "idx_events_tag_d_created_at",
  "idx_events_tag_r_created_at",
  "idx_events_tag_L_created_at",
  "idx_events_tag_s_created_at",
  "idx_events_tag_u_created_at",
  "idx_events_kind_tag_p",
  "idx_events_kind_tag_e",
  "idx_events_kind_tag_a",
  "idx_events_kind_tag_t",
  "idx_events_kind_tag_L",
  "idx_events_kind_tag_s",
  "idx_events_reply_to",
  "idx_events_root_thread",
  "idx_events_kind_created_at_covering",
  "idx_events_pubkey_kind_created_at_covering",
  "idx_events_created_at_covering",
  "idx_events_kind_pubkey_created_at_covering",
  "idx_tags_name_value",
  "idx_tags_value",
  "idx_tags_name_value_event_created",
  "idx_cache_multi_event_id",
  "idx_cache_multi_type_value_event",
  "idx_content_hashes_pubkey",
  "idx_content_hashes_created_at",
  "idx_content_hashes_pubkey_created"
];
var databaseReady = null;
var databaseRetryAt = 0;
function ensureDatabase(env) {
  if (!databaseReady || databaseRetryAt <= Date.now()) {
    databaseRetryAt = Date.now() + 6e4;
    databaseReady = initializeDatabase(env.RELAY_DATABASE).then(() => {
      databaseReady = Promise.resolve();
      databaseRetryAt = Infinity;
    }, (error) => {
      databaseRetryAt = Date.now() + 3e4;
      throw error;
    });
  }
  if (databaseRetryAt === Infinity)
    return databaseReady;
  return Promise.race([databaseReady, delay(6e4).then(() => {
    throw new Error("Database initialization timed out");
  })]);
}
__name(ensureDatabase, "ensureDatabase");
async function readSetting(session, key) {
  const row = await session.prepare("SELECT value FROM system_config WHERE key = ?").bind(key).first();
  return row?.value ?? null;
}
__name(readSetting, "readSetting");
async function writeSetting(session, key, value) {
  await session.prepare("INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)").bind(key, value).run();
}
__name(writeSetting, "writeSetting");
async function claimTask(session, key, intervalSeconds) {
  const now = unixTime();
  const row = await session.prepare(`
    INSERT INTO system_config (key, value) VALUES (?1, ?2)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
    WHERE CAST(system_config.value AS INTEGER) <= ?3
    RETURNING key
  `).bind(key, String(now), now - intervalSeconds).first();
  return row !== null;
}
__name(claimTask, "claimTask");
async function initializeDatabase(db) {
  const marker = await readSetting(db.withSession("first-unconstrained"), "relay_schema").catch(() => null);
  if (marker === SCHEMA_REVISION)
    return;
  const session = db.withSession("first-primary");
  await session.prepare(`
    CREATE TABLE IF NOT EXISTS system_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )
  `).run();
  for (let attempt = 0; !await claimTask(session, "schema_lock", 120); attempt++) {
    if (await readSetting(session, "relay_schema") === SCHEMA_REVISION)
      return;
    if (attempt >= 20)
      throw new Error("Database initialization is still running");
    await delay(500);
  }
  if (await readSetting(session, "relay_schema") === SCHEMA_REVISION)
    return;
  try {
    await session.batch(DATABASE_TABLES.map((sql) => session.prepare(sql)));
    const columns = await session.prepare("SELECT name FROM pragma_table_info(?)").bind("events").all();
    if (!columns.results.some((column) => column.name === "tag_d")) {
      await session.prepare("ALTER TABLE events ADD COLUMN tag_d TEXT").run();
    }
    for (const sql of [...EVENT_INDEXES, CONTENT_HASH_INDEX])
      await session.prepare(sql).run();
    for (const sql of [...OBSOLETE_TABLES.map((name) => `DROP TABLE IF EXISTS ${name}`), ...OBSOLETE_INDEXES.map((name) => `DROP INDEX IF EXISTS ${name}`)]) {
      await session.prepare(sql).run().catch((error) => console.error(`${sql} failed:`, error));
    }
    for (let changes = 1; changes > 0; ) {
      const result = await session.prepare(`
        UPDATE events SET tag_d = COALESCE((SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'd' LIMIT 1), '')
        WHERE rowid IN (SELECT rowid FROM events INDEXED BY idx_events_kind_created_at WHERE kind >= 30000 AND kind < 40000 AND tag_d IS NULL LIMIT 5000)
      `).run();
      changes = result.meta.changes;
    }
    await backfillIndexedTags(session);
    await session.batch([
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('cleanup_v1', '1'), ('db_initialized', '1'), ('schema_version', '6')`),
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('relay_schema', ?)`).bind(SCHEMA_REVISION)
    ]);
    await session.prepare(ADDRESS_INDEX).run().catch((error) => console.error("Address index creation failed:", error));
    await session.prepare("PRAGMA optimize").run().catch(() => void 0);
  } finally {
    await session.prepare(`DELETE FROM system_config WHERE key = 'schema_lock'`).run().catch(() => void 0);
  }
}
__name(initializeDatabase, "initializeDatabase");
async function backfillIndexedTags(session) {
  const progress = await readSetting(session, "tag_backfill");
  if (progress === null) {
    const indexed = await session.prepare("SELECT 1 FROM event_tags_cache_multi LIMIT 1").first();
    if (indexed)
      return;
  }
  const last = await session.prepare("SELECT MAX(rowid) AS id FROM tags").first();
  const step = 2e4;
  for (let start = Number(progress ?? 0); start < (last?.id ?? 0); start += step) {
    await session.batch([
      session.prepare(`
        INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
        SELECT e.id, e.pubkey, e.kind, e.created_at, t.tag_name, t.tag_value
        FROM tags t CROSS JOIN events e ON e.id = t.event_id
        WHERE t.rowid > ? AND t.rowid <= ? AND t.tag_name IN (${quoteList(INDEXED_TAGS)}) AND LENGTH(t.tag_value) <= ${MAX_TAG_VALUE_LENGTH}
      `).bind(start, start + step),
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('tag_backfill', ?)`).bind(String(start + step)),
      session.prepare(`INSERT OR REPLACE INTO system_config (key, value) VALUES ('schema_lock', ?)`).bind(String(unixTime()))
    ]);
  }
  await session.prepare(`DELETE FROM system_config WHERE key = 'tag_backfill'`).run();
}
__name(backfillIndexedTags, "backfillIndexedTags");
function parseEvent(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return "invalid: event object required";
  const { id, pubkey, created_at, kind, tags, content, sig } = value;
  if (typeof id !== "string" || !HEX_64.test(id))
    return "invalid: id must be 64 lowercase hex characters";
  if (typeof pubkey !== "string" || !HEX_64.test(pubkey))
    return "invalid: pubkey must be 64 lowercase hex characters";
  if (typeof sig !== "string" || !HEX_128.test(sig))
    return "invalid: sig must be 128 lowercase hex characters";
  if (!Number.isSafeInteger(created_at) || created_at < 0)
    return "invalid: created_at must be a unix timestamp in seconds";
  if (!Number.isInteger(kind) || kind < 0 || kind > 65535)
    return "invalid: kind must be an integer between 0 and 65535";
  if (typeof content !== "string")
    return "invalid: content must be a string";
  if (!Array.isArray(tags))
    return "invalid: tags must be an array";
  if (tags.length > LIMITS2.eventTags)
    return `invalid: too many tags (max ${LIMITS2.eventTags})`;
  if (content.length > LIMITS2.contentLength)
    return `invalid: content is too long (max ${LIMITS2.contentLength})`;
  if (UNSTORABLE_TEXT.test(content))
    return "invalid: content contains unsupported characters";
  for (const tag of tags) {
    if (!Array.isArray(tag))
      return "invalid: tags must be arrays of strings";
    for (const item of tag) {
      if (typeof item !== "string")
        return "invalid: tags must be arrays of strings";
      if (UNSTORABLE_TEXT.test(item))
        return "invalid: tags contain unsupported characters";
    }
  }
  return { id, pubkey, created_at, kind, tags, content, sig };
}
__name(parseEvent, "parseEvent");
async function verifyEvent(event) {
  const serialized = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(serialized)));
  if (bytesToHex2(digest) !== event.id)
    return false;
  try {
    return schnorr.verify(hexToBytes2(event.sig), digest, hexToBytes2(event.pubkey));
  } catch {
    return false;
  }
}
__name(verifyEvent, "verifyEvent");
function countLeadingZeroBits(id) {
  let bits = 0;
  for (const digit of id) {
    const value = parseInt(digit, 16);
    bits += value === 0 ? 4 : Math.clz32(value) - 28;
    if (value !== 0)
      break;
  }
  return bits;
}
__name(countLeadingZeroBits, "countLeadingZeroBits");
function hexToBytes2(hexString) {
  const bytes = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hexString.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}
__name(hexToBytes2, "hexToBytes");
function bytesToHex2(bytes) {
  let hex = "";
  for (const byte of bytes)
    hex += byte.toString(16).padStart(2, "0");
  return hex;
}
__name(bytesToHex2, "bytesToHex");
async function hashContent(event) {
  if (!enableAntiSpam2 || !antiSpamKinds2.has(event.kind))
    return void 0;
  const contentToHash = enableGlobalDuplicateCheck2 ? JSON.stringify({ kind: event.kind, tags: event.tags, content: event.content }) : JSON.stringify({ pubkey: event.pubkey, kind: event.kind, tags: event.tags, content: event.content });
  return bytesToHex2(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(contentToHash))));
}
__name(hashContent, "hashContent");
async function hasPaidForRelay(pubkeys, env) {
  const session = env.RELAY_DATABASE.withSession("first-unconstrained");
  const result = await session.prepare(
    "SELECT pubkey FROM paid_pubkeys WHERE pubkey IN (SELECT value FROM json_each(?))"
  ).bind(JSON.stringify(pubkeys)).all();
  return new Set(result.results.map((row) => row.pubkey));
}
__name(hasPaidForRelay, "hasPaidForRelay");
async function savePaidPubkey(pubkey, amountSats, env) {
  const session = env.RELAY_DATABASE.withSession("first-primary");
  await session.prepare(`
    INSERT INTO paid_pubkeys (pubkey, paid_at, amount_sats)
    VALUES (?, ?, ?)
    ON CONFLICT(pubkey) DO UPDATE SET
      paid_at = excluded.paid_at,
      amount_sats = excluded.amount_sats
  `).bind(pubkey, unixTime(), amountSats).run();
}
__name(savePaidPubkey, "savePaidPubkey");
var BECH32_ALPHABET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
function decodeBech32(value, prefix) {
  const text = value.trim().toLowerCase();
  if (!text.startsWith(`${prefix}1`))
    return null;
  const words = Array.from(text.slice(prefix.length + 1), (char) => BECH32_ALPHABET.indexOf(char));
  if (words.length < 7 || words.includes(-1))
    return null;
  const expanded = [...Array.from(prefix, (char) => char.charCodeAt(0) >> 5), 0, ...Array.from(prefix, (char) => char.charCodeAt(0) & 31), ...words];
  let checksum = 1;
  for (const word of expanded) {
    const top = checksum >>> 25;
    checksum = (checksum & 33554431) << 5 ^ word;
    [996825010, 642813549, 513874426, 1027748829, 705979059].forEach((generator, i) => {
      if (top >> i & 1)
        checksum ^= generator;
    });
  }
  if (checksum !== 1)
    return null;
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (const word of words.slice(0, -6)) {
    buffer = (buffer << 5 | word) & 4095;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push(buffer >> bits & 255);
    }
  }
  return new Uint8Array(bytes);
}
__name(decodeBech32, "decodeBech32");
function operatorPubkey() {
  const decoded = decodeBech32(relayNpub2, "npub");
  return decoded?.length === 32 ? bytesToHex2(decoded) : relayInfo2.pubkey;
}
__name(operatorPubkey, "operatorPubkey");
function invoiceMillisats(invoice) {
  const match = /^ln(?:bcrt|bc|tbs|tb)(\d+)([munp]?)1/.exec(invoice.toLowerCase());
  if (!match)
    return 0;
  const unit = { "": 1e11, m: 1e8, u: 1e5, n: 100, p: 0.1 }[match[2]] ?? 0;
  return Math.floor(Number(match[1]) * unit);
}
__name(invoiceMillisats, "invoiceMillisats");
async function fetchFromRelays(relays, filters, timeoutMs = 4e3) {
  const found = /* @__PURE__ */ new Map();
  await Promise.all(relays.map((relay) => new Promise((resolve) => {
    let socket;
    const finish = /* @__PURE__ */ __name(() => {
      clearTimeout(timer);
      try {
        socket?.close();
      } catch {
      }
      resolve();
    }, "finish");
    const timer = setTimeout(finish, timeoutMs);
    try {
      socket = new WebSocket(relay);
    } catch {
      return finish();
    }
    socket.addEventListener("open", () => socket.send(JSON.stringify(["REQ", "lookup", ...filters])));
    socket.addEventListener("message", (message) => {
      try {
        const data = JSON.parse(String(message.data));
        if (data[0] === "EOSE" || data[0] === "CLOSED")
          return finish();
        if (data[0] !== "EVENT" || found.size >= 2e3)
          return;
        const event = parseEvent(data[2]);
        if (typeof event !== "string")
          found.set(`${event.id}:${event.sig}`, event);
      } catch {
      }
    });
    socket.addEventListener("error", finish);
    socket.addEventListener("close", finish);
  })));
  return Array.from(found.values());
}
__name(fetchFromRelays, "fetchFromRelays");
async function fetchProfile(pubkey, relays, env) {
  const filter = { kinds: [0], authors: [pubkey], tags: [], limit: 1 };
  const [[local]] = await queryDatabase([[filter]], env).then((results) => results[0].events);
  const candidates = local ? [JSON.parse(local.json)] : await fetchFromRelays(relays, [{ kinds: [0], authors: [pubkey], limit: 1 }]);
  candidates.sort((a, b) => b.created_at - a.created_at);
  for (const event of candidates) {
    if (event.kind !== 0 || event.pubkey !== pubkey || !await verifyEvent(event))
      continue;
    try {
      const profile = JSON.parse(event.content);
      return typeof profile === "object" ? profile : null;
    } catch {
      return null;
    }
  }
  return null;
}
__name(fetchProfile, "fetchProfile");
var DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;
function parseInternetIdentifier(value) {
  if (typeof value !== "string")
    return null;
  const parts = value.trim().toLowerCase().split("@");
  if (parts.length > 2)
    return null;
  const [name, domain] = parts.length === 2 ? parts : ["_", parts[0]];
  return /^[a-z0-9._+-]{1,64}$/.test(name) && DOMAIN.test(domain) ? { name, domain } : null;
}
__name(parseInternetIdentifier, "parseInternetIdentifier");
async function fetchJson(url, redirect = "manual", maxBytes = 1024 * 1024) {
  const response = await fetch(url, { redirect, signal: AbortSignal.timeout(8e3), headers: { Accept: "application/json" } });
  if (!response.ok || !response.body || Number(response.headers.get("Content-Length") ?? 0) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let text = "";
  for (let size = 0; ; ) {
    const { done, value } = await reader.read();
    if (done)
      break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
__name(fetchJson, "fetchJson");
var zapProvider = null;
async function getZapProvider(env) {
  if (zapProvider && zapProvider.expires > Date.now())
    return zapProvider.details;
  const profile = await fetchProfile(operatorPubkey(), zapRelays2, env);
  const address = parseInternetIdentifier(profile?.lud16);
  const lnurl = typeof profile?.lud06 === "string" ? decodeBech32(profile.lud06, "lnurl") : null;
  const url = address ? `https://${address.domain}/.well-known/lnurlp/${encodeURIComponent(address.name)}` : lnurl ? new TextDecoder().decode(lnurl) : "";
  const provider = url.startsWith("https://") ? await fetchJson(url, "follow") : null;
  if (!provider?.allowsNostr || !HEX_64.test(String(provider.nostrPubkey)) || !String(provider.callback).startsWith("https://")) {
    throw new Error("Zap provider for the relay operator could not be resolved");
  }
  zapProvider = { details: { callback: provider.callback, pubkey: provider.nostrPubkey }, expires: Date.now() + 6e5 };
  return zapProvider.details;
}
__name(getZapProvider, "getZapProvider");
var tagValues = /* @__PURE__ */ __name((event, name) => event.tags.filter((tag) => tag[0] === name).map((tag) => tag[1]), "tagValues");
async function parseZapRequest(value, millisats) {
  if (!value || value.length > 8192)
    return null;
  let event;
  try {
    event = parseEvent(JSON.parse(value));
  } catch {
    return null;
  }
  if (typeof event === "string" || event.kind !== 9734 || Math.abs(event.created_at - unixTime()) > 600)
    return null;
  if (tagValues(event, "p").join() !== operatorPubkey() || tagValues(event, "amount").join() !== String(millisats))
    return null;
  return await verifyEvent(event) ? event : null;
}
__name(parseZapRequest, "parseZapRequest");
async function createInvoice(url, env) {
  const millisats = RELAY_ACCESS_PRICE_SATS2 * 1e3;
  const zapRequest = await parseZapRequest(url.searchParams.get("nostr"), millisats);
  if (!zapRequest)
    return null;
  await ensureDatabase(env);
  const provider = await getZapProvider(env);
  const callback = new URL(provider.callback);
  callback.searchParams.set("amount", String(millisats));
  callback.searchParams.set("nostr", JSON.stringify(zapRequest));
  const result = await fetchJson(callback.href, "follow");
  const invoice = typeof result?.pr === "string" ? result.pr.toLowerCase() : "";
  if (invoiceMillisats(invoice) !== millisats)
    throw new Error("Zap provider returned an unusable invoice");
  const verifyUrl = typeof result.verify === "string" && result.verify.startsWith("https://") ? result.verify : null;
  const session = env.RELAY_DATABASE.withSession("first-primary");
  await session.batch([
    session.prepare("DELETE FROM payment_invoices WHERE created_at < ?").bind(unixTime() - INVOICE_LIFETIME_SECONDS),
    session.prepare("INSERT INTO payment_invoices (invoice, pubkey, verify_url, created_at) VALUES (?, ?, ?, ?)").bind(invoice, zapRequest.pubkey, verifyUrl, unixTime())
  ]);
  return invoice;
}
__name(createInvoice, "createInvoice");
async function findPaidInvoice(pubkey, pending, env) {
  const settled = await Promise.all(pending.map(async ({ invoice, verify_url }) => {
    const status = verify_url ? await fetchJson(verify_url, "follow").catch(() => null) : null;
    return status?.settled === true && String(status.pr ?? invoice).toLowerCase() === invoice;
  }));
  const index = settled.indexOf(true);
  if (index >= 0)
    return pending[index].invoice;
  const provider = await getZapProvider(env);
  const filter = {
    kinds: [9735],
    authors: [provider.pubkey],
    "#p": [operatorPubkey()],
    since: Math.min(...pending.map((row) => row.created_at)) - 60
  };
  const invoices = new Set(pending.map((row) => row.invoice));
  for (const receipt of await fetchFromRelays(zapRelays2, [{ ...filter, "#P": [pubkey], limit: 100 }, { ...filter, limit: 500 }])) {
    const invoice = tagValues(receipt, "bolt11")[0]?.toLowerCase();
    if (receipt.kind !== 9735 || receipt.pubkey !== provider.pubkey || !invoices.has(invoice))
      continue;
    if (await verifyEvent(receipt))
      return invoice;
  }
}
__name(findPaidInvoice, "findPaidInvoice");
var paymentLimiters = /* @__PURE__ */ new Map();
function canRequestPayment(request) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  if (paymentLimiters.size >= 1e4)
    paymentLimiters.clear();
  let limiter = paymentLimiters.get(ip);
  if (!limiter)
    paymentLimiters.set(ip, limiter = new RateLimiter(10 / 6e4, 10));
  return limiter.removeToken();
}
__name(canRequestPayment, "canRequestPayment");
async function confirmPayment(pubkey, env) {
  if ((await hasPaidForRelay([pubkey], env)).has(pubkey))
    return true;
  const session = env.RELAY_DATABASE.withSession("first-primary");
  const now = unixTime();
  const pending = await session.prepare(`
    UPDATE payment_invoices SET checked_at = ?1
    WHERE invoice IN (
      SELECT invoice FROM payment_invoices
      WHERE pubkey = ?2 AND paid_at IS NULL AND created_at > ?3 AND checked_at <= ?1 - 3
      ORDER BY created_at DESC LIMIT 20
    )
    RETURNING invoice, verify_url, created_at
  `).bind(now, pubkey, now - INVOICE_LIFETIME_SECONDS).all();
  if (pending.results.length === 0)
    return false;
  const invoice = await findPaidInvoice(pubkey, pending.results, env);
  if (!invoice)
    return false;
  await savePaidPubkey(pubkey, invoiceMillisats(invoice) / 1e3, env);
  await session.prepare("UPDATE payment_invoices SET paid_at = ? WHERE invoice = ?").bind(now, invoice).run();
  return true;
}
__name(confirmPayment, "confirmPayment");
var nip05Results = /* @__PURE__ */ new Map();
async function hasValidNip05(event, env) {
  if (!checkValidNip052 || event.kind === 1059 || event.kind === 0)
    return true;
  const cached = nip05Results.get(event.pubkey);
  if (cached && cached.expires > Date.now())
    return cached.valid;
  const valid = await validateNip05(event.pubkey, env).catch(() => false);
  if (nip05Results.size >= 1e4)
    nip05Results.clear();
  nip05Results.set(event.pubkey, { valid, expires: Date.now() + (valid ? 36e5 : 6e4) });
  return valid;
}
__name(hasValidNip05, "hasValidNip05");
async function validateNip05(pubkey, env) {
  const profile = await fetchProfile(pubkey, ["wss://relay.primal.net"], env);
  const address = parseInternetIdentifier(profile?.nip05);
  if (!address || blockedNip05Domains2.has(address.domain))
    return false;
  if (allowedNip05Domains2.size > 0 && !allowedNip05Domains2.has(address.domain))
    return false;
  const data = await fetchJson(`https://${address.domain}/.well-known/nostr.json?name=${encodeURIComponent(address.name)}`);
  return findName(data?.names, address.name) === pubkey;
}
__name(validateNip05, "validateNip05");
function findName(names, name) {
  return Object.entries(names ?? {}).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
}
__name(findName, "findName");
var MAX_FILTER_IDS = 5e3;
function parseFilters(values) {
  if (values.length === 0)
    return "invalid: at least one filter required";
  if (values.length > LIMITS2.filtersPerRequest)
    return `invalid: too many filters (max ${LIMITS2.filtersPerRequest})`;
  const filters = [];
  for (const value of values) {
    const filter = parseFilter(value);
    if (typeof filter === "string")
      return filter;
    if (filter)
      filters.push(filter);
  }
  return filters;
}
__name(parseFilters, "parseFilters");
function parseFilter(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return "invalid: filter must be an object";
  const filter = { tags: [], limit: LIMITS2.queryLimit };
  let empty = false;
  for (const key of ["ids", "authors", "kinds"]) {
    const list = value[key];
    if (list === void 0 || list === null)
      continue;
    if (!Array.isArray(list))
      return `invalid: ${key} must be an array`;
    const valid = key === "kinds" ? list.every((item) => Number.isInteger(item) && item >= 0 && item <= 65535) : list.every((item) => typeof item === "string" && HEX_64.test(item));
    if (!valid)
      return `invalid: ${key} must contain only ${key === "kinds" ? "integers between 0 and 65535" : "64 character lowercase hex strings"}`;
    if (key === "ids" && list.length > MAX_FILTER_IDS)
      return `invalid: too many event IDs (max ${MAX_FILTER_IDS})`;
    empty || (empty = list.length === 0);
    filter[key] = Array.from(new Set(list)).sort();
  }
  for (const key of ["since", "until", "limit"]) {
    const number = value[key];
    if (number === void 0 || number === null)
      continue;
    if (typeof number !== "number" || !Number.isFinite(number) || number < 0)
      return `invalid: ${key} must be a non-negative integer`;
    filter[key] = key === "limit" ? Math.min(Math.floor(number), LIMITS2.queryLimit) : Math.min(Math.floor(number), Number.MAX_SAFE_INTEGER);
  }
  for (const key of Object.keys(value).sort()) {
    if (!key.startsWith("#") || value[key] === void 0 || value[key] === null)
      continue;
    if (!/^#[a-zA-Z]$/.test(key))
      return "unsupported: only single-letter tag filters are supported";
    const list = value[key];
    if (!Array.isArray(list) || !list.every((item) => typeof item === "string"))
      return `invalid: ${key} must be an array of strings`;
    empty || (empty = list.length === 0);
    filter.tags.push([key[1], Array.from(new Set(list)).sort()]);
  }
  if (value.cursor !== void 0 && value.cursor !== null) {
    const match = /^(\d{1,15}):([0-9a-f]{64})$/.exec(String(value.cursor));
    if (!match)
      return "invalid: cursor must be formatted as timestamp:id";
    filter.cursor = [Number(match[1]), match[2]];
  }
  if (filter.since !== void 0 && filter.until !== void 0 && filter.since > filter.until)
    empty = true;
  return empty ? null : filter;
}
__name(parseFilter, "parseFilter");
function countFilterValues(filter) {
  return 1 + (filter.ids?.length ?? 0) + (filter.authors?.length ?? 0) + (filter.kinds?.length ?? 0) + filter.tags.reduce((total, [, values]) => total + values.length, 0);
}
__name(countFilterValues, "countFilterValues");
var _SqlConditions = class _SqlConditions {
  constructor() {
    this.clauses = [];
    this.values = [];
  }
  add(clause, ...values) {
    this.clauses.push(clause);
    this.values.push(...values);
    return this;
  }
  addList(column, list) {
    return list ? this.add(`${column} IN (SELECT value FROM json_each(?))`, JSON.stringify(list)) : this;
  }
  get sql() {
    return this.clauses.length > 0 ? this.clauses.join(" AND ") : "1";
  }
  get params() {
    return this.values;
  }
};
__name(_SqlConditions, "SqlConditions");
var SqlConditions = _SqlConditions;
function addTimeRange(conditions, filter, table, idColumn) {
  if (filter.since !== void 0)
    conditions.add(`${table}.created_at >= ?`, filter.since);
  if (filter.until !== void 0)
    conditions.add(`${table}.created_at <= ?`, filter.until);
  if (filter.cursor) {
    const [timestamp, id] = filter.cursor;
    conditions.add(`${table}.created_at <= ? AND (${table}.created_at < ? OR ${idColumn} > ?)`, timestamp, timestamp, id);
  }
}
__name(addTimeRange, "addTimeRange");
function addTagMatches(conditions, tags, idColumn) {
  for (const [name, values] of tags) {
    conditions.add(
      INDEXED_TAGS.includes(name) ? `EXISTS (SELECT 1 FROM event_tags_cache_multi x WHERE x.event_id = ${idColumn} AND x.tag_type = ? AND x.tag_value IN (SELECT value FROM json_each(?)))` : `EXISTS (SELECT 1 FROM tags x WHERE x.event_id = ${idColumn} AND x.tag_name = ? AND x.tag_value IN (SELECT value FROM json_each(?)))`,
      name,
      JSON.stringify(values)
    );
  }
}
__name(addTagMatches, "addTagMatches");
function selectEventRows(filter) {
  const { ids, authors, kinds, tags } = filter;
  const conditions = new SqlConditions();
  const tieBreak = filter.cursor ? ", e.id" : "";
  const fewAuthors = authors !== void 0 && authors.length <= 10;
  const identifiers = tags.find(([name]) => name === "d");
  const addressed = authors && kinds?.every(isAddressableKind) && identifiers && authors.length * kinds.length * identifiers[1].length <= 5e3;
  const driver = ids || addressed ? void 0 : TAG_SELECTIVITY.map((name) => tags.find((tag) => tag[0] === name)).find((tag) => tag && (!fewAuthors || tag[0] === "e" || tag[0] === "a"));
  if (driver) {
    const index = kinds ? "idx_cache_multi_kind_type_value" : "idx_cache_multi_type_value_time";
    conditions.add("m.tag_type = ?", driver[0]).addList("m.tag_value", driver[1]).addList("m.kind", kinds).addList("m.pubkey", authors);
    addTimeRange(conditions, filter, "m", "m.event_id");
    addTagMatches(conditions, tags.filter((tag) => tag !== driver), "m.event_id");
    return {
      sql: `id IN (SELECT event_id FROM (SELECT DISTINCT m.event_id, m.created_at FROM event_tags_cache_multi m INDEXED BY ${index} WHERE ${conditions.sql} ORDER BY m.created_at DESC${filter.cursor ? ", m.event_id" : ""} LIMIT ?))`,
      params: [...conditions.params, filter.limit]
    };
  }
  let source = "events e";
  let remaining = tags;
  if (ids) {
    conditions.addList("e.id", ids);
  } else if (addressed) {
    addTimeRange(conditions, filter, "e", "e.id");
    addTagMatches(conditions, tags.filter((tag) => tag !== identifiers), "e.id");
    return {
      sql: `rowid IN (SELECT e.rowid FROM json_each(?) a CROSS JOIN json_each(?) k CROSS JOIN json_each(?) d CROSS JOIN events e
        WHERE e.pubkey = a.value AND e.kind = k.value AND e.tag_d = d.value AND e.kind >= 30000 AND e.kind < 40000 AND ${conditions.sql}
        ORDER BY e.created_at DESC${tieBreak} LIMIT ?)`,
      params: [authors, kinds, identifiers[1]].map((list) => JSON.stringify(list)).concat(conditions.params, filter.limit)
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
    source += ` INDEXED BY ${kinds ? "idx_events_pubkey_kind_created_at" : "idx_events_pubkey_created_at"}`;
  } else {
    source += ` INDEXED BY ${kinds ? "idx_events_kind_created_at" : "idx_events_created_at"}`;
  }
  conditions.addList("e.pubkey", authors).addList("e.kind", kinds);
  addTimeRange(conditions, filter, "e", "e.id");
  addTagMatches(conditions, remaining, "e.id");
  return {
    sql: `rowid IN (SELECT e.rowid FROM ${source} WHERE ${conditions.sql} ORDER BY e.created_at DESC${tieBreak} LIMIT ?)`,
    params: [...conditions.params, filter.limit]
  };
}
__name(selectEventRows, "selectEventRows");
function buildQuery(filter, maxBytes) {
  const rows = selectEventRows(filter);
  const size = "OCTET_LENGTH(content) + OCTET_LENGTH(tags)";
  return {
    sql: `SELECT id, pubkey, created_at, kind, tags, content, sig, total FROM (
      SELECT id, pubkey, created_at, kind, tags, content, sig, ${size} AS size,
        SUM(${size}) OVER (ORDER BY created_at DESC, id ROWS UNBOUNDED PRECEDING) AS total
      FROM events WHERE ${rows.sql}
    ) WHERE total - size < ? ORDER BY created_at DESC, id LIMIT ?`,
    params: [...rows.params, maxBytes, filter.limit]
  };
}
__name(buildQuery, "buildQuery");
var resultBytesPerFilter = /* @__PURE__ */ __name((filters) => Math.floor(MAX_RESULT_BYTES / Math.max(1, filters)), "resultBytesPerFilter");
var compareEvents = /* @__PURE__ */ __name((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0), "compareEvents");
var toStoredEvent = /* @__PURE__ */ __name((row) => new StoredEvent(row.id, row.pubkey, row.created_at, row.kind, row.tags, row.content, row.sig), "toStoredEvent");
async function queryDatabase(requests, env) {
  const session = env.RELAY_DATABASE.withSession("first-unconstrained");
  const statements = [session.prepare(`SELECT value FROM system_config WHERE key = 'archive_shards'`)];
  for (const filters of requests) {
    for (const filter of filters) {
      const query = buildQuery(filter, resultBytesPerFilter(filters.length));
      statements.push(session.prepare(query.sql).bind(...query.params));
    }
  }
  const [manifest, ...results] = await session.batch(statements);
  const archives = parseArchiveShards(manifest.results[0]?.value);
  return Promise.all(requests.map(async (filters) => {
    const rows = results.splice(0, filters.length).map((result) => result.results);
    const events = await Promise.all(filters.map((filter, i) => completeFromArchives(filter, rows[i], resultBytesPerFilter(filters.length), archives, env)));
    return { events, archives };
  }));
}
__name(queryDatabase, "queryDatabase");
var isArchivableKind = /* @__PURE__ */ __name((kind) => kind !== 5 && !isReplaceableKind(kind) && !isAddressableKind(kind) && !pruneProtectedKinds2.has(kind), "isArchivableKind");
var ARCHIVABLE_SQL = `kind NOT IN (${[0, 3, 5, ...pruneProtectedKinds2].join(", ")}) AND NOT (kind >= 10000 AND kind < 20000) AND NOT (kind >= 30000 AND kind < 40000)`;
function parseArchiveShards(value) {
  return typeof value === "string" ? JSON.parse(value) : [];
}
__name(parseArchiveShards, "parseArchiveShards");
var _ArchiveUnsupportedError = class _ArchiveUnsupportedError extends Error {
};
__name(_ArchiveUnsupportedError, "ArchiveUnsupportedError");
var ArchiveUnsupportedError = _ArchiveUnsupportedError;
async function callArchive(name, action, body, env) {
  const stub = env.RELAY_WEBSOCKET.get(env.RELAY_WEBSOCKET.idFromName(name));
  const response = await stub.fetch(new Request(`https://internal/archive/${action}`, { method: "POST", body: JSON.stringify(body) }));
  if (response.status === 501)
    throw new ArchiveUnsupportedError("Durable Object storage has no SQLite support");
  if (!response.ok)
    throw new Error(`Archive ${name} failed to ${action}: ${response.status}`);
  return await response.json();
}
__name(callArchive, "callArchive");
async function completeFromArchives(filter, rows, maxBytes, archives, env) {
  const last = rows[rows.length - 1];
  const truncated = last !== void 0 && last.total >= maxBytes;
  const events = new Map(rows.map((row) => [row.id, toStoredEvent(row)]));
  const searchable = !truncated && archives.length > 0 && (!filter.kinds || filter.kinds.some(isArchivableKind)) && events.size < (filter.ids?.length ?? Infinity);
  if (!searchable)
    return Array.from(events.values());
  const bytesLeft = maxBytes - (last?.total ?? 0);
  const oldestNeeded = /* @__PURE__ */ __name(() => {
    if (events.size < filter.limit)
      return filter.since ?? 0;
    return Math.max(filter.since ?? 0, Array.from(events.values()).sort(compareEvents)[filter.limit - 1].created_at);
  }, "oldestNeeded");
  const shards = archives.filter((shard) => shard.min <= Math.min(filter.until ?? Infinity, filter.cursor?.[0] ?? Infinity)).sort((a, b) => b.max - a.max);
  for (let width = 1; shards.length > 0; width *= 2) {
    const since = oldestNeeded();
    const group = shards.splice(0, width).filter((shard) => shard.max >= since);
    if (group.length === 0)
      break;
    const found = await Promise.all(group.map((shard) => callArchive(shard.name, "query", { filter: { ...filter, since }, maxBytes: bytesLeft }, env)));
    for (const row of found.flat())
      events.set(row.id, toStoredEvent(row));
  }
  return Array.from(events.values()).sort(compareEvents).slice(0, filter.limit);
}
__name(completeFromArchives, "completeFromArchives");
var eventClass = /* @__PURE__ */ __name((kind) => isReplaceableKind(kind) ? 1 : isAddressableKind(kind) ? 2 : 0, "eventClass");
var identifierTag = /* @__PURE__ */ __name((event) => event.tags.find((tag) => tag[0] === "d")?.[1] ?? "", "identifierTag");
function eventAddress(event) {
  switch (eventClass(event.kind)) {
    case 1:
      return `${event.kind}:${event.pubkey}:`;
    case 2:
      return `${event.kind}:${event.pubkey}:${event.tags.find((tag) => tag[0] === "d")?.[1] ?? ""}`;
    default:
      return null;
  }
}
__name(eventAddress, "eventAddress");
var INCOMING_EVENTS = `incoming AS MATERIALIZED (
  SELECT value->>0 AS id, value->>1 AS pubkey, value->>2 AS created_at, value->>3 AS kind, value->4 AS tags, value->>5 AS content,
    value->>6 AS sig, value->>7 AS class, value->>8 AS tag_d, value->>9 AS hash
  FROM json_each(?1)
)`;
var IS_DELETED = `(i.kind != 5 AND (
  EXISTS (SELECT 1 FROM event_tags_cache_multi d INDEXED BY idx_cache_multi_kind_type_value
    WHERE d.kind = 5 AND d.tag_type = 'e' AND d.tag_value = i.id AND d.pubkey = i.pubkey)
  OR (i.class != 0 AND EXISTS (SELECT 1 FROM event_tags_cache_multi d INDEXED BY idx_cache_multi_kind_type_value
    WHERE d.kind = 5 AND d.tag_type = 'a' AND d.tag_value = i.kind || ':' || i.pubkey || ':' || i.tag_d
      AND d.created_at >= i.created_at AND d.pubkey = i.pubkey))
))`;
var IS_SUPERSEDED = `(CASE i.class
  WHEN 1 THEN EXISTS (SELECT 1 FROM events n INDEXED BY idx_events_pubkey_kind_created_at
    WHERE n.pubkey = i.pubkey AND n.kind = i.kind AND n.created_at >= i.created_at AND (n.created_at > i.created_at OR n.id < i.id))
  WHEN 2 THEN EXISTS (SELECT 1 FROM events n
    WHERE n.pubkey = i.pubkey AND n.kind = i.kind AND n.kind >= 30000 AND n.kind < 40000 AND n.tag_d = i.tag_d
      AND (n.created_at > i.created_at OR (n.created_at = i.created_at AND n.id < i.id)))
  ELSE 0 END)`;
var IS_REPEATED = `(i.hash IS NOT NULL AND EXISTS (SELECT 1 FROM content_hashes h WHERE h.hash = i.hash AND h.event_id != i.id))`;
var toIncoming = /* @__PURE__ */ __name(({ event, hash }, withContent) => [
  event.id,
  event.pubkey,
  event.created_at,
  event.kind,
  withContent ? event.tags : [],
  withContent ? event.content : "",
  withContent ? event.sig : "",
  eventClass(event.kind),
  identifierTag(event),
  hash ?? null
], "toIncoming");
async function checkEvents(pending, env) {
  const session = env.RELAY_DATABASE.withSession("first-unconstrained");
  const result = await session.prepare(`
    WITH ${INCOMING_EVENTS}
    SELECT i.id AS id, CASE
      WHEN EXISTS (SELECT 1 FROM events e WHERE e.id = i.id) THEN 'duplicate'
      WHEN ${IS_DELETED} THEN 'deleted'
      WHEN ${IS_SUPERSEDED} THEN 'superseded'
      WHEN ${IS_REPEATED} THEN 'repeated'
      ELSE 'new' END AS status
    FROM incoming i
  `).bind(JSON.stringify(pending.map((item) => toIncoming(item, false)))).all();
  return new Map(result.results.map((row) => [row.id, row.status]));
}
__name(checkEvents, "checkEvents");
var INSERT_EVENTS = `
  WITH ${INCOMING_EVENTS}
  INSERT INTO events (id, pubkey, created_at, kind, tags, content, sig, tag_d)
  SELECT i.id, i.pubkey, i.created_at, i.kind, i.tags, i.content, i.sig, CASE WHEN i.class = 2 THEN i.tag_d END
  FROM incoming i
  WHERE NOT ${IS_DELETED} AND NOT ${IS_SUPERSEDED} AND NOT ${IS_REPEATED}
  ON CONFLICT(id) DO NOTHING`;
var INSERT_INDEXED_TAGS = `
  INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
  SELECT i.value->>0, i.value->>1, i.value->>3, i.value->>2, t.value->>0, t.value->>1
  FROM json_each(?1) i CROSS JOIN json_each(i.value, '$[4]') t
  WHERE t.value->>0 IN (${quoteList(INDEXED_TAGS)}) AND LENGTH(t.value->>1) <= ${MAX_TAG_VALUE_LENGTH}
    AND EXISTS (SELECT 1 FROM events e WHERE e.id = i.value->>0)`;
var INSERT_OTHER_TAGS = `
  INSERT INTO tags (event_id, tag_name, tag_value)
  SELECT i.value->>0, t.value->>0, t.value->>1
  FROM json_each(?1) i CROSS JOIN json_each(i.value, '$[4]') t
  WHERE (LENGTH(t.value->>0) = 1 OR t.value->>0 = 'expiration') AND t.value->>0 NOT IN (${quoteList(INDEXED_TAGS)})
    AND LENGTH(t.value->>1) <= ${MAX_TAG_VALUE_LENGTH}
    AND EXISTS (SELECT 1 FROM events e WHERE e.id = i.value->>0)
    AND NOT EXISTS (SELECT 1 FROM tags x WHERE x.event_id = i.value->>0)`;
var INSERT_CONTENT_HASHES = `
  INSERT OR IGNORE INTO content_hashes (hash, event_id, pubkey, created_at)
  SELECT i.value->>9, i.value->>0, i.value->>1, i.value->>2 FROM json_each(?1) i
  WHERE i.value->>9 IS NOT NULL AND EXISTS (SELECT 1 FROM events e WHERE e.id = i.value->>0)`;
var SUPERSEDED_IDS = `
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o INDEXED BY idx_events_pubkey_kind_created_at
  WHERE i.value->>7 = 1 AND o.pubkey = i.value->>1 AND o.kind = i.value->>3 AND o.created_at <= i.value->>2
    AND (o.created_at < i.value->>2 OR o.id > i.value->>0) AND EXISTS (SELECT 1 FROM events n WHERE n.id = i.value->>0)
  UNION ALL
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o
  WHERE i.value->>7 = 2 AND o.pubkey = i.value->>1 AND o.kind = i.value->>3 AND o.kind >= 30000 AND o.kind < 40000 AND o.tag_d = i.value->>8
    AND (o.created_at < i.value->>2 OR (o.created_at = i.value->>2 AND o.id > i.value->>0))
    AND EXISTS (SELECT 1 FROM events n WHERE n.id = i.value->>0)`;
var DELETED_IDS = `
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o
  WHERE i.value->>0 IS NOT NULL AND o.id = i.value->>0 AND o.pubkey = i.value->>1 AND o.kind != 5
  UNION ALL
  SELECT o.id FROM json_each(?1) i CROSS JOIN events o INDEXED BY idx_events_pubkey_kind_created_at
  WHERE i.value->>0 IS NULL AND o.pubkey = i.value->>1 AND o.kind = i.value->>2 AND o.created_at <= i.value->>4
    AND (o.kind < 30000 OR o.tag_d = i.value->>3)`;
var deleteByIds = /* @__PURE__ */ __name((ids) => [
  `DELETE FROM event_tags_cache_multi WHERE event_id IN (${ids})`,
  `DELETE FROM events WHERE id IN (${ids})`
], "deleteByIds");
function deletionTargets(event) {
  const targets = [];
  for (const [name, value] of event.tags) {
    if (name === "e" && value !== void 0 && HEX_64.test(value)) {
      targets.push({ id: value, pubkey: event.pubkey, kind: null, identifier: null, until: event.created_at });
    } else if (name === "a" && value !== void 0) {
      const [kind, pubkey, ...identifier] = value.split(":");
      if (pubkey === event.pubkey && /^\d{1,5}$/.test(kind) && eventClass(Number(kind)) !== 0) {
        targets.push({ id: null, pubkey, kind: Number(kind), identifier: identifier.join(":"), until: event.created_at });
      }
    }
  }
  return targets;
}
__name(deletionTargets, "deletionTargets");
async function storeEvents(pending, env) {
  const latest = /* @__PURE__ */ new Map();
  for (const item of pending) {
    const key = eventAddress(item.event) ?? item.event.id;
    const current = latest.get(key);
    if (!current || compareEvents(item.event, current.event) < 0)
      latest.set(key, item);
  }
  const items = Array.from(latest.values());
  const events = JSON.stringify(items.map((item) => toIncoming(item, true)));
  const targets = items.filter((item) => item.event.kind === 5).flatMap((item) => deletionTargets(item.event));
  const session = env.RELAY_DATABASE.withSession("first-primary");
  const statements = [INSERT_EVENTS, INSERT_INDEXED_TAGS, INSERT_OTHER_TAGS].map((sql) => session.prepare(sql).bind(events));
  if (items.some((item) => item.hash))
    statements.push(session.prepare(INSERT_CONTENT_HASHES).bind(events));
  if (items.some((item) => eventClass(item.event.kind) !== 0)) {
    const replaceable = JSON.stringify(items.filter((item) => eventClass(item.event.kind) !== 0).map((item) => toIncoming(item, false)));
    statements.push(...deleteByIds(SUPERSEDED_IDS).map((sql) => session.prepare(sql).bind(replaceable)));
  }
  if (targets.length > 0) {
    const deleted = JSON.stringify(targets.map((target) => [target.id, target.pubkey, target.kind, target.identifier, target.until]));
    statements.push(...deleteByIds(DELETED_IDS).map((sql) => session.prepare(sql).bind(deleted)));
  }
  await session.batch(statements);
  const archivedTargets = targets.filter((target) => target.id !== null).map((target) => [target.id, target.pubkey]);
  if (archivedTargets.length > 0) {
    const archives = parseArchiveShards(await readSetting(session, "archive_shards"));
    await Promise.all(archives.map((shard) => callArchive(shard.name, "delete", archivedTargets, env)));
  }
}
__name(storeEvents, "storeEvents");
var JSON_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "X-Content-Type-Options": "nosniff"
};
var jsonResponse = /* @__PURE__ */ __name((body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } }), "jsonResponse");
function handleRelayInfoRequest(url) {
  const responseInfo = {
    ...relayInfo2,
    limitation: {
      ...relayInfo2.limitation,
      max_message_length: LIMITS2.messageLength,
      max_subscriptions: LIMITS2.subscriptions,
      max_limit: LIMITS2.queryLimit,
      default_limit: LIMITS2.queryLimit,
      max_subid_length: LIMITS2.subscriptionIdLength,
      max_event_tags: LIMITS2.eventTags,
      max_content_length: LIMITS2.contentLength,
      min_pow_difficulty: LIMITS2.powDifficulty,
      created_at_upper_limit: LIMITS2.futureSeconds,
      auth_required: AUTH_REQUIRED,
      payment_required: PAY_TO_RELAY_ENABLED2
    }
  };
  if (PAY_TO_RELAY_ENABLED2) {
    responseInfo.payments_url = `${url.protocol}//${url.host}`;
    responseInfo.fees = {
      admission: [{ amount: RELAY_ACCESS_PRICE_SATS2 * 1e3, unit: "msats" }]
    };
  }
  return jsonResponse(responseInfo, 200, {
    "Content-Type": "application/nostr+json",
    "Cache-Control": "public, max-age=300",
    "Vary": "Accept"
  });
}
__name(handleRelayInfoRequest, "handleRelayInfoRequest");
function serveLandingPage() {
  const payToRelaySection = PAY_TO_RELAY_ENABLED2 ? `
    <div class="pay-section" id="paySection">
      <p style="margin-bottom: 1rem;">Pay to access this relay:</p>
      <button id="payButton" class="pay-button" data-npub="${relayNpub2}" data-relays="${zapRelays2.join(",")}" data-sats-amount="${RELAY_ACCESS_PRICE_SATS2}">
        <img src="https://nosflare.com/images/pwb-button-min.png" alt="Pay with Bitcoin" style="height: 60px;">
      </button>
      <p class="price-info">${RELAY_ACCESS_PRICE_SATS2.toLocaleString()} sats</p>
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
                <div class="stat-value">${relayInfo2.supported_nips.length}</div>
                <div class="stat-label">Supported NIPs</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${relayInfo2.version}</div>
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
        
        ${PAY_TO_RELAY_ENABLED2 ? `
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
        ` : ""}
    </script>
    ${PAY_TO_RELAY_ENABLED2 ? '<script src="https://cdn.jsdelivr.net/gh/Spl0itable/nosflare@a3b255de4d4a2a58e454851137a004a97cb1ed96/nostr-login.js" integrity="sha384-hHw5orZIk8AFLxuRAcbsm8KWq6hR0cD1mvVfjLhqufbSsfvtkUILZZ5YCJ/C0gDQ" crossorigin="anonymous" data-perms="sign_event:9734" data-methods="connect,extension,local" data-dark-mode="true"></script>' : ""}
</body>
</html>
  `;
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html;charset=UTF-8",
      "Cache-Control": "public, max-age=3600",
      "Vary": "Accept",
      "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    }
  });
}
__name(serveLandingPage, "serveLandingPage");
async function serveFavicon() {
  const response = await fetch(relayInfo2.icon, { signal: AbortSignal.timeout(5e3) });
  const type = response.headers.get("Content-Type") ?? "";
  if (!response.ok || !type.startsWith("image/")) {
    await response.body?.cancel();
    return new Response(null, { status: 404 });
  }
  return new Response(response.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(serveFavicon, "serveFavicon");
function handleNIP05Request(url) {
  const name = url.searchParams.get("name");
  if (!name)
    return jsonResponse({ error: "Missing 'name' parameter" }, 400);
  const pubkey = findName(nip05Users2, name);
  if (!pubkey)
    return jsonResponse({ error: "User not found" }, 404);
  return jsonResponse({ names: { [name]: pubkey }, relays: { [pubkey]: [`wss://${url.host}`] } });
}
__name(handleNIP05Request, "handleNIP05Request");
async function handleCheckPayment(url, env) {
  const pubkey = url.searchParams.get("pubkey") ?? "";
  if (!HEX_64.test(pubkey))
    return jsonResponse({ error: "Invalid pubkey" }, 400);
  try {
    return jsonResponse({ paid: await confirmPayment(pubkey, env) }, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    console.error("Payment lookup failed:", error);
    return jsonResponse({ error: "Unable to verify payment status" }, 503);
  }
}
__name(handleCheckPayment, "handleCheckPayment");
async function handlePaymentNotification(request, url, env) {
  const pubkey = url.searchParams.get("npub") ?? "";
  if (!HEX_64.test(pubkey))
    return jsonResponse({ error: "Invalid pubkey" }, 400);
  if (!canRequestPayment(request))
    return jsonResponse({ success: false, message: "Too many requests, try again in a minute" }, 429);
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0)
        await delay(3e3);
      if (await confirmPayment(pubkey, env))
        return jsonResponse({ success: true, message: "Payment recorded successfully" });
    }
    return jsonResponse({ success: false, message: "No matching payment was found yet" }, 402);
  } catch (error) {
    console.error("Payment verification failed:", error);
    return jsonResponse({ success: false, message: "Payment could not be verified, try again shortly" }, 503);
  }
}
__name(handlePaymentNotification, "handlePaymentNotification");
async function handleInvoiceRequest(request, url, env) {
  if (!canRequestPayment(request))
    return jsonResponse({ status: "ERROR", reason: "Too many requests, try again in a minute" }, 429);
  try {
    const invoice = await createInvoice(url, env);
    return invoice ? jsonResponse({ pr: invoice, routes: [] }, 200, { "Cache-Control": "no-store" }) : jsonResponse({ status: "ERROR", reason: "Invalid payment request" }, 400);
  } catch (error) {
    console.error("Invoice request failed:", error);
    return jsonResponse({ status: "ERROR", reason: "An invoice could not be created, try again shortly" }, 503);
  }
}
__name(handleInvoiceRequest, "handleInvoiceRequest");
var REGIONS = ["wnam", "enam", "weur", "eeur", "apac", "oc", "sam", "afr", "me"];
var shardName = /* @__PURE__ */ __name((region, index) => `relay-${region.toUpperCase()}-${index === 0 ? "primary" : `overflow-${index}`}`, "shardName");
function getShard(name, env) {
  const region = name.split("-")[1].toLowerCase();
  return env.RELAY_WEBSOCKET.get(env.RELAY_WEBSOCKET.idFromName(name), { locationHint: region });
}
__name(getShard, "getShard");
var countryToHint = {
  // North America
  "US": "enam",
  "CA": "enam",
  "MX": "wnam",
  // Central America & Caribbean (route to WNAM)
  "GT": "wnam",
  "BZ": "wnam",
  "SV": "wnam",
  "HN": "wnam",
  "NI": "wnam",
  "CR": "wnam",
  "PA": "wnam",
  "CU": "wnam",
  "DO": "wnam",
  "HT": "wnam",
  "JM": "wnam",
  "PR": "wnam",
  "TT": "wnam",
  "BB": "wnam",
  // South America
  "BR": "sam",
  "AR": "sam",
  "CL": "sam",
  "CO": "sam",
  "PE": "sam",
  "VE": "sam",
  "EC": "sam",
  "BO": "sam",
  "PY": "sam",
  "UY": "sam",
  "GY": "sam",
  "SR": "sam",
  "GF": "sam",
  // Western Europe
  "GB": "weur",
  "FR": "weur",
  "DE": "weur",
  "ES": "weur",
  "IT": "weur",
  "NL": "weur",
  "BE": "weur",
  "CH": "weur",
  "AT": "weur",
  "PT": "weur",
  "IE": "weur",
  "LU": "weur",
  "MC": "weur",
  "AD": "weur",
  "SM": "weur",
  "VA": "weur",
  "LI": "weur",
  "MT": "weur",
  // Nordic countries (route to WEUR)
  "SE": "weur",
  "NO": "weur",
  "DK": "weur",
  "FI": "weur",
  "IS": "weur",
  // Eastern Europe
  "PL": "eeur",
  "RU": "eeur",
  "UA": "eeur",
  "RO": "eeur",
  "CZ": "eeur",
  "HU": "eeur",
  "GR": "eeur",
  "BG": "eeur",
  "SK": "eeur",
  "HR": "eeur",
  "RS": "eeur",
  "SI": "eeur",
  "BA": "eeur",
  "AL": "eeur",
  "MK": "eeur",
  "ME": "eeur",
  "XK": "eeur",
  "BY": "eeur",
  "MD": "eeur",
  "LT": "eeur",
  "LV": "eeur",
  "EE": "eeur",
  "CY": "eeur",
  // Asia-Pacific
  "JP": "apac",
  "CN": "apac",
  "KR": "apac",
  "IN": "apac",
  "SG": "apac",
  "TH": "apac",
  "ID": "apac",
  "MY": "apac",
  "VN": "apac",
  "PH": "apac",
  "TW": "apac",
  "HK": "apac",
  "MO": "apac",
  "KH": "apac",
  "LA": "apac",
  "MM": "apac",
  "BD": "apac",
  "LK": "apac",
  "NP": "apac",
  "BT": "apac",
  "MV": "apac",
  "PK": "apac",
  "AF": "apac",
  "MN": "apac",
  "KP": "apac",
  "BN": "apac",
  "TL": "apac",
  "PG": "apac",
  "FJ": "apac",
  "SB": "apac",
  "VU": "apac",
  "NC": "apac",
  "PF": "apac",
  "WS": "apac",
  "TO": "apac",
  "KI": "apac",
  "PW": "apac",
  "MH": "apac",
  "FM": "apac",
  "NR": "apac",
  "TV": "apac",
  "CK": "apac",
  "NU": "apac",
  "TK": "apac",
  "GU": "apac",
  "MP": "apac",
  "AS": "apac",
  // Oceania
  "AU": "oc",
  "NZ": "oc",
  // Middle East
  "AE": "me",
  "SA": "me",
  "IL": "me",
  "TR": "me",
  "EG": "me",
  "IQ": "me",
  "IR": "me",
  "SY": "me",
  "JO": "me",
  "LB": "me",
  "KW": "me",
  "QA": "me",
  "BH": "me",
  "OM": "me",
  "YE": "me",
  "PS": "me",
  "GE": "me",
  "AM": "me",
  "AZ": "me",
  // Africa
  "ZA": "afr",
  "NG": "afr",
  "KE": "afr",
  "MA": "afr",
  "TN": "afr",
  "DZ": "afr",
  "LY": "afr",
  "ET": "afr",
  "GH": "afr",
  "TZ": "afr",
  "UG": "afr",
  "SD": "afr",
  "AO": "afr",
  "MZ": "afr",
  "MG": "afr",
  "CM": "afr",
  "CI": "afr",
  "NE": "afr",
  "BF": "afr",
  "ML": "afr",
  "MW": "afr",
  "ZM": "afr",
  "SN": "afr",
  "SO": "afr",
  "TD": "afr",
  "ZW": "afr",
  "GN": "afr",
  "RW": "afr",
  "BJ": "afr",
  "BI": "afr",
  "TG": "afr",
  "SL": "afr",
  "LR": "afr",
  "MR": "afr",
  "CF": "afr",
  "ER": "afr",
  "GM": "afr",
  "BW": "afr",
  "NA": "afr",
  "GA": "afr",
  "LS": "afr",
  "GW": "afr",
  "GQ": "afr",
  "MU": "afr",
  "SZ": "afr",
  "DJ": "afr",
  "KM": "afr",
  "CV": "afr",
  "SC": "afr",
  "ST": "afr",
  "SS": "afr",
  "EH": "afr",
  "CG": "afr",
  "CD": "afr",
  // Central Asia (route to APAC)
  "KZ": "apac",
  "UZ": "apac",
  "TM": "apac",
  "TJ": "apac",
  "KG": "apac"
};
var usStateToHint = {
  // Western states -> WNAM
  "California": "wnam",
  "Oregon": "wnam",
  "Washington": "wnam",
  "Nevada": "wnam",
  "Arizona": "wnam",
  "Utah": "wnam",
  "Idaho": "wnam",
  "Montana": "wnam",
  "Wyoming": "wnam",
  "Colorado": "wnam",
  "New Mexico": "wnam",
  "Alaska": "wnam",
  "Hawaii": "wnam",
  // Eastern states -> ENAM
  "New York": "enam",
  "Florida": "enam",
  "Texas": "enam",
  "Illinois": "enam",
  "Georgia": "enam",
  "Pennsylvania": "enam",
  "Ohio": "enam",
  "Michigan": "enam",
  "North Carolina": "enam",
  "Virginia": "enam",
  "Massachusetts": "enam",
  "New Jersey": "enam",
  "Maryland": "enam",
  "Connecticut": "enam",
  "Maine": "enam",
  "New Hampshire": "enam",
  "Vermont": "enam",
  "Rhode Island": "enam",
  "South Carolina": "enam",
  "Tennessee": "enam",
  "Alabama": "enam",
  "Mississippi": "enam",
  "Louisiana": "enam",
  "Arkansas": "enam",
  "Missouri": "enam",
  "Iowa": "enam",
  "Minnesota": "enam",
  "Wisconsin": "enam",
  "Indiana": "enam",
  "Kentucky": "enam",
  "West Virginia": "enam",
  "Delaware": "enam",
  "Oklahoma": "enam",
  "Kansas": "enam",
  "Nebraska": "enam",
  "South Dakota": "enam",
  "North Dakota": "enam",
  // DC
  "District of Columbia": "enam"
};
var continentToHint = {
  "NA": "enam",
  "SA": "sam",
  "EU": "weur",
  "AS": "apac",
  "AF": "afr",
  "OC": "oc"
};
function selectRegion(cf) {
  const country = cf?.country ?? "US";
  if (country === "US")
    return usStateToHint[cf?.region] ?? "enam";
  return countryToHint[country] ?? continentToHint[cf?.continent] ?? "enam";
}
__name(selectRegion, "selectRegion");
var openShards = /* @__PURE__ */ new Map();
async function connectWebSocket(request, url, env) {
  const region = selectRegion(request.cf);
  const hint = openShards.get(region);
  const first = hint && hint.expires > Date.now() ? hint.index : 0;
  for (let step = 0; step <= MAX_OVERFLOW_SHARDS2; step++) {
    const index = (first + step) % (MAX_OVERFLOW_SHARDS2 + 1);
    const name = shardName(region, index);
    const target = new URL("https://internal/connect");
    target.searchParams.set("name", name);
    target.searchParams.set("host", url.host);
    const response = await getShard(name, env).fetch(new Request(target, request));
    if (response.status !== 503) {
      if (index !== first || !hint)
        openShards.set(region, { index, expires: Date.now() + 6e4 });
      return response;
    }
  }
  return new Response("Relay is at capacity, try again shortly", { status: 503, headers: { "Retry-After": "30" } });
}
__name(connectWebSocket, "connectWebSocket");
async function getDatabaseSizeBytes(session) {
  const result = await session.prepare("SELECT 1").run();
  return result.meta?.size_after ?? 0;
}
__name(getDatabaseSizeBytes, "getDatabaseSizeBytes");
async function deleteEvents(ids, session) {
  const list = JSON.stringify(ids);
  const [, deleted] = await session.batch([
    session.prepare("DELETE FROM event_tags_cache_multi WHERE event_id IN (SELECT value FROM json_each(?))").bind(list),
    session.prepare("DELETE FROM events WHERE id IN (SELECT value FROM json_each(?)) RETURNING id").bind(list)
  ]);
  return new Set(deleted.results.map((row) => row.id));
}
__name(deleteEvents, "deleteEvents");
async function readOldestEvents(condition, from, session) {
  const size = "OCTET_LENGTH(content) + OCTET_LENGTH(tags) + 300";
  const result = await session.prepare(`
    SELECT id, pubkey, created_at, kind, tags, content, sig, total FROM (
      SELECT id, pubkey, created_at, kind, tags, content, sig, ${size} AS size,
        SUM(${size}) OVER (ORDER BY created_at, id ROWS UNBOUNDED PRECEDING) AS total
      FROM events WHERE rowid IN (
        SELECT rowid FROM events INDEXED BY idx_events_created_at WHERE created_at >= ? AND ${condition} ORDER BY created_at LIMIT ?
      )
    ) WHERE total - size < ? ORDER BY created_at, id
  `).bind(from, Math.max(1, Math.min(DB_PRUNE_BATCH_SIZE2, 2e3)), MAX_RESULT_BYTES / 2).all();
  return result.results;
}
__name(readOldestEvents, "readOldestEvents");
var ARCHIVE_SHARD_BYTES = ARCHIVE_SHARD_SIZE_GB2 * GIGABYTE;
var ARCHIVE_LIMIT_BYTES = Math.min(ARCHIVE_SHARD_BYTES * 1.15, 9.5 * GIGABYTE);
function assignArchiveShard(shards, createdAt) {
  const active = shards[shards.length - 1];
  const add = /* @__PURE__ */ __name((from, to) => {
    const shard = { name: `archive-${shards.length + 1}`, from, to, min: createdAt, max: createdAt, bytes: 0 };
    shards.push(shard);
    return shard;
  }, "add");
  if (!active)
    return add(0, null);
  const covers = /* @__PURE__ */ __name((shard) => createdAt >= shard.from && (shard.to === null || createdAt < shard.to), "covers");
  const writable = shards.find((shard) => covers(shard) && shard.bytes < (shard.to === null ? ARCHIVE_SHARD_BYTES : ARCHIVE_LIMIT_BYTES));
  if (writable)
    return writable;
  const open = shards.find((shard) => shard.to === null);
  if (!covers(open) || createdAt <= open.max) {
    const full = shards.find(covers);
    return add(full.from, full.to ?? full.max + 1);
  }
  open.to = open.max + 1;
  return add(open.to, null);
}
__name(assignArchiveShard, "assignArchiveShard");
async function archiveEvents(rows, shards, session, env) {
  const groups = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const shard = assignArchiveShard(shards, row.created_at);
    shard.min = Math.min(shard.min, row.created_at);
    shard.max = Math.max(shard.max, row.created_at);
    groups.set(shard, [...groups.get(shard) ?? [], row]);
  }
  await writeSetting(session, "archive_shards", JSON.stringify(shards));
  for (const [shard, group] of groups) {
    const { bytes } = await callArchive(shard.name, "append", group, env);
    shard.bytes = bytes;
  }
  const moved = await deleteEvents(rows.map((row) => row.id), session);
  for (const [shard, group] of groups) {
    const withdrawn = group.filter((row) => !moved.has(row.id)).map((row) => [row.id, row.pubkey]);
    if (withdrawn.length > 0)
      await callArchive(shard.name, "delete", withdrawn, env);
  }
}
__name(archiveEvents, "archiveEvents");
async function reduceDatabase(session, env) {
  const target = DB_PRUNE_TARGET_GB2 * GIGABYTE;
  const deadline = Date.now() + 10 * 60 * 1e3;
  let size = await getDatabaseSizeBytes(session);
  if (size < DB_SIZE_THRESHOLD_GB2 * GIGABYTE)
    return;
  const reduce = /* @__PURE__ */ __name(async (condition, remove) => {
    for (let from = 0; size > target && Date.now() < deadline; ) {
      const rows = await readOldestEvents(condition, from, session);
      if (rows.length === 0)
        return;
      await remove(rows);
      from = rows[rows.length - 1].created_at;
      size = await getDatabaseSizeBytes(session);
    }
  }, "reduce");
  if (DB_ARCHIVE_ENABLED2) {
    const shards = parseArchiveShards(await readSetting(session, "archive_shards"));
    try {
      await reduce(ARCHIVABLE_SQL, (rows) => archiveEvents(rows, shards, session, env));
    } catch (error) {
      if (!(error instanceof ArchiveUnsupportedError))
        throw error;
      await session.prepare(`DELETE FROM system_config WHERE key = 'archive_shards'`).run();
      console.error("Archiving is unavailable, falling back to pruning:", error);
    }
  }
  if (DB_PRUNING_ENABLED2) {
    const kinds = [5, ...pruneProtectedKinds2].join(", ");
    await reduce(`kind NOT IN (${kinds})`, (rows) => deleteEvents(rows.map((row) => row.id), session));
  }
  console.log(`Database reduced to ${(size / GIGABYTE).toFixed(2)} GB`);
}
__name(reduceDatabase, "reduceDatabase");
async function removeExpiredEvents(session) {
  for (let round = 0; round < 100; round++) {
    const expired = await session.prepare(`
      SELECT DISTINCT event_id AS id FROM tags INDEXED BY idx_tags_name_value_event
      WHERE tag_name = 'expiration' AND tag_value GLOB '[0-9]*' AND CAST(tag_value AS INTEGER) <= ? LIMIT 1000
    `).bind(unixTime()).all();
    if (expired.results.length === 0)
      return;
    await deleteEvents(expired.results.map((row) => row.id), session);
  }
}
__name(removeExpiredEvents, "removeExpiredEvents");
var relay_worker_default = {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Max-Age": "86400"
          }
        });
      }
      if (PAY_TO_RELAY_ENABLED2 && request.method === "POST" && url.searchParams.has("notify-zap")) {
        return await handlePaymentNotification(request, url, env);
      }
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD, POST, OPTIONS" } });
      }
      if (PAY_TO_RELAY_ENABLED2 && url.pathname === "/api/check-payment") {
        return await handleCheckPayment(url, env);
      }
      if (PAY_TO_RELAY_ENABLED2 && url.pathname === "/api/invoice") {
        return await handleInvoiceRequest(request, url, env);
      }
      switch (url.pathname) {
        case "/":
          if (request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
            return await connectWebSocket(request, url, env);
          }
          if (request.headers.get("Accept")?.includes("application/nostr+json")) {
            return handleRelayInfoRequest(url);
          }
          ctx.waitUntil(ensureDatabase(env).catch((error) => console.error("Database initialization failed:", error)));
          return serveLandingPage();
        case "/.well-known/nostr.json":
          return handleNIP05Request(url);
        case "/favicon.ico":
          return await serveFavicon();
        default:
          return new Response("Not found", { status: 404 });
      }
    } catch (error) {
      console.error("Error in fetch handler:", error);
      return new Response("Internal Server Error", { status: 500 });
    }
  },
  async scheduled(event, env, ctx) {
    await ensureDatabase(env);
    const session = env.RELAY_DATABASE.withSession("first-primary");
    if ((DB_PRUNING_ENABLED2 || DB_ARCHIVE_ENABLED2) && await claimTask(session, "size_check_at", 840)) {
      await reduceDatabase(session, env);
    }
    if (await claimTask(session, "maintenance_at", 82800)) {
      await session.prepare(ADDRESS_INDEX).run().catch((error) => console.error("Address index creation failed:", error));
      await removeExpiredEvents(session);
      await session.prepare("PRAGMA optimize").run();
    }
  }
};

// src/durable-object.ts
var SNAPSHOT_TTL_MS = 6e4;
var SNAPSHOT_CACHE_BYTES = 24 * 1024 * 1024;
var RECENT_TTL_MS = 18e4;
var RECENT_MAX_EVENTS = 1e4;
var RECENT_MAX_BYTES = 16 * 1024 * 1024;
var PEER_IDLE_MS = 12e4;
var PEER_QUEUE_LIMIT = 5e3;
var OUTBOX_GROUP_EVENTS = 250;
var OUTBOX_GROUP_BYTES = 768 * 1024;
var OUTBOX_MEMORY_BYTES = 16 * 1024 * 1024;
var OUTBOX_LIMIT_BYTES = 1024 * 1024 * 1024;
var OUTBOX_ALARM_MS = 6e4;
var SAVE_DELAY_MS = 3e3;
var STORAGE_BATCH = 128;
var MAX_VIOLATIONS = 200;
var encoder2 = new TextEncoder();
var unixTime2 = /* @__PURE__ */ __name(() => Math.floor(Date.now() / 1e3), "unixTime");
var delay2 = /* @__PURE__ */ __name((ms) => new Promise((resolve) => setTimeout(resolve, ms)), "delay");
var _RelayBusyError = class _RelayBusyError extends Error {
};
__name(_RelayBusyError, "RelayBusyError");
var RelayBusyError = _RelayBusyError;
var _Batcher = class _Batcher {
  constructor(maxRunning, maxItems, maxQueued, execute) {
    this.maxRunning = maxRunning;
    this.maxItems = maxItems;
    this.maxQueued = maxQueued;
    this.execute = execute;
    this.queue = [];
    this.running = 0;
  }
  run(item) {
    if (this.queue.length >= this.maxQueued)
      return Promise.reject(new RelayBusyError());
    return new Promise((resolve, reject) => {
      this.queue.push({ item, resolve, reject });
      this.drain();
    });
  }
  drain() {
    while (this.running < this.maxRunning && this.queue.length > 0) {
      const size = Math.min(this.maxItems, Math.ceil(this.queue.length / (this.maxRunning - this.running)));
      const group = this.queue.splice(0, size);
      this.running++;
      this.process(group).finally(() => {
        this.running--;
        this.drain();
      });
    }
  }
  async process(group) {
    try {
      const results = await this.execute(group.map((entry) => entry.item));
      group.forEach((entry, i) => entry.resolve(results[i]));
    } catch (error) {
      if (group.length === 1)
        return group[0].reject(error);
      for (const entry of group)
        await this.process([entry]);
    }
  }
};
__name(_Batcher, "Batcher");
var Batcher = _Batcher;
function createMatcher(filter) {
  return {
    ids: filter.ids && new Set(filter.ids),
    authors: filter.authors && new Set(filter.authors),
    kinds: filter.kinds && new Set(filter.kinds),
    tags: filter.tags.map(([name, values]) => [name, new Set(values)]),
    since: filter.since,
    until: filter.cursor ? Math.min(filter.until ?? Infinity, filter.cursor[0]) : filter.until
  };
}
__name(createMatcher, "createMatcher");
function matchesEvent(matcher, event) {
  if (matcher.kinds && !matcher.kinds.has(event.kind))
    return false;
  if (matcher.since !== void 0 && event.created_at < matcher.since)
    return false;
  if (matcher.until !== void 0 && event.created_at > matcher.until)
    return false;
  if (matcher.authors && !matcher.authors.has(event.pubkey))
    return false;
  if (matcher.ids && !matcher.ids.has(event.id))
    return false;
  return matcher.tags.every(([name, values]) => event.tags.some((tag) => tag[0] === name && values.has(tag[1])));
}
__name(matchesEvent, "matchesEvent");
var _LiveIndex = class _LiveIndex {
  constructor() {
    this.ids = /* @__PURE__ */ new Map();
    this.authors = /* @__PURE__ */ new Map();
    this.kinds = /* @__PURE__ */ new Map();
    this.unfiltered = /* @__PURE__ */ new Map();
    this.tags = /* @__PURE__ */ new Map();
    this.round = 0;
  }
  add(subscription, filters) {
    for (const filter of filters) {
      const entry = { ...createMatcher(filter), until: filter.until, subscription, buckets: [] };
      const tag = filter.tags.reduce((best, item) => !best || item[1].length < best[1].length ? item : best, void 0);
      if (filter.ids) {
        entry.ids = void 0;
        this.index(entry, this.ids, filter.ids);
      } else if (tag && (!filter.authors || tag[1].length <= filter.authors.length)) {
        entry.tags = entry.tags.filter(([name]) => name !== tag[0]);
        let values = this.tags.get(tag[0]);
        if (!values)
          this.tags.set(tag[0], values = /* @__PURE__ */ new Map());
        this.index(entry, values, tag[1]);
      } else if (filter.authors) {
        entry.authors = void 0;
        this.index(entry, this.authors, filter.authors);
      } else if (filter.kinds) {
        entry.kinds = void 0;
        this.index(entry, this.kinds, filter.kinds);
      } else {
        this.index(entry, this.unfiltered, [0]);
      }
      subscription.filters.push(entry);
    }
  }
  remove(subscription) {
    for (const filter of subscription.filters) {
      for (const bucket of filter.buckets) {
        const position = bucket.filters.indexOf(filter);
        const last = bucket.filters.pop();
        if (last !== filter)
          bucket.filters[position] = last;
        if (bucket.filters.length === 0)
          bucket.owner.delete(bucket.key);
      }
    }
    subscription.filters = [];
  }
  match(event) {
    const matched = [];
    const round = ++this.round;
    const visit = /* @__PURE__ */ __name((bucket) => {
      if (!bucket)
        return;
      for (const filter of bucket.filters) {
        if (filter.subscription.matchedAt === round || !matchesEvent(filter, event))
          continue;
        filter.subscription.matchedAt = round;
        matched.push(filter.subscription);
      }
    }, "visit");
    visit(this.ids.get(event.id));
    visit(this.authors.get(event.pubkey));
    visit(this.kinds.get(event.kind));
    visit(this.unfiltered.get(0));
    if (this.tags.size > 0) {
      for (const tag of event.tags)
        visit(this.tags.get(tag[0])?.get(tag[1]));
    }
    return matched;
  }
  index(filter, owner, keys) {
    for (const key of keys) {
      let bucket = owner.get(key);
      if (!bucket)
        owner.set(key, bucket = { owner, key, filters: [] });
      bucket.filters.push(filter);
      filter.buckets.push(bucket);
    }
  }
};
__name(_LiveIndex, "LiveIndex");
var LiveIndex = _LiveIndex;
var _RecentEvents = class _RecentEvents {
  constructor() {
    this.entries = /* @__PURE__ */ new Map();
    this.latest = /* @__PURE__ */ new Map();
    this.deletions = /* @__PURE__ */ new Map();
    this.hashes = /* @__PURE__ */ new Map();
    this.bytes = 0;
    this.completeSince = Date.now();
  }
  add(event, own, hash, retainSince = Infinity) {
    if (this.entries.has(event.id))
      return false;
    const now = Date.now();
    this.evict(now, retainSince);
    this.entries.set(event.id, { event, addedAt: now, own, hash });
    this.bytes += event.json.length;
    if (hash)
      this.hashes.set(hash, event.id);
    const address = eventAddress(event);
    if (address) {
      const current = this.latest.get(address);
      if (!current || compareEvents(event, current) < 0)
        this.latest.set(address, event);
    }
    if (event.kind === 5) {
      for (const [key, until] of this.deletionKeys(event)) {
        this.deletions.set(key, Math.max(until, this.deletions.get(key) ?? 0));
      }
    }
    return true;
  }
  status(event, hash) {
    const address = eventAddress(event);
    if (this.isDeleted(event, address))
      return "deleted";
    if (this.entries.has(event.id))
      return "duplicate";
    if (this.isSuperseded(event, address))
      return "superseded";
    if (hash && this.hashes.has(hash))
      return "repeated";
    return "new";
  }
  merge(filter, stored) {
    const now = unixTime2();
    const visible = /* @__PURE__ */ __name((event) => {
      if (event.isExpired(now))
        return false;
      if (this.entries.size === 0)
        return true;
      const address = eventAddress(event);
      return !this.isDeleted(event, address) && !this.isSuperseded(event, address);
    }, "visible");
    const results = stored.filter(visible);
    if (this.entries.size === 0)
      return results;
    const known = new Set(results.map((event) => event.id));
    const matcher = createMatcher(filter);
    for (const { event } of this.entries.values()) {
      if (known.has(event.id) || isEphemeralKind(event.kind) || !matchesEvent(matcher, event) || !visible(event))
        continue;
      if (filter.cursor && event.created_at === filter.cursor[0] && event.id <= filter.cursor[1])
        continue;
      results.push(event);
    }
    return results.length > known.size ? results.sort(compareEvents).slice(0, filter.limit) : results;
  }
  own() {
    return this.export((entry) => entry.own);
  }
  all() {
    return this.export(() => true);
  }
  export(include) {
    return Array.from(this.entries.values()).filter((entry) => include(entry) && !isEphemeralKind(entry.event.kind)).map((entry) => JSON.parse(entry.event.json));
  }
  isDeleted(event, address) {
    if (this.deletions.size === 0 || event.kind === 5)
      return false;
    return this.deletions.has(`${event.id}:${event.pubkey}`) || address !== null && (this.deletions.get(address) ?? -1) >= event.created_at;
  }
  isSuperseded(event, address) {
    const current = address !== null && this.latest.get(address);
    return current ? compareEvents(current, event) < 0 : false;
  }
  deletionKeys(event) {
    return deletionTargets(event).map((target) => target.id ? [`${target.id}:${target.pubkey}`, target.until] : [`${target.kind}:${target.pubkey}:${target.identifier}`, target.until]);
  }
  evict(now, retainSince) {
    const expiry = Math.min(now - RECENT_TTL_MS, retainSince);
    for (const [id, { event, addedAt, hash }] of this.entries) {
      const full = this.entries.size >= RECENT_MAX_EVENTS || this.bytes >= RECENT_MAX_BYTES;
      if (!full && addedAt >= expiry)
        break;
      if (addedAt >= expiry)
        this.completeSince = Math.max(this.completeSince, addedAt + 3e4);
      this.entries.delete(id);
      this.bytes -= event.json.length;
      if (hash && this.hashes.get(hash) === id)
        this.hashes.delete(hash);
      const address = eventAddress(event);
      if (address && this.latest.get(address) === event)
        this.latest.delete(address);
      if (event.kind === 5) {
        for (const [key, until] of this.deletionKeys(event)) {
          if (this.deletions.get(key) === until)
            this.deletions.delete(key);
        }
      }
    }
  }
};
__name(_RecentEvents, "RecentEvents");
var RecentEvents = _RecentEvents;
var _QueryService = class _QueryService {
  constructor(env, recents) {
    this.env = env;
    this.recents = recents;
    this.snapshots = /* @__PURE__ */ new Map();
    this.active = /* @__PURE__ */ new Map();
    this.bytes = 0;
    this.archives = [];
    this.batcher = new Batcher(5, 8, 1e3, (requests) => queryDatabase(requests, this.env).catch(async (error) => {
      if (!/no such (table|column|index)/i.test(String(error)))
        throw error;
      await ensureDatabase(this.env);
      return queryDatabase(requests, this.env);
    }));
  }
  async query(filters) {
    const { events } = await this.snapshot(filters);
    const merged = filters.map((filter, i) => this.recents.merge(filter, events[i]));
    if (merged.length === 1)
      return merged[0];
    return Array.from(new Map(merged.flat().map((event) => [event.id, event])).values()).sort(compareEvents);
  }
  snapshot(filters) {
    const key = JSON.stringify(filters);
    const cached = this.snapshots.get(key);
    if (cached) {
      this.forget(key);
      if (cached.startedAt > Date.now() - SNAPSHOT_TTL_MS && cached.startedAt >= this.recents.completeSince) {
        this.remember(key, cached);
        return Promise.resolve(cached.outcome);
      }
    }
    const active = this.active.get(key);
    if (active)
      return active;
    const startedAt = Date.now();
    const request = this.batcher.run(filters).then((outcome) => {
      this.archives = outcome.archives;
      const bytes = key.length + outcome.events.flat().reduce((total, event) => total + event.json.length, 200);
      if (bytes <= SNAPSHOT_CACHE_BYTES / 4)
        this.remember(key, { outcome, startedAt, bytes });
      return outcome;
    }).finally(() => this.active.delete(key));
    this.active.set(key, request);
    return request;
  }
  remember(key, snapshot) {
    this.snapshots.set(key, snapshot);
    this.bytes += snapshot.bytes;
    for (const oldest of this.snapshots.keys()) {
      if (this.bytes <= SNAPSHOT_CACHE_BYTES)
        break;
      this.forget(oldest);
    }
  }
  forget(key) {
    this.bytes -= this.snapshots.get(key)?.bytes ?? 0;
    this.snapshots.delete(key);
  }
};
__name(_QueryService, "QueryService");
var QueryService = _QueryService;
var _Outbox = class _Outbox {
  constructor(storage, env) {
    this.storage = storage;
    this.env = env;
    this.groups = [];
    this.incoming = [];
    this.sequence = 0;
    this.bytes = 0;
    this.committing = false;
    this.flushing = null;
    this.alarmAt = 0;
  }
  get oldestPending() {
    return this.groups.length > 0 ? Number(this.groups[0].key.slice(4)) / 1e3 : Infinity;
  }
  async restore(onEvent) {
    for (let startAfter; ; ) {
      const page = await this.storage.list({ prefix: "out:", limit: 8, startAfter });
      for (const [key, value] of page) {
        const items = JSON.parse(value);
        this.track({ key, count: items.length, bytes: value.length, items });
        this.sequence = Number(key.slice(4));
        items.forEach(onEvent);
        startAfter = key;
      }
      if (page.size < 8)
        break;
    }
    if (this.groups.length > 0)
      void this.flush();
  }
  add(item, bytes) {
    if (this.bytes >= OUTBOX_LIMIT_BYTES)
      return Promise.reject(new RelayBusyError());
    return new Promise((resolve, reject) => {
      this.incoming.push({ item, bytes, resolve, reject });
      if (!this.committing)
        void this.commit();
    });
  }
  async wake() {
    if (this.groups.length === 0)
      return;
    this.alarmAt = Date.now() + OUTBOX_ALARM_MS;
    await this.storage.setAlarm(this.alarmAt);
    await Promise.race([this.flush(), delay2(OUTBOX_ALARM_MS / 2)]);
  }
  flush() {
    return this.flushing ?? (this.flushing = this.drain().finally(() => {
      this.flushing = null;
    }));
  }
  async commit() {
    this.committing = true;
    while (this.incoming.length > 0) {
      let count = 0;
      for (let bytes = 0; count < this.incoming.length && count < OUTBOX_GROUP_EVENTS; count++) {
        bytes += this.incoming[count].bytes;
        if (count > 0 && bytes > OUTBOX_GROUP_BYTES)
          break;
      }
      const entries = this.incoming.splice(0, count);
      try {
        const items = entries.map((entry) => entry.item);
        const value = JSON.stringify(items);
        this.sequence = Math.max(this.sequence + 1, Date.now() * 1e3);
        const key = `out:${String(this.sequence).padStart(18, "0")}`;
        void this.storage.put(key, value);
        if (this.alarmAt < Date.now()) {
          this.alarmAt = Date.now() + OUTBOX_ALARM_MS;
          void this.storage.setAlarm(this.alarmAt);
        }
        await this.storage.sync();
        this.track({ key, count, bytes: value.length, items });
        entries.forEach((entry) => entry.resolve());
        void this.flush();
      } catch (error) {
        entries.forEach((entry) => entry.reject(error));
      }
    }
    this.committing = false;
  }
  track(group) {
    this.bytes += group.bytes;
    if (this.bytes > OUTBOX_MEMORY_BYTES)
      group.items = void 0;
    this.groups.push(group);
  }
  async drain() {
    for (let failures = 0; this.groups.length > 0; ) {
      let size = 1;
      for (let events = this.groups[0].count, bytes = this.groups[0].bytes; size < this.groups.length && size < STORAGE_BATCH; size++) {
        events += this.groups[size].count;
        bytes += this.groups[size].bytes;
        if (events > OUTBOX_GROUP_EVENTS || bytes > OUTBOX_GROUP_BYTES)
          break;
      }
      const groups = this.groups.slice(0, size);
      try {
        const items = [];
        for (const group of groups) {
          items.push(...group.items ?? JSON.parse(await this.storage.get(group.key) ?? "[]"));
        }
        if (failures < 4) {
          await storeEvents(items, this.env);
        } else {
          await this.storeIndividually(items);
        }
        await this.storage.delete(groups.map((group) => group.key));
        this.groups.splice(0, size);
        this.bytes -= groups.reduce((total, group) => total + group.bytes, 0);
        failures = 0;
      } catch (error) {
        failures++;
        console.error(`Flushing ${groups.length} event groups failed (attempt ${failures}):`, error);
        if (/no such (table|column|index)/i.test(String(error)))
          await ensureDatabase(this.env).catch(() => void 0);
        await delay2(Math.min(3e4, 250 * 2 ** failures) * (0.5 + Math.random() / 2));
      }
    }
  }
  async storeIndividually(items) {
    for (const item of items) {
      try {
        await storeEvents([item], this.env);
      } catch (error) {
        if (!/constraint|too big|malformed|mismatch/i.test(String(error)))
          throw error;
        console.error(`Dropping event ${item.event.id} that the database cannot store:`, error);
      }
    }
  }
};
__name(_Outbox, "Outbox");
var Outbox = _Outbox;
var _EventArchive = class _EventArchive {
  constructor(storage) {
    this.storage = storage;
    this.ready = false;
  }
  handle(action, body) {
    const sql = this.storage.sql;
    if (!this.ready) {
      this.storage.transactionSync(() => ARCHIVE_SCHEMA.forEach((statement) => sql.exec(statement)));
      this.ready = true;
    }
    switch (action) {
      case "append":
        return this.append(sql, body);
      case "query":
        return this.query(sql, body.filter, body.maxBytes);
      case "delete":
        return this.delete(sql, body);
      case "exists":
        return sql.exec("SELECT id FROM events WHERE id IN (SELECT value FROM json_each(?))", JSON.stringify(body)).toArray().map((row) => row.id);
      default:
        throw new Error(`Unknown archive action ${action}`);
    }
  }
  append(sql, rows) {
    this.storage.transactionSync(() => {
      for (const row of rows) {
        const inserted = sql.exec(
          "INSERT OR IGNORE INTO events (id, pubkey, created_at, kind, tags, content, sig) VALUES (?, ?, ?, ?, ?, ?, ?)",
          row.id,
          row.pubkey,
          row.created_at,
          row.kind,
          row.tags,
          row.content,
          row.sig
        );
        if (inserted.rowsWritten === 0)
          continue;
        sql.exec(
          `INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
          SELECT ?, ?, ?, ?, value->>0, value->>1 FROM json_each(?)
          WHERE value->>0 IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u') AND LENGTH(value->>1) <= 1024`,
          row.id,
          row.pubkey,
          row.kind,
          row.created_at,
          row.tags
        );
        sql.exec(
          `INSERT INTO tags (event_id, tag_name, tag_value) SELECT ?, value->>0, value->>1 FROM json_each(?)
          WHERE LENGTH(value->>0) = 1 AND value->>0 NOT IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u') AND LENGTH(value->>1) <= 1024`,
          row.id,
          row.tags
        );
      }
    });
    return { bytes: sql.databaseSize };
  }
  query(sql, filter, maxBytes) {
    const query = buildQuery(filter, maxBytes);
    return sql.exec(query.sql, ...query.params).toArray();
  }
  delete(sql, targets) {
    return this.storage.transactionSync(() => {
      const ids = JSON.stringify(sql.exec(
        "SELECT e.id AS id FROM json_each(?) t CROSS JOIN events e WHERE e.id = t.value->>0 AND e.pubkey = t.value->>1",
        JSON.stringify(targets)
      ).toArray().map((row) => row.id));
      for (const [table, column] of [["tags", "event_id"], ["event_tags_cache_multi", "event_id"], ["events", "id"]]) {
        sql.exec(`DELETE FROM ${table} WHERE ${column} IN (SELECT value FROM json_each(?))`, ids);
      }
      return { deleted: JSON.parse(ids).length };
    });
  }
};
__name(_EventArchive, "EventArchive");
var EventArchive = _EventArchive;
var REJECTIONS = {
  duplicate: [true, "duplicate: already have this event"],
  deleted: [false, "blocked: this event was deleted by its author"],
  superseded: [false, "duplicate: a newer version of this event already exists"],
  repeated: [false, "duplicate: content already exists"]
};
var _RelayWebSocket = class _RelayWebSocket {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = /* @__PURE__ */ new Map();
    this.connectionsByIp = /* @__PURE__ */ new Map();
    this.messageLimiters = /* @__PURE__ */ new Map();
    this.pubkeyLimiters = /* @__PURE__ */ new Map();
    this.payments = /* @__PURE__ */ new Map();
    this.accepting = /* @__PURE__ */ new Map();
    this.live = new LiveIndex();
    this.recents = new RecentEvents();
    this.links = /* @__PURE__ */ new Map();
    this.children = /* @__PURE__ */ new Set();
    this.unsaved = /* @__PURE__ */ new Set();
    this.filterValues = 0;
    this.saveTimer = false;
    this.name = "";
    this.announced = false;
    this.announcing = null;
    this.queries = new QueryService(env, this.recents);
    this.outbox = new Outbox(state.storage, env);
    this.archive = new EventArchive(state.storage);
    this.eventChecks = new Batcher(2, 100, 5e3, async (items) => {
      const statuses = await checkEvents(items, env);
      return items.map((item) => statuses.get(item.event.id) ?? "new");
    });
    this.paymentChecks = new Batcher(1, 500, 5e3, async (pubkeys) => {
      const paid = await hasPaidForRelay(pubkeys, env);
      return pubkeys.map((pubkey) => paid.has(pubkey));
    });
    state.blockConcurrencyWhile(() => this.restore());
  }
  async restore() {
    const sessions = /* @__PURE__ */ new Map();
    for (const webSocket of this.state.getWebSockets()) {
      const attachment = webSocket.deserializeAttachment();
      if (!attachment?.id || !attachment.pubkeys) {
        webSocket.close(1012, "Service restart");
        continue;
      }
      sessions.set(attachment.id, this.openSession(webSocket, attachment));
    }
    this.announced = sessions.size > 0;
    const storage = this.state.storage;
    this.name = await storage.get("name") ?? "";
    for (const key of (await storage.list({ prefix: "child:" })).keys())
      this.children.add(key.slice(6));
    const orphans = Array.from((await storage.list({ prefix: "subs:" })).keys());
    for (let startAfter; ; ) {
      const page = await storage.list({ prefix: "sub:", limit: 100, startAfter });
      for (const [key, filters] of page) {
        startAfter = key;
        const session = sessions.get(key.slice(4, 40));
        if (session) {
          this.subscribe(session, key.slice(41), filters);
        } else {
          orphans.push(key);
        }
      }
      if (page.size < 100)
        break;
    }
    await this.deleteKeys(orphans);
    await this.outbox.restore(({ event, hash }) => this.recents.add(StoredEvent.from(event), true, hash));
  }
  async alarm() {
    await this.outbox.wake();
  }
  async fetch(request) {
    const url = new URL(request.url);
    const [, scope, action] = url.pathname.split("/");
    switch (scope) {
      case "connect":
        return this.openConnection(request, url);
      case "peer":
        return this.handlePeer(action, await request.json());
      case "archive":
        try {
          return Response.json(this.archive.handle(action, await request.json()));
        } catch (error) {
          console.error(`Archive ${action} failed:`, error);
          return new Response(null, { status: /sql is not|SQL is not enabled|not configured/i.test(String(error)) ? 501 : 500 });
        }
      default:
        return new Response("Not found", { status: 404 });
    }
  }
  openConnection(request, url) {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }
    if (this.sessions.size >= MAX_CONNECTIONS_PER_SHARD || this.filterValues >= MAX_FILTER_VALUES_PER_SHARD) {
      return new Response("Shard is full", { status: 503 });
    }
    const ip = this.normalizeIp(request.headers.get("CF-Connecting-IP") ?? "");
    if (ip && (this.connectionsByIp.get(ip) ?? 0) >= MAX_CONNECTIONS_PER_IP) {
      return new Response("Too many connections", { status: 429 });
    }
    const name = url.searchParams.get("name") ?? "";
    if (this.name !== name) {
      this.name = name;
      void this.state.storage.put("name", name);
    }
    const [client, server] = Object.values(new WebSocketPair());
    const session = this.openSession(server, {
      id: crypto.randomUUID(),
      ip,
      host: url.searchParams.get("host") ?? "",
      challenge: AUTH_REQUIRED ? this.createChallenge() : void 0,
      pubkeys: []
    });
    this.state.acceptWebSocket(server);
    this.saveSession(session);
    if (session.challenge)
      this.send(server, ["AUTH", session.challenge]);
    if (!this.announced)
      this.announce();
    ensureDatabase(this.env).catch((error) => console.error("Database initialization failed:", error));
    return new Response(null, { status: 101, webSocket: client });
  }
  // WebSocket Hibernation API handler methods
  async webSocketMessage(webSocket, message) {
    const session = this.findSession(webSocket);
    if (!session)
      return webSocket.close(1011, "Session not found");
    if (!this.takeToken(this.messageLimiters, session.ip || session.id, MESSAGE_RATE_LIMIT)) {
      if (session.violations % 20 === 0)
        this.notice(session, "rate-limited: too many messages");
      return this.recordViolation(session);
    }
    const size = typeof message === "string" ? encoder2.encode(message).byteLength : message.byteLength;
    if (size > LIMITS.messageLength) {
      this.notice(session, `invalid: message is too large (max ${LIMITS.messageLength} bytes)`);
      return this.recordViolation(session);
    }
    let data;
    try {
      data = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
    } catch {
      this.notice(session, "invalid: message is not valid JSON");
      return this.recordViolation(session);
    }
    if (!Array.isArray(data)) {
      this.notice(session, "invalid: message must be a JSON array");
      return this.recordViolation(session);
    }
    switch (data[0]) {
      case "EVENT":
        return this.handleEvent(session, data[1], size);
      case "REQ":
        return this.handleReq(session, data[1], data.slice(2));
      case "CLOSE":
        this.unsubscribe(session, String(data[1]));
        return;
      case "AUTH": {
        const authentication = this.handleAuth(session, data[1]);
        session.authenticating = authentication;
        await authentication;
        if (session.authenticating === authentication)
          session.authenticating = void 0;
        return;
      }
      case "COUNT":
        return this.send(session.webSocket, ["CLOSED", String(data[1]).slice(0, LIMITS.subscriptionIdLength), "unsupported: COUNT is not supported"]);
      default:
        this.notice(session, "invalid: unknown message type");
        return this.recordViolation(session);
    }
  }
  async webSocketClose(webSocket, code) {
    await this.closeSession(webSocket);
    try {
      const reserved = code < 1e3 || code > 4999 || code >= 1004 && code <= 1006 || code > 1014 && code < 3e3;
      webSocket.close(reserved ? 1e3 : code);
    } catch {
    }
  }
  async webSocketError(webSocket) {
    await this.closeSession(webSocket);
  }
  async handleEvent(session, value, size) {
    const event = parseEvent(value);
    if (typeof event === "string") {
      const id = value?.id;
      this.send(session.webSocket, ["OK", typeof id === "string" ? id.slice(0, 64) : "", false, event]);
      return this.recordViolation(session);
    }
    if (session.authenticating)
      await session.authenticating;
    const pending = this.accepting.get(event.id);
    const result = pending ? await pending : await this.acceptEvent(session, event, size);
    const [accepted, reason] = pending && result[0] ? REJECTIONS.duplicate : result;
    this.send(session.webSocket, ["OK", event.id, accepted, reason]);
  }
  async acceptEvent(session, event, size) {
    const refusal = this.checkPolicy(session, event);
    if (refusal)
      return [false, refusal];
    const recent = this.recents.status(event);
    if (recent !== "new")
      return REJECTIONS[recent];
    try {
      if (!await this.hasPublishingRights(session, event)) {
        return [false, `blocked: payment required. Visit https://${session.host} to pay for relay access.`];
      }
      if (!await verifyEvent(event)) {
        this.recordViolation(session);
        return [false, "invalid: event id or signature is incorrect"];
      }
      if (!excludedRateLimitKinds.has(event.kind) && !this.takeToken(this.pubkeyLimiters, event.pubkey, PUBKEY_RATE_LIMIT)) {
        return [false, "rate-limited: slow down there chief"];
      }
      const pending = this.accepting.get(event.id);
      if (pending)
        return (await pending)[0] ? REJECTIONS.duplicate : pending;
      const publication = this.publishEvent(event, size).finally(() => this.accepting.delete(event.id));
      this.accepting.set(event.id, publication);
      return await publication;
    } catch (error) {
      if (error instanceof RelayBusyError)
        return [false, "error: relay is busy, try again shortly"];
      console.error(`Publishing event ${event.id} failed:`, error);
      return [false, "error: could not process the event, try again shortly"];
    }
  }
  checkPolicy(session, event) {
    const now = unixTime2();
    const giftWrap = event.kind === 1059;
    if (event.kind === 22242)
      return "invalid: kind 22242 events are for authentication only";
    if (AUTH_REQUIRED) {
      if (session.authenticatedPubkeys.size === 0)
        return "auth-required: authenticate to publish events";
      if (!giftWrap && !session.authenticatedPubkeys.has(event.pubkey))
        return "restricted: event pubkey does not match authenticated pubkey";
    }
    if (event.tags.some((tag2) => tag2[0] === "-") && !session.authenticatedPubkeys.has(event.pubkey)) {
      if (!session.challenge) {
        session.challenge = this.createChallenge();
        this.saveSession(session);
        this.send(session.webSocket, ["AUTH", session.challenge]);
      }
      return "auth-required: this event may only be published by its author";
    }
    if (event.created_at > now + LIMITS.futureSeconds)
      return "invalid: created_at is too far in the future";
    const expiration = getExpiration(event.tags);
    if (expiration !== null && expiration <= now)
      return "invalid: event has expired";
    if (!giftWrap && !isPubkeyAllowed(event.pubkey))
      return "blocked: pubkey not allowed";
    if (!isEventKindAllowed(event.kind))
      return `blocked: event kind ${event.kind} not allowed`;
    const tag = event.tags.find(([name]) => name !== void 0 && !isTagAllowed(name));
    if (tag)
      return `blocked: tag '${tag[0].slice(0, 64)}' not allowed`;
    if (containsBlockedContent(event))
      return "blocked: content contains blocked phrases";
    if (countLeadingZeroBits(event.id) < LIMITS.powDifficulty)
      return `pow: difficulty ${LIMITS.powDifficulty} is required`;
    return null;
  }
  async hasPublishingRights(session, event) {
    if (!PAY_TO_RELAY_ENABLED)
      return true;
    if (event.kind !== 1059)
      return this.hasPaid([event.pubkey]);
    const recipients = event.tags.filter((tag) => tag[0] === "p" && /^[0-9a-f]{64}$/.test(tag[1] ?? "")).map((tag) => tag[1]);
    return this.hasPaid([...session.authenticatedPubkeys, ...recipients.slice(0, 10)]);
  }
  async hasPaid(pubkeys) {
    const now = Date.now();
    const unknown = [];
    for (const pubkey of pubkeys) {
      const cached = this.payments.get(pubkey);
      if (!cached || cached.expires <= now) {
        unknown.push(pubkey);
      } else if (cached.paid) {
        return true;
      }
    }
    const results = await Promise.all(unknown.map((pubkey) => this.paymentChecks.run(pubkey)));
    if (this.payments.size > 5e4)
      this.payments.clear();
    unknown.forEach((pubkey, i) => this.payments.set(pubkey, { paid: results[i], expires: now + (results[i] ? 6e5 : 1e4) }));
    return results.includes(true);
  }
  async publishEvent(event, size) {
    if (!await hasValidNip05(event, this.env))
      return [false, "blocked: a valid NIP-05 identifier is required"];
    const stored = StoredEvent.from(event);
    if (isEphemeralKind(event.kind)) {
      this.distribute(stored, event, this.name);
      return [true, ""];
    }
    const item = { event, hash: await hashContent(event) };
    const status = this.recents.status(event, item.hash);
    if (status !== "new")
      return REJECTIONS[status];
    const known = await this.checkStored(item);
    if (known !== "new")
      return REJECTIONS[known];
    await this.outbox.add(item, size);
    this.distribute(stored, event, this.name, item.hash);
    return [true, ""];
  }
  async checkStored(item) {
    try {
      const status = await this.eventChecks.run(item);
      if (status !== "new")
        return status;
      const { id, created_at } = item.event;
      const shards = this.queries.archives.filter((shard) => created_at >= shard.min && created_at <= shard.max);
      const archived = await Promise.all(shards.map((shard) => callArchive(shard.name, "exists", [id], this.env)));
      return archived.some((ids) => ids.length > 0) ? "duplicate" : "new";
    } catch (error) {
      console.error("Checking stored events failed:", error);
      return "new";
    }
  }
  async handleReq(session, id, values) {
    if (typeof id !== "string" || id.length === 0 || id.length > LIMITS.subscriptionIdLength) {
      return this.notice(session, `invalid: subscription ID must be a string of 1 to ${LIMITS.subscriptionIdLength} characters`);
    }
    const refuse = /* @__PURE__ */ __name((reason) => {
      this.unsubscribe(session, id);
      this.send(session.webSocket, ["CLOSED", id, reason]);
    }, "refuse");
    if (session.authenticating)
      await session.authenticating;
    if (AUTH_REQUIRED && session.authenticatedPubkeys.size === 0)
      return refuse("auth-required: authentication required to subscribe");
    if (!session.reqRateLimiter.removeToken())
      return refuse("rate-limited: slow down there chief");
    const filters = parseFilters(values);
    if (typeof filters === "string")
      return refuse(filters);
    const blocked = filters.flatMap((filter) => filter.kinds?.filter((kind) => !isEventKindAllowed(kind)) ?? []);
    if (blocked.length > 0)
      return refuse(`blocked: kinds ${blocked.slice(0, 10).join(", ")} not allowed`);
    if (AUTH_REQUIRED) {
      for (const filter of filters) {
        if (!filter.authors && filter.kinds?.every((kind) => PROTECTED_READ_KINDS.has(kind)) && !filter.tags.some(([name]) => name === "p")) {
          filter.tags.push(["p", Array.from(session.authenticatedPubkeys).sort()]);
        }
      }
    }
    this.unsubscribe(session, id);
    const weight = filters.reduce((total, filter) => total + countFilterValues(filter), 0);
    if (weight > LIMITS.filterValuesPerRequest)
      return refuse(`invalid: too many filter values (max ${LIMITS.filterValuesPerRequest})`);
    if (session.subscriptions.size >= LIMITS.subscriptions)
      return refuse(`rate-limited: too many subscriptions (max ${LIMITS.subscriptions})`);
    if (session.filterValues + weight > LIMITS.filterValuesPerSession)
      return refuse("rate-limited: too many filter values across subscriptions");
    const subscription = this.subscribe(session, id, filters);
    subscription.unsaved = JSON.stringify(filters);
    subscription.sentWhileLoading = /* @__PURE__ */ new Set();
    this.unsaved.add(subscription);
    this.scheduleSave();
    try {
      if (this.announcing)
        await this.announcing;
      const queryable = filters.filter((filter) => filter.limit > 0);
      const events = queryable.length > 0 ? await this.queries.query(queryable) : [];
      if (session.subscriptions.get(id) !== subscription)
        return;
      for (const event of events) {
        if (subscription.sentWhileLoading.has(event.id) || !this.canRead(session, event))
          continue;
        this.sendText(session.webSocket, subscription.frame + event.json + "]");
      }
      subscription.sentWhileLoading = void 0;
      this.send(session.webSocket, ["EOSE", id]);
    } catch (error) {
      if (!(error instanceof RelayBusyError))
        console.error("Query failed:", error);
      if (session.subscriptions.get(id) !== subscription)
        return;
      refuse(error instanceof RelayBusyError ? "error: relay is busy, try again shortly" : "error: could not complete the query, try again shortly");
    }
  }
  // NIP-42: Handle AUTH message from client
  async handleAuth(session, value) {
    const event = parseEvent(value);
    const reason = typeof event === "string" ? event : await this.checkAuthentication(session, event);
    const id = typeof event === "string" ? "" : event.id;
    if (typeof event === "string" || reason) {
      this.send(session.webSocket, ["OK", id, false, reason]);
      return this.recordViolation(session);
    }
    session.authenticatedPubkeys.add(event.pubkey);
    this.saveSession(session);
    this.send(session.webSocket, ["OK", id, true, ""]);
    if (PAY_TO_RELAY_ENABLED)
      this.hasPaid([event.pubkey]).catch(() => void 0);
  }
  async checkAuthentication(session, event) {
    const tagValue = /* @__PURE__ */ __name((name) => event.tags.find((tag) => tag[0] === name)?.[1], "tagValue");
    if (event.kind !== 22242)
      return "invalid: auth event must be kind 22242";
    if (Math.abs(unixTime2() - event.created_at) > AUTH_TIMEOUT_MS / 1e3)
      return "invalid: auth event created_at is too far from current time";
    if (!session.challenge || tagValue("challenge") !== session.challenge)
      return "invalid: challenge mismatch";
    if (session.authenticatedPubkeys.size >= LIMITS.authenticatedPubkeys)
      return "restricted: too many authenticated pubkeys";
    try {
      const expected = session.host.toLowerCase().replace(/:\d+$/, "");
      if (new URL(tagValue("relay") ?? "").hostname.toLowerCase() !== expected)
        return `invalid: relay URL mismatch (expected ${expected})`;
    } catch {
      return "invalid: missing or malformed relay tag";
    }
    return await verifyEvent(event) ? "" : "invalid: event id or signature is incorrect";
  }
  distribute(stored, event, source, hash) {
    const own = source === this.name || this.children.has(source);
    if (!this.recents.add(stored, own, hash, this.outbox.oldestPending))
      return;
    this.deliver(stored);
    const isPrimary = this.name.endsWith("-primary");
    const region = this.name.split("-")[1]?.toLowerCase() ?? "";
    const peers = isPrimary ? [...this.children] : source === this.name && region ? [shardName(region, 0)] : [];
    if (isPrimary && own)
      peers.push(...REGIONS.map((name) => shardName(name, 0)));
    for (const peer of peers) {
      if (peer !== this.name && peer !== source)
        this.forward(peer, event);
    }
  }
  deliver(event) {
    for (const subscription of this.live.match(event)) {
      if (!this.canRead(subscription.session, event))
        continue;
      subscription.sentWhileLoading?.add(event.id);
      this.sendText(subscription.session.webSocket, subscription.frame + event.json + "]");
    }
  }
  canRead(session, event) {
    if (!AUTH_REQUIRED || !PROTECTED_READ_KINDS.has(event.kind))
      return true;
    return session.authenticatedPubkeys.has(event.pubkey) || event.tags.some((tag) => tag[0] === "p" && session.authenticatedPubkeys.has(tag[1]));
  }
  forward(peer, event) {
    let link = this.links.get(peer);
    if (!link)
      this.links.set(peer, link = { events: [], sending: false, idleUntil: 0 });
    if (link.idleUntil > Date.now())
      return;
    if (link.events.length >= PEER_QUEUE_LIMIT)
      link.events.shift();
    link.events.push(event);
    if (!link.sending)
      void this.drainLink(peer, link);
  }
  async drainLink(peer, link) {
    link.sending = true;
    for (let failures = 0; link.events.length > 0; ) {
      let count = 0;
      for (let bytes = 0; count < link.events.length && count < 200 && bytes < OUTBOX_GROUP_BYTES; count++) {
        bytes += link.events[count].content.length + 500;
      }
      const events = link.events.slice(0, count);
      try {
        const { active } = await this.callPeer(peer, "broadcast", { source: this.name, events });
        link.events.splice(0, count);
        failures = 0;
        if (!active) {
          link.idleUntil = Date.now() + PEER_IDLE_MS;
          link.events = [];
          if (this.children.delete(peer))
            void this.state.storage.delete(`child:${peer}`);
        }
      } catch (error) {
        console.error(`Broadcasting to ${peer} failed:`, error);
        if (++failures >= 3) {
          link.events.splice(0, count);
          failures = 0;
        }
        await delay2(250 * 2 ** failures);
      }
    }
    link.sending = false;
  }
  async callPeer(peer, action, body) {
    const response = await getShard(peer, this.env).fetch(new Request(`https://internal/peer/${action}?name=${peer}`, {
      method: "POST",
      body: JSON.stringify(body)
    }));
    if (!response.ok)
      throw new Error(`Peer ${peer} responded with ${response.status}`);
    return await response.json();
  }
  handlePeer(action, body) {
    if (action === "hello") {
      const link = this.links.get(body.source);
      if (link)
        link.idleUntil = 0;
      const isChild = body.source.includes("-overflow-");
      if (isChild && !this.children.has(body.source)) {
        this.children.add(body.source);
        void this.state.storage.put(`child:${body.source}`, true);
        if (!this.name) {
          this.name = shardName(body.source.split("-")[1], 0);
          void this.state.storage.put("name", this.name);
        }
        if (!this.announced)
          this.announce();
      }
      return Response.json({ events: isChild ? this.recents.all() : this.recents.own() });
    }
    for (const event of body.events)
      this.distribute(StoredEvent.from(event), event, body.source);
    const active = this.sessions.size > 0 || this.children.size > 0;
    if (!active)
      this.announced = false;
    return Response.json({ active });
  }
  announce() {
    this.announced = true;
    this.recents.completeSince = Date.now();
    const region = this.name.split("-")[1]?.toLowerCase();
    if (!region)
      return;
    const peers = this.name.endsWith("-primary") ? REGIONS.filter((name) => name !== region).map((name) => shardName(name, 0)) : [shardName(region, 0)];
    const greetings = Promise.all(peers.map(async (peer) => {
      const { events } = await this.callPeer(peer, "hello", { source: this.name });
      for (const event of events)
        this.distribute(StoredEvent.from(event), event, peer);
    })).catch((error) => {
      this.announced = false;
      console.error("Announcing this shard failed:", error);
    });
    const announcing = Promise.race([greetings.then(() => void 0), delay2(1500)]).finally(() => {
      if (this.announcing === announcing)
        this.announcing = null;
    });
    this.announcing = announcing;
  }
  openSession(webSocket, attachment) {
    const session = {
      id: attachment.id,
      webSocket,
      ip: attachment.ip,
      host: attachment.host,
      challenge: attachment.challenge,
      authenticatedPubkeys: new Set(attachment.pubkeys),
      subscriptions: /* @__PURE__ */ new Map(),
      filterValues: 0,
      violations: 0,
      reqRateLimiter: new RateLimiter(REQ_RATE_LIMIT.rate, REQ_RATE_LIMIT.capacity)
    };
    this.sessions.set(webSocket, session);
    if (session.ip)
      this.connectionsByIp.set(session.ip, (this.connectionsByIp.get(session.ip) ?? 0) + 1);
    return session;
  }
  saveSession(session) {
    session.webSocket.serializeAttachment({
      id: session.id,
      ip: session.ip,
      host: session.host,
      challenge: session.challenge,
      pubkeys: Array.from(session.authenticatedPubkeys)
    });
  }
  findSession(webSocket) {
    const session = this.sessions.get(webSocket);
    if (session)
      return session;
    const id = webSocket.deserializeAttachment()?.id;
    return Array.from(this.sessions.values()).find((candidate) => candidate.id === id);
  }
  async closeSession(webSocket) {
    const session = this.findSession(webSocket);
    if (!session)
      return;
    this.sessions.delete(session.webSocket);
    const connections = (this.connectionsByIp.get(session.ip) ?? 1) - 1;
    if (connections > 0) {
      this.connectionsByIp.set(session.ip, connections);
    } else {
      this.connectionsByIp.delete(session.ip);
    }
    const saved = Array.from(session.subscriptions.keys()).map((id) => this.unsubscribe(session, id, false)).filter((key) => key !== null);
    await this.deleteKeys(saved);
  }
  subscribe(session, id, filters) {
    const weight = filters.reduce((total, filter) => total + countFilterValues(filter), 0);
    const subscription = { id, session, frame: `["EVENT",${JSON.stringify(id)},`, filters: [], weight, matchedAt: 0 };
    this.live.add(subscription, filters);
    session.subscriptions.set(id, subscription);
    session.filterValues += weight;
    this.filterValues += weight;
    return subscription;
  }
  unsubscribe(session, id, remove = true) {
    const subscription = session.subscriptions.get(id);
    if (!subscription)
      return null;
    session.subscriptions.delete(id);
    session.filterValues -= subscription.weight;
    this.filterValues -= subscription.weight;
    this.live.remove(subscription);
    if (this.unsaved.delete(subscription))
      return null;
    const key = this.subscriptionKey(subscription);
    if (remove)
      void this.state.storage.delete(key);
    return key;
  }
  subscriptionKey(subscription) {
    return `sub:${subscription.session.id}:${subscription.id}`;
  }
  scheduleSave() {
    if (this.saveTimer)
      return;
    this.saveTimer = true;
    setTimeout(() => {
      this.saveTimer = false;
      for (const subscription of this.unsaved) {
        void this.state.storage.put(this.subscriptionKey(subscription), JSON.parse(subscription.unsaved));
        subscription.unsaved = void 0;
      }
      this.unsaved.clear();
    }, SAVE_DELAY_MS);
  }
  async deleteKeys(keys) {
    for (let i = 0; i < keys.length; i += STORAGE_BATCH) {
      await this.state.storage.delete(keys.slice(i, i + STORAGE_BATCH));
    }
  }
  takeToken(limiters, key, limit) {
    let limiter = limiters.get(key);
    if (!limiter) {
      if (limiters.size >= 2e4) {
        for (const [other, candidate] of limiters) {
          if (candidate.isIdle())
            limiters.delete(other);
        }
      }
      limiters.set(key, limiter = new RateLimiter(limit.rate, limit.capacity));
    }
    return limiter.removeToken();
  }
  recordViolation(session) {
    if (++session.violations < MAX_VIOLATIONS)
      return;
    session.webSocket.close(1008, "Too many invalid or excessive messages");
    void this.closeSession(session.webSocket);
  }
  normalizeIp(ip) {
    if (!ip.includes(":"))
      return ip;
    const [head, tail] = ip.toLowerCase().split("::");
    const left = head ? head.split(":") : [];
    const right = tail ? tail.split(":") : [];
    const groups = tail === void 0 ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
    return groups.slice(0, 4).join(":");
  }
  // NIP-42: Generate a cryptographically secure challenge string
  createChallenge() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  notice(session, message) {
    this.send(session.webSocket, ["NOTICE", message]);
  }
  send(webSocket, message) {
    this.sendText(webSocket, JSON.stringify(message));
  }
  sendText(webSocket, text) {
    try {
      webSocket.send(text);
    } catch {
    }
  }
};
__name(_RelayWebSocket, "RelayWebSocket");
var RelayWebSocket = _RelayWebSocket;
export {
  RelayWebSocket,
  relay_worker_default as default
};
/*! Bundled license information:

@noble/hashes/esm/utils.js:
  (*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/utils.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/abstract/modular.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/abstract/curve.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/abstract/weierstrass.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/_shortw_utils.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/secp256k1.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)
*/
