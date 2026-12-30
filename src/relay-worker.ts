import { Env, NostrEvent, NostrFilter, QueryResult, Nip05Response } from './types';
import * as config from './config';
import { bytesToHex, fetchProfileFromRelays, findZapPayment, isHexPubkey, verifyEventSignature } from './nostr';
import { RelayWebSocket } from './durable-object';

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
  DB_PRUNING_ENABLED,
  DB_SIZE_THRESHOLD_GB,
  DB_PRUNE_BATCH_SIZE,
  DB_PRUNE_TARGET_GB,
  pruneProtectedKinds,
} = config;

// Query optimization constants
const GLOBAL_MAX_EVENTS = 500;
const MAX_QUERY_COMPLEXITY = 1000;

// D1 allows 100 bound parameters per statement, so longer lists are bound as one JSON array
const MAX_INLINE_LIST = 5;

// Relays that zap receipts are looked up on (the pay button asks for receipts there)
const ZAP_RECEIPT_RELAYS = ['wss://relay.damus.io', 'wss://relay.primal.net'];
const ZAP_RECEIPT_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// Per-isolate state
let databaseReady = false;
const zapCheckTimes = new Map<string, number>();
const nip05Cache = new Map<string, { valid: boolean; expires: number }>();

// Runs the schema setup at most once per isolate
async function ensureDatabase(db: D1Database): Promise<void> {
  if (databaseReady) return;
  try {
    // One replica read is enough when the schema is already in place
    const flags = await db.withSession('first-unconstrained').prepare(
      "SELECT COUNT(*) AS count FROM system_config WHERE key IN ('cleanup_v1', 'db_initialized') AND value = '1'"
    ).first<{ count: number }>().catch(() => null);
    if (flags?.count !== 2) {
      await initializeDatabase(db);
    }
    databaseReady = true;
  } catch (error) {
    console.error("DB init error:", error);
  }
}

// Database initialization
async function initializeDatabase(db: D1Database): Promise<void> {
  const dropSession = db.withSession('first-primary');

  try {
    await dropSession.prepare(`
      CREATE TABLE IF NOT EXISTS system_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      )
    `).run();
  } catch (_) {}

  const cleanupDone = await dropSession.prepare(
    "SELECT value FROM system_config WHERE key = 'cleanup_v1' LIMIT 1"
  ).first().catch(() => null);

  if (!cleanupDone || cleanupDone.value !== '1') {
    const dropIndexes = [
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
    ];
    for (const idx of dropIndexes) {
      await dropSession.prepare(`DROP INDEX IF EXISTS ${idx}`).run();
    }

    const dropTables = ['event_tags_cache', 'mv_follow_graph', 'mv_recent_notes', 'mv_timeline_cache'];
    for (const tbl of dropTables) {
      await dropSession.prepare(`DROP TABLE IF EXISTS ${tbl}`).run();
    }

    await dropSession.prepare(
      "INSERT OR REPLACE INTO system_config (key, value) VALUES ('cleanup_v1', '1')"
    ).run();
  }

  try {
    const initCheck = await dropSession.prepare(
      "SELECT value FROM system_config WHERE key = 'db_initialized' LIMIT 1"
    ).first().catch(() => null);

    if (initCheck && initCheck.value === '1') {
      console.log("Database already initialized");
      return;
    }
  } catch (error) {
    console.log("Database not initialized, creating schema...");
  }

  const session = db.withSession('first-primary');

  try {
    await session.prepare(`
      CREATE TABLE IF NOT EXISTS system_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      )
    `).run();

    const statements = [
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

      `CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_events_kind_created_at ON events(kind, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_events_pubkey_created_at ON events(pubkey, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_events_pubkey_kind_created_at ON events(pubkey, kind, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_events_kind_pubkey_created_at ON events(kind, pubkey, created_at DESC)`,

      `CREATE TABLE IF NOT EXISTS tags (
        event_id TEXT NOT NULL,
        tag_name TEXT NOT NULL,
        tag_value TEXT NOT NULL,
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_tags_name_value_event ON tags(tag_name, tag_value, event_id)`,
      `CREATE INDEX IF NOT EXISTS idx_tags_event_id ON tags(event_id)`,

      `CREATE TABLE IF NOT EXISTS event_tags_cache_multi (
        event_id TEXT NOT NULL,
        pubkey TEXT NOT NULL,
        kind INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        tag_type TEXT NOT NULL CHECK(tag_type IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u')),
        tag_value TEXT NOT NULL,
        PRIMARY KEY (event_id, tag_type, tag_value)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_cache_multi_type_value_time ON event_tags_cache_multi(tag_type, tag_value, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_cache_multi_type_value_event ON event_tags_cache_multi(tag_type, tag_value, event_id)`,
      `CREATE INDEX IF NOT EXISTS idx_cache_multi_kind_type_value ON event_tags_cache_multi(kind, tag_type, tag_value, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_cache_multi_event_id ON event_tags_cache_multi(event_id)`,

      `CREATE TABLE IF NOT EXISTS paid_pubkeys (
        pubkey TEXT PRIMARY KEY,
        paid_at INTEGER NOT NULL,
        amount_sats INTEGER,
        created_timestamp INTEGER DEFAULT (strftime('%s', 'now'))
      )`,

      `CREATE TABLE IF NOT EXISTS content_hashes (
        hash TEXT PRIMARY KEY,
        event_id TEXT NOT NULL,
        pubkey TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_content_hashes_pubkey ON content_hashes(pubkey)`,
      `CREATE INDEX IF NOT EXISTS idx_content_hashes_created_at ON content_hashes(created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_content_hashes_pubkey_created ON content_hashes(pubkey, created_at DESC)`
    ];

    for (const statement of statements) {
      await session.prepare(statement).run();
    }

    await session.prepare("PRAGMA foreign_keys = ON").run();
    await session.prepare(
      "INSERT OR REPLACE INTO system_config (key, value) VALUES ('db_initialized', '1')"
    ).run();

    // Check current schema version
    const versionResult = await session.prepare(
      "SELECT value FROM system_config WHERE key = 'schema_version'"
    ).first() as { value: string } | null;
    const currentVersion = versionResult ? parseInt(versionResult.value) : 0;

    if (currentVersion < 5) {
      console.log('Migrating to schema version 5: adding and populating tag columns in events table...');

      // Add tag columns if they don't exist (for databases created before these columns were in CREATE TABLE)
      const v5Columns = ['tag_p', 'tag_e', 'tag_a', 'tag_t', 'tag_d', 'tag_r'];
      for (const col of v5Columns) {
        try {
          await session.prepare(`ALTER TABLE events ADD COLUMN ${col} TEXT`).run();
        } catch (e: any) {
          // Column already exists — safe to ignore
          if (!e.message?.includes('duplicate column')) throw e;
        }
      }

      await session.prepare(`
        UPDATE events
        SET
          tag_p = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'p' LIMIT 1),
          tag_e = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'e' LIMIT 1),
          tag_a = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'a' LIMIT 1),
          tag_t = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 't' LIMIT 1),
          tag_d = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'd' LIMIT 1),
          tag_r = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'r' LIMIT 1)
        WHERE EXISTS (
          SELECT 1 FROM tags t
          WHERE t.event_id = events.id
          AND t.tag_name IN ('p', 'e', 'a', 't', 'd', 'r')
        )
      `).run();

      console.log('Schema v5 migration completed');
    }

    if (currentVersion < 6) {
      console.log('Migrating to schema version 6: adding L/s/u tags and thread metadata...');

      // Add columns if they don't exist (for databases created before these columns were in CREATE TABLE)
      const v6Columns = ['tag_L', 'tag_s', 'tag_u', 'reply_to_event_id', 'root_event_id', 'content_preview'];
      for (const col of v6Columns) {
        try {
          await session.prepare(`ALTER TABLE events ADD COLUMN ${col} TEXT`).run();
        } catch (e: any) {
          // Column already exists — safe to ignore
          if (!e.message?.includes('duplicate column')) throw e;
        }
      }

      await session.prepare(`
        UPDATE events
        SET
          tag_L = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'L' LIMIT 1),
          tag_s = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 's' LIMIT 1),
          tag_u = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'u' LIMIT 1),
          reply_to_event_id = (SELECT tag_value FROM tags WHERE event_id = events.id AND tag_name = 'e' LIMIT 1),
          root_event_id = (
            SELECT tag_value FROM tags
            WHERE event_id = events.id AND tag_name = 'e'
            AND EXISTS (
              SELECT 1 FROM tags t2
              WHERE t2.event_id = events.id AND t2.tag_name = 'e'
              HAVING COUNT(*) > 1
            )
            ORDER BY ROWID DESC LIMIT 1
          ),
          content_preview = SUBSTR(content, 1, 100)
        WHERE EXISTS (
          SELECT 1 FROM tags t
          WHERE t.event_id = events.id
          AND t.tag_name IN ('L', 's', 'u', 'e')
        ) OR LENGTH(content) > 0
      `).run();

      console.log('Schema v6 migration completed');
    }

    await session.prepare(
      "INSERT OR REPLACE INTO system_config (key, value) VALUES ('schema_version', '6')"
    ).run();

    // Populate multi-value cache from existing data
    await session.prepare(`
      INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
      SELECT
        e.id,
        e.pubkey,
        e.kind,
        e.created_at,
        t.tag_name,
        t.tag_value
      FROM events e
      INNER JOIN tags t ON e.id = t.event_id
      WHERE t.tag_name IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u')
    `).run();

    // Run ANALYZE to initialize statistics
    await session.prepare("ANALYZE events").run();
    await session.prepare("ANALYZE tags").run();
    await session.prepare("ANALYZE event_tags_cache_multi").run();

    console.log("Database initialization completed!");
  } catch (error) {
    console.error("Failed to initialize database:", error);
    throw error;
  }
}

// Content hashing for anti-spam
async function hashContent(event: NostrEvent): Promise<string> {
  const contentToHash = enableGlobalDuplicateCheck
    ? JSON.stringify({ kind: event.kind, tags: event.tags, content: event.content })
    : JSON.stringify({ pubkey: event.pubkey, kind: event.kind, tags: event.tags, content: event.content });

  const buffer = new TextEncoder().encode(contentToHash);
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return bytesToHex(new Uint8Array(hashBuffer));
}

function shouldCheckForDuplicates(kind: number): boolean {
  return enableAntiSpam && antiSpamKinds.has(kind);
}

// Payment handling
async function hasPaidForRelay(pubkey: string, env: Env): Promise<boolean | null> {
  if (!PAY_TO_RELAY_ENABLED) return true;

  try {
    const session = env.RELAY_DATABASE.withSession('first-unconstrained');
    const result = await session.prepare(
      "SELECT pubkey FROM paid_pubkeys WHERE pubkey = ? LIMIT 1"
    ).bind(pubkey).first();
    return result !== null;
  } catch (error) {
    console.error(`Error checking paid status for ${pubkey}:`, error);
    return null; // null = unknown (DB error), don't cache this
  }
}

async function savePaidPubkey(pubkey: string, env: Env): Promise<boolean> {
  try {
    const session = env.RELAY_DATABASE.withSession('first-primary');
    await session.prepare(`
      INSERT INTO paid_pubkeys (pubkey, paid_at, amount_sats)
      VALUES (?, ?, ?)
      ON CONFLICT(pubkey) DO UPDATE SET
        paid_at = excluded.paid_at,
        amount_sats = excluded.amount_sats
    `).bind(pubkey, Math.floor(Date.now() / 1000), RELAY_ACCESS_PRICE_SATS).run();
    return true;
  } catch (error) {
    console.error(`Error saving paid pubkey ${pubkey}:`, error);
    return false;
  }
}

// Fetch kind 0 event for pubkey
async function fetchKind0EventForPubkey(pubkey: string, env: Env): Promise<NostrEvent | null> {
  try {
    const filters = [{ kinds: [0], authors: [pubkey], limit: 1 }];
    const result = await queryEvents(filters, 'first-unconstrained', env);

    if (result.events && result.events.length > 0) {
      return result.events[0];
    }

    // If no event found from local database, use fallback relay
    console.log(`No kind 0 event found locally, trying fallback relay: wss://relay.primal.net`);
    return await fetchProfileFromRelays(pubkey, ['wss://relay.primal.net']);
  } catch (error) {
    console.error(`Error fetching kind 0 event for pubkey ${pubkey}: ${error}`);
  }

  return null;
}

// NIP-05 validation, cached so publishing does not trigger outbound requests every time
async function hasValidNIP05(pubkey: string, env: Env): Promise<boolean> {
  const cached = nip05Cache.get(pubkey);
  if (cached && cached.expires > Date.now()) return cached.valid;

  const valid = await validateNIP05FromKind0(pubkey, env);
  if (nip05Cache.size >= 1000) nip05Cache.clear();
  nip05Cache.set(pubkey, { valid, expires: Date.now() + (valid ? 30 : 5) * 60 * 1000 });
  return valid;
}

// Rejects IP addresses, ports, paths, credentials and internal names
function isPublicHostname(domain: string): boolean {
  return domain.length <= 253 &&
    /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(domain) &&
    !/\.(local|localhost|internal|lan|home|arpa)$/.test(domain);
}

async function readJsonLimited(response: Response, maxBytes: number): Promise<unknown> {
  if (!response.body) throw new Error('Empty response');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('Response too large');
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

async function validateNIP05FromKind0(pubkey: string, env: Env): Promise<boolean> {
  try {
    // Fetch kind 0 event for the pubkey
    const metadataEvent = await fetchKind0EventForPubkey(pubkey, env);

    if (!metadataEvent) {
      console.error(`No kind 0 metadata event found for pubkey: ${pubkey}`);
      return false;
    }

    const metadata = JSON.parse(metadataEvent.content);
    const nip05Address = metadata.nip05;

    if (!nip05Address || typeof nip05Address !== 'string') {
      console.error(`No NIP-05 address found in kind 0 for pubkey: ${pubkey}`);
      return false;
    }

    // Validate the NIP-05 address
    const isValid = await validateNIP05(nip05Address, pubkey);
    return isValid;

  } catch (error) {
    console.error(`Error validating NIP-05 for pubkey ${pubkey}: ${error}`);
    return false;
  }
}

async function validateNIP05(nip05Address: string, pubkey: string): Promise<boolean> {
  try {
    const parts = nip05Address.trim().split('@');
    const name = parts[0];
    const domain = (parts[1] || '').toLowerCase();

    if (parts.length !== 2 || !/^[a-z0-9._-]+$/i.test(name) || !isPublicHostname(domain)) {
      throw new Error(`Invalid NIP-05 address format: ${nip05Address}`);
    }

    // Check blocked/allowed domains
    if (blockedNip05Domains.has(domain)) {
      console.error(`NIP-05 domain is blocked: ${domain}`);
      return false;
    }

    if (allowedNip05Domains.size > 0 && !allowedNip05Domains.has(domain)) {
      console.error(`NIP-05 domain is not allowed: ${domain}`);
      return false;
    }

    // Fetch the NIP-05 data
    // NIP-05 forbids following redirects
    const url = `https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`;
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(3000) });

    if (!response.ok) {
      console.error(`Failed to fetch NIP-05 data from ${url}: ${response.statusText}`);
      return false;
    }

    const nip05Data = await readJsonLimited(response, 1024 * 1024) as Nip05Response;

    if (!nip05Data.names || !nip05Data.names[name]) {
      console.error(`NIP-05 data does not contain a matching public key for ${name}`);
      return false;
    }

    const nip05Pubkey = nip05Data.names[name];
    return nip05Pubkey === pubkey;

  } catch (error) {
    console.error(`Error validating NIP-05 address: ${error}`);
    return false;
  }
}

// Query complexity calculation
function calculateQueryComplexity(filter: NostrFilter): number {
  let complexity = 0;

  // Base complexity
  complexity += (filter.ids?.length || 0) * 1;
  complexity += (filter.authors?.length || 0) * 2;
  complexity += (filter.kinds?.length || 0) * 5;

  // Tag filters are expensive
  for (const [key, values] of Object.entries(filter)) {
    if (key.startsWith('#') && Array.isArray(values)) {
      complexity += values.length * 10;
    }
  }

  // No time bounds is very expensive
  if (!filter.since && !filter.until) {
    complexity *= 2;
  }

  // Large limits are expensive
  if ((filter.limit || 0) > 1000) {
    complexity *= 1.5;
  }

  return complexity;
}

// Event processing
async function processEvent(event: NostrEvent, sessionId: string, env: Env): Promise<{ success: boolean; message: string; bookmark?: string }> {
  try {
    // A new profile can change the NIP-05 address
    if (event.kind === 0) {
      nip05Cache.delete(event.pubkey);
    }

    // NIP-05 validation if enabled (bypassed for kind 1059)
    if (event.kind !== 1059 && checkValidNip05 && event.kind !== 0) {
      const isValidNIP05 = await hasValidNIP05(event.pubkey, env);
      if (!isValidNIP05) {
        console.error(`Event denied. NIP-05 validation failed for pubkey ${event.pubkey}.`);
        return { success: false, message: "invalid: NIP-05 validation failed" };
      }
    }

    // Handle deletion events
    if (event.kind === 5) {
      return await processDeletionEvent(event, env);
    }

    // NIP-16: Ephemeral events (kinds 20000-29999) are broadcast but never stored
    if (event.kind >= 20000 && event.kind < 30000) {
      return { success: true, message: "Ephemeral event broadcast" };
    }

    // Save event directly to database (duplicate check happens inside saveEventToDatabase)
    return await saveEventToDatabase(event, env);

  } catch (error: any) {
    console.error(`Error processing event: ${error.message}`);
    return { success: false, message: `error: ${error.message}` };
  }
}

// NIP-01 replaceable kinds: one event per (kind, pubkey)
function isReplaceableKind(kind: number): boolean {
  return kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000);
}

// NIP-01 addressable kinds: one event per (kind, pubkey, d-tag)
function isAddressableKind(kind: number): boolean {
  return kind >= 30000 && kind < 40000;
}

// Statements that remove events and everything stored alongside them
function deleteEventStatements(session: D1DatabaseSession, ids: string[]): D1PreparedStatement[] {
  const list = JSON.stringify(ids);
  return [
    session.prepare("DELETE FROM tags WHERE event_id IN (SELECT value FROM json_each(?))").bind(list),
    session.prepare("DELETE FROM content_hashes WHERE event_id IN (SELECT value FROM json_each(?))").bind(list),
    session.prepare("DELETE FROM event_tags_cache_multi WHERE event_id IN (SELECT value FROM json_each(?))").bind(list),
    session.prepare("DELETE FROM events WHERE id IN (SELECT value FROM json_each(?))").bind(list),
  ];
}

// Save event directly to D1 database
async function saveEventToDatabase(event: NostrEvent, env: Env): Promise<{ success: boolean; message: string; bookmark?: string }> {
  try {
    // Check worker cache for duplicate event ID
    const cache = caches.default;
    const cacheKey = new Request(`https://event-cache/${event.id}`);
    const cached = await cache.match(cacheKey);
    if (cached) {
      return { success: false, message: "duplicate: event already exists" };
    }

    const session = env.RELAY_DATABASE.withSession('first-primary');

    const isAddressable = isAddressableKind(event.kind);
    const isReplaceable = isAddressable || isReplaceableKind(event.kind);
    const dTag = isAddressable ? (event.tags.find(t => t[0] === 'd')?.[1] || '') : '';

    // Check D1 for a duplicate event ID, and for a NIP-09 deletion request by the same author
    const checks = [
      session.prepare("SELECT id FROM events WHERE id = ? LIMIT 1").bind(event.id),
      session.prepare(
        "SELECT event_id FROM event_tags_cache_multi WHERE kind = 5 AND tag_type = 'e' AND tag_value = ? AND pubkey = ? LIMIT 1"
      ).bind(event.id, event.pubkey),
    ];
    if (isReplaceable) {
      checks.push(session.prepare(
        "SELECT event_id FROM event_tags_cache_multi WHERE kind = 5 AND tag_type = 'a' AND tag_value = ? AND pubkey = ? AND created_at >= ? LIMIT 1"
      ).bind(`${event.kind}:${event.pubkey}:${dTag}`, event.pubkey, event.created_at));
    }
    const [existingEvent, ...deletions] = await session.batch(checks);
    if (existingEvent.results.length > 0) {
      return { success: false, message: "duplicate: event already exists", bookmark: session.getBookmark() ?? undefined };
    }
    if (event.kind !== 5 && deletions.some(result => result.results.length > 0)) {
      return { success: false, message: "blocked: event was deleted by its author", bookmark: session.getBookmark() ?? undefined };
    }

    // Replaceable and addressable events: only the latest is kept, and the lowest id wins a tie
    let replacedIds: string[] = [];
    if (isReplaceable) {
      const stored = isAddressable
        ? await session.prepare(
          "SELECT id, created_at FROM events WHERE kind = ? AND pubkey = ? AND COALESCE(tag_d, '') = ? ORDER BY created_at DESC, id ASC"
        ).bind(event.kind, event.pubkey, dTag).all()
        : await session.prepare(
          "SELECT id, created_at FROM events WHERE kind = ? AND pubkey = ? ORDER BY created_at DESC, id ASC"
        ).bind(event.kind, event.pubkey).all();

      const latest = stored.results[0];
      if (latest) {
        const latestCreatedAt = latest.created_at as number;
        if (latestCreatedAt > event.created_at || (latestCreatedAt === event.created_at && (latest.id as string) < event.id)) {
          return { success: false, message: "duplicate: a newer replaceable event already exists", bookmark: session.getBookmark() ?? undefined };
        }
        // Removed below, once the new event is stored
        replacedIds = stored.results.map(row => row.id as string);
      }
    }

    // Check for duplicate content (only if anti-spam is enabled)
    let contentHash: string | null = null;
    if (shouldCheckForDuplicates(event.kind)) {
      contentHash = await hashContent(event);

      // Check D1 for existing content hash
      const duplicateContent = enableGlobalDuplicateCheck
        ? await session.prepare("SELECT event_id FROM content_hashes WHERE hash = ? LIMIT 1").bind(contentHash).first()
        : await session.prepare("SELECT event_id FROM content_hashes WHERE hash = ? AND pubkey = ? LIMIT 1").bind(contentHash, event.pubkey).first();

      if (duplicateContent && !replacedIds.includes(duplicateContent.event_id as string)) {
        return { success: false, message: "duplicate: content already exists", bookmark: session.getBookmark() ?? undefined };
      }
    }

    // Process tags and extract common tag values
    const tagInserts: Array<{ name: string; value: string }> = [];
    let tagP: string | null = null;
    let tagE: string | null = null;
    let tagA: string | null = null;
    let tagT: string | null = null;
    let tagD: string | null = null;
    let tagR: string | null = null;
    let tagL: string | null = null;
    let tagS: string | null = null;
    let tagU: string | null = null;

    for (const tag of event.tags) {
      if (tag[0]) {
        tagInserts.push({
          name: tag[0],
          value: tag[1] || ''
        });

        // Capture first occurrence of common tags
        if (tag[0] === 'p' && !tagP) tagP = tag[1];
        if (tag[0] === 'e' && !tagE) tagE = tag[1];
        if (tag[0] === 'a' && !tagA) tagA = tag[1];
        if (tag[0] === 't' && !tagT) tagT = tag[1];
        if (tag[0] === 'd' && !tagD) tagD = tag[1];
        if (tag[0] === 'r' && !tagR) tagR = tag[1];
        if (tag[0] === 'L' && !tagL) tagL = tag[1];
        if (tag[0] === 's' && !tagS) tagS = tag[1];
        if (tag[0] === 'u' && !tagU) tagU = tag[1];
      }
    }

    // Extract thread metadata
    const eTags = tagInserts.filter(t => t.name === 'e').map(t => t.value);
    const replyToEventId = eTags.length > 0 ? eTags[0] : null;
    const rootEventId = eTags.length > 1 ? eTags[eTags.length - 1] : null;
    const contentPreview = event.content.substring(0, 100);

    // Insert the main event
    const insertResult = await session.prepare(`
      INSERT INTO events (id, pubkey, created_at, kind, tags, content, sig, tag_p, tag_e, tag_a, tag_t, tag_d, tag_r, tag_L, tag_s, tag_u, reply_to_event_id, root_event_id, content_preview)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).bind(
      event.id,
      event.pubkey,
      event.created_at,
      event.kind,
      JSON.stringify(event.tags),
      event.content,
      event.sig,
      tagP,
      tagE,
      tagA,
      tagT,
      tagD,
      tagR,
      tagL,
      tagS,
      tagU,
      replyToEventId,
      rootEventId,
      contentPreview
    ).run();

    // Check if the event was actually inserted (not a duplicate that slipped through)
    if (insertResult.meta.changes === 0) {
      console.log(`Event ${event.id} already exists in database (race condition duplicate)`);
      return { success: false, message: "duplicate: event already exists", bookmark: session.getBookmark() ?? undefined };
    }

    // Consolidate all post-insert writes (tags, caches, content hash) into a single batch
    // to minimize D1 round-trips to the primary
    const postInsertBatch: D1PreparedStatement[] = [];

    // Remove the events this one replaces
    if (replacedIds.length > 0) {
      postInsertBatch.push(...deleteEventStatements(session, replacedIds));
    }

    // Tag inserts (one statement however many tags there are)
    if (tagInserts.length > 0) {
      postInsertBatch.push(
        session.prepare(`
          INSERT INTO tags (event_id, tag_name, tag_value)
          SELECT ?, json_extract(value, '$.name'), json_extract(value, '$.value') FROM json_each(?)
        `).bind(event.id, JSON.stringify(tagInserts))
      );
    }

    // Multi-value tag cache for p/e/a/t/d/r/L/s/u tags
    const cacheableTags = tagInserts.filter(t => ['p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u'].includes(t.name));
    if (cacheableTags.length > 0) {
      postInsertBatch.push(
        session.prepare(`
          INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
          SELECT ?, ?, ?, ?, json_extract(value, '$.name'), json_extract(value, '$.value') FROM json_each(?)
        `).bind(event.id, event.pubkey, event.kind, event.created_at, JSON.stringify(cacheableTags))
      );
    }

    // Content hash
    if (contentHash) {
      postInsertBatch.push(
        session.prepare(`
          INSERT INTO content_hashes (hash, event_id, pubkey, created_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(hash) DO NOTHING
        `).bind(contentHash, event.id, event.pubkey, event.created_at)
      );
    }

    if (postInsertBatch.length > 0) {
      await session.batch(postInsertBatch);
    }

    // Cache the event ID in worker cache to prevent duplicates
    await cache.put(cacheKey, new Response('cached', {
      headers: {
        'Cache-Control': 'max-age=3600'
      }
    }));

    console.log(`Event ${event.id} saved directly to database`);
    return { success: true, message: "Event saved successfully", bookmark: session.getBookmark() ?? undefined };

  } catch (error: any) {
    console.error(`Error saving event to database: ${error.message}`);
    console.error(`Event details: ID=${event.id}, Kind=${event.kind}, Tags count=${event.tags.length}`);
    return { success: false, message: `error: ${error.message}` };
  }
}

// Helper function for kind 5
async function processDeletionEvent(event: NostrEvent, env: Env): Promise<{ success: boolean; message: string; bookmark?: string }> {
  console.log(`Processing deletion event ${event.id}`);
  const deletedEventIds = Array.from(new Set(
    event.tags.filter(tag => tag[0] === "e" && isHexPubkey(tag[1])).map(tag => tag[1])
  ));
  const deletedAddresses = Array.from(new Set(
    event.tags.filter(tag => tag[0] === "a" && tag[1]).map(tag => tag[1])
  ));

  const session = env.RELAY_DATABASE.withSession('first-primary');

  let deletedCount = 0;
  const errors: string[] = [];
  const idsToDelete: string[] = [];

  // Verify ownership for all events in a single query
  if (deletedEventIds.length > 0) {
    try {
      // Deleting a deletion request has no effect (NIP-09)
      const ownerResult = await session.prepare(
        "SELECT id, pubkey FROM events WHERE id IN (SELECT value FROM json_each(?)) AND kind != 5"
      ).bind(JSON.stringify(deletedEventIds)).all();

      const eventOwners = new Map<string, string>();
      for (const row of ownerResult.results) {
        eventOwners.set(row.id as string, row.pubkey as string);
      }

      for (const eventId of deletedEventIds) {
        const ownerPubkey = eventOwners.get(eventId);
        if (!ownerPubkey) {
          console.warn(`Event ${eventId} not found in D1. Nothing to delete (may be in queue).`);
          continue;
        }
        if (ownerPubkey !== event.pubkey) {
          console.warn(`Event ${eventId} does not belong to pubkey ${event.pubkey}. Skipping deletion.`);
          errors.push(`unauthorized: cannot delete event ${eventId} - wrong pubkey`);
          continue;
        }
        idsToDelete.push(eventId);
      }
    } catch (error) {
      console.error('Error checking event ownership:', error);
      errors.push('error checking event ownership');
    }
  }

  // NIP-09 "a" tags: every version of the address up to the deletion request's created_at
  const addressQueries: D1PreparedStatement[] = [];
  for (const address of deletedAddresses) {
    const [kindText, pubkey, ...dParts] = address.split(':');
    const kind = /^\d+$/.test(kindText) ? Number(kindText) : -1;
    if (pubkey !== event.pubkey) {
      errors.push(`unauthorized: cannot delete ${address} - wrong pubkey`);
    } else if (isAddressableKind(kind)) {
      addressQueries.push(session.prepare(
        "SELECT id FROM events WHERE kind = ? AND pubkey = ? AND COALESCE(tag_d, '') = ? AND created_at <= ?"
      ).bind(kind, pubkey, dParts.join(':'), event.created_at));
    } else if (isReplaceableKind(kind)) {
      addressQueries.push(session.prepare(
        "SELECT id FROM events WHERE kind = ? AND pubkey = ? AND created_at <= ?"
      ).bind(kind, pubkey, event.created_at));
    }
  }
  try {
    for (let i = 0; i < addressQueries.length; i += 100) {
      for (const result of await session.batch(addressQueries.slice(i, i + 100))) {
        idsToDelete.push(...result.results.map((row: any) => row.id as string));
      }
    }
  } catch (error) {
    console.error('Error looking up addresses to delete:', error);
    errors.push('error looking up addresses to delete');
  }

  // Delete all verified events in one D1 call
  if (idsToDelete.length > 0) {
    try {
      await session.batch(deleteEventStatements(session, idsToDelete));

      deletedCount = idsToDelete.length;
      console.log(`Batch deleted ${deletedCount} events from D1.`);
    } catch (error) {
      console.error('Error batch deleting events:', error);
      errors.push('error batch deleting events');
    }
  }

  // Save the deletion event itself, which also blocks the deleted events from coming back
  const saveResult = await saveEventToDatabase(event, env);
  if (!saveResult.success) {
    return saveResult;
  }

  if (errors.length > 0) {
    return { success: false, message: errors[0], bookmark: saveResult.bookmark ?? (session.getBookmark() ?? undefined) };
  }

  return {
    success: true,
    message: deletedCount > 0 ? `Successfully deleted ${deletedCount} event(s)` : "No matching events found to delete",
    bookmark: saveResult.bookmark ?? (session.getBookmark() ?? undefined)
  };
}

// SQL and bound parameters for the inside of an IN (...) clause
function inList(values: Array<string | number>): string {
  return values.length <= MAX_INLINE_LIST ? values.map(() => '?').join(',') : 'SELECT value FROM json_each(?)';
}

function inParams(values: Array<string | number>): Array<string | number> {
  return values.length <= MAX_INLINE_LIST ? values : [JSON.stringify(values)];
}

// Only the 7 columns consumed by NostrEvent
const EVENT_COLS = 'e.id, e.pubkey, e.created_at, e.kind, e.tags, e.content, e.sig';

// Tags indexed in event_tags_cache_multi
const CACHED_TAGS = ['p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u'];

// Query builder
function buildQuery(filter: NostrFilter): { sql: string; params: any[] } {
  const tags = Object.entries(filter)
    .filter(([key, values]) => key.startsWith('#') && Array.isArray(values) && values.length > 0)
    .map(([key, values]) => ({
      name: key.substring(1),
      values: values as string[],
      cached: CACHED_TAGS.includes(key.substring(1)),
    }));

  // The tag whose index drives the query. With ids, the primary key is always the better way in.
  const hasIds = !!filter.ids && filter.ids.length > 0;
  const mainTag = hasIds ? undefined : (tags.find(tag => tag.cached) ?? tags[0]);
  const useCache = !!mainTag?.cached;
  const idColumn = useCache ? 'm.event_id' : 'e.id';
  const source = useCache ? 'm' : 'e';

  const params: any[] = [];
  const conditions: string[] = [];
  const addCondition = (sql: string, ...values: any[]) => {
    conditions.push(sql);
    params.push(...values);
  };

  if (mainTag) {
    const tagSource = useCache ? 'm.tag_type' : 't.tag_name';
    const valueSource = useCache ? 'm.tag_value' : 't.tag_value';
    addCondition(`${tagSource} = ? AND ${valueSource} IN (${inList(mainTag.values)})`, mainTag.name, ...inParams(mainTag.values));
  }
  if (filter.ids && filter.ids.length > 0) {
    addCondition(`${idColumn} IN (${inList(filter.ids)})`, ...inParams(filter.ids));
  }
  if (filter.authors && filter.authors.length > 0) {
    addCondition(`${source}.pubkey IN (${inList(filter.authors)})`, ...inParams(filter.authors));
  }
  if (filter.kinds && filter.kinds.length > 0) {
    addCondition(`${source}.kind IN (${inList(filter.kinds)})`, ...inParams(filter.kinds));
  }
  if (typeof filter.since === 'number') {
    addCondition(`${source}.created_at >= ?`, filter.since);
  }
  if (typeof filter.until === 'number') {
    addCondition(`${source}.created_at <= ?`, filter.until);
  }
  // Cursor-based pagination: "<created_at>:<id>" of the last event received
  if (filter.cursor) {
    const [timestamp, lastId] = filter.cursor.split(':');
    addCondition(
      `(${source}.created_at < ? OR (${source}.created_at = ? AND ${idColumn} > ?))`,
      Number(timestamp), Number(timestamp), lastId
    );
  }
  for (const tag of tags) {
    if (tag === mainTag) continue;
    const table = tag.cached ? 'event_tags_cache_multi' : 'tags';
    const nameColumn = tag.cached ? 'tag_type' : 'tag_name';
    addCondition(
      `EXISTS (SELECT 1 FROM ${table} x WHERE x.event_id = ${idColumn} AND x.${nameColumn} = ? AND x.tag_value IN (${inList(tag.values)}))`,
      tag.name, ...inParams(tag.values)
    );
  }

  const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  params.push(Math.min(filter.limit || GLOBAL_MAX_EVENTS, GLOBAL_MAX_EVENTS));

  if (useCache) {
    // Pick the matching ids from the index first, so only those events are read
    const tagIndex = filter.kinds && filter.kinds.length > 0 && filter.kinds.length <= 10
      ? 'idx_cache_multi_kind_type_value'
      : 'idx_cache_multi_type_value_time';
    return {
      sql: `SELECT ${EVENT_COLS} FROM (
          SELECT DISTINCT m.event_id, m.created_at FROM event_tags_cache_multi m INDEXED BY ${tagIndex}${where}
          ORDER BY m.created_at DESC, m.event_id ASC LIMIT ?
        ) matched
        INNER JOIN events e ON e.id = matched.event_id
        ORDER BY e.created_at DESC, e.id ASC`,
      params
    };
  }

  if (mainTag) {
    return {
      sql: `SELECT DISTINCT ${EVENT_COLS} FROM tags t
        INNER JOIN events e ON e.id = t.event_id${where}
        ORDER BY e.created_at DESC, e.id ASC LIMIT ?`,
      params
    };
  }

  // No tag to start from - standard query with index hints
  let indexHint = "";

  const hasAuthors = filter.authors && filter.authors.length > 0;
  const hasKinds = filter.kinds && filter.kinds.length > 0;
  const hasTimeRange = filter.since || filter.until;
  const authorCount = filter.authors?.length || 0;
  const kindCount = filter.kinds?.length || 0;

  // Choose optimal index based on query pattern (ids use the primary key)
  if (hasIds) {
    indexHint = "";
  } else if (hasAuthors && hasKinds && authorCount <= 10 && kindCount <= 10) {
    if (authorCount <= kindCount) {
      indexHint = " INDEXED BY idx_events_pubkey_kind_created_at";
    } else {
      indexHint = " INDEXED BY idx_events_kind_pubkey_created_at";
    }
  } else if (hasAuthors && authorCount <= 5 && !hasKinds) {
    indexHint = " INDEXED BY idx_events_pubkey_created_at";
  } else if (hasKinds && kindCount <= 5 && !hasAuthors) {
    indexHint = " INDEXED BY idx_events_kind_created_at";
  } else if (hasAuthors && hasKinds && authorCount > 10) {
    indexHint = " INDEXED BY idx_events_kind_created_at";
  } else if (!hasAuthors && !hasKinds && hasTimeRange) {
    indexHint = " INDEXED BY idx_events_created_at";
  }

  return {
    sql: `SELECT ${EVENT_COLS} FROM events e${indexHint}${where} ORDER BY e.created_at DESC, e.id ASC LIMIT ?`,
    params
  };
}

// Query handling
async function queryEvents(filters: NostrFilter[], bookmark: string, env: Env): Promise<QueryResult> {
  try {
    console.log(`Processing query with ${filters.length} filters and bookmark: ${bookmark}`);
    const session = env.RELAY_DATABASE.withSession(bookmark);
    const eventSet = new Map<string, NostrEvent>();

    const validFilters: NostrFilter[] = [];

    for (const filter of filters) {
      // An inverted time range matches nothing
      if (typeof filter.since === 'number' && typeof filter.until === 'number' && filter.since > filter.until) {
        continue;
      }

      // Check query complexity
      const complexity = calculateQueryComplexity(filter);
      if (complexity > MAX_QUERY_COMPLEXITY) {
        console.warn(`Query too complex (complexity: ${complexity}), skipping filter`);
        continue;
      }

      validFilters.push(filter);
    }

    // Execute all filters in one round-trip using the D1 batch API
    if (validFilters.length > 0) {
      const results = await session.batch(validFilters.map(filter => {
        const query = buildQuery(filter);
        return session.prepare(query.sql).bind(...query.params);
      }));

      console.log({
        servedByRegion: results[0].meta?.served_by_region ?? "",
        servedByPrimary: results[0].meta?.served_by_primary ?? false,
        batchSize: results.length
      });

      const rows = results.flatMap(result => result.results as any[]).slice(0, GLOBAL_MAX_EVENTS);
      for (const row of rows) {
        eventSet.set(row.id, {
          id: row.id,
          pubkey: row.pubkey,
          created_at: row.created_at,
          kind: row.kind,
          tags: JSON.parse(row.tags),
          content: row.content,
          sig: row.sig
        });
      }
    }

    const events = Array.from(eventSet.values()).sort((a, b) => {
      if (b.created_at !== a.created_at) {
        return b.created_at - a.created_at;
      }
      return a.id.localeCompare(b.id);
    });

    const newBookmark = session.getBookmark();
    console.log(`Found ${events.length} events. New bookmark: ${newBookmark}`);
    return { events, bookmark: newBookmark };

  } catch (error: any) {
    console.error(`Error querying events: ${error.message}`);
    return { events: [], bookmark: null };
  }
}

function handleRelayInfoRequest(request: Request): Response {
  const responseInfo = { ...relayInfo };

  if (PAY_TO_RELAY_ENABLED) {
    const url = new URL(request.url);
    responseInfo.payments_url = `${url.protocol}//${url.host}`;
    responseInfo.fees = {
      admission: [{ amount: RELAY_ACCESS_PRICE_SATS * 1000, unit: "msats" }]
    };
  }

  return new Response(JSON.stringify(responseInfo), {
    status: 200,
    headers: {
      "Content-Type": "application/nostr+json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Accept",
      "Access-Control-Allow-Methods": "GET",
    }
  });
}

function serveLandingPage(): Response {
  const payToRelaySection = PAY_TO_RELAY_ENABLED ? `
    <div class="pay-section" id="paySection">
      <p style="margin-bottom: 1rem;">Pay to access this relay:</p>
      <button id="payButton" class="pay-button" data-npub="${relayNpub}" data-relays="wss://relay.damus.io,wss://relay.primal.net,wss://sendit.nosflare.com" data-sats-amount="${RELAY_ACCESS_PRICE_SATS}">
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
                checkPaymentStatus();
            }, 500);
        });

        async function initPayment() {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/gh/Spl0itable/nosflare@main/nostr-zap.js';
            script.onload = () => {
                if (window.nostrZap) {
                    window.nostrZap.initTargets('#payButton');
                    
                    document.getElementById('payButton').addEventListener('click', () => {
                        if (!paymentCheckInterval) {
                            let checks = 0;
                            paymentCheckInterval = setInterval(async () => {
                                const paid = await checkPaymentStatus();
                                // Have the relay look for the zap receipt again, in case it arrived late
                                if (!paid && window.nostr && ++checks % 10 === 0) {
                                    const pubkey = await window.nostr.getPublicKey();
                                    fetch('/?notify-zap&npub=' + pubkey, { method: 'POST' }).catch(() => {});
                                }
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
    ${PAY_TO_RELAY_ENABLED ? '<script src="https://unpkg.com/nostr-login@latest/dist/unpkg.js" data-perms="sign_event:1" data-methods="connect,extension,local" data-dark-mode="true"></script>' : ''}
</body>
</html>
  `;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html;charset=UTF-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}

async function serveFavicon(): Promise<Response> {
  const response = await fetch(relayInfo.icon);
  if (response.ok) {
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "max-age=3600");
    return new Response(response.body, {
      status: response.status,
      headers: headers,
    });
  }
  return new Response(null, { status: 404 });
}

function handleNIP05Request(url: URL): Response {
  const name = url.searchParams.get("name");
  if (!name) {
    return new Response(JSON.stringify({ error: "Missing 'name' parameter" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  const username = Object.keys(nip05Users).find(user => user.toLowerCase() === name.toLowerCase());
  const pubkey = username && nip05Users[username];
  if (!pubkey) {
    return new Response(JSON.stringify({ error: "User not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" }
    });
  }

  const response = {
    names: { [name]: pubkey },
    relays: { [pubkey]: [] }
  };

  return new Response(JSON.stringify(response), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

async function handleCheckPayment(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const pubkey = (url.searchParams.get('pubkey') || '').toLowerCase();

  if (!isHexPubkey(pubkey)) {
    return new Response(JSON.stringify({ error: 'Missing or invalid pubkey' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const paid = await hasPaidForRelay(pubkey, env);

  if (paid === null) {
    return new Response(JSON.stringify({ error: 'Unable to verify payment status' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  return new Response(JSON.stringify({ paid }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

// Anyone can call this, so it only prompts the relay to look for the zap receipt itself
async function handlePaymentNotification(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const url = new URL(request.url);
    const pubkey = (url.searchParams.get('npub') || '').toLowerCase();

    if (!isHexPubkey(pubkey)) {
      return new Response(JSON.stringify({ error: 'Missing or invalid pubkey' }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }

    await ensureDatabase(env.RELAY_DATABASE);
    let success = await hasPaidForRelay(pubkey, env) === true;

    if (!success) {
      if (Date.now() - (zapCheckTimes.get(pubkey) || 0) < 10000) {
        return new Response(JSON.stringify({ success: false, message: 'Payment check already in progress' }), {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      }
      if (zapCheckTimes.size >= 1000) zapCheckTimes.clear();
      zapCheckTimes.set(pubkey, Date.now());

      // A receipt only ever grants access to the key that paid, so reusing one is harmless
      success = await findZapPayment({
        npub: relayNpub,
        payer: pubkey,
        amountSats: RELAY_ACCESS_PRICE_SATS,
        relays: ZAP_RECEIPT_RELAYS,
        maxAgeSeconds: ZAP_RECEIPT_MAX_AGE_SECONDS,
        onInvoice: () => savePaidPubkey(pubkey, env)
      });
    }

    return new Response(JSON.stringify({
      success,
      message: success ? 'Payment recorded successfully' : 'No matching zap receipt found'
    }), {
      status: success ? 200 : 402,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (error) {
    console.error('Error processing payment notification:', error);
    return new Response(JSON.stringify({ error: 'Invalid request' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
}

// Multi-region DO selection logic with location hints
async function getOptimalDO(cf: any, env: Env, url: URL): Promise<{ stub: DurableObjectStub; doName: string }> {
  const continent = cf?.continent || 'NA';
  const country = cf?.country || 'US';
  const region = cf?.region || 'unknown';
  const colo = cf?.colo || 'unknown';

  console.log(`User location: continent=${continent}, country=${country}, region=${region}, colo=${colo}`);

  // All 9 endpoints with their location hints
  const ALL_ENDPOINTS = [
    { name: 'relay-WNAM-primary', hint: 'wnam' },
    { name: 'relay-ENAM-primary', hint: 'enam' },
    { name: 'relay-WEUR-primary', hint: 'weur' },
    { name: 'relay-EEUR-primary', hint: 'eeur' },
    { name: 'relay-APAC-primary', hint: 'apac' },
    { name: 'relay-OC-primary', hint: 'oc' },
    { name: 'relay-SAM-primary', hint: 'sam' },
    { name: 'relay-AFR-primary', hint: 'afr' },
    { name: 'relay-ME-primary', hint: 'me' }
  ];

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

  // Determine best hint 
  let bestHint: string;

  // Only check US states if country is actually US
  if (country === 'US' && region && region !== 'unknown') {
    bestHint = usStateToHint[region] || 'enam';
  } else {
    // First try country mapping, then continent fallback
    bestHint = countryToHint[country] || continentToHint[continent] || 'enam';
  }

  // Find the primary endpoint based on hint
  const primaryEndpoint = ALL_ENDPOINTS.find(ep => ep.hint === bestHint) || ALL_ENDPOINTS[1]; // Default to ENAM

  // Order endpoints by proximity (primary first, then others)
  const orderedEndpoints = [
    primaryEndpoint,
    ...ALL_ENDPOINTS.filter(ep => ep.name !== primaryEndpoint.name)
  ];

  // Try each endpoint
  for (const endpoint of orderedEndpoints) {
    try {
      const id = env.RELAY_WEBSOCKET.idFromName(endpoint.name);
      const stub = env.RELAY_WEBSOCKET.get(id, { locationHint: endpoint.hint });

      console.log(`Connected to DO: ${endpoint.name} (hint: ${endpoint.hint})`);
      // @ts-ignore
      return { stub, doName: endpoint.name };
    } catch (error) {
      console.log(`Failed to connect to ${endpoint.name}: ${error}`);
    }
  }

  // Fallback to ENAM
  const fallback = ALL_ENDPOINTS[1]; // ENAM
  const id = env.RELAY_WEBSOCKET.idFromName(fallback.name);
  const stub = env.RELAY_WEBSOCKET.get(id, { locationHint: fallback.hint });
  console.log(`Fallback to DO: ${fallback.name} (hint: ${fallback.hint})`);
  // @ts-ignore
  return { stub, doName: fallback.name };
}

// Database pruning helper functions

// Get the current database size in bytes
async function getDatabaseSizeBytes(session: D1DatabaseSession): Promise<number> {
  try {
    const result = await session.prepare('SELECT 1').run();
    const sizeAfter = (result.meta as { size_after?: number } | undefined)?.size_after;

    if (typeof sizeAfter === 'number' && sizeAfter > 0) {
      return sizeAfter;
    }
    return 0;
  } catch (error) {
    console.error('Error getting database size:', error);
    return 0;
  }
}

// NIP-40: delete events whose expiration has passed
async function deleteExpiredEvents(session: D1DatabaseSession): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  let deleted = 0;

  // At most 100,000 events per maintenance run
  for (let i = 0; i < 100; i++) {
    const expired = await session.prepare(`
      SELECT DISTINCT event_id FROM tags
      WHERE tag_name = 'expiration' AND tag_value NOT GLOB '*[^0-9]*'
        AND CAST(tag_value AS INTEGER) > 0 AND CAST(tag_value AS INTEGER) <= ?
      LIMIT 1000
    `).bind(now).all();
    if (expired.results.length === 0) break;

    await session.batch(deleteEventStatements(session, expired.results.map(row => row.event_id as string)));
    deleted += expired.results.length;
  }

  console.log(`Deleted ${deleted} expired events`);
}

// Prune old events to reduce database size
// Returns the number of events deleted
async function pruneOldEvents(session: D1DatabaseSession, targetSizeBytes: number): Promise<{ eventsDeleted: number; finalSizeBytes: number }> {
  let totalEventsDeleted = 0;
  let currentSize = await getDatabaseSizeBytes(session);

  console.log(`Starting database pruning. Current size: ${(currentSize / (1024 * 1024 * 1024)).toFixed(2)} GB, Target: ${(targetSizeBytes / (1024 * 1024 * 1024)).toFixed(2)} GB`);

  // Build the protected kinds clause for SQL
  const protectedKindsArray = Array.from(pruneProtectedKinds);
  const protectedKindsClause = protectedKindsArray.length > 0
    ? `AND kind NOT IN (${protectedKindsArray.join(',')})`
    : '';

  // Keep pruning in batches until we reach target size
  while (currentSize > targetSizeBytes) {
    // Find the oldest events (excluding protected kinds)
    const oldestEvents = await session.prepare(`
      SELECT id FROM events
      WHERE 1=1 ${protectedKindsClause}
      ORDER BY created_at ASC
      LIMIT ?
    `).bind(DB_PRUNE_BATCH_SIZE).all();

    if (!oldestEvents.results || oldestEvents.results.length === 0) {
      console.log('No more events eligible for pruning');
      break;
    }

    const eventIds = oldestEvents.results.map((row: any) => row.id as string);

    // Batch all deletes into a single D1 round-trip
    await session.batch(deleteEventStatements(session, eventIds));

    const deletedCount = eventIds.length;
    totalEventsDeleted += deletedCount;

    console.log(`Pruned ${deletedCount} events (total: ${totalEventsDeleted})`);

    // Check current size after deletion
    currentSize = await getDatabaseSizeBytes(session);
    console.log(`Current database size: ${(currentSize / (1024 * 1024 * 1024)).toFixed(2)} GB`);

    // Safety break - don't delete more than 100,000 events in a single maintenance run
    if (totalEventsDeleted >= 100000) {
      console.log('Reached maximum pruning limit for this run (100,000 events)');
      break;
    }
  }

  return { eventsDeleted: totalEventsDeleted, finalSizeBytes: currentSize };
}

// Export functions for use by Durable Object
export {
  hasPaidForRelay,
  processEvent,
  queryEvents,
  calculateQueryComplexity
};

// Main worker export with Durable Object
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);

      // Payment endpoints
      if (request.method === 'POST' && url.searchParams.has('notify-zap') && PAY_TO_RELAY_ENABLED) {
        return await handlePaymentNotification(request, env);
      }

      if (url.pathname === "/api/check-payment" && PAY_TO_RELAY_ENABLED) {
        return await handleCheckPayment(request, env);
      }

      // Main endpoints
      if (url.pathname === "/") {
        if (request.headers.get("Upgrade") === "websocket") {
          // Nostr clients may connect before anyone has opened the landing page
          await ensureDatabase(env.RELAY_DATABASE);

          // Get Cloudflare location info
          const cf = (request as any).cf;

          // Get optimal DO based on user location
          const { stub, doName } = await getOptimalDO(cf, env, url);

          // Add location info to the request
          const newUrl = new URL(request.url);
          newUrl.searchParams.set('region', cf?.region || 'unknown');
          newUrl.searchParams.set('colo', cf?.colo || 'unknown');
          newUrl.searchParams.set('continent', cf?.continent || 'unknown');
          newUrl.searchParams.set('country', cf?.country || 'unknown');
          newUrl.searchParams.set('doName', doName);

          return stub.fetch(new Request(newUrl, request));
        } else if (request.headers.get("Accept") === "application/nostr+json") {
          return handleRelayInfoRequest(request);
        } else {
          // Initialize database in background
          ctx.waitUntil(ensureDatabase(env.RELAY_DATABASE));
          return serveLandingPage();
        }
      } else if (url.pathname === "/.well-known/nostr.json") {
        return handleNIP05Request(url);
      } else if (url.pathname === "/favicon.ico") {
        return await serveFavicon();
      } else {
        return new Response("Invalid request", { status: 400 });
      }
    } catch (error) {
      console.error("Error in fetch handler:", error);
      return new Response("Internal Server Error", { status: 500 });
    }
  },

  // Scheduled handler for 24hr database maintenance (runs daily at 00:00 UTC)
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    console.log('Running scheduled 24hr database maintenance...');

    try {
      const session = env.RELAY_DATABASE.withSession('first-primary');

      await deleteExpiredEvents(session);

      // Check database size and prune if necessary (D1 has a 10GB limit)
      if (DB_PRUNING_ENABLED) {
        const currentSizeBytes = await getDatabaseSizeBytes(session);
        const currentSizeGB = currentSizeBytes / (1024 * 1024 * 1024);
        console.log(`Current database size: ${currentSizeGB.toFixed(2)} GB (threshold: ${DB_SIZE_THRESHOLD_GB} GB)`);

        if (currentSizeGB >= DB_SIZE_THRESHOLD_GB) {
          console.log(`Database size (${currentSizeGB.toFixed(2)} GB) exceeds threshold (${DB_SIZE_THRESHOLD_GB} GB). Starting pruning...`);
          const targetSizeBytes = DB_PRUNE_TARGET_GB * 1024 * 1024 * 1024;
          const pruneResult = await pruneOldEvents(session, targetSizeBytes);
          console.log(`Pruning completed. Deleted ${pruneResult.eventsDeleted} events. Final size: ${(pruneResult.finalSizeBytes / (1024 * 1024 * 1024)).toFixed(2)} GB`);
        } else {
          console.log('Database size is within limits. No pruning needed.');
        }
      } else {
        console.log('Database pruning is disabled.');
      }

      // Run PRAGMA optimize (SQLite's intelligent optimization)
      console.log('Running PRAGMA optimize...');
      await session.prepare('PRAGMA optimize').run();
      console.log('PRAGMA optimize completed');

      // Run ANALYZE to update query planner statistics
      console.log('Running ANALYZE on all tables...');
      await session.prepare('ANALYZE events').run();
      await session.prepare('ANALYZE tags').run();
      await session.prepare('ANALYZE event_tags_cache_multi').run();
      await session.prepare('ANALYZE content_hashes').run();
      console.log('ANALYZE completed - query planner statistics updated');

      console.log('Scheduled 24hr database maintenance completed successfully');
    } catch (error) {
      console.error('Scheduled maintenance failed:', error);
    }
  }
};

// Export the Durable Object class
export { RelayWebSocket };