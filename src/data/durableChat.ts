/** Account-scoped, write-ahead chat storage. Supabase remains the RLS boundary.
 * Pending rows live in the outbox before any network request; cached cloud rows
 * make a signed-in workspace readable offline. Guest storage is never merged.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { Outbox, OUTBOX_CAP, defaultStorage, type StorageLike } from './outbox';
import { SyncEngine } from './sync';
import { conversationRepo, messageRepo, createSupabaseTransport } from './repositories';
import type { ConversationRow, MessageRow, SyncTable } from './types';

export const CHAT_SYNC_EVENT = 'nova-cloud-chat-sync';
const engines = new WeakMap<SupabaseClient, Map<string, SyncEngine>>();
function notify() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHAT_SYNC_EVENT));
}

/** Do not report volatile fallback memory as a durable browser save. */
function chatStorage(): StorageLike {
  if (typeof window === 'undefined') return defaultStorage();
  try { return window.localStorage; }
  catch {
    return {
      getItem: () => null,
      setItem: () => { throw new Error('Device storage is unavailable.'); },
      removeItem: () => {},
    };
  }
}

export function workspaceOutbox(userId: string, storage: StorageLike = chatStorage()) {
  return new Outbox(storage, OUTBOX_CAP, userId);
}

/** Shared by hooks and AuthProvider so uploads cannot race within this tab. */
export function workspaceSyncEngine(client: SupabaseClient, userId: string, storage: StorageLike = chatStorage()) {
  let accounts = engines.get(client);
  if (!accounts) { accounts = new Map(); engines.set(client, accounts); }
  let engine = accounts.get(userId);
  if (!engine) {
    const transport = createSupabaseTransport(client);
    const checkAccount = async () => {
      const { data, error } = await client.auth.getSession();
      if (error || data.session?.user.id !== userId) throw new Error('Session changed; sign in to sync this account.');
    };
    engine = new SyncEngine({
      outbox: workspaceOutbox(userId, storage),
      transport: {
        async fetchUpdatedAt(table, id) { await checkAccount(); return transport.fetchUpdatedAt(table, id); },
        async upsert(table, row) { await checkAccount(); await transport.upsert(table, row); },
        async remove(table, id) { await checkAccount(); await transport.remove(table, id); },
      },
    });
    accounts.set(userId, engine);
  }
  return engine;
}

type CachedChat = { conversations: ConversationRow[]; messages: MessageRow[] };
export function createDurableChat(client: SupabaseClient, userId: string, storage: StorageLike = chatStorage()) {
  const key = `nova_cloud_chat_v1:${userId}`;
  const outbox = workspaceOutbox(userId, storage);
  const conversations = conversationRepo(client);
  const messages = messageRepo(client);
  const read = (): CachedChat => {
    try {
      const value = JSON.parse(storage.getItem(key) || '{}');
      return {
        conversations: Array.isArray(value.conversations) ? value.conversations.filter((r: ConversationRow) => r.user_id === userId) : [],
        messages: Array.isArray(value.messages) ? value.messages.filter((r: MessageRow) => r.user_id === userId) : [],
      };
    } catch { return { conversations: [], messages: [] }; }
  };
  const cache = (value: CachedChat) => {
    // The outbox, not this bounded read cache, is the source of pending writes.
    try { storage.setItem(key, JSON.stringify({ conversations: value.conversations.slice(-200), messages: value.messages.slice(-2000) })); }
    catch { /* pending writes remain durable in the outbox */ }
  };
  const overlay = <T extends { id: string }>(table: SyncTable, rows: T[]): T[] => {
    const merged = new Map(rows.map(row => [row.id, row]));
    for (const entry of outbox.list().filter(e => e.table === table)) {
      if (entry.operation === 'delete') merged.delete(entry.id);
      else if (entry.payload?.user_id === userId) merged.set(entry.id, { ...merged.get(entry.id), ...entry.payload } as T);
    }
    return [...merged.values()];
  };
  const push = () => {
    notify();
    // A failed request remains queued. Reconnect/focus/manual sync retries it;
    // never spin on a failed provider or claim a cloud write succeeded.
    void workspaceSyncEngine(client, userId, storage).flush().then(() => notify()).catch(() => notify());
  };
  const queue = <T extends { id: string }>(table: SyncTable, row: T, operation: 'upsert' | 'delete' = 'upsert') => {
    const payload: Record<string, unknown> = { ...row, user_id: userId };
    // seq is a database-generated identity; replay must not allocate it locally.
    delete payload.seq;
    outbox.enqueue({ table, id: row.id, operation, payload });
  };

  return {
    conversations: {
      async list(limit = 60): Promise<ConversationRow[]> {
        const local = read();
        try {
          const remote = await conversations.list(limit);
          local.conversations = remote;
          cache(local);
        } catch { /* cached + queued rows remain available offline */ }
        return overlay('conversations', local.conversations).filter(row => !row.deleted_at)
          .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)).slice(0, limit);
      },
      async create(_owner: string, input: { title: string }): Promise<ConversationRow> {
        const now = new Date().toISOString();
        const row: ConversationRow = { id: crypto.randomUUID(), user_id: userId, title: input.title.trim().slice(0, 160) || 'New conversation', project_id: null, archived: false, pinned: false, deleted_at: null, last_message_at: now, created_at: now, updated_at: now };
        queue('conversations', row);
        const value = read(); value.conversations.push(row); cache(value); push();
        return row;
      },
      async update(id: string, patch: Partial<ConversationRow>) {
        const value = read();
        const current = overlay('conversations', value.conversations).find(row => row.id === id);
        if (!current) throw new Error('Conversation is not cached. Reload before editing.');
        const row = { ...current, ...patch, id, user_id: userId, updated_at: new Date().toISOString() };
        queue('conversations', row);
        value.conversations = [...value.conversations.filter(r => r.id !== id), row]; cache(value); push();
        return row;
      },
      async softDelete(id: string) { await this.update(id, { deleted_at: new Date().toISOString() }); },
    },
    messages: {
      async list(conversationId: string): Promise<MessageRow[]> {
        const value = read();
        try {
          const remote = await messages.list(conversationId);
          // A successful complete read replaces cached rows, including deletions.
          value.messages = [...value.messages.filter(row => row.conversation_id !== conversationId), ...remote];
          cache(value);
        } catch { /* use account-scoped cached rows plus pending mutations */ }
        return overlay('messages', value.messages).filter(row => row.conversation_id === conversationId)
          .sort((a, b) => {
            if (a.seq != null && b.seq != null) return Number(a.seq) - Number(b.seq);
            return a.created_at.localeCompare(b.created_at);
          });
      },
      async create(_owner: string, input: { id?: string; conversationId: string; role: MessageRow['role']; content: string; provider?: string | null; model?: string | null; isError?: boolean; createdAt?: string }): Promise<MessageRow> {
        const now = input.createdAt ?? new Date().toISOString();
        const row: MessageRow = { id: input.id ?? crypto.randomUUID(), user_id: userId, conversation_id: input.conversationId, role: input.role, content: input.content.slice(0, 32000), provider: input.provider ?? null, model: input.model ?? null, is_error: input.isError === true, seq: undefined as unknown as number, created_at: now, updated_at: now };
        queue('messages', row);
        const value = read(); value.messages = [...value.messages.filter(r => r.id !== row.id), row]; cache(value); push();
        return row;
      },
      async remove(id: string) {
        queue('messages', { id }, 'delete');
        const value = read(); value.messages = value.messages.filter(row => row.id !== id); cache(value); push();
      },
    },
  };
}

export function clearDurableChat(userId: string, storage: StorageLike = chatStorage()) {
  workspaceOutbox(userId, storage).clear();
  storage.removeItem(`nova_cloud_chat_v1:${userId}`);
}
