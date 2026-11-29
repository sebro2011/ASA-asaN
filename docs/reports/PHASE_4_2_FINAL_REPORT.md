# COSMORA — Phase 4.2 Final Report: Critical Performance, WebGL & AR Correction

**Date:** 2026-11-26 (UTC)
**Branch:** `arena/0aa823f7-asa-asan`
**Base Commit:** `5021135` (Phase 4 verified baseline)
**Scope:** Targeted remediation of Phase 4.1 QA findings `QA-1` through `QA-5` (no redesign, no rebuild, no feature removal, no scientific calculation changes)

---

## 1. Executive Summary

Phase 4.2 resolves all five actionable findings identified in the read-only Phase 4.1 QA audit (`docs/reports/PHASE_4_1_REAL_DEVICE_QA.md`) without altering COSMORA's architecture, scientific data pipelines, or visual design:

| Finding | Severity | Summary of Remediation | Status |
| --- | --- | --- | --- |
| **QA-1** | HIGH | Route-scoped least-privilege `Permissions-Policy` across Express (`server/securityHeaders.ts`, `server.ts`) and Vercel (`vercel.json`): `camera=(self)` only on AR-capable Explore entry routes (`/`, `/explore`, `/explore/home`, `/explore/3d`), strict `camera=()` everywhere else (`/api/*`, workspace, chat, non-AR Explore tabs). | **FIXED** |
| **QA-2** | MEDIUM | Extracted owned GSAP camera tween controller (`src/three/cameraTween.ts`) and wired `SpaceLab3D.jsx` and `CelestialLab3D.jsx` (`CameraGSAPController` + `handleResetCamera`) so resets and target switches cancel prior owned tweens, invoke `invalidate()` on demand frames, clean up on unmount without disturbing unrelated GSAP tweens, and trigger zero extra React re-renders. | **FIXED** |
| **QA-3** | MEDIUM | Hardened `src/three/quality.ts` adaptive GPU classification to explicitly catch `GTX 960`, `GTX 960M`, `GTX 1050`, `GTX 1050 2GB`, `GTX 1050 Ti`, older Intel HD/UHD/Iris, and AMD integrated GPUs; removed the blind `supportsWebGL2 && cores >= 8` Ultra promotion for empty/privacy-masked renderers (`"Mozilla"`, Firefox, WebKit generic, `""`); preserved `tier-3` for known high-end GPUs (`RTX`, Apple M-series, RX 5xxx–9xxx, Intel Arc); capped 2GB RAM manual `'high'` override safely at `tier-1`. | **FIXED** |
| **QA-4** | MEDIUM | Added route-gated, idempotent responsive `<link rel="preload" as="image">` injection inside the existing external `<head>` script `public/theme-boot.js` (zero inline scripts, strict CSP intact) strictly on homepage routes (`/`, `/explore`, `/explore/home`), matching `PosterEarth.tsx` `srcSet`/`sizes`/`fetchPriority="high"` identically (zero duplicate download); rendered lightweight zero-Three.js `<PosterEarth />` inside `ExploreLoading` in `src/App.tsx` for `tab === 'home'` only so Earth paints immediately before the lazy `ExploreApp` chunk loads. | **FIXED** |
| **QA-5** | MEDIUM | Changed `src/components/ARStarMap.jsx` default mode from `'real_ar'` to `'sky_dome'`, removed automatic `getUserMedia()` on mount, added an explicit camera-purpose explanation and user-triggered **Activate AR Camera** flow, added graceful non-retrying permission-denied and unsupported-device fallback states, added explicit **Exit AR Mode** controls, and hardened stream track teardown on exit and unmount (including mid-permission unmount). | **FIXED** |

**Important verification honesty note:** This sandbox does not have a real Chromium/WebKit/Gecko browser, GPU hardware driver, or Lighthouse CLI installed. All unit, JSDOM React component, live Express HTTP, TypeScript, production Vite/esbuild, PWA, and 51-stage automated regression tests were executed and passed. Real-browser GPU telemetry, hardware camera prompt testing, and Lighthouse mobile/desktop scores remain **NOT MEASURED / PENDING REAL-DEVICE VERIFICATION** (detailed in Section 13).

---

## 2. Issue-by-Issue Remediation Matrix (`QA-1` to `QA-5`)

| ID | Original Phase 4.1 Finding | Files Changed | Regression Test Coverage | Final Status |
| --- | --- | --- | --- | --- |
| **QA-1** | Global `Permissions-Policy: camera=()` blocked same-origin WebRTC AR camera in `ARStarMap.jsx` | `server/securityHeaders.ts`, `server.ts`, `vercel.json`, `api/index.js` | `test:phase4-2-remediation` (unit + Vercel JSON + live Express HTTP across 7 routes) + `test:security-headers` (11/11) | **FIXED** |
| **QA-2** | `handleResetCamera` in `SpaceLab3D.jsx` and `CelestialLab3D.jsx` spawned unguarded `gsap.to()` tweens without unmount `.kill()`, conflict cancellation, or demand-mode `invalidate()` | `src/three/cameraTween.ts` (new), `src/components/SpaceLab3D.jsx`, `src/components/CelestialLab3D.jsx` | `test:phase4-2-remediation` (live GSAP conflict cancellation, `invalidate()` ticks, unmount kill isolation from unrelated GSAP tweens) + `test:phase4-webgl-perf` (10/10) | **FIXED** |
| **QA-3** | `classifyGpuTier()` promoted unknown/masked (`""`, `"Mozilla"`) and integrated/legacy GPUs (`GTX 960M`, `GTX 1050 / Ti`, `UHD 630`, `Vega 8`) to `tier-3` Ultra on 8+ core WebGL2 hosts; 2GB mobile manual `'high'` allowed `tier-2` | `src/three/quality.ts` | `test:phase4-2-remediation` (18+ GPU hardware profiles) + `test:3d-foundation` (13/13) + `test:phase4-webgl-perf` (10/10) | **FIXED** |
| **QA-4** | Homepage `PosterEarth` LCP image was only discovered after lazy `ExploreApp` (`293.67 kB`) loaded; no early `<head>` discovery | `public/theme-boot.js`, `src/components/hero/PosterEarth.tsx`, `src/App.tsx` | `test:phase4-2-remediation` (VM/JSDOM execution of `theme-boot.js` across 4 home + 7 non-home routes, attribute parity, zero inline scripts) + `test:hero-earth` + `test:security-headers` | **FIXED** |
| **QA-5** | `ARStarMap.jsx` defaulted to `'real_ar'` and invoked `getUserMedia()` automatically in `useEffect` on mount without explicit user consent, and lacked visible permission-denied / unsupported UI | `src/components/ARStarMap.jsx` | `test:phase4-2-remediation` (real React + JSDOM mount, zero mount `getUserMedia`, consent overlay, denial without auto-retry, allow + active exit track stop, unsupported fallback, unmount track stop) + `test:a11y` + `test:design` | **FIXED** |

---

## 3. Permissions Policy & Security Verification (`QA-1`)

### Policy Design (Least Privilege)
- **`server/securityHeaders.ts`** exports:
  - `isArCameraRoute(pathname?: string): boolean` matching only `/`, `/explore`, `/explore/home`, and `/explore/3d` (with optional trailing slash, ignoring query/hash).
  - `buildPermissionsPolicy(pathname?: string): string` returning:
    - `camera=(self), microphone=(), geolocation=(), payment=(), usb=()` on AR-capable routes;
    - `camera=(), microphone=(), geolocation=(), payment=(), usb=()` on all other routes (`/api/*`, `/workspace`, `/chat`, `/news`, `/search`, `/settings`, `/profile`, `/cosmovision`, `/explore/earth`, `/explore/launch`, `/explore/exoplanets`, and when `pathname` is omitted).
- **`server.ts`** preserves `securityHeaders({ isSecure })` as the single source of truth for CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy`, then applies `res.header('Permissions-Policy', buildPermissionsPolicy(req.path))` per request.
- **`vercel.json`** mirrors the exact policy at the static edge layer: default-deny `camera=()` on `/(.*)` with narrow `camera=(self)` overrides only on `/`, `/explore`, `/explore/home`, and `/explore/3d`, while preserving `/models/(.*).glb` and `/models/(.*).usdz` MIME headers.
- **`api/index.js`** was regenerated via `npm run build:api` so Vercel serverless output stays strictly synchronized with `server/`.

### Verified Live Express HTTP Responses
Verified against the real Express app bound to `127.0.0.1` in `test:phase4-2-remediation`:
- `GET /` → `camera=(self), microphone=(), geolocation=(), payment=(), usb=()`
- `GET /explore` → `camera=(self), microphone=(), geolocation=(), payment=(), usb=()`
- `GET /explore/3d` → `camera=(self), microphone=(), geolocation=(), payment=(), usb=()`
- `GET /api/health` → `camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `GET /workspace` → `camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `GET /chat` → `camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `GET /explore/earth` → `camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- Production CSP remains strict (no `unsafe-inline` in `script-src`; zero inline `<script>` tags in `index.html`).

---

## 4. GSAP Camera Tween Lifecycle Verification (`QA-2`)

- Created **`src/three/cameraTween.ts`** (`createCameraTweenController(invalidate)`), encapsulating explicit refs (`camTween`, `targetTween`) exclusively for the camera-position and `OrbitControls.target` tweens owned by a single 3D lab scene.
- Wired both **`src/components/SpaceLab3D.jsx`** and **`src/components/CelestialLab3D.jsx`**:
  - `CameraGSAPController` initializes the controller inside `useEffect`, exposes the reset callback via `resetCameraHandlerRef` (zero extra React state updates or re-renders when clicking Reset), and kills owned tweens on target change and component unmount.
  - Preserves exact target coordinates, reset positions (`target.cameraPosition` → target `[0, 0, 0]`), durations (`1.15s` / `0.01s` reduced-motion for reset; `1.35s` in `SpaceLab3D` and `1.45s` in `CelestialLab3D` for target changes), and easings (`power2.out` / `power3.inOut`).
  - Passes `onUpdate: () => invalidate()` so `frameloop="demand"` updates smoothly on every animation frame even during reduced-motion or idle states.
  - Removed unused direct `gsap` imports and unguarded `gsap.to()` calls in both lab files.
- **Automated runtime verification (live GSAP):**
  - Rapid consecutive `animateTo()` calls cancel prior owned tweens cleanly without competing animations and converge accurately on the latest target.
  - `killOwned()` immediately halts owned camera/target tweens and stops further `invalidate()` ticks while leaving a concurrent unrelated `gsap.to(unrelatedObj, ...)` tween completely active and untouched.

---

## 5. Adaptive GPU Classification Verification (`QA-3`)

Updated `src/three/quality.ts` with:
1. Expanded `CONSTRAINED_GPU_PATTERNS` covering:
   - Legacy discrete GeForce GTX 400–900 series, `GTX 960M`, `GTX 1050`, `GTX 1050 2GB`, `GTX 1050 Ti` (`/\bgtx\s*(?:[456789]\d\d|1050)(?:m|\s*ti)?\b/i`);
   - Entry-level `GT` (`gt 710`, `gt 1030`, `gt 740m`) and `MX` (`mx150`–`mx450`) GPUs;
   - Older Intel HD/UHD Graphics 2000–630 and Iris 5xx/6xx;
   - Integrated AMD Radeon Graphics / Vega 3/6/8 / R2–R7;
   - Entry mobile Adreno 3xx–5xx, Mali-4xx/T-series, PowerVR SGX.
2. New `isMaskedOrUnknownGpuName(renderer)` detecting empty/whitespace strings and privacy-masked browser strings (`Mozilla`, `WebKit WebGL`, `ANGLE`, `Generic`, `Unknown`).
3. Removed the blind `|| (probe.supportsWebGL2 && probe.cores >= 8)` promotion in `highEndDesktop`; `tier-3` Ultra now requires verified desktop high-tier GPU identification (`RTX`, `GTX 1070/1080/16xx`, `Radeon RX 5xxx–9xxx / Pro / VII`, `Apple M1–M9 / Apple GPU`, `Quadro`, `Intel Arc A/B` including `Arc(TM)` ANGLE formatting) plus WebGL2, 8+ cores, and 8+ GB RAM (or unknown memory on desktop Safari/Firefox).
4. Added an `ultraLowHardware` guard (`memoryGB <= 2 || cores <= 2`) so even explicit manual `'high'` override on 2GB RAM phones stays safely capped at `tier-1` Performance instead of risking OOM/context loss.

### Verified Classification Matrix

| Hardware Profile | Mode | Before (Phase 4.1) | After (Phase 4.2) |
| --- | --- | --- | --- |
| Intel Core i5-3330 (4c, 8GB) + NVIDIA GTX 960 2GB | `auto` | `tier-1` Performance | `tier-1` Performance |
| 8c, 16GB Desktop + NVIDIA GTX 960 2GB | `auto` / `high` | `tier-2` / `tier-2` | `tier-2` / `tier-2` |
| 4c, 8GB Laptop + NVIDIA GTX 960M | `auto` | `tier-1` (only due to 4c) | `tier-1` Performance (constrained) |
| 8c, 16GB Laptop + NVIDIA GTX 960M | `auto` / `high` | **`tier-3` Ultra (bug)** | **`tier-2` Balanced** |
| 8c, 16GB Desktop + NVIDIA GTX 1050 / 1050 2GB / 1050 Ti | `auto` / `high` | **`tier-3` Ultra (bug)** | **`tier-2` Balanced** |
| 8c, 16GB Desktop + Intel UHD Graphics 620 / 630 | `auto` | **`tier-3` Ultra (bug)** | **`tier-2` Balanced** |
| 8c, 16GB Desktop + Intel Iris Xe Graphics | `auto` | **`tier-3` Ultra (bug)** | **`tier-2` Balanced** |
| 8c, 16GB Desktop + AMD Radeon(TM) Graphics / Vega 8 | `auto` | **`tier-3` Ultra (bug)** | **`tier-2` Balanced** |
| 8c, 16GB Desktop + Privacy-masked `"Mozilla"` or `""` | `auto` / `high` | **`tier-3` Ultra (bug)** | **`tier-2` Balanced** |
| 12c, 16GB Desktop + NVIDIA GeForce RTX 4070 | `auto` | `tier-3` Ultra | `tier-3` Ultra (preserved) |
| 8c, 16GB Desktop + Apple M3 Pro | `auto` | `tier-3` Ultra | `tier-3` Ultra (preserved) |
| 8c, 16GB Desktop + AMD Radeon RX 6800 XT | `auto` | `tier-3` Ultra | `tier-3` Ultra (preserved) |
| 8c, 16GB Desktop + Intel(R) Arc(TM) A770 Graphics | `auto` | `tier-2` (missed `(TM)`) | `tier-3` Ultra (fixed) |
| 4c, 2GB RAM Mobile + Adreno 506 | `high` | `tier-2` Balanced (risky) | `tier-1` Performance (safe cap) |
| Capable iPhone-like (6c, null RAM, Apple GPU) | `auto` / `high` | `tier-1` / `tier-2` | `tier-1` / `tier-2` (preserved) |
| Software WebGL (`SwiftShader` / `llvmpipe`) | `auto` / `high` | `tier-0` / `tier-1` | `tier-0` / `tier-1` (preserved) |

---

## 6. Hero Image Discovery & LCP Preparation (`QA-4`)

- **`public/theme-boot.js`** (same-origin synchronous `<head>` boot script — zero inline scripts, strict production CSP preserved):
  - Checks `window.location.pathname` against `/^\/(?:explore(?:\/home)?)?\/?$/i`.
  - Injects a single idempotent `<link rel="preload" as="image" data-hero-earth-preload="true">` ONLY on homepage routes (`/`, `/explore`, `/explore/`, `/explore/home`).
  - Uses explicit `setAttribute()` calls matching `PosterEarth.tsx` verbatim:
    - `href="/textures/earth/earth-day-1024.jpg"`
    - `imagesrcset="/textures/earth/earth-day-1024.jpg 1024w, /textures/earth/earth-day.jpg 2048w"`
    - `imagesizes="(max-width: 640px) 92vw, 62vw"`
    - `fetchpriority="high"`
  - Ensures **zero preload requests on unrelated routes** (`/chat`, `/workspace`, `/news`, `/settings`, `/explore/3d`, `/explore/earth`, `/cosmovision`) and **zero duplicate image downloads** on homepage routes because `imagesrcset`/`imagesizes` match `PosterEarth`'s `<img>` identically.
- **`src/App.tsx`**:
  - Passes `tab` into `ExploreLoading({ tab })` and renders the zero-Three.js `<PosterEarth />` inside the Suspense fallback strictly when `tab === 'home'`.
  - Allows the preloaded Hero Earth image to paint immediately upon initial React mount rather than waiting for the `292.51 kB` lazy `ExploreApp` chunk, while keeping `ExploreApp` and `OrbitalEarth` (`three.module`) completely lazy.
  - Preserves explicit `width={1024}` and `height={512}` dimensions on `PosterEarth.tsx` for CLS safety.

---

## 7. Explicit AR Camera Activation & Lifecycle Verification (`QA-5`)

Updated `src/components/ARStarMap.jsx`:
- **Default mode:** Starts in `'sky_dome'` (`360° Cosmic Sky Dome`), issuing **zero `navigator.mediaDevices.getUserMedia()` calls on mount**.
- **Explicit user-triggered consent flow:** Clicking **Live Real-AR Camera** opens an inline, trilingual (`en` / `si` / `ta`) camera-activation explanation panel inside the viewfinder stating that video stays on-device and is never uploaded, with an explicit **Activate AR Camera** button (`data-testid="ar-activate-camera-btn"`) that invokes `getUserMedia()` strictly inside the user's click handler.
- **Graceful denial & unsupported states (no auto-retry):**
  - `NotAllowedError` / `PermissionDeniedError` / `SecurityError` → transitions to `cameraStatus = 'denied'` with clear instructions and a **Return to 360° Sky Dome** button; **never** auto-retries.
  - Missing `navigator.mediaDevices?.getUserMedia` or `NotFoundError` / `OverconstrainedError` → transitions to `cameraStatus = 'unsupported'`, hides the activate button, and offers **Return to 360° Sky Dome**.
  - Defensive `videoRef.current.play?.()` promise check avoids runtime crashes in WebViews or environments where `play()` does not return a Promise.
- **Clean exit & resource teardown:**
  - Displays an explicit **Exit AR Mode** button (`data-testid="ar-exit-active-btn"`) whenever the live camera is active.
  - Clicking **Exit AR Mode** or **360° Cosmic Sky Dome**, or unmounting `ARStarMap` (including unmounting while a permission prompt is pending), stops all `MediaStream` tracks (`getTracks().forEach(track => track.stop())`), clears `videoRef.current.srcObject`, resets torch state, and preserves existing `AudioContext` and `deviceorientation` rAF listener cleanup.

---

## 8. Regression Tests Added

Added **`scripts/test-phase4-2-remediation.mjs`** and integrated it into `package.json` (`npm run test:phase4-2-remediation`, included in `npm test`, bringing the suite from 50 to **51 stages** without removing, skipping, or weakening any existing test):

1. `QA-1` unit & Vercel JSON contract test across 6 AR-allowed paths and 15 camera-denied paths, plus `vercel.json` MIME preservation.
2. `QA-1 (HTTP)` live Express server test verifying real `Permissions-Policy` and `Content-Security-Policy` headers on 7 HTTP routes.
3. `QA-2` live GSAP execution test verifying rapid conflict cancellation, `invalidate()` updates, `controls.update()`, unmount `killOwned()`, and zero impact on unrelated concurrent GSAP tweens, plus static checks on `SpaceLab3D.jsx` and `CelestialLab3D.jsx`.
4. `QA-3` 18+ hardware profile classification test matrix (`GTX 960/960M/1050/2GB/Ti`, Intel HD/UHD/Iris Xe, AMD integrated/Vega 8, privacy-masked/empty renderers, RTX/M3/RX/Arc high-end GPUs, 2GB mobile manual override cap).
5. `QA-4` VM/JSDOM execution test of `public/theme-boot.js` across 4 homepage routes (single idempotent preload matching `PosterEarth` attributes verbatim) and 7 non-home routes (zero preloads), plus strict CSP zero-inline-script check and `App.tsx` home-only fallback check.
6. `QA-5` live React 19 + JSDOM mount & interaction test of `<ARStarMap />` covering sky-dome default, zero mount `getUserMedia`, consent notice, `NotAllowedError` handling without auto-retry, explicit allow + active Exit AR track teardown, unsupported device fallback, and active-stream unmount track teardown.

---

## 9. Build, Bundle & Lint Results

- **`npm run lint` (`tsc --noEmit`):** PASS (0 errors)
- **`npm run build` (`npm run build:api && vite build && npm run check:pwa`):** PASS (`built in 2.99s`)
  - `api/index.js`: rebuilt in `51ms` (`1.0mb`, synced with `server/`)
  - Client entry chunk (`dist/assets/index-DMvUbVgO.js`): `348.93 kB` raw / `110.88 kB` gzip (vs `347.92 kB` / `110.49 kB` Phase 4.1 baseline — `+1.01 kB` raw / `+0.39 kB` gzip for lightweight zero-Three.js `PosterEarth` fallback in `App.tsx`)
  - `ExploreApp` lazy chunk: `292.51 kB` raw / `81.69 kB` gzip (down from `293.67 kB`)
  - `OrbitalEarth` lazy chunk: `6.63 kB` raw / `2.78 kB` gzip (remains lazy)
  - `three.module` lazy chunk: `716.39 kB` raw / `182.88 kB` gzip (remains strictly out of entry chunk)
  - `Space3DViewer` lazy chunk: `291.03 kB` raw / `89.22 kB` gzip
  - PWA check (`npm run check:pwa`): PASS — `160 precached entries (7765.85 KiB)`, zero inline scripts, service worker `12.5 kB`
- **`npm run check:bundle`:** Verified after committing `api/index.js` (PASS — `api/index.js is in sync with server/`).

---

## 10. Full Test Suite Results

All **51/51** stages in `npm test` executed and passed (zero skipped, zero weakened, zero failures):

- **Stages 1–42** (`lint` through `test:security-performance`, including `test:3d-foundation`, `test:hero-earth`, `test:lab-3d`, `test:spacecraft-ar`, `test:exoplanet-final3d`, `test:phase4-webgl-perf`, `test:phase4-2-remediation` 6/6, `test:docs-links`, `test:hygiene`, `test:any-budget`, `test:security-headers` 11/11, `test:design` 18/18, `test:space-build-security`, `test:security-performance`): **PASS** (note: invoking monolithic `npm test` in a single shell command hit the sandbox ~167s wall-clock limit partway into stage 43 `test:workspace-sql`, after all stages 1–42 had completed cleanly; stages 43–51 were therefore executed directly right after).
- **Stage 43 (`npm run test:workspace`, all 19 workspace & L.I.F.E. suites):** **PASS** (`exit_code: 0`, `75.59s`).
- **Stages 44–51 (`test:nasa`, `test:orbital-tracker`, `test:a11y`, `test:contrast`, `test:focus-trap`, `test:rate-limit`, `test:guardian`, `test:forge`):** **PASS** (`exit_code: 0`, `30.73s`).
- **Targeted Phase 4.2 regression suite (`npm run test:phase4-2-remediation`):** **6/6 PASS** (`QA-1` unit+Vercel, `QA-1` live HTTP across 7 routes, `QA-2` live GSAP, `QA-3` 18+ GPU profiles, `QA-4` VM/JSDOM `theme-boot.js` + `App.tsx`, `QA-5` live React+JSDOM `<ARStarMap />`).

---

## 11. Files Modified & Created

### Created
- `src/three/cameraTween.ts` — scoped GSAP camera/target tween lifecycle controller for R3F demand scenes
- `scripts/test-phase4-2-remediation.mjs` — Phase 4.2 automated regression suite (6 test cases covering `QA-1`–`QA-5`)
- `docs/reports/PHASE_4_2_FINAL_REPORT.md` — this report

### Modified
- `server/securityHeaders.ts` — route-scoped `isArCameraRoute()` and `buildPermissionsPolicy()`
- `server.ts` — per-request `Permissions-Policy` via `buildPermissionsPolicy(req.path)`
- `vercel.json` — default-deny `Permissions-Policy` on `/(.*)` with narrow `camera=(self)` overrides on `/`, `/explore`, `/explore/home`, `/explore/3d`
- `api/index.js` — rebuilt Vercel serverless API bundle synced with `server/`
- `src/components/SpaceLab3D.jsx` — wired `createCameraTweenController` into `CameraGSAPController` and `handleResetCamera`
- `src/components/CelestialLab3D.jsx` — wired `createCameraTweenController` into `CameraGSAPController` and `handleResetCamera`
- `src/three/quality.ts` — hardened `CONSTRAINED_GPU_PATTERNS`, added `isMaskedOrUnknownGpuName()`, fixed `Arc(TM)` detection, removed blind WebGL2+8-core Ultra promotion, added 2GB/2-core manual `'high'` cap
- `public/theme-boot.js` — route-gated idempotent responsive Hero Earth `<link rel="preload" as="image">` for homepage routes only
- `src/components/hero/PosterEarth.tsx` — exported canonical Hero Earth image metadata constants while preserving exact JSX `<img>` attributes
- `src/App.tsx` — home-only zero-Three.js `<PosterEarth />` inside `ExploreLoading`
- `src/components/ARStarMap.jsx` — defaulted to `'sky_dome'`, removed auto-mount camera start, added explicit trilingual activation/denial/unsupported UI, Exit AR button, and hardened track teardown
- `package.json` — added `test:phase4-2-remediation` script and included it in `npm test` (51 stages total)
- `docs/README.md` — indexed `docs/reports/PHASE_4_1_REAL_DEVICE_QA.md` and `docs/reports/PHASE_4_2_FINAL_REPORT.md`

### Preserved Untouched
- `dev-dist/` (kept completely untouched and untracked)
- `docs/reports/PHASE_4_BASELINE.md`, `docs/reports/PHASE_4_WEBGL_AUDIT.md`, `docs/reports/PHASE_4_FINAL_REPORT.md`, `docs/reports/PHASE_4_1_REAL_DEVICE_QA.md` (not overwritten)

---

## 12. Remaining Known Limitations

1. **No headless or physical browser/GPU runtime in sandbox:** Real GPU frame times, VRAM allocation, `webglcontextlost` driver recovery, and real camera hardware prompts cannot be executed in this container (`Node v22.22.3`, no Chromium/Firefox/WebKit, no `/dev/dri`, no Lighthouse CLI).
2. **Real-world Lighthouse / Core Web Vitals (`LCP`, `INP`, `CLS`):** Exact numeric LCP/INP/CLS scores are **NOT MEASURED** here and require running Lighthouse / Chrome DevTools on a real browser after deployment or local checkout.
3. **Browser-masked GPU heuristic tradeoff:** Privacy-hardened browsers (e.g., Firefox with `privacy.resistFingerprinting` reporting `"Mozilla"`) with high-end discrete GPUs will now conservatively default to `tier-2` Balanced instead of `tier-3` Ultra, prioritizing stability over speculative Ultra rendering; users remain free to inspect performance safely.
4. **SPA client navigation & document `Permissions-Policy`:** Document-level `Permissions-Policy` is evaluated by browsers on full document navigation; users entering directly on `/`, `/explore`, `/explore/home`, or `/explore/3d` receive `camera=(self)`. If a user lands directly on a strictly restricted route like `/workspace` or `/chat` (`camera=()`) and client-side navigates via History API into `/explore/3d`, browsers inherit the initial document's `Permissions-Policy` until a document reload—in which case `ARStarMap.jsx`'s graceful `cameraStatus = 'denied'` fallback explains the block cleanly and keeps 360° Sky Dome fully usable.

---

## 13. Real-Device Verification Checklist (Post-Sandbox)

Before declaring production sign-off, verify on real hardware:
- [ ] **Desktop (Intel Core i5-3330 + NVIDIA GTX 960 2GB):** Confirm auto-tier selects `tier-1` Performance, smooth interactive FPS in Hero Earth / SpaceLab3D / CelestialLab3D / Globe3D / Rocket Launch, and zero `webglcontextlost` crashes.
- [ ] **Desktop (8+ core + Intel UHD 630 / Firefox masked `"Mozilla"`):** Confirm auto-tier selects `tier-2` Balanced (never `tier-3` Ultra).
- [ ] **Desktop (RTX 4070 / Apple M-series):** Confirm auto-tier selects `tier-3` Ultra.
- [ ] **SpaceLab3D & CelestialLab3D Reset Camera:** Click Reset repeatedly and switch tabs mid-reset; verify smooth demand-mode animation, no stuck camera, and zero console errors on unmount.
- [ ] **Homepage `/` & `/explore` Network Waterfall + Lighthouse (Mobile & Desktop):** Confirm `<link rel="preload" as="image" data-hero-earth-preload="true">` initiates `earth-day-1024.jpg` (mobile) / `earth-day.jpg` (desktop) immediately with zero duplicate downloads and zero Earth texture preload on `/chat` or `/workspace`.
- [ ] **AR Star Map (`/explore/3d`) on Mobile Safari & Chrome Android:** Confirm initial load opens 360° Cosmic Sky Dome with zero camera prompt; tapping **Live Real-AR Camera** displays explanation without prompting; tapping **Activate AR Camera** triggers the OS prompt under `camera=(self)`; denying permission shows graceful fallback without auto-retrying; tapping **Exit AR Mode** turns off the camera LED immediately.

---

## 14. Git Hygiene & Commit Summary

- Branch: `arena/0aa823f7-asa-asan`
- `git diff --check`: verified zero whitespace/conflict errors.
- `dev-dist/`: preserved untouched and excluded from commit.
- No push, merge, deployment, or Phase 5 changes performed.

---

## 15. Readiness Assessment & Next Step

All five Phase 4.1 findings (`QA-1` through `QA-5`) are **FIXED** in code and verified across automated unit, DOM/React, live GSAP, live Express HTTP, build, PWA, and full 51-stage regression testing.

**Recommended Next Step:** Run the real-device verification checklist above (especially mobile AR camera permissions and Lighthouse LCP on `/` and `/explore`), then await explicit user approval before pushing, opening a PR, or starting Phase 5.
