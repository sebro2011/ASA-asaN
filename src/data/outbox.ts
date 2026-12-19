/**
 * Durable, account-scoped outbox for cloud writes.
 *
 * Mutations are persisted here before a repository sends them to Supabase. If
 * the request fails because the network is unavailable, the sync engine replays
 * them after reconnect/sign-in. Entries are scoped to their owning account so
 * signing into a different account on the same device can never flush them.
 *
 * Key facts:
 *   * one entry per (owner, table, id); repeated writes coalesce;
 *   * inserts/upserts carry client-generated ids, so replay is idempotent;
 *   * updates remain patches (they do not replace untouched cloud fields);
 *   * the queue is capped and never reports persistence when storage writes fail.
 */
import { isSyncTable, type SyncTable } from './types.ts';

export type OutboxOperation = 'upsert' | 'insert' | 'update' | 'delete';

export interface OutboxEntry {
  /** `${ownerId}:${table}:${id}` — the account-scoped dedupe key. */
  key: string;
  ownerId: string;
  table: SyncTable;
  id: string;
  operation: OutboxOperation;
  payload: Record<string, unknown> | null;
  /** `updated_at` of the row this edit was based on (null for a new row). */
  baseUpdatedAt: string | null;
  createdAt: string;
  attempts: number;
  lastError: string | null;
  deadLettered: boolean;
}

export interface StorageLike {
  /** False when this is process-lifetime fallback memory, not restart-safe storage. */
  persistent?: boolean;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const OUTBOX_KEY = 'nova_sync_outbox_v1';
export const OUTBOX_CHANGED_EVENT = 'nova-sync-outbox-changed';
export const OUTBOX_CAP = 400;
export const MAX_ATTEMPTS = 5;

export function outboxKey(ownerId: string, table: SyncTable, id: string): string {
  return `${ownerId}:${table}:${id}`;
}

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    persistent: false,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

/** localStorage when available, otherwise explicitly non-durable process memory. */
export function defaultStorage(): StorageLike {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = 'nova_probe';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return {
        persistent: true,
        getItem: (key) => window.localStorage.getItem(key),
        setItem: (key, value) => window.localStorage.setItem(key, value),
        removeItem: (key) => window.localStorage.removeItem(key),
      };
    }
  } catch {
    /* storage can be blocked (private mode, quota) — fall through */
  }
  return memoryStorage();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function notifyChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT));
  } catch {
    /* storage state remains authoritative if the DOM event is unavailable */
  }
}

export class Outbox {
  private storage: StorageLike;

  private cap: number;

  constructor(storage: StorageLike = defaultStorage(), cap: number = OUTBOX_CAP) {
    this.storage = storage;
    this.cap = Math.max(1, Math.floor(cap));
  }

  /**
   * Malformed or legacy unowned rows are ignored. Older entries with a
   * `user_id` in their payload are safely attributed to that owner.
   */
  list(ownerId?: string): OutboxEntry[] {
    let raw: string | null;
    try {
      raw = this.storage.getItem(OUTBOX_KEY);
    } catch {
      return [];
    }
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const entries: OutboxEntry[] = [];
      for (const candidate of parsed) {
        if (!isRecord(candidate) || typeof candidate.id !== 'string' || !candidate.id) continue;
        if (typeof candidate.table !== 'string' || !isSyncTable(candidate.table)) continue;
        if (
          candidate.operation !== 'upsert' &&
          candidate.operation !== 'insert' &&
          candidate.operation !== 'update' &&
          candidate.operation !== 'delete'
        ) continue;
        const payload = isRecord(candidate.payload) ? candidate.payload : null;
        const payloadOwner =
          candidate.table === 'profiles' && typeof payload?.id === 'string'
            ? payload.id
            : typeof payload?.user_id === 'string'
              ? payload.user_id
              : '';
        const inferredOwner =
          typeof candidate.ownerId === 'string' && candidate.ownerId
            ? candidate.ownerId
            : payloadOwner;
        if (!inferredOwner || (ownerId !== undefined && inferredOwner !== ownerId)) continue;
        if (
          (candidate.operation === 'upsert' || candidate.operation === 'insert') &&
          payloadOwner !== inferredOwner
        ) continue;
        // Queued row data is untrusted local storage. Never replay an entry whose
        // owner field contradicts its account scope.
        if (payloadOwner && payloadOwner !== inferredOwner) continue;
        if (candidate.table === 'profiles' && payload?.user_id !== undefined) continue;
        const table = candidate.table;
        const id = candidate.id;
        if (payload?.id !== undefined && payload.id !== id) continue;
        entries.push({
          key: outboxKey(inferredOwner, table, id),
          ownerId: inferredOwner,
          table,
          id,
          operation: candidate.operation,
          payload: candidate.operation === 'delete' ? null : payload,
          baseUpdatedAt: typeof candidate.baseUpdatedAt === 'string' ? candidate.baseUpdatedAt : null,
          createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date(0).toISOString(),
          attempts: Number.isInteger(candidate.attempts) && Number(candidate.attempts) >= 0
            ? Number(candidate.attempts)
            : 0,
          lastError: typeof candidate.lastError === 'string' ? candidate.lastError.slice(0, 240) : null,
          deadLettered: candidate.deadLettered === true,
        });
      }
      return entries;
    } catch {
      return [];
    }
  }

  /** Returns false only when even the quota-recovery write could not be saved. */
  private write(entries: OutboxEntry[]): boolean {
    try {
      this.storage.setItem(OUTBOX_KEY, JSON.stringify(entries));
      return true;
    } catch {
      // Quota exceeded: drop the oldest half rather than lose the newest edits.
      try {
        this.storage.setItem(
          OUTBOX_KEY,
          JSON.stringify(entries.slice(Math.ceil(entries.length / 2))),
        );
        return true;
      } catch {
        return false;
      }
    }
  }

  size(ownerId?: string): number {
    return this.list(ownerId).length;
  }

  pending(ownerId?: string): { upserts: number; updates: number; deletes: number; dead: number } {
    return this.list(ownerId).reduce(
      (acc, entry) => {
        if (entry.deadLettered) acc.dead += 1;
        else if (entry.operation === 'delete') acc.deletes += 1;
        else if (entry.operation === 'update') acc.updates += 1;
        else acc.upserts += 1;
        return acc;
      },
      { upserts: 0, updates: 0, deletes: 0, dead: 0 },
    );
  }

  /**
   * Queue a write. Repeated patches merge; if a patch follows a queued insert,
   * it is merged into that insert instead of losing its required columns.
   */
  enqueue(input: {
    ownerId: string;
    table: SyncTable;
    id: string;
    operation: OutboxOperation;
    payload?: Record<string, unknown> | null;
    baseUpdatedAt?: string | null;
    now?: string;
  }): 'added' | 'replaced' | 'dropped' | 'failed' {
    if (!input.ownerId || !input.id) throw new TypeError('Outbox entries require an owner and row id.');
    if (this.storage.persistent === false) return 'failed';
    const incomingPayload = input.payload ?? null;
    if (input.table === 'profiles' && incomingPayload?.user_id !== undefined) {
      throw new TypeError('Profile outbox rows use id, not user_id, for their owner.');
    }
    const payloadOwner = input.table === 'profiles'
      ? incomingPayload?.id
      : incomingPayload?.user_id;
    if (payloadOwner !== undefined && payloadOwner !== input.ownerId) {
      throw new TypeError('Outbox payload owner does not match the entry owner.');
    }
    if (incomingPayload?.id !== undefined && incomingPayload.id !== input.id) {
      throw new TypeError('Outbox payload id does not match the entry id.');
    }
    if ((input.operation === 'upsert' || input.operation === 'insert') && incomingPayload?.id !== input.id) {
      throw new TypeError(`Outbox ${input.operation}s require the entry id in their payload.`);
    }
    if ((input.operation === 'upsert' || input.operation === 'insert') && payloadOwner !== input.ownerId) {
      throw new TypeError(`Outbox ${input.operation}s require the owning id in their payload.`);
    }

    const key = outboxKey(input.ownerId, input.table, input.id);
    const entries = this.list();
    const existingIndex = entries.findIndex((entry) => entry.key === key);
    const now = input.now ?? new Date().toISOString();

    if (existingIndex >= 0) {
      const existing = entries[existingIndex];
      let operation = input.operation;
      let payload = input.operation === 'delete' ? null : incomingPayload;

      if (input.operation === 'insert' && existing.operation === 'insert') {
        operation = 'insert';
        payload = { ...(existing.payload ?? {}), ...(incomingPayload ?? {}) };
      } else if (input.operation === 'update' && existing.operation === 'upsert') {
        operation = 'upsert';
        payload = { ...(existing.payload ?? {}), ...(incomingPayload ?? {}) };
      } else if (
        input.operation === 'update' && existing.operation === 'update' ||
        input.operation === 'upsert' && existing.operation === 'upsert' ||
        input.operation === 'upsert' && existing.operation === 'update'
      ) {
        operation = input.operation === 'upsert' ? 'upsert' : 'update';
        payload = { ...(existing.payload ?? {}), ...(incomingPayload ?? {}) };
      }

      entries[existingIndex] = {
        ...existing,
        operation,
        payload,
        // Keep the original server version: it is the version the first local
        // edit was based on, including null for a row created offline.
        baseUpdatedAt: existing.baseUpdatedAt,
        attempts: 0,
        lastError: null,
        deadLettered: false,
      };
      if (!this.write(entries)) return 'failed';
      notifyChanged();
      return 'replaced';
    }

    entries.push({
      key,
      ownerId: input.ownerId,
      table: input.table,
      id: input.id,
      operation: input.operation,
      payload: input.operation === 'delete' ? null : incomingPayload,
      baseUpdatedAt: input.baseUpdatedAt ?? null,
      createdAt: now,
      attempts: 0,
      lastError: null,
      deadLettered: false,
    });

    let outcome: 'added' | 'dropped' = 'added';
    if (entries.length > this.cap) {
      const overflow = entries.length - this.cap;
      entries.splice(0, overflow);
      outcome = 'dropped';
    }
    if (!this.write(entries)) return 'failed';
    notifyChanged();
    return outcome;
  }

  /** Oldest pending entries for one owner. Dead letters are retained, not retried. */
  take(ownerId: string, limit = 20): OutboxEntry[] {
    if (!ownerId) return [];
    return this.list(ownerId)
      .filter((entry) => !entry.deadLettered)
      .slice(0, Math.max(0, limit));
  }

  /** Includes dead-lettered entries for account-scoped diagnostics and tests. */
  entriesFor(ownerId: string, table?: SyncTable): OutboxEntry[] {
    if (!ownerId) return [];
    const entries = this.list(ownerId);
    return table ? entries.filter((entry) => entry.table === table) : entries;
  }

  ack(keys: string[]): void {
    const dropping = new Set(keys);
    const entries = this.list();
    const next = entries.filter((entry) => !dropping.has(entry.key));
    if (next.length === entries.length) return;
    if (this.write(next)) notifyChanged();
  }

  fail(key: string, message: string): { attempts: number; deadLettered: boolean } {
    const entries = this.list();
    const entry = entries.find((candidate) => candidate.key === key);
    if (!entry) return { attempts: 0, deadLettered: false };
    entry.attempts += 1;
    entry.lastError = message.slice(0, 240);
    entry.deadLettered = entry.attempts >= MAX_ATTEMPTS;
    if (this.write(entries)) notifyChanged();
    return { attempts: entry.attempts, deadLettered: entry.deadLettered };
  }

  clear(ownerId?: string): boolean {
    if (!ownerId) {
      try {
        this.storage.removeItem(OUTBOX_KEY);
        notifyChanged();
        return true;
      } catch {
        /* storage failures must not escape sign-out/account cleanup */
        return false;
      }
    }
    const entries = this.list().filter((entry) => entry.ownerId !== ownerId);
    const written = this.write(entries);
    if (written) notifyChanged();
    return written;
  }
}
