/**
 * API contract test — every route, in-process, no network.
 *
 * The app is booted on an ephemeral port and every entry in `scripts/api-routes.mjs`
 * is replayed. The assertions are deliberately about *contract*, not about data:
 *
 *   - the route exists (a 404 means it was renamed, unrouted or swallowed)
 *   - the handler answers JSON, never an HTML error page
 *   - a crash (500/501) fails the run
 *   - every non-2xx body carries a machine-readable `code` (or the legacy
 *     `error` code used by the community router)
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-api-routes.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { API_ROUTES, verdict } from './api-routes.mjs';

async function startServer() {
  const { app } = await import('../server.ts');
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const { port } = server.address();
  return { server, base: `http://127.0.0.1:${port}` };
}

async function call(base, route) {
  const response = await fetch(base + route.path, {
    method: route.method,
    headers: { Accept: 'application/json', ...(route.body ? { 'Content-Type': 'application/json' } : {}) },
    body: route.body ? JSON.stringify(route.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: response.status, contentType, body };
}

test('every documented route exists and answers JSON', async () => {
  const { server, base } = await startServer();
  const failures = [];
  try {
    for (const route of API_ROUTES) {
      const response = await call(base, route);
      const outcome = verdict(route, response.status, response.body);
      if (!response.contentType.includes('json')) {
        failures.push(`${route.method} ${route.path} → ${response.status} ${response.contentType || '(no type)'}`);
        continue;
      }
      if (outcome !== 'ok') {
        failures.push(
          `${route.method} ${route.path} → ${response.status} ${outcome} (${route.why})`,
        );
      }
    }
  } finally {
    server.close();
  }

  assert.deepEqual(failures, [], `broken routes:\n${failures.join('\n')}`);
});

test('an unknown API path is a 404, so the inventory above is the real surface', async () => {
  const { server, base } = await startServer();
  try {
    const response = await fetch(`${base}/api/does-not-exist`);
    assert.equal(response.status, 404);
    assert.match(response.headers.get('content-type') || '', /json/);
    assert.equal((await response.json()).code, 'NOT_FOUND');
  } finally {
    server.close();
  }
});

test('a malformed body is a typed 400, never an HTML error page', async () => {
  const { server, base } = await startServer();
  try {
    const response = await fetch(`${base}/api/nova/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"messages": ',
    });
    assert.equal(response.status, 400);
    assert.match(response.headers.get('content-type') || '', /json/);
    const body = await response.json();
    assert.equal(body.code, 'INVALID_JSON');
    assert.ok(body.error);
  } finally {
    server.close();
  }
});

test('an authenticated oversized chat body is refused with a code, not a stack trace', async () => {
  const originalFetch = globalThis.fetch;
  const previousSupabaseUrl = process.env.SUPABASE_URL;
  const previousSupabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const testToken = 'test.api.routes.auth.access.token.12345678';
  const supabaseUrl = 'https://api-routes-auth.example.test';
  process.env.SUPABASE_URL = supabaseUrl;
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_api_routes_test_key_123456';
  let authChecks = 0;
  globalThis.fetch = async (target, init) => {
    if (String(target).startsWith(`${supabaseUrl}/auth/v1/user`)) {
      authChecks += 1;
      return Response.json({
        id: 'api-routes-test-user',
        aud: 'authenticated',
        role: 'authenticated',
        created_at: '2026-01-01T00:00:00.000Z',
      });
    }
    return originalFetch(target, init);
  };
  const { server, base } = await startServer();
  try {
    const response = await fetch(`${base}/api/nova/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${testToken}`,
      },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(200_000) }] }),
    });
    assert.equal(response.status, 413, `got ${response.status}`);
    const body = await response.json();
    assert.equal(body.code, 'REQUEST_TOO_LARGE');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(authChecks, 1, 'the oversized request is tested only after Supabase verifies its bearer token');
  } finally {
    server.close();
    globalThis.fetch = originalFetch;
    if (previousSupabaseUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousSupabaseUrl;
    if (previousSupabaseKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = previousSupabaseKey;
  }
});

test('every failure is machine-readable, in one of the two documented shapes', async () => {
  const { server, base } = await startServer();
  const offenders = [];
  try {
    for (const route of API_ROUTES) {
      if (route.method !== 'POST') continue;
      const response = await call(base, route);
      if (response.status < 400 || !response.body) continue;
      const hasCode = typeof response.body.code === 'string' && response.body.code.length > 0;
      const hasLegacyCode = typeof response.body.error === 'string';
      if (!hasCode && !hasLegacyCode) offenders.push(`${route.path} → ${JSON.stringify(response.body)}`);
    }
  } finally {
    server.close();
  }
  assert.deepEqual(offenders, [], `error bodies without a code:\n${offenders.join('\n')}`);
});

test('every NOVA chat API alias requires a verified account before validation or provider work', async () => {
  const { server, base } = await startServer();
  try {
    for (const path of ['/api/nova/chat', '/api/chat', '/api/openrouter/chat', '/api/nasa-ai']) {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'local', messages: [{ role: 'user', content: 'hello' }] }),
      });
      const body = await response.json();
      assert.equal(response.status, 401, `${path} rejects a valid-looking unauthenticated request`);
      assert.equal(body.code, 'AUTH_REQUIRED');
      assert.equal(response.headers.get('cache-control'), 'no-store');
    }
  } finally {
    server.close();
  }
});

/* -------------------------------------------------------------------- CORS */

test('same-origin POSTs survive a configured allow-list (the Vercel preview trap)', async () => {
  const { decideCors, parseAllowHosts } = await import('../server/cors.ts');
  const allowHosts = parseAllowHosts('https://nova.example.com');

  const sameOrigin = decideCors({
    origin: 'https://nova-preview-abc.vercel.app',
    host: 'nova-preview-abc.vercel.app',
    allowHosts,
    dev: false,
  });
  assert.equal(sameOrigin.grant, true);
  assert.equal(sameOrigin.reason, 'same-origin');

  const listed = decideCors({
    origin: 'https://nova.example.com',
    host: 'nova-preview-abc.vercel.app',
    allowHosts,
    dev: false,
  });
  assert.equal(listed.grant, true);
  assert.equal(listed.reason, 'allow-list');

  const foreign = decideCors({
    origin: 'https://evil.example.net',
    host: 'nova-preview-abc.vercel.app',
    allowHosts,
    dev: false,
  });
  assert.equal(foreign.grant, false, 'a foreign origin is never granted');
});

test('an unknown origin is refused a grant, never a 403', async () => {
  const { server, base } = await startServer();
  try {
    const response = await fetch(`${base}/api/health`, {
      headers: { Origin: 'https://evil.example.net' },
    });
    assert.notEqual(response.status, 403, 'CORS is enforced by the browser, not a 403');
    assert.match(response.headers.get('vary') || '', /origin/i);
    assert.equal((await response.json()).status, 'ok');

    // Development echoes any origin (iframe previews); production withholds the
    // grant for anything that is neither same-origin nor allow-listed.
    const dev = process.env.NODE_ENV !== 'production';
    assert.equal(
      response.headers.get('access-control-allow-origin'),
      dev ? 'https://evil.example.net' : null,
    );
  } finally {
    server.close();
  }
});

test('a same-origin request is echoed back so the browser will read the body', async () => {
  const { server, base } = await startServer();
  try {
    const origin = new URL(base).origin;
    const response = await fetch(`${base}/api/health`, { headers: { Origin: origin } });
    // The app is imported once per process, so NODE_ENV decides dev vs prod here;
    // either way a same-origin request must be granted.
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  } finally {
    server.close();
  }
});

test('upstream NASA payloads never carry the api_key back to the client', async () => {
  const { redactApiKeys } = await import('../server/nasaRoutes.ts');

  const payload = {
    element_count: 1,
    links: {
      next: 'http://api.nasa.gov/neo/rest/v1/feed?start_date=2026-11-15&api_key=gO6U24oJyJXepNqHc2DHk4qKYrHE6Ddj8EaNvCa7',
      self: 'http://api.nasa.gov/neo/rest/v1/feed?api_key=SECRETVALUE&detailed=false',
    },
    near_earth_objects: { '2026-11-09': [{ name: '(1998 VE31)', nasa_jpl_url: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=3092201' }] },
  };

  const clean = redactApiKeys(payload);
  const text = JSON.stringify(clean);
  assert.equal(/SECRETVALUE|gO6U24o/.test(text), false, 'no key material survives redaction');
  assert.match(clean.links.self, /api_key=\[redacted\]/);
  assert.match(clean.links.next, /start_date=2026-11-15/, 'the rest of the URL is preserved');
  assert.equal(clean.element_count, 1);
  assert.equal(clean.near_earth_objects['2026-11-09'][0].name, '(1998 VE31)');

  // Payloads without a key are returned by reference, not copied.
  const plain = { title: 'APOD' };
  assert.equal(redactApiKeys(plain), plain);
  assert.equal(redactApiKeys(null), null);

  // The served body is what actually leaked, so check the live route too.
  const { server, base } = await startServer();
  try {
    const response = await fetch(`${base}/api/asteroids/neows`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    const body = await response.text();
    assert.equal(/api_key=(?!\[redacted\])/.test(body), false, 'the served body is key-free');
  } finally {
    server.close();
  }
});

test('the APOD fallback hint names the real cause, never a guess', async () => {
  const { apodFallbackHint } = await import('../server/nasaRoutes.ts');

  // Observed live: api.nasa.gov answered 500 while the same key worked for NeoWs.
  const upstream = apodFallbackHint({ failureKind: 'upstream', upstreamStatus: 500, usingDemoKey: false });
  assert.match(upstream, /HTTP 500/);
  assert.doesNotMatch(upstream, /works for other NASA endpoints/);
  assert.doesNotMatch(upstream, /rejected/, 'a 500 is not a rejected key');

  const limited = apodFallbackHint({ failureKind: 'rate-limited', upstreamStatus: 429, usingDemoKey: false });
  assert.match(limited, /HTTP 429/);
  assert.match(limited, /rate limit/);

  const slow = apodFallbackHint({ failureKind: 'network', upstreamStatus: 0, usingDemoKey: false });
  assert.match(slow, /did not answer in time/);

  const noKey = apodFallbackHint({ failureKind: 'rate-limited', upstreamStatus: 429, usingDemoKey: true });
  assert.match(noKey, /DEMO_KEY/);

  // None pretends an unverified substitute is NASA data.
  for (const hint of [upstream, limited, slow]) assert.doesNotMatch(hint, /reference entry/);
});
