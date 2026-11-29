# COSMORA — Phase 6 Controlled Staging & Preview Verification Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Verified Commit Under Audit:** `4d26509` (Phase 6 Independent QA: **`PASS`**)
- **Stage 2 Staging Gate Verdict:** **`BLOCKED`**
- **Stage 3 (Phase 7) Gate Decision:** **STOPPED — awaiting explicit user approval** (per Stage 3 rule: *"If any gate is conditional or blocked, stop and ask for explicit approval."*)

---

## 1. Executive Summary & Blocker Matrix

Stage 2 performed all safe read-only preflight inspections against the connected Vercel and Supabase platforms plus a full local `NODE_ENV=production` Express + built `dist/` runtime verification. Live hosted staging verification is honestly marked **`BLOCKED`** due to four verified environment and infrastructure blockers — no staging results were fabricated, and no unauthorized pushes, deployments, env edits, or production database mutations occurred.

| Blocker ID | Category | Verified Evidence | Impact |
| --- | --- | --- | --- |
| **`STG-B1`** | No Phase 6 Vercel Preview deployment exists | Read-only `vercel.list_projects` & `vercel.list_deployments` on `cosmora.` (`prj_TUnFHe83bcZBD3pZZptuSFaSdlbM`) show the latest Preview on `arena/0aa823f7-asa-asan` (`dpl_ENhPbDT5y3Xm2bv7Ngv74TXdbKFt`, `cosmora-14nfgn57f-lucky-5048.vercel.app`) was built from historical commit **`3df040a`** (predating Phases 1–6). Pushing `4d26509` is forbidden without explicit user approval. | Hosted Vercel edge verification of Phase 6 is **BLOCKED**. |
| **`STG-B2`** | No isolated non-production Supabase database exists | Read-only `supabase.list_projects` & `supabase.list_branches` show **one** Supabase project only (`spce`, `fktqzfzzsjaaaiqfimax`, `ap-southeast-1`, Postgres `17.11.0.003`, all 8 services `ACTIVE_HEALTHY`) with `0` branches. On Vercel, `SUPABASE_URL` & `SUPABASE_PUBLISHABLE_KEY` share the same entries across `production`, `preview`, and `development`. | Live Auth/DB/Storage/Community write tests are **BLOCKED** (would mutate production DB). |
| **`STG-B3`** | Sandbox outbound network allowlist blocks external staging & 3rd-party APIs | Sandbox outbound access is limited to `github.com`, `codeload.github.com`, `api.github.com`, `registry.npmjs.org`, `pypi.org`, and `files.pythonhosted.org`. Direct probes to `*.vercel.app` (also SSO-protected via `ssoProtection: all_except_custom_domains`), NASA, NOAA/KNMI, YouTube, and AI providers cannot execute from the sandbox. | Hosted `check:deployment` & live 3rd-party API tests are **BLOCKED**. |
| **`STG-B4`** | No real browser binary available in sandbox | Confirmed `chromium`, `chromium-browser`, `google-chrome`, `firefox`, and `playwright` are not installed in this sandbox environment. | Real-browser responsive (`360×800`..`1920×1080`), PWA/offline lifecycle, and live browser `Permissions-Policy` SPA tests are **NOT MEASURED**. |

Complete remediation instructions are documented in **`docs/reports/PHASE_6_STAGING_SETUP_GUIDE.md`**.

---

## 2. Read-Only Infrastructure Inspection (Vercel & Supabase Connectors)

Zero secrets were decrypted or printed; zero modifications were made.

- **Vercel Project `cosmora.` (`prj_TUnFHe83bcZBD3pZZptuSFaSdlbM`):**
  - Repo: `sebro2011/ASA-asaN` (`productionBranch: main`), Framework: `vite`, Node: `24.x`, Fluid Compute enabled (`iad1`).
  - Configured env variable **names** on `production` + `preview` + `development`: `YOUTUBE_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `NOVA_GEMINI_MODEL`, `NASA_API_KEY`, `GUARDIAN_ADMIN_TOKEN`.
  - Notable optional/staging env vars not currently set on Vercel: `SUPABASE_SERVICE_ROLE_KEY`, `FIRMS_MAP_KEY`, `NOAA_CDO_TOKEN`, `EARTHDATA_BEARER_TOKEN`, `GNEWS_API_KEY`, `NEWSAPI_KEY`, `GUARDIAN_NEWS_API_KEY`, `ARENA_API_KEY`, `CRON_SECRET`, `LOG_LEVEL`, `CORS_ORIGINS`.
  - Production deployment `dpl_4394vK6WkG8uBB6BB3iySbqDA2Vd` (`cosmorax.vercel.app`, commit `91cf06c`) was left **strictly untouched**.
- **Supabase Project `spce` (`fktqzfzzsjaaaiqfimax`):**
  - Region: `ap-southeast-1`, Postgres `17.11.0.003`.
  - Health check (`get_project_health`): all 8 services (`auth` GoTrue `v2.199.0`, `db`, `db_postgres_user`, `pooler`, `realtime`, `rest`, `storage`, `pg_bouncer`) report `ACTIVE_HEALTHY`.
  - Branches (`list_branches`): `[]` (no non-production branch exists).

---

## 3. Local Production-Mode Server Verification (`NODE_ENV=production` + Built `dist/`)

While hosted Vercel Preview is blocked (`STG-B1`/`STG-B3`), the actual compiled Express server (`server.ts`) serving the production `dist/` build under `NODE_ENV=production` was verified locally on `127.0.0.1`:

| Verification Check | Observed Result | Status |
| --- | --- | --- |
| Static SPA shell `GET /` & `GET /explore/3d` | `200 text/html`; `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, strict `CSP script-src 'self'`, `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()`, `X-Request-Id` present | **PASS (Local Prod Express)** |
| Static SPA shell `GET /chat` & `GET /workspace` | `200 text/html`; `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()` | **PASS (Local Prod Express)** |
| Built PWA assets `GET /sw.js` & `GET /manifest.json` | `200`; `sw.js` includes `cleanupOutdatedCaches` & `NetworkOnly`; `manifest.json` reports `short_name: "COSMORA"` | **PASS (Local Prod Express)** |
| Strict prod CORS + `X-Request-Id` on `GET /api/health` | `200`; untrusted `Origin: https://evil.example` denied (`Access-Control-Allow-Origin` absent); `X-Request-Id: staging-local-01` echoed in header & JSON `{ status: "ok", version: "0.1.0", requestId: "staging-local-01" }` | **PASS (Local Prod Express)** |
| Fail-closed Auth & Admin routes | `GET /api/nova/life/status` → `401`; `POST /api/guardian/run` → `403` | **PASS (Local Prod Express)** |
| Typed JSON errors & zero stack traces | Malformed JSON `POST /api/nova/chat` → `400`, `Cache-Control: no-store`, `code: "INVALID_JSON"`, zero `SyntaxError`/`node_modules` leaks; unknown `/api/does-not-exist` → `404 application/json`, `code: "NOT_FOUND"` | **PASS (Local Prod Express)** |
| `node scripts/check-deployment.mjs <local-prod-url>` | `/api/workspace/config` → `200 {"enabled":false,"reason":"not-configured"}` (expected without local Supabase creds); `/api/nova/config` → `200 ok`; `/` → `200 text/html` *(note: `check-deployment.mjs` currently expects JSON on `/` as well, printing `invalid-response` for the HTML shell — minor script UX quirk to note for follow-up)* | **VERIFIED (Local)** |

---

## 4. Section-by-Section Stage 2 Coverage Matrix

| Stage 2 Area | Status | Notes |
| --- | --- | --- |
| **§10 Staging Readiness Preflight** | **COMPLETE (Setup Guide Prepared)** | Inspected Vercel & Supabase metadata read-only; created `docs/reports/PHASE_6_STAGING_SETUP_GUIDE.md`. |
| **§11 Real-Browser Verification (`360×800`, `390×844`, `768×1024`, `1366×768`, `1920×1080`)** | **NOT MEASURED** | No Chromium/Firefox/Playwright binary available in sandbox (`STG-B4`). |
| **§12 PWA & Offline 10-Step Browser Lifecycle** | **NOT MEASURED** | Requires real browser + hosted HTTPS Preview (`STG-B1`, `STG-B4`). |
| **§13 Live External APIs (NASA, NOAA/KNMI, YouTube, AI Providers)** | **BLOCKED** | Blocked by sandbox egress allowlist (`STG-B3`). |
| **§13 Live Staging Supabase Auth / DB / Storage / Community** | **BLOCKED** | No isolated non-production Supabase instance (`STG-B2`); production DB must not be mutated. |
| **§14 Security Checks — Local `NODE_ENV=production` Express** | **PASS (Local)** | Verified headers, strict CSP, HSTS, COOP, CORS denial, route-scoped `Permissions-Policy`, fail-closed auth, no stack traces, SW private-route exclusion. |
| **§14 Security Checks — Hosted Vercel Edge HTTPS & Live SPA `Permissions-Policy`** | **BLOCKED / NOT MEASURED** | Requires Phase 6 Preview deployment & real browser (`STG-B1`, `STG-B3`, `STG-B4`). |

---

## 5. Stage 2 Staging Gate Verdict & Next Step

**STAGING GATE VERDICT: `BLOCKED`.**

Per the mandatory Stage 3 entry gate (*"Begin only if Phase 6 independent QA = PASS AND Required staging verification = PASS … If any gate is conditional or blocked, stop and ask for explicit approval"*), **Stage 3 (Phase 7) has NOT been started.**

To proceed, please confirm your preferred option:
1. **Approve proceeding directly to Phase 7 in this workspace** while explicitly acknowledging that live Vercel Preview, isolated staging Supabase, external live APIs, and real-browser/PWA staging tests remain deferred/blocked until you push & test externally; **OR**
2. **Authorize pushing branch `arena/0aa823f7-asa-asan`** (and optionally provisioning an isolated non-production Supabase staging project) so a real Vercel Preview deployment of `4d26509` can be verified externally first.
