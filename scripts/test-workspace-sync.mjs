/**
 * Cloud synchronisation — engine and outbox tests (Phase 3B).
 *
 * The engine is transport-agnostic, so these tests use an in-memory "cloud" that
 * records every call. That is enough to prove the properties that actually
 * matter: nothing is lost offline, replays do not duplicate, a newer cloud row is
 * never overwritten, and failures are bounded.
 *
 * Run: node --import tsx --test scripts/test-workspace-sync.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Outbox, MAX_ATTEMPTS } from '../src/data/outbox.ts';
import { SyncEngine } from '../src/data/sync.ts';
import { conversationRepo, documentRepo, messageRepo, profileRepo } from '../src/data/repositories.ts';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

/** A tiny fake cloud: rows keyed by table:id, ordered call log. */
function fakeCloud(initial = {}) {
  const rows = new Map(Object.entries(initial));
  const calls = [];
  let failNext = 0;
  return {
    rows,
    calls,
    failTimes(times) {
      failNext = times;
    },
    transport: {
      async fetchUpdatedAt(table, id) {
        calls.push(['fetch', table, id]);
        return rows.get(`${table}:${id}`)?.updated_at ?? null;
      },
      async upsert(table, row) {
        calls.push(['upsert', table, row.id]);
        if (failNext > 0) {
          failNext -= 1;
          throw new Error('network down');
        }
        rows.set(`${table}:${row.id}`, row);
      },
      async insert(table, row) {
        calls.push(['insert', table, row.id]);
        if (failNext > 0) {
          failNext -= 1;
          throw new Error('network down');
        }
        const key = `${table}:${row.id}`;
        if (!rows.has(key)) rows.set(key, row);
      },
      async update(table, id, patch) {
        calls.push(['update', table, id]);
        if (failNext > 0) {
          failNext -= 1;
          throw new Error('network down');
        }
        const key = `${table}:${id}`;
        rows.set(key, { ...(rows.get(key) ?? { id }), ...patch });
      },
      async remove(table, id) {
        calls.push(['delete', table, id]);
        rows.delete(`${table}:${id}`);
      },
    },
  };
}

function enqueue(outbox, input, ownerId = 'u1') {
  const ownerField = input.table === 'profiles' ? { id: ownerId } : { user_id: ownerId };
  const payload = input.operation === 'upsert' || input.operation === 'insert'
    ? { ...ownerField, ...(input.payload ?? {}) }
    : input.payload;
  return outbox.enqueue({ ...input, ownerId, payload });
}

function newEngine(cloud, storage, options = {}) {
  const outbox = new Outbox(storage);
  const events = [];
  const engine = new SyncEngine({
    outbox,
    userId: options.userId ?? 'u1',
    transport: cloud.transport,
    onEvent: (event) => events.push(event),
    isOnline: options.isOnline ?? (() => true),
    batchSize: options.batchSize,
  });
  return { engine, outbox, events };
}

test('the outbox keeps one entry per row and preserves the base version', () => {
  const storage = memoryStorage();
  const outbox = new Outbox(storage);

  assert.equal(
    enqueue(outbox, {
      table: 'tasks',
      id: 't1',
      operation: 'upsert',
      payload: { id: 't1', title: 'a' },
      baseUpdatedAt: '2026-01-01T00:00:00.000Z',
    }),
    'added',
  );
  assert.equal(
    enqueue(outbox, {
      table: 'tasks',
      id: 't1',
      operation: 'upsert',
      payload: { id: 't1', title: 'b' },
      baseUpdatedAt: '2026-01-01T00:00:00.000Z',
    }),
    'replaced',
  );

  const entries = outbox.list();
  assert.equal(entries.length, 1, 'one entry per (table, id)');
  assert.equal(entries[0].payload.title, 'b', 'newest payload wins');
  assert.equal(entries[0].baseUpdatedAt, '2026-01-01T00:00:00.000Z');

  // A queued delete supersedes a queued upsert of the same row.
  enqueue(outbox, { table: 'tasks', id: 't1', operation: 'delete' });
  assert.equal(outbox.list()[0].operation, 'delete');
  enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1' } });
  assert.equal(outbox.list()[0].baseUpdatedAt, '2026-01-01T00:00:00.000Z', 'base kept across ops');
});

test('the outbox refuses to claim durable work when only ephemeral memory is available', () => {
  const storage = memoryStorage();
  storage.persistent = false;
  const outbox = new Outbox(storage);
  assert.equal(
    enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1' } }),
    'failed',
  );
  assert.equal(outbox.size(), 0);
});

test('partial updates coalesce without losing the original conflict version', () => {
  const outbox = new Outbox(memoryStorage());
  const base = '2026-01-01T00:00:00.000Z';
  enqueue(outbox, {
    table: 'conversations',
    id: 'c1',
    operation: 'update',
    payload: { title: 'Renamed' },
    baseUpdatedAt: base,
  });
  enqueue(outbox, {
    table: 'conversations',
    id: 'c1',
    operation: 'update',
    payload: { pinned: true },
    baseUpdatedAt: '2026-02-01T00:00:00.000Z',
  });

  const [entry] = outbox.list('u1');
  assert.equal(entry.operation, 'update');
  assert.deepEqual(entry.payload, { title: 'Renamed', pinned: true });
  assert.equal(entry.baseUpdatedAt, base);
});

test('the same row id is isolated by owner and each engine drains only its account', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud();
  const outbox = new Outbox(storage);
  enqueue(outbox, {
    table: 'tasks',
    id: 'shared-id',
    operation: 'upsert',
    payload: { id: 'shared-id', title: 'A row' },
  }, 'u1');
  enqueue(outbox, {
    table: 'tasks',
    id: 'shared-id',
    operation: 'upsert',
    payload: { id: 'shared-id', title: 'B row' },
  }, 'u2');
  assert.equal(outbox.size(), 2, 'row ids do not collide across accounts');

  const first = new SyncEngine({ outbox, userId: 'u1', transport: cloud.transport });
  await first.flush();
  assert.equal(cloud.rows.get('tasks:shared-id').title, 'A row');
  assert.equal(outbox.size('u1'), 0);
  assert.equal(outbox.size('u2'), 1, 'the other account remains queued');

  const second = new SyncEngine({ outbox, userId: 'u2', transport: cloud.transport });
  await second.flush();
  assert.equal(cloud.rows.get('tasks:shared-id').title, 'B row');
  assert.equal(outbox.size(), 0);
});

test('repository create is durable before a network failure and returns its local row', async () => {
  const outbox = new Outbox(memoryStorage());
  let queuedHookCalls = 0;
  const client = {
    from(table) {
      assert.ok(table === 'conversations' || table === 'messages');
      return {
        insert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: { message: 'Failed to fetch' } }),
          }),
        }),
      };
    },
  };
  const writeOptions = {
    outbox,
    ownerId: 'u1',
    onQueued: () => { queuedHookCalls += 1; },
  };
  const repository = conversationRepo(client, writeOptions);

  const row = await repository.create('u1', { id: 'offline-c1', title: 'Saved offline' });
  assert.equal(row.id, 'offline-c1');
  assert.equal(row.title, 'Saved offline');
  const message = await messageRepo(client, writeOptions).create('u1', {
    id: 'offline-m1',
    conversationId: row.id,
    role: 'user',
    content: 'The message stays in the queue.',
  });
  assert.equal(message.id, 'offline-m1');
  assert.equal(message.seq, 0, 'queued messages use an explicitly provisional sequence');
  assert.equal(outbox.size('u1'), 2, 'failed cloud writes remain durable');
  assert.equal(outbox.entriesFor('u1', 'conversations')[0].payload.user_id, 'u1');
  assert.equal(outbox.entriesFor('u1', 'messages')[0].payload.user_id, 'u1');
  assert.equal(queuedHookCalls, 2, 'the provider is asked to flush after each request settles');
});

test('profile patches and append-only revisions use owner-scoped queue operations', async () => {
  const outbox = new Outbox(memoryStorage());
  const networkError = { message: 'Failed to fetch' };
  const profileClient = {
    from(table) {
      assert.equal(table, 'profiles');
      return {
        update: () => ({
          eq: () => ({
            select: () => ({ maybeSingle: async () => ({ data: null, error: networkError }) }),
          }),
        }),
      };
    },
  };
  await profileRepo(profileClient, { outbox, ownerId: 'u1' }).update(
    'u1',
    { preferred_provider: 'local' },
    '2026-03-01T00:00:00.000Z',
  );
  const [profileEntry] = outbox.entriesFor('u1', 'profiles');
  assert.equal(profileEntry.operation, 'update');
  assert.deepEqual(profileEntry.payload, { preferred_provider: 'local' });

  const documentClient = {
    from(table) {
      assert.equal(table, 'document_revisions');
      return { insert: async () => ({ error: networkError }) };
    },
  };
  await documentRepo(documentClient, { outbox, ownerId: 'u1' }).addRevision('doc-1', 'u1', 'Revision');
  const [revisionEntry] = outbox.entriesFor('u1', 'document_revisions');
  assert.equal(revisionEntry.operation, 'insert');
  assert.equal(revisionEntry.payload.user_id, 'u1');
  assert.equal(revisionEntry.payload.document_id, 'doc-1');
});

test('offline flushes send nothing and keep everything queued', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud();
  const { engine, outbox } = newEngine(cloud, storage, { isOnline: () => false });

  enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1' } });
  const summary = await engine.flush();

  assert.equal(summary.status, 'offline');
  assert.equal(summary.pushed, 0);
  assert.equal(summary.remaining, 1);
  assert.equal(cloud.calls.length, 0, 'no network calls while offline');
  assert.equal(summary.events[0].type, 'offline');
});

test('a drained queue is idempotent: replaying the same writes creates no duplicates', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud();
  const { engine, outbox } = newEngine(cloud, storage);

  const payload = { id: 'doc-1', user_id: 'u1', title: 'Notes', updated_at: '2026-02-02T00:00:00.000Z' };
  enqueue(outbox, { table: 'documents', id: 'doc-1', operation: 'upsert', payload });

  const first = await engine.flush();
  assert.equal(first.status, 'ok');
  assert.equal(first.pushed, 1);
  assert.equal(outbox.size(), 0, 'entry removed only after the server confirmed');
  assert.equal(cloud.rows.size, 1);

  // Same row queued again (e.g. the user hit save twice across a reconnect).
  enqueue(outbox, { table: 'documents', id: 'doc-1', operation: 'upsert', payload });
  await engine.flush();
  assert.equal(cloud.rows.size, 1, 'upsert by primary key, not an insert');
});

test('a newer cloud row is never overwritten — the conflict is reported instead', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud({
    'documents:doc-1': {
      id: 'doc-1',
      title: 'Cloud version',
      updated_at: '2026-03-03T00:00:00.000Z',
    },
  });
  const { engine, outbox, events } = newEngine(cloud, storage);

  enqueue(outbox, {
    table: 'documents',
    id: 'doc-1',
    operation: 'upsert',
    payload: { id: 'doc-1', title: 'My stale edit', updated_at: '2026-03-01T00:00:00.000Z' },
    baseUpdatedAt: '2026-03-01T00:00:00.000Z',
  });

  const summary = await engine.flush();

  assert.equal(summary.conflicts, 1);
  assert.equal(summary.pushed, 0);
  assert.equal(cloud.rows.get('documents:doc-1').title, 'Cloud version', 'cloud row untouched');
  assert.equal(outbox.size(), 0, 'the stale edit is not retried forever');
  const conflict = events.find((event) => event.type === 'conflict');
  assert.ok(conflict);
  assert.equal(conflict.server, '2026-03-03T00:00:00.000Z');
});

test('an edit based on the current cloud row is written normally', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud({
    'tasks:t1': { id: 't1', title: 'old', updated_at: '2026-03-03T00:00:00.000Z' },
  });
  const { engine, outbox } = newEngine(cloud, storage);

  enqueue(outbox, {
    table: 'tasks',
    id: 't1',
    operation: 'upsert',
    payload: { id: 't1', title: 'new' },
    baseUpdatedAt: '2026-03-03T00:00:00.000Z',
  });

  const summary = await engine.flush();
  assert.equal(summary.pushed, 1);
  assert.equal(cloud.rows.get('tasks:t1').title, 'new');
});

test('queued updates replay as patches and preserve untouched server fields', async () => {
  const storage = memoryStorage();
  const base = '2026-03-03T00:00:00.000Z';
  const cloud = fakeCloud({
    'documents:doc-1': {
      id: 'doc-1',
      user_id: 'u1',
      title: 'Old title',
      content: 'Keep this body',
      updated_at: base,
    },
  });
  const { engine, outbox } = newEngine(cloud, storage);
  enqueue(outbox, {
    table: 'documents',
    id: 'doc-1',
    operation: 'update',
    payload: { title: 'New title' },
    baseUpdatedAt: base,
  });

  const summary = await engine.flush();
  assert.equal(summary.pushed, 1);
  assert.equal(cloud.rows.get('documents:doc-1').title, 'New title');
  assert.equal(cloud.rows.get('documents:doc-1').content, 'Keep this body');
  assert.ok(cloud.calls.some((call) => call[0] === 'update'));
});

test('failures stay queued, retry, then dead-letter instead of looping forever', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud();
  const { engine, outbox, events } = newEngine(cloud, storage);

  cloud.failTimes(1);
  enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1', title: 'x' } });

  const first = await engine.flush();
  assert.equal(first.failed, 1);
  assert.equal(outbox.size(), 1, 'the write is not lost');
  assert.equal(outbox.list()[0].attempts, 1);
  assert.equal(events.filter((event) => event.type === 'retry').length, 1);

  // Keep failing until the attempt cap is reached.
  cloud.failTimes(MAX_ATTEMPTS);
  for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt += 1) await engine.flush();

  assert.equal(outbox.list()[0].deadLettered, true, 'dead-lettered after the cap');
  const dead = events.filter((event) => event.type === 'dead-letter');
  assert.equal(dead.length, 1);
  assert.equal(dead[0].table, 'tasks');

  const attemptsSoFar = cloud.calls.filter((call) => call[0] === 'upsert').length;
  const afterDeath = await engine.flush();
  assert.equal(afterDeath.status, 'partial', 'dead letters stay visible on later flushes');
  assert.equal(afterDeath.deadLettered, 1);
  assert.equal(afterDeath.remaining, 1);
  assert.equal(afterDeath.pushed, 0);
  assert.equal(
    cloud.calls.filter((call) => call[0] === 'upsert').length,
    attemptsSoFar,
    'a dead-lettered entry is never retried again',
  );
});

test('deletes are pushed once and the queue survives a page reload', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud({ 'tasks:t1': { id: 't1', title: 'x', updated_at: '2026-01-01T00:00:00.000Z' } });
  const first = newEngine(cloud, storage);

  enqueue(first.outbox, { table: 'tasks', id: 't1', operation: 'delete' });
  // Reload: a brand-new engine over the same storage must still see the work.
  const second = newEngine(cloud, storage);
  assert.equal(second.outbox.size(), 1, 'queue is durable');

  const summary = await second.engine.flush();
  assert.equal(summary.pushed, 1);
  assert.equal(cloud.rows.has('tasks:t1'), false, 'row removed');
  assert.equal(second.outbox.size(), 0);
});

test('the queue is capped and the oldest entries are dropped', () => {
  const storage = memoryStorage();
  const outbox = new Outbox(storage, 3);

  enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1' } });
  enqueue(outbox, { table: 'tasks', id: 't2', operation: 'upsert', payload: { id: 't2' } });
  enqueue(outbox, { table: 'tasks', id: 't3', operation: 'upsert', payload: { id: 't3' } });
  const outcome = enqueue(outbox, { table: 'tasks', id: 't4', operation: 'upsert', payload: { id: 't4' } });

  assert.equal(outcome, 'dropped');
  const ids = outbox.list().map((entry) => entry.id);
  assert.deepEqual(ids, ['t2', 't3', 't4'], 'oldest dropped, newest kept');
});

test('pending counts separate upserts, deletes and dead letters', async () => {
  const storage = memoryStorage();
  const cloud = fakeCloud();
  const { outbox } = newEngine(cloud, storage);

  enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1' } });
  enqueue(outbox, { table: 'tasks', id: 't2', operation: 'delete' });
  outbox.fail('u1:tasks:t2', 'boom');

  const pending = outbox.pending();
  assert.equal(pending.upserts, 1);
  assert.equal(pending.updates, 0);
  assert.equal(pending.deletes, 1);
  assert.equal(pending.dead, 0, 'one failure is not a dead letter yet');
});

test('a corrupt queue is ignored rather than crashing the app', () => {
  const storage = memoryStorage();
  storage.setItem('nova_sync_outbox_v1', '{not json');
  const outbox = new Outbox(storage);
  assert.deepEqual(outbox.list(), []);
  assert.equal(
    enqueue(outbox, { table: 'tasks', id: 't1', operation: 'upsert', payload: { id: 't1' } }),
    'added',
  );
  assert.equal(outbox.size(), 1);
});
