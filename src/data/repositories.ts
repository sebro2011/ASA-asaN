/**
 * Supabase repositories (RLS-scoped).
 *
 * Every query runs with the signed-in user's JWT, so the policies in
 * supabase/migrations/20261105_nova_workspace.sql decide what is visible. There
 * is deliberately **no** `user_id` filtering in application code: if a filter
 * were forgotten the database would still refuse the row — and if the database
 * were permissive the app filter would not save us.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SyncTransport } from './sync';
import { outboxKey, type Outbox, type OutboxOperation } from './outbox.ts';
import type {
  ConversationRow,
  DocumentRow,
  DocumentKind,
  KnowledgeFileRow,
  MessageRow,
  ProfileRow,
  ProjectRow,
  SyncTable,
  TaskRow,
  TaskPriority,
  TaskStatus,
} from './types';

const KNOWLEDGE_BUCKET = 'knowledge';
const MAX_UPLOAD_BYTES = 26214400; // 25 MB, matches the bucket limit

export interface RepositoryWriteOptions {
  outbox?: Outbox;
  /** The authenticated account, used to scope local pending writes. */
  ownerId?: string | null;
  /** Retry the pending queue after a write has failed for a network reason. */
  onQueued?: () => void | Promise<void>;
}

interface QueuedMutation {
  ownerId: string;
  table: SyncTable;
  id: string;
  operation: OutboxOperation;
  payload?: Record<string, unknown> | null;
  baseUpdatedAt?: string | null;
}

/** Tables without an `updated_at` column cannot participate in conflict checks. */
const TABLES_WITH_UPDATED_AT = new Set<SyncTable>([
  'profiles',
  'projects',
  'conversations',
  'messages',
  'documents',
  'tasks',
]);

export interface RepositoryError {
  code: 'quota-exceeded' | 'unauthorised' | 'not-found' | 'invalid-input' | 'network' | 'unknown';
  message: string;
}

export function toRepositoryError(error: unknown): RepositoryError {
  const raw = error as { message?: string; code?: string; status?: number } | null;
  const message = String(raw?.message ?? '');
  if (raw?.code === 'network' || raw?.status === 0 || /fetch|network|timeout|connection|offline/i.test(message)) {
    return { code: 'network', message: 'The cloud is unreachable.' };
  }
  if (/quota-exceeded/i.test(message)) {
    return { code: 'quota-exceeded', message: 'This workspace has reached its storage limit.' };
  }
  if (raw?.code === '42501' || /row-level security|permission denied|authentication-required/i.test(message)) {
    return { code: 'unauthorised', message: 'You do not have access to this record.' };
  }
  if (raw?.status === 404 || /not found/i.test(message)) {
    return { code: 'not-found', message: 'This record no longer exists.' };
  }
  if (/invalid input|violates check constraint|violates not-null/i.test(message)) {
    return { code: 'invalid-input', message: 'Some fields are not valid.' };
  }
  if (/fetch|network|timeout/i.test(message)) {
    return { code: 'network', message: 'The cloud is unreachable.' };
  }
  return { code: 'unknown', message: 'The request could not be completed.' };
}

function unwrap<T>(result: { data: T | null; error: unknown | null }): T {
  if (result.error) throw toRepositoryError(result.error);
  return (result.data ?? ([] as unknown)) as T;
}

function isRetryableNetworkFailure(error: unknown): boolean {
  const raw = error as { code?: string; status?: number } | null;
  return raw?.code === 'network' || raw?.status === 0 || toRepositoryError(error).code === 'network';
}

/**
 * Persist an idempotent write before making the request. A retryable network
 * failure returns the caller's optimistic row while leaving the durable entry
 * queued; permission, validation and quota failures are removed and rethrown.
 */
async function withOutbox<T>(
  options: RepositoryWriteOptions,
  mutation: QueuedMutation,
  write: () => Promise<T>,
  queuedValue: () => T,
): Promise<T> {
  const outbox = options.outbox;
  const ownerId = options.ownerId;
  let persisted = false;

  if (outbox && ownerId) {
    if (ownerId !== mutation.ownerId) {
      throw { code: 'unauthorised', message: 'The write does not belong to the active account.' } as RepositoryError;
    }
    const result = outbox.enqueue(mutation);
    persisted = result !== 'failed';
  }

  try {
    const value = await write();
    if (persisted && outbox) outbox.ack([outboxKey(mutation.ownerId, mutation.table, mutation.id)]);
    return value;
  } catch (error) {
    if (persisted && outbox && isRetryableNetworkFailure(error)) {
      try {
        void Promise.resolve(options.onQueued?.()).catch(() => {
          /* keep the persisted write; the next online/focus event will retry it */
        });
      } catch {
        /* keep the persisted write; the next online/focus event will retry it */
      }
      return queuedValue();
    }
    if (persisted && outbox) outbox.ack([outboxKey(mutation.ownerId, mutation.table, mutation.id)]);
    throw error;
  }
}

/* ------------------------------------------------------------------ transport */

export function createSupabaseTransport(client: SupabaseClient): SyncTransport {
  return {
    async fetchUpdatedAt(table, id) {
      if (!TABLES_WITH_UPDATED_AT.has(table)) return null;
      const { data, error } = await client
        .from(table)
        .select('updated_at')
        .eq('id', id)
        .maybeSingle();
      if (error) throw toRepositoryError(error);
      return (data as { updated_at?: string } | null)?.updated_at ?? null;
    },

    async upsert(table, row) {
      const { error } = await client.from(table).upsert(row, { onConflict: 'id' });
      if (error) throw toRepositoryError(error);
    },

    async insert(table, row) {
      const { error } = await client.from(table).upsert(row, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw toRepositoryError(error);
    },

    async update(table, id, patch) {
      const { error } = await client.from(table).update(patch).eq('id', id);
      if (error) throw toRepositoryError(error);
    },

    async remove(table, id) {
      const { error } = await client.from(table).delete().eq('id', id);
      if (error) throw toRepositoryError(error);
    },
  };
}

/* ------------------------------------------------------------------- profiles */

export function profileRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    async get(userId: string): Promise<ProfileRow | null> {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw toRepositoryError(error);
      return (data as ProfileRow | null) ?? null;
    },

    async create(userId: string): Promise<ProfileRow> {
      const now = new Date().toISOString();
      const row: ProfileRow = {
        id: userId,
        display_name: null,
        locale: 'en',
        theme: 'system',
        reduce_motion: false,
        high_contrast: false,
        sidebar_collapsed: false,
        font_scale: 1,
        preferred_provider: 'auto',
        default_surface: 'home',
        created_at: now,
        updated_at: now,
      };
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'profiles', id: userId, operation: 'upsert', payload: { ...row } },
        async () => {
          const { data, error } = await client.from('profiles').insert(row).select('*').single();
          if (error) throw toRepositoryError(error);
          return data as ProfileRow;
        },
        () => row,
      );
      return result;
    },

    async update(
      userId: string,
      patch: Partial<ProfileRow>,
      baseUpdatedAt?: string | null,
    ): Promise<ProfileRow | null> {
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'profiles', id: userId, operation: 'update', payload: patch, baseUpdatedAt },
        async () => {
          const { data, error } = await client
            .from('profiles')
            .update(patch)
            .eq('id', userId)
            .select('*')
            .maybeSingle();
          if (error) throw toRepositoryError(error);
          return (data as ProfileRow | null) ?? null;
        },
        () => null,
      );
      return result;
    },
  };
}

/* -------------------------------------------------------------- conversations */

export function conversationRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    async list(limit = 30, before?: string): Promise<ConversationRow[]> {
      let query = client
        .from('conversations')
        .select('*')
        .is('deleted_at', null)
        .order('last_message_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(limit);
      if (before) query = query.lt('last_message_at', before);
      const { data, error } = await query;
      if (error) throw toRepositoryError(error);
      return (data as ConversationRow[] | null) ?? [];
    },

    async get(id: string): Promise<ConversationRow | null> {
      const { data, error } = await client
        .from('conversations')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw toRepositoryError(error);
      return (data as ConversationRow | null) ?? null;
    },

    async create(
      userId: string,
      input: { id?: string; title: string; projectId?: string | null; lastMessageAt?: string },
    ): Promise<ConversationRow> {
      const now = new Date().toISOString();
      const row: ConversationRow = {
        id: input.id ?? crypto.randomUUID(),
        user_id: userId,
        title: input.title.trim().slice(0, 160) || 'New conversation',
        project_id: input.projectId ?? null,
        archived: false,
        pinned: false,
        last_message_at: input.lastMessageAt ?? now,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'conversations', id: row.id, operation: 'upsert', payload: { ...row } },
        async () => {
          const { data, error } = await client.from('conversations').insert(row).select('*').single();
          if (error) throw toRepositoryError(error);
          return data as ConversationRow;
        },
        () => row,
      );
      return result;
    },

    async update(
      id: string,
      patch: Partial<ConversationRow>,
      baseUpdatedAt?: string | null,
    ): Promise<ConversationRow | null> {
      const ownerId = writeOptions.ownerId ?? '';
      const result = await withOutbox(
        writeOptions,
        { ownerId, table: 'conversations', id, operation: 'update', payload: patch, baseUpdatedAt },
        async () => {
          const { data, error } = await client
            .from('conversations')
            .update(patch)
            .eq('id', id)
            .select('*')
            .maybeSingle();
          if (error) throw toRepositoryError(error);
          return (data as ConversationRow | null) ?? null;
        },
        () => null,
      );
      return result;
    },

    /** Soft delete keeps the row (and the audit trail) until the user purges. */
    async softDelete(id: string, baseUpdatedAt?: string | null): Promise<void> {
      const ownerId = writeOptions.ownerId ?? '';
      const deletedAt = new Date().toISOString();
      await withOutbox(
        writeOptions,
        {
          ownerId,
          table: 'conversations',
          id,
          operation: 'update',
          payload: { deleted_at: deletedAt },
          baseUpdatedAt,
        },
        async () => {
          const { error } = await client
            .from('conversations')
            .update({ deleted_at: deletedAt })
            .eq('id', id);
          if (error) throw toRepositoryError(error);
        },
        () => undefined,
      );
    },
  };
}

/* ------------------------------------------------------------------- messages */

export function messageRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    async list(conversationId: string, afterSeq?: number): Promise<MessageRow[]> {
      let query = client
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('seq', { ascending: true })
        .limit(200);
      if (afterSeq !== undefined) query = query.gt('seq', afterSeq);
      const { data, error } = await query;
      if (error) throw toRepositoryError(error);
      return (data as MessageRow[] | null) ?? [];
    },

    async countForConversation(conversationId: string): Promise<number> {
      const { count, error } = await client
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('conversation_id', conversationId);
      if (error) throw toRepositoryError(error);
      return count ?? 0;
    },

    async create(
      userId: string,
      input: {
        id?: string;
        conversationId: string;
        role: MessageRow['role'];
        content: string;
        provider?: string | null;
        model?: string | null;
        isError?: boolean;
        createdAt?: string;
      },
    ): Promise<MessageRow> {
      const createdAt = input.createdAt ?? new Date().toISOString();
      const row = {
        id: input.id ?? crypto.randomUUID(),
        conversation_id: input.conversationId,
        user_id: userId,
        role: input.role,
        content: input.content.slice(0, 32000),
        provider: input.provider ?? null,
        model: input.model ?? null,
        is_error: input.isError === true,
        created_at: createdAt,
      };
      const fallback: MessageRow = {
        ...row,
        seq: 0,
        updated_at: createdAt,
      };
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'messages', id: row.id, operation: 'upsert', payload: { ...row } },
        async () => {
          const { data, error } = await client.from('messages').insert(row).select('*').single();
          if (error) throw toRepositoryError(error);
          return data as MessageRow;
        },
        () => fallback,
      );
      return result;
    },

    /** Used by "regenerate": the superseded answer is removed, not duplicated. */
    async remove(id: string, baseUpdatedAt?: string | null): Promise<void> {
      const ownerId = writeOptions.ownerId ?? '';
      await withOutbox(
        writeOptions,
        { ownerId, table: 'messages', id, operation: 'delete', baseUpdatedAt },
        async () => {
          const { error } = await client.from('messages').delete().eq('id', id);
          if (error) throw toRepositoryError(error);
        },
        () => undefined,
      );
    },
  };
}

/* ------------------------------------------------------------------- projects */

export function projectRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    async list(): Promise<ProjectRow[]> {
      const { data, error } = await client
        .from('projects')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(100);
      if (error) throw toRepositoryError(error);
      return (data as ProjectRow[] | null) ?? [];
    },

    async create(
      userId: string,
      input: { name: string; description?: string; instructions?: string; color?: string | null },
    ): Promise<ProjectRow> {
      const now = new Date().toISOString();
      const row: ProjectRow = {
        id: crypto.randomUUID(),
        user_id: userId,
        name: input.name.trim().slice(0, 120),
        description: (input.description ?? '').slice(0, 2000),
        instructions: (input.instructions ?? '').slice(0, 4000),
        color: input.color ?? null,
        archived: false,
        created_at: now,
        updated_at: now,
      };
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'projects', id: row.id, operation: 'upsert', payload: { ...row } },
        async () => {
          const { data, error } = await client.from('projects').insert(row).select('*').single();
          if (error) throw toRepositoryError(error);
          return data as ProjectRow;
        },
        () => row,
      );
      return result;
    },

    async update(
      id: string,
      patch: Partial<ProjectRow>,
      baseUpdatedAt?: string | null,
    ): Promise<ProjectRow | null> {
      const ownerId = writeOptions.ownerId ?? '';
      const result = await withOutbox(
        writeOptions,
        { ownerId, table: 'projects', id, operation: 'update', payload: patch, baseUpdatedAt },
        async () => {
          const { data, error } = await client
            .from('projects')
            .update(patch)
            .eq('id', id)
            .select('*')
            .maybeSingle();
          if (error) throw toRepositoryError(error);
          return (data as ProjectRow | null) ?? null;
        },
        () => null,
      );
      return result;
    },

    async remove(id: string, baseUpdatedAt?: string | null): Promise<void> {
      const ownerId = writeOptions.ownerId ?? '';
      await withOutbox(
        writeOptions,
        { ownerId, table: 'projects', id, operation: 'delete', baseUpdatedAt },
        async () => {
          const { error } = await client.from('projects').delete().eq('id', id);
          if (error) throw toRepositoryError(error);
        },
        () => undefined,
      );
    },
  };
}

/* ------------------------------------------------------------------ documents */

export function documentRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    async get(id: string): Promise<DocumentRow | null> {
      const { data, error } = await client
        .from('documents')
        .select('*')
        .eq('id', id)
        .is('deleted_at', null)
        .maybeSingle();
      if (error) throw toRepositoryError(error);
      return (data as DocumentRow | null) ?? null;
    },

    async list(kind?: DocumentKind): Promise<DocumentRow[]> {
      let query = client
        .from('documents')
        .select('*')
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .limit(100);
      if (kind) query = query.eq('kind', kind);
      const { data, error } = await query;
      if (error) throw toRepositoryError(error);
      return (data as DocumentRow[] | null) ?? [];
    },

    async create(
      userId: string,
      input: {
        title: string;
        kind?: DocumentKind;
        content?: string;
        projectId?: string | null;
        language?: string | null;
      },
    ): Promise<DocumentRow> {
      const now = new Date().toISOString();
      const row: DocumentRow = {
        id: crypto.randomUUID(),
        user_id: userId,
        project_id: input.projectId ?? null,
        kind: input.kind ?? 'document',
        title: input.title.trim().slice(0, 200),
        content: (input.content ?? '').slice(0, 400000),
        language: input.language ?? null,
        metadata: {},
        pinned: false,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'documents', id: row.id, operation: 'upsert', payload: { ...row } },
        async () => {
          const { data, error } = await client.from('documents').insert(row).select('*').single();
          if (error) throw toRepositoryError(error);
          return data as DocumentRow;
        },
        () => row,
      );
      return result;
    },

    async update(
      id: string,
      patch: Partial<DocumentRow>,
      baseUpdatedAt?: string | null,
    ): Promise<DocumentRow | null> {
      const ownerId = writeOptions.ownerId ?? '';
      const result = await withOutbox(
        writeOptions,
        { ownerId, table: 'documents', id, operation: 'update', payload: patch, baseUpdatedAt },
        async () => {
          const { data, error } = await client
            .from('documents')
            .update(patch)
            .eq('id', id)
            .select('*')
            .maybeSingle();
          if (error) throw toRepositoryError(error);
          return (data as DocumentRow | null) ?? null;
        },
        () => null,
      );
      return result;
    },

    async addRevision(documentId: string, userId: string, content: string): Promise<void> {
      const row = {
        id: crypto.randomUUID(),
        document_id: documentId,
        user_id: userId,
        content: content.slice(0, 400000),
        created_at: new Date().toISOString(),
      };
      await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'document_revisions', id: row.id, operation: 'insert', payload: { ...row } },
        async () => {
          const { error } = await client.from('document_revisions').insert(row);
          if (error) throw toRepositoryError(error);
        },
        () => undefined,
      );
    },
  };
}

/* ---------------------------------------------------------------------- tasks */

export function taskRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    async list(status?: TaskStatus): Promise<TaskRow[]> {
      let query = client
        .from('tasks')
        .select('*')
        .order('position', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(500);
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw toRepositoryError(error);
      return (data as TaskRow[] | null) ?? [];
    },

    async create(
      userId: string,
      input: { title: string; notes?: string; priority?: TaskPriority; projectId?: string | null },
    ): Promise<TaskRow> {
      const now = new Date().toISOString();
      const row: TaskRow = {
        id: crypto.randomUUID(),
        user_id: userId,
        project_id: input.projectId ?? null,
        title: input.title.trim().slice(0, 200),
        notes: (input.notes ?? '').slice(0, 4000),
        status: 'todo',
        priority: input.priority ?? 'medium',
        due_date: null,
        position: 0,
        created_at: now,
        updated_at: now,
      };
      const result = await withOutbox(
        writeOptions,
        { ownerId: userId, table: 'tasks', id: row.id, operation: 'upsert', payload: { ...row } },
        async () => {
          const { data, error } = await client.from('tasks').insert(row).select('*').single();
          if (error) throw toRepositoryError(error);
          return data as TaskRow;
        },
        () => row,
      );
      return result;
    },

    async update(
      id: string,
      patch: Partial<TaskRow>,
      baseUpdatedAt?: string | null,
    ): Promise<TaskRow | null> {
      const ownerId = writeOptions.ownerId ?? '';
      const result = await withOutbox(
        writeOptions,
        { ownerId, table: 'tasks', id, operation: 'update', payload: patch, baseUpdatedAt },
        async () => {
          const { data, error } = await client
            .from('tasks')
            .update(patch)
            .eq('id', id)
            .select('*')
            .maybeSingle();
          if (error) throw toRepositoryError(error);
          return (data as TaskRow | null) ?? null;
        },
        () => null,
      );
      return result;
    },

    async remove(id: string, baseUpdatedAt?: string | null): Promise<void> {
      const ownerId = writeOptions.ownerId ?? '';
      await withOutbox(
        writeOptions,
        { ownerId, table: 'tasks', id, operation: 'delete', baseUpdatedAt },
        async () => {
          const { error } = await client.from('tasks').delete().eq('id', id);
          if (error) throw toRepositoryError(error);
        },
        () => undefined,
      );
    },
  };
}

/* ------------------------------------------------------------------ knowledge */

const MAX_INDEXED_TEXT_CHARS = 200_000;
const INDEXABLE_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.log', '.dat']);
const INDEXABLE_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/tab-separated-values',
  'application/json',
]);

async function extractIndexableText(file: { name: string; mime: string; bytes: Blob | ArrayBuffer | Uint8Array }): Promise<string | null> {
  const mime = file.mime.split(';', 1)[0].trim().toLowerCase();
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!INDEXABLE_EXTENSIONS.has(extension) && !INDEXABLE_MIME_TYPES.has(mime)) return null;
  let text: string;
  if (file.bytes instanceof ArrayBuffer) {
    text = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(file.bytes));
  } else if (file.bytes instanceof Uint8Array) {
    text = new TextDecoder('utf-8', { fatal: false }).decode(file.bytes);
  } else {
    text = await file.bytes.text();
  }
  // PostgreSQL text cannot contain NUL. NFC keeps Sinhala/Tamil search stable.
  const clean = text.split(String.fromCharCode(0)).join('').normalize('NFC').trim();
  return clean ? clean.slice(0, MAX_INDEXED_TEXT_CHARS) : null;
}

export function knowledgeRepo(client: SupabaseClient, writeOptions: RepositoryWriteOptions = {}) {
  return {
    /**
     * Upload to the private bucket under the caller's folder, then record the
     * metadata row. The storage policy independently verifies the folder, so a
     * forged path is rejected by the bucket, not by this function.
     */
    async upload(
      userId: string,
      file: { name: string; mime: string; bytes: Blob | ArrayBuffer | Uint8Array },
      projectId: string | null = null,
    ) {
      const size =
        typeof (file.bytes as Blob).size === 'number'
          ? (file.bytes as Blob).size
          : (file.bytes as ArrayBuffer).byteLength;
      if (size > MAX_UPLOAD_BYTES) {
        throw { code: 'invalid-input', message: 'Files must be 25 MB or smaller.' } as RepositoryError;
      }

      const displayName = file.name
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, 200) || 'file';
      const safeName = displayName.replace(/[^\w.\-]+/g, '_').slice(0, 120) || 'file';
      const path = `${userId}/${crypto.randomUUID()}-${safeName}`;
      const extractedText = await extractIndexableText(file).catch(() => null);

      const { error: uploadError } = await client.storage
        .from(KNOWLEDGE_BUCKET)
        .upload(path, file.bytes, { contentType: file.mime, upsert: false });
      if (uploadError) throw toRepositoryError(uploadError);

      const row: KnowledgeFileRow = {
        id: crypto.randomUUID(),
        user_id: userId,
        project_id: projectId,
        name: displayName,
        mime: file.mime.slice(0, 120),
        size_bytes: size,
        storage_path: path,
        extracted_text: extractedText,
        index_status: extractedText ? 'ready' : 'metadata_only',
        created_at: new Date().toISOString(),
      };

      try {
        const result = await withOutbox(
          writeOptions,
          { ownerId: userId, table: 'knowledge_files', id: row.id, operation: 'upsert', payload: { ...row } },
          async () => {
            const { data, error } = await client.from('knowledge_files').insert(row).select('*').single();
            if (error) throw toRepositoryError(error);
            return data as KnowledgeFileRow;
          },
          () => row,
        );
        return result;
      } catch (error) {
        // Permanent metadata failures leave no visible row; remove the object
        // rather than leaking storage the user cannot reach. Network failures
        // return the queued row above and keep its uploaded object in place.
        await client.storage.from(KNOWLEDGE_BUCKET).remove([path]);
        throw error;
      }
    },

    async list(limit = 100): Promise<KnowledgeFileRow[]> {
      const { data, error } = await client
        .from('knowledge_files')
        .select('id,user_id,project_id,name,mime,size_bytes,storage_path,extracted_text,index_status,created_at')
        .order('created_at', { ascending: false })
        .limit(Math.min(Math.max(Number(limit) || 100, 1), 200));
      if (error) throw toRepositoryError(error);
      return (data as KnowledgeFileRow[] | null) ?? [];
    },

    async retrieve(query: string, limit = 3): Promise<Array<{
      knowledge_file_id: string;
      chunk_id: string;
      title: string;
      content: string;
      rank: number;
      chunk_index: number;
      created_at: string;
    }>> {
      const trimmed = query.trim();
      if (trimmed.length < 2) return [];
      const { data, error } = await client.rpc('nova_retrieve_knowledge', {
        query: trimmed,
        match_limit: Math.min(Math.max(Number(limit) || 3, 1), 8),
      });
      if (error) throw toRepositoryError(error);
      return (Array.isArray(data) ? data : []) as Array<{
        knowledge_file_id: string;
        chunk_id: string;
        title: string;
        content: string;
        rank: number;
        chunk_index: number;
        created_at: string;
      }>;
    },

    async remove(userId: string, id: string, storagePath: string): Promise<void> {
      if (!storagePath.startsWith(`${userId}/`)) {
        throw { code: 'unauthorised', message: 'That file is not yours.' } as RepositoryError;
      }
      const { error: storageError } = await client.storage.from(KNOWLEDGE_BUCKET).remove([storagePath]);
      if (storageError) throw toRepositoryError(storageError);
      const ownerId = userId;
      await withOutbox(
        writeOptions,
        { ownerId, table: 'knowledge_files', id, operation: 'delete' },
        async () => {
          const { error } = await client.from('knowledge_files').delete().eq('id', id);
          if (error) throw toRepositoryError(error);
        },
        () => undefined,
      );
    },
  };
}

/* ------------------------------------------------------- export / bulk delete */

export interface WorkspaceExport {
  format: 'nova-workspace-export-v1';
  exportedAt: string;
  profile: ProfileRow | null;
  projects: ProjectRow[];
  conversations: ConversationRow[];
  messages: MessageRow[];
  documents: DocumentRow[];
  tasks: TaskRow[];
}

/**
 * Full client-side export. Runs through RLS, so it can only ever contain the
 * caller's rows; no secrets, tokens or storage URLs are included.
 */
export async function exportWorkspace(client: SupabaseClient, userId: string): Promise<WorkspaceExport> {
  const [profile, projects, conversations, documents, tasks] = await Promise.all([
    profileRepo(client).get(userId),
    client.from('projects').select('*').then((r) => (unwrap(r) as ProjectRow[])),
    client.from('conversations').select('*').then((r) => (unwrap(r) as ConversationRow[])),
    client.from('documents').select('*').then((r) => (unwrap(r) as DocumentRow[])),
    client.from('tasks').select('*').then((r) => (unwrap(r) as TaskRow[])),
  ]);

  const messages: MessageRow[] = [];
  if (conversations.length > 0) {
    const { data, error } = await client
      .from('messages')
      .select('*')
      .order('seq', { ascending: true })
      .limit(10000);
    if (error) throw toRepositoryError(error);
    messages.push(...((data as MessageRow[] | null) ?? []));
  }

  return {
    format: 'nova-workspace-export-v1',
    exportedAt: new Date().toISOString(),
    profile,
    projects,
    conversations,
    documents,
    tasks,
    messages,
  };
}

/** Deletes this user's workspace rows via the scoped RPC; keeps the account. */
export async function deleteMyWorkspaceData(client: SupabaseClient): Promise<void> {
  const { error } = await client.rpc('delete_my_workspace_data');
  if (error) throw toRepositoryError(error);
}
