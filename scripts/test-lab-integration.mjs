import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCity, predict, replayScores, latestHistory, monthKey } from '../src/lib/earth/cosmoraV3.ts';
import { jump } from '../src/features/beyond/physics.ts';
import { selectCommunityFeed } from '../src/community/feedUtils.ts';
import { createLocalSupabaseClient, LOCAL_AUTH_STORAGE_KEY } from '../src/data/localSupabaseClient.ts';

test('Browser inference reproduces all 360 held-out Python forecasts, without target observations', async () => {
  for (const city of ['colombo', 'kandy', 'jaffna']) {
    const model = await loadCity(city);
    assert.equal(model.city, city);
    assert.equal(model.history.length, 84);
    for (const target of ['temp', 'rain']) {
      const scores = replayScores(model, target);
      assert.equal(scores.replay.length, 60);
      for (const [i, expected] of scores.replay.entries()) {
        const window = model.history.slice(i + 1, i + 24);
        const result = predict(model, target, window, 240 + i);
        assert.ok(Math.abs(result.value - expected) < 0.00001, city + ' ' + target + ' ' + monthKey(i + 240));
      }
      assert.ok(scores.modelError > 0 && scores.seasonalError > 0);
    }
  }
});

test('POWER input excludes partial months, holes and sentinel values at a year boundary', async () => {
  const model = await loadCity('colombo');
  const rows = model.history.map(([T2M, PRECTOTCORR], i) => ({ date: monthKey(216 + i), values: { T2M, PRECTOTCORR } }));
  const now = new Date('2025-01-14T00:00Z');
  rows.push({date:'2025-01', values:{T2M:100, PRECTOTCORR:100}});
  const { end, history } = latestHistory(rows, now);
  assert.equal(monthKey(end), '2025-01');
  assert.deepEqual(history, model.history.slice(-23));
  assert.equal(latestHistory(rows.filter(row => row.date !== '2024-08'), now), null);
  assert.equal(latestHistory(rows, new Date('2025-10-01')), null);
  assert.throws(() => predict(model, 'rain', history.slice(1), end));
  history[10] = [21, -999];
  assert.throws(() => predict(model, 'rain', history, end));
});

test('Gravity lab compares equal-height trajectories and stops at the landing point', () => {
  const earth = jump(5, 45, 9.81), moon = jump(5, 45, 1.62);
  assert.ok(Math.abs(earth.range - 25/9.81) < 1e-9);
  assert.ok(Math.abs(moon.time / earth.time - 9.81/1.62) < 1e-9);
  assert.deepEqual(earth.position(0), [0,0]);
  assert.ok(Math.abs(earth.position(earth.time/2)[1] - earth.height) < 1e-9);
  assert.ok(earth.position(100)[1] < 1e-9);
  assert.throws(() => jump(5,45,0));
});

test('Device posts retain authorship, search matches replies and names, and deletion cleans up', async () => {
  const data = new Map();
  const client = createLocalSupabaseClient({ getItem: k => data.get(k) ?? null,
    setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) });
  const userId = (await client.auth.getUser()).data.user.id;
  await client.from('community_posts').insert({body:'Moon'});
  const {data: posts} = await client.from('community_posts').select();
  assert.equal(posts[0].author_id, userId);
  assert.equal(posts[0].status, 'local');
  const id = posts[0].id;
  await client.from('community_comments').insert({post_id:id,body:'Craters'});
  const {data: comments} = await client.from('community_comments').select();
  const options = { userId, scope:'bookmarks', bookmarks:[id], sort:'latest', query:'crater' };
  assert.deepEqual(selectCommunityFeed(posts,comments,options),posts);
  assert.deepEqual(selectCommunityFeed(posts,comments,{...options,bookmarks:[]}),[]);
  assert.deepEqual(selectCommunityFeed(posts,comments,{...options,query:'astro',names:{[userId]:'Astro'}}),posts);
  const session = data.get(LOCAL_AUTH_STORAGE_KEY);
  data.set(LOCAL_AUTH_STORAGE_KEY,JSON.stringify({user:{id:'other'}}));
  assert.deepEqual((await client.from('community_posts').select()).data,[]);
  data.set(LOCAL_AUTH_STORAGE_KEY,session);
  await client.from('community_posts').delete().eq('id',id);
  assert.deepEqual((await client.from('community_comments').select()).data,[]);
});
