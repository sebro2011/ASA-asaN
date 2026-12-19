/**
 * Phase 5 Regression & Integration/Security Test Suite.
 *
 * Covers every reproducible defect fixed during COSMORA Phase 5 alongside
 * live Express integration checks, Earth Intelligence Lab independent math
 * verification, trilingual i18n parity, and Supabase RLS invariants.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { passportToHtml } from '../src/lib/forge/passport.ts';
import { parsePowerResponse, buildSeriesStats, daysInMonth } from '../src/lib/earth/power.ts';
import { computeOlsTrend, computeSenSlope } from '../src/lib/earth/climateEngine.ts';
import { mannKendallTest, pettittChangePointTest } from '../src/lib/earth/climateStatistics.ts';
import { enTranslation } from '../src/i18n/en/index.ts';
import { siTranslation } from '../src/i18n/si/index.ts';
import { taTranslation } from '../src/i18n/ta/index.ts';
import { app } from '../server.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function walkFiles(dir, matcher, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
        walkFiles(full, matcher, out);
      }
    } else if (matcher(full)) {
      out.push(full);
    }
  }
  return out;
}

test('P5-1: NASANewsExplorer passes defined currentLang (not undeclared lang) to a11yLabel', () => {
  const src = read('src/components/NASANewsExplorer.jsx');
  assert.match(src, /const\s+currentLang\s*=/);
  assert.match(src, /closeLabel=\{a11yLabel\('close',\s*currentLang\)\}/);
  assert.equal(src.includes("a11yLabel('close', lang)"), false);
});

test('P5-2: ForgeSurface printPassport avoids noopener null-return bug and severs opener safely', () => {
  const src = read('src/features/hypothesis-forge/ForgeSurface.tsx');
  const start = src.indexOf('const printPassport =');
  assert.notEqual(start, -1, 'printPassport callback must exist');
  const block = src.slice(start, start + 700);
  assert.match(block, /window\.open\('',\s*'_blank'\)/);
  assert.equal(block.includes("'noopener,noreferrer'"), false, 'passing noopener in windowFeatures forces window.open to return null');
  assert.match(block, /win\.opener\s*=\s*null/);
  assert.match(block, /win\.document\.open\(\)/);
  assert.match(block, /win\.document\.write\(passportToHtml\(passport\)\)/);
  assert.match(block, /win\.document\.close\(\)/);
});

test('P5-3: passportToHtml rejects non-http(s) URL schemes (javascript:, data:) while preserving https links', () => {
  const passport = {
    schemaVersion: '1.0',
    investigationId: 'INV-P5-XSS',
    language: 'en',
    generatedAt: '2026-11-26T00:00:00.000Z',
    generatedNotice: 'Test notice',
    disclaimer: 'Test disclaimer',
    researchQuestion: 'Test question <script>alert(1)</script>',
    hypothesis: {
      statement: 'Test hypothesis',
      status: 'inconclusive',
      nullHypothesisConsidered: true,
      falsificationCriteria: [],
    },
    evidence: {
      supporting: [
        {
          datasetId: 'test-safe',
          datasetTitle: 'Safe Dataset',
          organisation: 'NASA',
          strength: 'strong',
          rule: 'trend',
          sourceUrl: 'https://power.larc.nasa.gov/api/temporal/monthly/point',
          retrievedAt: '2026-11-26T00:00:00.000Z',
        },
        {
          datasetId: 'test-evil',
          datasetTitle: 'Malicious Link',
          organisation: 'Untrusted',
          strength: 'weak',
          rule: 'xss',
          sourceUrl: 'javascript:alert(document.domain)',
          retrievedAt: '2026-11-26T00:00:00.000Z',
        },
      ],
      contradicting: [],
    },
    dataSources: [
      {
        id: 'safe-src',
        title: 'NASA POWER',
        organisation: 'NASA',
        status: 'ok',
        retrievedAt: '2026-11-26T00:00:00.000Z',
        recordCount: 120,
        documentationUrl: 'https://power.larc.nasa.gov/docs/',
      },
      {
        id: 'evil-src',
        title: 'Bad Docs',
        organisation: 'Untrusted',
        status: 'ok',
        retrievedAt: '2026-11-26T00:00:00.000Z',
        recordCount: 1,
        documentationUrl: 'data:text/html,<script>alert(1)</script>',
      },
    ],
    analysis: {
      methods: [],
    },
    uncertainty: [],
    limitations: [],
    conclusion: {
      title: 'Inconclusive',
      summary: 'Summary text',
    },
    imagery: [
      {
        title: 'Safe GIBS',
        date: '2026-11-20',
        attribution: 'NASA GIBS',
        wmsUrl: 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi',
      },
      {
        title: 'Bad Image URI',
        date: '2026-11-20',
        attribution: 'Untrusted',
        wmsUrl: 'javascript:alert(1)',
      },
    ],
    reproducibility: {
      engine: 'cosmora-forge-v1',
      parameters: {},
      queries: [],
    },
  };

  const html = passportToHtml(passport);
  assert.equal(html.includes('<script>'), false, 'raw script tags must be escaped');
  assert.equal(html.includes('href="javascript:'), false, 'javascript: href must never be emitted');
  assert.equal(html.includes('href="data:'), false, 'data: href must never be emitted');
  assert.equal(html.includes('src="javascript:'), false, 'javascript: img src must never be emitted');
  assert.match(html, /href="https:\/\/power\.larc\.nasa\.gov\/api\/temporal\/monthly\/point"\s+rel="noopener noreferrer"/);
  assert.match(html, /href="https:\/\/power\.larc\.nasa\.gov\/docs\/"\s+rel="noopener noreferrer"/);
  assert.match(html, /src="https:\/\/gibs\.earthdata\.nasa\.gov\/wms\/epsg4326\/best\/wms\.cgi"/);
});

test('P5-4: ChatSurface aborts in-flight requests on unmount and guards sending state with try/finally', () => {
  const src = read('src/workspace/chat/ChatSurface.tsx');
  assert.match(src, /useEffect\(\(\)\s*=>\s*\{\s*return\s*\(\)\s*=>\s*\{\s*abortRef\.current\?\.abort\(\);/s);
  const reqIdx = src.indexOf('const requestReply = useCallback(');
  assert.notEqual(reqIdx, -1);
  const endIdx = src.indexOf('const send = useCallback(', reqIdx);
  assert.ok(endIdx > reqIdx);
  const reqBlock = src.slice(reqIdx, endIdx);
  assert.match(reqBlock, /finally\s*\{[\s\S]*setSending\(false\);/);
});

test('P5-5: CommunityPage refresh catches thrown network rejections cleanly', () => {
  const src = read('src/community/CommunityPage.tsx');
  const idx = src.indexOf('const refresh = useCallback(');
  assert.notEqual(idx, -1);
  const block = src.slice(idx, idx + 1800);
  assert.match(block, /try\s*\{[\s\S]*catch\s*\{\s*setUnavailable\(true\);\s*setLoading\(false\);/);
});

test('P5-6: ImageryMap guards Leaflet map cleanup remove() calls on unmount', () => {
  const src = read('src/components/earth/ImageryMap.tsx');
  assert.match(src, /try\s*\{\s*mapPrimary\.current\?\.remove\(\);\s*\}\s*catch/);
  assert.match(src, /try\s*\{\s*mapSecondary\.current\?\.remove\(\);\s*\}\s*catch/);
});

test('P5-7: every target="_blank" anchor across src/ includes explicit noopener in rel', () => {
  const files = walkFiles(path.join(ROOT, 'src'), (f) => /\.(tsx|ts|jsx|js)$/.test(f));
  const violations = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const tags = src.match(/<a\b[^>]*target=["']_blank["'][^>]*>/gs) || [];
    for (const tag of tags) {
      if (!/rel=["'][^"']*\bnoopener\b[^"']*["']/.test(tag)) {
        violations.push(`${path.relative(ROOT, file)}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(violations, [], `target="_blank" links missing noopener:\n${violations.join('\n')}`);
});

test('P5-Earth: independent math verification for POWER parsing, OLS, Theil-Sen, Mann-Kendall & Pettitt', () => {
  const payload = {
    properties: {
      parameter: {
        T2M: { '202013': 27.5, '202003': 29.0, '202001': 25.0, '202002': -999, '202004': null, '202005': '', '202006': 0 },
        PRECTOTCORR: { '202001': 2.0, '202002': 3.0, '202003': 4.0 },
      },
    },
  };
  const parsed = parsePowerResponse(payload, ['T2M', 'PRECTOTCORR', 'WS2M']);
  assert.deepEqual(parsed.available, ['T2M', 'PRECTOTCORR']);
  assert.deepEqual(parsed.unavailable, ['WS2M']);
  assert.deepEqual(parsed.rows.map((r) => r.date), ['2020-01', '2020-02', '2020-03', '2020-06']);
  assert.equal(parsed.rows.find((r) => r.date === '2020-02')?.values.T2M, null);
  assert.equal(parsed.rows.find((r) => r.date === '2020-06')?.values.T2M, 0);

  const tStats = buildSeriesStats(parsed.rows, 'T2M', '°C');
  assert.equal(tStats.count, 3);
  assert.ok(Math.abs((tStats.mean ?? 0) - 18.0) < 1e-9);
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2023, 2), 28);

  const years = Array.from({ length: 20 }, (_, i) => ({ year: 2001 + i, mean: 25 + 0.1 * (i + 1) }));
  const ols = computeOlsTrend(years);
  const sen = computeSenSlope(years);
  assert.ok(ols && Math.abs(ols.slopePerDecade - 1.0) < 1e-9);
  assert.ok(ols && Math.abs(ols.rSquared - 1.0) < 1e-9);
  assert.ok(sen && Math.abs(sen.slopePerDecade - 1.0) < 1e-9);

  const mk = mannKendallTest(years.map((y) => ({ year: y.year, value: y.mean })));
  assert.equal(mk.direction, 'increasing');
  assert.ok(mk.pValue < 0.01);

  const stepSeries = Array.from({ length: 20 }, (_, i) => ({ year: 2001 + i, value: i < 10 ? 26.0 : 31.0 }));
  const pettitt = pettittChangePointTest(stepSeries);
  assert.equal(pettitt.changeYear, 2011);
  assert.ok(pettitt.pValue < 0.01);
});

test('P5-i18n: exact en/si/ta dictionary key parity with zero empty strings', () => {
  const enKeys = Object.keys(enTranslation).sort();
  const siKeys = Object.keys(siTranslation).sort();
  const taKeys = Object.keys(taTranslation).sort();
  assert.deepEqual(siKeys, enKeys, 'Sinhala dictionary keys must match English');
  assert.deepEqual(taKeys, enKeys, 'Tamil dictionary keys must match English');
  for (const [lang, dict] of [['en', enTranslation], ['si', siTranslation], ['ta', taTranslation]]) {
    const empty = Object.entries(dict).filter(([, v]) => typeof v !== 'string' || !v.trim());
    assert.deepEqual(empty, [], `Empty translations found in ${lang}`);
  }
});

test('P5-Supabase: every SQL table enables Row Level Security and pins SECURITY DEFINER search_path', () => {
  const sqlFiles = [
    path.join(ROOT, 'supabase/cosmovision.sql'),
    ...fs.readdirSync(path.join(ROOT, 'supabase/migrations'))
      .filter((f) => f.endsWith('.sql') && !f.includes('rollback'))
      .map((f) => path.join(ROOT, 'supabase/migrations', f)),
  ];
  for (const file of sqlFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    // Strip single-line SQL comments before checking statements.
    const sql = raw.replace(/--[^\n]*/g, '');
    const tables = [...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)/gi)].map((m) => m[1]);
    const rls = new Set(
      [...sql.matchAll(/alter\s+table\s+(?:only\s+)?(?:public\.)?([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi)].map((m) => m[1]),
    );
    const missing = tables.filter((t) => !rls.has(t));
    assert.deepEqual(missing, [], `Tables missing RLS in ${path.basename(file)}: ${missing.join(', ')}`);

    const secDefs = [...sql.matchAll(/security\s+definer[\s\S]{0,180}/gi)];
    for (const block of secDefs) {
      assert.match(block[0], /set\s+search_path\s*=/i, `Unpinned SECURITY DEFINER in ${path.basename(file)}`);
    }
  }
});

test('P5-Express: live HTTP integration check verifies headers, Workspace chat auth, Earth, Guardian, LIFE & validation', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function req(p, opts = {}) {
    const res = await fetch(`${base}${p}`, opts);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON body */ }
    return { status: res.status, headers: Object.fromEntries(res.headers.entries()), json, text };
  }

  try {
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json?.status, 'ok');
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(health.headers['permissions-policy'], 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');

    const exploreHead = await req('/explore');
    assert.equal(exploreHead.headers['permissions-policy'], 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
    const chatHead = await req('/chat');
    assert.equal(chatHead.headers['permissions-policy'], 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');

    for (const lang of ['en', 'si', 'ta']) {
      const r = await req('/api/nova/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'local', lang, messages: [{ role: 'user', content: 'What is Mars?' }] }),
      });
      assert.equal(r.status, 401, 'a valid-looking body cannot bypass the server auth boundary');
      assert.equal(r.json?.code, 'AUTH_REQUIRED');
    }

    const novaBad = await req('/api/nova/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    });
    assert.equal(novaBad.status, 401);
    assert.equal(novaBad.json?.code, 'AUTH_REQUIRED');

    const earthHealth = await req('/api/earth/health');
    assert.equal(earthHealth.status, 200);
    assert.equal(earthHealth.json?.ok, true);
    assert.equal((await req('/api/earth/power?lat=999&lon=999')).status, 400);
    assert.equal((await req('/api/earth/knmi/index?id=evil')).status, 400);

    assert.equal((await req('/api/guardian/health')).status, 200);
    assert.ok([401, 403, 503].includes((await req('/api/guardian/run', { method: 'POST' })).status));
    assert.ok([401, 403, 503].includes((await req('/api/guardian/recovery', { method: 'POST' })).status));
    assert.ok([401, 403, 503].includes((await req('/api/guardian/cron')).status));
    assert.ok([401, 503].includes((await req('/api/nova/life/status')).status));

    assert.equal((await req('/api/community/videos?category=evil')).status, 400);
    assert.equal((await req('/api/youtube/meta?url=https://evil.example.com/attack')).status, 400);
    assert.equal((await req('/api/forge/catalogue')).status, 200);
    assert.equal((await req('/api/forge/investigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })).status, 400);

    const notFound = await req('/api/does-not-exist-phase5');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json?.code, 'NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
