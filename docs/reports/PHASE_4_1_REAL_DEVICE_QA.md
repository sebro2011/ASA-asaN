# COSMORA — Phase 4.1 Independent Real-Browser & Device Performance QA Report

**Date**: 2026-11-26
**QA Scope**: Read-Only Independent Validation of Phase 4 (`5021135`)
**Branch**: `arena/0aa823f7-asa-asan`
**Validated Commit**: `502113587d36c2c08e0006c436eaeb337037198a` (`5021135`)
**Validation Mode**: **STRICTLY READ-ONLY** — zero source/config edits, zero dependency installs, zero commits/pushes/merges/deployments.

**Status Legend**: `PASS` | `FAIL` | `NOT TESTED` | `NOT MEASURED` | `BLOCKED`
*(Unavailable real-browser, real-GPU, and physical-device tests are never converted into `PASS`.)*

---

## 1. Environment and Available Tools

| Probe | Observed Value | Status |
|---|---|---|
| Operating System / Kernel | `Linux e2b.local 6.1.158+ #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux` | Observed |
| CPU / RAM | `2` vCPU cores · `3.8 GiB` RAM (`0B` swap) | Observed |
| Hardware GPU Device (`/dev/dri`) | No `/dev/dri` GPU device nodes; no `glxinfo` or `lspci` | Unavailable |
| Node.js / npm | Node `v22.22.3` · npm `10.9.8` | Available |
| Three.js (installed in `node_modules`) | `three@0.183.2` | Available |
| JSDOM (installed in `node_modules`) | `jsdom@31.0.1` | Available |
| Google Chrome (`google-chrome`, `google-chrome-stable`) | Not installed on PATH or filesystem (`/usr`, `/opt`, `/home`, `/snap`) | **UNAVAILABLE** |
| Chromium (`chromium`, `chromium-browser`) | Not installed | **UNAVAILABLE** |
| Microsoft Edge (`microsoft-edge`, `msedge`) | Not installed | **UNAVAILABLE** |
| Mozilla Firefox (`firefox`) | Not installed | **UNAVAILABLE** |
| Playwright (`playwright`, `playwright-core`, `~/.cache/ms-playwright`) | Not installed; no cached browser binaries | **UNAVAILABLE** |
| Puppeteer (`puppeteer`, `puppeteer-core`, `~/.cache/puppeteer`) | Not installed; no cached browser binaries | **UNAVAILABLE** |
| Lighthouse (`lighthouse` CLI / package) | Not installed | **UNAVAILABLE** |
| Xvfb / Browser DevTools / WebGL Hardware Diagnostics | `xvfb-run` not installed; no GUI/DevTools/WebGL driver available | **UNAVAILABLE** |

No dependencies or browser binaries were installed during this read-only QA pass.

---

## 2. Git and Commit Verification

| Check | Result | Evidence |
|---|---|---|
| Current branch | **PASS** | `git branch --show-current` → `arena/0aa823f7-asa-asan` |
| Commit SHA matches Phase 4 | **PASS** | `git rev-parse --short HEAD` → `5021135` (`502113587d36c2c08e0006c436eaeb337037198a`, `perf(phase-4): optimize WebGL lifecycle, adaptive GPU tiers, CWV and bundle splitting`, 19 files changed, `+1509 / -199`) |
| Working tree unchanged prior to QA report | **PASS** | `git status --short` returned only `?? dev-dist/` before report generation |
| Existing untracked `dev-dist/` preserved | **PASS** | Untouched throughout QA |
| Baseline & Phase 4 reports inspected | **PASS** | Read `docs/reports/PHASE_4_BASELINE.md`, `docs/reports/PHASE_4_WEBGL_AUDIT.md`, and `docs/reports/PHASE_4_FINAL_REPORT.md` |

---

## 3. Browser Compatibility

| Target Browser / Engine | Status | Reason / Evidence |
|---|---|---|
| Google Chrome (Desktop) | **BLOCKED** | Binary unavailable in sandbox |
| Chromium (Headless / Desktop) | **BLOCKED** | Binary unavailable in sandbox |
| Microsoft Edge | **BLOCKED** | Binary unavailable in sandbox |
| Mozilla Firefox | **BLOCKED** | Binary unavailable in sandbox |
| Safari / Mobile Safari (iOS) | **NOT TESTED** | macOS/iOS unavailable in Linux sandbox |
| Android Chrome (Physical Device) | **NOT TESTED** | No physical Android device attached |
| JSDOM (`jsdom@31.0.1`) automated DOM & React suites | **PASS** | All JSDOM-based tests inside `npm test` (50/50 stages) executed and passed cleanly |

---

## 4. Lighthouse Results

**Status: BLOCKED / NOT MEASURED** — Neither Lighthouse nor any Chromium/Chrome browser binary is installed in this sandbox environment.

| Page | Mode | Perf | A11y | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| COSMORA Homepage (`/`) | Desktop & Mobile | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **BLOCKED** |
| COSMORA Explore (`/explore`) | Desktop & Mobile | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **BLOCKED** |
| NOVA Workspace (`/workspace`) | Desktop & Mobile | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **BLOCKED** |
| Earth Intelligence Lab (`/explore/earth`) | Desktop & Mobile | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **BLOCKED** |
| Representative 3D (`/explore/3d`, `/explore/launch`) | Desktop & Mobile | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **BLOCKED** |

*Test URL / Browser Version / Lighthouse Version / Device Simulation*: N/A (no browser or Lighthouse installed; zero scores fabricated).

---

## 5. Core Web Vitals Results

### 5.1 Real-User Field Measurements (CrUX) & Laboratory Measurements
- **Real-User Field (CrUX) LCP / INP / CLS**: **NOT MEASURED** (no production telemetry/CrUX feed queried).
- **Laboratory Browser LCP / INP / CLS**: **BLOCKED / NOT MEASURED** (no browser engine installed).

### 5.2 Independent Code & Built-Artifact Validation (Non-Browser Static/Build Checks)

| Check | Status | Evidence & Independent QA Findings |
|---|---|---|
| **LCP — `PosterEarth.tsx` `<img>` markup, `fetchPriority="high"`, `srcSet`, and dimensions** | **PASS** (markup only) | Verified in `src/components/hero/PosterEarth.tsx:27-37`: renders `<img src="/textures/earth/earth-day-1024.jpg" srcSet="/textures/earth/earth-day-1024.jpg 1024w, /textures/earth/earth-day.jpg 2048w" sizes="(max-width: 640px) 92vw, 62vw" width={1024} height={512} fetchPriority="high" decoding="async" alt="" />`. Both textures verified on disk (`65,653 B` and `237,376 B`, HTTP 200). |
| **LCP — Early HTML preload-scanner discovery of Hero Earth image on `/`** | **FAIL** (architectural finding — Medium severity) | Independent inspection of `dist/index.html` and `src/App.tsx:27,82-92,193` confirms `/` renders `<ExploreSurface>`, which **lazy-loads** `ExploreApp-Dsw04guH.js` (`293.67 kB` raw / `82.09 kB` gz). `dist/index.html` contains **no `<link rel="preload" as="image">`** for `/textures/earth/earth-day-1024.jpg`. Therefore, the browser preload scanner CANNOT discover the hero image until **two sequential JS hops** complete: (1) eager entry chunks (`625.55 kB` raw / `196.63 kB` gz across `index`, `vendor-react`, `vendor-i18n`, runtime helpers) execute, and (2) `ExploreApp` (`293.67 kB`) downloads, parses, and mounts `Hero` → `PosterEarth`. |
| **INP — Navigation, NOVA Workspace & `ChatSurface` runtime responsiveness** | **NOT MEASURED** (runtime) / **PASS** (code-level) | Runtime long tasks and INP cannot be measured without a browser. Code-level check confirms `MessageBody.tsx` defers `vendor-highlight` (`170.22 kB` raw) until fenced code (` ``` `) appears, and `ARStarMap.jsx` rAF-coalesces `deviceorientation` updates. |
| **CLS — Explicit dimensions & fixed-height 3D containers** | **NOT MEASURED** (runtime) / **PASS** (code-level) | Runtime CLS cannot be measured without a browser. Code-level check confirms explicit `width={1024} height={512}` on `PosterEarth` `<img>` inside absolute container and fixed viewport heights (`h-[340px] sm:h-[460px]` in `Globe3D`, `h-[420px] sm:h-[520px]` in `SpacecraftViewer`, `h-[620px] sm:h-[720px]` in `AaaRocketLaunch`, `h-[720px] sm:h-[800px]` in `SpaceLab3D`, `h-[700px] sm:h-[780px]` in `CelestialLab3D`). |

---

## 6. WebGL Initialization Results

Real WebGL context creation, shader compilation on GPU drivers, console inspection, and live context-loss tests require a browser with a WebGL backend and are therefore **BLOCKED / NOT TESTED** in this container.

| Scene / Component | Live Browser WebGL Init | Code-Level Lifecycle & Fallback Audit |
|---|---|---|
| `components/AaaRocketLaunch.jsx` | **BLOCKED** | **PASS (code-level)**: guards `supportsWebGL && qualityProfile.enableWebGL && !isOptimizedModeActive && !contextLost`, wraps `<Canvas>` in `ErrorBoundary`, handles `webglcontextlost`/`restored`, disposes 7 materials on unmount, clears all 3 timers, syncs `fullscreenchange`, clamps camera `rawDelta <= 0.1`. *Minor observation*: `flightTimerRef` (`setInterval` 110ms) continues advancing flight state while tab is hidden even though `<Canvas frameloop="never">` pauses rendering. |
| `src/components/earth/Globe3D.tsx` | **BLOCKED** | **PASS (code-level)**: wraps `new THREE.WebGLRenderer(...)` in `try/catch` calling `onFallback('webgl')`, wires `webglcontextlost`/`restored` with unmount cleanup, eliminates per-frame `Vector3` allocations inside `renderLoop`, uses demand-driven `scheduleFrame()` stopping rAF when settled/paused, disposes textures/geometries/materials/renderer + `forceContextLoss()`. *Note*: `onContextLost` immediately calls `fallbackRef.current('webgl')`, which sets `useGlobe(false)` in `EarthIntelligenceLab.jsx:1013` and switches cleanly to the 2D Leaflet map (`ImageryMap`). |
| `src/components/spacecraft/SpacecraftViewer.tsx` | **BLOCKED** | **PASS (code-level)**: guards `supportsWebGL && viewerConfig.enableWebGL && !isOptimizedModeActive && !contextLost`, handles `webglcontextlost`/`restored`, clones cached GLTF (`scene.clone(true)`) without disposing shared cache buffers, defers background GLB preloads via `requestIdleCallback`, uses `frameloop` `'never'`/`'demand'`/`'always'` with `invalidate()`. |
| `src/components/SpaceLab3D.jsx` | **BLOCKED** | **FAIL (code-level finding — Medium severity)**: `CameraGSAPController` calls `invalidate()`, `visibilitychange` pauses `frameloop` to `'never'`, and `!supportsWebGL` guard exists; **however**, `handleResetCamera` (`src/components/SpaceLab3D.jsx:570-590`) creates untracked `gsap.to` tweens outside `<Canvas>` with **no `invalidate()` callback** on the `camera.position` tween and **no cleanup `.kill()` on unmount**, risking stale camera frames in `frameloop="demand"` (when `autoRotate === false` or `reducedMotion === true`) and post-unmount tween ticks. |
| `src/components/CelestialLab3D.jsx` | **BLOCKED** | **FAIL (code-level finding — Medium severity)**: Same defect as `SpaceLab3D.jsx` — `handleResetCamera` (`src/components/CelestialLab3D.jsx:797-817`) runs untracked `gsap.to` tweens outside `<Canvas>` without explicit `invalidate()` on camera position updates or unmount `.kill()`. |
| `src/components/ExoplanetLab.jsx` | **BLOCKED** | **PASS (code-level)**: `frameloop` switches `'never'` / `'demand'` (reduced motion) / `'always'`, handles `webglcontextlost`/`restored`, disposes procedural textures & shaders, verified via `test:exoplanet-final3d`. |
| `src/components/ARStarMap.jsx` | **BLOCKED** | **FAIL (pre-existing privacy/permission finding — Medium severity, not introduced in Phase 4)**: AudioContext reuse/close and rAF-coalesced `deviceorientation` cleanup are verified PASS; **however**, `arMode` initializes to `'real_ar'` (`src/components/ARStarMap.jsx:370`), causing `useEffect` (`L502-510`) to call `startCamera()` (`getUserMedia`) automatically on component mount **without an explicit user gesture**. |
| `src/components/ArModelViewer.jsx` | **BLOCKED** | **PASS (code-level)**: Lazy dynamic `import('@google/model-viewer')`, `isMountedRef` async retry guard, reduced-motion auto-rotate pause, `error` listener cleanup, preserved WebXR / Scene Viewer / Quick Look attributes. |

*(Important: Code-level disposal audits do NOT prove runtime GPU driver memory is leak-free; live browser GPU heap verification remains NOT MEASURED.)*

---

## 7. 3D Rendering Results

| Validation Item (per Scene) | Live Browser Status | Automated Non-Browser Verification |
|---|---|---|
| Visual initialization & canvas output | **BLOCKED** | N/A |
| Runtime browser console errors | **BLOCKED** | N/A |
| WebGL context availability & driver shader compile | **BLOCKED** | GLSL structural validation & `THREE.ShaderMaterial` Node instantiation: **PASS** (`test:3d-foundation`, `test:hero-earth`, `test:lab-3d`) |
| Continuous animation vs pause/resume behavior | **NOT TESTED** (browser) | Code-level contracts verified (`test:phase4-webgl-perf` 10/10); **FAIL** on `handleResetCamera` demand-mode invalidation in `SpaceLab3D.jsx` & `CelestialLab3D.jsx` (see Section 15) |
| Scene cleanup after navigation & duplicate rAF detection | **NOT TESTED** (browser) | Code-level unmount cleanup verified; real browser navigation leak profiling **NOT MEASURED** |
| Tab visibility (`document.hidden`) & `prefers-reduced-motion` | **NOT TESTED** (browser) | Code-level listeners verified across all 3D scenes (`test:phase4-webgl-perf` **PASS**) |
| Fallback UI when WebGL unavailable / Eco mode | **NOT TESTED** (browser) | Code-level fallback paths verified across all 7 WebGL scenes |

---

## 8. FPS and GPU Results

**Status: NOT MEASURED / BLOCKED** — Sandbox has no hardware GPU (`/dev/dri` absent), no browser, and no DevTools Performance/Memory profiler. Real NVIDIA GTX 960 2GB performance is **not** inferred or estimated.

| Scenario | Avg FPS | Min FPS | Frame-Time Consistency | Render Pause Verified | GPU Memory | CPU Usage | Status |
|---|---|---|---|---|---|---|---|
| Idle scene | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **NOT MEASURED** |
| Active animation | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **NOT MEASURED** |
| Repeated navigation | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **NOT MEASURED** |
| Background tab | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **NOT MEASURED** |
| Return to foreground | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | **NOT MEASURED** |

---

## 9. Responsive Viewport Results

**Status: BLOCKED / NOT TESTED** — No browser layout engine is installed to render CSS media queries, measure `scrollWidth > innerWidth`, or inspect visual touch targets/modals at real viewports.

| Viewport | Overflow | Navigation | Touch Targets | Hero Sizing | Modals | 3D Canvas | Readability | Layout Shifts | Status |
|---|---|---|---|---|---|---|---|---|---|
| `360 × 800` | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **BLOCKED** |
| `390 × 844` | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **BLOCKED** |
| `768 × 1024` | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **BLOCKED** |
| `1366 × 768` | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **BLOCKED** |
| `1920 × 1080` | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **BLOCKED** |

*Non-browser static/JSDOM checks that DID pass*: `test:design` (design tokens, Liquid Glass mobile blur guard, Phase 3 mobile nav/modal DOM contracts), `test:contrast` (7/7 WCAG AA contrast checks), `test:a11y` (12/12 keyboard/icon-button checks), `test:focus-trap` (3/3 overlay focus-trap checks). These do **not** substitute for real viewport rendering or physical Android device validation.

---

## 10. GTX 960 / Low-End Hardware Review (`src/three/quality.ts`)

**Physical Hardware Validation**: **NOT TESTED** (no Intel Core i5-3330 / NVIDIA GTX 960 2GB machine available in sandbox).

**Independent Code-Level Execution Results** (executed directly against `src/three/quality.ts` via `node --import tsx`):

| Hardware Scenario (Simulated Probe Input) | `isConstrainedGpuName` | `auto` Tier / Preset | `high` Tier / Preset | Verdict |
|---|---|---|---|---|
| **Intel Core i5-3330 (4c, 8GB) + NVIDIA GeForce GTX 960 2GB (ANGLE D3D11)** | `true` | `tier-1` (`performance`, DPR `1–1.25`, 1024px tex, shadows `false`, postproc `false`) | `tier-2` (`balanced`, DPR `1–1.5`, 2048px tex, shadows `false`) | **PASS** |
| **8-core Desktop (8c, 8GB) + NVIDIA GeForce GTX 960 2GB** | `true` | `tier-2` (`balanced`, shadows `false`, 2048px tex) | `tier-2` (`balanced`) | **PASS** |
| **i5-3330 iGPU: Intel HD Graphics 2500 (4c, 8GB)** | `true` | `tier-1` (`performance`) | `tier-2` (`balanced`) | **PASS** |
| **8-core Desktop + NVIDIA GeForce GTX 750 Ti / Intel HD 4600** | `true` | `tier-2` (`balanced`) | `tier-2` (`balanced`) | **PASS** |
| **Low-end Android Adreno 506 (4c, 3GB) / Adreno 610 (8c, 4GB)** | `true` / `false` | `tier-1` (`performance`) | `tier-2` (`balanced`) | **PASS** |
| **Ultra-low Android 2GB RAM (4c, 2GB, Mali-T830)** | `true` | `tier-0` (`eco`, `enableWebGL: false`) | `tier-2` (`balanced`) | **PASS (auto)** / **WARN (manual high)** |
| **8-core Laptop + NVIDIA GeForce GTX 960M (2GB)** | **`false`** | **`tier-3` (`high`, 4096px tex, 2048px shadows, DPR 2)** | `tier-3` (`high`) | **FAIL** (Medium) |
| **8-core Desktop + NVIDIA GeForce GTX 1050 (2GB)** | **`false`** | **`tier-3` (`high`, 4096px tex, 2048px shadows, DPR 2)** | `tier-3` (`high`) | **FAIL** (Medium) |
| **8-core Desktop with Masked/Empty WebGL Renderer (`""` or `"Mozilla"` on Firefox RFP)** | **`false`** | **`tier-3` (`high`, 4096px tex, 2048px shadows, DPR 2)** | `tier-3` (`high`) | **FAIL** (Medium) |

**Root Cause Evidence in `src/three/quality.ts`**:
1. `CONSTRAINED_GPU_PATTERNS` (`L68`) uses `/\bgtx\s*[456789]\d\d\b/i` — the trailing `\b` prevents matching laptop `M`-suffix GPUs (`GTX 960M`, `GTX 860M`), and 2GB-class `GTX 1050` / `GTX 1050 Ti` are excluded.
2. `highEndDesktop` (`L215-220`) includes the permissive fallback `|| (probe.supportsWebGL2 && probe.cores >= 8)`. Consequently, any 8-thread system whose GPU renderer string is masked by browser privacy settings (`""` or `"Mozilla"` in Firefox) or not explicitly listed in `CONSTRAINED_GPU_PATTERNS` (e.g., `GTX 960M`, `GTX 1050 2GB`, `Intel UHD 630`) is promoted directly to `tier-3` Ultra (4K textures, 2048px shadow maps, DPR 2).

---

## 11. AR and WebXR Regression Results

| AR / WebXR Target | Physical / Browser Test | Code-Level / Artifact Audit |
|---|---|---|
| `ARStarMap.jsx` live camera & gyro tracking | **NOT TESTED** (no camera/gyro/browser) | **FAIL (permission UX — Medium, pre-existing)**: `arMode` defaults to `'real_ar'` (`L370`), invoking `getUserMedia` in `useEffect` (`L502-510`) on mount without explicit user action. AudioContext cleanup & rAF sensor throttling: **PASS (code-level)**. |
| `ARStarMap.jsx` camera under Express `Permissions-Policy` | **NOT TESTED** (browser) | **FAIL (header conflict — High for self-hosted Express, N/A on Vercel static)**: `server/securityHeaders.ts:54` sends `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, which **blocks `getUserMedia` camera access** when the app is served by Express (`server.ts`). *(Pre-existing; untouched in Phase 4.)* |
| `ArModelViewer.jsx` (`@google/model-viewer`) WebXR session | **NOT TESTED** (no WebXR browser/device) | **PASS (code-level)**: dynamic `import('@google/model-viewer')`, `ar-modes`, `isSessionSupported('immersive-ar')` fallback, `isMountedRef` retry guard, `test:spacecraft-ar` 5/5 PASS. |
| Android Scene Viewer path (`SpacecraftViewer.tsx` / `ArModelViewer.jsx`) | **NOT TESTED** (no Android device) | **PASS (code-level & assets)**: `https://arvr.google.com/scene-viewer/ar?file=...` intact; all 5 `.glb` models present in `dist/models/` with valid GLB magic headers (`model/gltf-binary`). |
| iOS Quick Look path (`rel="ar"` + `.usdz`) | **NOT TESTED** (no iOS device) | **PASS (code-level & assets)**: `rel="ar"` link intact; all 5 `.usdz` models present in `dist/models/` (`vercel.json` serves `model/vnd.usdz+pr`). |

---

## 12. Build and Test Results (Independently Re-Executed)

| Command | Result | Measured Evidence |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 TypeScript errors |
| `npm run build` (`build:api && vite build && check:pwa`) | **PASS** | Client built in `3.03s`, `3,878` modules transformed; `check:pwa` ok: `160` precached entries (`7,754.71 KiB`), `0` inline scripts, `sw.js` `12.5 kB` |
| `npm run check:bundle` | **PASS** | `api/index.js` (`1.0 MB`) is in sync with `server/` |
| `npm test` (all 50 stages, run prior to creating this untracked QA file) | **PASS** | **50 / 50 stages passed** (exit code `0`, `255.0 s`), including `test:phase4-webgl-perf` (`10/10`), `test:3d-foundation` (`13/13`), `test:hero-earth` (`6/6`), `test:lab-3d` (`6/6`), `test:spacecraft-ar` (`5/5`), `test:design`, `test:contrast`, `test:a11y`, `test:focus-trap`, `test:docs-links`, `test:security-headers` |

### Independent Bundle Claim Verification (Actual `dist/assets/` Artifacts)

*(Note: Vite prints decimal kB = bytes/1000 and default zlib gzip; our Node check measured both exact decimal kB and level-9 gzip. Both match Phase 4's numbers.)*

| Phase 4 Claim | Baseline (`e19ba57`) | Independent Measured Build (`5021135`) | Verification |
|---|---:|---:|---|
| `index-*.js` chunk | `553.22 kB` raw / `173.43 kB` gz | `347.44 kB` raw / `110.34 kB` gz (`109.25 kB` gz-9) | **PASS** (matches claim; *see critical nuance below*) |
| `ChatSurface-*.js` chunk | `655.93 kB` raw / `189.42 kB` gz | `324.72 kB` raw / `87.50 kB` gz (`86.96 kB` gz-9) | **PASS** (matches claim; `vendor-highlight` `170.22 kB` raw / `54.47 kB` gz is on-demand only, while `vendor-markdown` `161.25 kB` raw / `48.15 kB` gz loads with ChatSurface) |
| Total JS chunks | `97` (`5,441.6 KiB`) | `88` (`5,444.88 KiB` / `5,575.56 kB`) | **PASS** (matches claim) |
| PWA precache entries | `169` (`7,752.11 KiB`, SW `12.9 kB`) | `160` (`7,754.71 KiB`, SW `12.5 kB`) | **PASS** (matches claim; `0` missing files on disk) |
| Remaining `>500 kB` chunks | 3 (`three.module`, `ChatSurface`, `index`) | 1 (`three.module-D8_dohFP.js`: `716.39 kB` raw / `182.88 kB` gz, lazy) | **PASS** |

**Critical QA Nuance on Cold-Load Initial JS Transfer**:
Inspecting `dist/index.html` reveals six eager JS assets fetched on initial page load (`<script>` + `<link rel="modulepreload">`):
- `index-BTkwWXMZ.js`: `347.44 kB` raw / `110.34 kB` Vite gz
- `vendor-react-C2ZZQvfb.js`: `218.75 kB` raw / `68.27 kB` Vite gz
- `vendor-i18n-BtvAuawm.js`: `55.76 kB` raw / `18.24 kB` Vite gz
- `rolldown-runtime` (`0.72 kB`), `preload-helper` (`1.61 kB`), `createLucideIcon` (`1.23 kB`)
- **Total cold-visit eager JS = `625.55 kB` raw (`196.63 kB` gz-9 / `198.81 kB` Vite gz)** (plus `index-*.css` `366.44 kB` raw / `68.51 kB` gz).
- Therefore, Phase 4's `index` reduction (`553.22 kB → 347.44 kB`) primarily reflects **vendor cache splitting** (`vendor-react` + `vendor-i18n` separated from volatile app code, improving repeat-visit caching and eliminating the single-chunk `>500 kB` warning) plus `7.94 kB` removed by lazy-loading `ProfileSurface` — **not** a 205 kB reduction in cold-visit JavaScript bytes downloaded on first visit. Meanwhile, `ChatSurface` **did** achieve a true `170.22 kB` raw (`54.47 kB` gz) cold-route reduction for prose chats because `vendor-highlight` is genuinely deferred via dynamic `import()`.

---

## 13. Console and Network Errors

- **Browser Console Errors / Unhandled Rejections / Live CSP Violations**: **BLOCKED / NOT MEASURED** (no browser runtime).
- **Local Production Preview HTTP Probe (`vite preview` on `127.0.0.1:4179`)**: **PASS**
  - All 15 probed SPA routes and static assets returned **HTTP `200`**: `/`, `/explore`, `/workspace`, `/chat`, `/explore/earth`, `/explore/launch` (`3,513 B text/html`), `/theme-boot.js` (`1,285 B`), `/registerSW.js` (`134 B`), `/sw.js` (`12,784 B`), `/manifest.json` (`1,450 B`), `/textures/earth/earth-day-1024.jpg` (`65,653 B`), `/textures/earth/earth-day.jpg` (`237,376 B`), `/models/iss.glb` (`122,708 B model/gltf-binary`), `/models/iss.usdz` (`274,724 B`), `/models/manifest.json` (`700 B`).
- **Static Asset & SW Manifest Integrity**: **PASS**
  - `15/15` local URLs in `dist/index.html` exist in `dist/`.
  - `3/3` icons in `dist/manifest.json` exist in `dist/`.
  - `10/10` `.glb`/`.usdz` models in `dist/models/manifest.json` exist in `dist/`.
  - `160/160` URLs precached by `dist/sw.js` exist in `dist/`.
  - `0` inline `<script>` elements in `dist/index.html` (CSP `script-src 'self'` compatible).
- **Security Header Review (`server/securityHeaders.ts` & `vercel.json`)**:
  - `script-src 'self'` (no `'unsafe-inline'` in production): **PASS** (`test:security-headers` PASS).
  - `Permissions-Policy: camera=()` in `server/securityHeaders.ts:54`: **FAIL** for Express-served AR Star Map (see Section 15).
  - `vercel.json` does not set `Content-Security-Policy` or security headers for static files served directly by Vercel CDN (Express headers apply only to `/api/*` on Vercel; pre-existing architecture).

---

## 14. Known Limitations

1. **No Browser / GPU / Device Runtime in Sandbox**: No Chrome, Chromium, Edge, Firefox, Playwright, Puppeteer, Lighthouse, Xvfb, `/dev/dri` GPU, GTX 960 desktop, or physical Android/iOS hardware exists in this environment.
2. **No Runtime Memory / FPS / CWV Evidence**: GPU resource leak-freedom, real frame pacing, tab-resume FPS stability, WebGL context-loss recovery, and real Lighthouse/CWV metrics remain unverified in a live browser.
3. **Read-Only Docs Index Note**: Creating `docs/reports/PHASE_4_1_REAL_DEVICE_QA.md` without editing `docs/README.md` (strictly honoring read-only rules) means `npm run test:docs-links` will report this new file as unlinked until `docs/README.md` is updated in an authorized commit.

---

## 15. Failed Tests & Independently Discovered QA Issues

All issues below were discovered through independent read-only verification. **No fixes were applied.**

| # | Severity | Exact File & Lines | Finding & Evidence | Recommended Safe Fix (Requires User Approval) |
|---|---|---|---|---|
| **QA-1** | **HIGH** *(Express deployments; pre-existing)* | `server/securityHeaders.ts:54` | `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()` blocks `navigator.mediaDevices.getUserMedia` camera access in `ARStarMap.jsx` whenever COSMORA is served via `server.ts`. | Change `camera=()` to `camera=(self)` (and review `test:security-headers` expectations) so same-origin user-initiated AR camera access works under Express without exposing third-party origins. |
| **QA-2** | **MEDIUM** *(Phase 4 regression risk)* | `src/components/SpaceLab3D.jsx:570-590`, `src/components/CelestialLab3D.jsx:797-817` | Under Phase 4's `frameloop="demand"` (active when `autoRotate === false` or `reducedMotion === true`), `handleResetCamera` starts two untracked `gsap.to` tweens outside `<Canvas>` without calling R3F `invalidate()` on `camera.position` updates and without killing the tweens on unmount. | Route camera reset through a `resetToken` state prop handled inside `CameraGSAPController` (matching `SpacecraftViewer`), calling `invalidate()` in `onUpdate` and returning `() => { camTween.kill(); targetTween?.kill(); }`. |
| **QA-3** | **MEDIUM** *(Phase 4 edge case)* | `src/three/quality.ts:68, 215-220` | (a) `CONSTRAINED_GPU_PATTERNS` uses `/\bgtx\s*[456789]\d\d\b/i` with trailing `\b`, failing to match `GTX 960M` / `GTX 860M` and omitting 2GB `GTX 1050`. (b) `highEndDesktop` allows `(probe.supportsWebGL2 && probe.cores >= 8)` even when `gpuRenderer` is empty or privacy-masked (`"Mozilla"`), promoting GTX 960M, GTX 1050 2GB, and masked 8-core browsers to `tier-3` Ultra (4K textures, 2048px shadows, DPR 2). | Relax trailing `\b` to allow `m`/`ti` suffixes (`/\bgtx\s*(?:[456789]\d\d|1050)(?:m|\s*ti)?\b/i`), require a confirmed `isHighTierGpuName(probe.gpuRenderer)` for automatic `tier-3` (falling back to safe `tier-2` Balanced when renderer is masked/unknown), and cap 2GB-RAM mobile manual `'high'` at `tier-1`. |
| **QA-4** | **MEDIUM** *(Architectural LCP bottleneck)* | `index.html`, `src/App.tsx:27, 82-92, 193`, `src/components/hero/PosterEarth.tsx:27-37` | On `/`, `PosterEarth`'s `fetchPriority="high"` `<img>` is inside lazy-loaded `ExploreApp` (`293.67 kB`). Because `dist/index.html` has no `<link rel="preload" as="image">` for `/textures/earth/earth-day-1024.jpg`, LCP image discovery waits behind a 2-hop JS waterfall (`625.55 kB` eager JS → `293.67 kB` `ExploreApp`). | Add a responsive `<link rel="preload" as="image" href="/textures/earth/earth-day-1024.jpg" imagesrcset="..." imagesizes="..." fetchpriority="high">` in `index.html` (or evaluate eager shell rendering for the Explore hero poster) so the browser preload scanner starts fetching the hero Earth immediately at HTML parse time. |
| **QA-5** | **MEDIUM** *(Pre-existing AR privacy/permission UX)* | `src/components/ARStarMap.jsx:370, 502-510` | `arMode` initializes to `'real_ar'`, triggering `navigator.mediaDevices.getUserMedia` automatically on mount inside `useEffect` rather than waiting for an explicit user gesture. | Default `arMode` to `'sky_dome'` and trigger `startCamera()` only when the user explicitly clicks the "Live AR Camera" button. |
| **QA-6** | **LOW** *(Reporting precision)* | `docs/reports/PHASE_4_FINAL_REPORT.md` (Section 1 & 11) | Reports `index-*.js` dropping `553.22 kB → 347.44 kB` without clarifying that `dist/index.html` eagerly modulepreloads `vendor-react` (`218.75 kB`) and `vendor-i18n` (`55.76 kB`), making total cold-visit eager JS `625.55 kB` raw (`196.63 kB` gz-9). | Document both single-chunk and total cold-visit eager JS figures clearly (the split is still beneficial for repeat-visit caching and Vite chunk-size compliance). |

---

## 16. Not-Measured & Blocked Tests

Every item below could **not** be executed in this container and MUST be run on a real browser/device environment before claiming real-device sign-off:

1. **Lighthouse Desktop & Mobile audits** (Performance, Accessibility, Best Practices, SEO, FCP, LCP, TBT, CLS, Speed Index) on `/`, `/explore`, `/workspace`, `/explore/earth`, and `/explore/3d` or `/explore/launch` — **BLOCKED**.
2. **Real-browser Core Web Vitals** (lab LCP/INP/CLS and real-user CrUX field metrics) — **NOT MEASURED**.
3. **Live WebGL context initialization, shader compilation, console errors, duplicate rAF detection, and GPU memory leak verification** across `AaaRocketLaunch`, `Globe3D`, `SpacecraftViewer`, `SpaceLab3D`, `CelestialLab3D`, `ExoplanetLab`, `ARStarMap`, and `ArModelViewer` — **BLOCKED / NOT TESTED**.
4. **Hardware FPS, frame-time pacing, background-tab pause, and VRAM measurements** on target **Intel Core i5-3330 + NVIDIA GTX 960 2GB (8GB RAM)** hardware — **NOT MEASURED**.
5. **Cross-browser compatibility** (Chrome, Chromium, Edge, Firefox, Safari) — **BLOCKED**.
6. **Responsive visual viewport validation** (`360×800`, `390×844`, `768×1024`, `1366×768`, `1920×1080`) and **physical Android / iOS device testing** — **BLOCKED / NOT TESTED**.
7. **Physical AR & WebXR tests** (camera permission flow, device orientation, WebXR `immersive-ar`, Android Scene Viewer, iOS Quick Look) — **NOT TESTED**.

---

## 17. Overall QA Verdict

### Verdict: **CONDITIONAL PASS (Build, Automated Tests & Static Contracts) / INCOMPLETE (Real-Browser & Physical-Device QA Blocked by Environment)**

- **What IS independently verified (`PASS`)**:
  - Clean Git state on `arena/0aa823f7-asa-asan` at `5021135` (`dev-dist/` preserved).
  - `npm run lint`, `npm run build` (`3.03s`, `160` PWA entries, `0` missing files, `0` inline scripts), `npm run check:bundle` (`api/index.js` synced), and **`npm test` (`50/50` stages)** all pass cleanly.
  - All 15 probed SPA routes and critical textures/models return HTTP `200` on `vite preview`.
  - Exact chunk numbers reported in Phase 4 (`index` `347.44 kB`, `ChatSurface` `324.72 kB`, `88` JS chunks, `160` PWA entries) are confirmed against real generated artifacts, with true on-demand deferral verified for `vendor-highlight` (`170.22 kB`).
  - Desktop **Intel Core i5-3330 + NVIDIA GTX 960 2GB** classifies cleanly as `tier-1` (`performance`) in `auto` mode and caps safely at `tier-2` (`balanced`) under manual `'high'` override.
- **Why this is NOT a full real-device PASS**:
  1. **Zero real-browser, Lighthouse, GPU, or physical-device tests could run in this sandbox** (all marked `BLOCKED`, `NOT TESTED`, or `NOT MEASURED`).
  2. **Five actionable code/header findings (`QA-1` through `QA-5`)** were uncovered during independent inspection (`Permissions-Policy: camera=()` on Express, `handleResetCamera` demand-mode invalidation/cleanup in `SpaceLab3D`/`CelestialLab3D`, `GTX 960M`/`GTX 1050`/masked-renderer `tier-3` over-promotion in `quality.ts`, 2-hop hero LCP preload waterfall on `/`, and auto-mount camera request in `ARStarMap.jsx`).

**Read-only QA stop condition honored**: Zero application source or config files were modified, nothing was committed or deployed, and Phase 5 has not been started. Awaiting user review and explicit direction on whether to address `QA-1`–`QA-5`, run real-device browser/Lighthouse checks outside this sandbox, or proceed.
