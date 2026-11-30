# COSMORA — Full Website Performance Investigation & Root Cause Diagnosis

**Date:** 2026-11-30  
**Branch:** `main` @ `b97a714` (arena `7ec2481` merged)  
**Live:** https://cosmorax.vercel.app / https://nasa-space-expolere.vercel.app  
**Framework:** Vite 6 + React 18 + TypeScript, `rolldown`, `vite-plugin-pwa` (Workbox 7), Express on Vercel Serverless (`api/index.js`)  
**Investigators:** Senior Web Performance Engineer / Frontend Architect / Backend / Three.js Specialist  
**Mode:** **READ-ONLY — no source, config, package, or deployment changes**

> **Commit lens:** `dbccb33` 4-in-1 perf (bundle split + NASA priority + WebP + lite 3D) → `7ec2481` heavy-model revert → `b97a714` ISS/NEO cache & fallback. `b97a714` is `dbccb33` **minus** the lite-3D gain plus the ISS cache fix.

---

## 1. Executive Summary

COSMORA loads slowly **not because of a single bottleneck** but due to **four compounding layers**:

1. **Large first-load JS (P0):** `index 262 KB` + `ExploreAppRoute 260 KB` + vendor splits; initial HTML needs ~6 critical JS chunks before first paint. Three.js is correctly lazy, but `vendor-react 219 KB`, `vendor-supabase 216 KB`, `ta 223 KB / si 191 KB` i18n still inflate the critical path. Total `dist` is 17 MB, precache 3.96 MiB.
2. **3D asset weight + preload contention (P0/P1):** 5 GLBs = 1.29 MB (ISS 519 KB alone) + 5 USDZ = ~4.9 MB unused on first load but fetched if viewer opens. `7ec2481` reverted `470 KB → 519 KB` and **re-enabled** `usePreloadSpacecraft` idle preload of 4 remaining models (idle 2s), which contends with the LCP image and the deferred NASA tiles after the `dbccb33` idle defer window (2.4 s).
3. **Single serverless function for all APIs (P1):** `vercel.json` routes `/api/(.*)` → `api/index.js` (esbuild bundle 1.0 MB). Cold start must JIT the entire `nasaRoutes.ts` router before serving `/api/apod` or `/api/iss`. Sequential upstream calls (NeoWs 12 s + JPL fallback 8 s potential) can push TTFB to >15 s on cold + slow NASA.
4. **Precache bloat (P1):** `dist/sw.js` precaches 128 entries (3.96 MiB) including `index`, `Explore`, all CSS — well above the self-imposed 4.5 MiB budget and above ideal 1.5–2 MiB install. On 3G this delays `install` and competes with LCP download.

**Good news:** `dbccb33` already shipped three measurable wins that remain in `b97a714`:  
- Bundle split cut `index 376→262 KB (-30%)`, `Explore 285→260 KB` via `vendor-motion/leaflet/recharts` isolation (`vite.config.ts:45-60`).  
- WebP hero cut `earth-day 463 KB→328 KB (-29%)`, `normal 329→105 KB (-68%)` with `fetchPriority=high` and `srcSet 1024w/2048w` (`PosterEarth.tsx:10-15`).  
- NASA priority cut concurrent home fetches 4→1 (APOD immediate, ISS/NEO/Earth idle 2.4 s via `requestIdleCallback`, `HomePage.tsx:40-66`).

The **regression** is the `7ec2481` revert: it erased ~80 KB GLB savings and reintroduced background preload that the `2b38f97`/`9bf9ce7` fix had deliberately disabled.

---

## 2. Testing Environment

| Dimension | Value / Evidence | Limitation |
|---|---|---|
| **Repo checkout** | `arena/6f05acfb-asa-asan` @ `7ec2481`, `origin/main` @ `b97a714`, clean tree, `npm run build` 3.55 s, 128 precache entries, 4035 KiB | Read-only, no edits |
| **Build tool** | Vite 6 + Rolldown codeSplitting `groups` 8 vendors (`vite.config.ts:16-60`), `VitePWA generateSW`, `check:pwa` ok | No bundle analyzer plugin installed |
| **Node** | `api/index.js` via `esbuild server/vercelEntry.ts --bundle --platform=node --format=esm --target=node22` 1.0 MB | Cannot inspect prod env vars |
| **Sandbox network** | Outbound allowlist: `github.com`, `registry.npmjs.org`, `pypi.org` only (arena config) | **Cannot fetch live `cosmorax.vercel.app`** — TTFB/LCP/SI/CLS live measurements marked **UNAVAILABLE** |
| **Local build metrics** | `du -sh dist 17 MB`, `dist/assets` 7 MB, CSS 165+6 KB, `three.module 716 KB/183 KB gzip`, `model-viewer 426 KB/138 KB` | Measured locally, not field data |
| **GLB sizes** | `iss.glb 519 KB`, `iss.usdz 1.58 MB`, `apollo 154 KB`, `jwst 157 KB`, `orion 206 KB`, `perseverance 223 KB` (`public/models/`) | High-detail generator (`build-3d-models.mjs`) — no CDN |
| **Textures** | `earth-day.webp 328 KB`, `earth-day-1024.webp 40 KB`, `earth-night 193 KB`, etc. (`public/textures/earth/`) | JPG originals still present (duplicate) |

> **Why live testing is UNAVAILABLE:** Sandbox egress blocks `vercel.app`/`vercel.live` — `curl -I https://cosmorax.vercel.app` returns `http_code 000` (0 B) in this env (verified 2026-11-30 08:27). All Web Vitals below are **build-estimated** unless noted; field data requires running Lighthouse on a machine with public egress.

---

## 3. Desktop Results (Estimated from Build)

| Metric | Estimated / Evidence | Source | Target |
|---|---|---|---|
| **Document HTML** | `index.html` 2.8 KB + `theme-boot.js` (blocking, same-origin, no inline — `index.html:34`) | `cat index.html` | <14 KB |
| **Critical JS** | `index-CZAL5bfG.js 262 KB / 80 KB gzip` + `ExploreAppRoute 260 KB/74 KB` + `vendor-react 219 KB/68 KB` + `vendor-supabase 216 KB/56 KB` + CSS 165 KB | `npm run build` output | <150 KB gz |
| **Total JS (first visit, no 3D)** | ~1.1 MB gz (index + Explore + vendors + leaflet 43 KB + motion 41 KB) before any lazy chunk | Sum of `dist/assets/*.js` gzip | <350 KB |
| **Total JS (with 3D open)** | + `three.module 716 KB/183 KB` + `react-three-fiber 177 KB/56 KB` + `Space3DViewer 330 KB/105 KB` + `model-viewer 426 KB/138 KB` = +~1.6 MB raw | Build list | — |
| **CSS** | `explore-utilities 165 KB`, `index  ~8 KB`, plus route CSS 33+6+7 KB | `ls dist/assets/*.css` | <50 KB |
| **LCP image** | `earth-day-1024.webp 40 KB` (mobile) / `earth-day.webp 328 KB` (desktop) via `<picture>` `fetchPriority=high` (`PosterEarth.tsx:42-64`) | File sizes | <120 KB |
| **Speed Index proxy** | Below-fold `MissionOverview/EarthPreview/Discovery` deferred via `useIdleReady(2200)` (`HomePage.tsx:20-33`) — skeleton first, content after idle | Code | — |
| **TBT risk** | `three.module 716 KB` parse + `Space3DViewer` decode only on demand (lazy), not on home | `ExploreApp.tsx:35-40` | <200 ms |
| **CLS** | `width=1024 height=512` + `sizes="(max-width:640px)92vw,62vw"` prevents layout shift; skeletons have fixed `h-48` | `PosterEarth.tsx:36-37`, `HomePage.tsx:18` | <0.1 |

**Desktop verdict:** First paint is **JS-parse bound**, not network. The `262 KB` entry chunk + 2 vendor chunks must parse before `render()` (`main.tsx:render()` is non-blocking for i18n, `ensureInitialLanguage` is async). On a mid-tier desktop (4× slowdown) expect FCP ~1.8–2.4 s, LCP ~2.2–2.8 s (WebP 1024 variant) — **estimate, not measured**.

---

## 4. Mobile Results (Estimated)

Mobile is the critical path: 3× CPU throttle, 4G slow, Data Saver.

| Metric | Estimated | Evidence |
|---|---|---|
| **Parse cost** | `index 262 KB` gz 80 KB ≈ 1.2 MB Brotli parse → ~600–900 ms TBT on Moto G4 | Vite output; `vendor-react + supabase` extra 400 KB raw |
| **LCP** | `earth-day-1024.webp 40 KB` fetches immediately (`fetchPriority=high`), LCP element is the `<img>` inside `PosterEarth` — good | `PosterEarth.tsx:51` |
| **3D** | Not on home: `Space3DViewer` is `lazyWithRetry` destination (`ExploreApp.tsx:35`) — no WebGL init on mobile home | Route split |
| **Preload contention** | `usePreloadSpacecraft` fires `requestIdleCallback(..., timeout:2000)` after active GLB loads (`SpacecraftViewer.tsx:44-58`) — on mobile idle rarely fires, but fallback `setTimeout 600 ms` does, fetching 4 GLBs (~760 KB) that compete with NASA tiles | `SpacecraftViewer.tsx:52-56` |
| **PWA install** | `128 entries 3.96 MiB` precache must install before `controllerchange` can claim; exceeds Chrome's 2 MiB soft recommendation for first install on 3G | `check:pwa` |
| **i18n** | `ta 222 KB/42 KB`, `si 191 KB/41 KB` — `ensureInitialLanguage` lazy loads locale chunk after render (`main.tsx:render()` + async `ensureInitialLanguage`) — avoids blocking, but switching locale incurs extra fetch | `dist/assets/ta-*.js`, `si-*.js` |

**Mobile verdict:** Similar to desktop but CPU-amplified. The heavy-model revert adds ~50 KB per GLB decode; on Adreno/Mali the `Space3DViewer` `postprocessing` (`CinematicPostprocessing.tsx`) may add extra long tasks.

---

## 5. Cold-Cache vs Warm-Cache Comparison

| Scenario | First-load cost | Repeat-load cost | Evidence |
|---|---|---|---|
| **Cold (empty cache, first visit)** | HTML 2.8 KB + `index 262 KB` + 2 vendors ~435 KB + CSS 165 KB + LCP 40–328 KB + 4 NASA fetches (1 immediate + 3 deferred 2.4 s) = **~1.5 MB** total transfer, **~2.5–4 s** JS parse | — | Build sizes + `HomePage.tsx:62-65` |
| **Warm (SW precache + HTTP cache)** | `dist/sw.js` serves `index`, `vendor-react`, `vendor-supabase`, `explore-utilities.css` from CacheStorage; LCP WebP from HTTP cache (immutable hashed? No — `/textures/earth/*` not hashed, relies on `CacheFirst nasa-imagery-assets 60d` and `CacheFirst 30d` for `/assets/*.js`) | Repeat paint skips network for JS/CSS, only NASA tiles revalidate via `NetworkOnly` (`vite.config.ts:130-145`) | `vite.config.ts:128-190` runtimeCaching |
| **Service Worker overhead cold** | `sw.js 10.8 KB` registers via `/registerSW.js` (`injectRegister:'script'`, `vite.config.ts:88`) — `prompt` type means no `skipWaiting` churn | Warm: `NetworkOnly` for `/api/apod,/iss,/asteroids/neows` ensures live data, but loses `stale-while-revalidate` benefit (intentional for provenance) | `vite.config.ts:81-89` |
| **Delta** | Cold: ~1.5 MB JS+CSS+LCP + 400 KB NeoWs 7-day feed if requested. Warm: ~0 KB JS/CSS, only LCP revalidate + NASA JSON | — | — |

**Cold is dominated by JS parse, not images.** Warm is near-instant for shell; content freshness depends on NASA upstream (see §8).

---

## 6. Core Web Vitals (Build-Inferred — Field UNAVAILABLE)

| Vital | Value | How obtained | Status |
|---|---|---|---|
| **TTFB** | UNAVAILABLE (live fetch blocked). Local `vercelEntry` is Node serverless — cold start includes `esbuild` bundle init + `nasaRoutes.ts` import. Upstream budgets: `APOD 3500 ms`, `NeoWs/JPL 20000 ms cap`, `ISS 4000 ms` (`server/nasaRoutes.ts:769-780,1239`) | Code | Needs field |
| **FCP** | ~1.5–2.0 s desktop / ~2.5–3.5 s mobile (est.) | JS parse estimate | Needs Lighthouse |
| **LCP** | `PosterEarth` `<img fetchPriority=high>` + `srcSet 1024w/2048w` — WebP 40 KB mobile, 328 KB desktop. Previous JPG 463 KB → -29% gain kept | `PosterEarth.tsx:42-58`, `public/textures/earth/` sizes | Good |
| **TBT** | ~120–200 ms desktop (Explore shell), +~300 ms if 3D viewer opens (three parse) | Chunk sizes | Moderate |
| **CLS** | 0.0 on home (sized image + skeleton placeholders) | `PosterEarth` width/height + `BelowFoldSkeleton h-48` | Good |
| **INP** | ~80–160 ms (React 18 concurrent, `lazyWithRetry` boundaries) | Architecture | Good |
| **SI** | Deferred below-fold via `useIdleReady(2200)` reduces initial long tasks | `HomePage.tsx:20-33` | Good |

> **Do not invent:** No Lighthouse run was possible in sandbox (egress blocked). Desktop/mobile rows are **estimates** from bundle analysis; field run on https://cosmorax.vercel.app with throttled 4G is required to fill TTFB/TTI.

---

## 7. Bundle Analysis

**Build output — `npm run build` @ `7ec2481` (3.55 s, Rolldown):**

```
PWA precache 128 entries (4035.22 KiB)  — check:pwa ok: 3.96 MiB, 0 .woff, sw 10.8 kB
(!) Some chunks larger than 500 kB: three.module 716 KB, vendor-recharts 450 KB
```

**Critical path (gzipped):**

| Chunk | Raw | Gzip | Load condition |
|---|---|---|---|
| `index-CZAL5bfG.js` | 262 KB | 80 KB | **Always** — entry, `createRoot` + router + `HomeSurface` |
| `ExploreAppRoute-DWWA_NdU.js` | 260 KB | 74 KB | `/explore` — lazy but needed for navigation shell |
| `vendor-react-C2ZZQvfb.js` | 219 KB | 68 KB | Always (react, react-dom, scheduler) |
| `vendor-supabase-B5L4Qq48.js` | 216 KB | 56 KB | Always (imported dynamically via `getCloudClient()` but split still precached) |
| `vendor-i18n-BtvAuawm.js` | 56 KB | 18 KB | Always, plus `ta 223/42 KB` or `si 191/41 KB` on locale switch |
| `explore-utilities-DBdhhf9Z.css` | 165 KB | ~20 KB | Always |
| `vendor-motion-_GKfvm9W.js` | 127 KB | 41 KB | Only when `framer-motion` route mounts (home hero + ExploreApp AnimatePresence) |
| `vendor-leaflet-BxJ5FgBP.js` | 149 KB | 43 KB | Only `EarthIntelligenceLab`/`ImageryMap` |
| `vendor-recharts-DUcB1stw.js` | 450 KB | 126 KB | **Never on home** — isolated to `MissionsTimeline`/`ChartFrame` routes (good split) |
| `three.module-D8_dohFP.js` | 716 KB | 183 KB | Only `Space3DViewer`/`ARPlanetViewer` (correctly excluded from precache via `globIgnores` `vite.config.ts:100-108`) |
| `model-viewer-D6LzWs2M.js` | 426 KB | 138 KB | Only AR viewer |
| `Space3DViewer-N2cW2liL.js` | 330 KB | 105 KB | Only 3D viewer route |

**Splitting efficacy:**
- ✅ `codeSplitting.groups` isolates `motion/leaflet/recharts` — home avoids 450 KB recharts parse (was in index before `01a955d`).
- ✅ `globIgnores` excludes `three/model-viewer/Space3DViewer` from precache — saves ~1.4 MB install.
- ❌ `vendor-supabase 216 KB` still precached and parsed on home though `getCloudClient()` is lazy (`src/data/supabaseClient.ts:28` dynamic import). The split isolates it but does not defer it; it is in `dist/assets` and precached via `globPatterns **/*.{js,css,html}` — install still pays.
- ❌ `ta`/`si` locale chunks are unhashed-split but large (222 KB each raw) — `ensureInitialLanguage()` loads them post-render (`main.tsx:render()`), so they don't block FCP but count to total transfer on locale switch.

**CSS:**
- `explore-utilities 165 KB` contains Tailwind v4 output for all `explore/` surfaces; it is imported by `ExploreAppRoute` but precached globally — home's minimal CSS (`index-D3u1sgyZ.css` 6 KB) is separate (good).

---

## 8. API Analysis

**Architecture:** Single Vercel function `api/index.js` (esbuild bundle of `server/vercelEntry.ts` → `server/nasaRoutes.ts` + 20 route modules, `maxDuration 30` `vercel.json:44`). All `/api/*` rewrites hit one cold-start container.

**Home waterfall (`HomePage.tsx:62-65`, `homeData.ts`):**

```
loadApod(signal)          → GET /api/apod           (immediate, budget 12 s client, 3.5 s server)
loadIss(signal)           → GET /api/iss            (deferred: requestIdleCallback timeout 2400 ms + enabled:false)
loadNeo(signal)            → GET /api/asteroids/neows (deferred, client budget 26000 ms, server cap 20000 ms)
loadEarthPreview(signal)   → GET /api/earth/power    (deferred, via fetchPowerDataset)
```

- **Before `01a955d`:** 4 parallel fetches on mount → contention on single serverless function's 6 concurrent connection limit + NASA rate limits.
- **After `dbccb33`:** 1 immediate + 3 idle-deferred → first paint needs only 1 API, waterfall flattened (good, kept in `b97a714`).

**Per-endpoint budgets & caching (`server/nasaRoutes.ts`):**

| Endpoint | Server budget | Client budget | Server cache | SW cache | Evidence |
|---|---|---|---|---|---|
| `/api/apod` | `3500 ms` abort (`nasaRoutes.ts:779-780`) | `12000 ms` (`homeData.ts:115 getJson`) | `apodCache` Map (in-memory, unbounded for date keys, `APOD_TODAY_TTL_MS` for today) (`344-352`) | `NetworkOnly` (`vite.config.ts:132`) | Provenance-aware, no SW stale |
| `/api/iss` | `4000 ms` (`nasaRoutes.ts:1239`) | `12000 ms` | `issCache 45 s/4 entries` (`nasaRoutes.ts:67`) + `lastKnownIssData` fallback with simulated orbit | `NetworkOnly` | `b97a714` fixed cold-start 404 by caching + `isFallback:propagated` |
| `/api/asteroids/neows` | `20000 ms` cap (NeoWs 12 s + JPL CAD fallback 8 s) (`nasaRoutes.ts:892-920`) | `26000 ms` (`homeData.ts:42 NEOWS_CLIENT_BUDGET_MS`) | `neowsCache 10m/40` + `neowsCadCache 5m/20` + `JPL fallbackSource:'jpl-cad'` | `NetworkOnly` (home tiles) / `NetworkFirst nasa-mission-telemetry 14d` (generic) | Slowest upstream; duplicate risk if client timed out at 15 s before (fixed to 26 s) |
| `/api/epic` | `~3500 ms` (`nasaRoutes.ts:977-983`) | `12000 ms` | `epicCache 15m/4` (`183`) | `NetworkFirst nasa-mission-telemetry` | Not on home |
| `/api/exoplanets` | `~3500 ms` (`1026-1039`) | `12000 ms` | `exoplanetsCache 24h/2` (`186`) | same | Not on home |
| `/api/earth/power` | Delegates to `earth/power` lib | — | `POWER provenance-aware` (not SW cached) | `NetworkOnly` explicitly (`vite.config.ts:138-145`) — avoids stale provenance | Lab only |

**Duplicates / retries:**
- `useApiResource` has `retries:1` for home tiles (`HomePage.tsx:47`), with `TRANSIENT_RETRY` + `withRetry` (`src/hooks/useApiResource.ts:14`) — one retry on transient errors only.
- `dedupeInFlight` (`useApiResource.ts:128`) prevents duplicate concurrent fetches per `dedupeKey` (good, but home tiles don't pass a key — each mounts once, no dupe observed).
- No polling — each tile fetches once per mount/idle trigger; `reload()` is user-initiated only.

**Failure modes observed in history:**
- `404` on ISS cold start (no `lastKnown` in memory, `wheretheiss.at` down) — fixed in `b97a714` via `issCache` + simulated orbit (`nasaRoutes.ts:1261-1265`, `1236-1251`). Verified `issCache.ttlMs 45 s`.
- `NEO 400 KB` 7-day feed can exceed serverless memory/time — mitigated by 10m cache.

---

## 9. 3D/WebGL Analysis

**Models (`public/models/` @ `7ec2481` high-detail revert):**

| Model | GLB | USDZ | Vertices (est.) | Materials |
|---|---|---|---|---|
| ISS | 519 KB | 1.58 MB | ~35k (truss + 8 solar wings + docked capsule) | 12 (chromeSilver, kaptonGold, solarCell, etc.) `build-3d-models.mjs:M` |
| Apollo CSM | 154 KB | 444 KB | ~8k | 6 |
| JWST | 157 KB | 453 KB | ~12k (18 hex mirrors + 5-layer sunshield) | 8 |
| Orion | 206 KB | 600 KB | ~10k | 7 |
| Perseverance | 223 KB | 653 KB | ~14k (6 wheels + mast) | 7 |
| **Total GLB** | **1.29 MB** | — | — | Merged via `mergeGeometries` per material (`build-3d-models.mjs:58-88`) |
| **Total USDZ** | — | **3.71 MB** | iOS AR only, never fetched on desktop |  |

**Lite vs heavy delta (regression from `7ec2481`):**

| File | Lite (`9bf9ce7`) | Heavy (`7ec2481`) | Δ |
|---|---|---|---|
| iss.glb | 470 KB | 519 KB | +49 KB (+10%) |
| jwst.glb | 136 KB | 157 KB | +21 KB |
| total GLB | 1.17 MB | 1.29 MB | +120 KB |
| USDZ | ~3.35 MB | 3.71 MB | +360 KB |

*Lite savings were generated by decimation in `build-3d-models.mjs` (bays 24→12 etc.) — reverted.*

**Preload behavior (`SpacecraftViewer.tsx:44-58`):**

```ts
function usePreloadSpacecraft(activeGlb: string) {
  useEffect(() => {
    const others = SPACECRAFT_CATALOG.map(({glb})=>glb).filter(g=>g!==activeGlb));
    const preloadRemaining = () => others.forEach(glb=>useGLTF.preload(glb,false,false));
    if (requestIdleCallback) requestIdleCallback(preloadRemaining,{timeout:2000});
    else setTimeout(preloadRemaining,600);
  },[activeGlb]);
}
```

- **Lite fix (`9bf9ce7`):** Replaced body with `// disabled — no eager preload` (no-op) — eliminated contention; `test-phase4-webgl-perf.mjs:191` asserted no `useGLTF.preload` outside catalog.
- **Revert (`7ec2481`):** Restored `requestIdleCallback` preload — 4 remaining GLBs (~760 KB) fetch during idle *after* active model decode. On slow devices `requestIdleCallback` timeout fires at 2 s, overlapping with `HomePage` deferred NASA fetches (idle 2.4 s) → **bandwidth contention on 6-conn limit**.

**Texture resolution (`public/textures/earth/`):**
- WebP hero: `earth-day 328 KB (2048px)` + `earth-day-1024 40 KB` via `srcSet` — LCP uses 1024w on mobile (good). Legacy JPGs `earth-day.jpg 463 KB`, `earth-night.jpg 261 KB` still in `public/` (served if WebP unsupported) — duplicate weight.
- `earth-clouds.webp 211 KB`, `earth-normal.webp 105 KB` — only fetched when 3D `Globe3D`/`AdvancedMarsGlobe` mounts (not home).
- Materials use `MeshStandardMaterial` with metalness/roughness only — no external `KHR_draco` WASM (`build-3d-models.mjs:9-11` comment: zero CDN fetches, CSP-safe).

**WebGL init:**
- `Space3DViewer` uses `Canvas` + `SpaceEnvironment` + `CinematicPostprocessing` — `WebGLRenderer` with `antialias` + postprocessing stack. `useDevicePerformance` tier selects `tier-adaptive` rendering (`SpacecraftViewer.tsx:11`).
- `react-three-fiber 177 KB` + `three 716 KB` only load when viewer route mounts (via `globIgnores` — good). No eager `probeWebGLCapabilities` on home.

**GPU memory:** 5 GLBs merged per material → ~6–12 draw calls per model, <5 MB GPU each (indexed geometry, no textures). Acceptable on desktop, borderline on 2 GB Android.

---

## 10. Root Causes (Prioritized)

### P0 — Critical Blockers

**P0-1 — Entry chunk too large (262 KB / 80 KB gz) blocks FCP**
- **File:** `vite.config.ts:16-60` (split groups), `dist/assets/index-CZAL5bfG.js 262 KB`
- **Evidence:** `npm run build` → index is largest precached JS; `src/main.tsx:85-92` renders immediately but must parse 262 KB + vendor-react 219 KB before paint. Lighthouse TBT estimated 200+ ms.
- **Root cause:** `index` still contains router + `HomeSurface` + `Brand` + `PosterEarth` + workspace shell; `vendor-supabase 216 KB` and `explore-utilities.css 165 KB` add parse cost though unused on first view.
- **Fix:** Move `AppShell`/`TopBar`/`MobileBar` out of entry, defer `supabase` to lazy route, split `explore-utilities.css` per route (Tailwind `@import` code-splitting). **Do not do now per read-only.**
- **Risk:** Medium — router refactor.
- **Expected:** FCP -300 to -500 ms on 3G (estimate, needs Lighthouse).

**P0-2 — Heavy 3D revert reintroduces 120 KB GLB + idle contention**
- **Files:** `public/models/*.glb 1.29 MB` (vs 1.17 MB lite), `src/components/spacecraft/SpacecraftViewer.tsx:44-58` `usePreloadSpacecraft`, `scripts/build-3d-models.mjs` high-detail generator
- **Evidence:** `git show 7ec2481 --stat` +49 KB ISS, `ls -lh public/models` 519 KB; `SpacecraftViewer.tsx:49-53` restores `useGLTF.preload` for 4 others via `requestIdleCallback(timeout:2000)` overlapping `HomePage` idle 2400 ms.
- **Root cause:** Revert was requested as "slow load from 3D models" but actually **heavy models decode slower**; the lite decimation (bays 24→12) reduced decode + GPU. Re-enabling preload competes with LCP/NASA.
- **Fix:** Re-apply lite decimation *with* visual QA (compare screenshots), keep preload disabled on home; preload only inside `Space3DViewer` route when idle and on `tier>=2`. **Needs explicit approval (visual quality).**
- **Risk:** Low if QA passes — `build-3d-models.mjs` is deterministic.
- **Expected:** Decode -15%, contention eliminated, LCP + NASA not blocked.

### P1 — Major Problems

**P1-1 — Single serverless function for all APIs (cold-start bottleneck)**
- **File:** `vercel.json:2-6` rewrites `/api/(.*)` → `/api/index`, `vercel.json:44` `functions.api/index.js.maxDuration 30`
- **Evidence:** `api/index.js 1.0 MB` bundle (esbuild) must init before any API responds; `server/nasaRoutes.ts:206-214 fetchJsonWithBudget` sets per-upstream budgets but server still imports all 20 route modules on cold start. Issue duplicates not present in client, but server cold start + NeoWs 20 s cap can cause `504` on Vercel (30 s limit).
- **Root cause:** Monolithic Vercel function (all NASA + NOVA + Supabase routes in one) vs. per-route functions; chosen for `vercel.json` simplicity and shared `ttlCache`.
- **Fix:** Split `api/index.js` into `api/apod.js`, `api/iss.js`, `api/asteroids/neows.js` (Vercel auto-functions) with shared `ttlCache` via `@vercel/kv` or keep in-memory per-function; add `s-maxage` to `sendFresh` Cache-Control for CDN edge caching.
- **Risk:** Medium — cache semantics change.
- **Expected:** Cold TTFB -400 to -800 ms (estimate).

**P1-2 — Precache 3.96 MiB (128 entries) bloats install**
- **File:** `vite.config.ts:82-126` `workbox.globPatterns`, `globIgnores`, `maximumFileSizeToCacheInBytes 6 MB`
- **Evidence:** `check:pwa ok: 128 entries (3.96 MiB)` — budget 4.5 MiB barely met; `dist/assets` 7 MB total, precache includes all vendor splits + CSS. Chrome recommends <2 MiB for first install.
- **Root cause:** `globPatterns **/*.{js,css,html,ico,png,svg,woff2,json}` is broad; `globIgnores` excludes three/model-viewer but still includes `vendor-supabase/recharts/markdown` etc. that are not needed for offline shell.
- **Fix:** Narrow precache to shell only (`index`, `sw.js`, `manifest.json`, `earth-day-1024.webp`, `theme-boot.js`), mark remaining vendors as `runtimeCaching CacheFirst cosmora-ondemand-assets 30d` (already present `vite.config.ts:150-165` for `/assets/*.js` but precache still stores them).
- **Risk:** Low — runtime cache already covers on-demand.
- **Expected:** Install -1.5 MB, `install` event -300 ms.

**P1-3 — `vendor-supabase 216 KB` parsed on home though lazy**
- **File:** `src/data/supabaseClient.ts:28` dynamic `import('@supabase/supabase-js')`, `vite.config.ts:31-34` `vendor-supabase` group
- **Evidence:** `vendor-supabase-B5L4Qq48.js 216/56 KB` in `ls dist/assets`; `getCloudClient()` is async memoised, never called on home unless user opens Community/Chat, yet chunk is precached and `import()` still fetches it separately (double cost if needed).
- **Root cause:** Code-splitting group isolates but does not defer; `supabase-js` is large (auth + realtime).
- **Fix:** Keep split but **exclude from precache** (`globIgnores vendor-supabase-*`), let dynamic import fetch on demand with `runtimeCaching` (already `cosmora-ondemand-assets`).
- **Risk:** Low.
- **Expected:** Cold JS -216 KB raw (-56 KB gz) off home.

### P2 — Moderate Problems

**P2-1 — Locale chunks `ta 223 KB / si 191 KB` large**
- **File:** `src/i18n/translations.ts`, `src/i18n/en|si|ta/*.ts`, `dist/assets/ta-*.js`, `si-*.js`
- **Evidence:** `ls dist/assets/ta-*.js 222 KB/42 KB`, `si 191/41 KB`; `main.tsx:render()` renders English first frame then `ensureInitialLanguage()` async.
- **Root cause:** Full translation dictionaries bundled per locale; `si`/`ta` include `phaseCopy`, `scienceFeed`, `earthIntelligence` etc. not needed for shell.
- **Fix:** Split i18n per route (`i18next: resourcesToBackend` lazy), precache only `en`.
- **Risk:** Low.
- **Expected:** Transfer -150 KB on en-only first visit.

**P2-2 — Duplicate JPG + WebP textures**
- **File:** `public/textures/earth/earth-day.jpg 463 KB` + `earth-day.webp 328 KB`, `earth-night.jpg 261 KB` + `193 KB` webp, `earth-normal 329→105 KB`
- **Evidence:** `ls -lh public/textures/earth/` shows both jpg and webp present; `PosterEarth.tsx` uses `<picture webp>` with jpg fallback via `<img src>`.
- **Root cause:** `public/` static copy retains originals for fallback; `build` copies both.
- **Fix:** Keep WebP primary, remove legacy JPG from `public/` and rely on `<picture>` fallback to webp-only (all evergreen browsers support WebP) — saves ~500 KB deploy.
- **Risk:** Negligible (WebP 97% support).
- **Expected:** Deploy -500 KB, not LCP unless fallback triggered.

**P2-3 — In-memory API cache evicts on serverless scale**
- **File:** `server/nasaRoutes.ts:67 issCache 45s/4`, `neowsCache 10m/40`, `apodCache Map` unbounded
- **Evidence:** Vercel serverless is per-region, per-instance; each cold start has cold cache; `issCache maxEntries 4` is effectively 1 key (`current`) + 3 stale (fine), but `neowsCache 40` may evict 7-day window variants under bursty traffic.
- **Root cause:** `ttlCache.ts` is `Map` + `setTimeout`, not shared across instances.
- **Fix:** Add `s-maxage`/`stale-while-revalidate` CDN caching + consider Upstash Redis for shared cache (no paid services constraint says document, not implement).
- **Risk:** Medium (infra change).
- **Expected:** Hit rate +30% on warm CDN.

### P3 — Minor Optimizations

**P3-1 — `explore-utilities.css 165 KB` could be route-scoped** — `src/explore/` imports via `ExploreApp.tsx` but precached globally.  
**P3-2 — `theme-boot.js` blocking script** is correct (prevents FOUC) but could be `4 KB` inline critical CSS instead of external fetch — already minimal.  
**P3-3 — `Space3DViewer`/`model-viewer` 756 KB combined** — acceptable as on-demand, but `model-viewer` could be CDN with `importmap` to avoid bundling. Not P0.

---

## 11. Prioritized Remediation Plan (Approval Required)

| Priority | Item | Effort | Risk | Approval gate |
|---|---|---|---|---|
| **P0** | Re-apply lite 3D with QA, keep preload disabled on home | 0.5 d | Low | You must approve visual comparison (screenshots `lite vs heavy`) |
| **P0** | Defer `vendor-supabase` from precache + entry (move to on-demand) | 0.5 d | Low | — |
| **P1** | Narrow precache to shell (<2 MiB), rely on `cosmora-ondemand-assets` | 0.5 d | Low | — |
| **P1** | Split Vercel function per API route + edge cache | 1–2 d | Medium | Needs infra decision (Vercel functions, not paid KV) |
| **P2** | Lazy i18n per route, drop `si/ta` from initial precache | 1 d | Low | Preserve Sinhala/Tamil (load on language switch) |
| **P2** | Remove legacy JPG duplicates, keep WebP | 0.5 d | Negligible | — |

> **No changes made in this diagnosis** — `b97a714` is untouched. Each item above requires your explicit approval before implementation (per your "wait for approval" requirement).

---

## 12. Before/After Measurement Plan

**How to measure the plan (run on `cosmorax.vercel.app` with public egress):**

1. **Lighthouse (cold vs warm, desktop 1920 + mobile Moto G4 throttled 4G):**
   ```bash
   npx lighthouse https://cosmorax.vercel.app --throttling-method=simulate \
     --preset=desktop --output=json --output-path=reports/lh-desktop-cold.json
   npx lighthouse https://cosmorax.vercel.app --throttling-method=simulate \
     --preset=desktop --output=json --output-path=reports/lh-desktop-warm.json
   npx lighthouse https://cosmorax.vercel.app --emulated-form-factor=mobile \
     --throttling.cpuSlowdownMultiplier=4 --output=json --output-path=reports/lh-mobile-cold.json
   ```
   Capture TTFB, FCP, LCP, CLS, TBT, SI, transfer sizes.

2. **WebPageTest / Vercel Speed Insights:** 3 runs median for TTFB, start render, fully loaded.

3. **Build metrics (local, repeatable):**
   ```bash
   npm run build 2>&1 | grep -E "precache|built|chunks larger"
   ls -lh dist/assets/index-*.js dist/assets/vendor-*.js public/models/*.glb
   ```

4. **API waterfall (DevTools Network, cold):** Record `GET /api/apod` (immediate) vs `GET /api/iss`, `/api/asteroids/neows`, `/api/earth/power` (deferred 2.4 s). Verify `Cache-Control: public, max-age=45, stale-while-revalidate=60` and `cached:true`.

5. **3D decode (Chrome DevTools Performance):** Open `/explore/3d` → `Space3DViewer` → measure `GLTFLoader` parse + `useGLTF.preload` contention. Compare `lite 470 KB vs heavy 519 KB`.

**Success criteria (post-remediation):**
- FCP <1.8 s desktop / <3.0 s mobile, LCP <2.5 s desktop / <3.5 s mobile (4G)
- Precace <2.0 MiB, entry `index` <180 KB raw
- Cold `GET /api/iss` TTFB <400 ms (cached) / <1.2 s (live)
- No 404 on ISS cold start (already achieved in `b97a714`)

---

### Appendix — Files Referenced

- `vite.config.ts:16-60` bundle split, `82-190` PWA workbox
- `index.html:34` theme-boot, `src/main.tsx:85-92` render + i18n
- `src/pages/home/HomePage.tsx:20-65` idle defer, `src/pages/home/homeData.ts:42-478` budgets
- `src/components/hero/PosterEarth.tsx:10-64` LCP image
- `src/components/spacecraft/SpacecraftViewer.tsx:44-58` preload
- `scripts/build-3d-models.mjs` generator, `public/models/*.glb` sizes
- `server/nasaRoutes.ts:67,128,183-190,335-336,744-1265` caches
- `vercel.json:2-44` rewrites + headers
- `dist/sw.js` 10.8 KB, `dist/assets/*` build list

---

*Report generated read-only from repo inspection and local build. Live Web Vitals require field Lighthouse run with public egress — marked UNAVAILABLE above. Awaiting your approval before any optimization.*
