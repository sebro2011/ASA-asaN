#!/usr/bin/env node
/**
 * COSMORA safe operational diagnostics report.
 *
 * Inspects local build/configuration consistency and runs an in-process
 * `/api/health` smoke probe without contacting external networks or printing
 * any environment variable values or secrets.
 *
 * Run: npm run check:diagnostics
 */
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import { app } from '../server.ts';
import { securityHeaders } from '../server/securityHeaders.ts';
import { APP_VERSION, RELEASE_CHANNEL } from '../src/lib/version.ts';

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail });
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
check('version-parity', pkg.version === APP_VERSION, `package.json=${pkg.version}, app=${APP_VERSION} (${RELEASE_CHANNEL})`);

// Vercel ↔ Express baseline header parity
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
const catchAll = (vercel.headers || []).find((r) => r.source === '/(.*)');
const vercelHeaderMap = Object.fromEntries((catchAll?.headers || []).map((h) => [h.key, h.value]));
const expressProdHeaders = securityHeaders({ isSecure: true });

for (const key of ['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Strict-Transport-Security', 'Cross-Origin-Opener-Policy']) {
  check(
    `vercel-header:${key}`,
    vercelHeaderMap[key] === expressProdHeaders[key],
    `vercel=${vercelHeaderMap[key] || 'MISSING'} | express=${expressProdHeaders[key]}`,
  );
}

const swRule = (vercel.headers || []).find((r) => r.source === '/sw.js');
check(
  'vercel-sw-no-cache',
  Boolean(swRule?.headers?.some((h) => h.key === 'Cache-Control' && h.value.includes('max-age=0'))),
  swRule ? 'Cache-Control max-age=0 present' : 'missing /sw.js Cache-Control rule',
);

// PWA Workbox safety
const viteCfg = readFileSync('vite.config.ts', 'utf8');
check('pwa-cleanup-caches', /cleanupOutdatedCaches:\s*true/.test(viteCfg), 'workbox.cleanupOutdatedCaches');
check('pwa-private-network-only', viteCfg.includes("'/api/nova/'") && viteCfg.includes("'/api/community/'") && viteCfg.includes("'/api/earth/health'"), 'private & health APIs excluded from SW cache');

// Build output presence (advisory when dist/ exists)
check('api-bundle-present', existsSync('api/index.js'), existsSync('api/index.js') ? 'api/index.js present' : 'missing api/index.js');

// In-process Express health + correlation ID probe
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
try {
  const port = server.address().port;
  const resp = await new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: '/api/health', method: 'GET', headers: { 'X-Request-Id': 'diag-check-0001' } },
      (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
  const parsed = JSON.parse(resp.body);
  check(
    'express-health-live',
    resp.status === 200 && parsed.status === 'ok' && parsed.version === APP_VERSION && resp.headers['x-request-id'] === 'diag-check-0001',
    `HTTP ${resp.status}, version=${parsed.version}, requestId=${resp.headers['x-request-id']}`,
  );
} finally {
  await new Promise((resolve) => server.close(resolve));
}

const failed = checks.filter((c) => !c.ok);
console.log(`\nCOSMORA Diagnostics — v${APP_VERSION} (${RELEASE_CHANNEL})`);
console.log('='.repeat(64));
for (const c of checks) {
  console.log(`  [${c.ok ? 'PASS' : 'FAIL'}] ${c.name.padEnd(36)} ${c.detail}`);
}
console.log('='.repeat(64));
console.log(`${checks.length - failed.length}/${checks.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
