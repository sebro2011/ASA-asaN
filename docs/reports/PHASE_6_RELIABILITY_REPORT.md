# COSMORA — Phase 6 Reliability & API Resilience Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Scope:** Global error boundaries, bounded recovery UX, retry/abort discipline, in-flight request deduplication, freshness metadata, and trilingual error accessibility.

---

## 1. Baseline Gaps Found (`7ab5954`)

1. **Unprotected workspace and root Explore surfaces (`src/App.tsx`):** Neither `WorkspaceSurface` (`/workspace`, `/chat`, `/projects`, `/documents`, `/news`, `/settings`, `/profile`, `/guardian`, `/intelligence`) nor `ExploreSurface` was wrapped in an `<ErrorBoundary>`. A failed lazy chunk or unexpected render throw unmounted the entire application and destroyed navigation.
2. **Unbounded manual retry behavior (`src/ui/ErrorBoundary.tsx`):** No consecutive retry cap existed; a deterministically broken module could trigger endless retry clicks without guiding the user to reload or navigate away.
3. **Over-broad retry classification & non-cancellable retry sleep (`src/lib/retry.ts`):** `isRetryable()` retried deterministic `4xx` responses (`400`/`401`/`403`/`404`/`422`) and `offline` errors; waiting between retry attempts ignored `AbortSignal` until the timer expired.
4. **No opt-in request deduplication or standardized freshness classification (`src/hooks/useApiResource.ts`):** Concurrent mounts requesting the same resource issued duplicate network calls, and callers did not receive standardized `freshness` (`live`/`fresh`/`stale`/`offline`/`unknown`) or reactive `isOffline` state.

---

## 2. Implemented Improvements

| Area | Path | Change |
| --- | --- | --- |
| **Bounded ErrorBoundary** | `src/ui/ErrorBoundary.tsx` | Backwards-compatible upgrade adding `name`, `maxRetries` (default `2`), `fallbackRender`, automatic redacted recording via `recordClientError()`, unique safe `errorId`, bounded retry counter, and automatic state + counter reset on `resetKey` change. |
| **Accessible Trilingual Recovery UI** | `src/ui/SurfaceErrorFallback.tsx` | `role="alert"`, `aria-live="assertive"`, focusable heading (`tabIndex={-1}`) for keyboard/screen-reader focus restoration, safe `errorId` display (zero stack traces), bounded retry → reload escalation once `maxRetries` is reached, offline-aware copy, preserved Home (`/`) and Mission Control (`/workspace`) links. |
| **Root Route Isolation** | `src/App.tsx` | Wrapped both `ExploreSurface` and `WorkspaceSurface` inside `<ErrorBoundary resetKey={route.path} maxRetries={2}>` with `<SurfaceErrorFallback>`, keeping `AppShell` navigation intact if any workspace module fails. |
| **Trilingual Recovery Copy** | `src/i18n/{en,si,ta}/interfaceCopy.ts` | Added `errorRetryLimitBody`, `errorReloadPage`, `errorReferenceLabel`, and `errorOfflineHint` across English, Sinhala, and Tamil (exact 3-locale parity verified by `test:phase5` and `test:phase6`). |
| **Retry & Abort Hardening** | `src/lib/retry.ts` | Refined `isRetryable()` to skip `AbortError`, `offline`, and deterministic `4xx` (while keeping `408`/`429`/`5xx`/network transient); updated `sleep(ms, signal)` so aborting mid-backoff cancels immediately; added bounded `backoffDelayMs()`. |
| **Deduplication & Freshness Honesty** | `src/lib/apiResilience.ts`, `src/hooks/useApiResource.ts` | Added `dedupeInFlight()` (with per-caller `AbortSignal` isolation so aborting one waiter does not cancel other live subscribers) and `classifyFreshness()` (never labels cached or offline data as `live`); wired opt-in `dedupeKey`, `staleAfterMs`, `freshness`, and reactive `isOffline` into `useApiResource`. |

---

## 3. Verification Summary

- `P6-3` (JSDOM + React 19): verifies crash capture, safe `errorId`, redacted ring buffer, retry cap enforcement (`canRetry` becomes `false` after `maxRetries = 2`, extra clicks ignored), and full recovery when `resetKey` changes.
- `P6-4` & `P6-5`: verify deterministic `404` stops at attempt 1, mid-sleep abort settles in `<500ms` on a 5s delay, concurrent `dedupeInFlight` shares 1 underlying fetch with isolated caller abort, and cached/offline payloads are never labeled `live`.
- `P6-9`: verifies `role="alert"`, `aria-live="assertive"`, heading focus restoration, preserved navigation links, and non-empty `en`/`si`/`ta` recovery strings.
- Scientific algorithms in `src/lib/earth/*` were NOT modified (`npm run verify:stats` PASS).
