/**
 * Space News surface tests — DOM, no network.
 *
 * The contract under test is honesty:
 *   - only configured providers appear as live; a keyless provider says so and
 *     is never called;
 *   - every story shows the publisher and links out; nothing is invented when a
 *     feed is empty or down;
 *   - "Ask NOVA" quotes only the title/summary the server delivered.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-workspace-news.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

function installDom() {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><div id="root"></div></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: false,
  });
  const { window } = dom;
  window.scrollTo = () => {};
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
  window.Element.prototype.scrollIntoView = () => {};

  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    MouseEvent: window.MouseEvent,
    KeyboardEvent: window.KeyboardEvent,
    localStorage: window.localStorage,
    sessionStorage: window.sessionStorage,
    getComputedStyle: window.getComputedStyle,
    requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    matchMedia: window.matchMedia,
  })) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }

  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  return dom;
}

const NEWS_BODY = {
  ok: true,
  items: [
    {
      id: 'spaceflight-1',
      title: 'Webb measures a rocky exoplanet atmosphere',
      summary: 'Transmission spectra hint at a thin atmosphere around a nearby super-Earth.',
      url: 'https://example.org/webb-exoplanet',
      imageUrl: 'https://cdn.example.org/webb.jpg',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      sourceId: 'spaceflight',
      sourceLabel: 'Spaceflight Now',
      publishedAt: '2026-11-07T09:00:00Z',
      kind: 'news',
    },
    {
      id: 'guardian-2',
      title: 'Black hole jet traced to its launch point',
      summary: 'Radio interferometry pins the jet base within a few Schwarzschild radii.',
      url: 'https://example.org/black-hole-jet',
      imageUrl: null,
      videoUrl: null,
      sourceId: 'guardian',
      sourceLabel: 'The Guardian',
      publishedAt: '2026-11-06T12:00:00Z',
      kind: 'news',
    },
  ],
  sources: [
    { id: 'spaceflight', label: 'Spaceflight News', kind: 'news', envVar: null, docs: 'https://x', configured: true, state: 'ok', count: 1 },
    { id: 'gnews', label: 'GNews', kind: 'news', envVar: 'GNEWS_API_KEY', docs: 'https://x', configured: false, state: 'unconfigured', count: 0 },
    { id: 'guardian', label: 'The Guardian', kind: 'news', envVar: 'GUARDIAN_API_KEY', docs: 'https://x', configured: true, state: 'ok', count: 1 },
  ],
  generatedAt: '2026-11-08T10:00:00Z',
};

const PAPERS_BODY = {
  ok: true,
  items: [
    {
      id: 'arxiv-2611.00001',
      title: 'Probing reionization with 21cm tomography',
      summary: 'We present a new limit on the epoch of reionization.',
      url: 'https://arxiv.org/abs/2611.00001v1',
      authors: ['A. Astronomer', 'B. Cosmologist'],
      publishedAt: '2026-11-07T18:00:00Z',
      categories: ['astro-ph.CO'],
      kind: 'paper',
    },
  ],
};

const VIDEO_BODY = {
  source: 'curated',
  nextPageToken: null,
  items: [
    {
      id: 'dQw4w9WgXcQ',
      title: 'Artemis II: Into the Path of Solar Eruptions',
      description: 'How solar eruptions can affect a lunar mission and its crew.',
      channelTitle: 'NASA Goddard',
      publishedAt: '2026-11-05T12:00:00Z',
      durationSeconds: 754,
      officialAgency: true,
    },
    {
      id: 'bX0hv0EFKnI',
      title: 'NASA Simulation’s Plunge Into a Black Hole',
      description: '',
      channelTitle: 'NASA Goddard',
      officialAgency: false,
    },
  ],
};

function stubFetch({ news = NEWS_BODY, newsStatus = 200, papers = PAPERS_BODY, papersStatus = 200, videos = VIDEO_BODY, videosStatus = 200 } = {}) {
  const calls = [];
  globalThis.fetch = async (url) => {
    const target = String(url);
    calls.push(target);
    if (target.includes('/api/space-videos')) {
      return { ok: videosStatus >= 200 && videosStatus < 300, status: videosStatus, json: async () => videos };
    }
    const status = target.includes('/papers') ? papersStatus : newsStatus;
    const body = target.includes('/papers') ? papers : news;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  };
  return calls;
}

async function mountNews() {
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider } = await import('react-i18next');
  const { default: i18n } = await import('../src/i18n.ts');
  const { default: NewsSurface } = await import('../src/workspace/news/NewsSurface.tsx');

  window.history.replaceState({}, '', '/news');
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(NewsSurface)));
  });
  await settle(act, 60);

  return {
    act,
    i18n,
    text: () => document.body.textContent || '',
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
    },
  };
}

async function settle(act, ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

test('configured sources render as live, keyless ones say so and are never called', async () => {
  const dom = installDom();
  try {
    const calls = stubFetch();
    const app = await mountNews();

    const chips = [...document.querySelectorAll('.nova-news-source')];
    const text = chips.map((chip) => chip.textContent || '');
    const gnews = chips.find((chip) => /GNews/.test(chip.textContent || ''));
    assert.ok(gnews, 'the keyless provider is still listed');
    assert.match(gnews.className, /nova-news-source--off/);
    assert.match(gnews.textContent, /no key/);
    assert.match(gnews.getAttribute('title') || '', /GNEWS_API_KEY/, 'the UI names the env var to set');
    assert.ok(text.some((entry) => /Spaceflight News/.test(entry) && /live/.test(entry)));
    assert.equal(calls.filter((url) => url.includes('gnews')).length, 0, 'a keyless provider is never called');

    // Only the two routes the surface owns are fetched.
    assert.equal(calls.length, 2);
    assert.ok(calls.some((url) => url.startsWith('/api/news?topic=all')));
    assert.ok(calls.some((url) => url.startsWith('/api/news/papers')));
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('stories render with their publisher, an outbound link and a grounded Ask NOVA', async () => {
  const dom = installDom();
  try {
    stubFetch();
    window.sessionStorage.clear();
    const app = await mountNews();

    const cards = [...document.querySelectorAll('.nova-news-card')];
    assert.equal(cards.length, 2);
    assert.match(cards[0].textContent, /Webb measures a rocky exoplanet atmosphere/);
    assert.match(cards[0].textContent, /Spaceflight Now/);

    const links = [...cards[0].querySelectorAll('a')];
    const outbound = links.find((link) => link.getAttribute('href') === 'https://example.org/webb-exoplanet');
    assert.ok(outbound, 'the headline links to the publisher');
    assert.equal(outbound.getAttribute('target'), '_blank');
    assert.match(outbound.getAttribute('rel') || '', /noopener/);

    const ask = [...cards[0].querySelectorAll('button')].find((node) => /Ask NOVA/.test(node.textContent || ''));
    assert.ok(ask, 'each story can be handed to the AI');
    await app.act(async () => {
      ask.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 40);

    const prompt = window.sessionStorage.getItem('nova_pending_prompt') || '';
    assert.match(prompt, /Webb measures a rocky exoplanet atmosphere/);
    assert.match(prompt, /Spaceflight Now/);
    assert.match(prompt, /Transmission spectra/);
    assert.equal(window.sessionStorage.getItem('nova_pending_thinking'), 'thinking');
    assert.equal(window.location.pathname, '/chat');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('every story shows its publisher photo, and a photo-less story shows a labelled frame', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();

    const cards = [...document.querySelectorAll('.nova-news-card')];
    assert.equal(cards.length, 2);

    // A story with a photo renders it in a lazy, referrer-free <img>.
    const photo = cards[0].querySelector('img[data-news-photo="spaceflight-1"]');
    assert.ok(photo, 'the delivered imageUrl is rendered');
    assert.equal(photo.getAttribute('src'), 'https://cdn.example.org/webb.jpg');
    assert.equal(photo.getAttribute('loading'), 'lazy');
    assert.equal(photo.getAttribute('decoding'), 'async');
    assert.equal(photo.getAttribute('referrerpolicy'), 'no-referrer');
    assert.equal(photo.getAttribute('alt'), '', 'the adjacent headline carries the text alternative');
    assert.match(photo.className, /nova-news-card__image/);

    // A story the publisher sent without a picture keeps the same frame and
    // names the source instead of showing a broken image.
    assert.equal(cards[1].querySelector('img'), null, 'no image element is invented');
    const frame = cards[1].querySelector('.nova-news-card__image--fallback');
    assert.ok(frame, 'the empty photo slot is filled with a labelled frame');
    assert.match(frame.textContent, /The Guardian/);
    assert.equal(frame.getAttribute('aria-hidden'), 'true', 'the source name is not announced twice');

    // A URL that stops answering degrades to that frame instead of a broken icon.
    await app.act(async () => {
      photo.dispatchEvent(new window.Event('error', { bubbles: false }));
    });
    const swapped = cards[0].querySelector('.nova-news-card__image--fallback');
    assert.ok(swapped, 'a failed load falls back to the labelled frame');
    assert.match(swapped.textContent, /Spaceflight Now/);
    assert.equal(cards[0].querySelector('img'), null);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the ticker shows the active story photo and swaps it with the headline', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();
    const ticker = document.querySelector('.nova-news-ticker');
    assert.ok(ticker);

    const first = ticker.querySelector('img.nova-news-ticker__photo');
    assert.ok(first, 'the featured headline carries its photo');
    assert.equal(first.getAttribute('src'), 'https://cdn.example.org/webb.jpg');
    assert.equal(first.getAttribute('referrerpolicy'), 'no-referrer');

    const next = ticker.querySelector('[aria-label="Next headline"]');
    await app.act(async () => next.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    assert.match(ticker.textContent, /Black hole jet traced to its launch point/);
    assert.equal(ticker.querySelector('img.nova-news-ticker__photo'), null, 'the second story has no photo');
    const frame = ticker.querySelector('.nova-news-ticker__photo--fallback');
    assert.ok(frame, 'the photo slot is kept for a story without one');
    assert.equal(frame.getAttribute('aria-hidden'), 'true');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the featured news ticker uses real headlines and has accessible manual controls', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();
    const ticker = document.querySelector('.nova-news-ticker');
    assert.ok(ticker, 'the ticker is shown when provider headlines are available');
    assert.match(ticker.textContent, /Webb measures a rocky exoplanet atmosphere/);
    assert.match(ticker.textContent, /Spaceflight Now/);
    assert.equal(ticker.querySelector('a')?.getAttribute('href'), 'https://example.org/webb-exoplanet');

    const next = ticker.querySelector('[aria-label="Next headline"]');
    assert.ok(next);
    await app.act(async () => next.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    assert.match(ticker.textContent, /Black hole jet traced to its launch point/);

    const pause = ticker.querySelector('[aria-label="Pause ticker"]');
    assert.ok(pause);
    await app.act(async () => pause.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    const resume = ticker.querySelector('[aria-label="Resume ticker"]');
    assert.ok(resume);
    assert.equal(resume.getAttribute('aria-pressed'), 'true');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the ticker includes every space headline returned by the full feed request', async () => {
  const dom = installDom();
  try {
    const headlines = Array.from({ length: 8 }, (_, index) => ({
      ...NEWS_BODY.items[0],
      id: `spaceflight-${index + 1}`,
      title: `Deep space update ${index + 1}`,
    }));
    const calls = stubFetch({ news: { ...NEWS_BODY, items: headlines } });
    const app = await mountNews();
    const ticker = document.querySelector('.nova-news-ticker');
    assert.ok(ticker);
    assert.ok(calls.some((url) => url.includes('/api/news?topic=all&limit=30')));
    assert.match(ticker.querySelector('.nova-news-ticker__position')?.textContent || '', /1 of 8/);

    const next = ticker.querySelector('[aria-label="Next headline"]');
    await app.act(async () => {
      for (let index = 1; index < headlines.length; index += 1) {
        next.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      }
    });
    assert.match(ticker.textContent, /Deep space update 8/);
    assert.match(ticker.querySelector('.nova-news-ticker__position')?.textContent || '', /8 of 8/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('an empty feed says so instead of showing filler', async () => {
  const dom = installDom();
  try {
    stubFetch({ news: { ok: true, items: [], sources: NEWS_BODY.sources, generatedAt: '2026-11-08T10:00:00Z' } });
    const app = await mountNews();

    assert.equal(document.querySelectorAll('.nova-news-card').length, 0);
    assert.equal(document.querySelector('.nova-news-ticker'), null, 'no ticker headline is invented when the feed is empty');
    assert.match(app.text(), /No headlines right now/);
    assert.match(app.text(), /nothing is filled in for you/i);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a failed feed offers a retry that refetches', async () => {
  const dom = installDom();
  try {
    const calls = stubFetch({ news: { ok: false, code: 'upstream' }, newsStatus: 502 });
    const app = await mountNews();

    assert.match(app.text(), /news feed could not be reached/);
    const before = calls.length;
    const retry = [...document.querySelectorAll('button')].find((node) => /Retry/.test(node.textContent || ''));
    assert.ok(retry, 'a retry button is offered');
    await app.act(async () => {
      retry.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 60);
    assert.ok(calls.length > before, 'retry performs a new request');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('NASA live news and APOD stay available from the dedicated collection', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();
    const nasaTab = [...document.querySelectorAll('button')].find((node) => /NASA live/.test(node.textContent || ''));
    assert.ok(nasaTab, 'the previous NASA feed has a dedicated collection');
    await app.act(async () => nasaTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 80);
    assert.match(document.querySelector('#nova-news-panel-nasa')?.textContent || '', /Space News & NASA APOD/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('NASA Images archive and sky events have dedicated news collections', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();
    const archiveTab = [...document.querySelectorAll('button')].find((node) => /NASA archive/.test(node.textContent || ''));
    assert.ok(archiveTab);
    await app.act(async () => archiveTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 100);
    assert.match(document.querySelector('#nova-news-panel-archive')?.textContent || '', /NASA Decade News/);

    const eventsTab = [...document.querySelectorAll('button')].find((node) => /Sky events/.test(node.textContent || ''));
    assert.ok(eventsTab);
    await app.act(async () => eventsTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 100);
    assert.match(document.querySelector('#nova-news-panel-events')?.textContent || '', /Astronomical Event Calendar/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a story that published a video plays it in place; a story without one does not', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();

    const [withVideo, withoutVideo] = [...document.querySelectorAll('.nova-news-card')];
    assert.match(withVideo.querySelector('.nova-news-card__meta').textContent, /Video/, 'the card says it has a video');
    const play = withVideo.querySelector('button.nova-news-card__play');
    assert.ok(play, 'the play button exists only because the source sent a video');
    assert.equal(play.getAttribute('aria-label'), 'Play video');

    assert.equal(withoutVideo.querySelector('button.nova-news-card__play'), null, 'no play button where there is no video');
    assert.equal(/Video/.test(withoutVideo.querySelector('.nova-news-card__meta').textContent), false);

    await app.act(async () => play.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    const frame = withVideo.querySelector('.nova-news-card__video iframe');
    assert.ok(frame, 'playback starts in the card');
    assert.equal(frame.getAttribute('src'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0');
    assert.equal(frame.getAttribute('title'), 'Webb measures a rocky exoplanet atmosphere', 'the frame is named by the headline');
    assert.match(frame.getAttribute('allow') || '', /autoplay/);
    assert.ok(frame.hasAttribute('allowfullscreen'));
    assert.equal(withVideo.querySelector('img[data-news-photo]'), null, 'the photo is replaced, not stacked under the player');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the ticker marks a headline that carries a video', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();
    const ticker = document.querySelector('.nova-news-ticker');
    assert.match(ticker.querySelector('.nova-news-ticker__meta').textContent, /Video/);

    const next = ticker.querySelector('[aria-label="Next headline"]');
    await app.act(async () => next.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    assert.match(ticker.textContent, /Black hole jet traced to its launch point/);
    assert.equal(/Video/.test(ticker.querySelector('.nova-news-ticker__meta').textContent), false);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the video collection lists space videos, plays them inline and cites what it received', async () => {
  const dom = installDom();
  try {
    const calls = stubFetch();
    window.sessionStorage.clear();
    const app = await mountNews();

    const videosTab = [...document.querySelectorAll('button')].find((node) => /Videos/.test(node.textContent || ''));
    assert.ok(videosTab, 'the hub offers a video collection');
    await app.act(async () => videosTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 120);

    assert.ok(calls.some((url) => url.startsWith('/api/space-videos?mode=videos')), 'the collection reuses the CosmoVision endpoint');
    const panel = document.querySelector('#nova-news-panel-videos');
    assert.ok(panel, 'the video collection has its own panel');

    const cards = [...panel.querySelectorAll('[data-news-video]')];
    assert.equal(cards.length, 2, 'only entries with a valid 11-character id are rendered');
    assert.match(cards[0].textContent, /Artemis II: Into the Path of Solar Eruptions/);
    assert.match(cards[0].textContent, /NASA Goddard/);
    assert.match(cards[0].textContent, /agency/, 'a verified agency channel is labelled');

    // The thumbnail is rebuilt from the validated id, never taken from the payload.
    const thumb = cards[0].querySelector('img[data-news-video-thumb]');
    assert.equal(thumb.getAttribute('src'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    assert.equal(thumb.getAttribute('loading'), 'lazy');
    assert.equal(thumb.getAttribute('referrerpolicy'), 'no-referrer');
    assert.match(cards[0].querySelector('.nova-video-card__duration').textContent, /12:34/);
    assert.equal(cards[1].querySelector('.nova-video-card__duration'), null, 'an unknown duration renders nothing');

    // A curated answer says so; it never pretends YouTube answered.
    assert.match(panel.textContent, /curated list/);

    const ask = [...cards[0].querySelectorAll('button')].find((node) => /Ask NOVA/.test(node.textContent || ''));
    assert.ok(ask);
    await app.act(async () => ask.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 40);
    const prompt = window.sessionStorage.getItem('nova_pending_prompt') || '';
    assert.match(prompt, /Artemis II: Into the Path of Solar Eruptions/);
    assert.match(prompt, /NASA Goddard/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a video plays inside its card and a failed video feed offers a retry', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const app = await mountNews();
    const videosTab = [...document.querySelectorAll('button')].find((node) => /Videos/.test(node.textContent || ''));
    await app.act(async () => videosTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 120);

    const panel = document.querySelector('#nova-news-panel-videos');
    const trigger = panel.querySelector('[data-news-video="dQw4w9WgXcQ"] .nova-video-card__trigger');
    assert.ok(trigger, 'the thumbnail is the play control');
    assert.equal(trigger.getAttribute('aria-label'), 'Play video');
    await app.act(async () => trigger.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    const frame = panel.querySelector('[data-news-video="dQw4w9WgXcQ"] iframe');
    assert.equal(frame.getAttribute('src'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0');
    await app.unmount();
  } finally {
    dom.window.close();
  }

  const failureDom = installDom();
  try {
    stubFetch({ videos: { error: 'upstream' }, videosStatus: 502 });
    const app = await mountNews();
    const videosTab = [...document.querySelectorAll('button')].find((node) => /Videos/.test(node.textContent || ''));
    await app.act(async () => videosTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 120);
    const panel = document.querySelector('#nova-news-panel-videos');
    assert.match(panel.textContent, /video collection could not be reached/, 'a failure says so');
    assert.equal(panel.querySelectorAll('[data-news-video]').length, 0, 'nothing is invented to fill the grid');
    assert.ok([...panel.querySelectorAll('button')].some((node) => /Retry/.test(node.textContent || '')));
    await app.unmount();
  } finally {
    failureDom.window.close();
  }
});

test('arXiv papers render in their own collection with authors and an Ask NOVA prompt', async () => {
  const dom = installDom();
  try {
    stubFetch();
    window.sessionStorage.clear();
    const app = await mountNews();
    assert.equal(document.querySelectorAll('.nova-paper').length, 0, 'research papers are separated from headlines');
    const nasaTab = [...document.querySelectorAll('button')].find((node) => /NASA live/.test(node.textContent || ''));
    assert.ok(nasaTab, 'the previous NASA live feed has its own collection');
    const researchTab = [...document.querySelectorAll('button')].find((node) => /Research papers/.test(node.textContent || ''));
    assert.ok(researchTab);
    await app.act(async () => researchTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 30);

    const paper = document.querySelector('.nova-paper');
    assert.ok(paper, 'a paper row is rendered');
    assert.match(paper.textContent, /Probing reionization with 21cm tomography/);
    assert.match(paper.textContent, /2 authors/);
    assert.match(paper.textContent, /astro-ph\.CO/);
    const link = paper.querySelector('a');
    assert.equal(link.getAttribute('href'), 'https://arxiv.org/abs/2611.00001v1');

    const ask = [...paper.querySelectorAll('button')].find((node) => /Explain this paper/.test(node.textContent || ''));
    assert.ok(ask);
    await app.act(async () => {
      ask.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 40);
    const prompt = window.sessionStorage.getItem('nova_pending_prompt') || '';
    assert.match(prompt, /Probing reionization/);
    assert.match(prompt, /A\. Astronomer/);
    assert.match(prompt, /new limit on the epoch of reionization/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the news copy exists in Sinhala and Tamil too', async () => {
  const { workspaceCopy } = await import('../src/i18n/workspaceCopy.ts');
  for (const lang of ['si', 'ta']) {
    for (const key of ['wsMenuNews', 'wsNewsTitle', 'wsNewsEmptyBody', 'wsNewsAskPrompt', 'wsNewsPaperPrompt', 'wsNewsTickerEyebrow', 'wsNewsTickerLatest', 'wsNewsTickerPause', 'wsNewsTickerPlay', 'wsNewsTickerPrevious', 'wsNewsTickerNext', 'wsNewsTickerPosition', 'wsNewsCollections', 'wsNewsTabHeadlines', 'wsNewsTabNasa', 'wsNewsNasaLoading', 'wsNewsTabArchive', 'wsNewsTabPapers', 'wsNewsTabEvents', 'wsNewsTabVideos', 'wsNewsVideosTitle', 'wsNewsVideosSubtitle', 'wsNewsVideosLoading', 'wsNewsVideosError', 'wsNewsVideosEmpty', 'wsNewsVideosCurated', 'wsNewsVideosOpen', 'wsNewsVideoBadge', 'wsNewsVideoAgency', 'wsNewsPlayVideo', 'wsNewsVideoPrompt', 'wsAreaNewsDesc']) {
      assert.ok(workspaceCopy[lang][key] && workspaceCopy[lang][key].trim(), `${lang}.${key}`);
      assert.notEqual(workspaceCopy[lang][key], workspaceCopy.en[key], `${lang}.${key} is translated`);
    }
  }
});
