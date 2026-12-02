/**
 * Phase 8D verification suite — Bundle splitting (`index.css <= 220 KB`,
 * `ChatSurface <= 200 KB`), single Three.js core deduplication, rolling-FPS
 * adaptive quality governor, tiered device budgets, and WebGL context recovery UI.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase8d-perf-3d.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

import {
  createAdaptiveFpsGovernor,
  DEVICE_QUALITY_BUDGETS,
  stepTierDown,
  stepTierUp,
} from '../src/three/fpsGovernor.ts';

test('P8D-1: ChatSurface lazy-loads ForgeSurface via ForgeSurfaceRoute with localized Suspense fallback', () => {
  const src = readFileSync('src/workspace/chat/ChatSurface.tsx', 'utf8');
  assert.match(
    src,
    /const ForgeSurface = lazyWithRetry\(\(\) => import\('\.\.\/\.\.\/features\/hypothesis-forge\/ForgeSurfaceRoute'\)\)/,
    'ChatSurface must lazy-load ForgeSurfaceRoute (via lazyWithRetry so a failed chunk is re-imported after deploys)',
  );
  assert.doesNotMatch(
    src,
    /^import ForgeSurface from/m,
    'ChatSurface must not statically import ForgeSurface',
  );
  assert.match(src, /<Suspense[\s\S]*?<ForgeSurface/, 'ForgeSurface must render inside Suspense');
  assert.match(src, /hfLoadingSurface/, 'Suspense fallback must use localized hfLoadingSurface key');
});

test('P8D-2: Route CSS split keeps eager index.css <= 220 KB and ChatSurface <= 200 KB in dist/assets', () => {
  const assetsDir = join(process.cwd(), 'dist', 'assets');
  assert.ok(existsSync(assetsDir), 'dist/assets must exist (run npm run build first)');
  const files = readdirSync(assetsDir);

  const indexCss = files.find((f) => /^index-.*\.css$/.test(f));
  assert.ok(indexCss, 'dist/assets/index-*.css must exist');
  const indexCssKb = statSync(join(assetsDir, indexCss)).size / 1024;
  assert.ok(
    indexCssKb <= 220,
    `eager index.css (${indexCssKb.toFixed(1)} KiB) must be <= 220 KiB`,
  );

  const exploreCss = files.find((f) => /^(?:ExploreAppRoute|explore-utilities)-.*\.css$/.test(f));
  assert.ok(exploreCss, 'lazy explore-utilities-*.css chunk must exist');
  const exploreCssText = readFileSync(join(assetsDir, exploreCss), 'utf8');
  assert.ok(
    exploreCssText.includes('720px') && exploreCssText.includes('from-cyan-500'),
    'Explore CSS chunk must emit Explore Tailwind utilities on demand',
  );

  const forgeCss = files.find((f) => /^(?:ForgeSurfaceRoute|hypothesis-forge)-.*\.css$/.test(f));
  assert.ok(forgeCss, 'lazy hypothesis-forge-*.css chunk must exist');

  const chatJs = files.find((f) => /^ChatSurface-.*\.js$/.test(f));
  assert.ok(chatJs, 'dist/assets/ChatSurface-*.js must exist');
  const chatJsKb = statSync(join(assetsDir, chatJs)).size / 1024;
  assert.ok(
    chatJsKb <= 200,
    `ChatSurface chunk (${chatJsKb.toFixed(1)} KiB) must be <= 200 KiB`,
  );
});

test('P8D-3: Single Three.js core bundle across dist/assets and vite.config.ts dedupe safeguard', () => {
  const viteSrc = readFileSync('vite.config.ts', 'utf8');
  assert.match(viteSrc, /dedupe:\s*\[[\s\S]*?'three'/, 'vite.config.ts must dedupe three');

  const assetsDir = join(process.cwd(), 'dist', 'assets');
  const jsFiles = readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  const threeCoreChunks = jsFiles.filter((f) =>
    /THREE\.WebGLRenderer/.test(readFileSync(join(assetsDir, f), 'utf8')),
  );
  assert.equal(
    threeCoreChunks.length,
    1,
    `Expected exactly 1 Three.js core chunk, found ${threeCoreChunks.join(', ')}`,
  );
});

test('P8D-4: Adaptive FPS governor steps down smoothly on sustained low FPS, ignores tab spikes, and respects hardware ceiling', () => {
  assert.equal(DEVICE_QUALITY_BUDGETS['tier-3'].band, 'desktop-ultra');
  assert.equal(DEVICE_QUALITY_BUDGETS['tier-2'].band, 'desktop-midrange');
  assert.equal(DEVICE_QUALITY_BUDGETS['tier-1'].band, 'low-end');
  assert.equal(DEVICE_QUALITY_BUDGETS['tier-0'].band, 'eco-2d');

  assert.equal(stepTierDown('tier-3'), 'tier-2');
  assert.equal(stepTierDown('tier-2'), 'tier-1');
  assert.equal(stepTierDown('tier-1', 'tier-1'), 'tier-1');
  assert.equal(stepTierUp('tier-1', 'tier-2'), 'tier-2');
  assert.equal(stepTierUp('tier-2', 'tier-2'), 'tier-2');

  const gov = createAdaptiveFpsGovernor({
    initialTier: 'tier-3',
    ceilingTier: 'tier-3',
    minTier: 'tier-1',
    windowSize: 15,
    cooldownSamples: 15,
  });

  // Single 5-second tab-resume spike must NOT cause an immediate downgrade.
  const spike = gov.recordFrame(5.0);
  assert.equal(spike.tier, 'tier-3');
  assert.equal(spike.transition, 'steady');

  // Sustained 20 FPS (50ms/frame) across a full window triggers step-down to tier-2.
  let last = spike;
  for (let i = 0; i < 20; i += 1) {
    last = gov.recordFrame(0.05);
    if (last.transition === 'downgraded') break;
  }
  assert.equal(last.tier, 'tier-2', 'sustained 20 FPS steps tier-3 down to tier-2');
  assert.equal(last.transition, 'downgraded');

  // Sustained 60 FPS (16.6ms/frame) after cooldown upgrades back toward hardware ceiling.
  for (let i = 0; i < 20; i += 1) {
    last = gov.recordFrame(1 / 60);
    if (last.transition === 'upgraded') break;
  }
  assert.equal(last.tier, 'tier-3', 'sustained 60 FPS recovers up to ceiling tier-3');
  assert.equal(last.transition, 'upgraded');
});

test('P8D-5: WebGLContextRecovery renders localized alert/status UI and all 3D labs wire AdaptiveFpsMonitor', async () => {
  for (const file of [
    'src/components/CelestialLab3D.jsx',
    'src/components/SpaceLab3D.jsx',
    'src/components/ExoplanetLab.jsx',
    'src/components/hero/OrbitalEarth.tsx',
  ]) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /AdaptiveFpsMonitor/, `${file} must wire AdaptiveFpsMonitor`);
    assert.match(src, /webglcontextlost/, `${file} must preserve webglcontextlost listener`);
  }

  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  const React = await import('react');
  const { act } = React;
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider, initReactI18next } = await import('react-i18next');
  const i18next = (await import('i18next')).default;
  const { enTranslation } = await import('../src/i18n/en/index.ts');
  const { siTranslation } = await import('../src/i18n/si/index.ts');
  const { taTranslation } = await import('../src/i18n/ta/index.ts');
  const { default: WebGLContextRecovery } = await import('../src/three/WebGLContextRecovery.tsx');

  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    lng: 'si',
    fallbackLng: 'en',
    resources: {
      en: { translation: enTranslation },
      si: { translation: siTranslation },
      ta: { translation: taTranslation },
    },
  });

  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(WebGLContextRecovery, {
          reason: 'context-lost',
          onRestore: () => {},
          onEnableEco: () => {},
        }),
      ),
    );
  });

  assert.ok(host.innerHTML.includes('role="alert"'), 'context-lost recovery uses role="alert"');
  assert.ok(host.innerHTML.includes('3D දසුන ප්‍රතිස්ථාපනය කරන්න'), 'localizes Restore button in Sinhala');
  assert.ok(host.innerHTML.includes('lg-floating'), 'uses centralized Liquid Glass class');

  await act(async () => {
    root.unmount();
  });
  host.remove();
});
