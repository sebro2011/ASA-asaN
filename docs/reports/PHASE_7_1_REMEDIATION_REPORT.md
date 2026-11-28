# COSMORA — Phase 7.1 Targeted Remediation Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Baseline Commit:** `384996a` (`docs(qa): add Phase 7 independent QA report`)
- **Inbound QA Report:** `docs/reports/PHASE_7_INDEPENDENT_QA.md` *(preserved unchanged)*
- **Dedicated Regression Suite:** `npm run test:phase7-1` (`scripts/test-phase7-1-remediation.mjs` — `12/12` PASS)

---

## 1. Confirmed Findings Remediation (`QA7-1` – `QA7-6`)

### `QA7-1` — MEDIUM — NOVA Chat Historical vs. In-Session Live Announcements
- **Original Finding:** Opening a saved conversation ending in a prior assistant reply immediately populated `.sr-only[role="status"]` with `"NOVA replied..."` / `"NOVA replied using the local space knowledge engine."`, and every historical `row.is_error` message bubble mounted with `role="alert"`.
- **Root Cause:** The live status region derived directly from `lastAssistant` across persisted `thread.messages`, and historical error bubbles rendered inline `role="alert"`, conflating loaded history with new in-session events.
- **Exact Files Changed:** `src/workspace/chat/ChatSurface.tsx`, `scripts/test-phase7-experience.mjs` (updated source assertion from historical `lastAssistant` to in-session `result.reply.provider === 'local'`), `scripts/test-phase7-1-remediation.mjs`.
- **Fix Implemented:**
  - Added session-scoped `liveStatus` and `liveError` state plus `activeSendTargetRef` in `ChatSurface.tsx`.
  - Removed `role="alert"` from historical transcript error bubbles (`row.is_error` remains visibly displayed with `<TriangleAlert>` and message content).
  - Updated `requestReply()` to populate `liveStatus` exclusively on fresh in-session replies (preserving the honest distinction between `provider === 'local'` and model replies) and `liveError` exclusively on fresh in-session errors.
  - Cleared `liveStatus`/`liveError` at the start of `send()`/`regenerate()` and when switching conversations (`conversationId` change outside an active new-thread navigation).
  - Mounted two persistent `.sr-only` live containers (`role="status"` and `role="alert"`, both `aria-atomic="true"`) fed only by active-session state.
- **Regression Test Added:** `scripts/test-phase7-1-remediation.mjs` (`QA7-1`) — live React 19 + jsdom test covering: opening saved thread ending in local reply, switching to saved thread with historical error, sending + receiving model reply, re-rendering with `MutationObserver` proving `0` duplicate mutations, sending + receiving local fallback reply, sending + receiving simulated 502 error, and switching conversations back to verify reset.
- **Actual Test Result:** **PASS** (`1/1` test, all 7 sub-scenarios verified; `test:workspace-chat` & `test:nova-chat` also PASS).
- **Final Status:** **`FIXED`** *(Automated DOM/jsdom verified PASS; real NVDA/JAWS/VoiceOver/TalkBack traversal remains NOT MEASURED)*.

---

### `QA7-2` — LOW — LocationComparison Validation Localization & ARIA Associations (+ Pre-Existing `HIST-5`)
- **Original Finding:** `addCustomTarget()` hardcoded English `inputErr`, and `customLat`/`customLon` lacked `aria-invalid` and `aria-describedby` linked to the validation alert.
- **Pre-Existing Related Issue (`HIST-5`):** Blank coordinate inputs (`""`) previously coerced via `Number("") === 0`, silently adding `0.00°, 0.00°` instead of showing a validation error.
- **Root Cause:** Phase 7 localized static coordinate labels/buttons and added `role="alert"` to `{inputErr}` without localizing the validation string, wiring field-level ARIA attributes, or guarding blank strings before `Number(...)`.
- **Exact Files Changed:** `src/components/earth/LocationComparison.tsx`, `src/i18n/en/interfaceCopy.ts`, `src/i18n/si/interfaceCopy.ts`, `src/i18n/ta/interfaceCopy.ts`, `scripts/test-phase7-1-remediation.mjs`.
- **Fix Implemented:**
  - Added trilingual key `earthInvalidCoordsError` in `en`, `si`, and `ta`.
  - Extracted pure `validateCustomCoordinates(rawLat, rawLon)` that explicitly rejects empty/whitespace inputs (smallest safe fix for pre-existing `HIST-5`) while preserving `-90…90` / `-180…180` numeric bounds and returning per-field `latInvalid` / `lonInvalid`.
  - Replaced string `inputErr` state with `hasInputErr` + `invalidFields` so the alert message updates dynamically with the active locale.
  - Added React `useId()` (`customCoordsErrId`) on `<p id={customCoordsErrId} ... role="alert">{inputErr}</p>` (preventing duplicate IDs across multiple instances) and wired `aria-invalid={invalidFields.lat}` / `aria-invalid={invalidFields.lon}` plus `aria-describedby={hasInputErr ? customCoordsErrId : undefined}` on `customLat` and `customLon`.
  - Zero scientific calculations or NASA POWER logic modified.
- **Regression Test Added:** `scripts/test-phase7-1-remediation.mjs` (`QA7-2`, 2 tests) — pure unit tests for valid, boundary (`-90/-180`, `90/180`, `0/0`), out-of-range, non-numeric, and blank inputs; plus live jsdom tests in `en`, `si`, and `ta` verifying localized alerts, per-field `aria-invalid`, `aria-describedby` matching `<p role="alert">` ID, error clearing on valid submit, and distinct IDs across dual mounted instances.
- **Actual Test Result:** **PASS** (`2/2` tests; `test:earth-v2` PASS).
- **Final Status:** **`FIXED`** *(includes minimal documented remediation of pre-existing `HIST-5` blank-coordinate coercion)*.

---

### `QA7-3` — LOW — Hypothesis Forge Session Draft Length Limit
- **Original Finding:** `readForgeDraft()` restored unbounded `sessionStorage['cosmora.forge.draft']` values beyond `<textarea maxLength={1200}>` (reproduced at `50,000` characters).
- **Root Cause:** Raw `sessionStorage.getItem(FORGE_DRAFT_KEY)` was passed straight into React state and persisted without clamping or normalization.
- **Exact Files Changed:** `src/features/hypothesis-forge/ForgeSurface.tsx`, `scripts/test-phase7-1-remediation.mjs`.
- **Fix Implemented:**
  - Added `export const FORGE_DRAFT_MAX_LENGTH = 1200` and pure `export function clampForgeDraft(raw: unknown): string` which strips NUL bytes (`\u0000`), normalizes CRLF/CR to LF (matching HTML `<textarea>` value semantics), clamps to `1200` UTF-16 code units, and avoids splitting a trailing UTF-16 surrogate pair (`0xD800–0xDBFF`) at the boundary.
  - Applied `clampForgeDraft()` on initial restore (`readForgeDraft()`), live `<textarea onChange>`, and `sessionStorage` writes (healing any oversized pre-existing session value to `<= 1200` chars).
  - Preserved guarded `try/catch` storage access, tab-scoped `sessionStorage` (zero `localStorage` usage), and XSS-safe controlled text rendering.
- **Regression Test Added:** `scripts/test-phase7-1-remediation.mjs` (`QA7-3`, 2 tests) — pure boundary/surrogate-pair/malformed unit tests plus live jsdom tests for empty, normal, exact 1,200, 1,500, 50,000-char payload, oversized live edit, XSS-like string (`0` injected DOM nodes), `SecurityError` storage fallback, zero `localStorage` writes, and remount restoration.
- **Actual Test Result:** **PASS** (`2/2` tests; `test:forge` PASS).
- **Final Status:** **`FIXED`**.

---

### `QA7-4` — LOW — Hypothesis Forge Exit Route Restoration (`/chat/:id` -> `/forge` -> `/chat/:id`)
- **Original Finding:** Navigating from `/chat/:id` to `/forge` cleared `route.id`, causing `exitForge()` ("Back to Chat") to always navigate to `/chat` instead of returning to the originating `/chat/:id`.
- **Root Cause:** `exitForge()` read `conversationId` from the active `/forge` route (where `route.id` is always undefined) rather than validating a recorded origin route.
- **Exact Files Changed:** `src/app/router.tsx`, `src/workspace/chat/ChatSurface.tsx`, `scripts/test-phase7-1-remediation.mjs`.
- **Fix Implemented:**
  - Added `resolveForgeReturnPath(candidate: unknown): string` and `readForgeReturnPath(): string` in `src/app/router.tsx`. Only canonical same-origin `/chat` or `/chat/:id` routes are accepted; external URLs, protocol-relative URLs, control characters, `/forge` loops, and non-chat routes fall back safely to `'/chat'`.
  - Updated `navigate()` in `src/app/router.tsx` so navigating to `'/forge'` from a valid `/chat/:id` automatically records validated `{ forgeReturnTo: '/chat/:id' }` in History API state (`window.history.state`), surviving refresh and browser Back/Forward without inventing an ID when entering from `/workspace`, `/chat`, or direct `/forge`.
  - Updated `ChatSurface.tsx` `exitForge()` to call `navigate(readForgeReturnPath())`.
- **Regression Test Added:** `scripts/test-phase7-1-remediation.mjs` (`QA7-4`, 2 tests) — validator unit tests (12 invalid/adversarial URLs rejected) plus live jsdom navigation tests covering `/chat/:id` -> `/forge` -> `/chat/:id`, `/chat` -> `/forge` -> `/chat`, `/workspace` -> `/forge` (no invented ID), direct `/forge`, browser refresh simulation on `/forge`, Back/Forward `popstate`, tampered `history.state`, duplicate `/forge` dedup, and repeated toggles.
- **Actual Test Result:** **PASS** (`2/2` tests; `test:workspace` PASS).
- **Final Status:** **`FIXED`**.

---

### `QA7-5` — LOW — Localized Workspace Document Title (`AppShell.tsx`)
- **Original Finding:** `AppShell.tsx:110` set `document.title = 'COSMORA — AI workspace'` in English on `/workspace` regardless of active language (`en`/`si`/`ta`).
- **Root Cause:** When Phase 7 corrected `route.name === 'home'` to `route.name === 'workspace'`, the pre-existing hardcoded English title literal became active across all locales.
- **Exact Files Changed:** `src/app/AppShell.tsx`, `scripts/test-phase7-experience.mjs` (upgraded assertion to verify localized `wsHomeEyebrow` and reject hardcoded `'COSMORA — AI workspace'`), `scripts/test-phase7-1-remediation.mjs`.
- **Fix Implemented:**
  - Computed `nextTitle = route.name === 'workspace' ? \`COSMORA — ${t('wsHomeEyebrow')}\` : \`${titleFor(route, t, lang)} · COSMORA\`` using existing trilingual `wsHomeEyebrow`.
  - Guarded `useEffect` on `[nextTitle]` with `if (document.title !== nextTitle) document.title = nextTitle;` to eliminate unnecessary `document.title` updates on unchanged re-renders.
- **Regression Test Added:** `scripts/test-phase7-1-remediation.mjs` (`QA7-5`) — live jsdom test verifying `/workspace`, `/forge`, and `/explore/earth` `document.title` across `en`, `si`, and `ta`, plus a setter spy proving `0` redundant `document.title` writes on unchanged re-renders.
- **Actual Test Result:** **PASS** (`1/1` test; `test:phase7` PASS).
- **Final Status:** **`FIXED`**.

---

### `QA7-6` — LOW — `ChartFrame` English Fallback & All 6 Earth Lab Call Sites
- **Original Finding:** `ChartFrame.tsx:93` fell back to hardcoded English `'Chart'` whenever both `title` and `eyebrow` were omitted — hit at 6 Earth Lab call sites (`TrendDetective.tsx:831, 1013, 1314, 1427, 2145`; `MultiSourceResearchHub.tsx:996`).
- **Root Cause:** Those 6 charts sit directly beneath a `<PanelHeader>` that already displays a visible heading, so callers omitted `title`/`eyebrow` to avoid visual duplication, falling through to `ChartFrame`'s hardcoded `'Chart'` default.
- **Exact Files Changed:** `src/ui/ChartFrame.tsx`, `src/components/earth/TrendDetective.tsx`, `src/components/earth/MultiSourceResearchHub.tsx`, `src/i18n/en/interfaceCopy.ts`, `src/i18n/si/interfaceCopy.ts`, `src/i18n/ta/interfaceCopy.ts`, `scripts/test-phase7-1-remediation.mjs`.
- **Fix Implemented:**
  - Added optional `ariaLabel?: string` prop to `ChartFrame` so callers with an external `<PanelHeader>` can supply a specific, localized accessible name without rendering a duplicate visible `<h4>`.
  - Localized `ChartFrame`'s fallback via trilingual `chartFallbackTitle` (`Chart` / `ප්‍රස්තාරය` / `வரைபடம்`).
  - Added localized `ariaLabel` props to all 6 affected call sites (`earthMultiParamChart`, `earthMonthlyChart`, `earthAnomalyChartTitle`, `earthClimatologyTitle`, plus new trilingual keys `earthSpi12ChartLabel` and `earthExternalSeriesChartLabel`).
  - Left all 8 already-labeled `<ChartFrame>` call sites untouched. Zero scientific data or calculations modified.
- **Regression Test Added:** `scripts/test-phase7-1-remediation.mjs` (`QA7-6`) — SSR rendering in `en`, `si`, and `ta` verifying localized fallback (`0` `"Chart —"` leaks in `si`/`ta`), verifying `ariaLabel` produces accurate `role="img"` labels with `0` duplicate `<h4>` elements, verifying native Sinhala/Tamil script for all 6 keys, and scanning all 14 `<ChartFrame>` call sites across `src/` to confirm `14/14` supply `title`, `eyebrow`, or `ariaLabel`.
- **Actual Test Result:** **PASS** (`1/1` test; `test:charts` PASS).
- **Final Status:** **`FIXED`**.

---

## 2. Advisory Item Evaluations (`QA7-P1`, `QA7-P2`)

### `QA7-P1` — INFO — ARIA Live Region Double-Announcement Risk (`IMPLEMENTED — Real AT NOT MEASURED`)
- **Evaluation:** Per WAI-ARIA 1.2 and MDN guidance, `role="alert"` implicitly defines `aria-live="assertive"` and `role="status"` implicitly defines `aria-live="polite"`. Adding redundant explicit `aria-live` attributes on those roles is known to cause occasional duplicate announcements in VoiceOver/Safari and some screen-reader combinations.
- **Decision & Action Taken:** Removed redundant explicit `aria-live="assertive"` from `role="alert"` and `aria-live="polite"` from `role="status"` in `src/features/hypothesis-forge/ForgeSurface.tsx` and `src/workspace/chat/ChatSurface.tsx`, relying cleanly on WAI-ARIA 1.2 implicit live semantics while keeping persistent `.sr-only` live containers (`aria-atomic="true"`) for session status/error announcements. Updated the matching Phase 7 assertions in `scripts/test-phase7-experience.mjs` and added regression verification in `scripts/test-phase7-1-remediation.mjs` (`QA7-P1`).
- **Evidence Boundary:** Automated source & DOM assertions **PASS**. Physical verification with real NVDA, JAWS, VoiceOver, and TalkBack remains **NOT MEASURED** in this headless environment and is NOT claimed as physically verified.

### `QA7-P2` — INFO — Server Cache Policy for `/api/gemini-live-token` (`IMPLEMENTED`)
- **Evaluation:** `server.ts:165` listed `/api/gemini-live-token` in `CACHEABLE_GET` (`public, max-age=60, stale-while-revalidate=120`) even though the endpoint is unimplemented (404) and explicitly excluded from caching via Workbox `NetworkOnly` (`QA6-2`). Additionally, live HTTP testing during Phase 7.1 revealed that Express 4's built-in 404 finalhandler calls `res.end()` rather than `res.send()`, so setting headers only inside a `res.send` wrapper left 404 responses without `Cache-Control: no-store`.
- **Decision & Action Taken:**
  - Removed `'/api/gemini-live-token'` from `CACHEABLE_GET` in `server.ts`.
  - Added `NEVER_CACHE_PATHS = new Set(['/api/gemini-live-token'])` and set `res.setHeader('Cache-Control', 'no-store')` immediately on request entry AND inside the `res.send` guard so neither 404 finalhandler nor any future handler can emit cacheable headers on that route.
  - Did **not** implement a new token endpoint and did **not** alter AI provider behavior. Rebuilt `api/index.js` via `npm run build` so Express and Vercel serverless runtime stay identical.
- **Evidence:** Live Express HTTP test in `scripts/test-phase7-1-remediation.mjs` (`QA7-P2`) confirmed `GET /api/gemini-live-token` returns `404` with `Cache-Control: no-store` (no `public`/`max-age`), `/api/health` remains `max-age=60`, and Workbox `NetworkOnly` remains aligned (`test:security-performance` PASS).
