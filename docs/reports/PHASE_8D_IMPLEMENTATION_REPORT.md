# COSMORA — Phase 8D Implementation Report
## Performance, Bundle Splitting & Adaptive 3D/AR Rendering

**Date:** 2026-11-26  
**Branch:** `arena/0aa823f7-asa-asan`

---

## 1. Measured Bundle Impact (Before → After)

| Artifact | Baseline (`5a76769`) | Phase 8D Result | Target | Delta / Status |
|---|---:|---:|---:|---|
| Eager `dist/assets/index-*.css` | `367.5 kB` | **`136.8 kB`** (`23.9 kB` gzip) | `<= 220 KB` | **`-230.7 kB` (`-62.8%`) — PASS** |
| `dist/assets/ChatSurface-*.js` | `326.9 kB` | **`42.0 kB`** (`13.0 kB` gzip) | `<= 200 KB` | **`-284.9 kB` (`-87.2%`) — PASS** |
| Lazy `explore-utilities-*.css` | bundled eagerly | **`163.6 kB`** (`20.8 kB` gzip) | on-demand | Loaded only on `/explore/*` |
| Lazy `hypothesis-forge` + `forge-research` + `forge-utilities` CSS | bundled eagerly | **`41.2 kB`** total | on-demand | Loaded only on `/forge` |
| Lazy `ForgeSurfaceRoute-*.js` | inside `ChatSurface` | **`286.5 kB`** (`76.7 kB` gzip) | on-demand | Loaded only when opening Forge |
| Lazy `leaflet-*.css` | bundled eagerly | **`15.1 kB`** (`6.4 kB` gzip) | on-demand | Loaded only on Earth Lab / ISS |
| Lazy `guardian-*.css` | bundled eagerly | **`6.9 kB`** (`1.8 kB` gzip) | on-demand | Loaded only on `/guardian` |
| Lazy `earth-lab-*.css` | bundled eagerly | **`6.1 kB`** (`1.6 kB` gzip) | on-demand | Loaded only on Earth Lab |
| Three.js core chunks in `dist/assets/` | `1` (`three.module`, shared by `model-viewer`) | **`1`** (`0` duplicate copies) | `1` | Verified single bundle — **PASS** |
| PWA precache total | `4.16 MiB` (`118` entries, `0` `.woff`) | **`4.14 MiB`** (`121` entries, `0` `.woff`) | `<= 4.50 MiB` | **PASS** |

---

## 2. Key Engineering Changes

1. **Lazy-Loaded `ForgeSurface` (`src/workspace/chat/ChatSurface.tsx` + `ForgeSurfaceRoute.tsx`):**
   - Replaced static `ForgeSurface` import with `React.lazy(() => import('../../features/hypothesis-forge/ForgeSurfaceRoute'))` wrapped in `<Suspense>` with localized `hfLoadingSurface` status copy.
   - Reduced `ChatSurface` JS payload by `87.2%` without altering chat persistence, grounding, or `/forge` deep-link synchronization.
2. **Route-Scoped CSS Splitting & Font Subset Hygiene (`src/index.css`, `*Route.tsx`, `explore-utilities.css`, `forge-utilities.css`):**
   - Scoped eager Tailwind v4 scanning in `src/index.css` to core workspace shell files while compiling Explore and Forge Tailwind utilities into their own lazy CSS chunks via `@import "tailwindcss/theme.css" reference; @import "./tokens.css" reference; @import "tailwindcss/utilities.css" source(none);`.
   - Moved `leaflet.css`, `guardian.css`, `hypothesis-forge.css`, `forge-research.css`, and `earth-lab.css` into lazy `*Route.tsx` wrappers (keeping direct `.tsx`/`.jsx` modules clean for Node/tsx unit tests).
   - Narrowed `@fontsource/jetbrains-mono` to Latin weights (`latin-400`, `latin-500`), eliminating unused Cyrillic/Greek/Vietnamese monospace font CSS while preserving full Noto Sans Sinhala & Tamil support.
3. **Three.js Deduplication Verification:**
   - Audited `dist/assets/*.js`: `@google/model-viewer` resolves via ESM `lib/model-viewer.js` and imports directly from the single shared `three.module` chunk (`0` embedded duplicate Three.js revisions), backed by `vite.config.ts` `resolve.dedupe`.
4. **Rolling-FPS Adaptive Quality Governor & Localized WebGL Recovery:**
   - Added `src/three/fpsGovernor.ts` (`createAdaptiveFpsGovernor`, `DEVICE_QUALITY_BUDGETS`, `stepTierDown`, `stepTierUp`) covering Desktop High (`tier-3`), Mid-Range Balanced (`tier-2`), Low-End Lite (`tier-1`), and Eco 2D (`tier-0`) budgets with spike-clamped frame deltas and hysteresis cooldown.
   - Added `src/three/AdaptiveFpsMonitor.tsx` and `src/three/WebGLContextRecovery.tsx` (trilingual `en`/`si`/`ta`, centralized `lg-floating` Liquid Glass styling, Restore 3D + Eco 2D recovery actions) wired across `CelestialLab3D.jsx`, `SpaceLab3D.jsx`, `ExoplanetLab.jsx`, and `OrbitalEarth.tsx`.

---

## 3. Verification Results

- `npm run build` (`build:api` + `vite build` + `check:pwa`), `npm run lint`, `npm run test:phase8d` (`5/5`), `npm run test:3d-foundation`, `npm run test:hero-earth`, `npm run test:lab-3d`, `npm run test:spacecraft-ar`, `npm run test:exoplanet-final3d`, `npm run test:phase4-webgl-perf`, `npm run test:forge`, `npm run test:design`, `npm run test:a11y`, `npm run test:any-budget`, `npm run test:docs-links`: **`PASS`**.
- Real-GPU sustained frame-pacing telemetry on physical mobile/desktop hardware: **`NOT MEASURED`** in sandbox (documented for Phase 8H).
