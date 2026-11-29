/**
 * COSMORA — Phase 4 WebGL Performance, 3D Lifecycle, Adaptive GPU Profiles &
 * Core Web Vitals Verification Suite.
 *
 * Verifies:
 *  1. Adaptive GPU profiles (High Quality / Balanced / Performance / Eco),
 *     including legacy 2GB VRAM cards (NVIDIA GeForce GTX 960 + Intel Core
 *     i5-3330), low-end mobile GPUs, software rasterizers, and WebGL-unavailable
 *     fallbacks.
 *  2. `components/AaaRocketLaunch.jsx` GPU material disposal, adaptive DPR /
 *     star / shadow gating, IntersectionObserver + visibilitychange pause,
 *     reduced-motion support, clamped delta, timer/fullscreen cleanup,
 *     webglcontextlost handling, and ErrorBoundary isolation.
 *  3. `src/components/earth/Globe3D.tsx` zero per-frame Vector3 allocations,
 *     demand-driven rAF scheduling, webglcontextlost/restored cleanup, and
 *     hardware-capped anisotropy/DPR/texture ladder.
 *  4. `src/components/spacecraft/SpacecraftViewer.tsx` safe shared GLTF cache
 *     ownership (cloning without disposing shared geometry/materials),
 *     demand-mode rendering when paused/reduced-motion, and idle background
 *     preloading.
 *  5. `SpaceLab3D.jsx`, `CelestialLab3D.jsx`, and `ExoplanetLab.jsx`
 *     visibilitychange pause, demand/never frameloop gating, and WebGL-unavailable
 *     guards.
 *  6. `ARStarMap.jsx` and `ArModelViewer.jsx` singleton AudioContext cleanup,
 *     rAF-coalesced deviceorientation updates, camera track cleanup, and
 *     mount-safe async retry.
 *  7. Core Web Vitals & bundle splitting contracts: `PosterEarth.tsx` LCP
 *     responsive image (`fetchPriority="high"`), `MessageBody.tsx` JSDOM
 *     rendering & on-demand `rehype-highlight` loading, lazy `ProfileSurface`,
 *     and Vite 8 Rolldown vendor code-splitting groups.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase4-webgl-perf.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import {
  classifyGpuTier,
  isConstrainedGpuName,
  isHighTierGpuName,
  QUALITY_PROFILES,
} from '../src/three/quality.ts';

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/.*$/gm, '');

/* ------------------------------------------- 1. Adaptive GPU profiles */

test('GTX 960 2GB and legacy GPUs are classified conservatively, never as tier-3 Ultra', () => {
  assert.equal(isConstrainedGpuName('ANGLE (NVIDIA, NVIDIA GeForce GTX 960 Direct3D11)'), true);
  assert.equal(isHighTierGpuName('ANGLE (NVIDIA, NVIDIA GeForce GTX 960 Direct3D11)'), false);
  assert.equal(isConstrainedGpuName('NVIDIA GeForce GTX 750 Ti'), true);
  assert.equal(isConstrainedGpuName('Intel(R) HD Graphics 4000'), true);
  assert.equal(isConstrainedGpuName('Adreno (TM) 506'), true);
  assert.equal(isConstrainedGpuName('Mali-T830'), true);

  // Target constrained desktop: Intel Core i5-3330 (4 cores, 8GB RAM) + NVIDIA GTX 960 2GB
  const i5Gtx960 = {
    cores: 4,
    memoryGB: 8,
    isMobile: false,
    supportsWebGL: true,
    supportsWebGL2: true,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 960 Direct3D11 vs_5_0 ps_5_0)',
    isSoftwareWebGL: false,
    saveData: false,
  };
  const autoRes = classifyGpuTier(i5Gtx960, 'auto');
  assert.equal(autoRes.tier, 'tier-1');
  assert.equal(autoRes.profile.preset, 'performance');
  assert.equal(autoRes.profile.enableShadows, false);
  assert.equal(autoRes.profile.enablePostprocessing, false);
  assert.ok(autoRes.profile.dpr[1] <= 1.25);
  assert.ok(autoRes.profile.maxTextureSize <= 1024);

  // Even on an 8-core desktop or explicit manual 'high' override, GTX 960 2GB caps at Balanced (tier-2)
  const gtx960With8Cores = { ...i5Gtx960, cores: 8 };
  const auto8Core = classifyGpuTier(gtx960With8Cores, 'auto');
  assert.equal(auto8Core.tier, 'tier-2');
  assert.equal(auto8Core.profile.preset, 'balanced');
  assert.equal(auto8Core.profile.enableShadows, false);
  assert.ok(auto8Core.profile.maxTextureSize <= 2048);

  const manualHigh = classifyGpuTier(gtx960With8Cores, 'high');
  assert.equal(manualHigh.tier, 'tier-2');
  assert.equal(manualHigh.profile.preset, 'balanced');
});

test('all 4 quality tiers expose High / Balanced / Performance / Eco semantic presets', () => {
  assert.equal(QUALITY_PROFILES['tier-0'].preset, 'eco');
  assert.equal(QUALITY_PROFILES['tier-1'].preset, 'performance');
  assert.equal(QUALITY_PROFILES['tier-2'].preset, 'balanced');
  assert.equal(QUALITY_PROFILES['tier-3'].preset, 'high');

  // Modern high-end GPU still receives tier-3 High Quality
  const rtx4070 = classifyGpuTier(
    {
      cores: 12,
      memoryGB: 16,
      isMobile: false,
      supportsWebGL: true,
      supportsWebGL2: true,
      gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
      isSoftwareWebGL: false,
    },
    'auto'
  );
  assert.equal(rtx4070.tier, 'tier-3');
  assert.equal(rtx4070.profile.preset, 'high');

  // Low-end Android mobile (4GB RAM, Adreno 506) receives tier-1 Performance
  const androidMid = classifyGpuTier(
    {
      cores: 8,
      memoryGB: 4,
      isMobile: true,
      supportsWebGL: true,
      supportsWebGL2: true,
      gpuRenderer: 'Adreno (TM) 506',
      isSoftwareWebGL: false,
    },
    'auto'
  );
  assert.equal(androidMid.tier, 'tier-1');
  assert.equal(androidMid.profile.preset, 'performance');

  // WebGL unavailable always falls back cleanly to tier-0 Eco
  const noWebgl = classifyGpuTier(
    {
      cores: 8,
      memoryGB: 16,
      isMobile: false,
      supportsWebGL: false,
      supportsWebGL2: false,
      gpuRenderer: '',
      isSoftwareWebGL: false,
    },
    'high'
  );
  assert.equal(noWebgl.tier, 'tier-0');
  assert.equal(noWebgl.profile.preset, 'eco');
  assert.equal(noWebgl.profile.enableWebGL, false);
});

/* --------------------------------- 2. RocketLaunchSimulator lifecycle */

test('AaaRocketLaunch disposes owned materials, pauses when hidden/offscreen, handles context loss, and removes raw backdrop-blur', () => {
  const src = stripComments(readFileSync('components/AaaRocketLaunch.jsx', 'utf8'));

  assert.match(src, /Object\.values\(materials\)\.forEach\(\(mat\)\s*=>\s*mat\.dispose\(\)\)/, 'must dispose procedural materials on unmount');
  assert.match(src, /useDevicePerformance/, 'must read adaptive GPU profile');
  assert.match(src, /IntersectionObserver/, 'must pause when scrolled out of view');
  assert.match(src, /visibilitychange/, 'must pause when tab is hidden');
  assert.match(src, /prefers-reduced-motion/, 'must respect reduced motion');
  assert.match(src, /fullscreenchange/, 'must sync fullscreen state on Escape');
  assert.match(src, /webglcontextlost/, 'must handle WebGL context loss');
  assert.match(src, /webglcontextrestored/, 'must handle WebGL context restoration');
  assert.match(src, /ErrorBoundary/, 'must isolate Canvas inside ErrorBoundary');
  assert.match(src, /Math\.min\(rawDelta,\s*0\.1\)/, 'must clamp camera lerp delta');
  assert.match(src, /clearTimeout\(audioNoticeTimerRef\.current\)/, 'must clear audio notice timer on unmount');
  assert.doesNotMatch(src, /backdrop-blur-/, 'must not use raw backdrop-blur utilities over WebGL canvas');
  assert.doesNotMatch(src, /count=\{8500\}/, 'must not hardcode 8500 stars on all GPUs');
});

/* ------------------------------------------- 3. Globe3D lifecycle */

test('Globe3D eliminates per-frame Vector3 allocations, uses demand-driven rAF, and handles WebGL context loss', () => {
  const src = stripComments(readFileSync('src/components/earth/Globe3D.tsx', 'utf8'));

  assert.match(src, /useDevicePerformance/, 'must consult adaptive hardware profile');
  assert.match(src, /webglcontextlost/, 'must register webglcontextlost listener');
  assert.match(src, /webglcontextrestored/, 'must register webglcontextrestored listener');
  assert.match(src, /removeEventListener\('webglcontextlost'/, 'must clean up webglcontextlost on unmount');
  assert.match(src, /scheduleFrame/, 'must schedule animation frames on demand');
  assert.match(src, /if \(animating\)\s*\{\s*frame = requestAnimationFrame\(renderLoop\);/s, 'must stop rAF when globe is idle and settled');

  // Extract renderLoop body and ensure zero `new THREE.Vector3` or `.clone()` per frame
  const loopMatch = src.match(/function renderLoop\(\)\s*\{([\s\S]*?)^\s*\}/m);
  assert.ok(loopMatch, 'renderLoop function must exist');
  assert.doesNotMatch(loopMatch[1], /new THREE\.Vector3/, 'renderLoop must not allocate Vector3 per frame');
  assert.doesNotMatch(loopMatch[1], /\.clone\(\)/, 'renderLoop must not call .clone() per frame');
  assert.doesNotMatch(src, /bg-abyss\/70\//, 'must not contain broken Tailwind opacity utility syntax');
});

/* --------------------------------------- 4. SpacecraftViewer safety */

test('SpacecraftViewer preserves shared GLTF cache ownership, uses demand mode when paused, and defers background preloads', () => {
  const src = stripComments(readFileSync('src/components/spacecraft/SpacecraftViewer.tsx', 'utf8'));

  assert.match(src, /scene\.clone\(true\)/, 'must clone cached GLTF scene without mutating cache');
  assert.doesNotMatch(src, /meshObj\.geometry\.dispose\(\)/, 'must NOT dispose shared geometries owned by useGLTF cache');
  // Perf fix: heavy 3D models caused slow load — eager preload of 4 GLBs (~1.2MB) disabled;
  // allow either deferred idle preload or no eager preload at all
  assert.ok(
    /requestIdleCallback/.test(src) || !/useGLTF\.preload\(glb/.test(src),
    'must defer non-active GLB preloads during idle time or disable eager preload',
  );
  assert.match(src, /frameloop=\{!inView \|\| !tabVisible \? 'never' : spinning && !reducedMotion \? 'always' : 'demand'\}/);
  assert.match(src, /invalidate\(\)/, 'must invalidate canvas on model/camera updates in demand mode');
  assert.match(src, /arvr\.google\.com\/scene-viewer\/ar/, 'must preserve Android Scene Viewer AR');
  assert.match(src, /rel="ar"/, 'must preserve iOS Quick Look AR');
});

/* --------------------------- 5. SpaceLab3D / CelestialLab3D / Exoplanet */

test('SpaceLab3D, CelestialLab3D, and ExoplanetLab pause on visibilitychange and guard WebGL availability', () => {
  const spaceLab = stripComments(readFileSync('src/components/SpaceLab3D.jsx', 'utf8'));
  const celestialLab = stripComments(readFileSync('src/components/CelestialLab3D.jsx', 'utf8'));
  const exoLab = stripComments(readFileSync('src/components/ExoplanetLab.jsx', 'utf8'));

  for (const [name, src] of [
    ['SpaceLab3D.jsx', spaceLab],
    ['CelestialLab3D.jsx', celestialLab],
  ]) {
    assert.match(src, /visibilitychange/, `${name} must pause rendering when browser tab is hidden`);
    assert.match(src, /!supportsWebGL/, `${name} must guard against unavailable WebGL`);
    assert.match(src, /onUpdate:\s*\(\)\s*=>\s*invalidate\(\)/, `${name} must invalidate demand frames during GSAP camera fly-to`);
  }

  assert.match(exoLab, /frameloop=\{!isInView \|\| !tabVisible \? 'never' : reducedMotion \? 'demand' : 'always'\}/);
});

/* ----------------------------- 6. ARStarMap & ArModelViewer lifecycle */

test('ARStarMap reuses and closes a single AudioContext and rAF-coalesces deviceorientation updates', () => {
  const starMap = stripComments(readFileSync('src/components/ARStarMap.jsx', 'utf8'));
  const modelViewer = stripComments(readFileSync('src/components/ArModelViewer.jsx', 'utf8'));

  assert.match(starMap, /audioCtxRef/, 'ARStarMap must reuse a single AudioContext ref');
  assert.match(starMap, /audioCtxRef\.current\.close\(\)/, 'ARStarMap must close AudioContext on unmount');
  assert.match(starMap, /requestAnimationFrame\(flushOrientation\)/, 'ARStarMap must coalesce orientation sensor updates via rAF');
  assert.match(starMap, /cancelAnimationFrame\(rafId\)/, 'ARStarMap must cancel pending sensor rAF on cleanup');
  assert.match(starMap, /getTracks\(\)\.forEach\(track\s*=>\s*track\.stop\(\)\)/, 'ARStarMap must stop WebRTC camera tracks on cleanup');

  assert.match(modelViewer, /isMountedRef/, 'ArModelViewer must guard async retry against post-unmount state updates');
  assert.match(modelViewer, /import\('@google\/model-viewer'\)/, 'ArModelViewer must keep model-viewer lazily imported');
});

/* ------------------- 7. Core Web Vitals, lazy loading & code splitting */

test('PosterEarth uses high-priority responsive <img> for LCP with zero Three.js imports', () => {
  const poster = stripComments(readFileSync('src/components/hero/PosterEarth.tsx', 'utf8'));
  assert.doesNotMatch(poster, /from\s+['"]three['"]|@react-three/);
  assert.match(poster, /<img\b/);
  assert.match(poster, /fetchPriority="high"/);
  assert.match(poster, /srcSet=.*earth-day-1024\.(?:jpg|webp).*earth-day\.(?:jpg|webp)/s);
  assert.match(poster, /decoding="async"/);
  assert.match(poster, /width=\{1024\}/);
  assert.match(poster, /height=\{512\}/);
});

test('App.tsx lazy-loads ProfileSurface, ChatSurface, and ExploreApp, and vite.config.ts splits vendor groups cleanly', () => {
  const appSrc = stripComments(readFileSync('src/App.tsx', 'utf8'));
  const viteSrc = readFileSync('vite.config.ts', 'utf8');

  assert.match(appSrc, /const ProfileSurface = (?:lazy|lazyWithRetry)\(/);
  assert.match(appSrc, /const ChatSurface = (?:lazy|lazyWithRetry)\(/);
  assert.match(appSrc, /const ExploreApp = (?:lazy|lazyWithRetry)\(/);

  assert.match(viteSrc, /rolldownOptions/);
  assert.match(viteSrc, /codeSplitting/);
  assert.match(viteSrc, /vendor-react/);
  assert.match(viteSrc, /vendor-supabase/);
  assert.match(viteSrc, /vendor-i18n/);
  assert.match(viteSrc, /vendor-markdown/);
  assert.match(viteSrc, /vendor-highlight/);
});

test('MessageBody renders markdown safely, keeps rehype-highlight lazy, and renders fenced code cleanly in JSDOM', async () => {
  const msgSrc = stripComments(readFileSync('src/workspace/chat/MessageBody.tsx', 'utf8'));
  assert.doesNotMatch(msgSrc, /^import\s+rehypeHighlight\s+from\s+['"]rehype-highlight['"]/m, 'rehype-highlight must not be statically imported');
  assert.match(msgSrc, /import\('rehype-highlight'\)/, 'rehype-highlight must load dynamically on code fences');
  assert.doesNotMatch(msgSrc, /rehype-raw/, 'raw HTML injection must remain disabled');

  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'https://cosmora.local/chat',
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });

  const { default: MessageBody } = await import('../src/workspace/chat/MessageBody.tsx');
  const container = dom.window.document.getElementById('root');
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(MessageBody, {
        content: 'Orbital check: [NASA](https://nasa.gov) and [blocked](javascript:alert(1)).',
      })
    );
  });

  const links = container.querySelectorAll('a');
  assert.equal(links.length, 1, 'javascript: link must be neutralized');
  assert.equal(links[0].getAttribute('href'), 'https://nasa.gov');
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');

  await act(async () => {
    root.render(
      React.createElement(MessageBody, {
        content: '```js\nconst v = Math.sqrt(398600.4418 / 6778);\n```',
      })
    );
    await new Promise((r) => setTimeout(r, 80));
  });

  assert.match(container.textContent, /398600\.4418/, 'fenced code block content must render cleanly');

  await act(async () => {
    root.unmount();
  });
  dom.window.close();
});
