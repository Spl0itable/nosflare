// Nostr protocol types
export interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

export interface QueryFilter {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  tags: Array<[string, string[]]>;
  since?: number;
  until?: number;
  limit: number;
  cursor?: [number, string];
}

export const isReplaceableKind = (kind: number) => kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000);
export const isEphemeralKind = (kind: number) => kind >= 20000 && kind < 30000;
export const isAddressableKind = (kind: number) => kind >= 30000 && kind < 40000;

export interface RelayInfo {
  name: string;
  description: string;
  pubkey: string;
  contact: string;
  supported_nips: number[];
  software: string;
  version: string;
  icon: string;
  limitation?: {
    payment_required?: boolean;
    restricted_writes?: boolean;
    [key: string]: any;
  };
  payments_url?: string;
  fees?: {
    admission?: Array<{ amount: number; unit: string }>;
    subscription?: Array<{ amount: number; unit: string; period: number }>;
    publication?: Array<{ kinds: number[]; amount: number; unit: string }>;
  };
}

export class StoredEvent {
  readonly json: string;
  private parsedTags?: string[][];
  private expiration?: number | null;

  constructor(
    readonly id: string,
    readonly pubkey: string,
    readonly created_at: number,
    readonly kind: number,
    private readonly rawTags: string,
    content: string,
    sig: string
  ) {
    this.json = `{"id":${JSON.stringify(id)},"pubkey":${JSON.stringify(pubkey)},"created_at":${created_at},"kind":${kind},"tags":${rawTags},"content":${JSON.stringify(content)},"sig":${JSON.stringify(sig)}}`;
  }

  static from(event: NostrEvent): StoredEvent {
    return new StoredEvent(event.id, event.pubkey, event.created_at, event.kind, JSON.stringify(event.tags), event.content, event.sig);
  }

  get tags(): string[][] {
    return this.parsedTags ??= JSON.parse(this.rawTags) as string[][];
  }

  isExpired(now: number): boolean {
    if (this.expiration === undefined) {
      this.expiration = this.rawTags.includes('"expiration"') ? getExpiration(this.tags) : null;
    }
    return this.expiration !== null && this.expiration <= now;
  }
}

export function getExpiration(tags: string[][]): number | null {
  const value = Number(tags.find(tag => tag[0] === 'expiration')?.[1]);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export type SaveStatus = 'new' | 'duplicate' | 'superseded' | 'deleted' | 'repeated';

export interface PendingEvent {
  event: NostrEvent;
  hash?: string;
}

export interface ArchiveShard {
  name: string;
  from: number;
  to: number | null;
  min: number;
  max: number;
  bytes: number;
}

// Worker environment type
export interface Env {
  RELAY_DATABASE: D1Database;
  RELAY_WEBSOCKET: DurableObjectNamespace;
}

// Durable Object types
export interface RateLimiterConfig {
  rate: number;
  capacity: number;
}

export interface EventMatcher {
  ids?: Set<string>;
  authors?: Set<string>;
  kinds?: Set<number>;
  tags: Array<[string, Set<string>]>;
  since?: number;
  until?: number;
}

export interface LiveFilter extends EventMatcher {
  subscription: LiveSubscription;
  buckets: FilterBucket[];
}

export interface FilterBucket {
  owner: Map<string | number, FilterBucket>;
  key: string | number;
  filters: LiveFilter[];
}

export interface LiveSubscription {
  id: string;
  session: WebSocketSession;
  frame: string;
  filters: LiveFilter[];
  weight: number;
  matchedAt: number;
  unsaved?: string;
  sentWhileLoading?: Set<string>;
}

export interface WebSocketSession {
  id: string;
  webSocket: WebSocket;
  ip: string;
  host: string;
  // NIP-42 Authentication
  challenge?: string;
  authenticatedPubkeys: Set<string>;
  subscriptions: Map<string, LiveSubscription>;
  filterValues: number;
  violations: number;
  authenticating?: Promise<void>;
  reqRateLimiter: RateLimiter;
}

export class RateLimiter {
  private tokens: number;
  private lastRefillTime: number;
  private capacity: number;
  private fillRate: number;

  constructor(rate: number, capacity: number) {
    this.tokens = capacity;
    this.lastRefillTime = Date.now();
    this.capacity = capacity;
    this.fillRate = rate;
  }

  removeToken(): boolean {
    this.refill();
    if (this.tokens < 1) {
      return false;
    }
    this.tokens -= 1;
    return true;
  }

  isIdle(): boolean {
    this.refill();
    return this.tokens >= this.capacity;
  }

  private refill(): void {
    const now = Date.now();
    this.tokens = Math.min(this.capacity, this.tokens + (now - this.lastRefillTime) * this.fillRate);
    this.lastRefillTime = now;
  }
}

// NIP-05 response type
export interface Nip05Response {
  names: Record<string, string>;
  relays?: Record<string, string[]>;
}

// WebSocket message types for Nostr protocol
export type NostrMessage =
  | ["EVENT", string, NostrEvent]
  | ["EOSE", string]
  | ["OK", string, boolean, string]
  | ["NOTICE", string]
  | ["REQ", string, ...object[]]
  | ["CLOSE", string]
  | ["CLOSED", string, string]
  | ["AUTH", string]           // Relay sends challenge string
  | ["AUTH", NostrEvent];      // Client sends signed auth event (kind 22242)

// WebSocket event types for Cloudflare Workers
export interface WebSocketEventMap {
  "close": CloseEvent;
  "error": Event;
  "message": MessageEvent;
  "open": Event;
}

export interface DOBroadcastRequest {
  source: string;
  events: NostrEvent[];
}

// Durable Object interface with hibernation support
export interface DurableObject {
  fetch(request: Request): Promise<Response>;
  // WebSocket hibernation handlers (optional)
  webSocketMessage?(ws: WebSocket, message: string | ArrayBuffer): void | Promise<void>;
  webSocketClose?(ws: WebSocket, code: number, reason: string, wasClean: boolean): void | Promise<void>;
  webSocketError?(ws: WebSocket, error: any): void | Promise<void>;
}

// Durable Object stub with location hint support
export interface DurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

// Extended Durable Object namespace with location hints
export interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId, options?: { locationHint?: string }): DurableObjectStub;
}

export interface DurableObjectId {
  toString(): string;
  equals(other: DurableObjectId): boolean;
}

// Extended DurableObjectState with hibernation support
export interface DurableObjectState {
  storage: DurableObjectStorage;
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
  // WebSocket hibernation methods
  acceptWebSocket(ws: WebSocket): void;
  getWebSockets(): WebSocket[];
}

export interface DurableObjectStorage {
  get<T = any>(key: string): Promise<T | undefined>;
  get<T = any>(keys: string[]): Promise<Map<string, T>>;
  put<T = any>(key: string, value: T): Promise<void>;
  put(entries: Record<string, any>): Promise<void>;
  delete(key: string): Promise<boolean>;
  delete(keys: string[]): Promise<number>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
  getAlarm(): Promise<number | null>;
  deleteAlarm(): Promise<void>;
}

// Extended WebSocket interface with hibernation attachment methods
declare global {
  interface WebSocket {
    serializeAttachment(value: any): void;
    deserializeAttachment(): any;
  }
}