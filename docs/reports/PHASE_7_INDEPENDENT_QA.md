# COSMORA — Phase 7 Independent Quality Assurance Report

- **Date:** 2026-11-26
- **Audit Mode:** Strict Read-Only Independent Adversarial Code Audit & Regression Verification
- **Branch:** `arena/0aa823f7-asa-asan`
- **Audited HEAD:** `1bc1051` (`1bc10517b954c52f71c34b31d267ebfdfc83744e`)
- **Parent Baseline:** `9e47114` (`9e471148044d00571642a0f67db9726848f21727`)
- **Phase 7 Diff Verified:** 31 files changed, `+994 / -68` lines
- **Verdict:** **`CONDITIONAL PASS`** *(0 CRITICAL, 0 HIGH, 1 MEDIUM, 5 LOW, 2 INFO; 54/54 local regression stages PASS; 9 real-world/staging checks BLOCKED or NOT MEASURED)*

---

## 1. Executive Summary & Verdict Rationale

An independent, read-only adversarial audit of COSMORA Phase 7 (`1bc1051`) verified all Git preflight invariants, inspected every changed line across `9e47114..1bc1051`, executed custom in-memory runtime stress tests for `QA6-1`, `P7-4`, `P7-6`, `P7-7`, and full trilingual i18n (`1,805` keys per locale), and re-ran all 54 regression stages plus production build, PWA, bundle, diagnostics, statistics, Explore, and environment checks.

- **Zero Critical or High Defects:** No security vulnerabilities, no XSS/DOM-injection sinks, no scientific or statistical regressions, and no failing tests were found.
- **Why `CONDITIONAL PASS` (Not Unconditional `PASS`):**
  1. Six non-critical confirmed findings were identified through adversarial inspection and live jsdom reproduction (`1 MEDIUM`: `QA7-1`; `5 LOW`: `QA7-2`–`QA7-6`), most notably premature/stale live-region announcements on existing threads in `ChatSurface` (`QA7-1`) and missing `aria-invalid`/`aria-describedby` plus English error copy on `LocationComparison` (`QA7-2`).
  2. Nine real-world checks (hosted Vercel Preview, isolated Supabase Auth/DB/Storage, live NASA/AI APIs, physical-device AR/PWA, real screen-reader traversal, 200%–400% zoom, and live browser Cache Storage inspection) remain `BLOCKED` or `NOT MEASURED` in this headless sandbox.

---

## 2. Git Preflight Verification

| Check | Expected | Independently Verified Result | Status |
| :--- | :--- | :--- | :---: |
| Branch | `arena/0aa823f7-asa-asan` | `arena/0aa823f7-asa-asan` | PASS |
| Exact HEAD | `1bc1051` | `1bc10517b954c52f71c34b31d267ebfdfc83744e` | PASS |
| Parent Commit | `9e47114` | `9e47114` (`docs(qa): Phase 6 independent QA...`) | PASS |
| Diff Scope (`9e47114..1bc1051`) | 31 files, ~`+994 / -68` | Exact match: `31 files changed, 994 insertions(+), 68 deletions(-)` | PASS |
| Pre-Audit Working Tree | Clean + untouched `dev-dist/` | `?? dev-dist/` only (`Nov 27 10:26`, 3 files untouched) | PASS |
| Phase 6 & Phase 7 Reports | Present & intact | All 9 Phase 6 reports + all 6 Phase 7 reports present & unmodified | PASS |

---

## 3. Item-by-Item Technical Audit

### 3.1 `QA6-1` — ErrorBoundary & Observability Correlation ID (`PASS`)
- **Files Inspected:** `src/lib/observability.ts`, `src/ui/ErrorBoundary.tsx`.
- **Verification:** Executed a 5-scenario live jsdom stress test covering:
  1. **Single crash:** `fallbackRender` ID, `onError` callback ID, and `getRecentClientEvents()[0].id` matched 1:1 (`err-*`).
  2. **Multiple independent crashes:** Two simultaneous `ErrorBoundary` instances (`IndepA`, `IndepB`) generated distinct IDs matching their respective ring-buffer events 1:1.
  3. **Repeated parent re-renders after crash:** Re-rendering the parent with the same `resetKey` caused **0** duplicate log entries and preserved the original `errorId`.
  4. **Retry after crash:** Calling `retry()` cleared `errorId`, incremented `retryCount`, and the subsequent crash minted a brand-new unique `err-*` ID matching the new ring-buffer entry.
  5. **Reset & remount:** Changing `resetKey` and unmounting/remounting cleared stale IDs and `retryCount`; subsequent crashes minted fresh unique IDs.
  6. **Input safety:** Whitespace-only caller IDs fall back to `generateErrorId()`; secret-like strings passed to `recordClientEvent(..., id)` are redacted via `redactClientText(id, 48)`.
- **Result:** **PASS** — clean resolution of Phase 6 `QA6-1` with zero regressions.

### 3.2 `QA6-2` — `/api/gemini-live-token` Workbox `NetworkOnly` (`PASS — Source & Build; Live Cache Storage NOT MEASURED`)
- **Files Inspected:** `vite.config.ts`, generated `dist/sw.js`, `server.ts`.
- **Verification:**
  - Confirmed `url.pathname === '/api/gemini-live-token'` is compiled into the very first `s.registerRoute(..., new s.NetworkOnly, "GET")` block inside `dist/sw.js`, ahead of all caching strategies (`earth-intelligence-api`, `gibs-imagery-tiles`, `nasa-mission-telemetry`, `nasa-imagery-assets`, Google Fonts).
  - Other API routes retain their intended caching/exclusion policies (`test:security-performance` 8/8 PASS, `check:pwa` PASS).
  - **Advisory Note (`QA7-P2`):** `server.ts:165` still lists `'/api/gemini-live-token'` in `CACHEABLE_GET` (pre-existing; no route handler is currently mounted, so requests 404). If that endpoint is implemented later, remove it from `CACHEABLE_GET` so HTTP/CDN caches match the Service Worker `NetworkOnly` policy.
  - **Real-browser Cache Storage inspection:** `NOT MEASURED` (headless sandbox).

### 3.3 `P7-1` — Explore Navigation, Focus & Reduced Motion (`PASS — Static/DOM; Browser Traversal NOT MEASURED`)
- **File Inspected:** `src/explore/ExploreApp.tsx`.
- **Verification:**
  - Confirmed `id="main-content"` is unique across `src/` (single `<main id="main-content" ref={mainRef} tabIndex={-1} className="flex-1 pb-28 outline-none lg:pb-0">`, targeted by `<a href="#main-content" className="skip-link">`).
  - Confirmed `previousTabRef` initializes to `activeTab` (no focus theft on initial page mount) and calls `mainRef.current?.focus({ preventScroll: true })` only on actual destination changes.
  - Confirmed `handleTabSwitch()` honors `reducedMotion` (`const scrollBehavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'`).
  - No focus trap or focus loop introduced; `dismissWelcome()` reuses `mainRef.current` without mutating DOM attributes.
  - **Historical Limitation (`HIST-1`):** When switching from `'home'` to a non-home tab, `document.getElementById('page-top')` is queried synchronously in `handleTabSwitch` before the new tab panel mounts (pre-existing behavior, not introduced by Phase 7).

### 3.4 `P7-2` — Localized Suspense Fallbacks (`PASS`)
- **Files Inspected:** `src/App.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts`.
- **Verification:**
  - Confirmed all 7 lazy-route fallbacks (`loadingExplore`, `loadingChat`, `loadingSearch`, `loadingSpaceNews`, `loadingSettings`, `loadingProfile`, `loadingModule`) resolve via `useTranslation()` across `en`, `si`, and `ta` with genuine Sinhala and Tamil strings.
  - Confirmed `SurfaceLoading` renders `role="status" aria-live="polite"`.
  - No hardcoded English bypass remains in `src/App.tsx` Suspense fallbacks. (Note: on cold boot before lazy `si`/`ta` locale chunks finish downloading, i18next transiently falls back to English until the locale chunk resolves — standard lazy-locale behavior.)

### 3.5 `P7-3` — Workspace Shell (`CONDITIONAL PASS — 1 LOW Finding: QA7-5`)
- **Files Inspected:** `src/app/TopBar.tsx`, `src/app/AppShell.tsx`.
- **Verification:**
  - Confirmed hardcoded `"Astronomy workspace"` is removed from `TopBar.tsx:91` and replaced with `{t('wsHomeEyebrow')}` (resolving cleanly in `en`, `si`, and `ta`).
  - Confirmed semantic `<nav aria-label="Breadcrumb">` and `aria-current="page"` are preserved (`test:design` / `test-phase3-ui.mjs` PASS; see `HIST-3` regarding intentionally English `aria-label="Breadcrumb"`).
  - Confirmed `AppShell.tsx:28` resolves Explore labels using `entry.labels[lang] || entry.labels.en` and displays `t('hfTitle')` on `/forge`.
  - **Confirmed Finding (`QA7-5`, LOW):** Changing `route.name === 'home'` to `route.name === 'workspace'` on `AppShell.tsx:110` activated the previously unreachable hardcoded English document title `'COSMORA — AI workspace'` on `/workspace` for Sinhala and Tamil users.

### 3.6 `P7-4` — Hypothesis Forge Deep Links (`/forge`) (`CONDITIONAL PASS — 1 LOW Finding: QA7-4`)
- **Files Inspected:** `src/app/router.tsx`, `src/app/AppShell.tsx`, `src/app/CommandPalette.tsx`, `src/workspace/chat/ChatSurface.tsx`, `src/workspace/home/HomeSurface.tsx`, `vercel.json`, `server.ts`.
- **Verification:**
  - Live `RouterProvider` + jsdom test verified: direct load on `/forge`, `parseRoute('/forge')` -> `{ name: 'chat', mode: 'forge', path: '/forge' }`, `/forge/extra` -> `notFound`, `routeHref('chat', { mode: 'forge' }) === '/forge'`, browser Back/Forward `popstate` transitions between `/chat/conv-1` and `/forge`, and zero duplicate `history.pushState` entries on repeated `navigate('/forge')`.
  - Verified zero URL synchronization loops (`setMode` converges idempotently with `route.mode`).
  - Verified both `vercel.json` (`/(.*) -> /index.html`) and `server.ts` (`app.get('*') -> dist/index.html`) support direct refresh on `/forge`.
  - Verified direct links exist on `HomeSurface.tsx:351` (`<Link to="/forge">`) and `CommandPalette.tsx:74` (`id: 'nav:forge'`), while keeping `.nova-quick-card` count at 4 and keeping all `/chat` and `/chat/:id` routes working.
  - **Confirmed Finding (`QA7-4`, LOW):** Opening Hypothesis Forge from an active thread `/chat/:id` navigates to `/forge`, clearing `route.id` (`conversationId` becomes `null`); clicking "Back to Chat" (`exitForge()`) therefore always navigates to `/chat` instead of returning to `/chat/:id`.

### 3.7 `P7-5` — Earth Lab & Chart Accessibility (`CONDITIONAL PASS — 2 LOW Findings: QA7-2, QA7-6`)
- **Files Inspected:** `src/ui/ChartFrame.tsx`, `src/pages/home/Sparkline.tsx`, `src/components/earth/TrendDetective.tsx`, `src/components/earth/LocationComparison.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts`.
- **Verification:**
  - `ChartFrame`: wraps Recharts plot in `role="img"` + descriptive `aria-label`, keeps `<details>` data table outside `role="img"` and localized via `t('hfDataTable')`, hides decorative `Table2` icon.
  - `Sparkline`: localizes insufficient-years empty state (`sparklineInsufficientYears`) and data table trigger (`hfDataTable`). (Pre-existing English caption/SVG `aria-label` noted under `HIST-2`.)
  - `TrendDetective`: localizes view-group `aria-label` (`earthClimateViewsLabel`) and hides decorative subtab icons (`aria-hidden="true"`).
  - `LocationComparison`: localizes all 8 custom coordinate controls/button strings, hides decorative `Plus` icon, adds `role="alert"` to `{inputErr}`.
  - Scientific data & calculations: **0 changes** (`verify:stats` PASS, `test:earth*` PASS, `test:charts` PASS).
  - **Confirmed Finding (`QA7-2`, LOW):** `LocationComparison.tsx:266` still sets `inputErr` to hardcoded English `'Enter valid coordinates: latitude −90…90, longitude −180…180.'`, and `customLat`/`customLon` inputs (`lines 389–408`) lack `aria-invalid` and `aria-describedby` linking them to `{inputErr}`.
  - **Confirmed Finding (`QA7-6`, LOW):** `ChartFrame.tsx:93` defaults the summary prefix to hardcoded English `'Chart'` when callers omit both `title` and `eyebrow` (verified at 6 call sites across `TrendDetective.tsx` and `MultiSourceResearchHub.tsx`).

### 3.8 `P7-6` — Hypothesis Forge Draft Persistence (`CONDITIONAL PASS — 1 LOW Finding: QA7-3`)
- **File Inspected:** `src/features/hypothesis-forge/ForgeSurface.tsx`.
- **Verification:** Executed a 7-scenario live jsdom test on `cosmora.forge.draft`:
  1. Empty storage -> empty textarea (`PASS`).
  2. Valid stored draft -> restored accurately (`PASS`).
  3. Malformed / HTML-like payload (`<img src=x onerror=alert(1)> {"bad":`) -> rendered purely as textarea `value` with **0** DOM injection (`PASS`).
  4. Storage unavailable (`sessionStorage` getter throws `SecurityError`) -> degrades cleanly to in-memory state without crashing (`PASS`).
  5. Fresh session restart (cleared `sessionStorage`) -> zero cross-session draft leakage (`PASS`).
  6. Draft update & clear -> persists non-empty input and removes key when cleared (`PASS`).
  7. Recoverable remount -> restores draft across unmount/remount (`PASS`).
  - Only the plain research question string is stored; no credentials or secrets touch `sessionStorage`.
  - Error, notice, and busy (`interpreting` / `running`) live regions are present (`QA7-P1` notes redundant explicit `aria-live` pairing for real-AT review).
  - **Confirmed Finding (`QA7-3`, LOW):** `readForgeDraft()` (`ForgeSurface.tsx:252-258`) does not clamp stored content to the textarea's `maxLength={1200}`; a 50,000-character value in `sessionStorage` was restored in full (`50000` chars) into React state and the textarea.

### 3.9 `P7-7` — NOVA Chat Accessibility (`CONDITIONAL PASS — 1 MEDIUM Finding: QA7-1`)
- **Files Inspected:** `src/workspace/chat/ChatSurface.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts`.
- **Verification:**
  - Verified localized strings distinguish `novaReplyLocalFallback` (local space knowledge engine) from `novaReplyArrived` with zero false external-search claims.
  - Verified pending thinking state has `role="status" aria-live="polite"` and loading card has `role="status" aria-live="polite"`.
  - Verified chat error handling continues to redact internals and never leaks credentials or stack traces (`test:nova-chat`, `test:workspace-chat` PASS).
  - **Confirmed Finding (`QA7-1`, MEDIUM):** Live jsdom mounting of pre-existing guest conversations proved:
    1. Mounting an existing thread (`conv-1`) ending in a prior local assistant reply immediately populated `.sr-only[role="status"][aria-live="polite"]` with `"NOVA replied using the local space knowledge engine."` even though no message was sent in the current session.
    2. Mounting an existing thread (`conv-2`) containing a historical error message rendered `<p role="alert">Old error msg</p>` immediately on load, triggering assertive alerts for historical errors instead of only newly failed requests.

### 3.10 `P7-8` — Telemetry & Missions Analytics (`PASS`)
- **Files Inspected:** `src/pages/home/SignalStrip.tsx`, `src/components/MissionsAnalytics.tsx`.
- **Verification:**
  - `SignalStrip.tsx:90,101`: decorative tile icon wrapped with `aria-hidden="true"`; failure text uses `role={failure ? 'alert' : undefined}` (healthy tiles carry no `role="alert"`).
  - `MissionsAnalytics.tsx:550,674,786`: all 3 Recharts visualizations (`AreaChart`, `BarChart`, `PieChart`) have `role="img"` and accurate trilingual (`en`/`si`/`ta`) `aria-label` strings that dynamically reflect active `durationUnit` (`years` vs. `days`).
  - Zero scientific datasets, historical launch metrics, or layout breakpoints were altered.

---

## 4. Internationalization Audit (`en` / `si` / `ta`)

Independently audited all loaded runtime resource bundles and all 27 raw locale files under `src/i18n/{en,si,ta}/`:

| Metric | English (`en`) | Sinhala (`si`) | Tamil (`ta`) | Status |
| :--- | :---: | :---: | :---: | :---: |
| Total Loaded Keys | `1,805` | `1,805` | `1,805` | PASS (100% parity) |
| Missing / Extra Keys vs. `en` | `0` / `0` | `0` / `0` | `0` / `0` | PASS |
| In-File Duplicate Keys (27 files) | `0` | `0` | `0` | PASS |
| Empty / Non-String Values | `0` | `0` | `0` | PASS |
| Corrupt UTF-8 (`\uFFFD`) | `0` | `0` | `0` | PASS |
| Placeholder / Interpolation Mismatches (`{{...}}` / `{...}`) | `0` | `0` | `0` | PASS |
| Phase 7 New Keys (19 keys) Native Script Verified | `19/19` | `19/19` (`\u0D80-\u0DFF`) | `19/19` (`\u0B80-\u0BFF`) | PASS |

- **Pre-Existing Historical Notes (`HIST-4`):** Two pre-existing keys are identical to English (`wsFieldSeeing="Seeing"` in `si`/`ta`; `sfUrl="YouTube URL"` in `ta`), and `earthLabBriefTitle` appears symmetrically in both `earthIntelligence.ts` and `interfaceCopy.ts` across all 3 locales. Neither was introduced by Phase 7.
- **Phase 7 Remaining Hardcoded English Strings:** Tracked in `QA7-2` (`LocationComparison` validation error), `QA7-5` (`AppShell` `/workspace` `document.title`), and `QA7-6` (`ChartFrame` `'Chart'` fallback).

---

## 5. Security & Privacy Review

Audited all 19 changed source/config files in `9e47114..1bc1051`:
- **XSS / DOM Injection:** Zero new `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, or `document.write` sinks introduced. Malformed/XSS-like content placed in `sessionStorage['cosmora.forge.draft']` rendered strictly as controlled textarea `value` with `0` injected DOM nodes.
- **URL & Navigation Safety:** `/forge` routing in `src/app/router.tsx` uses strict segment matching (`parts[0] === 'forge' && parts.length === 1`), rejecting extra segments as `notFound`; `normalisePath()` strips query/hash fragments before pathname comparison.
- **Browser Storage & Data Minimization:** `cosmora.forge.draft` uses `sessionStorage` (tab-scoped, cleared on tab close), stores only the user's research question draft (never credentials/tokens/PII), removes the key when cleared, and catches storage exceptions safely. Input length clamping is recommended (`QA7-3`).
- **Observability & Secrets:** Caller-supplied correlation IDs in `recordClientEvent` pass through `redactClientText(id, 48)`, preventing secret/JWT/email leakage even if misused; `npm run audit:env` confirmed `49` variables, `0` undocumented, and `0` secrets reachable from browser code.
- **Security Findings:** **0 CRITICAL, 0 HIGH, 0 MEDIUM** (1 LOW storage length-clamping hardening item: `QA7-3`).

---

## 6. Scientific Integrity Audit

Compared `9e47114..1bc1051` across all scientific, statistical, server, and data paths:
- `server/` (`nasaRoutes`, `earthIntelligence`, `forgeRoutes`, `marsPhotos`, `spaceNews`): **0 files modified.**
- `supabase/` (migrations & RLS): **0 files modified.**
- `src/data/`, `src/services/`, `src/utils/`: **0 files modified.**
- `src/lib/`: only `src/lib/observability.ts` modified (+5/-2 lines, correlation ID parameter). Zero statistical, climate, orbital, or astrophysical math files changed.
- Diffs in `MissionsAnalytics.tsx`, `TrendDetective.tsx`, `LocationComparison.tsx`, `Sparkline.tsx`, `SignalStrip.tsx`, and `ChartFrame.tsx` touched exclusively ARIA attributes, `aria-hidden="true"`, and i18n copy lookups — zero numeric constants, formulas, units, date windows, or provenance fields were altered.
- `npm run verify:stats` passed all invariants bit-identically (Mann-Kendall VIF >= 1, p-values in `(0, 1]`, seeded circular block bootstrap identical, 100.0% synthetic power, Pettitt step detection at 2005).
- **Result:** **PASS (100% Scientific Integrity Preserved).**

---

## 7. Independent Regression Test Results

All checks below were executed directly against HEAD `1bc1051` without modifying any tracked file (`git status --short` verified `?? dev-dist/` only after every batch):

| Check | Command | Actual Result | Historical Baseline Match |
| :--- | :--- | :---: | :---: |
| TypeScript check | `npm run lint` | **PASS** (exit 0) | Match |
| Phase 7 regression suite | `npm run test:phase7` | **PASS (11/11)** | Match (11/11) |
| Phase 6 regression suite | `npm run test:phase6` | **PASS (9/9)** | Match (9/9) |
| Production build (`build:api` + `vite build` + `check:pwa`) | `npm run build` | **PASS** (`3.02s`, `160` precached entries, SW `13.0 kB`, 0 inline scripts) | Match (160 entries) |
| PWA verification | `npm run check:pwa` | **PASS** (`160` precached entries) | Match |
| API bundle sync | `npm run check:bundle` | **PASS** (`api/index.js is in sync with server/`) | Match |
| Explore destination verification | `npm run verify:explore` | **PASS** (`15/15` rendered, `0` errors, `science sources: unchanged since HEAD`) | Match (15 destinations) |
| Climate statistics verification | `npm run verify:stats` | **PASS** (all invariants hold) | Match |
| Platform diagnostics | `npm run check:diagnostics` | **PASS (11/11)** | Match (11/11) |
| Environment audit | `npm run audit:env` | **PASS** (`49` variables, `0` undocumented, `0` browser secrets) | Match (49 / 0 / 0) |
| Full `npm test` suite (54 stages, 2 batches) | Batch 1 (28/28 incl. `test:docs-links`) + Batch 2 (26/26) | **PASS (54/54)** | Match (54/54) |
| Patch / whitespace hygiene | `git diff --check` | **PASS** (exit 0) | Match |

---

## 8. Real-World Testing Limitations

| Verification Item | Status | Reason |
| :--- | :---: | :--- |
| Hosted Vercel Preview deployment | **BLOCKED** | Vercel Preview protection/SSO & read-only audit rules prohibit deployment or SSO bypass (see `PHASE_6_STAGING_VERIFICATION.md`). |
| Isolated Supabase Auth / DB / Storage | **BLOCKED** | No isolated non-production staging Supabase instance configured; production DB mutation strictly prohibited. |
| Live external NASA APIs (APOD, NeoWs, Mars, POWER, GIBS, FIRMS) | **BLOCKED** | Sandbox outbound network restricted to package/GitHub registries; live upstream probes unavailable. |
| Live external AI providers (Arena, OpenRouter, Gemini) | **BLOCKED** | Paid API credits prohibited and provider keys unset in sandbox. |
| Physical Android / iOS AR (`<model-viewer>` / WebXR) | **NOT MEASURED** | Requires physical mobile hardware with ARCore / ARKit. |
| Real-browser screen-reader testing (NVDA, JAWS, VoiceOver, TalkBack) | **NOT MEASURED** | Requires interactive desktop/mobile browser + assistive technology outside headless jsdom. |
| Visual reflow & legibility at 200%–400% zoom | **NOT MEASURED** | Requires real browser rendering engine and multi-viewport inspection. |
| Physical-device PWA install / offline / SW update lifecycle | **NOT MEASURED** | Requires real browser Service Worker runtime across online/offline transitions. |
| Live browser Cache Storage inspection for `/api/gemini-live-token` | **NOT MEASURED** | Source & compiled `dist/sw.js` verified PASS; live DevTools Cache Storage requires browser runtime. |

---

## 9. Findings Register

### A. Confirmed Defects

#### `QA7-1` — MEDIUM — Stale / Premature Screen-Reader Live Announcements on Existing Chat Threads (`P7-7`)
- **File:** `src/workspace/chat/ChatSurface.tsx`
- **Lines / Functions:** Line `938` (`<p ... role="alert">`) and lines `1009–1015` (`.sr-only` polite status `<div>`).
- **Evidence:** Live jsdom mount of pre-existing local guest conversations produced:
  - `conv-1` (ending in prior `provider: 'local'` reply, no send performed): `.sr-only[role="status"][aria-live="polite"]` immediately contained `"NOVA replied using the local space knowledge engine."`
  - `conv-2` (containing prior `is_error: true` message, no send performed): `[role="alert"]` immediately mounted `"Old error msg"`.
- **Reproduction:** Mount `ChatSurface` on any saved `/chat/:id` whose latest message is an assistant reply or which contains a historical error row.
- **User Impact:** Screen-reader users opening or switching between saved conversations hear false "NOVA replied" announcements or assertive interruptions from old errors.
- **Root Cause:** The live region derives directly from `lastAssistant` and `row.is_error` across all persisted thread rows instead of gating announcements to replies/errors produced during the active session.
- **Recommended Correction:** Track a `sessionAnnouncement` state updated exclusively when an in-session `send` / `regenerate` resolves or fails (or gate on a newly appended message ID after initial thread load), and remove `role="alert"` from historical thread rows.
- **Regression Test Recommendation:** Add a jsdom test mounting `ChatSurface` with a pre-existing local thread containing a prior assistant reply and a prior error row, asserting the live status region is empty and `0` historical rows carry `role="alert"` on mount, then verifying an in-session reply populates the live region once.

#### `QA7-2` — LOW — Unlocalized Validation Message & Missing Input-to-Error ARIA Binding in `LocationComparison` (`P7-5`)
- **File:** `src/components/earth/LocationComparison.tsx`
- **Lines / Functions:** `addCustomTarget()` (`line 266`) and custom coordinate inputs / alert (`lines 389–419`).
- **Evidence:** `line 266` hardcodes `setInputErr('Enter valid coordinates: latitude −90…90, longitude −180…180.')`; `customLat` (`line 389`) and `customLon` (`line 399`) do not declare `aria-invalid` or `aria-describedby` pointing to the `inputErr` `<p role="alert">` (`line 419`).
- **Reproduction:** Switch locale to `si` or `ta`, enter latitude `999` in Location Comparison, click add custom coordinates; inspect error text language and input ARIA attributes.
- **User Impact:** Sinhala/Tamil users receive an English validation error, and assistive-tech users focused on the Lat/Lon fields do not have programmatic `aria-invalid` / `aria-describedby` linkage to the error message.
- **Root Cause:** Phase 7 localized static input labels/placeholders and added `role="alert"` but missed the dynamic `inputErr` string and input-level ARIA association.
- **Recommended Correction:** Add a trilingual key (e.g. `earthInvalidCoordsError`) in `en`/`si`/`ta`, assign `id="earth-custom-coords-error"` to the alert `<p>`, and wire `aria-invalid={Boolean(inputErr)}` + `aria-describedby={inputErr ? 'earth-custom-coords-error' : undefined}` on `customLat` and `customLon`.
- **Regression Test Recommendation:** Assert localized error string across `en`/`si`/`ta` and verify `aria-invalid="true"` + `aria-describedby` resolution on invalid coordinate submission.

#### `QA7-3` — LOW — Unclamped `sessionStorage` Draft Restoration Bypasses `maxLength={1200}` in `ForgeSurface` (`P7-6`)
- **File:** `src/features/hypothesis-forge/ForgeSurface.tsx`
- **Lines / Functions:** `readForgeDraft()` (`lines 252–258`) and draft persistence `useEffect` (`lines 269–280`).
- **Evidence:** Seeding `sessionStorage.setItem('cosmora.forge.draft', 'A'.repeat(50000))` and mounting `ForgeSurface` restored `textarea.value.length === 50000` despite `textarea` enforcing `maxLength={1200}`.
- **Reproduction:** Write >1,200 characters to `sessionStorage['cosmora.forge.draft']` and mount `ForgeSurface`.
- **User Impact:** Oversized or corrupted session storage entries can load arbitrarily large text into the research question box beyond the UI and API input bound (no XSS risk; minor memory/UX hygiene issue).
- **Root Cause:** `readForgeDraft()` returns raw `getItem()` output without length clamping or control-character normalization.
- **Recommended Correction:** Clamp read/written drafts to `1200` characters (`raw.replace(/\u0000/g, '').slice(0, 1200)`).
- **Regression Test Recommendation:** Seed `sessionStorage['cosmora.forge.draft']` with 5,000 characters and assert `ForgeSurface` clamps restored input to `<= 1200` characters.

#### `QA7-4` — LOW — Returning From `/forge` Drops Previously Active `/chat/:id` Thread (`P7-4`)
- **File:** `src/workspace/chat/ChatSurface.tsx`
- **Lines / Functions:** `openForge()` (`lines 226–229`) and `exitForge()` (`lines 231–234`).
- **Evidence:** When navigating from `/chat/conv-123` to `/forge`, `route.id` becomes `undefined`, so `conversationId` becomes `null`. `exitForge()` evaluates `conversationId ? routeHref('chat', { id: conversationId }) : '/chat'`, always falling back to `/chat`.
- **Reproduction:** Open `/chat/conv-123`, click Hypothesis Forge (`/forge`), then click Back to Chat. URL resolves to `/chat` instead of `/chat/conv-123`.
- **User Impact:** Users lose their place in an active NOVA chat thread when toggling into Hypothesis Forge and back via the in-page button (browser Back still works).
- **Root Cause:** `exitForge()` reads current `conversationId` from the active `/forge` route (where `route.id` is always absent) rather than remembering the last active thread ID.
- **Recommended Correction:** Keep `lastConversationIdRef` updated whenever `conversationId` is non-null and use it inside `exitForge()`.
- **Regression Test Recommendation:** Navigate `/chat/conv-123` -> `openForge()` -> `exitForge()` and assert navigation returns to `/chat/conv-123`.

#### `QA7-5` — LOW — Workspace Root `document.title` Hardcodes English on `/workspace` (`P7-3`)
- **File:** `src/app/AppShell.tsx`
- **Lines / Functions:** `useEffect` (`lines 108–111`).
- **Evidence:** `document.title = route.name === 'workspace' ? 'COSMORA — AI workspace' : `${label} · COSMORA`;` — fixing the previously dead `route.name === 'home'` check activated the hardcoded English title `'COSMORA — AI workspace'` across all locales on `/workspace`.
- **Reproduction:** Switch language to `si` or `ta`, navigate to `/workspace`, inspect `document.title`.
- **User Impact:** Browser tab title and screen-reader page-title announcement on `/workspace` remain English in Sinhala and Tamil sessions.
- **Root Cause:** Pre-existing English literal `'COSMORA — AI workspace'` was retained when switching the condition from `'home'` to `'workspace'`.
- **Recommended Correction:** Use `` `COSMORA — ${t('wsHomeEyebrow')}` `` for `route.name === 'workspace'`.
- **Regression Test Recommendation:** Mount `AppShell` at `/workspace` in `si` and `ta` and assert `document.title` contains localized `wsHomeEyebrow`.

#### `QA7-6` — LOW — `ChartFrame` `aria-label` Falls Back to Hardcoded English `'Chart'` at 6 Call Sites (`P7-5`)
- **File:** `src/ui/ChartFrame.tsx` (`line 93`); callers `src/components/earth/TrendDetective.tsx` (`lines 831, 1013, 1314, 1427, 2145`) and `src/components/earth/MultiSourceResearchHub.tsx` (`line 996`).
- **Evidence:** `const chartSummary = `${title || eyebrow || 'Chart'} — ${yLabel} (${xLabel})${seriesNames ? `: ${seriesNames}` : ''}`` falls back to English `'Chart'` whenever both `title` and `eyebrow` are omitted, which is true for 6 Earth Lab charts.
- **Reproduction:** Render `TrendDetective` or `ChartFrame` without `title`/`eyebrow` in `si` or `ta`; inspect the plot wrapper `aria-label`.
- **User Impact:** Screen-reader users in Sinhala/Tamil hear `"Chart — ..."` prefixed in English on 6 Earth Lab charts (the axis and series context after the dash still read cleanly).
- **Root Cause:** Hardcoded `'Chart'` string used as fallback when `title` and `eyebrow` props are omitted.
- **Recommended Correction:** Replace `'Chart'` with a localized fallback key (e.g. `t('chartFallbackTitle', 'Chart')`) and/or supply localized `title` props at the 6 call sites.
- **Regression Test Recommendation:** Render `ChartFrame` without `title`/`eyebrow` in `si` and `ta` and assert the `aria-label` does not begin with English `"Chart —"`.

### B. Potential Defects / Advisory Items (`INFO`)
- **`QA7-P1` (INFO):** `ForgeSurface.tsx:605,614` and `ChatSurface.tsx:536,991,1009` combine `role="alert"` + `aria-live="assertive"` or `role="status"` + `aria-live="polite"`. Valid per ARIA 1.2, but test with real VoiceOver/NVDA to confirm no double announcements.
- **`QA7-P2` (INFO):** `server.ts:165` still includes `'/api/gemini-live-token'` in `CACHEABLE_GET` (currently unmounted / 404). Remove it from `CACHEABLE_GET` before ever implementing that endpoint so server `Cache-Control` aligns with Workbox `NetworkOnly` (`QA6-2`).

### C. Pre-Existing Historical Limitations (Not Phase 7 Regressions)
- **`HIST-1`:** `ExploreApp.tsx:162` queries `#page-top` synchronously on tab switch from `'home'` before `#page-top` mounts.
- **`HIST-2`:** `Sparkline.tsx:125,210,220` retains pre-existing English SVG `aria-label`, caption, and `"Year"` header.
- **`HIST-3`:** `TopBar.tsx:72` & `ExploreApp.tsx:419` keep `aria-label="Breadcrumb"` to satisfy existing `scripts/test-phase3-ui.mjs:115,119,308`.
- **`HIST-4`:** Two pre-existing untranslated keys (`wsFieldSeeing` in `si`/`ta`, `sfUrl` in `ta`) and one symmetric cross-file key overlap (`earthLabBriefTitle`).
- **`HIST-5`:** `LocationComparison.tsx:263–267` coerces empty string coordinates via `Number('') === 0`.

---

## 10. Final Verdict & Next-Step Gate

- **Final Verdict:** **`CONDITIONAL PASS`**
- **Summary Counts:** `0 CRITICAL` · `0 HIGH` · `1 MEDIUM` (`QA7-1`) · `5 LOW` (`QA7-2`–`QA7-6`) · `2 INFO` (`QA7-P1`, `QA7-P2`) · `9 BLOCKED / NOT MEASURED` real-world/staging checks.
- **Recommended Path Before Phase 8:**
  1. Remediate `QA7-1` (MEDIUM) and `QA7-2`–`QA7-6` (LOW) in a focused Phase 7.1 polish pass with corresponding jsdom regression tests, OR explicitly accept/defer the LOW items after fixing `QA7-1`.
  2. Complete the deferred staging, external API, and real-browser assistive-technology/PWA checks prior to production release (per `docs/reports/PHASE_6_STAGING_SETUP_GUIDE.md`).
