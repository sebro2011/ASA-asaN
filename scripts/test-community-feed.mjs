import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectCommunityFeed } from '../src/community/feedUtils.ts';

const posts = [
  { id: 'p-old', author_id: 'u1', body: 'Mars observations from winter', created_at: '2026-01-01T00:00:00Z' },
  { id: 'p-new', author_id: 'u2', body: 'A bright comet tonight', created_at: '2026-03-01T00:00:00Z' },
  { id: 'p-talk', author_id: 'u1', body: 'Mars and a question for the group', created_at: '2026-02-01T00:00:00Z' }
];
const comments = [
  { post_id: 'p-old' }, { post_id: 'p-new' }, { post_id: 'p-talk' },
  { post_id: 'p-talk' }, { post_id: 'p-talk' }
];

const options = (overrides = {}) => ({ query: '', scope: 'all', sort: 'latest', userId: 'u1', ...overrides });

test('community feed defaults to recent posts and searches text case-insensitively', () => {
  assert.deepEqual(selectCommunityFeed(posts, comments, options()).map((post) => post.id), ['p-new', 'p-talk', 'p-old']);
  assert.deepEqual(selectCommunityFeed(posts, comments, options({ query: 'MARS' })).map((post) => post.id), ['p-talk', 'p-old']);
});

test('community feed scopes to the signed-in author and handles anonymous scope safely', () => {
  assert.deepEqual(selectCommunityFeed(posts, comments, options({ scope: 'mine' })).map((post) => post.id), ['p-talk', 'p-old']);
  assert.deepEqual(selectCommunityFeed(posts, comments, options({ scope: 'mine', userId: null })), []);
});

test('most discussed uses visible comment counts and breaks ties by newest first', () => {
  assert.deepEqual(selectCommunityFeed(posts, comments, options({ sort: 'discussed' })).map((post) => post.id), ['p-talk', 'p-new', 'p-old']);
});

test('sorting leaves the source post list unchanged', () => {
  const originalOrder = posts.map((post) => post.id);
  selectCommunityFeed(posts, comments, options({ sort: 'discussed' }));
  assert.deepEqual(posts.map((post) => post.id), originalOrder);
});
