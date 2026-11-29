# COSMORA — Phase 6 Observability & Diagnostics Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Scope:** Privacy-safe structured logging, request correlation IDs, centralized error classification, and safe internal runtime diagnostics.

---

## 1. Baseline Gaps Found (`7ab5954`)

1. **No server-wide correlation IDs:** Express emitted no `X-Request-Id` header or error-body `requestId`; only `server/earthIntelligence.ts` and `server/life/modelFabric.js` minted local ad-hoc IDs.
2. **Unstructured server logging:** `server.ts` logged plain strings via `console.error` with no `LOG_LEVEL` filtering or shared redaction guard.
3. **No client observability buffer:** Caught UI errors lacked consistent error codes (`CHUNK_LOAD_FAILED`, `WEBGL_CONTEXT_LOST`, `NETWORK_OFFLINE`, etc.) and had no privacy-safe in-memory diagnostic ring buffer.
4. **Minimal `/api/health` and no offline diagnostics CLI:** `/api/health` returned only `{ status, timestamp }`; operators had no offline command verifying config/header/PWA parity alongside an in-process health probe.

---

## 2. Implemented Improvements

| Component | Path | Capability Added |
| --- | --- | --- |
| **Server observability** | `server/observability.ts` | `resolveRequestId()` (strict `^[A-Za-z0-9._-]{8,64}$` validation; mints `cos-<ts36>-<8hex>` when missing/unsafe), `redactLogText()` & `redactLogMeta()` (strips Bearer/Basic tokens, `AIza…`, `sk-…`, `arena-sk-…`, `sb_secret_…`, JWTs, secret query params, emails, sensitive keys, circular refs), `classifyServerError()`, `resolveLogLevel()` (`LOG_LEVEL`, defaulting to `warn` in prod / `info` in dev), `createLogger()`. |
| **Express wiring** | `server.ts` | Early `X-Request-Id` middleware + CORS `Access-Control-Allow-Headers` / `Access-Control-Expose-Headers`; enhanced `/api/health` (`status`, `version`, `uptimeSeconds`, `timestamp`, `requestId`); `/api` 404 & global error handler return typed JSON with `requestId` and log structured redacted records without echoing raw error objects or stack traces. |
| **Client observability** | `src/lib/observability.ts` | Browser-safe secret/PII redaction (`redactClientText`, `redactClientMeta`), `classifyClientError()`, `generateErrorId()`, bounded 50-entry in-memory ring buffer (`recordClientError`, `recordClientEvent`, `getRecentClientEvents`), Vite `import.meta.env.DEV`-aware logging, zero external telemetry. |
| **Safe runtime diagnostics** | `src/lib/diagnostics.ts` | `collectClientDiagnostics()` summarizing version, release channel, mode, online state, SW state, Cache Storage bucket names & entry counts only (never cached bodies), WebGL capability summary, recent redacted events, and optional public `/api/health` check; read-only `window.__COSMORA_DIAGNOSTICS__` registered in dev builds only. |
| **Operational CLI check** | `scripts/check-diagnostics.mjs` | Wired as `npm run check:diagnostics`: validates version parity, `vercel.json` ↔ `server/securityHeaders.ts` header parity, SW CDN revalidation rule, Workbox safety, `api/index.js` presence, and live in-process `/api/health` + `X-Request-Id` echo (`11/11 PASS`). |
| **Env docs** | `.env.example` | Documented optional `LOG_LEVEL` so `npm run audit:env` reports `0` undocumented vars. |

---

## 3. Privacy & Security Guarantees Verified

- Zero third-party paid monitoring SDKs and zero external telemetry beacons.
- `P6-1`, `P6-2`, and `P6-6` in `scripts/test-phase6-production-readiness.mjs` confirm redaction of Bearer tokens, Gemini/OpenRouter/Arena/Supabase keys, JWTs, secret query parameters, emails, and nested credential/prompt fields across both server logs and client diagnostic snapshots.
- Forged `X-Request-Id` headers containing newlines or markup (`bad\r\nheader: x`, `<script>alert(1)</script>`) are rejected and replaced with clean server-minted `cos-*` IDs.
- Browser code never references `process.env.*` (`npm run audit:env` → `✓ no secret is reachable from browser code`).
