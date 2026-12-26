/**
 * Space news + astronomy papers server contract tests.
 *
 * No real network and no real key is used: `fetch` is stubbed and the three
 * optional keys are set to obvious fakes so the tests can prove a key is used
 * (and never echoed).
 *
 * Run: node --import tsx --test scripts/test-space-news.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { createSpaceNewsRouter, parseArxivFeed, parseRssFeed, rssItemImage, rssItemVideo, searchNovaEvidence, stripHtml, youTubeWatchUrl } from '../server/spaceNews.ts';

const realFetch = globalThis.fetch;
// Both Guardian news names: the canonical one and its deprecated alias must be
// reset between tests, or one test's key configures the next one's source.
const KEYS = ['GNEWS_API_KEY', 'NEWSAPI_KEY', 'GUARDIAN_NEWS_API_KEY', 'GUARDIAN_API_KEY', 'CRON_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const original = Object.fromEntries(KEYS.map((name) => [name, process.env[name]]));

const FAKE = {
  GNEWS_API_KEY: 'gnews-secret-TEST-123',
  NEWSAPI_KEY: 'newsapi-secret-TEST-456',
  GUARDIAN_NEWS_API_KEY: 'guardian-news-secret-TEST-789',
  GUARDIAN_API_KEY: 'guardian-secret-TEST-789',
};

async function withServer({ keys = {}, upstream, trustProxy }, run) {
  for (const name of KEYS) {
    const value = keys[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return upstream(String(url), options);
  };
  const app = express();
  if (trustProxy !== undefined) app.set('trust proxy', trustProxy);
  app.use('/api/news', createSpaceNewsRouter());
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/news`;
  try {
    await run((path = '', init) => realFetch(base + path, init), calls);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    globalThis.fetch = realFetch;
    for (const name of KEYS) {
      const value = original[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

const spaceflightBody = {
  results: [
    {
      title: 'Webb spots a <b>watery</b> world &amp; more',
      url: 'https://spaceflight.example/webb-water',
      image_url: 'https://spaceflight.example/webb.jpg',
      video_url: 'https://youtu.be/dQw4w9WgXcQ',
      news_site: 'Spaceflight Now',
      summary: '<p>JWST found <script>alert(1)</script>water vapour.</p>',
      published_at: '2026-11-06T10:00:00Z',
    },
    {
      title: 'Duplicate of the same story',
      url: 'https://spaceflight.example/webb-water/',
      summary: 'same link, different trailing slash',
      published_at: '2026-11-05T10:00:00Z',
    },
    {
      title: 'Artemis III hardware test',
      url: 'https://spaceflight.example/artemis-hardware',
      news_site: 'NASA',
      summary: 'Crew capsule pressure test.',
      published_at: '2026-11-07T08:30:00Z',
    },
    { title: 'No URL, dropped', summary: 'should not survive normalisation' },
  ],
};

const gnewsBody = {
  articles: [
    {
      title: 'Astronomers map the Milky Way’s far side',
      url: 'https://gnews.example/milky-way',
      description: 'A survey of 200 million stars.',
      image: 'https://gnews.example/milky.jpg',
      publishedAt: '2026-11-08T06:00:00Z',
      source: { name: 'Astronomy Daily' },
    },
  ],
};

const newsApiBody = {
  status: 'ok',
  articles: [
    {
      title: 'Exoplanet atmosphere seen in detail',
      url: 'https://newsapi.example/exoplanet',
      description: 'Transmission spectroscopy.',
      urlToImage: null,
      publishedAt: '2026-11-04T09:00:00Z',
      source: { name: 'Science Wire' },
    },
  ],
};

const guardianBody = {
  response: {
    results: [
      {
        webTitle: 'Black hole jet measured',
        webUrl: 'https://guardian.example/black-hole-jet',
        webPublicationDate: '2026-11-03T12:00:00Z',
        sectionName: 'Science',
        fields: { trailText: 'Radio telescopes pin down the jet.', thumbnail: 'https://guardian.example/bh.jpg' },
      },
    ],
  },
};

const arxivXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>http://arxiv.org/abs/2611.00001v1</id>
    <title>Probing reionization with 21cm tomography</title>
    <summary>We present a new limit on the epoch of reionization.</summary>
    <published>2026-11-07T18:00:00Z</published>
    <author><name>A. Astronomer</name></author>
    <author><name>B. Cosmologist</name></author>
    <category term="astro-ph.CO"/>
    <link href="http://arxiv.org/abs/2611.00001v1" rel="alternate"/>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/2611.00002v1</id>
    <title>Machine tags</title>
    <summary>lots of &lt;script&gt; removed</summary>
    <published>2026-11-06T18:00:00Z</published>
    <author><name>C. Observer</name></author>
    <category term="astro-ph.IM"/>
  </entry>
</math></feed>`;

test('the source inventory reports keys as booleans and never the value', async () => {
  await withServer({ keys: {}, upstream: () => json({}) }, async (get) => {
    const unset = await (await get('/sources')).json();
    assert.equal(unset.ok, true);
    const byId = Object.fromEntries(unset.sources.map((source) => [source.id, source]));
    assert.equal(byId.spaceflight.configured, true, 'Spaceflight News needs no key');
    assert.equal(byId.arxiv.configured, true, 'arXiv needs no key');
    assert.equal(byId.gnews.configured, false);
    assert.equal(byId.newsapi.configured, false);
    assert.equal(byId.guardian.configured, false);
    assert.equal(byId.gnews.envVar, 'GNEWS_API_KEY');
    assert.ok(byId.gnews.docs.startsWith('https://'));
    assert.equal(byId.gnews.kind, 'news');
    assert.equal(byId.arxiv.kind, 'papers');
  });

  await withServer({ keys: FAKE, upstream: () => json({}) }, async (get) => {
    const response = await get('/sources');
    const body = await response.text();
    const configured = Object.fromEntries(JSON.parse(body).sources.map((source) => [source.id, source.configured]));
    assert.equal(configured.gnews, true);
    assert.equal(configured.newsapi, true);
    assert.equal(configured.guardian, true);
    for (const secret of Object.values(FAKE)) {
      assert.equal(body.includes(secret), false, 'a key value must never reach the client');
    }
  });
});

test('unconfigured providers are skipped, configured ones are merged, deduped and sorted', async () => {
  await withServer({
    keys: { GNEWS_API_KEY: FAKE.GNEWS_API_KEY },
    upstream: (url) => {
      if (url.startsWith('https://api.spaceflightnewsapi.net')) return json(spaceflightBody);
      if (url.startsWith('https://gnews.io')) return json(gnewsBody);
      return json({}, 500);
    },
  }, async (get, calls) => {
    const response = await get('/?topic=all&limit=10');
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.topic, 'all');

    const sources = Object.fromEntries(body.sources.map((source) => [source.id, source]));
    assert.equal(sources.spaceflight.state, 'ok');
    assert.equal(sources.gnews.state, 'ok');
    assert.equal(sources.newsapi.state, 'unconfigured');
    assert.equal(sources.guardian.state, 'unconfigured');

    // Trailing slash dedupe: the second Spaceflight story is dropped.
    assert.equal(body.items.filter((item) => item.url.startsWith('https://spaceflight.example/webb-water')).length, 1);
    // Sorted newest first across providers.
    const dates = body.items.map((item) => Date.parse(item.publishedAt));
    assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
    assert.equal(body.items[0].title, 'Astronomers map the Milky Way’s far side');
    assert.equal(body.items[0].sourceId, 'gnews');
    assert.equal(body.items[0].sourceLabel, 'Astronomy Daily');

    // Markup never survives normalisation.
    const webb = body.items.find((item) => item.url.includes('webb-water'));
    assert.equal(webb.title, 'Webb spots a watery world & more');
    assert.match(webb.summary, /water vapour/);
    assert.equal(/<[a-z]/i.test(webb.summary), false);
    // A provider that does publish a video keeps it; the others stay null.
    assert.equal(webb.videoUrl, 'https://youtu.be/dQw4w9WgXcQ');
    assert.equal(body.items[0].videoUrl, null, 'no video is invented for a provider that sends none');

    // Unconfigured providers are never called, and no key appears anywhere.
    assert.equal(calls.some((call) => call.url.startsWith('https://newsapi.org')), false);
    assert.equal(calls.some((call) => call.url.startsWith('https://content.guardianapis.com')), false);
    const raw = JSON.stringify(body);
    assert.equal(raw.includes(FAKE.GNEWS_API_KEY), false, 'the GNews key stays server-side');
  });
});

test('NewsAPI sends its key as a header, not in the URL', async () => {
  await withServer({
    keys: { NEWSAPI_KEY: FAKE.NEWSAPI_KEY },
    upstream: (url) => {
      if (url.startsWith('https://api.spaceflightnewsapi.net')) return json({ results: [] });
      if (url.startsWith('https://newsapi.org')) return json(newsApiBody);
      return json({}, 500);
    },
  }, async (get, calls) => {
    const body = await (await get('/?limit=5')).json();
    const item = body.items.find((entry) => entry.sourceId === 'newsapi');
    assert.ok(item, 'the NewsAPI story is merged in');
    const call = calls.find((entry) => entry.url.startsWith('https://newsapi.org'));
    assert.equal(call.options.headers['X-Api-Key'], FAKE.NEWSAPI_KEY);
    assert.equal(call.url.includes(FAKE.NEWSAPI_KEY), false, 'the key is not in the URL');
    assert.equal(JSON.stringify(body).includes(FAKE.NEWSAPI_KEY), false);
  });
});

test('one failing provider does not hide the others; all failing answers 502', async () => {
  await withServer({
    keys: { GUARDIAN_API_KEY: FAKE.GUARDIAN_API_KEY },
    upstream: (url) => {
      if (url.startsWith('https://content.guardianapis.com')) return json(guardianBody);
      throw new Error('upstream down');
    },
  }, async (get) => {
    const response = await get('/?limit=5');
    assert.equal(response.status, 200);
    const body = await response.json();
    const sources = Object.fromEntries(body.sources.map((source) => [source.id, source]));
    assert.equal(sources.spaceflight.state, 'error');
    assert.equal(sources.guardian.state, 'ok');
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].url, 'https://guardian.example/black-hole-jet');
  });

  await withServer({ keys: {}, upstream: () => { throw new Error('down'); } }, async (get) => {
    const response = await get('/');
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'upstream');
    assert.equal(body.items, undefined, 'no invented items on failure');
  });
});

test('the Guardian news key has one canonical name and a working alias', async () => {
  const guardianOnly = (url) =>
    url.startsWith('https://content.guardianapis.com') ? json(guardianBody) : json({ results: [], articles: [] });

  // 1) The canonical name alone configures the source, and the report says so.
  await withServer({
    keys: { GUARDIAN_NEWS_API_KEY: 'canonical-name-TEST-AAA' },
    upstream: guardianOnly,
  }, async (get, calls) => {
    const body = await (await get('/?limit=3')).json();
    const call = calls.find((entry) => entry.url.startsWith('https://content.guardianapis.com'));
    assert.ok(call, 'GUARDIAN_NEWS_API_KEY configures the Guardian source');
    assert.match(call.url, /canonical-name-TEST-AAA/);
    assert.equal(JSON.stringify(body).includes('canonical-name-TEST-AAA'), false, 'the key is never echoed');

    const guardian = body.sources.find((source) => source.id === 'guardian');
    assert.equal(guardian.envVar, 'GUARDIAN_NEWS_API_KEY', 'the report teaches the canonical name');
    assert.deepEqual(guardian.envAliases, ['GUARDIAN_API_KEY'], 'the deprecated name is still documented');
    assert.equal(guardian.configured, true);
  });

  // 2) The deprecated alias still works: no deployment has to rotate a key to rename one.
  await withServer({
    keys: { GUARDIAN_API_KEY: 'legacy-alias-TEST-BBB' },
    upstream: guardianOnly,
  }, async (get, calls) => {
    const body = await (await get('/?limit=3')).json();
    const call = calls.find((entry) => entry.url.startsWith('https://content.guardianapis.com'));
    assert.ok(call, 'the alias still reaches the provider');
    assert.match(call.url, /legacy-alias-TEST-BBB/);
    const guardian = body.sources.find((source) => source.id === 'guardian');
    assert.equal(guardian.configured, true, 'the alias counts as configured');
    assert.equal(guardian.envVar, 'GUARDIAN_NEWS_API_KEY', 'but the alias is never the recommended name');
  });

  // 3) Both set: the canonical name wins, so a stale alias cannot shadow it.
  await withServer({
    keys: { GUARDIAN_NEWS_API_KEY: 'canonical-WINS-111', GUARDIAN_API_KEY: 'legacy-IGNORED-222' },
    upstream: guardianOnly,
  }, async (get, calls) => {
    await get('/?limit=3');
    const call = calls.find((entry) => entry.url.startsWith('https://content.guardianapis.com'));
    assert.match(call.url, /canonical-WINS-111/);
    assert.equal(call.url.includes('legacy-IGNORED-222'), false, 'the alias is not used when the canonical name is set');
  });

  // 4) Neither set: unconfigured, not silently "ok".
  await withServer({ keys: {}, upstream: guardianOnly }, async (get) => {
    const body = await (await get('/?limit=3')).json();
    const guardian = body.sources.find((source) => source.id === 'guardian');
    assert.equal(guardian.configured, false);
    assert.equal(guardian.state, 'unconfigured');
  });
});

test('the news route validates topic, limit and query', async () => {
  await withServer({ keys: {}, upstream: () => json({ results: [] }) }, async (get) => {
    assert.equal((await get('/?topic=weather')).status, 400);
    assert.equal((await get('/?limit=0')).status, 400);
    assert.equal((await get('/?limit=31')).status, 400);
    assert.equal((await get('/?limit=1.5')).status, 400);
    assert.equal((await get(`/?q=${'x'.repeat(121)}`)).status, 400);
    assert.equal((await get('/?topic=missions&limit=3')).status, 200);
  });
});

test('ESA falls back to a live sub-feed when the first URL fails', async () => {
  const esaXml = `<rss><channel><item><title>ESA Sentinel launch update</title><link>https://www.esa.int/Applications/sentinel-update/</link><description>Space telescope science news.</description><pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate></item></channel></rss>`;
  const upstream = (url) => {
    if (url.includes('spaceflightnewsapi')) return json(spaceflightBody);
    if (url.includes('nasa.gov')) return new Response('<rss><channel></channel></rss>', { status: 200 });
    if (url.endsWith('/rssfeed/TopNews')) return new Response('down', { status: 503 });
    if (url.endsWith('/rssfeed/Our_Activities/Space_Science')) return new Response(esaXml, { status: 200 });
    return new Response('not found', { status: 404 });
  };
  await withServer({ keys: {}, upstream }, async (get, calls) => {
    const body = await (await get('/?topic=all&limit=10')).json();
    const esa = body.sources.find((source) => source.id === 'esa');
    assert.equal(esa.state, 'ok');
    assert.equal(esa.count, 1);
    assert.ok(body.items.some((item) => item.sourceId === 'esa'));
    const esaCalls = calls.filter((call) => call.url.includes('esa.int'));
    assert.equal(esaCalls.length, 2, 'the first URL failed, so exactly one fallback was tried');
    assert.ok(esaCalls.every((call) => call.options?.headers?.['User-Agent']), 'RSS requests send a user agent');
  });
});

test('identical requests are served from the server cache', async () => {
  await withServer({ keys: {}, upstream: () => json(spaceflightBody) }, async (get, calls) => {
    const first = await (await get('/?limit=5')).json();
    const second = await (await get('/?limit=5')).json();
    // Count only Spaceflight requests: the keyless RSS feeds are also upstream calls on the first read.
    const upstreamHits = calls.filter((call) => call.url.includes('spaceflightnewsapi')).length;
    assert.equal(upstreamHits, 1, 'the second read never reaches upstream');
    assert.equal(second.cached, true);
    assert.deepEqual(second.items, first.items);
  });
});

test('arXiv papers are parsed from Atom, capped and validated', async () => {
  const parsed = parseArxivFeed(arxivXml);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Probing reionization with 21cm tomography');
  assert.equal(parsed[0].url, 'https://arxiv.org/abs/2611.00001v1');
  assert.deepEqual(parsed[0].authors, ['A. Astronomer', 'B. Cosmologist']);
  assert.deepEqual(parsed[0].categories, ['astro-ph.CO']);
  // Entities are decoded and tags removed.
  assert.match(parsed[1].summary, /lots of <script> removed/);

  await withServer({
    keys: {},
    upstream: (url) => {
      if (url.startsWith('https://export.arxiv.org')) return new Response(arxivXml, { status: 200 });
      throw new Error('unexpected');
    },
  }, async (get, calls) => {
    const body = await (await get('/papers?limit=1')).json();
    assert.equal(body.ok, true);
    assert.equal(body.items.length, 1);
    assert.equal(body.source, 'arxiv');
    assert.ok(calls[0].url.includes('search_query=cat%3Aastro-ph.*') || calls[0].url.includes('search_query=cat:astro-ph'), 'defaults to astro-ph');
    assert.ok(calls[0].url.includes('sortBy=submittedDate'));

    const searched = await (await get('/papers?q=exoplanet&limit=2')).json();
    assert.equal(searched.cached, undefined);
    assert.ok(calls.some((call) => call.url.includes('all%3Aexoplanet') || call.url.includes('all:exoplanet')));

    assert.equal((await get('/papers?limit=999')).status, 400);
  });

  await withServer({ keys: {}, upstream: () => new Response('nope', { status: 500 }) }, async (get) => {
    const response = await get('/papers');
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, 'upstream');
  });
});

test('the news routes are rate limited per client', async () => {
  await withServer({ keys: {}, upstream: () => json({ results: [] }) }, async (get) => {
    let lastStatus = 200;
    for (let i = 0; i < 31; i += 1) {
      lastStatus = (await get(`/?topic=all&limit=2&q=${i}`)).status;
    }
    assert.equal(lastStatus, 429);
  });
});

test('spoofed forwarding headers cannot bypass news or papers limits with default proxy trust', async () => {
  await withServer({ keys: {}, upstream: () => json({ results: [] }) }, async (get) => {
    for (const route of ['/', '/papers']) {
      for (let i = 0; i < 30; i++) {
        const response = await get(`${route}?limit=0`, { headers: { 'x-forwarded-for': `203.0.113.${i + 1}` } });
        assert.equal(response.status, 400);
      }
      const blocked = await get(`${route}?limit=0`, { headers: { 'x-forwarded-for': '198.51.100.250' } });
      assert.equal(blocked.status, 429);
      assert.equal((await blocked.json()).code, 'rate-limited');
      assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    }
  });
});

test('configured trusted proxy walks the chain from the trusted peer, not the attacker-controlled leftmost value', async () => {
  await withServer({ keys: {}, trustProxy: 'loopback', upstream: () => json({ results: [] }) }, async (get) => {
    for (let i = 0; i < 30; i++) {
      const response = await get('/?limit=0', { headers: { 'x-forwarded-for': `203.0.113.${i + 1}, 198.51.100.7` } });
      assert.equal(response.status, 400);
    }
    assert.equal((await get('/?limit=0', { headers: { 'x-forwarded-for': '203.0.113.200, 198.51.100.7' } })).status, 429);
    assert.equal((await get('/?limit=0', { headers: { 'x-forwarded-for': '203.0.113.200, 198.51.100.8' } })).status, 400);
  });
});

test('news window resets at its boundary', async () => {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    await withServer({ keys: {}, upstream: () => json({ results: [] }) }, async (get) => {
      for (let i = 0; i < 30; i++) assert.equal((await get('/?limit=0')).status, 400);
      assert.equal((await get('/?limit=0')).status, 429);
      now += 60_000;
      assert.equal((await get('/?limit=0')).status, 400);
    });
  } finally { Date.now = realNow; }
});

test('stripHtml decodes the entities the feeds actually use', () => {
  assert.equal(stripHtml('<p>A &amp; B&nbsp;&#8217;s</p>'), 'A & B ’s');
  assert.equal(stripHtml('<script>x</script>safe'), 'safe');
});

test('RSS feed parser reads agency items: CDATA, entities, enclosure image, attribute-bearing <item>, skips linkless items', () => {
  const xml = `<rss><channel>
<item rdf:about="x"><title><![CDATA[Webb Finds &amp; Galaxy]]></title><link>https://www.nasa.gov/news/webb-galaxy/</link><description><![CDATA[<p>Deep view.</p>]]></description><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate><enclosure url="https://www.nasa.gov/img.jpg" type="image/jpeg"/></item>
<item><title>No link</title></item>
<itemx><title>Not an item</title><link>https://www.nasa.gov/x/</link></itemx>
</channel></rss>`;
  const items = parseRssFeed(xml, 'nasa', 'NASA');
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Webb Finds & Galaxy');
  assert.equal(items[0].url, 'https://www.nasa.gov/news/webb-galaxy/');
  assert.equal(items[0].summary, 'Deep view.');
  assert.equal(items[0].imageUrl, 'https://www.nasa.gov/img.jpg');
  assert.equal(items[0].publishedAt, '2026-11-30T10:00:00.000Z');
  assert.equal(items[0].sourceId, 'nasa');
  assert.equal(items[0].sourceLabel, 'NASA');
  assert.equal(items[0].kind, 'news');
});

test('RSS photos come from enclosures, Media RSS tags or an inline <img>, never from data: or relative URLs', () => {
  // The four shapes real agency feeds use. NASA's WordPress feed ships the
  // photo inside content:encoded, ESA's uses Media RSS.
  assert.equal(
    rssItemImage('<item><enclosure url="https://www.nasa.gov/enclosure.jpg" type="image/jpeg"/></item>'),
    'https://www.nasa.gov/enclosure.jpg',
  );
  assert.equal(
    rssItemImage('<item><media:content medium="image" url="https://www.esa.int/media.jpg"/></item>'),
    'https://www.esa.int/media.jpg',
  );
  assert.equal(
    rssItemImage('<item><media:thumbnail url="https://www.esa.int/thumb.jpg"/></item>'),
    'https://www.esa.int/thumb.jpg',
  );
  assert.equal(
    rssItemImage('<item><content:encoded><![CDATA[<p><img class="wp-image" src="https://www.nasa.gov/uploads/inline.jpg"/></p>]]></content:encoded></item>'),
    'https://www.nasa.gov/uploads/inline.jpg',
  );

  // A declared image outranks an unlabelled enclosure (which may be audio),
  // and a later image still wins over an audio-only enclosure.
  assert.equal(
    rssItemImage('<item><media:content url="https://x.example/audio.mp3"/><media:content type="image/png" url="https://x.example/pic.png"/></item>'),
    'https://x.example/pic.png',
  );

  // Anything that is not a usable http(s) URL is refused, so the card can
  // never point an <img> at a data: payload, a script or a broken path.
  assert.equal(rssItemImage('<item><img src="data:image/png;base64,AAAA"/></item>'), null);
  assert.equal(rssItemImage('<item><img src="/relative/picture.jpg"/></item>'), null);
  assert.equal(rssItemImage('<item><enclosure url="javascript:alert(1)"/></item>'), null);
  assert.equal(rssItemImage('<item><title>Text only</title></item>'), null, 'no photo means null, not a guess');

  // The parser attaches that photo to the story it belongs to.
  const xml = `<rss><channel><item><title>Galaxy survey</title><link>https://www.esa.int/galaxy/</link><description><![CDATA[<p>Wide field.</p><img src="https://www.esa.int/galaxy.jpg"/>]]></description><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const items = parseRssFeed(xml, 'esa', 'ESA');
  assert.equal(items.length, 1);
  assert.equal(items[0].imageUrl, 'https://www.esa.int/galaxy.jpg');
  assert.equal(items[0].summary, 'Wide field.', 'the inline markup never leaks into the summary');
});

test('RSS videos come from video enclosures, Media RSS tags or a YouTube link, normalised to a watch URL', () => {
  assert.equal(
    rssItemVideo('<item><enclosure url="https://www.nasa.gov/clip.mp4" type="video/mp4"/></item>'),
    'https://www.nasa.gov/clip.mp4',
  );
  assert.equal(
    rssItemVideo('<item><media:content medium="video" url="https://www.esa.int/clip.webm"/></item>'),
    'https://www.esa.int/clip.webm',
  );
  // The usual agency shape: a YouTube link pasted into the story body.
  assert.equal(
    rssItemVideo('<item><content:encoded><![CDATA[<p>Watch <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">this</a></p>]]></content:encoded></item>'),
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  );
  assert.equal(
    rssItemVideo('<item><description>https://youtu.be/dQw4w9WgXcQ?t=30</description></item>'),
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  );
  assert.equal(
    rssItemVideo('<item><description>https://www.youtube.com/shorts/dQw4w9WgXcQ</description></item>'),
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  );

  // Nothing usable: a channel link is not a video, an audio enclosure is not a
  // video, and a relative path or a data: payload is refused outright.
  assert.equal(rssItemVideo('<item><description>https://www.youtube.com/@NASA</description></item>'), null);
  assert.equal(rssItemVideo('<item><enclosure url="https://x.example/a.mp3" type="audio/mpeg"/></item>'), null);
  assert.equal(rssItemVideo('<item><media:content type="video/mp4" url="/clip.mp4"/></item>'), null);
  assert.equal(rssItemVideo('<item><enclosure url="data:video/mp4;base64,AAAA"/></item>'), null);
  assert.equal(rssItemVideo('<item><title>Text only</title></item>'), null, 'no video means null, not a guess');

  // An unlabelled enclosure that is plainly a video file still counts.
  assert.equal(rssItemVideo('<item><enclosure url="https://x.example/b.mp4"/></item>'), 'https://x.example/b.mp4');

  // Every YouTube shape collapses to one canonical URL the client can embed.
  for (const link of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
    'https://www.youtube.com/watch?feature=share&v=dQw4w9WgXcQ',
  ]) {
    assert.equal(youTubeWatchUrl(link), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', link);
  }
  assert.equal(youTubeWatchUrl('https://www.youtube.com/watch?v=short'), null, 'an id is exactly 11 characters');

  // The parser attaches the video to the story that carries it.
  const xml = `<rss><channel><item><title>Launch replay</title><link>https://www.nasa.gov/launch/</link><description><![CDATA[<p>Replay.</p><a href="https://youtu.be/dQw4w9WgXcQ">video</a>]]></description></item></channel></rss>`;
  const items = parseRssFeed(xml, 'nasa', 'NASA');
  assert.equal(items[0].videoUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(items[0].summary, 'Replay. video', 'tag stripping keeps the link text, never the markup');
  assert.equal(/https?:|<[a-z]/i.test(items[0].summary), false, 'the raw URL never reaches the summary');
});

/* ------------------------------------------------------ daily snapshots */

const CRON = 'cron-secret-TEST-321';
const STORE_KEY = 'service-role-secret-TEST-654';
const STORE = { CRON_SECRET: CRON, SUPABASE_URL: 'https://store.example.test', SUPABASE_SERVICE_ROLE_KEY: STORE_KEY };

test('refresh refuses requests without the cron secret, and is disabled when it is unset', async () => {
  await withServer({ keys: { ...STORE, CRON_SECRET: undefined }, upstream: () => json(spaceflightBody) }, async (get, calls) => {
    const res = await get('/refresh', { headers: { authorization: `Bearer ${CRON}` } });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).code, 'SCHEDULE_SECRET_MISSING');
    assert.equal(calls.length, 0, 'a disabled refresh must not fetch anything');
  });
  await withServer({ keys: STORE, upstream: () => json(spaceflightBody) }, async (get, calls) => {
    assert.equal((await get('/refresh')).status, 401);
    assert.equal((await get('/refresh', { headers: { authorization: 'Bearer wrong' } })).status, 401);
    assert.equal(calls.length, 0);
  });
});

test('refresh stores one snapshot per topic and never echoes secrets', async () => {
  const writes = [];
  await withServer({
    keys: STORE,
    upstream: (url, options) => {
      if (url.startsWith(STORE.SUPABASE_URL)) {
        if (options?.method === 'POST') writes.push({ url, options, body: JSON.parse(options.body) });
        return new Response(null, { status: 201 });
      }
      return json(spaceflightBody);
    },
  }, async (get, calls) => {
    const res = await get('/refresh', { headers: { authorization: `Bearer ${CRON}` } });
    const text = await res.text();
    assert.equal(res.status, 200, text);
    const body = JSON.parse(text);
    assert.equal(body.ok, true);
    assert.deepEqual(body.refreshed.map((entry) => entry.topic).sort(), ['all', 'earth', 'missions', 'universe']);
    assert.equal(writes.length, 4);
    assert.deepEqual(writes.map((w) => w.body.topic).sort(), ['all', 'earth', 'missions', 'universe']);
    assert.ok(writes.every((w) => w.url === `${STORE.SUPABASE_URL}/rest/v1/news_snapshots`));
    assert.ok(writes.every((w) => w.options.headers.apikey === STORE_KEY));
    assert.ok(writes.every((w) => Array.isArray(w.body.items) && w.body.items.length > 0));
    assert.ok(!text.includes(STORE_KEY) && !text.includes(CRON), 'the response must not contain a secret');
    assert.ok(calls.some((c) => c.url.includes('/rest/v1/news_snapshots') && c.options?.method === 'DELETE'), 'old snapshots are pruned');
  });
});

test('refresh reports store failure honestly instead of claiming success', async () => {
  await withServer({
    keys: STORE,
    upstream: (url) => (url.startsWith(STORE.SUPABASE_URL) ? new Response('nope', { status: 500 }) : json(spaceflightBody)),
  }, async (get) => {
    const res = await get('/refresh', { headers: { authorization: `Bearer ${CRON}` } });
    const body = await res.json();
    assert.equal(res.status, 502);
    assert.equal(body.ok, false);
    assert.ok(body.refreshed.every((entry) => entry.stored === false));
  });
});

test('when every provider fails, the feed serves the last snapshot, marked, instead of an empty error', async () => {
  const snapshotRow = {
    items: [{ id: 'snap-1', title: 'Snapshot story', summary: '', url: 'https://www.nasa.gov/snap/', imageUrl: null, sourceId: 'spaceflight', sourceLabel: 'Spaceflight News', publishedAt: '2026-11-29T00:00:00.000Z', videoUrl: null, kind: 'news' }],
    sources: [{ id: 'spaceflight', label: 'Spaceflight News', kind: 'news', envVar: null, docs: '', configured: true, state: 'ok', count: 1 }],
    fetched_at: '2026-11-29T03:00:00.000Z',
  };
  await withServer({
    keys: { ...STORE, GNEWS_API_KEY: 'gnews-secret-TEST-123' },
    upstream: (url) => {
      if (url.startsWith(STORE.SUPABASE_URL)) return json([snapshotRow]);
      return new Response('down', { status: 500 });
    },
  }, async (get) => {
    const res = await get('/?topic=all&limit=5');
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.snapshot.fetchedAt, '2026-11-29T03:00:00.000Z');
    assert.equal(body.items[0].title, 'Snapshot story');
  });
});

test('with no snapshot and every provider failing, the feed still refuses to invent content', async () => {
  await withServer({
    keys: { ...STORE, GNEWS_API_KEY: 'gnews-secret-TEST-123' },
    upstream: (url) => (url.startsWith(STORE.SUPABASE_URL) ? json([]) : new Response('down', { status: 500 })),
  }, async (get) => {
    assert.equal((await get('/?topic=all&limit=5')).status, 502);
  });
});


test('NOVA research reuses configured news sources and arXiv as bounded, citation-ready excerpts', async () => {
  const before = Object.fromEntries(KEYS.map((name) => [name, process.env[name]]));
  process.env.GNEWS_API_KEY = FAKE.GNEWS_API_KEY;
  process.env.NEWSAPI_KEY = FAKE.NEWSAPI_KEY;
  process.env.GUARDIAN_NEWS_API_KEY = FAKE.GUARDIAN_NEWS_API_KEY;
  const calls = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    calls.push({ url, options });
    if (url.includes('spaceflightnewsapi.net')) return json({ results: [{ title: 'Moon mission update', summary: 'The lunar mission reports new findings.', url: 'https://spaceflight.example/moon', news_site: 'Spaceflight', published_at: '2026-12-20T00:00:00Z' }] });
    if (url.includes('gnews.io')) return json({ articles: [{ title: 'Moon science report', description: 'New observations of the Moon.', url: 'https://science.example/moon', source: { name: 'Science Daily' }, publishedAt: '2026-12-19T00:00:00Z' }] });
    if (url.includes('newsapi.org')) return json({ articles: [{ title: 'Moon research story', description: 'A lunar research summary.', url: 'https://news.example/moon', source: { name: 'News Source' }, publishedAt: '2026-12-18T00:00:00Z' }] });
    if (url.includes('content.guardianapis.com')) return json({ response: { results: [{ webTitle: 'Moon in science', webUrl: 'https://guardian.example/moon', sectionName: 'Science', webPublicationDate: '2026-12-17T00:00:00Z', fields: { trailText: 'A Guardian excerpt about the Moon.' } }] } });
    if (url.includes('export.arxiv.org')) return new Response('<feed><entry><id>https://arxiv.org/abs/2612.12345</id><title>Moon surface study</title><summary>New lunar measurements.</summary><published>2026-12-16T00:00:00Z</published></entry></feed>', { status: 200 });
    if (url.includes('nasa.gov/feed') || url.includes('esa.int/rssfeed')) return new Response('<rss><channel><item><title>Moon observation</title><link>https://agency.example/moon</link><description>New Moon data.</description><pubDate>2026-12-15T00:00:00Z</pubDate></item></channel></rss>', { status: 200 });
    throw new Error(`Unexpected test request to ${url}`);
  };
  try {
    const result = await searchNovaEvidence('Moon', 3);
    assert.equal(result.cached, false);
    const firstCallCount = calls.length;
    const cached = await searchNovaEvidence('Moon', 3);
    assert.equal(cached.cached, true);
    assert.equal(calls.length, firstCallCount, 'the bounded search cache prevents repeated provider-quota use');
    assert.ok(result.items.length > 0);
    assert.ok(result.papers.length > 0);
    assert.ok(result.items.every((item) => item.url.startsWith('https://') && item.summary.length <= 600));
    assert.ok(result.papers.every((paper) => paper.url.startsWith('https://')));
    assert.ok(calls.some((call) => call.url.includes('gnews.io')));
    assert.ok(calls.some((call) => call.url.includes('newsapi.org')));
    assert.ok(calls.some((call) => call.url.includes('content.guardianapis.com')));
    assert.ok(calls.some((call) => call.url.includes('export.arxiv.org')));
    assert.ok(!JSON.stringify(result).includes(FAKE.GNEWS_API_KEY));
    assert.ok(!JSON.stringify(result).includes(FAKE.NEWSAPI_KEY));
    assert.ok(!JSON.stringify(result).includes(FAKE.GUARDIAN_NEWS_API_KEY));
  } finally {
    globalThis.fetch = realFetch;
    for (const name of KEYS) {
      const value = before[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
