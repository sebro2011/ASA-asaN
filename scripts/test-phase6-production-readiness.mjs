/**
 * Phase 6 — Production Readiness, Observability & Platform Maturity regression suite.
 *
 * Covers:
 * 1. Structured logging & strict secret/PII redaction (server + client)
 * 2. Correlation ID propagation & header-injection sanitization (live Express)
 * 3. ErrorBoundary bounded retries, recovery, resetKey & route isolation (DOM)
 * 4. API retry limits, deterministic 4xx skip, immediate abort wake, & dedupeInFlight
 * 5. Cache freshness labeling honesty (cached never labeled live)
 * 6. Diagnostics snapshot secret redaction & safe fields
 * 7. PWA Workbox cleanup, private API NetworkOnly exclusion, & SW first-visit guard
 * 8. Deployment configuration consistency (vercel.json ↔ server/securityHeaders.ts)
 * 9. Accessibility & trilingual en/si/ta recovery copy parity
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase6-production-readiness.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

import {
  classifyServerError,
  createLogger,
  redactLogMeta,
  redactLogText,
  resolveLogLevel,
  resolveRequestId,
} from '../server/observability.ts';
import { securityHeaders } from '../server/securityHeaders.ts';
import { app } from '../server.ts';

import {
  classifyClientError,
  clearClientEvents,
  getRecentClientEvents,
  recordClientError,
  redactClientMeta,
  redactClientText,
} from '../src/lib/observability.ts';
import { backoffDelayMs, isRetryable, sleep, withRetry } from '../src/lib/retry.ts';
import { activeInFlightCount, classifyFreshness, dedupeInFlight } from '../src/lib/apiResilience.ts';
import { collectClientDiagnostics, sanitizeDiagnosticSnapshot } from '../src/lib/diagnostics.ts';

/* -------------------------------------------------------------------------- */
/* 1. Structured logging redaction & env-aware log levels                     */
/* -------------------------------------------------------------------------- */
test('P6-1: server & client structured loggers redact secrets, JWTs, query keys, and PII', () => {
  const sampleSecret =
    'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U ' +
    'AIzaSyDummyGoogleApiKey1234567890 sk-or-v1-abcdef123456789012345678 arena-sk-secret987654 ' +
    'sb_secret_superSecretValue12345 https://api.nasa.gov/neo?api_key=MY_SECRET_KEY contact=alice@example.com';

  for (const fn of [redactLogText, redactClientText]) {
    const clean = fn(sampleSecret, 600);
    assert.doesNotMatch(clean, /eyJhbGciOiJIUzI1Ni/);
    assert.doesNotMatch(clean, /AIzaSyDummyGoogleApiKey/);
    assert.doesNotMatch(clean, /sk-or-v1-abcdef/);
    assert.doesNotMatch(clean, /arena-sk-secret/);
    assert.doesNotMatch(clean, /sb_secret_superSecretValue/);
    assert.doesNotMatch(clean, /MY_SECRET_KEY/);
    assert.doesNotMatch(clean, /alice@example\.com/);
  }

  const circular = { safe: 'ok', apiKey: 'secret-value', nested: { password: 'pw', prompt: 'private prompt' } };
  circular.self = circular;
  const serverMeta = redactLogMeta(circular);
  assert.equal(serverMeta.apiKey, '[REDACTED]');
  assert.equal(serverMeta.nested.password, '[REDACTED]');
  assert.equal(serverMeta.nested.prompt, '[REDACTED]');
  assert.equal(serverMeta.self, '[CIRCULAR]');

  const clientMeta = redactClientMeta({ authorization: 'Bearer xyz', email: 'bob@example.com', ok: 42 });
  assert.equal(clientMeta.authorization, '[REDACTED]');
  assert.equal(clientMeta.email, '[REDACTED]');
  assert.equal(clientMeta.ok, 42);

  // Environment-aware log levels
  assert.equal(resolveLogLevel({ NODE_ENV: 'production' }), 'warn');
  assert.equal(resolveLogLevel({ NODE_ENV: 'development' }), 'info');
  assert.equal(resolveLogLevel({ NODE_ENV: 'production', LOG_LEVEL: 'error' }), 'error');

  const lines = [];
  const logger = createLogger('test-scope', {
    level: 'warn',
    sink: (line) => lines.push(line),
  });
  logger.debug('ignored.debug', { detail: 'nope' });
  logger.info('ignored.info', { detail: 'nope' });
  logger.warn('kept.warn', { token: 'top-secret', reason: 'Bearer secret123456' });
  logger.error('kept.error', { status: 503 });
  assert.equal(lines.length, 2);
  const parsedWarn = JSON.parse(lines[0]);
  assert.equal(parsedWarn.level, 'warn');
  assert.equal(parsedWarn.scope, 'test-scope');
  assert.equal(parsedWarn.token, '[REDACTED]');
  assert.doesNotMatch(lines[0], /secret123456/);

  // Server error classification
  assert.equal(classifyServerError({ status: 413 }).code, 'PAYLOAD_TOO_LARGE');
  assert.equal(classifyServerError({ status: 400 }).code, 'INVALID_JSON');
  assert.equal(classifyServerError({ status: 429 }).code, 'UPSTREAM_RATE_LIMITED');
  assert.equal(classifyServerError({ name: 'TimeoutError' }).code, 'UPSTREAM_TIMEOUT');
  assert.equal(classifyServerError(new Error('boom')).code, 'INTERNAL_ERROR');
});

/* -------------------------------------------------------------------------- */
/* 2. Correlation IDs & safe JSON error responses on live Express             */
/* -------------------------------------------------------------------------- */
test('P6-2: correlation IDs propagate safely and reject forged headers on live Express', async () => {
  assert.equal(resolveRequestId('valid-req_01.23'), 'valid-req_01.23');
  assert.match(resolveRequestId('bad\r\nheader: x'), /^cos-/);
  assert.match(resolveRequestId('<script>alert(1)</script>'), /^cos-/);
  assert.match(resolveRequestId('short'), /^cos-/);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;

  const send = (path, { method = 'GET', headers = {}, rawBody } = {}) =>
    new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      });
      req.on('error', reject);
      if (rawBody !== undefined) req.write(rawBody);
      req.end();
    });

  try {
    // 1. Valid client correlation ID echoed in header and /api/health body
    const health = await send('/api/health', { headers: { 'X-Request-Id': 'corr-probe-0042' } });
    assert.equal(health.status, 200);
    assert.equal(health.headers['x-request-id'], 'corr-probe-0042');
    const healthBody = JSON.parse(health.body);
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.requestId, 'corr-probe-0042');
    assert.equal(typeof healthBody.version, 'string');
    assert.equal(typeof healthBody.uptimeSeconds, 'number');

    // 2. Malicious X-Request-Id sanitized / replaced with server-minted cos-* ID
    const forged = await send('/api/health', { headers: { 'X-Request-Id': 'evil<script>' } });
    assert.equal(forged.status, 200);
    assert.match(String(forged.headers['x-request-id']), /^cos-/);

    // 3. Unknown /api path carries JSON error + requestId
    const notFound = await send('/api/nonexistent-phase6-check');
    assert.equal(notFound.status, 404);
    const nfBody = JSON.parse(notFound.body);
    assert.equal(nfBody.code, 'NOT_FOUND');
    assert.equal(nfBody.requestId, notFound.headers['x-request-id']);

    // 4. Malformed JSON returns safe typed JSON + requestId + no stack trace
    const badJson = await send('/api/nova/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'bad-json-req-01' },
      rawBody: '{"broken":',
    });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.headers['cache-control'], 'no-store');
    assert.equal(badJson.headers['x-request-id'], 'bad-json-req-01');
    const badBody = JSON.parse(badJson.body);
    assert.equal(badBody.code, 'INVALID_JSON');
    assert.equal(badBody.requestId, 'bad-json-req-01');
    assert.doesNotMatch(badJson.body, /SyntaxError|at JSON\.parse|node_modules/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

/* -------------------------------------------------------------------------- */
/* 3. ErrorBoundary recovery, bounded retry cap & route isolation             */
/* -------------------------------------------------------------------------- */
test('P6-3: ErrorBoundary recovers cleanly, enforces maxRetries cap, and resets on route change', async () => {
  clearClientEvents();
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost/',
  });
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevNavigator = globalThis.navigator;
  const prevError = console.error;

  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  console.error = () => {};

  try {
    const React = (await import('react')).default;
    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react');
    const { ErrorBoundary } = await import('../src/ui/ErrorBoundary.tsx');

    let shouldThrow = true;
    function FlakyChild() {
      if (shouldThrow) throw new Error('Simulated render crash with Bearer secret-abc12345');
      return React.createElement('div', { 'data-testid': 'healthy' }, 'Recovered!');
    }

    const snapshots = [];
    const renderTree = (resetKey) =>
      React.createElement(
        ErrorBoundary,
        {
          name: 'TestBoundary',
          resetKey,
          maxRetries: 2,
          fallbackRender: (ctx) => {
            snapshots.push(ctx);
            return React.createElement(
              'div',
              { role: 'alert' },
              React.createElement('span', { 'data-testid': 'err-id' }, ctx.errorId),
              React.createElement('span', { 'data-testid': 'can-retry' }, String(ctx.canRetry)),
              React.createElement('button', { 'data-testid': 'retry-btn', onClick: ctx.retry }, 'Retry'),
            );
          },
        },
        React.createElement(FlakyChild),
      );

    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);

    // 1. Initial crash: fallback rendered with safe errorId and canRetry=true
    await act(async () => { root.render(renderTree('/route-a')); });
    assert.equal(container.querySelector('[data-testid="can-retry"]')?.textContent, 'true');
    assert.match(container.querySelector('[data-testid="err-id"]')?.textContent || '', /^err-/);

    // 2. Retry #1 while still throwing -> retryCount=1, still canRetry=true
    await act(async () => { container.querySelector('[data-testid="retry-btn"]').click(); });
    assert.equal(snapshots[snapshots.length - 1].retryCount, 1);
    assert.equal(snapshots[snapshots.length - 1].canRetry, true);

    // 3. Retry #2 while still throwing -> retryCount=2, maxRetries reached -> canRetry=false!
    await act(async () => { container.querySelector('[data-testid="retry-btn"]').click(); });
    assert.equal(snapshots[snapshots.length - 1].retryCount, 2);
    assert.equal(snapshots[snapshots.length - 1].canRetry, false);

    // 4. Extra click beyond cap is ignored (no infinite retry loop)
    const countBefore = snapshots.length;
    await act(async () => { container.querySelector('[data-testid="retry-btn"]').click(); });
    assert.equal(snapshots.length, countBefore);

    // 5. Navigating to a new route (resetKey change) clears error and mounts healthy view
    shouldThrow = false;
    await act(async () => { root.render(renderTree('/route-b')); });
    assert.equal(container.querySelector('[data-testid="healthy"]')?.textContent, 'Recovered!');

    // 6. Client observability ring buffer redacted the secret token from the error message
    const events = getRecentClientEvents();
    assert.ok(events.length >= 1);
    assert.doesNotMatch(JSON.stringify(events), /secret-abc12345/);

    await act(async () => { root.unmount(); });
  } finally {
    console.error = prevError;
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    if (prevNavigator !== undefined) {
      Object.defineProperty(globalThis, 'navigator', { value: prevNavigator, configurable: true });
    }
  }

  // Verify App.tsx wraps both ExploreSurface and WorkspaceSurface in ErrorBoundary
  const appSrc = readFileSync('src/App.tsx', 'utf8');
  assert.match(appSrc, /name="ExploreSurface"/);
  assert.match(appSrc, /name=\{`WorkspaceSurface:\$\{route\.name\}`\}/);
  assert.match(appSrc, /SurfaceErrorFallback/);
});

/* -------------------------------------------------------------------------- */
/* 4. API retry limits, deterministic 4xx skip, immediate abort & dedupe      */
/* -------------------------------------------------------------------------- */
test('P6-4: retry policy skips 4xx/offline, aborts mid-delay immediately, and deduplicates in-flight reads', async () => {
  // Non-transient 4xx and offline are NOT retried
  assert.equal(isRetryable({ status: 400 }), false);
  assert.equal(isRetryable({ status: 401 }), false);
  assert.equal(isRetryable({ status: 403 }), false);
  assert.equal(isRetryable({ status: 404 }), false);
  assert.equal(isRetryable({ status: 422 }), false);
  assert.equal(isRetryable({ code: 'offline' }), false);

  // Transient 408/429/5xx/network ARE retryable
  assert.equal(isRetryable({ status: 408 }), true);
  assert.equal(isRetryable({ status: 429 }), true);
  assert.equal(isRetryable({ status: 503 }), true);
  assert.equal(isRetryable(new Error('network reset')), true);

  // 404 fails on attempt 1 without retrying
  let notFoundCalls = 0;
  await assert.rejects(
    () =>
      withRetry(
        async () => {
          notFoundCalls += 1;
          const err = Object.assign(new Error('Not Found'), { status: 404 });
          throw err;
        },
        { attempts: 4, delaysMs: [10, 10, 10] },
        { wait: async () => {} },
      ),
    /Not Found/,
  );
  assert.equal(notFoundCalls, 1, '404 must not be retried');

  // Abort wakes immediately during backoff sleep (does not wait 5000ms)
  const controller = new AbortController();
  const started = Date.now();
  setTimeout(() => controller.abort(), 15);
  await assert.rejects(
    () =>
      withRetry(
        async () => { throw Object.assign(new Error('503'), { status: 503 }); },
        { attempts: 3, delaysMs: [5000, 5000] },
        { signal: controller.signal },
      ),
    (err) => err?.name === 'AbortError',
  );
  assert.ok(Date.now() - started < 500, 'abort during backoff sleep must settle promptly');

  // Sleep rejects immediately when already aborted
  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(() => sleep(1000, preAborted.signal), (err) => err?.name === 'AbortError');

  // Bounded exponential backoff helper
  assert.equal(backoffDelayMs(500, 1, 2000), 500);
  assert.equal(backoffDelayMs(500, 2, 2000), 1000);
  assert.equal(backoffDelayMs(500, 5, 2000), 2000);

  // In-flight deduplication + per-caller abort isolation
  let fetches = 0;
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const c1 = new AbortController();
  const c2 = new AbortController();
  const p1 = dedupeInFlight('test:shared-key', async () => {
    fetches += 1;
    await barrier;
    return { value: 42 };
  }, c1.signal);
  const p2 = dedupeInFlight('test:shared-key', async () => {
    fetches += 1;
    return { value: 99 };
  }, c2.signal);
  assert.equal(fetches, 1, 'concurrent identical requests share one underlying loader');
  assert.equal(activeInFlightCount(), 1);

  // Aborting caller 1 rejects caller 1 while caller 2 still receives the payload
  c1.abort();
  await assert.rejects(() => p1, (err) => err?.name === 'AbortError');
  release();
  const result2 = await p2;
  assert.deepEqual(result2, { value: 42 });
  assert.equal(activeInFlightCount(), 0);
});

/* -------------------------------------------------------------------------- */
/* 5. Cache freshness labeling honesty                                        */
/* -------------------------------------------------------------------------- */
test('P6-5: freshness classification never labels cached or offline data as live', () => {
  const now = Date.parse('2026-11-26T12:00:00.000Z');
  const recent = '2026-11-26T11:55:00.000Z'; // 5 min old
  const old = '2026-11-26T10:00:00.000Z';    // 2 h old

  assert.equal(classifyFreshness(recent, 15 * 60_000, { now }).status, 'live');
  assert.equal(classifyFreshness(old, 15 * 60_000, { now }).status, 'stale');
  assert.equal(classifyFreshness(old, 15 * 60_000, { now }).isStale, true);

  // Cached data must NEVER be reported as live
  const cachedFresh = classifyFreshness(recent, 15 * 60_000, { isCached: true, now });
  assert.equal(cachedFresh.status, 'fresh');
  assert.notEqual(cachedFresh.status, 'live');

  const cachedStale = classifyFreshness(old, 15 * 60_000, { isCached: true, now });
  assert.equal(cachedStale.status, 'stale');

  // Offline status is explicit
  assert.equal(classifyFreshness(recent, 15 * 60_000, { isOffline: true, now }).status, 'offline');
  assert.equal(classifyFreshness(null, 15 * 60_000, { isOffline: true, now }).status, 'offline');
});

/* -------------------------------------------------------------------------- */
/* 6. Diagnostics secret redaction                                            */
/* -------------------------------------------------------------------------- */
test('P6-6: client diagnostics snapshot redacts secrets and exposes only safe runtime fields', async () => {
  clearClientEvents();
  recordClientError(
    'diagnostics-test',
    new Error('Failed with Bearer secret-token-999 AIzaSySecretKey1234567890123 user@example.com'),
    { apiKey: 'raw-key', token: 'raw-token', safeFlag: true },
  );

  const snapshot = await collectClientDiagnostics();
  assert.equal(typeof snapshot.appVersion, 'string');
  assert.equal(typeof snapshot.releaseChannel, 'string');
  assert.ok(Array.isArray(snapshot.caches));
  assert.ok(Array.isArray(snapshot.recentEvents));
  assert.equal(typeof snapshot.webgl.supported, 'boolean');

  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /secret-token-999/);
  assert.doesNotMatch(serialized, /AIzaSySecretKey/);
  assert.doesNotMatch(serialized, /user@example\.com/);
  assert.doesNotMatch(serialized, /raw-key/);
  assert.doesNotMatch(serialized, /raw-token/);

  const sanitized = sanitizeDiagnosticSnapshot({
    ok: 'yes',
    service_role: 'sb_secret_abc123456789',
    nested: { authorization: 'Bearer abcdef123456' },
  });
  assert.equal(sanitized.service_role, '[REDACTED]');
  assert.equal(sanitized.nested.authorization, '[REDACTED]');

  assert.equal(classifyClientError(new Error('Failed to fetch dynamically imported module')), 'CHUNK_LOAD_FAILED');
  assert.equal(classifyClientError(new Error('WebGL context lost')), 'WEBGL_CONTEXT_LOST');
});

/* -------------------------------------------------------------------------- */
/* 7. PWA update safety, private route exclusion & offline cache hygiene      */
/* -------------------------------------------------------------------------- */
test('P6-7: PWA configuration enables cache cleanup, excludes private/health APIs, and guards first-visit reload', () => {
  const viteCfg = readFileSync('vite.config.ts', 'utf8');
  assert.match(viteCfg, /cleanupOutdatedCaches:\s*true/);
  assert.match(viteCfg, /navigateFallbackDenylist:\s*\[\/\^\\\/api\\\/\/\]/);

  const networkOnlyBlock = /urlPattern:\s*\(\{ url \}\)\s*=>[\s\S]*?handler:\s*'NetworkOnly'/.exec(viteCfg);
  assert.ok(networkOnlyBlock, 'NetworkOnly block present');
  for (const requiredPath of [
    '/api/apod',
    '/api/iss',
    '/api/asteroids/neows',
    '/api/health',
    '/api/nova/',
    '/api/workspace/',
    '/api/community/',
    '/api/guardian/',
    '/api/forge/',
    '/api/earth/health',
    '/api/earth/analyst',
    '/api/earth/firms',
    '/api/earth/power',
  ]) {
    assert.ok(networkOnlyBlock[0].includes(`'${requiredPath}'`), `NetworkOnly must exclude ${requiredPath}`);
  }

  const firstCacheIdx = viteCfg.search(/cacheName:/);
  assert.ok(firstCacheIdx > networkOnlyBlock.index, 'NetworkOnly precedes every caching route');

  const mainSrc = readFileSync('src/main.tsx', 'utf8');
  assert.match(mainSrc, /hadController\s*=\s*Boolean\(navigator\.serviceWorker\.controller\)/);
  assert.match(mainSrc, /if\s*\(!hadController\s*\|\|\s*swRefreshing\)\s*return/);

  const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
});

/* -------------------------------------------------------------------------- */
/* 8. Deployment & security header consistency (vercel.json ↔ Express)        */
/* -------------------------------------------------------------------------- */
test('P6-8: vercel.json matches Express baseline security headers and enforces SW revalidation', () => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const catchAll = (vercel.headers || []).find((r) => r.source === '/(.*)');
  assert.ok(catchAll, 'vercel.json has catch-all /(.*) header rule');
  const map = Object.fromEntries(catchAll.headers.map((h) => [h.key, h.value]));
  const prod = securityHeaders({ isSecure: true });

  for (const header of [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Strict-Transport-Security',
    'Cross-Origin-Opener-Policy',
  ]) {
    assert.equal(map[header], prod[header], `vercel.json ${header} must match server/securityHeaders.ts`);
  }

  // Service worker scripts must not be immutably cached by CDN
  for (const swPath of ['/sw.js', '/registerSW.js']) {
    const rule = vercel.headers.find((r) => r.source === swPath);
    assert.ok(rule, `vercel.json must define Cache-Control for ${swPath}`);
    assert.match(rule.headers[0].value, /max-age=0/);
    assert.match(rule.headers[0].value, /must-revalidate/);
  }
});

/* -------------------------------------------------------------------------- */
/* 9. Accessibility & trilingual error recovery parity (en/si/ta)             */
/* -------------------------------------------------------------------------- */
test('P6-9: SurfaceErrorFallback is accessible and recovery strings exist in en, si, and ta', async () => {
  const fallbackSrc = readFileSync('src/ui/SurfaceErrorFallback.tsx', 'utf8');
  assert.match(fallbackSrc, /role="alert"/);
  assert.match(fallbackSrc, /aria-live="assertive"/);
  assert.match(fallbackSrc, /tabIndex=\{-1\}/);
  assert.match(fallbackSrc, /to="\/"/);
  assert.match(fallbackSrc, /to="\/workspace"/);

  const { interfaceCopyEn: enMod } = await import('../src/i18n/en/interfaceCopy.ts');
  const { interfaceCopySi: siMod } = await import('../src/i18n/si/interfaceCopy.ts');
  const { interfaceCopyTa: taMod } = await import('../src/i18n/ta/interfaceCopy.ts');

  const keys = [
    'destinationErrorTitle',
    'destinationErrorBody',
    'errorRetryLimitBody',
    'errorReloadPage',
    'errorReferenceLabel',
    'errorOfflineHint',
  ];
  for (const key of keys) {
    assert.ok(typeof enMod[key] === 'string' && enMod[key].trim().length > 0, `en missing ${key}`);
    assert.ok(typeof siMod[key] === 'string' && siMod[key].trim().length > 0, `si missing ${key}`);
    assert.ok(typeof taMod[key] === 'string' && taMod[key].trim().length > 0, `ta missing ${key}`);
  }
});
