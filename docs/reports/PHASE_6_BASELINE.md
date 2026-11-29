# COSMORA — Phase 6 Preflight Baseline

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Base Commit:** `7ab5954` (Phase 5 verified via independent QA — **PASS**)
- **Untracked State:** `dev-dist/` preserved untouched.
- **Note on Branching:** Per Arena session tracking requirements, Phase 6 work continues cleanly on the active session branch `arena/0aa823f7-asa-asan` rather than switching branches.

---

## 1. Pre-Phase-6 Verification Baseline (`7ab5954`)

| Metric / Gate | Baseline Value |
| --- | --- |
| `npm run lint` (`tsc --noEmit`) | PASS (0 errors) |
| `npm run check:bundle` | PASS (`api/index.js` `1.0mb` in sync with `server/`) |
| `npm run build` | PASS (`3,879` modules, `160` PWA precache entries, SW `12.5 kB`, 0 inline scripts) |
| `npm run audit:env` | PASS (`48` env vars, `0` undocumented, `0` browser-reachable secrets) |
| `npm run verify:stats` | PASS |
| `npm run verify:explore` | PASS (`15/15` destinations, `0` errors) |
| `npm audit --json` (prod + dev) | `0` vulnerabilities across `832` packages (`33` direct deps, `13` devDeps, `2` overrides) |
| Full `npm test` | **52 / 52 stages PASS** (Batch A: 36/36 in `141.2s`; Batch B: 16/16 in `121.1s`) |

---

## 2. Evidence-Backed Gaps Identified for Phase 6

| Domain | Concrete Gap Observed in Repository (`7ab5954`) | Planned Minimal Safe Fix |
| --- | --- | --- |
| **Observability** | `server.ts` has no request correlation ID (`X-Request-Id`), uses unstructured `console.log`/`console.error`, lacks environment-aware log levels (`LOG_LEVEL`) and centralized log redaction/error taxonomy; `src/` lacks a structured redacted client observability ring buffer. | Add `server/observability.ts` (correlation ID middleware, secret-redacting structured JSON logger, consistent error classifier) + wire into `server.ts` (emitting `X-Request-Id` on all responses and error bodies); add `src/lib/observability.ts` (redacted bounded ring buffer + consistent client error codes). |
| **Global Error Handling & Recovery** | `src/App.tsx` wraps **neither** `WorkspaceSurface` (`/workspace`, `/chat`, `/projects`, `/settings`, `/guardian`, etc.) **nor** `ExploreSurface` in an `<ErrorBoundary>`, so a lazy-chunk or runtime error unmounts the entire app and destroys navigation. `src/ui/ErrorBoundary.tsx` has no bounded retry cap (risk of endless retry loops on fatal errors). | Enhance `src/ui/ErrorBoundary.tsx` (backwards-compatible `maxRetries`, `fallbackRender`, automatic redacted error recording + `errorId`); add trilingual accessible `src/ui/SurfaceErrorFallback.tsx` preserving Home/Workspace/Explore navigation; wrap `WorkspaceSurface` and `ExploreSurface` in `src/App.tsx`. |
| **API Resilience & Data Freshness** | `src/lib/retry.ts` `isRetryable()` retries non-transient `4xx` responses (`400`/`401`/`403`/`404`/`422`) and `sleep()` cannot cancel mid-delay when `AbortSignal` fires. `src/hooks/useApiResource.ts` lacks opt-in in-flight request deduplication (`dedupeKey`), online/offline reactivity, and explicit freshness metadata (`live`/`fresh`/`stale`/`offline`). | Refine `isRetryable()` (skip `AbortError`, `offline`, non-transient `4xx`; keep `408`/`429`/`5xx`/network transient), make `withRetry` abort-aware during wait, add bounded `backoffDelayMs`; add `src/lib/apiResilience.ts` (`dedupeInFlight`, `classifyFreshness`); expose opt-in `dedupeKey`, `staleAfterMs`, `freshness`, `isOffline` in `useApiResource.ts`. |
| **Application Health Diagnostics** | `GET /api/health` returns only `{ status, timestamp }` without version/uptime/correlation ID; no unified safe client diagnostics collector or offline operational CLI report exists. | Extend `/api/health` safely with `{ status, version, uptimeSeconds, timestamp, requestId }` (zero secrets/internal topology); add `src/lib/diagnostics.ts` (`collectClientDiagnostics` with strict secret redaction, WebGL/SW/Cache inventory summary, opt-in dev hook); add `scripts/check-diagnostics.mjs` (`npm run check:diagnostics`). |
| **PWA & Offline Reliability** | `vite.config.ts` omits explicit `cleanupOutdatedCaches: true`, and its `/api/earth/*` `NetworkFirst` rule (`3 days`) inadvertently matches `/api/earth/health`, `/api/earth/analyst`, and `/api/earth/firms/*`; authenticated/private/AI API routes (`/api/nova/`, `/api/workspace/`, `/api/community/`, `/api/guardian/`, `/api/forge/`, `/api/health`) lack an explicit `NetworkOnly` safeguard. `scripts/check-pwa-output.mjs` does not validate `manifest.json` icons/fields or `cleanupOutdatedCaches`. | Enable `cleanupOutdatedCaches: true`, expand the top-priority `NetworkOnly` rule in `vite.config.ts` to cover all private/authenticated/AI/health/live endpoints (preserving existing `/api/apod`, `/api/iss`, `/api/asteroids/neows` contract), and extend `scripts/check-pwa-output.mjs` to validate `manifest.json` installability and icon presence. |
| **Deployment Configuration Consistency** | `vercel.json` sets only `Permissions-Policy` on static routes (`/(.*)`) and omits baseline security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`) and `Cache-Control: no-cache` for `/sw.js` & `/registerSW.js`. | Add matching baseline static security headers to `vercel.json` `/(.*)` (preserving Phase 4.2 route-scoped `Permissions-Policy` verbatim) and `Cache-Control: public, max-age=0, must-revalidate` on `/sw.js` and `/registerSW.js`. |
| **Dependencies** | `0` vulnerabilities; `react-is` is a Recharts React-19 peer requirement; `stats-gl` nests `three@0.170.0` (eliminated from bundles by Vite `resolve.alias.three` + `dedupe`). | Zero package changes required; document dependency health accurately without risky upgrades. |
