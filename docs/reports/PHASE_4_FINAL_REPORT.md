# COSMORA — Phase 4 Final Report: WebGL Performance, 3D Rendering & Core Web Vitals Optimization

**Date**: 2026-11-26
**Branch**: `arena/0aa823f7-asa-asan`
**Base Commit Before Phase 4**: `e19ba57` (Phase 3 complete)
**Supporting Artifacts**:
- Baseline Snapshot: `docs/reports/PHASE_4_BASELINE.md`
- Evidence-Based WebGL Audit: `docs/reports/PHASE_4_WEBGL_AUDIT.md`
- Integrated Phase 4 Verification Suite: `scripts/test-phase4-webgl-perf.mjs`

---

## 1. Executive Summary

Phase 4 executed a disciplined, evidence-based optimization pass across COSMORA's WebGL/Three.js/React Three Fiber scenes, AR/sensor components, adaptive GPU quality tiering, Core Web Vitals asset delivery, and Vite 8 / Rolldown bundle architecture — **without removing, rebuilding, or degrading any existing feature, API, scientific calculation, Phase 2 Liquid Glass surface, Phase 3 UI/navigation flow, WebXR/AR path, or PWA offline contract**.

Key outcomes:
- **Measured Bundle Improvements**:
  - Entry chunk `index-*.js` reduced from **`553.22 kB` (`173.43 kB` gz)** to **`347.44 kB` (`110.34 kB` gz)** (**−205.78 kB / −37.2% raw**, **−63.09 kB / −36.4% gzip**), resolving the `>500 kB` entry advisory.
  - `ChatSurface-*.js` reduced from **`655.93 kB` (`189.42 kB` gz)** to **`324.72 kB` (`87.50 kB` gz)** (**−331.21 kB / −50.5% raw**, **−101.92 kB / −53.8% gzip**) by dynamically loading `rehype-highlight` (`vendor-highlight`, `170.22 kB` raw) only when a reply contains fenced code blocks (` ``` `).
  - Total emitted JS chunks consolidated from **`97`** to **`88`** with dedicated long-lived cache groups (`vendor-react`, `vendor-supabase`, `vendor-i18n`, `vendor-markdown`, `vendor-highlight`) and PWA precache reduced from **`169` entries (`SW 12.9 kB`)** to **`160` entries (`SW 12.5 kB`)**.
- **Verified WebGL, GPU & Lifecycle Fixes**:
  - Fixed 7 leaked `THREE.Material` allocations, unconditional 60 FPS rendering, missing `IntersectionObserver`/`visibilitychange`/reduced-motion pause, missing `webglcontextlost`/`restored` + `ErrorBoundary` isolation, unclamped `delta` camera lerps, stray timers/listeners, and raw `backdrop-blur-xl` overlays in `components/AaaRocketLaunch.jsx`.
  - Eliminated 2 per-frame `THREE.Vector3` allocations inside `Globe3D.tsx`'s `renderLoop`, converted it to true demand-driven `requestAnimationFrame` scheduling (0 idle frames when settled & paused), wired `webglcontextlost`/`restored` fallback + hardware-capped DPR/anisotropy/textures, and fixed malformed `bg-abyss/70/*` classes.
  - Hardened `SpacecraftViewer.tsx` (idle `'demand'` frameloop + `invalidate()`, deferred non-selected GLB preload via `requestIdleCallback`, explicit shared GLTF cache ownership preservation), `SpaceLab3D.jsx` / `CelestialLab3D.jsx` / `ExoplanetLab.jsx` (`visibilitychange` pause + `!supportsWebGL` guard + GSAP `invalidate()`), `ARStarMap.jsx` (singleton `AudioContext` closed on unmount + rAF-coalesced `deviceorientation`), `ArModelViewer.jsx` (mount-safe retry), `PosterEarth.tsx` (high-priority responsive `<img>` for hero LCP), and `src/three/quality.ts` (accurate constrained-GPU detection so 2GB VRAM cards like NVIDIA GTX 960 + Intel Core i5-3330 never falsely classify as `tier-3` Ultra).
- **Verification**: Full suite expanded from **49/49** to **50/50** passing stages (`npm test`, including new `test:phase4-webgl-perf` 10/10), `npm run build` PASS, `npm run check:bundle` PASS, `npm run check:pwa` PASS, `git diff --check` clean.

---

## 2. Preflight & Baseline Summary

Recorded in `docs/reports/PHASE_4_BASELINE.md` prior to any code changes on commit `e19ba57`:
- **Branch & History Verified**: `arena/0aa823f7-asa-asan` containing `3f93e9d` (Phase 1), `58345b8` (SQL migration fix), `f88c82e` (Phase 2), and `e19ba57` (Phase 3); untracked `dev-dist/` preserved untouched.
- **Baseline Build**: `npm run build` PASS (`4.21s`, 3878 modules, 97 JS chunks totaling `5441.6 KiB`, 2 CSS files totaling `390.0 KiB`, 41 fonts totaling `915.4 KiB`, 169 PWA precache entries `7752.11 KiB`, SW `12.9 kB`).
- **Baseline `>500 kB` Chunks**: `three.module` (`716.39 kB`), `ChatSurface` (`655.93 kB`), `index` (`553.22 kB`).
- **Baseline Test Suite**: `49/49` stages passing; `api/index.js` synchronized (`1.0 MB`).
- **Sandbox Limitation Documented Upfront**: No headless Chromium/Chrome/Lighthouse/Playwright binary exists inside the container; all browser CWV/GPU metrics are honestly reported as unmeasured in-container rather than fabricated.

---

## 3. Complete WebGL & 3D Component Audit Summary

Full line-referenced audit recorded in `docs/reports/PHASE_4_WEBGL_AUDIT.md`. Thirteen WebGL/3D/AR/map surfaces were inspected across the repository:
- **High-priority defects found and fixed**: `components/AaaRocketLaunch.jsx` (live via `src/components/RocketLaunchSimulator.tsx` → `components/RocketLaunchSimulator.jsx`) and `src/components/earth/Globe3D.tsx`.
- **Medium-priority optimizations found and fixed**: `src/components/spacecraft/SpacecraftViewer.tsx`, `src/components/SpaceLab3D.jsx`, `src/components/CelestialLab3D.jsx`, `src/components/ARStarMap.jsx`, `src/three/quality.ts`, and `src/components/hero/PosterEarth.tsx`.
- **Low-priority hardening applied**: `src/components/ExoplanetLab.jsx`, `src/components/ArModelViewer.jsx`.
- **Audited and verified clean (no unnecessary edits)**: `src/components/hero/OrbitalEarth.tsx`, `src/components/planets/AdvancedMarsGlobe.jsx`, `src/components/DynamicStarfield.jsx`, and `src/components/earth/ImageryMap.tsx`.

---

## 4. Rocket Launch Simulator (`AaaRocketLaunch.jsx`) Optimizations

- **GPU Material Disposal**: Added unmount cleanup disposing all 7 owned `THREE.MeshStandardMaterial` / `THREE.MeshBasicMaterial` objects in `ProceduralSpaceVehicle`.
- **Adaptive Hardware Tiering**: Connected `useDevicePerformance()` to scale `dpr` (`qualityProfile.dpr`), star count (`5500 / 3200 / 1400` instead of hardcoded `8500`), engine `<Sparkles>` count (`65 / 40 / 20`, off under `prefers-reduced-motion`), antialiasing (`tier !== 'tier-1'`), and conditional `<Canvas shadows={qualityProfile.enableShadows}>`.
- **Visibility, Idle & Reduced-Motion Loop Gating**: Added `IntersectionObserver` (`inView`), `document.visibilitychange` (`tabVisible`), and `prefers-reduced-motion` listeners; `frameloop` switches to `'never'` off-screen/hidden and `'demand'` when idle under reduced motion.
- **Clamped Camera Delta**: Clamped `rawDelta` to `0.1s` in `CameraRigController` (`Math.min(1, dt * 3.5)` / `Math.min(1, dt * 4.0)`) to prevent lerp overshoots after tab switches; suppressed camera micro-shake and plume flicker under `prefers-reduced-motion`.
- **Context Loss, Eco Fallback & Error Boundary**: Added `webglcontextlost`/`webglcontextrestored` listeners with unmount teardown, `<ErrorBoundary>` isolation around `<Canvas>`, and a 2D telemetry fallback viewport preserving all launch physics, countdowns, telemetry HUD, and audio synth.
- **Timer, Fullscreen & Glass Hygiene**: Cleared `audioNoticeTimerRef` on unmount alongside interval timers, synced `fullscreenchange` for Escape exits, and replaced 6 raw `backdrop-blur-xl` classes with centralized `.lg-panel` surfaces.

---

## 5. Earth Globe (`Globe3D.tsx`) & Map (`ImageryMap.tsx`) Optimizations

- **Zero Per-Frame Allocations**: Replaced `new THREE.Vector3(0, 0, 1)` and `subsolarMarker.position.clone().normalize()` inside `renderLoop` with pre-allocated `zAxis` and the previously unused `subsolarMarkerTemp` vector (eliminating 120 allocations/sec at 60 FPS).
- **True Demand-Driven Render Loop**: Converted `renderLoop` from an unconditional 60 FPS `requestAnimationFrame` spin to `scheduleFrame()` / `requestRender()`, stopping `requestAnimationFrame` completely when the globe is paused/settled and waking immediately on drag, pinch, wheel, keyboard navigation, reset, grid/spin toggle, date/location change, texture arrival, resize, or visibility return.
- **WebGL Context Loss & Hardware Caps**: Wired `webglcontextlost` (cancels active RAF and invokes `onFallback('webgl')` to switch cleanly to the 2D Leaflet imagery map) and `webglcontextrestored` with full listener cleanup on unmount. Connected `useDevicePerformance()` to bound anisotropy, DPR, sphere tessellation (`72×54` low / `128×96` high), antialiasing, and WMS texture ladder (`[2048, 1024]` on `low` / `<=2048` VRAM-capped profiles).
- **UI Hygiene**: Fixed invalid `bg-abyss/70/75` and `bg-abyss/70/85` classes to `bg-abyss/75` and `bg-abyss/85`.
- **`ImageryMap.tsx`**: Verified Leaflet (`preferCanvas: true`, `keepBuffer: 1`, `map.remove()` cleanup) was already clean; preserved untouched.

---

## 6. Spacecraft Viewer (`SpacecraftViewer.tsx`) & GLTF Resource Lifecycle

- **Safe Shared GLTF Cache Ownership**: Preserved `scene.clone(true)` so per-instance rotation and shadow toggles never mutate the shared `useGLTF` cache, while explicitly **avoiding** disposal of shared GPU geometries/materials owned by the cache.
- **Demand-Mode Rendering When Paused**: Updated `<Canvas frameloop>` from `inView && tabVisible ? 'always' : 'demand'` to `!inView || !tabVisible ? 'never' : spinning && !reducedMotion ? 'always' : 'demand'`, with `invalidate()` wired in `SpacecraftModel` and `CameraFramingController` so spacecraft switches, camera resets, and `OrbitControls` interactions render crisply with zero idle GPU burn.
- **Idle-Deferred Background Preloads**: Updated `usePreloadSpacecraft(selected.glb)` to preload non-active GLB models during `requestIdleCallback` (with `600ms` timeout fallback) so background downloads never contend with the initially selected craft.
- **AR Preservation**: Preserved Android Scene Viewer (`arvr.google.com/scene-viewer/ar`) and iOS Quick Look (`rel="ar"`) paths untouched.

---

## 7. AR & WebXR Components (`ARStarMap.jsx`, `ArModelViewer.jsx`)

- **`ARStarMap.jsx`**:
  - **Eliminated `AudioContext` Leak**: Replaced per-lock `new AudioContext()` instantiation in `playTargetLockChime` with a single lazily-created `audioCtxRef` that resumes when suspended and closes cleanly on unmount.
  - **Coalesced Sensor Updates**: Throttled 60–120 Hz `deviceorientation` events into one `requestAnimationFrame` update pass with integer change deduplication (`pendingHeading !== lastHeading`, `pendingPitch !== lastPitch`) and guaranteed `cancelAnimationFrame` teardown on cleanup.
  - **Preserved AR/Camera Behavior**: Kept WebRTC `getUserMedia` stream track stop cleanup, torch toggle, front/rear camera flip, iOS orientation permission request, and canvas snapshot intact.
- **`ArModelViewer.jsx`**:
  - Added `isMountedRef` guard around the async `import('@google/model-viewer')` retry callback (`handleRetryViewer`) to prevent post-unmount state updates while keeping all `<model-viewer>` WebXR / Scene Viewer / Quick Look attributes, slots, and `StableModelViewerCanvas` untouched.

---

## 8. Shared 3D Labs (`SpaceLab3D.jsx`, `CelestialLab3D.jsx`, `ExoplanetLab.jsx`)

- **`SpaceLab3D.jsx` & `CelestialLab3D.jsx`**:
  - Added `document.visibilitychange` (`tabVisible`) listeners so background tabs pause `frameloop` to `'never'`.
  - Switched active `frameloop` to `!isInView || !tabVisible ? 'never' : autoRotate && !reducedMotion ? 'always' : 'demand'` and wired `invalidate()` inside `CameraGSAPController`'s GSAP `onUpdate` callbacks so camera transitions stay silky in `'demand'` mode.
  - Added `!supportsWebGL` guard before mounting `<Canvas>` so browsers without WebGL render a clean fallback rather than throwing.
- **`ExoplanetLab.jsx`**:
  - Updated `frameloop` to pause (`'never'`) when off-screen or hidden and drop to `'demand'` when `prefers-reduced-motion` is enabled; gated `antialias` on `labConfig.dpr[1] > 1.25`.

---

## 9. Adaptive Hardware Quality Profiles (GTX 960 2GB / i5-3330 / Low-End Mobile)

Updated `src/three/quality.ts` while maintaining 100% backward compatibility with existing `tier-0`..`tier-3` APIs:
- Added `AdaptiveRenderPreset` (`'high' | 'balanced' | 'performance' | 'eco'`) onto every `QualityProfile`.
- Removed overly broad `/geforce/i` from `HIGH_TIER_GPU_PATTERNS` and added `isConstrainedGpuName()` (`CONSTRAINED_GPU_PATTERNS`) covering legacy 2GB-VRAM desktop GPUs (`GTX 4xx–9xx`, `GT xxx`), older integrated GPUs (`Intel HD Graphics 2xxx–5xxx`), and older mobile GPUs (`Mali-4xx/Txxx`, `Adreno 3xx–5xx`, `PowerVR SGX`).
- Verified classification outcomes across target profiles:
  - **Intel Core i5-3330 (4 cores, 8GB RAM) + NVIDIA GTX 960 2GB** → `tier-1` (`performance`: DPR `[1, 1.25]`, shadows OFF, postprocessing OFF, 1024px max texture, 1800 stars). Even on an 8-core system or explicit `'high'` override, GTX 960 2GB is capped at `tier-2` (`balanced`: DPR `[1, 1.5]`, shadows OFF, 2048px max texture) — never pushed to `tier-3` Ultra 4K.
  - **Low-end Android (Adreno 506 / Mali-T830, 4GB RAM)** → `tier-1` (`performance`), or `tier-0` (`eco`) at `<= 2GB RAM` / `<= 2 cores` / Data Saver.
  - **Modern Desktop GPU (RTX 4070 / Apple M3 Pro, 8+ cores)** → `tier-3` (`high`).
  - **WebGL Unavailable / Software Rasterizer / Eco Preference** → `tier-0` (`eco`, `enableWebGL: false`).

---

## 10. Core Web Vitals Optimizations

- **LCP (Explore Home Hero — `PosterEarth.tsx`)**: Replaced the CSS `backgroundImage: 'url(/textures/earth/earth-day.jpg)'` (`232 KB`) with a preload-scanner-discoverable `<img src="/textures/earth/earth-day-1024.jpg" srcSet="/textures/earth/earth-day-1024.jpg 1024w, /textures/earth/earth-day.jpg 2048w" sizes="(max-width: 640px) 92vw, 62vw" width={1024} height={512} fetchPriority="high" decoding="async" alt="" />`. Mobile viewports now fetch the `65 KB` 1024px texture (3.6× smaller) immediately on HTML/JS render without loading Three.js.
- **CLS**: Explicit `width={1024}` / `height={512}` attributes on `PosterEarth`'s `<img>` inside the fixed-aspect circular frame, and fixed-height viewport containers preserved across all 3D labs, rocket simulator, and maps.
- **INP & Main-Thread Work**:
  - Eliminated 60–120 Hz unthrottled React state storms from `ARStarMap.jsx`'s `deviceorientation` handler via rAF coalescing + deduplication.
  - Eliminated synchronous parsing of `highlight.js` (`170.22 kB`) when opening NOVA Chat without code blocks.
  - Stopped unnecessary idle 60 FPS WebGL render loops in `Globe3D`, `SpacecraftViewer`, `SpaceLab3D`, `CelestialLab3D`, `ExoplanetLab`, and `AaaRocketLaunch`.

---

## 11. Bundle & Code-Splitting Results (Before vs After — Measured)

| Metric / Chunk | Baseline (`e19ba57`) | Phase 4 (Measured) | Delta |
|---|---:|---:|---:|
| **`index-*.js` (entry)** | `553.22 kB` (`173.43 kB` gz) | **`347.44 kB`** (`110.34 kB` gz) | **−205.78 kB (−37.2%) / −63.09 kB gz (−36.4%)** |
| **`ChatSurface-*.js`** | `655.93 kB` (`189.42 kB` gz) | **`324.72 kB`** (`87.50 kB` gz) | **−331.21 kB (−50.5%) / −101.92 kB gz (−53.8%)** |
| **`vendor-highlight-*.js`** | Bundled eagerly in `ChatSurface` | **`170.22 kB`** (`54.47 kB` gz, on-demand only) | Deferred until ` ``` ` code block appears |
| **`vendor-react-*.js`** | Merged into `index` | **`218.75 kB`** (`68.27 kB` gz) | Isolated for long-term vendor caching |
| **`vendor-supabase-*.js`** | Merged into `index` | **`216.09 kB`** (`55.73 kB` gz) | Isolated for long-term vendor caching |
| **`vendor-markdown-*.js`** | Merged into `ChatSurface` | **`161.25 kB`** (`48.15 kB` gz) | Isolated for long-term vendor caching |
| **`vendor-i18n-*.js`** | Merged into `index` | **`55.76 kB`** (`18.24 kB` gz) | Isolated for long-term vendor caching |
| **`ProfileSurface-*.js`** | Merged eagerly into `index` | **`7.94 kB`** (`2.27 kB` gz, lazy route) | Removed from entry load |
| **`three.module-*.js`** | `716.39 kB` (`182.88 kB` gz, lazy) | **`716.39 kB`** (`182.88 kB` gz, lazy) | Unchanged (upstream core, 0% in entry) |
| **Total JS chunks** | `97` (`5441.6 KiB`) | **`88`** (`5444.7 KiB`) | **−9 chunks** (cleaner consolidation) |
| **PWA precached entries** | `169` (`7752.11 KiB`, SW `12.9 kB`) | **`160`** (`7754.57 KiB`, SW `12.5 kB`) | **−9 precached entries** |
| **Vite client build time** | `4.21s` | **`3.04s`** | **−1.17s** |

**Why `three.module` remains `>500 kB`**: It is a single upstream ES module (`three/build/three.module.js`) already 100% lazy-loaded outside the entry chunk (`Entry includes three?: false`). Splitting Three.js internals artificially risks breaking R3F/drei module identity and tree-shaking.

---

## 12. WebGL Resilience & Error Isolation

- **WebGL Unavailable**: `AaaRocketLaunch`, `SpaceLab3D`, `CelestialLab3D`, `SpacecraftViewer`, `ExoplanetLab`, `OrbitalEarth`, and `Globe3D` all check WebGL support / renderer creation and fall back gracefully to 2D/Eco views.
- **Context Loss & Restoration**: Every active WebGL surface (`AaaRocketLaunch`, `Globe3D`, `SpacecraftViewer`, `SpaceLab3D`, `CelestialLab3D`, `ExoplanetLab`, `OrbitalEarth`) handles `webglcontextlost` (`event.preventDefault()`) and `webglcontextrestored` with cleanup on unmount.
- **Error Boundary Isolation**: Explore tabs remain isolated by `src/ui/ErrorBoundary.tsx`; `Hero.tsx` isolates `OrbitalEarth` with `<PosterEarth />`; `AaaRocketLaunch.jsx` now wraps `<Canvas>` inside `<ErrorBoundary>` with a 2D telemetry fallback; `SpaceLab3D`, `CelestialLab3D`, and `SpacecraftViewer` isolate 3D model loading inside `ModelErrorBoundary`.

---

## 13. Distinction: Measured Improvements vs Code-Level Optimizations vs Expected Unmeasured Improvements

| Category | Verified Evidence |
|---|---|
| **Directly Measured in Sandbox** | `index-*.js` −37.2% raw (−36.4% gz); `ChatSurface-*.js` −50.5% raw (−53.8% gz); `vendor-highlight` (`170.22 kB`) moved to on-demand dynamic import; `ProfileSurface` moved to lazy route (`7.94 kB`); JS chunk count `97 → 88`; PWA precache `169 → 160` entries; `tsc --noEmit` 0 errors; `npm test` `50/50` stages PASS; `check:bundle` & `check:pwa` PASS. |
| **Code-Level Optimizations Verified by Static & Unit/JSDOM Tests** | Material disposal in `AaaRocketLaunch`; zero per-frame `Vector3` allocations & demand-driven RAF in `Globe3D`; demand-mode frameloop + `invalidate()` + idle GLB preloading in `SpacecraftViewer`; `visibilitychange` + `!supportsWebGL` guards in `SpaceLab3D` / `CelestialLab3D` / `ExoplanetLab`; singleton `AudioContext` + rAF-coalesced `deviceorientation` in `ARStarMap`; GTX 960 2GB / i5-3330 constrained-GPU classification in `quality.ts`; high-priority responsive `<img>` in `PosterEarth`; lazy `rehype-highlight` JSDOM rendering in `MessageBody`. |
| **Expected Improvements (Not Directly Measured in Sandbox)** | Faster real-browser LCP on Explore Home (via preloadable `65 KB` mobile hero `<img>`), lower idle GPU/battery power and VRAM pressure on GTX 960 2GB / Android devices (via demand rendering, visibility pause, capped textures/DPR, and material disposal), lower TBT/INP on NOVA Chat and mobile AR Star Map. |

---

## 14. Sandbox Testing Limitations (Reported Honestly)

- No headless Chromium, Google Chrome, Playwright browser binary, or Lighthouse CLI is installed in this sandbox environment.
- Accordingly, live browser Core Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `TBT`), Lighthouse scores, real-GPU WebGL FPS traces, and Chrome DevTools GPU memory heap snapshots could **not** be measured inside this container and have **not** been fabricated.
- Real-device verification on desktop (e.g., Intel Core i5-3330 + NVIDIA GTX 960 2GB) and Android/iOS mobile hardware is recommended during user review.

---

## 15. Files Modified & Created

### Modified Files (15)
1. `components/AaaRocketLaunch.jsx` — GPU material disposal, adaptive quality tiering, visibility/IO/reduced-motion loop pause, clamped delta, context-loss + ErrorBoundary + 2D telemetry fallback, timer/fullscreen cleanup, centralized `.lg-panel` surfaces.
2. `src/components/earth/Globe3D.tsx` — Zero per-frame `Vector3` allocations, true demand-driven `requestAnimationFrame` loop, `webglcontextlost`/`restored` handling, hardware-capped anisotropy/DPR/texture ladder, fixed opacity classes.
3. `src/components/spacecraft/SpacecraftViewer.tsx` — Demand-mode `frameloop` + `invalidate()`, idle-deferred non-active GLB preloads, documented safe shared GLTF cache ownership.
4. `src/components/SpaceLab3D.jsx` — `visibilitychange` pause, demand-mode `frameloop`, GSAP `invalidate()`, `!supportsWebGL` guard.
5. `src/components/CelestialLab3D.jsx` — `visibilitychange` pause, demand-mode `frameloop`, GSAP `invalidate()`, `!supportsWebGL` guard.
6. `src/components/ExoplanetLab.jsx` — `never`/`demand` frameloop gating and tier-aware antialiasing.
7. `src/components/ARStarMap.jsx` — Singleton `AudioContext` closed on unmount + rAF-coalesced, deduplicated `deviceorientation` updates.
8. `src/components/ArModelViewer.jsx` — Mount-safe async retry guard (`isMountedRef`).
9. `src/components/hero/PosterEarth.tsx` — Responsive `<img>` (`earth-day-1024.jpg` / `earth-day.jpg`, `fetchPriority="high"`, explicit dimensions) for hero LCP.
10. `src/three/quality.ts` — `AdaptiveRenderPreset` (`high`/`balanced`/`performance`/`eco`), `isConstrainedGpuName()`, tightened `HIGH_TIER_GPU_PATTERNS` protecting GTX 960 2GB / legacy GPUs.
11. `src/workspace/chat/MessageBody.tsx` — On-demand dynamic import of `rehype-highlight` only when fenced code blocks (` ``` `) appear; preserved XSS safeguards.
12. `src/App.tsx` — Lazy-loaded `ProfileSurface` route.
13. `vite.config.ts` — Vite 8 Rolldown `build.rolldownOptions.output.codeSplitting.groups` (`vendor-react`, `vendor-supabase`, `vendor-i18n`, `vendor-highlight`, `vendor-markdown`).
14. `package.json` — Added `test:phase4-webgl-perf` and integrated it into `npm test`.
15. `docs/README.md` — Linked Phase 4 baseline, WebGL audit, and final reports to keep documentation index valid.

### Created Files (4)
1. `docs/reports/PHASE_4_BASELINE.md`
2. `docs/reports/PHASE_4_WEBGL_AUDIT.md`
3. `docs/reports/PHASE_4_FINAL_REPORT.md`
4. `scripts/test-phase4-webgl-perf.mjs`

---

## 16. Automated Verification Results

All checks executed on the final Phase 4 state:
- `npm run lint` (`tsc --noEmit`): **PASS** (0 errors)
- `npm run build` (`build:api` + `vite build` + `check:pwa`): **PASS** (`3.04s`, 160 PWA entries, SW `12.5 kB`)
- `npm run check:bundle`: **PASS** (`api/index.js` synchronized with `server/`)
- `npm run test:phase4-webgl-perf`: **PASS** (`10/10` tests)
- `npm run test:design`: **PASS** (`test-design-tokens` + `test-liquid-glass` + `test-phase3-ui`)
- `npm run test:contrast`: **PASS**
- `npm run test:a11y`: **PASS**
- `npm run test:focus-trap`: **PASS**
- `npm run test:docs-links`: **PASS**
- `npm test` (full integrated suite): **PASS (`50/50` stages vs `49/49` baseline)**
- `git diff --check`: **PASS** (no whitespace/conflict markers)

---

## 17. Preserved Invariants & Regression Checklist

- [x] Zero features removed or rebuilt from scratch
- [x] Scientific calculations (Cooper solar declination, GIBS WMS layers, rocket physics/staging/telemetry, exoplanet radii, climate stats) untouched
- [x] 3D engine (Three.js + R3F + Drei) preserved; WebXR / Android Scene Viewer / iOS Quick Look AR preserved
- [x] Phase 2 Liquid Glass Engine (`src/styles/liquid-glass.css`, `src/ui/LiquidGlass.tsx`) and Phase 3 UI/nav/modals preserved
- [x] Zero `any` shortcuts added (`test:any-budget` PASS)
- [x] Zero new dependencies added (`package-lock.json` unchanged)
- [x] `api/index.js` remains synchronized with `server/` (`check:bundle` PASS)
- [x] PWA offline build & precache verified (`check:pwa` PASS)
- [x] Untracked `dev-dist/` preserved untouched; no secrets/DB/env altered

---

## 18. Recommended Manual Verification Checklist (Real Hardware)

For final sign-off on real desktop & mobile GPUs before proceeding to Phase 5:
1. Run Lighthouse (Mobile & Desktop) against `npm run preview` on `/explore` and `/chat` to record live `LCP`, `INP`, `CLS`, and `TBT`.
2. On **i5-3330 + GTX 960 2GB** (or Chrome DevTools WebGL override), verify Launch Simulator, 3D Earth Globe, SpaceLab3D, CelestialLab3D, and SpacecraftViewer load in `tier-1`/`tier-2` without VRAM spikes, pause cleanly when switching tabs, and recover when triggering `WEBGL_lose_context`.
3. On Android/iOS mobile, verify AR Star Map camera permission, compass/gyro smoothness, target-lock chime without audio errors, and Android Scene Viewer / iOS Quick Look launch from SpacecraftViewer & ArModelViewer.
4. In NOVA Chat (`/chat`), confirm plain prose replies do **not** download `vendor-highlight-*.js` in DevTools Network, and code-block replies fetch `vendor-highlight-*.js` once and highlight syntax cleanly.

---

## 19. Status & Next Step

**Phase 4 is COMPLETE and committed on `arena/0aa823f7-asa-asan`.**
Execution is **PAUSED** here awaiting your review and explicit approval before any Phase 5 work begins.
