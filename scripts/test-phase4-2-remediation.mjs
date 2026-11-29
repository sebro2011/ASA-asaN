/**
 * COSMORA — Phase 4.2 Critical Performance, WebGL & AR Remediation Test Suite.
 *
 * Verifies all five Phase 4.1 QA remediations with real runtime execution:
 *  - QA-1: Route-scoped least-privilege Permissions-Policy (Express + Vercel).
 *  - QA-2: Scoped GSAP camera tween controller (conflict cancellation,
 *          demand-render invalidation, unmount kill without disturbing
 *          unrelated GSAP tweens).
 *  - QA-3: Conservative adaptive GPU classification (GTX 960/960M/1050/Ti,
 *          Intel/AMD integrated GPUs, privacy-masked/empty renderers,
 *          high-end RTX/M-series preservation, low-RAM mobile manual cap).
 *  - QA-4: Route-gated Hero Earth image preload in external `theme-boot.js`
 *          matching `PosterEarth.tsx` identically (no inline script, no
 *          duplicate download, no preload on non-home routes).
 *  - QA-5: Opt-in user-activated AR camera lifecycle in `ARStarMap.jsx`
 *          (sky_dome default, zero mount `getUserMedia`, explicit activation,
 *          permission-denied & unsupported handling without auto-retry,
 *          clean track/resource teardown on exit and unmount).
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase4-2-remediation.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import gsap from 'gsap';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import {
  buildPermissionsPolicy,
  isArCameraRoute,
  securityHeaders,
} from '../server/securityHeaders.ts';
import { createCameraTweenController } from '../src/three/cameraTween.ts';
import {
  classifyGpuTier,
  isConstrainedGpuName,
  isHighTierGpuName,
  isMaskedOrUnknownGpuName,
} from '../src/three/quality.ts';
import {
  HERO_EARTH_IMAGE_HEIGHT,
  HERO_EARTH_IMAGE_SIZES,
  HERO_EARTH_IMAGE_SRC,
  HERO_EARTH_IMAGE_SRCSET,
  HERO_EARTH_IMAGE_WIDTH,
} from '../src/components/hero/PosterEarth.tsx';

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/.*$/gm, '');

/* ------------------------------------------- QA-1: Permissions-Policy */

test('QA-1: Permissions-Policy grants camera=(self) only on AR-capable Explore routes and denies everywhere else', () => {
  const arAllowedPaths = ['/', '/explore', '/explore/', '/explore/home', '/explore/3d', '/explore/3d/?mode=ar'];
  for (const pathname of arAllowedPaths) {
    assert.equal(isArCameraRoute(pathname), true, `${pathname} should allow same-origin AR camera`);
    const policy = buildPermissionsPolicy(pathname);
    assert.equal(
      policy,
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
      `${pathname} policy mismatch`
    );
    const headers = securityHeaders({ isSecure: true, pathname });
    assert.equal(headers['Permissions-Policy'], policy);
    assert.doesNotMatch(headers['Content-Security-Policy'], /script-src[^;]*unsafe-inline/);
  }

  const deniedPaths = [
    undefined,
    '/api/apod',
    '/api/chat',
    '/api/health',
    '/workspace',
    '/chat',
    '/news',
    '/search',
    '/settings',
    '/profile',
    '/cosmovision',
    '/explore/earth',
    '/explore/launch',
    '/explore/exoplanets',
    '/explore/3d/evil',
  ];
  for (const pathname of deniedPaths) {
    assert.equal(isArCameraRoute(pathname), false, `${String(pathname)} must deny camera`);
    const policy = buildPermissionsPolicy(pathname);
    assert.equal(
      policy,
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
      `${String(pathname)} must enforce camera=()`
    );
    assert.equal(securityHeaders({ isSecure: true, pathname })['Permissions-Policy'], policy);
  }

  // Express wiring preserves securityHeaders({ isSecure }) and applies req.path policy
  const serverSrc = readFileSync('server.ts', 'utf8');
  assert.match(serverSrc, /securityHeaders\(\{ isSecure \}\)/);
  assert.match(serverSrc, /buildPermissionsPolicy\(req\.path\)/);

  // Vercel static header rules enforce default-deny + narrow AR route allowlist
  const vercelConfig = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const headerRules = vercelConfig.headers || [];
  const getPolicyFor = (source) => {
    const rule = headerRules.find((r) => r.source === source);
    return rule?.headers?.find((h) => h.key === 'Permissions-Policy')?.value;
  };
  assert.equal(getPolicyFor('/(.*)'), 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  assert.equal(getPolicyFor('/'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  assert.equal(getPolicyFor('/explore'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  assert.equal(getPolicyFor('/explore/home'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  assert.equal(getPolicyFor('/explore/3d'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');

  // Preserve GLB/USDZ MIME rules untouched
  assert.ok(headerRules.some((r) => r.source === '/models/(.*).glb'));
  assert.ok(headerRules.some((r) => r.source === '/models/(.*).usdz'));
});

test('QA-1 (HTTP): Express serves route-scoped Permissions-Policy headers on real HTTP responses', async () => {
  const { app } = await import('../server.ts');
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const { port } = server.address();
    const check = async (path, expectedCamera) => {
      const res = await fetch(`http://127.0.0.1:${port}${path}`);
      const policy = res.headers.get('permissions-policy');
      assert.equal(
        policy,
        `${expectedCamera}, microphone=(), geolocation=(), payment=(), usb=()`,
        `HTTP ${path} Permissions-Policy mismatch`
      );
      assert.ok(res.headers.get('content-security-policy'), `HTTP ${path} must preserve CSP`);
    };

    await check('/', 'camera=(self)');
    await check('/explore', 'camera=(self)');
    await check('/explore/3d', 'camera=(self)');
    await check('/api/health', 'camera=()');
    await check('/workspace', 'camera=()');
    await check('/chat', 'camera=()');
    await check('/explore/earth', 'camera=()');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

/* ------------------------------------ QA-2: GSAP Camera Tween Lifecycle */

test('QA-2: createCameraTweenController invalidates on demand, prevents conflicts, and kills only owned tweens', async () => {
  let invalidateCount = 0;
  let controlsUpdateCount = 0;
  const controller = createCameraTweenController(() => {
    invalidateCount += 1;
  });

  const camPos = { x: 10, y: 10, z: 10 };
  const controls = {
    target: { x: 4, y: -3, z: 2 },
    update: () => {
      controlsUpdateCount += 1;
    },
  };

  // Start an unrelated GSAP tween that must NEVER be disturbed by camera cleanup
  const unrelated = { value: 0 };
  const unrelatedTween = gsap.to(unrelated, { value: 100, duration: 5 });

  // Rapidly fire two camera transitions (simulating reset / target spam)
  controller.animateTo(camPos, controls, [1, 2, 3], { duration: 0.4, ease: 'power2.out' });
  controller.animateTo(camPos, controls, [0, 1.5, 6.5], { duration: 0.05, ease: 'power2.out' });
  assert.equal(controller.hasActiveTweens(), true);
  assert.ok(invalidateCount >= 2, 'must invalidate immediately on transition start');

  await new Promise((resolve) => setTimeout(resolve, 120));

  assert.equal(controller.hasActiveTweens(), false);
  assert.ok(Math.abs(camPos.x - 0) < 0.05 && Math.abs(camPos.y - 1.5) < 0.05 && Math.abs(camPos.z - 6.5) < 0.05);
  assert.ok(Math.abs(controls.target.x) < 0.05 && Math.abs(controls.target.y) < 0.05 && Math.abs(controls.target.z) < 0.05);
  assert.ok(controlsUpdateCount >= 1, 'controls.update() must run during transition');

  // Start a long transition and simulate unmount via killOwned()
  controller.animateTo(camPos, controls, [99, 99, 99], { duration: 2, ease: 'power2.out' });
  assert.equal(controller.hasActiveTweens(), true);
  controller.killOwned();
  assert.equal(controller.hasActiveTweens(), false);

  const countAfterKill = invalidateCount;
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(invalidateCount, countAfterKill, 'killed camera tween must not keep calling invalidate()');
  assert.equal(unrelatedTween.isActive(), true, 'killOwned() must NEVER kill unrelated GSAP tweens');
  unrelatedTween.kill();

  // Verify SpaceLab3D and CelestialLab3D route both target switching and reset through createCameraTweenController
  for (const file of ['src/components/SpaceLab3D.jsx', 'src/components/CelestialLab3D.jsx']) {
    const src = stripComments(readFileSync(file, 'utf8'));
    assert.match(src, /createCameraTweenController/, `${file} must use createCameraTweenController`);
    assert.doesNotMatch(src, /\bgsap\.to\s*\(/, `${file} must not leave unguarded gsap.to() calls`);
    assert.match(src, /resetCameraHandlerRef/, `${file} must wire handleResetCamera via ref (zero React re-renders)`);
    assert.match(src, /killOwned\(\)/, `${file} must kill owned tweens on cleanup`);
  }
});

/* ----------------------------------- QA-3: Adaptive GPU Classification */

test('QA-3: Adaptive GPU classification handles GTX 960/960M/1050/Ti, integrated, and privacy-masked GPUs safely', () => {
  const desktop8Core = {
    cores: 8,
    memoryGB: 16,
    isMobile: false,
    supportsWebGL: true,
    supportsWebGL2: true,
    isSoftwareWebGL: false,
    saveData: false,
  };

  // Legacy 2GB–4GB discrete & entry GPUs must NEVER promote to tier-3 Ultra
  const legacyGpus = [
    'ANGLE (NVIDIA, NVIDIA GeForce GTX 960 Direct3D11 vs_5_0 ps_5_0)',
    'ANGLE (NVIDIA, NVIDIA GeForce GTX 960M Direct3D11)',
    'ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11)',
    'NVIDIA GeForce GTX 1050 2GB',
    'ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11)',
  ];
  for (const gpuRenderer of legacyGpus) {
    assert.equal(isConstrainedGpuName(gpuRenderer), true, `${gpuRenderer} should be classified constrained`);
    assert.equal(isHighTierGpuName(gpuRenderer), false, `${gpuRenderer} must not be high-tier`);

    const auto8 = classifyGpuTier({ ...desktop8Core, gpuRenderer }, 'auto');
    assert.equal(auto8.tier, 'tier-2', `${gpuRenderer} on 8-core desktop caps at tier-2 Balanced`);
    assert.equal(auto8.profile.enableShadows, false);

    const auto4 = classifyGpuTier({ ...desktop8Core, cores: 4, memoryGB: 8, gpuRenderer }, 'auto');
    assert.equal(auto4.tier, 'tier-1', `${gpuRenderer} on 4-core desktop maps to tier-1 Performance`);

    const manualHigh = classifyGpuTier({ ...desktop8Core, gpuRenderer }, 'high');
    assert.equal(manualHigh.tier, 'tier-2', `${gpuRenderer} manual high caps at tier-2 Balanced`);
  }

  // Integrated Intel/AMD GPUs on 8-core desktop must NEVER promote to tier-3 Ultra
  const integratedGpus = [
    'ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11)',
    'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)',
    'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11)',
    'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)',
    'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)',
    'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11)',
  ];
  for (const gpuRenderer of integratedGpus) {
    const res = classifyGpuTier({ ...desktop8Core, gpuRenderer }, 'auto');
    assert.notEqual(res.tier, 'tier-3', `${gpuRenderer} must not receive tier-3 Ultra`);
    assert.equal(res.tier, 'tier-2');
  }

  // Privacy-masked (Firefox "Mozilla", WebKit generic, empty) must default conservatively to tier-2
  const maskedGpus = ['', '   ', 'Mozilla', 'WebKit WebGL', 'ANGLE'];
  for (const gpuRenderer of maskedGpus) {
    assert.equal(isMaskedOrUnknownGpuName(gpuRenderer), true, `"${gpuRenderer}" must be detected as masked/unknown`);
    const autoRes = classifyGpuTier({ ...desktop8Core, gpuRenderer }, 'auto');
    assert.equal(autoRes.tier, 'tier-2', `masked GPU "${gpuRenderer}" must cap at tier-2 Balanced, never tier-3`);
    assert.equal(autoRes.profile.enableShadows, false);
    const highRes = classifyGpuTier({ ...desktop8Core, gpuRenderer }, 'high');
    assert.equal(highRes.tier, 'tier-2', `masked GPU "${gpuRenderer}" manual high caps safely at tier-2`);
  }

  // Known modern high-end desktop GPUs still receive tier-3 High Quality
  const highEndGpus = [
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
    'ANGLE (Apple, Apple M3 Pro, OpenGL 4.1)',
    'ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11)',
    'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)',
  ];
  for (const gpuRenderer of highEndGpus) {
    assert.equal(isHighTierGpuName(gpuRenderer), true, `${gpuRenderer} must remain high-tier`);
    assert.equal(classifyGpuTier({ ...desktop8Core, gpuRenderer }, 'auto').tier, 'tier-3');
  }

  // Low-RAM mobile (2GB RAM) manual 'high' override stays safely capped at tier-1 Performance
  const lowRamMobileHigh = classifyGpuTier(
    {
      cores: 4,
      memoryGB: 2,
      isMobile: true,
      supportsWebGL: true,
      supportsWebGL2: true,
      gpuRenderer: 'Adreno (TM) 506',
      isSoftwareWebGL: false,
      saveData: false,
    },
    'high'
  );
  assert.equal(lowRamMobileHigh.tier, 'tier-1');
  assert.equal(lowRamMobileHigh.profile.enablePostprocessing, false);
});

/* ------------------------------ QA-4: Hero Image Discovery & LCP Preload */

test('QA-4: theme-boot.js injects matching responsive Hero Earth preload only on homepage routes without inline scripts', () => {
  const bootCode = readFileSync('public/theme-boot.js', 'utf8');
  const indexHtml = readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '');

  // Strict CSP: zero inline scripts
  const inlineScripts = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1].trim())
    .filter(Boolean);
  assert.deepEqual(inlineScripts, [], 'index.html must not contain inline scripts');

  const runBootAt = (url) => {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url });
    const ctx = vm.createContext({
      window: dom.window,
      document: dom.window.document,
      localStorage: dom.window.localStorage,
      matchMedia: () => ({ matches: false }),
    });
    vm.runInContext(bootCode, ctx);
    // Run a second time to verify idempotency (no duplicate preload tags)
    vm.runInContext(bootCode, ctx);
    return dom.window.document;
  };

  for (const homePath of ['/', '/explore', '/explore/', '/explore/home']) {
    const doc = runBootAt(`https://cosmora.app${homePath}`);
    const links = doc.head.querySelectorAll('link[data-hero-earth-preload="true"]');
    assert.equal(links.length, 1, `${homePath} must inject exactly one Hero Earth preload`);
    const link = links[0];
    assert.equal(link.getAttribute('rel'), 'preload');
    assert.equal(link.getAttribute('as'), 'image');
    assert.equal(link.getAttribute('href'), HERO_EARTH_IMAGE_SRC);
    assert.equal(link.getAttribute('imagesrcset'), HERO_EARTH_IMAGE_SRCSET);
    assert.equal(link.getAttribute('imagesizes'), HERO_EARTH_IMAGE_SIZES);
    assert.equal(link.getAttribute('fetchpriority'), 'high');
  }

  for (const nonHomePath of ['/chat', '/workspace', '/news', '/settings', '/explore/3d', '/explore/earth', '/cosmovision']) {
    const doc = runBootAt(`https://cosmora.app${nonHomePath}`);
    const links = doc.head.querySelectorAll('link[data-hero-earth-preload="true"]');
    assert.equal(links.length, 0, `${nonHomePath} must NOT preload Hero Earth image`);
  }

  // Verify PosterEarth dimensions & App.tsx home-only fallback without pulling Three.js
  assert.equal(HERO_EARTH_IMAGE_WIDTH, 1024);
  assert.equal(HERO_EARTH_IMAGE_HEIGHT, 512);
  const appSrc = stripComments(readFileSync('src/App.tsx', 'utf8'));
  assert.match(appSrc, /showHeroPoster\s*=\s*tab\s*===\s*'home'/);
  assert.match(appSrc, /<PosterEarth\s*\/>/);
  assert.match(appSrc, /(?:lazy|lazyWithRetry)\(\(\)\s*=>\s*import\('\.\/explore\/ExploreApp/);
});

/* ------------------------------ QA-5: Explicit AR Camera Activation */

function setupJsdomGlobals() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'https://cosmora.app/explore/3d',
  });
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: globalThis.navigator,
    HTMLElement: globalThis.HTMLElement,
    Node: globalThis.Node,
    SVGElement: globalThis.SVGElement,
    getComputedStyle: globalThis.getComputedStyle,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
  };

  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  Object.defineProperty(globalThis, 'HTMLElement', { value: dom.window.HTMLElement, configurable: true });
  Object.defineProperty(globalThis, 'Node', { value: dom.window.Node, configurable: true });
  Object.defineProperty(globalThis, 'SVGElement', { value: dom.window.SVGElement, configurable: true });
  Object.defineProperty(globalThis, 'getComputedStyle', { value: dom.window.getComputedStyle.bind(dom.window), configurable: true });
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  return {
    dom,
    restore() {
      dom.window.close();
      for (const [key, val] of Object.entries(saved)) {
        if (val === undefined) {
          delete globalThis[key];
        } else {
          Object.defineProperty(globalThis, key, { value: val, configurable: true });
        }
      }
    },
  };
}

test('QA-5: ARStarMap defaults to sky_dome, requires explicit user activation, handles denial/unsupported safely, and cleans up tracks', async () => {
  const env = setupJsdomGlobals();
  try {
    const { default: ARStarMap } = await import('../src/components/ARStarMap.jsx');

    let getUserMediaCalls = 0;
    let trackStops = 0;
    let nextBehavior = 'allow';

    const fakeStream = () => ({
      getTracks: () => [
        {
          stop: () => {
            trackStops += 1;
          },
          getCapabilities: () => ({ torch: false }),
        },
      ],
      getVideoTracks: () => [
        {
          stop: () => {
            trackStops += 1;
          },
          getCapabilities: () => ({ torch: false }),
        },
      ],
    });

    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          getUserMediaCalls += 1;
          if (nextBehavior === 'deny') {
            const err = new Error('Permission denied');
            err.name = 'NotAllowedError';
            throw err;
          }
          return fakeStream();
        },
      },
    });

    const container = document.getElementById('root');
    const root = createRoot(container);

    // 1. Mount: must default to sky_dome with ZERO getUserMedia calls
    await act(async () => {
      root.render(React.createElement(ARStarMap, { lang: 'en' }));
    });
    assert.equal(getUserMediaCalls, 0, 'mount must NEVER call getUserMedia automatically');
    assert.match(container.textContent, /360° CELESTIAL DOME/);

    // 2. Click Live Real-AR Camera tab: shows consent explanation, still ZERO getUserMedia calls
    const realArBtn = container.querySelector('[data-testid="ar-mode-real-btn"]');
    assert.ok(realArBtn, 'Real-AR mode button must exist');
    await act(async () => {
      realArBtn.click();
    });
    assert.equal(getUserMediaCalls, 0, 'switching to AR setup view must wait for explicit camera activation click');
    const consentPanel = container.querySelector('[data-testid="ar-camera-consent-panel"]');
    assert.ok(consentPanel, 'explicit camera activation notice must be rendered');
    assert.match(consentPanel.textContent, /never uploaded/i);

    // 3. Denied camera permission: graceful notice, ZERO automatic retries
    nextBehavior = 'deny';
    const activateBtn = container.querySelector('[data-testid="ar-activate-camera-btn"]');
    assert.ok(activateBtn, 'Activate AR Camera button must exist');
    await act(async () => {
      activateBtn.click();
    });
    assert.equal(getUserMediaCalls, 1, 'explicit click calls getUserMedia once');
    assert.match(container.textContent, /Camera Permission Denied/);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(getUserMediaCalls, 1, 'must NEVER auto-retry after permission denial');

    // 4. Explicit retry after permission granted -> active camera + clean exit stops tracks
    nextBehavior = 'allow';
    const retryBtn = container.querySelector('[data-testid="ar-activate-camera-btn"]');
    await act(async () => {
      retryBtn.click();
    });
    assert.equal(getUserMediaCalls, 2);
    const exitActiveBtn = container.querySelector('[data-testid="ar-exit-active-btn"]');
    assert.ok(exitActiveBtn, 'explicit Exit AR Mode button must appear while camera is active');

    await act(async () => {
      exitActiveBtn.click();
    });
    assert.ok(trackStops >= 1, 'exiting AR mode must stop all active MediaStream tracks');
    assert.match(container.textContent, /360° CELESTIAL DOME/);

    // 5. Unsupported device (no navigator.mediaDevices)
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });
    await act(async () => {
      container.querySelector('[data-testid="ar-mode-real-btn"]').click();
    });
    await act(async () => {
      container.querySelector('[data-testid="ar-activate-camera-btn"]').click();
    });
    assert.match(container.textContent, /Camera Unavailable on This Device/);
    assert.equal(container.querySelector('[data-testid="ar-activate-camera-btn"]'), null, 'unsupported device hides activate button');
    assert.ok(container.querySelector('[data-testid="ar-exit-mode-btn"]'), 'unsupported device offers return to Sky Dome');

    // 6. Unmount while camera active stops all tracks cleanly
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => fakeStream(),
      },
    });
    await act(async () => {
      container.querySelector('[data-testid="ar-exit-mode-btn"]').click();
    });
    await act(async () => {
      container.querySelector('[data-testid="ar-mode-real-btn"]').click();
    });
    await act(async () => {
      container.querySelector('[data-testid="ar-activate-camera-btn"]').click();
    });
    const stopsBeforeUnmount = trackStops;
    await act(async () => {
      root.unmount();
    });
    assert.ok(trackStops > stopsBeforeUnmount, 'unmounting while AR camera is active must stop all tracks');
  } finally {
    env.restore();
  }
});
