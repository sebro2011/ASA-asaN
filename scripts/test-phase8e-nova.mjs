/**
 * Phase 8E verification suite — NOVA provider priority order preservation,
 * cached-NASA offline grounding with UTC citations (zero fabrication),
 * strict Markdown URL allowlist, deterministic history compaction, trilingual
 * provider/fallback status chips, loopback/no-store invariants, and VRAM advisories.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase8e-nova.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { safeMarkdownHref } from '../src/workspace/chat/MessageBody.tsx';
import {
  classifyProviderStatus,
  compactHistoryWindow,
  HISTORY_WINDOW,
} from '../src/workspace/chat/chatClient.ts';
import {
  collectCachedNasaSnapshots,
  formatCachedNasaCitationBlock,
  groundQueryWithCachedNasa,
} from '../src/workspace/chat/offlineGrounding.ts';
import {
  LOCAL_MODEL_HARDWARE_TIERS,
  NOVA_CANONICAL_PROVIDER_PRIORITY,
  recommendLocalModelTier,
} from '../src/lib/localModelAdvisories.ts';
import { isLoopbackModelEndpoint } from '../server/novaLocalInference.js';
import { enTranslation } from '../src/i18n/en/index.ts';
import { siTranslation } from '../src/i18n/si/index.ts';
import { taTranslation } from '../src/i18n/ta/index.ts';

test('P8E-1: Server preserves exact NOVA provider order (Arena -> OpenRouter -> Gemini -> Local Loopback -> Offline) and no-store/loopback guards', () => {
  assert.deepEqual(NOVA_CANONICAL_PROVIDER_PRIORITY, [
    'arena',
    'openrouter',
    'gemini',
    'local-loopback',
    'bundled-offline',
  ]);
  const novaServer = readFileSync('server/novaChat.js', 'utf8');
  assert.match(
    novaServer,
    /const onlineOrder = \['arena', 'openrouter', 'gemini'\]\.filter/,
    'novaChat.js must keep Arena -> OpenRouter -> Gemini priority order',
  );
  assert.match(novaServer, /'Cache-Control': 'no-store'/, 'novaChat.js must enforce no-store');

  const aiCard = readFileSync('src/workspace/settings/AiStatusCard.tsx', 'utf8');
  assert.match(
    aiCard,
    /const ORDER: ProviderKey\[\] = \['arena', 'openrouter', 'gemini', 'local'\]/,
    'AiStatusCard displays providers in canonical priority order',
  );

  // Loopback SSRF guard still accepts only 127.0.0.0/8 and ::1.
  assert.equal(isLoopbackModelEndpoint('http://127.0.0.1:11434'), true);
  assert.equal(isLoopbackModelEndpoint('http://[::1]:8080'), true);
  assert.equal(isLoopbackModelEndpoint('https://api.openai.com'), false);
  assert.equal(isLoopbackModelEndpoint('http://169.254.169.254/latest/meta-data'), false);
});

test('P8E-2: Strict Markdown URL allowlist accepts only https:, http:, mailto: and blocks XSS/protocol-relative smuggling', () => {
  assert.equal(safeMarkdownHref('https://science.nasa.gov/earth/'), 'https://science.nasa.gov/earth/');
  assert.equal(safeMarkdownHref('http://example.org/data'), 'http://example.org/data');
  assert.equal(safeMarkdownHref('mailto:science@example.org'), 'mailto:science@example.org');

  for (const dangerous of [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0000javascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'blob:https://example.org/abc',
    '//evil.example/phish',
    '/relative/path',
    '',
  ]) {
    assert.equal(safeMarkdownHref(dangerous), undefined, `must reject unsafe URL: ${JSON.stringify(dangerous)}`);
  }
});

test('P8E-3: Cached-NASA offline grounding cites real UTC timestamps and never fabricates missing cache data', () => {
  const storeMap = new Map([
    [
      'earth_intel_cache_v1:power:colombo',
      JSON.stringify({
        storedAt: Date.parse('2026-11-26T08:30:00.000Z'),
        ttlMs: 86_400_000,
        value: {
          source: 'NASA POWER',
          locationName: 'Colombo, Sri Lanka',
          meanTempC: 27.62,
          years: [2010, 2024],
        },
      }),
    ],
    [
      'cosmora.nasa.cache.apod',
      JSON.stringify({
        retrievedAt: '2026-11-26T09:00:00.000Z',
        title: 'Carina Nebula in Infrared',
        date: '2026-11-26',
        explanation: 'JWST NIRCam observations of NGC 3324.',
      }),
    ],
    [
      'earth_intel_cache_v1:expired',
      JSON.stringify({
        storedAt: Date.parse('2025-01-01T00:00:00.000Z'),
        ttlMs: 1000,
        value: { locationName: 'Expired', meanTempC: 99 },
      }),
    ],
  ]);

  const fakeStorage = {
    get length() {
      return storeMap.size;
    },
    key(i) {
      return [...storeMap.keys()][i] ?? null;
    },
    getItem(k) {
      return storeMap.get(k) ?? null;
    },
  };

  const nowMs = Date.parse('2026-11-26T10:00:00.000Z');
  const snapshots = collectCachedNasaSnapshots(fakeStorage, nowMs);
  assert.equal(snapshots.length, 2, 'ignores expired entries and reads both valid NASA snapshots');

  const grounded = groundQueryWithCachedNasa('What is the cached temperature in Colombo?', fakeStorage, 2, nowMs);
  assert.equal(grounded.records.length, 1);
  assert.equal(grounded.records[0].dataset, 'NASA POWER');
  assert.equal(grounded.records[0].retrievedAtUtc, '2026-11-26T08:30:00.000Z');
  assert.match(grounded.records[0].summary, /27\.62/);
  assert.match(grounded.records[0].summary, /not live telemetry/);

  const block = formatCachedNasaCitationBlock(grounded.records, 'Cached NASA (UTC):');
  assert.match(block, /2026-11-26T08:30:00\.000Z/);

  // Empty device cache produces zero fabricated citations.
  const empty = groundQueryWithCachedNasa('What is the solar flare count right now?', { length: 0, key: () => null, getItem: () => null }, 2, nowMs);
  assert.equal(empty.records.length, 0);
  assert.equal(formatCachedNasaCitationBlock(empty.records, 'Heading:'), '');
});

test('P8E-4: Deterministic context compaction preserves recent turns and earlier user intent within byte caps', () => {
  const turns = [];
  for (let i = 1; i <= 18; i += 1) {
    turns.push({ role: 'user', content: `Astronomy question #${i} about exoplanet transit depth` });
    turns.push({ role: 'assistant', content: `Detailed orbital answer #${i}` });
  }
  const compacted = compactHistoryWindow(turns);
  assert.equal(compacted.compacted, true);
  assert.ok(compacted.omittedTurns > 0);
  assert.ok(compacted.messages.length <= HISTORY_WINDOW);
  assert.match(compacted.messages[0].content, /^\[Earlier conversation topics/);
  assert.equal(
    compacted.messages[compacted.messages.length - 1].content,
    turns[turns.length - 1].content,
    'latest turn is never truncated or dropped',
  );
  assert.ok(
    new TextEncoder().encode(JSON.stringify(compacted.messages)).length <= 23 * 1024,
    'compacted payload respects 23 KiB serialized limit',
  );
});

test('P8E-5: Provider status chip classification, VRAM advisories, and trilingual Phase 8E keys are complete', () => {
  assert.equal(classifyProviderStatus('Arena'), 'live-cloud');
  assert.equal(classifyProviderStatus('OpenRouter'), 'live-cloud');
  assert.equal(classifyProviderStatus('Ollama (local)'), 'local-loopback');
  assert.equal(classifyProviderStatus('local'), 'offline-bundled');
  assert.equal(classifyProviderStatus('NOVA Local Space Engine'), 'offline-bundled');
  assert.equal(classifyProviderStatus('local', true), 'fallback');

  assert.equal(LOCAL_MODEL_HARDWARE_TIERS.length, 4);
  assert.equal(recommendLocalModelTier({ vramGb: 0 }).id, 'cpu-or-4gb');
  assert.equal(recommendLocalModelTier({ vramGb: 8 }).id, 'vram-8gb');
  assert.equal(recommendLocalModelTier({ vramGb: 16 }).id, 'vram-16gb');
  assert.equal(recommendLocalModelTier({ vramGb: 24 }).id, 'vram-24gb-plus');

  for (const key of [
    'novaChipLiveProvider',
    'novaChipLocalLoopback',
    'novaChipOfflineEngine',
    'novaChipFallbackActive',
    'novaCachedNasaHeading',
    'novaLocalAdvisoryTitle',
    'novaLocalAdvisoryBody',
  ]) {
    assert.ok(enTranslation[key], `en defines ${key}`);
    assert.match(siTranslation[key], /[\u0D80-\u0DFF]/, `si translates ${key}`);
    assert.match(taTranslation[key], /[\u0B80-\u0BFF]/, `ta translates ${key}`);
  }
});
