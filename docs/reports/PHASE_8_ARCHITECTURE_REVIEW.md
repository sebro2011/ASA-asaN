# COSMORA — Phase 8 Architecture Review & Strategic Design

**Date:** 2026-11-26  
**Baseline Audited:** `ecd9f720ee606f471c627018ede872c7c307186a` on `arena/0aa823f7-asa-asan`  
**Mode:** Read-only architecture audit & technical planning (zero application source changes).

---

## 1. Codebase Empirical Snapshot (Measured at `ecd9f72`)

| Dimension | Measured Value | Architectural Implication |
| --- | --- | --- |
| Frontend source (`src/`) | `315` files · `97,330` LOC (`257` `.ts`/`.tsx`, `37` `.js`/`.jsx`) | Strong TypeScript core (`0` explicit `any`), but 37 legacy `.js`/`.jsx` files include several 1,200–2,148-line UI monoliths |
| Backend source (`server/` + `server.ts`) | `62` files · `21,496` LOC (`40` `.ts`, `22` `.js`) | Well-modularized route families, but `novaChat.js` (`1,523` LOC), `earthIntelligence.ts` (`1,403` LOC), and `nasaRoutes.ts` (`1,365` LOC) concentrate complex logic |
| Database schema (`supabase/`) | `11` SQL files · `50/50` RLS-enabled tables · `1` storage bucket (`knowledge`) | Mature RLS design; lacks an isolated non-production staging instance |
| Automated tests (`scripts/`) | `112` test scripts · `55` serial `npm test` stages (`~271 s`) | Exceptional unit/jsdom/security coverage; zero real-browser Playwright/axe-core E2E automation and long serial run time |
| Production build (`dist/` + `api/index.js`) | `11 MB` `dist/` (`7.0 MB` `dist/assets/`) · `1.1 MB` `api/index.js` · `7.79 MiB` SW precache (`160` entries) | Heavy initial CSS (`359 KB`), eager JS (`368 KB`), large 3D/AR/chart chunks, and `18` redundant `.woff` fonts in SW precache |
| 3D / AR static media (`public/`) | `996 KB` `public/models/` (GLB/USDZ) · `1.4 MB` `public/textures/` | Reasonably sized models/textures excluded from SW precache (`0` GLB/USDZ precached) |
| Trilingual i18n (`src/i18n/`) | `1,809` keys per locale (`en` static; `si` `183 KB` & `ta` `213 KB` lazy) | Clean lazy loading for non-English locales; 3 small residual English strings (`HIST-4`) plus `HIST-2`/`HIST-3` |

---

## 2. Thirteen-Domain Architecture Audit

### 2.1 Frontend Architecture
- **Strengths:** Clean dual-mode routing (`src/App.tsx` lazy-loads 16 major surfaces while keeping `HomeSurface` fast), React 19 + Vite 8.3.8 + Tailwind 4, strict `0` explicit-`any` TypeScript budget, and unified `AppShell`/`TopBar`/`Sidebar`/`MobileBar`.
- **Bottlenecks & Technical Debt:**
  1. `src/workspace/chat/ChatSurface.tsx:79` **statically imports** `ForgeSurface` (`1,688` LOC), inflating `ChatSurface-*.js` to **`319 KB`** (`88.1 KB` gzip) even for users who never enter Hypothesis Forge.
  2. Monolithic components exceed maintainability thresholds: `TrendDetective.tsx` (`2,302` LOC), `climateStatistics.ts` (`2,246` LOC), `ISSTracker.jsx` (`2,148` LOC), `ForgeSurface.tsx` (`1,688` LOC), `ARStarMap.jsx` (`1,678` LOC), `AsteroidRadar.jsx` (`1,327` LOC), `EarthIntelligenceLab.jsx` (`1,309` LOC), `CelestialLab3D.jsx` (`1,201` LOC), `ChatSurface.tsx` (`1,163` LOC).
  3. Global CSS (`dist/assets/index-*.css`) ships as a single **`359 KB`** (`68.6 KB` gzip) eager stylesheet because `workspace.css` (`2,548` LOC) and `hypothesis-forge.css` (`1,914` LOC) are loaded globally rather than scoped to lazy surfaces.
  4. `37` `.js`/`.jsx` files in `src/` remain outside TypeScript checking.

### 2.2 Backend API Architecture
- **Strengths:** Single Express 4.21 app (`server.ts`) shared across standalone Node (`startServer()`) and Vercel serverless (`server/vercelEntry.ts` → `api/index.js` `1.1 MB`); structured request correlation IDs (`X-Request-Id`); typed JSON 404/5xx error envelopes; `NEVER_CACHE_PATHS` middleware + `res.send` guard; bounded in-memory rate limiters (`server/requestRateLimit.ts`); Guardian circuit breakers & audit log (`server/guardian/`).
- **Bottlenecks & Technical Debt:**
  1. Per-process in-memory rate limiters reset on Vercel serverless cold starts; Guardian fleet storage provides distributed coordination only where backed by Supabase.
  2. `server/nasaRoutes.ts` (`1,365` LOC), `server/earthIntelligence.ts` (`1,403` LOC), and `server/novaChat.js` (`1,523` LOC) blend routing, upstream transport, caching, and response shaping.
  3. `server/life/` SQLite state is local-first (`node:sqlite` experimental warning on startup) and non-persistent on ephemeral serverless functions (correctly guarded as loopback/Supabase-owner scoped).

### 2.3 NASA API Integrations
- **Working Inventory (Preserved 100%):** `/api/apod`, `/api/apod-range`, `/api/asteroids/neows`, `/api/epic`, `/api/exoplanets`, `/api/iss`, `/api/solar-weather` (DONKI), `/api/satellites`, `/api/mars/*`, `/api/nasa-archive`, `/api/missions/grounded-search`, `/api/earth/power`, `/api/earth/gibs*`, `/api/earth/firms*`, `/api/forge/*` scientific connectors.
- **Architectural Gaps:**
  1. Provenance fields (`source`, `dataset`, `retrievalUtc`, `cached`, `units`, `uncertainty`) are strong in Earth Lab and Home cards (`withLastKnown`), but envelope field names vary across routes (`/api/apod`, `/api/iss`, `/api/solar-weather`, `/api/earth/power`, `/api/forge/*`).
  2. Upstream retries, stale-while-error TTLs, and Guardian circuit-breaker metrics are not yet surfaced uniformly in a shared `ProvenanceBadge` contract across every science module.

### 2.4 AI Provider Architecture
- **Verified Working Priority Chain (DO NOT ALTER):**
  1. **Arena** (`ARENA_API_KEY`, default `arena_smart.aria`)
  2. **OpenRouter** (`OPENROUTER_API_KEY`, default `openrouter/free` + thinking tiers)
  3. **Gemini** (`GEMINI_API_KEY`, `DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'` with fallback ladder `['gemini-flash-latest', 'gemini-2.5-pro', 'gemini-2.5-flash-lite', 'gemini-2.5-flash']`)
  4. **Optional Local Loopback Runtime** (`server/novaLocalInference.js`: `ollama` / `openai-compatible` / `llama-cpp` strictly bound to `127.0.0.0/8` or `::1`)
  5. **Bundled Zero-Dependency Offline Engine** (`src/utils/spaceLocalAiEngine.js`)
- **Timing & Safety Invariants:** `15 s` per hop, `25 s` total automatic chain budget inside Vercel `30 s` `maxDuration`, reserving budget for local fallback; strict payload caps (`24 KB` request, `12` messages, `5` evidence items / `8 KB`).
- **Gaps:** `server/novaChat.js` is `1,523` lines of untyped `.js`; `fallbackChain` telemetry is returned by the API but can be presented more transparently and concisely in Chat UI across `en`/`si`/`ta`.

### 2.5 NOVA Local Fallback Architecture
- **Currently Working:** `server/novaLocalInference.js` enforces strict loopback SSRF protection (`isLoopbackModelEndpoint`, no credentials/query/redirects) and `LOCAL_ONLY` model fabric; `src/utils/spaceLocalAiEngine.js` (`510` LOC) provides zero-latency deterministic astronomy knowledge with Sinhala/Tamil/Singlish/Tanglish detection (`detectLanguage`).
- **Gaps:** The bundled offline engine currently matches static keyword buckets without inspecting live/cached COSMORA NASA evidence payloads passed in `validated.evidence`, and lacks structured source attribution + explicit uncertainty disclaimers when a user asks about real-time telemetry (e.g., today's ISS position or active solar storms) while offline.

### 2.6 Supabase Security & Data Architecture
- **Strengths:** `50/50` tables across `11` SQL files enable Row Level Security (`workspace`, `life_*`, `guardian_*`, `cosmovision_*`, `community_*`), `knowledge` Storage bucket enforces per-user prefix ACLs and MIME/size limits, and browser code never touches `SUPABASE_SERVICE_ROLE_KEY` (`audit:env` + `test:workspace-security`).
- **Gaps:** Only a single production Supabase project exists (`0` database branches); Vercel `preview` environment currently points to production Supabase, preventing safe staging Auth/DB/Storage integration testing (`RB-1`).

### 2.7 Three.js / WebGL / 3D Rendering Architecture
- **Strengths:** Adaptive 4-tier GPU classification engine (`src/three/quality.ts`: `tier-0` Eco Poster → `tier-1` Mobile/Lite → `tier-2` Standard Desktop → `tier-3` Ultra Cinematic), constrained/software GPU regex detection, `PosterEarth` / `LightweightEarthFallback` graceful fallbacks, `0` GLB/USDZ in SW precache.
- **Bottlenecks:**
  1. Largest JS bundles belong to 3D: `three.module` (`700 KB`), `Space3DViewer` (`285 KB`), `react-three-fiber` (`173 KB`).
  2. `stats-gl` bundles a nested `three@0.170.0` alongside root `three@0.183.x`, emitting `THREE.WARNING: Multiple instances of Three.js being imported` in Node/tsx scripts (deduped in Vite bundle via alias, not in Node test runs).
  3. No dynamic runtime frame-pacing governor (automatically stepping down DPR/postprocessing if sustained FPS drops below threshold on thermally throttled mid-range phones) and incomplete standardized `webglcontextlost` / `webglcontextrestored` recovery banners across all 3D views.

### 2.8 WebXR / AR Architecture
- **Working Inventory:** `@google/model-viewer` (`416 KB` lazy chunk) in `ArModelViewer.jsx` supporting WebXR `immersive-ar`, Scene Viewer (Android), and USDZ Quick Look (iOS); `ARStarMap.jsx` (`1,678` LOC) using `getUserMedia` camera feed + device orientation overlay.
- **Gaps:**
  1. **Critical Edge Policy Mismatch (`P72-2`):** `vercel.json` and `server/securityHeaders.ts:27` allow `camera=(self)` on `/`, `/explore`, `/explore/home`, `/explore/3d`, but **omit `/explore/ar`**. Deep-linking directly to `/explore/ar` in production would deny camera access.
  2. `ARStarMap.jsx` (`1,678` LOC) is untyped `.jsx` and requires real physical-device verification on Android Chrome & iOS Safari.

### 2.9 PWA / Offline / Caching Architecture
- **Strengths:** Clean `public/manifest.json`, external `/registerSW.js` (keeping CSP script-src free of `'unsafe-inline'`), strict Workbox `NetworkOnly` guard above all caching rules for private/auth/AI/live-hotspot routes, `navigateFallbackDenylist: [/^\/api\//]`, and `21`-day GIBS tile `CacheFirst`.
- **Gaps (`P72-3`):**
  1. **Precache Bloat:** `160` precached entries totaling **`7.79 MiB`**, including **`18` legacy `.woff` files** alongside `23` modern `.woff2` files (`noto-sans-sinhala`, `noto-sans-tamil`, `jetbrains-mono`) plus eager `si`/`ta` assets that penalize first-visit mobile install time.
  2. **Duplicate SW Registration:** `vite-plugin-pwa` (`injectRegister: 'script'`) emits `/registerSW.js` while `src/main.tsx:78-94` also calls `navigator.serviceWorker.register('/sw.js')`.
  3. **Disruptive Silent Update Reload:** `src/main.tsx:72-76` reloads the page unconditionally on `controllerchange` when a prior controller existed, risking loss of unsaved Hypothesis Forge hypotheses, Earth Lab comparisons, or NOVA Chat drafts.

### 2.10 Accessibility Architecture
- **Strengths:** Verified WCAG 2.1 AA contrast tokens across Science, Dark Workspace, and Light Workspace palettes (`test:contrast`), centralized focus-trap utility (`test:focus-trap`), icon-button accessible-name scanner (`test:a11y`), and Phase 7.1 remediations (`QA7-1`, `QA7-2`, `QA7-6`, `QA7-P1`).
- **Gaps:** `HIST-1` (sync `#page-top` focus race), `HIST-2` (English `Sparkline.tsx` labels), `HIST-3` (hardcoded `"Breadcrumb"` landmark), `ChartFrame.tsx:120` `minWidth={280}` watch item at `400%` zoom (`320px`), and zero automated real-browser axe-core checks in CI.

### 2.11 Trilingual Internationalization Architecture
- **Strengths:** Exact `1,809`-key parity across `en`/`si`/`ta`, dynamic lazy loading for `si`/`ta` bundles, native-script validation tests, and localized `document.title` (`QA7-5`).
- **Gaps:** 3 residual English values (`HIST-4`: `wsFieldSeeing` in `si`/`ta`, `sfUrl` in `ta`), hardcoded English chart/breadcrumb strings (`HIST-2`/`HIST-3`), and unverified visual typography/truncation in real browsers for long Sinhala/Tamil strings.

### 2.12 Security, Privacy & Observability Architecture
- **Strengths:** Production CSP drops `'unsafe-inline'` in `script-src`; `0` browser-exposed secrets across `49` documented env vars; strict `Cache-Control: no-store` on `/api/gemini-live-token`, `/api/workspace/config`, and `/api/guardian/*`; loopback-only local AI SSRF guard; structured JSON logger with correlation IDs (`server/observability.ts`) and sensitive-field redaction.
- **Gaps:**
  1. **Edge CSP Drift (`P72-1`):** `vercel.json` does not set `Content-Security-Policy` on CDN-served static HTML routes (`/` and SPA rewrites); Express only serves `/api/*` on Vercel.
  2. **Permissions-Policy Drift (`P72-2`):** `/explore/ar` omitted from `camera=(self)` allowlist.
  3. **Voice Search vs. Policy Clarity:** `VoiceSearchInput.tsx` and `useVoiceNavigation.js` reference `SpeechRecognition` while `Permissions-Policy` globally sets `microphone=()` — architecture must either cleanly keep voice disabled/hidden when policy blocks microphone or explicitly document the intentional policy posture without silent failure.

### 2.13 Build, Bundle & Runtime Performance Architecture
- **Measured Top Built Assets (`dist/assets/`):**
  - `three.module`: `700 KB` (lazy with 3D)
  - `model-viewer`: `416 KB` (lazy with AR)
  - `BarChart` (Recharts): `380 KB` (lazy with charts)
  - `index-*.js` (eager entry): `368 KB`
  - `index-*.css` (eager global CSS): `359 KB`
  - `ChatSurface`: `319 KB` (inflated by static `ForgeSurface` import)
  - `Space3DViewer`: `285 KB`
  - `ExploreApp`: `275 KB`
  - `EarthIntelligenceLab`: `265 KB`
  - `vendor-react`: `214 KB` · `vendor-supabase`: `212 KB` · `ta`: `213 KB` · `si`: `183 KB` · `react-three-fiber`: `173 KB` · `vendor-highlight`: `167 KB`
- **Build & Test Bottleneck:** `npm test` runs `55` stages serially in `~271 s`; splitting into parallelizable test tiers (fast unit, DOM, security/SQL, build/E2E) will cut developer feedback loops dramatically without reducing coverage.

---

## 3. B4 — Tiered Performance Strategy (Preserving 3D & Interactive Quality)

Phase 8 optimizes performance by **right-sizing payloads and GPU workloads per device class**, never by stripping or downgrading COSMORA's 3D space experiences for capable hardware.

| Dimension | Desktop (`tier-2` / `tier-3`) | Mid-Range Mobile (`tier-1`) | Low-End / Constrained Devices (`tier-0` / `Save-Data`) |
| --- | --- | --- | --- |
| **JS / CSS Loading** | Lazy-split `ForgeSurface` out of `ChatSurface`; split route CSS (`workspace.css`, `hypothesis-forge.css`) out of eager `index.css`; keep `index.js` ≤ `280 KB` raw (`≤ 90 KB` gzip) | Same split bundles + prioritize `woff2`-only fonts; defer non-critical telemetry tiles below the fold | Same split bundles + zero 3D/AR/Recharts JS fetched unless explicitly opened by user |
| **PWA Precache** | Drop `18` `.woff` files (`woff2`-only); keep precache ≤ `4.5 MiB` (down from `7.79 MiB`) | Critical impact: cuts initial mobile SW install payload by `> 40%` while preserving offline shell | Respects `navigator.connection.saveData`; avoids background prefetch of textures/models |
| **3D / WebGL Fidelity** | **Full 3D preserved:** High-res Earth/Mars/Exoplanet shaders, clouds, atmosphere, subtle bloom (`tier-3` full cinematic, `tier-2` balanced DPR `[1, 1.5]`, no MSAA) | **Full interactive 3D preserved:** `tier-1` WebGL with DPR `[1, 1.25]`, capped geometry segments, shadows & postprocessing off, `1024px` max textures, **adaptive FPS governor** stepping down DPR if rolling 3 s FPS `< 35` | **Graceful 2D/Eco continuity:** `PosterEarth` / `LightweightEarthFallback` (`tier-0`), zero WebGL context allocation unless user explicitly overrides to "Balanced" in Settings |
| **Memory & Lifecycle** | Strict `geometry/material/texture.dispose()` on unmount; pause `requestAnimationFrame` when `document.hidden` | Same disposal + explicit `webglcontextlost` recovery UI + single active WebGL canvas invariant (never two live canvases simultaneously) | Zero GPU buffer retention; lightweight SVG/CSS visualizations |
| **Liquid Glass GPU Cost** | Full 3-tier blur (`10px`/`16px`/`22px`) + specular rims; zero nested `backdrop-filter` | Existing `@media (max-width: 768px)` reduced blur + zero nested blur + `will-change` hygiene | `@media (prefers-reduced-transparency: reduce)` & Eco mode switch surfaces to crisp translucent-free solid tokens |

---

## 4. B5 — AI & NOVA Architecture Strategy (Zero Paid Dependencies, Provider Priority Unchanged)

### Strict Separation: Currently Working vs. Planned in Phase 8

| Capability | Status Today (`ecd9f72`) | Planned in Phase 8 (Subphase 8E) |
| --- | --- | --- |
| Provider routing priority | **Working:** `Arena → OpenRouter → Gemini → Optional Local Loopback → Bundled Offline` (`server/novaChat.js:1414`) | **Unchanged — invariant preserved by automated tests** |
| Per-hop & total timeout budgets | **Working:** `15 s` hop / `25 s` total chain inside Vercel `30 s` limit | **Preserved** + per-hop latency/status telemetry surfaced cleanly in UI diagnostics |
| Optional local LLM runtime | **Working:** `ollama` / `openai-compatible` / `llama-cpp` strictly loopback-only (`server/novaLocalInference.js`) | Add hardware-aware context/VRAM advisory banner (`NOVA_GPU_VRAM_GB` / `NOVA_RESOURCE_PROFILE`) and graceful timeout explanation without auto-probing |
| Bundled zero-dependency offline engine | **Working:** `spaceLocalAiEngine.js` (`510` LOC), trilingual EN/SI/TA keyword knowledge base | **Upgrade:** Consume `validated.evidence` (cached NASA APOD/ISS/NeoWs/POWER/Forge records), attach structured source/timestamp citations, and explicitly distinguish static astrophysics reference vs. unavailable live telemetry |
| Honest provider & fallback status | **Working (API):** Response carries `provider`, `model`, `fallback`, `fallbackChain` | **Upgrade (UI):** Localized EN/SI/TA status pill explaining *which* engine answered (`Online`, `Local Runtime`, or `Offline Reference`) and *why* fallback occurred (without leaking raw upstream URLs/headers) |
| Safe response & Markdown handling | **Working:** `react-markdown` + `sanitizeUntrusted`, zero `dangerouslySetInnerHTML` | **Upgrade:** Explicit URL-scheme allowlist (`https:`, `http:`, `mailto:` only), code-block byte caps, and regression tests for prompt-injection / Markdown link spoofing |
| Context & privacy guardrails | **Working:** `12`-message / `20 KB` cap, `8 KB` evidence cap, zero keys sent to browser, `no-store` headers | **Upgrade:** Deterministic client/server rolling context-window compaction (preserving pinned scientific evidence over stale small talk) and clear privacy indicator when switching between Offline, Local Loopback, and Cloud providers |

---

## 5. B6 — Scientific Integrity & Research Guardrails

Every Phase 8 change touching NASA telemetry, Earth Intelligence Lab, or Hypothesis Forge must obey seven non-negotiable invariants:

1. **Zero fabricated or simulated scientific measurements.** When an upstream NASA/NOAA/ESA endpoint is unreachable or unconfigured, the UI must display either an explicitly labeled cached snapshot (with original UTC retrieval timestamp) or an honest unavailable state — never synthetic numbers, interpolated placeholders presented as observations, or silent `0` coercions (`HIST-5`).
2. **Unified Provenance Envelope.** Standardize optional metadata across science responses (`source`, `dataset`, `retrievalUtc`, `timeRange`, `units`, `sampleSize`, `status: 'live' | 'cached' | 'unavailable'`, `citationUrl`) so every card, chart, and export displays identical provenance clarity.
3. **Explicit Units & UTC Timestamps.** Every numeric metric (temperature `°C`/`K`, irradiance `kWh/m²/day`, precipitation `mm/day`, asteroid miss distance `km`/`LD`, ISS altitude `km`, orbital velocity `km/s`) must carry explicit units and ISO-8601 UTC timestamps.
4. **Transparent & Reproducible Statistics.** Preserve 100% of verified non-parametric math in `src/lib/earth/climateStatistics.ts` (Theil–Sen slope, Mann–Kendall + Yue–Pilon pre-whitened trend test, Pettitt change-point, bootstrap CIs). Any modularization in Phase 8F must produce bit-for-bit identical outputs on `npm run verify:stats` and `npm run test:method-consistency`.
5. **Calibrated Uncertainty & Null-Result Honesty.** Every Hypothesis Forge verdict and Earth Lab trend must display sample size (`n`), confidence/uncertainty bounds, p-values or strength thresholds, and explicit "insufficient evidence / inconclusive" states when data is sparse or noisy.
6. **Reproducible Export Bundles.** Phase 8F adds deterministic JSON/CSV/Markdown research exports carrying query parameters, dataset version/provenance, retrieval timestamps, method parameters, and a SHA-256 content hash for auditability.
7. **Independent Validation Gate.** Every statistical or scientific-connector PR must pass `test:stats`, `test:method-consistency`, `verify:stats`, `test:earth*`, `test:forge`, and `verify:explore` (`science sources: unchanged` unless explicitly authorized and re-calibrated).

---

## 6. B7 — Liquid Glass Design Direction (Evolution, Not Redesign)

COSMORA already has a strong centralized Liquid Glass engine (`src/styles/liquid-glass.css`, Phase 2) with 3 disciplined blur tiers (`10px`/`16px`/`22px`), `-webkit-backdrop-filter` Safari parity, nested-blur prevention, semantic z-index layers (`40`–`80`), and accessibility media queries (`prefers-reduced-transparency`, `prefers-contrast`, `prefers-reduced-motion`, `forced-colors`).

Phase 8 **preserves COSMORA's visual identity** (no unsolicited rebrand, palette overhaul, or layout rewrite) and focuses strictly on **consistency and craftsmanship**:

1. **Token Consolidation:** Replace remaining ad-hoc `rgba(...)` / `backdrop-filter` declarations in `workspace.css` (`2,548` LOC), `hypothesis-forge.css` (`1,914` LOC), and legacy `.jsx` Explore cards with `--lg-*` semantic tokens (`--lg-bg-panel`, `--lg-bg-elevated`, `--lg-border`, `--lg-specular-rim`).
2. **Surface Parity Across All 7 Surface Types:** Explore (Deep Space dark), Workspace (adaptive Light/Dark), NOVA Chat (composer + message cards + provider chips), Hypothesis Forge (workbench + evidence tables), Earth Intelligence Lab (glass stat tiles + high-contrast chart frames), Modals/Drawers/Command Palette (consistent `--lg-z-*` stacking + backdrop scrim), and Mobile Navigation (safe-area-aware floating glass bar with reduced mobile blur).
3. **Readability-First Glass:** Enforce AA text contrast (`≥ 4.5:1` normal text, `≥ 3:1` UI/large text) over every glass surface in both Light and Dark themes, including over bright APOD imagery or 3D Earth limbs via protective gradient scrims.
4. **Zero Compositor Regressions:** Maintain strict single-layer backdrop blur (automated CSS check confirming no nested blurred containers) and crisp opaque fallbacks under `prefers-reduced-transparency: reduce` and `forced-colors: active`.
