import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { shimSql } from './helpers/supabase-shim.mjs';

const directory = new URL('../supabase/migrations/', import.meta.url);
const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();

test('forward migrations have unique full timestamps and exclude manual rollbacks', () => {
  assert.ok(files.length >= 9);
  assert.equal(new Set(files.map(name => name.split('_')[0])).size, files.length);
  for (const name of files) {
    assert.match(name, /^\d{14}_[a-z0-9_]+\.sql$/);
    assert.doesNotMatch(name, /rollback/i);
  }
});

test('the complete discovered forward sequence installs on a clean database', async () => {
  const db = new PGlite();
  try {
    await db.exec(shimSql);
    for (const name of files) {
      try { await db.exec(await readFile(new URL(name, directory), 'utf8')); }
      catch (error) { throw new Error(`Migration ${name}: ${error.message}`, { cause: error }); }
    }
    for (const table of ['profiles', 'messages', 'life_memories', 'guardian_runs', 'community_dm_messages', 'news_snapshots']) {
      const result = await db.query('select to_regclass($1) as name', [`public.${table}`]);
      assert.equal(result.rows[0].name, table);
    }
  } finally { await db.close(); }
});
