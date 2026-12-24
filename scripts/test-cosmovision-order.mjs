/**
 * CosmoVision lists the newest videos first. The All tab is the part that can go
 * wrong: it merges two separately paged feeds (YouTube and community), so this
 * renders the real page in jsdom and reads the cards back, before and after
 * "Load more". fetch is stubbed; no network, key or browser.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-cosmovision-order.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { JSDOM } from 'jsdom';

registerHooks({
  load(url, context, nextLoad) {
    return url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : nextLoad(url, context);
  }
});

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://example.test/cosmovision' });
const { window } = dom;
for (const key of ['window', 'document', 'navigator', 'location', 'history', 'HTMLElement', 'Element', 'Node', 'Event', 'localStorage', 'getComputedStyle']) {
  Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true });
}
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.matchMedia = window.matchMedia;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const video = (id, publishedAt, extra = {}) => ({ id, title: id, description: '', channelTitle: 'Channel', officialAgency: false, publishedAt, ...extra });
const youtubePages = {
  '': { items: [video('yt-2026-dec', '2026-12-20T00:00:00Z'), video('yt-2026-mar', '2026-03-01T00:00:00Z')], nextPageToken: 'y.second' },
  'y.second': { items: [video('yt-2025-jun', '2025-06-01T00:00:00Z')], nextPageToken: null }
};
const community = [
  video('cm-2026-jun', '2026-06-01T00:00:00Z', { communityId: '00000000-0000-4000-8000-000000000001' }),
  video('cm-2025-jan', '2025-01-01T00:00:00Z', { communityId: '00000000-0000-4000-8000-000000000002' })
];
const requests = [];
globalThis.fetch = window.fetch = async (input) => {
  const url = new URL(String(input), window.location.href);
  requests.push(url);
  const body = url.pathname === '/api/community/videos'
    ? { items: community, nextPageToken: null, source: 'community' }
    : { ...youtubePages[url.searchParams.get('pageToken') ?? ''], source: 'youtube' };
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
};

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { I18nextProvider } = await import('react-i18next');
const i18n = (await import('../src/i18n.ts')).default;
await i18n.changeLanguage('en');
const SpaceShortsPage = (await import('../src/features/space-shorts/SpaceShortsPage.tsx')).default;
const { newestFirst } = await import('../src/features/space-shorts/newestFirst.ts');

const titles = () => [...window.document.querySelectorAll('.ss-video-card h3')].map((node) => node.textContent);
async function waitFor(predicate, message) {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > 4000) throw new Error(`timed out waiting for ${message}; cards: ${titles().join(', ')}`);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
  }
}

test('undated videos follow dated ones and keep their own order', () => {
  const list = [video('starter-one'), video('old', '2024-01-01T00:00:00Z'), video('starter-two', 'not a date'), video('new', '2026-01-01T00:00:00Z')];
  assert.deepEqual(newestFirst(list).map((item) => item.id), ['new', 'old', 'starter-one', 'starter-two']);
  assert.deepEqual(list.map((item) => item.id), ['starter-one', 'old', 'starter-two', 'new'], 'input is not reordered');
});

async function renderPage(path) {
  window.history.replaceState(null, '', path);
  const host = window.document.body.appendChild(window.document.createElement('div'));
  const root = createRoot(host);
  await act(async () => {
    root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(SpaceShortsPage)));
  });
  return { host, unmount: async () => { await act(async () => { root.unmount(); }); host.remove(); } };
}
const clipsComeFirst = (host) => Boolean(host.querySelector('.reel').compareDocumentPosition(host.querySelector('.ss-results')) & window.Node.DOCUMENT_POSITION_FOLLOWING);

test('the packaged clips follow the feed, unless a link names one of them', async () => {
  for (const [path, expected] of [['/cosmovision', false], ['/cosmovision?view=shorts', false], ['/cosmovision?clip=moon', true]]) {
    const page = await renderPage(path);
    await waitFor(() => titles().length > 0, path);
    assert.equal(clipsComeFirst(page.host), expected, path);
    await page.unmount();
  }
});

test('the All tab interleaves YouTube and community videos newest first, including later pages', async () => {
  const { host, unmount } = await renderPage('/cosmovision');
  await waitFor(() => titles().length === 4, 'the first page');
  assert.deepEqual(titles(), ['yt-2026-dec', 'cm-2026-jun', 'yt-2026-mar', 'cm-2025-jan']);

  const loadMore = [...host.querySelectorAll('.ss-results-footer button')].find((button) => button.textContent.includes(i18n.t('ssLoadMore')));
  await act(async () => { loadMore.click(); });
  await waitFor(() => titles().length === 5, 'the second page');
  assert.deepEqual(titles(), ['yt-2026-dec', 'cm-2026-jun', 'yt-2026-mar', 'yt-2025-jun', 'cm-2025-jan']);
  assert.ok(requests.some((url) => url.searchParams.get('pageToken') === 'y.second'));
  await unmount();
});
