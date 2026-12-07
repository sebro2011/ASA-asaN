# COSMORA — Phase 4 Preflight & Performance Baseline

**Date**: 2026-11-26
**Branch**: `arena/0aa823f7-asa-asan`
**Base Commit**: `e19ba57` (Phase 3 — Navigation, Shells, Hero & Modal Consolidation)
**Verified Prior Commits**:
- `3f93e9d` — Phase 1: stabilize TypeScript build, sync `api/index.js`, integrate orbital tests, accessibility foundation
- `58345b8` — Part A: SQL migration escape literal fix (`20261107000000_nova_knowledge_rag.sql`)
- `f88c82e` — Phase 2: centralized Liquid Glass Core Engine (`liquid-glass.css`, `LiquidGlass.tsx`, `GlassModal.tsx`)
- `e19ba57` — Phase 3: navigation, shells, heroes, modals, and mobile ergonomics

---

## 1. Git & Workspace State at Preflight

- **Working Tree**: Clean tracked state on `arena/0aa823f7-asa-asan`.
- **Untracked Files Preserved Untouched**: `dev-dist/` (VitePWA dev artifact).
- **Existing Reports**: None existed in `docs/reports/` prior to Phase 4.
- **API Bundle Sync (`npm run check:bundle`)**: PASS (`api/index.js` is in sync with `server/`, `1.0 MB`).

---

## 2. Baseline Verification Suite Results

Executed against commit `e19ba57` prior to any Phase 4 changes:

| Suite / Check | Result | Notes |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** (0 errors) | Strict TS 7.0.2 |
| `npm test` (all 49 stages) | **PASS** (49 / 49) | Includes Phase 2 & Phase 3 suites |
| `npm run test:design` | **PASS** (18 / 18) | 9 token + 3 glass + 6 Phase 3 UI/DOM |
| `npm run test:contrast` | **PASS** (7 / 7) | WCAG AA palette & dual-theme contrast |
| `npm run test:a11y` | **PASS** (12 / 12) | Keyboard & icon-button contracts |
| `npm run test:focus-trap` | **PASS** (3 / 3) | Overlay trap + focus restoration |
| `npm run test:3d-foundation` | **PASS** (13 / 13) | GPU tiering, GLSL validator, zero external HDRI |
| `npm run test:hero-earth` | **PASS** (6 / 6) | Hero GLSL shaders, textures, poster contracts |
| `npm run test:lab-3d` | **PASS** (6 / 6) | SpaceLab3D & CelestialLab3D contracts |
| `npm run test:spacecraft-ar` | **PASS** (5 / 5) | GLB/USDZ headers, catalog, AR contracts |
| `npm run test:exoplanet-final3d` | **PASS** (all pass) | Exoplanet 3D contracts |
| `npm run check:pwa` | **PASS** | 169 precached entries, 12.9 kB SW, 0 inline scripts |
| `npm run check:bundle` | **PASS** | `api/index.js` in sync |

---

## 3. Baseline Production Build & Bundle Inventory

**Command**: `npm run build` (`npm run build:api && vite build && npm run check:pwa`)
**Build Tool**: Vite 8.3.8 (Rolldown bundler)
**Modules Transformed**: `3,878`
**Build Duration**: `4.21 s` (client build)
**PWA Precache**: `169 entries` (`7,752.11 KiB` total precache; `sw.js` `12.9 kB`)

### Aggregate Built Asset Totals (`dist/assets`)

| Asset Type | Count | Uncompressed Total |
|---|---|---|
| JavaScript (`.js`) | 97 | `5,441.6 KiB` |
| CSS (`.css`) | 2 | `390.0 KiB` |
| Webfonts (`.woff` / `.woff2`) | 41 | `915.4 KiB` |

### Top 15 JavaScript Chunks & CSS Bundles (Baseline)

| File | Raw Size (Vite kB) | Gzip Size | Notes / Advisory |
|---|---:|---:|---|
| `three.module-D8_dohFP.js` | `716.39 kB` | `182.88 kB` | **>500 kB Vite advisory** (lazy-loaded with 3D views) |
| `ChatSurface-CF1jNJxG.js` | `655.93 kB` | `189.42 kB` | **>500 kB Vite advisory** (bundles `react-markdown` + `rehype-highlight` / `highlight.js` languages synchronously) |
| `index-Bf-keIks.js` | `553.22 kB` | `173.43 kB` | **>500 kB Vite advisory** (initial entry: React, ReactDOM, i18next + `en`, Supabase client, router, workspace shell, `ProfileSurface`) |
| `model-viewer-DWioQROC.js` | `425.91 kB` | `138.14 kB` | Lazy-loaded with AR viewer |
| `BarChart-D9BcxZ79.js` | `388.92 kB` | `110.92 kB` | Lazy-loaded Recharts bundle |
| `ExploreApp-VDfjxm9r.js` | `294.33 kB` | `82.22 kB` | Lazy-loaded Explore shell + Home + APOD + News |
| `Space3DViewer-DX8sQieg.js` | `280.51 kB` | `86.37 kB` | Lazy-loaded 3D lab |
| `EarthIntelligenceLab-DdtHP6Xa.js` | `270.21 kB` | `74.51 kB` | Lazy-loaded Earth Intelligence Lab |
| `dist-B5L4Qq48.js` | `216.09 kB` | `55.73 kB` | Shared dependency chunk (drei / postprocessing / motion) |
| `ta-BVpxb5hE.js` | `214.85 kB` | `40.27 kB` | Lazy Tamil locale |
| `si-4NmtP2CD.js` | `184.31 kB` | `39.83 kB` | Lazy Sinhala locale |
| `react-three-fiber.esm-C9fHtFD5.js` | `176.83 kB` | `56.12 kB` | Lazy R3F runtime |
| `leaflet-src-DCQ7Vbac.js` | `148.60 kB` | `43.33 kB` | Lazy Leaflet runtime |
| `proceduralTextures-BpuCZnvo.js` | `136.69 kB` | `40.22 kB` | Lazy procedural 3D textures |
| `ISSTracker-CGF8-0Ze.js` | `84.48 kB` | `22.09 kB` | Lazy ISS Tracker |
| `index-B_I8Oo_5.css` | `366.08 kB` | `68.46 kB` | Main stylesheet |
| `SpaceShortsPage-CqTUDfns.css` | `33.27 kB` | `7.87 kB` | Lazy CosmoVision stylesheet |

### Largest Static `public/` Assets (3D / Textures / Media)

| Asset | Size | Notes |
|---|---:|---|
| `public/textures/mars.jpg` | `882 KB` | Mars surface texture (note: also check duplicate `src/assets/images/mars_surface_texture_1790781606767.jpg`) |
| `public/brand/og-image.png` | `390 KB` | Excluded from SW precache via `globIgnores` |
| `public/models/iss.usdz` | `269 KB` | iOS Quick Look AR asset |
| `public/textures/earth/earth-day.jpg` | `232 KB` | Earth 2K daylight texture |
| `public/textures/earth/earth-clouds.webp` | `211 KB` | Earth cloud layer |
| `public/models/apollo-csm.usdz` | `127 KB` | iOS Quick Look AR asset |
| `public/models/iss.glb` | `120 KB` | GLB spacecraft model |
| `public/textures/earth/earth-day-1024.jpg` | `65 KB` | Earth 1K daylight texture (tier-1 / mobile) |
| `public/textures/earth/earth-night.jpg` | `30 KB` | Earth night lights texture |

---

## 4. Browser / Core Web Vitals Measurement Tooling Check

- Checked sandbox PATH and filesystem for `lighthouse`, `chromium`, `chromium-browser`, `google-chrome`, and `playwright`.
- **Result**: No headless browser or Lighthouse binary is installed in this sandbox environment.
- **Honest Baseline Limitation**: Real browser LCP, INP, CLS, FCP, TBT, and GPU frame-time traces cannot be directly captured inside this headless container. Phase 4 will therefore pair **exact measured build/bundle/asset/DOM-lifecycle metrics** with **evidence-based static & JSDOM lifecycle verification**, and clearly separate measured results from expected browser-side gains.
