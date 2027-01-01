import {
  DOBroadcastRequest,
  Env,
  EventMatcher,
  FilterBucket,
  LiveFilter,
  LiveSubscription,
  NostrEvent,
  PendingEvent,
  QueryFilter,
  RateLimiter,
  RateLimiterConfig,
  SaveStatus,
  StoredEvent,
  WebSocketSession,
  getExpiration,
  isEphemeralKind
} from './types';
import {
  PUBKEY_RATE_LIMIT,
  REQ_RATE_LIMIT,
  MESSAGE_RATE_LIMIT,
  PAY_TO_RELAY_ENABLED,
  AUTH_REQUIRED,
  AUTH_TIMEOUT_MS,
  MAX_CONNECTIONS_PER_IP,
  MAX_CONNECTIONS_PER_SHARD,
  MAX_FILTER_VALUES_PER_SHARD,
  PROTECTED_READ_KINDS,
  LIMITS,
  isPubkeyAllowed,
  isEventKindAllowed,
  containsBlockedContent,
  isTagAllowed,
  excludedRateLimitKinds
} from './config';
import {
  ARCHIVE_SCHEMA,
  EventRow,
  QueryOutcome,
  REGIONS,
  buildQuery,
  callArchive,
  checkEvents,
  compareEvents,
  countFilterValues,
  countLeadingZeroBits,
  deletionTargets,
  ensureDatabase,
  eventAddress,
  getShard,
  hasPaidForRelay,
  hasValidNip05,
  hashContent,
  parseEvent,
  parseFilters,
  queryDatabase,
  shardName,
  storeEvents,
  verifyEvent
} from './relay-worker';

interface SessionAttachment {
  id: string;
  ip: string;
  host: string;
  challenge?: string;
  pubkeys: string[];
}

interface PeerLink {
  events: NostrEvent[];
  sending: boolean;
  idleUntil: number;
}

interface OutboxGroup {
  key: string;
  count: number;
  bytes: number;
  items?: PendingEvent[];
}

const SNAPSHOT_TTL_MS = 60000;
const SNAPSHOT_CACHE_BYTES = 24 * 1024 * 1024;
const RECENT_TTL_MS = 180000;
const RECENT_MAX_EVENTS = 10000;
const RECENT_MAX_BYTES = 16 * 1024 * 1024;
const PEER_IDLE_MS = 120000;
const PEER_QUEUE_LIMIT = 5000;
const OUTBOX_GROUP_EVENTS = 250;
const OUTBOX_GROUP_BYTES = 768 * 1024;
const OUTBOX_MEMORY_BYTES = 16 * 1024 * 1024;
const OUTBOX_LIMIT_BYTES = 1024 * 1024 * 1024;
const OUTBOX_ALARM_MS = 60000;
const SAVE_DELAY_MS = 3000;
const STORAGE_BATCH = 128;
const MAX_VIOLATIONS = 200;

const encoder = new TextEncoder();
const unixTime = () => Math.floor(Date.now() / 1000);
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

class RelayBusyError extends Error { }

class Batcher<T, R> {
  private queue: Array<{ item: T; resolve: (result: R) => void; reject: (error: unknown) => void }> = [];
  private running = 0;

  constructor(
    private readonly maxRunning: number,
    private readonly maxItems: number,
    private readonly maxQueued: number,
    private readonly execute: (items: T[]) => Promise<R[]>
  ) { }

  run(item: T): Promise<R> {
    if (this.queue.length >= this.maxQueued) return Promise.reject(new RelayBusyError());
    return new Promise((resolve, reject) => {
      this.queue.push({ item, resolve, reject });
      this.drain();
    });
  }

  private drain(): void {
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

  private async process(group: typeof this.queue): Promise<void> {
    try {
      const results = await this.execute(group.map(entry => entry.item));
      group.forEach((entry, i) => entry.resolve(results[i]));
    } catch (error) {
      if (group.length === 1) return group[0].reject(error);
      for (const entry of group) await this.process([entry]);
    }
  }
}

function createMatcher(filter: QueryFilter): EventMatcher {
  return {
    ids: filter.ids && new Set(filter.ids),
    authors: filter.authors && new Set(filter.authors),
    kinds: filter.kinds && new Set(filter.kinds),
    tags: filter.tags.map(([name, values]) => [name, new Set(values)]),
    since: filter.since,
    until: filter.cursor ? Math.min(filter.until ?? Infinity, filter.cursor[0]) : filter.until
  };
}

function matchesEvent(matcher: EventMatcher, event: StoredEvent): boolean {
  if (matcher.kinds && !matcher.kinds.has(event.kind)) return false;
  if (matcher.since !== undefined && event.created_at < matcher.since) return false;
  if (matcher.until !== undefined && event.created_at > matcher.until) return false;
  if (matcher.authors && !matcher.authors.has(event.pubkey)) return false;
  if (matcher.ids && !matcher.ids.has(event.id)) return false;
  return matcher.tags.every(([name, values]) => event.tags.some(tag => tag[0] === name && values.has(tag[1])));
}

class LiveIndex {
  private readonly ids = new Map<string | number, FilterBucket>();
  private readonly authors = new Map<string | number, FilterBucket>();
  private readonly kinds = new Map<string | number, FilterBucket>();
  private readonly unfiltered = new Map<string | number, FilterBucket>();
  private readonly tags = new Map<string, Map<string | number, FilterBucket>>();
  private round = 0;

  add(subscription: LiveSubscription, filters: QueryFilter[]): void {
    for (const filter of filters) {
      const entry: LiveFilter = { ...createMatcher(filter), until: filter.until, subscription, buckets: [] };
      const tag = filter.tags.reduce<[string, string[]] | undefined>((best, item) => !best || item[1].length < best[1].length ? item : best, undefined);
      if (filter.ids) {
        entry.ids = undefined;
        this.index(entry, this.ids, filter.ids);
      } else if (tag && (!filter.authors || tag[1].length <= filter.authors.length)) {
        entry.tags = entry.tags.filter(([name]) => name !== tag[0]);
        let values = this.tags.get(tag[0]);
        if (!values) this.tags.set(tag[0], values = new Map());
        this.index(entry, values, tag[1]);
      } else if (filter.authors) {
        entry.authors = undefined;
        this.index(entry, this.authors, filter.authors);
      } else if (filter.kinds) {
        entry.kinds = undefined;
        this.index(entry, this.kinds, filter.kinds);
      } else {
        this.index(entry, this.unfiltered, [0]);
      }
      subscription.filters.push(entry);
    }
  }

  remove(subscription: LiveSubscription): void {
    for (const filter of subscription.filters) {
      for (const bucket of filter.buckets) {
        const position = bucket.filters.indexOf(filter);
        const last = bucket.filters.pop()!;
        if (last !== filter) bucket.filters[position] = last;
        if (bucket.filters.length === 0) bucket.owner.delete(bucket.key);
      }
    }
    subscription.filters = [];
  }

  match(event: StoredEvent): LiveSubscription[] {
    const matched: LiveSubscription[] = [];
    const round = ++this.round;
    const visit = (bucket: FilterBucket | undefined) => {
      if (!bucket) return;
      for (const filter of bucket.filters) {
        if (filter.subscription.matchedAt === round || !matchesEvent(filter, event)) continue;
        filter.subscription.matchedAt = round;
        matched.push(filter.subscription);
      }
    };
    visit(this.ids.get(event.id));
    visit(this.authors.get(event.pubkey));
    visit(this.kinds.get(event.kind));
    visit(this.unfiltered.get(0));
    if (this.tags.size > 0) {
      for (const tag of event.tags) visit(this.tags.get(tag[0])?.get(tag[1]));
    }
    return matched;
  }

  private index(filter: LiveFilter, owner: Map<string | number, FilterBucket>, keys: readonly (string | number)[]): void {
    for (const key of keys) {
      let bucket = owner.get(key);
      if (!bucket) owner.set(key, bucket = { owner, key, filters: [] });
      bucket.filters.push(filter);
      filter.buckets.push(bucket);
    }
  }
}

class RecentEvents {
  private readonly entries = new Map<string, { event: StoredEvent; addedAt: number; own: boolean; hash?: string }>();
  private readonly latest = new Map<string, StoredEvent>();
  private readonly deletions = new Map<string, number>();
  private readonly hashes = new Map<string, string>();
  private bytes = 0;
  completeSince = Date.now();

  add(event: StoredEvent, own: boolean, hash?: string, retainSince = Infinity): boolean {
    if (this.entries.has(event.id)) return false;
    const now = Date.now();
    this.evict(now, retainSince);
    this.entries.set(event.id, { event, addedAt: now, own, hash });
    this.bytes += event.json.length;
    if (hash) this.hashes.set(hash, event.id);
    const address = eventAddress(event);
    if (address) {
      const current = this.latest.get(address);
      if (!current || compareEvents(event, current) < 0) this.latest.set(address, event);
    }
    if (event.kind === 5) {
      for (const [key, until] of this.deletionKeys(event)) {
        this.deletions.set(key, Math.max(until, this.deletions.get(key) ?? 0));
      }
    }
    return true;
  }

  status(event: NostrEvent, hash?: string): SaveStatus {
    const address = eventAddress(event);
    if (this.isDeleted(event, address)) return 'deleted';
    if (this.entries.has(event.id)) return 'duplicate';
    if (this.isSuperseded(event, address)) return 'superseded';
    if (hash && this.hashes.has(hash)) return 'repeated';
    return 'new';
  }

  merge(filter: QueryFilter, stored: StoredEvent[]): StoredEvent[] {
    const now = unixTime();
    const visible = (event: StoredEvent) => {
      if (event.isExpired(now)) return false;
      if (this.entries.size === 0) return true;
      const address = eventAddress(event);
      return !this.isDeleted(event, address) && !this.isSuperseded(event, address);
    };
    const results = stored.filter(visible);
    if (this.entries.size === 0) return results;
    const known = new Set(results.map(event => event.id));
    const matcher = createMatcher(filter);
    for (const { event } of this.entries.values()) {
      if (known.has(event.id) || isEphemeralKind(event.kind) || !matchesEvent(matcher, event) || !visible(event)) continue;
      if (filter.cursor && event.created_at === filter.cursor[0] && event.id <= filter.cursor[1]) continue;
      results.push(event);
    }
    return results.length > known.size ? results.sort(compareEvents).slice(0, filter.limit) : results;
  }

  own(): NostrEvent[] {
    return this.export(entry => entry.own);
  }

  all(): NostrEvent[] {
    return this.export(() => true);
  }

  private export(include: (entry: { own: boolean }) => boolean): NostrEvent[] {
    return Array.from(this.entries.values()).filter(entry => include(entry) && !isEphemeralKind(entry.event.kind))
      .map(entry => JSON.parse(entry.event.json) as NostrEvent);
  }

  private isDeleted(event: NostrEvent | StoredEvent, address: string | null): boolean {
    if (this.deletions.size === 0 || event.kind === 5) return false;
    return this.deletions.has(`${event.id}:${event.pubkey}`)
      || (address !== null && (this.deletions.get(address) ?? -1) >= event.created_at);
  }

  private isSuperseded(event: NostrEvent | StoredEvent, address: string | null): boolean {
    const current = address !== null && this.latest.get(address);
    return current ? compareEvents(current, event) < 0 : false;
  }

  private deletionKeys(event: StoredEvent): Array<[string, number]> {
    return deletionTargets(event).map(target => target.id
      ? [`${target.id}:${target.pubkey}`, target.until]
      : [`${target.kind}:${target.pubkey}:${target.identifier}`, target.until]);
  }

  private evict(now: number, retainSince: number): void {
    const expiry = Math.min(now - RECENT_TTL_MS, retainSince);
    for (const [id, { event, addedAt, hash }] of this.entries) {
      const full = this.entries.size >= RECENT_MAX_EVENTS || this.bytes >= RECENT_MAX_BYTES;
      if (!full && addedAt >= expiry) break;
      if (addedAt >= expiry) this.completeSince = Math.max(this.completeSince, addedAt + 30000);
      this.entries.delete(id);
      this.bytes -= event.json.length;
      if (hash && this.hashes.get(hash) === id) this.hashes.delete(hash);
      const address = eventAddress(event);
      if (address && this.latest.get(address) === event) this.latest.delete(address);
      if (event.kind === 5) {
        for (const [key, until] of this.deletionKeys(event)) {
          if (this.deletions.get(key) === until) this.deletions.delete(key);
        }
      }
    }
  }
}

class QueryService {
  private readonly snapshots = new Map<string, { outcome: QueryOutcome; startedAt: number; bytes: number }>();
  private readonly active = new Map<string, Promise<QueryOutcome>>();
  private readonly batcher: Batcher<QueryFilter[], QueryOutcome>;
  private bytes = 0;
  archives: QueryOutcome['archives'] = [];

  constructor(private readonly env: Env, private readonly recents: RecentEvents) {
    this.batcher = new Batcher(5, 8, 1000, requests => queryDatabase(requests, this.env).catch(async error => {
      if (!/no such (table|column|index)/i.test(String(error))) throw error;
      await ensureDatabase(this.env);
      return queryDatabase(requests, this.env);
    }));
  }

  async query(filters: QueryFilter[]): Promise<StoredEvent[]> {
    const { events } = await this.snapshot(filters);
    const merged = filters.map((filter, i) => this.recents.merge(filter, events[i]));
    if (merged.length === 1) return merged[0];
    return Array.from(new Map(merged.flat().map(event => [event.id, event])).values()).sort(compareEvents);
  }

  private snapshot(filters: QueryFilter[]): Promise<QueryOutcome> {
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
    if (active) return active;
    const startedAt = Date.now();
    const request = this.batcher.run(filters).then(outcome => {
      this.archives = outcome.archives;
      const bytes = key.length + outcome.events.flat().reduce((total, event) => total + event.json.length, 200);
      if (bytes <= SNAPSHOT_CACHE_BYTES / 4) this.remember(key, { outcome, startedAt, bytes });
      return outcome;
    }).finally(() => this.active.delete(key));
    this.active.set(key, request);
    return request;
  }

  private remember(key: string, snapshot: { outcome: QueryOutcome; startedAt: number; bytes: number }): void {
    this.snapshots.set(key, snapshot);
    this.bytes += snapshot.bytes;
    for (const oldest of this.snapshots.keys()) {
      if (this.bytes <= SNAPSHOT_CACHE_BYTES) break;
      this.forget(oldest);
    }
  }

  private forget(key: string): void {
    this.bytes -= this.snapshots.get(key)?.bytes ?? 0;
    this.snapshots.delete(key);
  }
}

class Outbox {
  private readonly groups: OutboxGroup[] = [];
  private incoming: Array<{ item: PendingEvent; bytes: number; resolve: () => void; reject: (error: unknown) => void }> = [];
  private sequence = 0;
  private bytes = 0;
  private committing = false;
  private flushing: Promise<void> | null = null;
  private alarmAt = 0;

  constructor(private readonly storage: DurableObjectStorage, private readonly env: Env) { }

  get oldestPending(): number {
    return this.groups.length > 0 ? Number(this.groups[0].key.slice(4)) / 1000 : Infinity;
  }

  async restore(onEvent: (item: PendingEvent) => void): Promise<void> {
    for (let startAfter: string | undefined; ;) {
      const page: Map<string, string> = await this.storage.list<string>({ prefix: 'out:', limit: 8, startAfter });
      for (const [key, value] of page) {
        const items = JSON.parse(value) as PendingEvent[];
        this.track({ key, count: items.length, bytes: value.length, items });
        this.sequence = Number(key.slice(4));
        items.forEach(onEvent);
        startAfter = key;
      }
      if (page.size < 8) break;
    }
    if (this.groups.length > 0) void this.flush();
  }

  add(item: PendingEvent, bytes: number): Promise<void> {
    if (this.bytes >= OUTBOX_LIMIT_BYTES) return Promise.reject(new RelayBusyError());
    return new Promise((resolve, reject) => {
      this.incoming.push({ item, bytes, resolve, reject });
      if (!this.committing) void this.commit();
    });
  }

  async wake(): Promise<void> {
    if (this.groups.length === 0) return;
    this.alarmAt = Date.now() + OUTBOX_ALARM_MS;
    await this.storage.setAlarm(this.alarmAt);
    await Promise.race([this.flush(), delay(OUTBOX_ALARM_MS / 2)]);
  }

  flush(): Promise<void> {
    return this.flushing ??= this.drain().finally(() => { this.flushing = null; });
  }

  private async commit(): Promise<void> {
    this.committing = true;
    while (this.incoming.length > 0) {
      let count = 0;
      for (let bytes = 0; count < this.incoming.length && count < OUTBOX_GROUP_EVENTS; count++) {
        bytes += this.incoming[count].bytes;
        if (count > 0 && bytes > OUTBOX_GROUP_BYTES) break;
      }
      const entries = this.incoming.splice(0, count);
      try {
        const items = entries.map(entry => entry.item);
        const value = JSON.stringify(items);
        this.sequence = Math.max(this.sequence + 1, Date.now() * 1000);
        const key = `out:${String(this.sequence).padStart(18, '0')}`;
        void this.storage.put(key, value);
        if (this.alarmAt < Date.now()) {
          this.alarmAt = Date.now() + OUTBOX_ALARM_MS;
          void this.storage.setAlarm(this.alarmAt);
        }
        await this.storage.sync();
        this.track({ key, count, bytes: value.length, items });
        entries.forEach(entry => entry.resolve());
        void this.flush();
      } catch (error) {
        entries.forEach(entry => entry.reject(error));
      }
    }
    this.committing = false;
  }

  private track(group: OutboxGroup): void {
    this.bytes += group.bytes;
    if (this.bytes > OUTBOX_MEMORY_BYTES) group.items = undefined;
    this.groups.push(group);
  }

  private async drain(): Promise<void> {
    for (let failures = 0; this.groups.length > 0;) {
      let size = 1;
      for (let events = this.groups[0].count, bytes = this.groups[0].bytes; size < this.groups.length && size < STORAGE_BATCH; size++) {
        events += this.groups[size].count;
        bytes += this.groups[size].bytes;
        if (events > OUTBOX_GROUP_EVENTS || bytes > OUTBOX_GROUP_BYTES) break;
      }
      const groups = this.groups.slice(0, size);
      try {
        const items: PendingEvent[] = [];
        for (const group of groups) {
          items.push(...(group.items ?? JSON.parse(await this.storage.get<string>(group.key) ?? '[]')));
        }
        if (failures < 4) {
          await storeEvents(items, this.env);
        } else {
          await this.storeIndividually(items);
        }
        await this.storage.delete(groups.map(group => group.key));
        this.groups.splice(0, size);
        this.bytes -= groups.reduce((total, group) => total + group.bytes, 0);
        failures = 0;
      } catch (error) {
        failures++;
        console.error(`Flushing ${groups.length} event groups failed (attempt ${failures}):`, error);
        if (/no such (table|column|index)/i.test(String(error))) await ensureDatabase(this.env).catch(() => undefined);
        await delay(Math.min(30000, 250 * 2 ** failures) * (0.5 + Math.random() / 2));
      }
    }
  }

  private async storeIndividually(items: PendingEvent[]): Promise<void> {
    for (const item of items) {
      try {
        await storeEvents([item], this.env);
      } catch (error) {
        if (!/constraint|too big|malformed|mismatch/i.test(String(error))) throw error;
        console.error(`Dropping event ${item.event.id} that the database cannot store:`, error);
      }
    }
  }
}

class EventArchive {
  private ready = false;

  constructor(private readonly storage: DurableObjectStorage) { }

  handle(action: string, body: any): unknown {
    const sql = this.storage.sql;
    if (!this.ready) {
      this.storage.transactionSync(() => ARCHIVE_SCHEMA.forEach(statement => sql.exec(statement)));
      this.ready = true;
    }
    switch (action) {
      case 'append': return this.append(sql, body);
      case 'query': return this.query(sql, body.filter, body.maxBytes);
      case 'delete': return this.delete(sql, body);
      case 'exists': return sql.exec('SELECT id FROM events WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(body)).toArray().map(row => row.id);
      default: throw new Error(`Unknown archive action ${action}`);
    }
  }

  private append(sql: SqlStorage, rows: EventRow[]): { bytes: number } {
    this.storage.transactionSync(() => {
      for (const row of rows) {
        const inserted = sql.exec(
          'INSERT OR IGNORE INTO events (id, pubkey, created_at, kind, tags, content, sig) VALUES (?, ?, ?, ?, ?, ?, ?)',
          row.id, row.pubkey, row.created_at, row.kind, row.tags, row.content, row.sig
        );
        if (inserted.rowsWritten === 0) continue;
        sql.exec(
          `INSERT OR IGNORE INTO event_tags_cache_multi (event_id, pubkey, kind, created_at, tag_type, tag_value)
          SELECT ?, ?, ?, ?, value->>0, value->>1 FROM json_each(?)
          WHERE value->>0 IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u') AND LENGTH(value->>1) <= 1024`,
          row.id, row.pubkey, row.kind, row.created_at, row.tags
        );
        sql.exec(
          `INSERT INTO tags (event_id, tag_name, tag_value) SELECT ?, value->>0, value->>1 FROM json_each(?)
          WHERE LENGTH(value->>0) = 1 AND value->>0 NOT IN ('p', 'e', 'a', 't', 'd', 'r', 'L', 's', 'u') AND LENGTH(value->>1) <= 1024`,
          row.id, row.tags
        );
      }
    });
    return { bytes: sql.databaseSize };
  }

  private query(sql: SqlStorage, filter: QueryFilter, maxBytes: number): unknown[] {
    const query = buildQuery(filter, maxBytes);
    return sql.exec(query.sql, ...query.params).toArray();
  }

  private delete(sql: SqlStorage, targets: Array<[string, string]>): { deleted: number } {
    return this.storage.transactionSync(() => {
      const ids = JSON.stringify(sql.exec(
        'SELECT e.id AS id FROM json_each(?) t CROSS JOIN events e WHERE e.id = t.value->>0 AND e.pubkey = t.value->>1',
        JSON.stringify(targets)
      ).toArray().map(row => row.id));
      for (const [table, column] of [['tags', 'event_id'], ['event_tags_cache_multi', 'event_id'], ['events', 'id']]) {
        sql.exec(`DELETE FROM ${table} WHERE ${column} IN (SELECT value FROM json_each(?))`, ids);
      }
      return { deleted: JSON.parse(ids).length };
    });
  }
}

const REJECTIONS: Record<Exclude<SaveStatus, 'new'>, [boolean, string]> = {
  duplicate: [true, 'duplicate: already have this event'],
  deleted: [false, 'blocked: this event was deleted by its author'],
  superseded: [false, 'duplicate: a newer version of this event already exists'],
  repeated: [false, 'duplicate: content already exists']
};

export class RelayWebSocket implements DurableObject {
  private readonly sessions = new Map<WebSocket, WebSocketSession>();
  private readonly connectionsByIp = new Map<string, number>();
  private readonly messageLimiters = new Map<string, RateLimiter>();
  private readonly pubkeyLimiters = new Map<string, RateLimiter>();
  private readonly payments = new Map<string, { paid: boolean; expires: number }>();
  private readonly accepting = new Map<string, Promise<[boolean, string]>>();
  private readonly live = new LiveIndex();
  private readonly recents = new RecentEvents();
  private readonly queries: QueryService;
  private readonly outbox: Outbox;
  private readonly archive: EventArchive;
  private readonly eventChecks: Batcher<PendingEvent, SaveStatus>;
  private readonly paymentChecks: Batcher<string, boolean>;
  private readonly links = new Map<string, PeerLink>();
  private readonly children = new Set<string>();
  private readonly unsaved = new Set<LiveSubscription>();
  private filterValues = 0;
  private saveTimer = false;
  private name = '';
  private announced = false;
  private announcing: Promise<void> | null = null;

  constructor(private readonly state: DurableObjectState, private readonly env: Env) {
    this.queries = new QueryService(env, this.recents);
    this.outbox = new Outbox(state.storage, env);
    this.archive = new EventArchive(state.storage);
    this.eventChecks = new Batcher(2, 100, 5000, async items => {
      const statuses = await checkEvents(items, env);
      return items.map(item => statuses.get(item.event.id) ?? 'new');
    });
    this.paymentChecks = new Batcher(1, 500, 5000, async pubkeys => {
      const paid = await hasPaidForRelay(pubkeys, env);
      return pubkeys.map(pubkey => paid.has(pubkey));
    });
    state.blockConcurrencyWhile(() => this.restore());
  }

  private async restore(): Promise<void> {
    const sessions = new Map<string, WebSocketSession>();
    for (const webSocket of this.state.getWebSockets()) {
      const attachment = webSocket.deserializeAttachment() as SessionAttachment | null;
      if (!attachment?.id || !attachment.pubkeys) {
        webSocket.close(1012, 'Service restart');
        continue;
      }
      sessions.set(attachment.id, this.openSession(webSocket, attachment));
    }
    this.announced = sessions.size > 0;

    const storage = this.state.storage;
    this.name = await storage.get<string>('name') ?? '';
    for (const key of (await storage.list({ prefix: 'child:' })).keys()) this.children.add(key.slice(6));

    const orphans = Array.from((await storage.list({ prefix: 'subs:' })).keys());
    for (let startAfter: string | undefined; ;) {
      const page: Map<string, QueryFilter[]> = await storage.list<QueryFilter[]>({ prefix: 'sub:', limit: 100, startAfter });
      for (const [key, filters] of page) {
        startAfter = key;
        const session = sessions.get(key.slice(4, 40));
        if (session) {
          this.subscribe(session, key.slice(41), filters);
        } else {
          orphans.push(key);
        }
      }
      if (page.size < 100) break;
    }
    await this.deleteKeys(orphans);
    await this.outbox.restore(({ event, hash }) => this.recents.add(StoredEvent.from(event), true, hash));
  }

  async alarm(): Promise<void> {
    await this.outbox.wake();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const [, scope, action] = url.pathname.split('/');
    switch (scope) {
      case 'connect':
        return this.openConnection(request, url);
      case 'peer':
        return this.handlePeer(action, await request.json());
      case 'archive':
        try {
          return Response.json(this.archive.handle(action, await request.json()));
        } catch (error) {
          console.error(`Archive ${action} failed:`, error);
          return new Response(null, { status: /sql is not|SQL is not enabled|not configured/i.test(String(error)) ? 501 : 500 });
        }
      default:
        return new Response('Not found', { status: 404 });
    }
  }

  private openConnection(request: Request, url: URL): Response {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }
    if (this.sessions.size >= MAX_CONNECTIONS_PER_SHARD || this.filterValues >= MAX_FILTER_VALUES_PER_SHARD) {
      return new Response('Shard is full', { status: 503 });
    }
    const ip = this.normalizeIp(request.headers.get('CF-Connecting-IP') ?? '');
    if (ip && (this.connectionsByIp.get(ip) ?? 0) >= MAX_CONNECTIONS_PER_IP) {
      return new Response('Too many connections', { status: 429 });
    }

    const name = url.searchParams.get('name') ?? '';
    if (this.name !== name) {
      this.name = name;
      void this.state.storage.put('name', name);
    }

    const [client, server] = Object.values(new WebSocketPair());
    const session = this.openSession(server, {
      id: crypto.randomUUID(),
      ip,
      host: url.searchParams.get('host') ?? '',
      challenge: AUTH_REQUIRED ? this.createChallenge() : undefined,
      pubkeys: []
    });
    this.state.acceptWebSocket(server);
    this.saveSession(session);
    if (session.challenge) this.send(server, ['AUTH', session.challenge]);
    if (!this.announced) this.announce();
    ensureDatabase(this.env).catch(error => console.error('Database initialization failed:', error));
    return new Response(null, { status: 101, webSocket: client });
  }

  // WebSocket Hibernation API handler methods
  async webSocketMessage(webSocket: WebSocket, message: ArrayBuffer | string): Promise<void> {
    const session = this.findSession(webSocket);
    if (!session) return webSocket.close(1011, 'Session not found');

    if (!this.takeToken(this.messageLimiters, session.ip || session.id, MESSAGE_RATE_LIMIT)) {
      if (session.violations % 20 === 0) this.notice(session, 'rate-limited: too many messages');
      return this.recordViolation(session);
    }
    const size = typeof message === 'string' ? encoder.encode(message).byteLength : message.byteLength;
    if (size > LIMITS.messageLength) {
      this.notice(session, `invalid: message is too large (max ${LIMITS.messageLength} bytes)`);
      return this.recordViolation(session);
    }

    let data: unknown;
    try {
      data = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message));
    } catch {
      this.notice(session, 'invalid: message is not valid JSON');
      return this.recordViolation(session);
    }
    if (!Array.isArray(data)) {
      this.notice(session, 'invalid: message must be a JSON array');
      return this.recordViolation(session);
    }

    switch (data[0]) {
      case 'EVENT':
        return this.handleEvent(session, data[1], size);
      case 'REQ':
        return this.handleReq(session, data[1], data.slice(2));
      case 'CLOSE':
        this.unsubscribe(session, String(data[1]));
        return;
      case 'AUTH': {
        const authentication = this.handleAuth(session, data[1]);
        session.authenticating = authentication;
        await authentication;
        if (session.authenticating === authentication) session.authenticating = undefined;
        return;
      }
      case 'COUNT':
        return this.send(session.webSocket, ['CLOSED', String(data[1]).slice(0, LIMITS.subscriptionIdLength), 'unsupported: COUNT is not supported']);
      default:
        this.notice(session, 'invalid: unknown message type');
        return this.recordViolation(session);
    }
  }

  async webSocketClose(webSocket: WebSocket, code: number): Promise<void> {
    await this.closeSession(webSocket);
    try {
      const reserved = code < 1000 || code > 4999 || (code >= 1004 && code <= 1006) || (code > 1014 && code < 3000);
      webSocket.close(reserved ? 1000 : code);
    } catch { }
  }

  async webSocketError(webSocket: WebSocket): Promise<void> {
    await this.closeSession(webSocket);
  }

  private async handleEvent(session: WebSocketSession, value: unknown, size: number): Promise<void> {
    const event = parseEvent(value);
    if (typeof event === 'string') {
      const id = (value as NostrEvent | undefined)?.id;
      this.send(session.webSocket, ['OK', typeof id === 'string' ? id.slice(0, 64) : '', false, event]);
      return this.recordViolation(session);
    }
    if (session.authenticating) await session.authenticating;
    const pending = this.accepting.get(event.id);
    const result = pending ? await pending : await this.acceptEvent(session, event, size);
    const [accepted, reason] = pending && result[0] ? REJECTIONS.duplicate : result;
    this.send(session.webSocket, ['OK', event.id, accepted, reason]);
  }

  private async acceptEvent(session: WebSocketSession, event: NostrEvent, size: number): Promise<[boolean, string]> {
    const refusal = this.checkPolicy(session, event);
    if (refusal) return [false, refusal];
    const recent = this.recents.status(event);
    if (recent !== 'new') return REJECTIONS[recent];
    try {
      if (!(await this.hasPublishingRights(session, event))) {
        return [false, `blocked: payment required. Visit https://${session.host} to pay for relay access.`];
      }
      if (!(await verifyEvent(event))) {
        this.recordViolation(session);
        return [false, 'invalid: event id or signature is incorrect'];
      }
      if (!excludedRateLimitKinds.has(event.kind) && !this.takeToken(this.pubkeyLimiters, event.pubkey, PUBKEY_RATE_LIMIT)) {
        return [false, 'rate-limited: slow down there chief'];
      }
      const pending = this.accepting.get(event.id);
      if (pending) return (await pending)[0] ? REJECTIONS.duplicate : pending;
      const publication = this.publishEvent(event, size).finally(() => this.accepting.delete(event.id));
      this.accepting.set(event.id, publication);
      return await publication;
    } catch (error) {
      if (error instanceof RelayBusyError) return [false, 'error: relay is busy, try again shortly'];
      console.error(`Publishing event ${event.id} failed:`, error);
      return [false, 'error: could not process the event, try again shortly'];
    }
  }

  private checkPolicy(session: WebSocketSession, event: NostrEvent): string | null {
    const now = unixTime();
    const giftWrap = event.kind === 1059;
    if (event.kind === 22242) return 'invalid: kind 22242 events are for authentication only';
    if (AUTH_REQUIRED) {
      if (session.authenticatedPubkeys.size === 0) return 'auth-required: authenticate to publish events';
      if (!giftWrap && !session.authenticatedPubkeys.has(event.pubkey)) return 'restricted: event pubkey does not match authenticated pubkey';
    }
    if (event.tags.some(tag => tag[0] === '-') && !session.authenticatedPubkeys.has(event.pubkey)) {
      if (!session.challenge) {
        session.challenge = this.createChallenge();
        this.saveSession(session);
        this.send(session.webSocket, ['AUTH', session.challenge]);
      }
      return 'auth-required: this event may only be published by its author';
    }
    if (event.created_at > now + LIMITS.futureSeconds) return 'invalid: created_at is too far in the future';
    const expiration = getExpiration(event.tags);
    if (expiration !== null && expiration <= now) return 'invalid: event has expired';
    if (!giftWrap && !isPubkeyAllowed(event.pubkey)) return 'blocked: pubkey not allowed';
    if (!isEventKindAllowed(event.kind)) return `blocked: event kind ${event.kind} not allowed`;
    const tag = event.tags.find(([name]) => name !== undefined && !isTagAllowed(name));
    if (tag) return `blocked: tag '${tag[0].slice(0, 64)}' not allowed`;
    if (containsBlockedContent(event)) return 'blocked: content contains blocked phrases';
    if (countLeadingZeroBits(event.id) < LIMITS.powDifficulty) return `pow: difficulty ${LIMITS.powDifficulty} is required`;
    return null;
  }

  private async hasPublishingRights(session: WebSocketSession, event: NostrEvent): Promise<boolean> {
    if (!PAY_TO_RELAY_ENABLED) return true;
    if (event.kind !== 1059) return this.hasPaid([event.pubkey]);
    const recipients = event.tags.filter(tag => tag[0] === 'p' && /^[0-9a-f]{64}$/.test(tag[1] ?? '')).map(tag => tag[1]);
    return this.hasPaid([...session.authenticatedPubkeys, ...recipients.slice(0, 10)]);
  }

  private async hasPaid(pubkeys: string[]): Promise<boolean> {
    const now = Date.now();
    const unknown: string[] = [];
    for (const pubkey of pubkeys) {
      const cached = this.payments.get(pubkey);
      if (!cached || cached.expires <= now) {
        unknown.push(pubkey);
      } else if (cached.paid) {
        return true;
      }
    }
    const results = await Promise.all(unknown.map(pubkey => this.paymentChecks.run(pubkey)));
    if (this.payments.size > 50000) this.payments.clear();
    unknown.forEach((pubkey, i) => this.payments.set(pubkey, { paid: results[i], expires: now + (results[i] ? 600000 : 10000) }));
    return results.includes(true);
  }

  private async publishEvent(event: NostrEvent, size: number): Promise<[boolean, string]> {
    if (!(await hasValidNip05(event, this.env))) return [false, 'blocked: a valid NIP-05 identifier is required'];

    const stored = StoredEvent.from(event);
    if (isEphemeralKind(event.kind)) {
      this.distribute(stored, event, this.name);
      return [true, ''];
    }

    const item: PendingEvent = { event, hash: await hashContent(event) };
    const status = this.recents.status(event, item.hash);
    if (status !== 'new') return REJECTIONS[status];
    const known = await this.checkStored(item);
    if (known !== 'new') return REJECTIONS[known];

    await this.outbox.add(item, size);
    this.distribute(stored, event, this.name, item.hash);
    return [true, ''];
  }

  private async checkStored(item: PendingEvent): Promise<SaveStatus> {
    try {
      const status = await this.eventChecks.run(item);
      if (status !== 'new') return status;
      const { id, created_at } = item.event;
      const shards = this.queries.archives.filter(shard => created_at >= shard.min && created_at <= shard.max);
      const archived = await Promise.all(shards.map(shard => callArchive<string[]>(shard.name, 'exists', [id], this.env)));
      return archived.some(ids => ids.length > 0) ? 'duplicate' : 'new';
    } catch (error) {
      console.error('Checking stored events failed:', error);
      return 'new';
    }
  }

  private async handleReq(session: WebSocketSession, id: unknown, values: unknown[]): Promise<void> {
    if (typeof id !== 'string' || id.length === 0 || id.length > LIMITS.subscriptionIdLength) {
      return this.notice(session, `invalid: subscription ID must be a string of 1 to ${LIMITS.subscriptionIdLength} characters`);
    }
    const refuse = (reason: string) => {
      this.unsubscribe(session, id);
      this.send(session.webSocket, ['CLOSED', id, reason]);
    };
    if (session.authenticating) await session.authenticating;
    if (AUTH_REQUIRED && session.authenticatedPubkeys.size === 0) return refuse('auth-required: authentication required to subscribe');
    if (!session.reqRateLimiter.removeToken()) return refuse('rate-limited: slow down there chief');

    const filters = parseFilters(values);
    if (typeof filters === 'string') return refuse(filters);
    const blocked = filters.flatMap(filter => filter.kinds?.filter(kind => !isEventKindAllowed(kind)) ?? []);
    if (blocked.length > 0) return refuse(`blocked: kinds ${blocked.slice(0, 10).join(', ')} not allowed`);
    if (AUTH_REQUIRED) {
      for (const filter of filters) {
        if (!filter.authors && filter.kinds?.every(kind => PROTECTED_READ_KINDS.has(kind)) && !filter.tags.some(([name]) => name === 'p')) {
          filter.tags.push(['p', Array.from(session.authenticatedPubkeys).sort()]);
        }
      }
    }

    this.unsubscribe(session, id);
    const weight = filters.reduce((total, filter) => total + countFilterValues(filter), 0);
    if (weight > LIMITS.filterValuesPerRequest) return refuse(`invalid: too many filter values (max ${LIMITS.filterValuesPerRequest})`);
    if (session.subscriptions.size >= LIMITS.subscriptions) return refuse(`rate-limited: too many subscriptions (max ${LIMITS.subscriptions})`);
    if (session.filterValues + weight > LIMITS.filterValuesPerSession) return refuse('rate-limited: too many filter values across subscriptions');

    const subscription = this.subscribe(session, id, filters);
    subscription.unsaved = JSON.stringify(filters);
    subscription.sentWhileLoading = new Set();
    this.unsaved.add(subscription);
    this.scheduleSave();

    try {
      if (this.announcing) await this.announcing;
      const queryable = filters.filter(filter => filter.limit > 0);
      const events = queryable.length > 0 ? await this.queries.query(queryable) : [];
      if (session.subscriptions.get(id) !== subscription) return;
      for (const event of events) {
        if (subscription.sentWhileLoading.has(event.id) || !this.canRead(session, event)) continue;
        this.sendText(session.webSocket, subscription.frame + event.json + ']');
      }
      subscription.sentWhileLoading = undefined;
      this.send(session.webSocket, ['EOSE', id]);
    } catch (error) {
      if (!(error instanceof RelayBusyError)) console.error('Query failed:', error);
      if (session.subscriptions.get(id) !== subscription) return;
      refuse(error instanceof RelayBusyError ? 'error: relay is busy, try again shortly' : 'error: could not complete the query, try again shortly');
    }
  }

  // NIP-42: Handle AUTH message from client
  private async handleAuth(session: WebSocketSession, value: unknown): Promise<void> {
    const event = parseEvent(value);
    const reason = typeof event === 'string' ? event : await this.checkAuthentication(session, event);
    const id = typeof event === 'string' ? '' : event.id;
    if (typeof event === 'string' || reason) {
      this.send(session.webSocket, ['OK', id, false, reason]);
      return this.recordViolation(session);
    }
    session.authenticatedPubkeys.add(event.pubkey);
    this.saveSession(session);
    this.send(session.webSocket, ['OK', id, true, '']);
    if (PAY_TO_RELAY_ENABLED) this.hasPaid([event.pubkey]).catch(() => undefined);
  }

  private async checkAuthentication(session: WebSocketSession, event: NostrEvent): Promise<string> {
    const tagValue = (name: string) => event.tags.find(tag => tag[0] === name)?.[1];
    if (event.kind !== 22242) return 'invalid: auth event must be kind 22242';
    if (Math.abs(unixTime() - event.created_at) > AUTH_TIMEOUT_MS / 1000) return 'invalid: auth event created_at is too far from current time';
    if (!session.challenge || tagValue('challenge') !== session.challenge) return 'invalid: challenge mismatch';
    if (session.authenticatedPubkeys.size >= LIMITS.authenticatedPubkeys) return 'restricted: too many authenticated pubkeys';
    try {
      const expected = session.host.toLowerCase().replace(/:\d+$/, '');
      if (new URL(tagValue('relay') ?? '').hostname.toLowerCase() !== expected) return `invalid: relay URL mismatch (expected ${expected})`;
    } catch {
      return 'invalid: missing or malformed relay tag';
    }
    return await verifyEvent(event) ? '' : 'invalid: event id or signature is incorrect';
  }

  private distribute(stored: StoredEvent, event: NostrEvent, source: string, hash?: string): void {
    const own = source === this.name || this.children.has(source);
    if (!this.recents.add(stored, own, hash, this.outbox.oldestPending)) return;
    this.deliver(stored);
    const isPrimary = this.name.endsWith('-primary');
    const region = this.name.split('-')[1]?.toLowerCase() ?? '';
    const peers = isPrimary ? [...this.children] : source === this.name && region ? [shardName(region, 0)] : [];
    if (isPrimary && own) peers.push(...REGIONS.map(name => shardName(name, 0)));
    for (const peer of peers) {
      if (peer !== this.name && peer !== source) this.forward(peer, event);
    }
  }

  private deliver(event: StoredEvent): void {
    for (const subscription of this.live.match(event)) {
      if (!this.canRead(subscription.session, event)) continue;
      subscription.sentWhileLoading?.add(event.id);
      this.sendText(subscription.session.webSocket, subscription.frame + event.json + ']');
    }
  }

  private canRead(session: WebSocketSession, event: StoredEvent): boolean {
    if (!AUTH_REQUIRED || !PROTECTED_READ_KINDS.has(event.kind)) return true;
    return session.authenticatedPubkeys.has(event.pubkey)
      || event.tags.some(tag => tag[0] === 'p' && session.authenticatedPubkeys.has(tag[1]));
  }

  private forward(peer: string, event: NostrEvent): void {
    let link = this.links.get(peer);
    if (!link) this.links.set(peer, link = { events: [], sending: false, idleUntil: 0 });
    if (link.idleUntil > Date.now()) return;
    if (link.events.length >= PEER_QUEUE_LIMIT) link.events.shift();
    link.events.push(event);
    if (!link.sending) void this.drainLink(peer, link);
  }

  private async drainLink(peer: string, link: PeerLink): Promise<void> {
    link.sending = true;
    for (let failures = 0; link.events.length > 0;) {
      let count = 0;
      for (let bytes = 0; count < link.events.length && count < 200 && bytes < OUTBOX_GROUP_BYTES; count++) {
        bytes += link.events[count].content.length + 500;
      }
      const events = link.events.slice(0, count);
      try {
        const { active } = await this.callPeer<{ active: boolean }>(peer, 'broadcast', { source: this.name, events });
        link.events.splice(0, count);
        failures = 0;
        if (!active) {
          link.idleUntil = Date.now() + PEER_IDLE_MS;
          link.events = [];
          if (this.children.delete(peer)) void this.state.storage.delete(`child:${peer}`);
        }
      } catch (error) {
        console.error(`Broadcasting to ${peer} failed:`, error);
        if (++failures >= 3) {
          link.events.splice(0, count);
          failures = 0;
        }
        await delay(250 * 2 ** failures);
      }
    }
    link.sending = false;
  }

  private async callPeer<T>(peer: string, action: string, body: DOBroadcastRequest | { source: string }): Promise<T> {
    const response = await getShard(peer, this.env).fetch(new Request(`https://internal/peer/${action}?name=${peer}`, {
      method: 'POST',
      body: JSON.stringify(body)
    }));
    if (!response.ok) throw new Error(`Peer ${peer} responded with ${response.status}`);
    return await response.json() as T;
  }

  private handlePeer(action: string, body: DOBroadcastRequest): Response {
    if (action === 'hello') {
      const link = this.links.get(body.source);
      if (link) link.idleUntil = 0;
      const isChild = body.source.includes('-overflow-');
      if (isChild && !this.children.has(body.source)) {
        this.children.add(body.source);
        void this.state.storage.put(`child:${body.source}`, true);
        if (!this.name) {
          this.name = shardName(body.source.split('-')[1], 0);
          void this.state.storage.put('name', this.name);
        }
        if (!this.announced) this.announce();
      }
      return Response.json({ events: isChild ? this.recents.all() : this.recents.own() });
    }
    for (const event of body.events) this.distribute(StoredEvent.from(event), event, body.source);
    const active = this.sessions.size > 0 || this.children.size > 0;
    if (!active) this.announced = false;
    return Response.json({ active });
  }

  private announce(): void {
    this.announced = true;
    this.recents.completeSince = Date.now();
    const region = this.name.split('-')[1]?.toLowerCase();
    if (!region) return;
    const peers = this.name.endsWith('-primary')
      ? REGIONS.filter(name => name !== region).map(name => shardName(name, 0))
      : [shardName(region, 0)];
    const greetings = Promise.all(peers.map(async peer => {
      const { events } = await this.callPeer<{ events: NostrEvent[] }>(peer, 'hello', { source: this.name });
      for (const event of events) this.distribute(StoredEvent.from(event), event, peer);
    })).catch(error => {
      this.announced = false;
      console.error('Announcing this shard failed:', error);
    });
    const announcing = Promise.race([greetings.then(() => undefined), delay(1500)]).finally(() => {
      if (this.announcing === announcing) this.announcing = null;
    });
    this.announcing = announcing;
  }

  private openSession(webSocket: WebSocket, attachment: SessionAttachment): WebSocketSession {
    const session: WebSocketSession = {
      id: attachment.id,
      webSocket,
      ip: attachment.ip,
      host: attachment.host,
      challenge: attachment.challenge,
      authenticatedPubkeys: new Set(attachment.pubkeys),
      subscriptions: new Map(),
      filterValues: 0,
      violations: 0,
      reqRateLimiter: new RateLimiter(REQ_RATE_LIMIT.rate, REQ_RATE_LIMIT.capacity)
    };
    this.sessions.set(webSocket, session);
    if (session.ip) this.connectionsByIp.set(session.ip, (this.connectionsByIp.get(session.ip) ?? 0) + 1);
    return session;
  }

  private saveSession(session: WebSocketSession): void {
    session.webSocket.serializeAttachment({
      id: session.id,
      ip: session.ip,
      host: session.host,
      challenge: session.challenge,
      pubkeys: Array.from(session.authenticatedPubkeys)
    } satisfies SessionAttachment);
  }

  private findSession(webSocket: WebSocket): WebSocketSession | undefined {
    const session = this.sessions.get(webSocket);
    if (session) return session;
    const id = (webSocket.deserializeAttachment() as SessionAttachment | null)?.id;
    return Array.from(this.sessions.values()).find(candidate => candidate.id === id);
  }

  private async closeSession(webSocket: WebSocket): Promise<void> {
    const session = this.findSession(webSocket);
    if (!session) return;
    this.sessions.delete(session.webSocket);
    const connections = (this.connectionsByIp.get(session.ip) ?? 1) - 1;
    if (connections > 0) {
      this.connectionsByIp.set(session.ip, connections);
    } else {
      this.connectionsByIp.delete(session.ip);
    }
    const saved = Array.from(session.subscriptions.keys()).map(id => this.unsubscribe(session, id, false)).filter(key => key !== null);
    await this.deleteKeys(saved);
  }

  private subscribe(session: WebSocketSession, id: string, filters: QueryFilter[]): LiveSubscription {
    const weight = filters.reduce((total, filter) => total + countFilterValues(filter), 0);
    const subscription: LiveSubscription = { id, session, frame: `["EVENT",${JSON.stringify(id)},`, filters: [], weight, matchedAt: 0 };
    this.live.add(subscription, filters);
    session.subscriptions.set(id, subscription);
    session.filterValues += weight;
    this.filterValues += weight;
    return subscription;
  }

  private unsubscribe(session: WebSocketSession, id: string, remove = true): string | null {
    const subscription = session.subscriptions.get(id);
    if (!subscription) return null;
    session.subscriptions.delete(id);
    session.filterValues -= subscription.weight;
    this.filterValues -= subscription.weight;
    this.live.remove(subscription);
    if (this.unsaved.delete(subscription)) return null;
    const key = this.subscriptionKey(subscription);
    if (remove) void this.state.storage.delete(key);
    return key;
  }

  private subscriptionKey(subscription: LiveSubscription): string {
    return `sub:${subscription.session.id}:${subscription.id}`;
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = true;
    setTimeout(() => {
      this.saveTimer = false;
      for (const subscription of this.unsaved) {
        void this.state.storage.put(this.subscriptionKey(subscription), JSON.parse(subscription.unsaved!));
        subscription.unsaved = undefined;
      }
      this.unsaved.clear();
    }, SAVE_DELAY_MS);
  }

  private async deleteKeys(keys: string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += STORAGE_BATCH) {
      await this.state.storage.delete(keys.slice(i, i + STORAGE_BATCH));
    }
  }

  private takeToken(limiters: Map<string, RateLimiter>, key: string, limit: RateLimiterConfig): boolean {
    let limiter = limiters.get(key);
    if (!limiter) {
      if (limiters.size >= 20000) {
        for (const [other, candidate] of limiters) {
          if (candidate.isIdle()) limiters.delete(other);
        }
      }
      limiters.set(key, limiter = new RateLimiter(limit.rate, limit.capacity));
    }
    return limiter.removeToken();
  }

  private recordViolation(session: WebSocketSession): void {
    if (++session.violations < MAX_VIOLATIONS) return;
    session.webSocket.close(1008, 'Too many invalid or excessive messages');
    void this.closeSession(session.webSocket);
  }

  private normalizeIp(ip: string): string {
    if (!ip.includes(':')) return ip;
    const [head, tail] = ip.toLowerCase().split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
    return groups.slice(0, 4).join(':');
  }

  // NIP-42: Generate a cryptographically secure challenge string
  private createChallenge(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  private notice(session: WebSocketSession, message: string): void {
    this.send(session.webSocket, ['NOTICE', message]);
  }

  private send(webSocket: WebSocket, message: unknown[]): void {
    this.sendText(webSocket, JSON.stringify(message));
  }

  private sendText(webSocket: WebSocket, text: string): void {
    try {
      webSocket.send(text);
    } catch { }
  }
}
