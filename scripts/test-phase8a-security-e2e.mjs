/**
 * Phase 8A verification suite — Security Edge Parity, AR Permissions,
 * Localized Voice Fallbacks, and Optional Real-Browser E2E Probe.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase8a-security-e2e.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCsp, buildPermissionsPolicy, isArCameraRoute } from '../server/securityHeaders.ts';
import { classifyVoiceError, getVoiceFallbackMessage, normalizeVoiceLang } from '../src/lib/voiceFallback.ts';
import { E2E_ROUTES, REFLOW_VIEWPORTS, probeBrowserCapability } from './e2e/run-browser-qa.mjs';

test('P8A-1: vercel.json and Express share identical production CSP without unsafe script directives', () => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const catchAll = (vercel.headers || []).find((r) => r.source === '/(.*)');
  const csp = catchAll?.headers?.find((h) => h.key === 'Content-Security-Policy')?.value || '';
  const originCsp = buildCsp({ isSecure: true });

  assert.equal(csp, originCsp, 'CDN edge CSP must exactly match origin CSP');
  // Keep edge and origin strict while permitting the actual YouTube API chain.
  assert.match(csp, /script-src 'self' https:\/\/vercel\.live https:\/\/www\.youtube\.com\/iframe_api https:\/\/www\.youtube\.com\/s\/player\/ https:\/\/s\.ytimg\.com\/yts\/jsbin\/(?:;|$)/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.match(csp, /frame-src 'self' https:\/\/www\.youtube\.com https:\/\/www\.youtube-nocookie\.com https:\/\/player\.vimeo\.com/);
  assert.match(csp, /object-src 'none'/);
});

test('P8A-2: Express serves camera=(self) on /explore/ar and strict camera=() on non-AR routes while keeping microphone=()', async () => {
  assert.equal(isArCameraRoute('/explore/ar'), true);
  assert.equal(isArCameraRoute('/explore/ar/'), true);
  assert.equal(isArCameraRoute('/explore/ar/nested'), false);
  assert.equal(buildPermissionsPolicy('/explore/ar'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');

  const { app } = await import('../server.ts');
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const { port } = server.address();
    const cases = [
      ['/explore/ar', 'camera=(self)'],
      ['/explore/3d', 'camera=(self)'],
      ['/explore/earth', 'camera=()'],
      ['/chat', 'camera=()'],
      ['/forge', 'camera=()'],
      ['/api/health', 'camera=()'],
    ];
    for (const [pathname, expectedCamera] of cases) {
      const res = await fetch(`http://127.0.0.1:${port}${pathname}`);
      assert.equal(
        res.headers.get('permissions-policy'),
        `${expectedCamera}, microphone=(), geolocation=(), payment=(), usb=()`,
        `${pathname} Permissions-Policy mismatch`,
      );
      assert.ok(res.headers.get('content-security-policy'), `${pathname} must send CSP`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('P8A-3: Voice/microphone denial and unavailable-device fallbacks localize cleanly across en, si, ta', () => {
  assert.equal(normalizeVoiceLang('si-LK'), 'si');
  assert.equal(normalizeVoiceLang('ta-IN'), 'ta');
  assert.equal(normalizeVoiceLang('en-US'), 'en');
  assert.equal(normalizeVoiceLang(undefined), 'en');

  assert.equal(classifyVoiceError('not-allowed'), 'permission-denied');
  assert.equal(classifyVoiceError('service-not-allowed'), 'permission-denied');
  assert.equal(classifyVoiceError('SecurityError'), 'permission-denied');
  assert.equal(classifyVoiceError('audio-capture'), 'device-unavailable');
  assert.equal(classifyVoiceError('not-found'), 'device-unavailable');
  assert.equal(classifyVoiceError('network'), 'network');
  assert.equal(classifyVoiceError('unsupported'), 'unsupported');

  const kinds = ['not-allowed', 'audio-capture', 'network', 'unsupported', 'aborted', 'mystery'];
  for (const kind of kinds) {
    const enMsg = getVoiceFallbackMessage(kind, 'en');
    const siMsg = getVoiceFallbackMessage(kind, 'si-LK');
    const taMsg = getVoiceFallbackMessage(kind, 'ta-IN');
    assert.ok(enMsg.length > 10, `en message for ${kind}`);
    assert.match(siMsg, /[\u0D80-\u0DFF]/, `si message for ${kind} must use Sinhala script`);
    assert.match(taMsg, /[\u0B80-\u0BFF]/, `ta message for ${kind} must use Tamil script`);
  }

  // Ensure VoiceSearchInput and useVoiceNavigation both consume the shared localized helper
  const voiceInputSrc = readFileSync('src/components/VoiceSearchInput.tsx', 'utf8');
  const voiceNavSrc = readFileSync('src/hooks/useVoiceNavigation.js', 'utf8');
  assert.match(voiceInputSrc, /getVoiceFallbackMessage/);
  assert.match(voiceInputSrc, /role="alert"/);
  assert.match(voiceNavSrc, /getVoiceFallbackMessage/);
});

test('P8A-4: Optional real-browser E2E harness probes capability honestly without fabricating results', async () => {
  assert.ok(E2E_ROUTES.some((r) => r.path === '/explore/ar'), 'E2E route matrix must cover /explore/ar');
  assert.ok(REFLOW_VIEWPORTS.some((v) => v.width === 320), 'Reflow matrix must cover 320px (400% zoom)');

  const probe = await probeBrowserCapability();
  assert.equal(typeof probe.playwrightInstalled, 'boolean');
  assert.equal(typeof probe.browserBinaryAvailable, 'boolean');
  assert.equal(typeof probe.axeCoreInstalled, 'boolean');
  assert.ok(probe.status === 'READY' || probe.status === 'NOT MEASURED');
  if (!probe.playwrightInstalled || !probe.browserBinaryAvailable) {
    assert.equal(probe.status, 'NOT MEASURED', 'Missing browser runtime must report NOT MEASURED, never PASS');
  }
});
