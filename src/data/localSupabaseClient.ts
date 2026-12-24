/**
 * Local storage–backed Supabase-compatible client.
 *
 * Replaces remote Supabase calls so Nova Workspace authentication, profiles,
 * conversations, messages, projects, documents, revisions, tasks, knowledge
 * files, search, export/delete, and community data all persist locally in
 * `localStorage` with zero external network dependency.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export const LOCAL_AUTH_STORAGE_KEY = 'nova-auth';
export const LOCAL_ACCOUNTS_KEY = 'nova-local-accounts';
export const LOCAL_DB_PREFIX = 'nova-local-db:';
export const LOCAL_STORAGE_PREFIX = 'nova-local-storage:';

type Row = Record<string, unknown>;

interface LocalAccount {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  userMetadata: Record<string, unknown>;
}

interface LocalSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at: number;
  token_type: 'bearer';
  user: {
    id: string;
    email: string;
    email_confirmed_at: string;
    app_metadata: Record<string, unknown>;
    user_metadata: Record<string, unknown>;
    aud: string;
    created_at: string;
  };
}

interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryFallback = new Map<string, string>();
const defaultBackend: StorageBackend = {
  getItem(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) return window.localStorage.getItem(key);
    } catch { /* fall through */ }
    return memoryFallback.get(key) ?? null;
  },
  setItem(key, value) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
        return;
      }
    } catch { /* fall through */ }
    memoryFallback.set(key, value);
  },
  removeItem(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
        return;
      }
    } catch { /* fall through */ }
    memoryFallback.delete(key);
  },
};

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Deterministic non-cryptographic local password digest (local-only, never sent over network). */
function hashPassword(password: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < password.length; i++) {
    const c = password.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `lhash_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function readJson<T>(storage: StorageBackend, key: string, fallback: T): T {
  const raw = storage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(storage: StorageBackend, key: string, value: unknown): void {
  storage.setItem(key, JSON.stringify(value));
}

function readTable(storage: StorageBackend, table: string): Row[] {
  return readJson<Row[]>(storage, `${LOCAL_DB_PREFIX}${table}`, []);
}

function writeTable(storage: StorageBackend, table: string, rows: Row[]): void {
  writeJson(storage, `${LOCAL_DB_PREFIX}${table}`, rows);
}

function matchLike(value: unknown, pattern: string, caseInsensitive: boolean): boolean {
  if (typeof value !== 'string') return false;
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, caseInsensitive ? 'i' : '').test(value);
}

function evalOrExpr(row: Row, expr: string): boolean {
  const parts = expr.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.some((part) => {
    const firstDot = part.indexOf('.');
    if (firstDot < 0) return false;
    const col = part.slice(0, firstDot);
    const rest = part.slice(firstDot + 1);
    const secondDot = rest.indexOf('.');
    if (secondDot < 0) return false;
    const op = rest.slice(0, secondDot);
    const val = rest.slice(secondDot + 1);
    const rowVal = row[col];
    switch (op) {
      case 'eq': return String(rowVal ?? '') === val;
      case 'neq': return String(rowVal ?? '') !== val;
      case 'ilike': return matchLike(rowVal, val, true);
      case 'like': return matchLike(rowVal, val, false);
      case 'is': return val === 'null' ? rowVal == null : val === 'true' ? rowVal === true : val === 'false' ? rowVal === false : false;
      default: return false;
    }
  });
}

class LocalQueryBuilder {
  private readonly storage: StorageBackend;
  private readonly table: string;
  private op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
  private payload: Row[] = [];
  private updatePatch: Row = {};
  private onConflictCols: string[] = ['id'];
  private filters: Array<(row: Row) => boolean> = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private limitCount: number | null = null;
  private rangeBounds: [number, number] | null = null;
  private wantSingle = false;
  private wantMaybeSingle = false;
  private wantCount = false;

  constructor(storage: StorageBackend, table: string, private readonly communityUser?: string) {
    this.storage = storage;
    this.table = table;
  }

  select(_columns?: string, opts?: { count?: string; head?: boolean }): this {
    if (opts?.count) this.wantCount = true;
    return this;
  }

  insert(values: Row | Row[]): this {
    this.op = 'insert';
    this.payload = Array.isArray(values) ? values : [values];
    return this;
  }

  upsert(values: Row | Row[], opts?: { onConflict?: string }): this {
    this.op = 'upsert';
    this.payload = Array.isArray(values) ? values : [values];
    if (opts?.onConflict) {
      this.onConflictCols = opts.onConflict.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return this;
  }

  update(values: Row): this {
    this.op = 'update';
    this.updatePatch = values;
    return this;
  }

  delete(): this {
    this.op = 'delete';
    return this;
  }

  eq(col: string, val: unknown): this {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  neq(col: string, val: unknown): this {
    this.filters.push((row) => row[col] !== val);
    return this;
  }

  gt(col: string, val: unknown): this {
    this.filters.push((row) => row[col] != null && (row[col] as number | string) > (val as number | string));
    return this;
  }

  gte(col: string, val: unknown): this {
    this.filters.push((row) => row[col] != null && (row[col] as number | string) >= (val as number | string));
    return this;
  }

  lt(col: string, val: unknown): this {
    this.filters.push((row) => row[col] != null && (row[col] as number | string) < (val as number | string));
    return this;
  }

  lte(col: string, val: unknown): this {
    this.filters.push((row) => row[col] != null && (row[col] as number | string) <= (val as number | string));
    return this;
  }

  in(col: string, vals: unknown[]): this {
    const set = new Set(vals);
    this.filters.push((row) => set.has(row[col]));
    return this;
  }

  is(col: string, val: unknown): this {
    this.filters.push((row) => (val === null ? row[col] == null : row[col] === val));
    return this;
  }

  ilike(col: string, pattern: string): this {
    this.filters.push((row) => matchLike(row[col], pattern, true));
    return this;
  }

  like(col: string, pattern: string): this {
    this.filters.push((row) => matchLike(row[col], pattern, false));
    return this;
  }

  or(expr: string): this {
    this.filters.push((row) => evalOrExpr(row, expr));
    return this;
  }

  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }): this {
    this.orders.push({ col, ascending: opts?.ascending ?? true });
    return this;
  }

  limit(n: number): this {
    this.limitCount = n;
    return this;
  }

  range(from: number, to: number): this {
    this.rangeBounds = [from, to];
    return this;
  }

  single(): this {
    this.wantSingle = true;
    return this;
  }

  maybeSingle(): this {
    this.wantMaybeSingle = true;
    return this;
  }

  private applyFilters(rows: Row[]): Row[] {
    if (this.filters.length === 0) return rows;
    return rows.filter((row) => this.filters.every((fn) => fn(row)));
  }

  private applyOrder(rows: Row[]): Row[] {
    if (this.orders.length === 0) return rows;
    return [...rows].sort((a, b) => {
      for (const { col, ascending } of this.orders) {
        const av = a[col];
        const bv = b[col];
        if (av === bv) continue;
        if (av == null) return ascending ? 1 : -1;
        if (bv == null) return ascending ? -1 : 1;
        if (av < bv) return ascending ? -1 : 1;
        if (av > bv) return ascending ? 1 : -1;
      }
      return 0;
    });
  }

  private execute(): { data: unknown; error: { message: string; code?: string } | null; count: number | null } {
    let rows = readTable(this.storage, this.table);
    // The device adapter has no database defaults or RLS. Keep each local
    // account's observations separate and recover the original unowned rows
    // under the default workspace. No local status is sent to a remote API.
    const user = this.communityUser;
    const ownerKey = this.table === 'community_groups' ? 'owner_id'
      : ['community_posts', 'community_comments'].includes(this.table) ? 'author_id' : 'user_id';
    if (user) {
      rows = rows.map(row => ({ ...row, [ownerKey]: row[ownerKey] ?? 'local-workspace-user', status: row.status ?? 'local' }));
      this.filters.push(row => row[ownerKey] === user);
    }
    const ts = nowIso();
    let result: Row[] = [];

    if (this.op === 'select') {
      result = this.applyOrder(this.applyFilters(rows));
      const totalCount = result.length;
      if (this.rangeBounds) {
        const [from, to] = this.rangeBounds;
        result = result.slice(from, to + 1);
      } else if (this.limitCount !== null) {
        result = result.slice(0, this.limitCount);
      }
      return this.shape(result, this.wantCount ? totalCount : null);
    }

    if (this.op === 'insert') {
      const inserted = this.payload.map((item) => ({
        id: item.id ?? makeId(),
        created_at: item.created_at ?? ts,
        updated_at: item.updated_at ?? ts,
        ...item,
        ...(user ? { [ownerKey]: user, status: 'local' } : {}),
      }));
      writeTable(this.storage, this.table, [...rows, ...inserted]);
      return this.shape(inserted, this.wantCount ? inserted.length : null);
    }

    if (this.op === 'upsert') {
      const nextRows = [...rows];
      const touched: Row[] = [];
      for (const item of this.payload) {
        const idx = nextRows.findIndex((existing) =>
          this.onConflictCols.every((col) => existing[col] !== undefined && existing[col] === item[col]),
        );
        if (idx >= 0) {
          const merged = { ...nextRows[idx], ...item, updated_at: item.updated_at ?? ts };
          nextRows[idx] = merged;
          touched.push(merged);
        } else {
          const created = {
            id: item.id ?? makeId(),
            created_at: item.created_at ?? ts,
            updated_at: item.updated_at ?? ts,
            ...item,
          };
          nextRows.push(created);
          touched.push(created);
        }
      }
      writeTable(this.storage, this.table, nextRows);
      return this.shape(touched, this.wantCount ? touched.length : null);
    }

    if (this.op === 'update') {
      const nextRows = rows.map((row) => {
        if (!this.filters.every((fn) => fn(row))) return row;
        const updated = { ...row, ...this.updatePatch, updated_at: this.updatePatch.updated_at ?? ts };
        result.push(updated);
        return updated;
      });
      writeTable(this.storage, this.table, nextRows);
      return this.shape(result, this.wantCount ? result.length : null);
    }

    // delete
    const kept: Row[] = [];
    for (const row of rows) {
      if (this.filters.every((fn) => fn(row))) {
        result.push(row);
      } else {
        kept.push(row);
      }
    }
    writeTable(this.storage, this.table, kept);
    if (user && this.table === 'community_posts') {
      const removed = new Set(result.map(row => row.id));
      for (const table of ['community_comments', 'community_likes']) {
        writeTable(this.storage, table, readTable(this.storage, table).filter(row => !removed.has(row.post_id)));
      }
    }
    return this.shape(result, this.wantCount ? result.length : null);
  }

  private shape(rows: Row[], count: number | null) {
    if (this.wantSingle) {
      if (rows.length === 0) {
        return { data: null, error: { message: 'Row not found', code: 'PGRST116' }, count };
      }
      return { data: rows[0], error: null, count };
    }
    if (this.wantMaybeSingle) {
      return { data: rows[0] ?? null, error: null, count };
    }
    return { data: rows, error: null, count };
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: { message: string; code?: string } | null; count: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

export function createLocalSupabaseClient(storage: StorageBackend = defaultBackend): SupabaseClient {
  const listeners = new Set<(event: string, session: LocalSession | null) => void>();

  const readAccounts = (): LocalAccount[] => readJson<LocalAccount[]>(storage, LOCAL_ACCOUNTS_KEY, []);
  const writeAccounts = (accounts: LocalAccount[]) => writeJson(storage, LOCAL_ACCOUNTS_KEY, accounts);

  const readSession = (): LocalSession | null => readJson<LocalSession | null>(storage, LOCAL_AUTH_STORAGE_KEY, null);
  const writeSession = (session: LocalSession | null) => {
    if (session) writeJson(storage, LOCAL_AUTH_STORAGE_KEY, session);
    else storage.removeItem(LOCAL_AUTH_STORAGE_KEY);
  };

  const emit = (event: string, session: LocalSession | null) => {
    for (const listener of listeners) {
      try { listener(event, session); } catch { /* ignore listener errors */ }
    }
  };

  const buildSession = (account: LocalAccount): LocalSession => {
    const nowSec = Math.floor(Date.now() / 1000);
    return {
      access_token: `local-access-${account.id}`,
      refresh_token: `local-refresh-${account.id}`,
      expires_in: 60 * 60 * 24 * 365,
      expires_at: nowSec + 60 * 60 * 24 * 365,
      token_type: 'bearer',
      user: {
        id: account.id,
        email: account.email,
        email_confirmed_at: account.createdAt,
        app_metadata: { provider: 'local' },
        user_metadata: account.userMetadata,
        aud: 'authenticated',
        created_at: account.createdAt,
      },
    };
  };

  const ensureProfile = (account: LocalAccount) => {
    const profiles = readTable(storage, 'profiles');
    if (profiles.some((p) => p.id === account.id)) return;
    const ts = nowIso();
    profiles.push({
      id: account.id,
      display_name: account.email.split('@')[0],
      avatar_url: null,
      bio: null,
      locale: (account.userMetadata.locale as string) || 'en',
      theme: 'system',
      motion: 'full',
      answer_style: 'standard',
      ai_provider: 'auto',
      telemetry_opt_in: false,
      created_at: ts,
      updated_at: ts,
    });
    writeTable(storage, 'profiles', profiles);
  };

  const ensureDefaultSession = (): LocalSession => {
    const existing = readSession();
    if (existing) return existing;
    const accounts = readAccounts();
    let account = accounts.find((a) => a.id === 'local-workspace-user');
    if (!account) {
      account = {
        id: 'local-workspace-user',
        email: 'local@nova.workspace',
        passwordHash: hashPassword('local-workspace'),
        createdAt: nowIso(),
        userMetadata: { locale: 'en', display_name: 'Nova Explorer' },
      };
      accounts.push(account);
      writeAccounts(accounts);
    }
    ensureProfile(account);
    const session = buildSession(account);
    writeSession(session);
    return session;
  };

  const auth = {
    async getSession() {
      return { data: { session: ensureDefaultSession() }, error: null };
    },
    async getUser() {
      const session = ensureDefaultSession();
      return { data: { user: session.user }, error: null };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const norm = email.trim().toLowerCase();
      const accounts = readAccounts();
      const account = accounts.find((a) => a.email === norm);
      if (!account || account.passwordHash !== hashPassword(password)) {
        return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
      }
      ensureProfile(account);
      const session = buildSession(account);
      writeSession(session);
      emit('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },
    async signUp({
      email,
      password,
      options,
    }: {
      email: string;
      password: string;
      options?: { emailRedirectTo?: string; data?: Record<string, unknown> };
    }) {
      const norm = email.trim().toLowerCase();
      const accounts = readAccounts();
      if (accounts.some((a) => a.email === norm)) {
        return { data: { user: null, session: null }, error: { message: 'User already registered' } };
      }
      const account: LocalAccount = {
        id: makeId(),
        email: norm,
        passwordHash: hashPassword(password),
        createdAt: nowIso(),
        userMetadata: options?.data ?? {},
      };
      accounts.push(account);
      writeAccounts(accounts);
      ensureProfile(account);
      const session = buildSession(account);
      writeSession(session);
      emit('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },
    async signOut() {
      writeSession(null);
      emit('SIGNED_OUT', null);
      return { error: null };
    },
    async resetPasswordForEmail(_email: string) {
      return { data: {}, error: null };
    },
    async updateUser({ password }: { password?: string }) {
      const session = readSession();
      if (!session) return { data: { user: null }, error: { message: 'Auth session missing' } };
      if (password) {
        const accounts = readAccounts();
        const account = accounts.find((a) => a.id === session.user.id);
        if (account) {
          account.passwordHash = hashPassword(password);
          writeAccounts(accounts);
        }
      }
      return { data: { user: session.user }, error: null };
    },
    async resend() {
      return { data: {}, error: null };
    },
    onAuthStateChange(callback: (event: string, session: LocalSession | null) => void) {
      listeners.add(callback);
      return {
        data: {
          subscription: {
            unsubscribe() {
              listeners.delete(callback);
            },
          },
        },
      };
    },
  };

  const rpc = async (fn: string, args: Record<string, unknown> = {}) => {
    const session = readSession();
    const userId = session?.user.id ?? null;

    if (fn === 'delete_my_workspace_data') {
      if (!userId) return { data: null, error: { message: 'Not authenticated' } };
      const tables = [
        'conversations',
        'messages',
        'projects',
        'documents',
        'document_revisions',
        'tasks',
        'knowledge_files',
        'profiles',
      ];
      for (const table of tables) {
        const rows = readTable(storage, table);
        const kept = rows.filter((row) => (table === 'profiles' ? row.id !== userId : row.user_id !== userId));
        writeTable(storage, table, kept);
      }
      return { data: null, error: null };
    }

    if (fn === 'nova_search') {
      const query = String(args.query ?? '').trim().toLowerCase();
      const limit = Number(args.match_limit ?? 20);
      if (!query) return { data: [], error: null };
      const hits: Row[] = [];
      const searchTables: Array<{ table: string; kind: string; titleKey: string; bodyKey: string }> = [
        { table: 'conversations', kind: 'conversation', titleKey: 'title', bodyKey: 'title' },
        { table: 'messages', kind: 'message', titleKey: 'role', bodyKey: 'content' },
        { table: 'projects', kind: 'project', titleKey: 'name', bodyKey: 'description' },
        { table: 'documents', kind: 'document', titleKey: 'title', bodyKey: 'content' },
        { table: 'tasks', kind: 'task', titleKey: 'title', bodyKey: 'description' },
        { table: 'knowledge_files', kind: 'knowledge', titleKey: 'name', bodyKey: 'extracted_text' },
      ];
      for (const spec of searchTables) {
        for (const row of readTable(storage, spec.table)) {
          if (userId && row.user_id && row.user_id !== userId) continue;
          const title = String(row[spec.titleKey] ?? '');
          const body = String(row[spec.bodyKey] ?? '');
          if (title.toLowerCase().includes(query) || body.toLowerCase().includes(query)) {
            hits.push({
              id: row.id,
              kind: spec.kind,
              title: title || spec.kind,
              snippet: body.slice(0, 180),
              updated_at: row.updated_at ?? row.created_at ?? nowIso(),
              score: 1,
            });
          }
          if (hits.length >= limit) break;
        }
        if (hits.length >= limit) break;
      }
      return { data: hits, error: null };
    }

    if (fn === 'nova_retrieve_knowledge') {
      const query = String(args.query ?? '').trim().toLowerCase();
      const limit = Number(args.match_limit ?? 5);
      const files = readTable(storage, 'knowledge_files').filter((r) => !userId || r.user_id === userId);
      const matched = files
        .filter((f) => {
          const name = String(f.name ?? '').toLowerCase();
          const text = String(f.extracted_text ?? '').toLowerCase();
          return !query || name.includes(query) || text.includes(query);
        })
        .slice(0, limit)
        .map((f) => ({
          id: f.id,
          name: f.name,
          mime_type: f.mime_type,
          snippet: String(f.extracted_text ?? '').slice(0, 500),
          score: 1,
        }));
      return { data: matched, error: null };
    }

    if (fn === 'community_group_roster') {
      const groupId = args.target_group;
      const members = readTable(storage, 'community_group_members').filter((m) => m.group_id === groupId);
      return { data: members, error: null };
    }

    if (fn === 'community_group_manage') {
      const { target_group, target_user, action } = args;
      const rows = readTable(storage, 'community_group_members');
      if (action === 'remove') {
        writeTable(storage, 'community_group_members', rows.filter((m) => !(m.group_id === target_group && m.user_id === target_user)));
      } else {
        const nextRole = action === 'promote' ? 'admin' : 'member';
        writeTable(
          storage,
          'community_group_members',
          rows.map((m) => (m.group_id === target_group && m.user_id === target_user ? { ...m, role: nextRole } : m)),
        );
      }
      return { data: { ok: true }, error: null };
    }

    if (fn === 'community_review_queue') {
      return { data: [], error: null };
    }

    if (fn === 'community_report_queue') {
      const reports = readTable(storage, 'community_reports').filter((r) => r.status !== 'resolved');
      return { data: reports, error: null };
    }

    if (fn === 'community_review' || fn === 'community_resolve_report') {
      if (fn === 'community_resolve_report') {
        const rows = readTable(storage, 'community_reports');
        writeTable(
          storage,
          'community_reports',
          rows.map((r) => (r.id === args.report_id ? { ...r, status: args.decision ?? 'resolved' } : r)),
        );
      }
      return { data: { ok: true }, error: null };
    }

    return { data: null, error: null };
  };

  const storageApi = {
    from(bucket: string) {
      return {
        async upload(path: string, file: Blob | File | ArrayBuffer | string) {
          let content = '';
          if (typeof file === 'string') {
            content = file;
          } else if (file instanceof Blob) {
            content = await file.text();
          }
          storage.setItem(`${LOCAL_STORAGE_PREFIX}${bucket}:${path}`, content);
          return { data: { path }, error: null };
        },
        async remove(paths: string[]) {
          for (const p of paths) storage.removeItem(`${LOCAL_STORAGE_PREFIX}${bucket}:${p}`);
          return { data: paths, error: null };
        },
        async download(path: string) {
          const content = storage.getItem(`${LOCAL_STORAGE_PREFIX}${bucket}:${path}`) ?? '';
          return { data: new Blob([content], { type: 'text/plain' }), error: null };
        },
        async createSignedUrl(path: string) {
          const content = storage.getItem(`${LOCAL_STORAGE_PREFIX}${bucket}:${path}`) ?? '';
          const blob = new Blob([content], { type: 'text/plain' });
          const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '';
          return { data: { signedUrl: url }, error: null };
        },
        getPublicUrl(path: string) {
          return { data: { publicUrl: `local://${bucket}/${path}` } };
        },
      };
    },
  };

  const client = {
    localOnly: true,
    auth,
    from(table: string) {
      const user = table.startsWith('community_') ? ensureDefaultSession().user.id : undefined;
      return new LocalQueryBuilder(storage, table, user);
    },
    rpc,
    storage: storageApi,
  };

  return client as unknown as SupabaseClient;
}
