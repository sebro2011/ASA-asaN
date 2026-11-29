# COSMORA — Phase 6 Controlled Staging & Preview Setup Guide

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan` (commit `4d26509` + Phase 6 QA docs)
- **Target Scope:** Non-production Vercel Preview + isolated non-production Supabase instance (never mutates production `main`, DNS, production env vars, or production database data).

---

## 1. Current Infrastructure State Observed (Read-Only Preflight)

| Platform | Observed State | Implication for Staging |
| --- | --- | --- |
| **Vercel Project** | `cosmora.` (`prj_TUnFHe83bcZBD3pZZptuSFaSdlbM`), linked to GitHub `sebro2011/ASA-asaN` (`productionBranch: main`), Node `24.x`, Vite preset, `ssoProtection: all_except_custom_domains` | Preview deployments trigger automatically when a non-`main` branch is pushed; Preview URLs are SSO-protected unless authenticated in browser or accessed with a Vercel bypass token. |
| **Latest Preview on `arena/0aa823f7-asa-asan`** | `dpl_ENhPbDT5y3Xm2bv7Ngv74TXdbKFt` (`cosmora-14nfgn57f-lucky-5048.vercel.app`) built from historical commit **`3df040a`** | Does **not** contain Phases 1–6 (`3f93e9d..4d26509`). Pushing `arena/0aa823f7-asa-asan` (with user approval) is required to build a fresh Preview deployment for `4d26509`. |
| **Supabase Projects** | Single project `spce` (`fktqzfzzsjaaaiqfimax`, `ap-southeast-1`, Postgres `17.11.0.003`, all 8 services `ACTIVE_HEALTHY`); `0` database branches | Vercel's `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` currently target `["production", "preview", "development"]` with the **same** entries. Running live Auth/DB/Storage write tests on Preview without a separate staging Supabase project would write into production! |

---

## 2. Environment Variable Checklist (Names Only — Never Print Values)

### Currently Configured on Vercel `cosmora.` (All 3 Targets)
- `YOUTUBE_API_KEY`
- `OPENROUTER_API_KEY`
- `GEMINI_API_KEY`
- `SUPABASE_URL` *(currently shared across production & preview — override on `preview` only with a dedicated staging project!)*
- `SUPABASE_PUBLISHABLE_KEY` *(currently shared across production & preview — override on `preview` only with a dedicated staging project!)*
- `NOVA_GEMINI_MODEL` (`plain`)
- `NASA_API_KEY`
- `GUARDIAN_ADMIN_TOKEN`

### Optional / Recommended for Full Preview Coverage (Preview Scope Only)
- `SUPABASE_SERVICE_ROLE_KEY` — required for server-side community moderation / elevated routes (server-only, **staging project only**).
- `FIRMS_MAP_KEY` — enables NASA FIRMS live wildfire hotspot counts in Earth Intelligence Lab.
- `NOAA_CDO_TOKEN` — enables NOAA climate station connectors where used.
- `EARTHDATA_BEARER_TOKEN` — enables authenticated Earthdata requests where used.
- `GNEWS_API_KEY`, `NEWSAPI_KEY`, `GUARDIAN_NEWS_API_KEY` — expand Space News coverage beyond free Spaceflight News + arXiv.
- `ARENA_API_KEY` — optional NOVA Arena provider.
- `CRON_SECRET` — required to test `GET /api/guardian/cron` (fails closed `503` when unset).
- `LOG_LEVEL` — set to `info` on Preview if verbose structured JSON logs are desired (defaults to `warn` in production).
- `CORS_ORIGINS` — optional comma-separated extra allowed origins (Vercel system hosts `VERCEL_URL` / `VERCEL_BRANCH_URL` are already allow-listed automatically via `server/cors.ts`).

---

## 3. Safe Non-Production Database Setup (Required Before Live Auth/DB Tests)

1. **Create an isolated staging Supabase project** (e.g., `cosmora-staging`, Free tier, same region `ap-southeast-1`) OR enable Supabase Branching on a Pro plan and create a staging branch. **Do not point Preview write tests at `spce` production.**
2. **Apply the repository schema & migrations in order** to the staging database only:
   - `supabase/cosmovision.sql`
   - `supabase/migrations/*.sql` (in lexicographical timestamp order — all 10 files)
3. **Verify RLS & security posture** on the staging project:
   - Confirm all 50 tables have Row Level Security enabled and zero `SECURITY DEFINER` functions omit `search_path`.
4. **Configure Auth redirects** on the staging Supabase project to allow the Preview URL (`https://cosmora-git-arena-0aa823f7-asa-asan-lucky-5048.vercel.app/**`).
5. **Create one dedicated synthetic test account** (e.g., `qa-staging@example.test`) in the staging Auth dashboard; never use real user accounts or personal data.
6. **Scope staging keys to Vercel `preview` (branch `arena/0aa823f7-asa-asan`) only:** set branch-scoped `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` pointing strictly to the staging Supabase project. Leave `production` env vars untouched.

---

## 4. Build & Preview Deployment Requirements

1. **Local pre-push checks (already PASS on `4d26509`):**
   ```bash
   npm run lint
   npm run build        # runs build:api -> vite build -> check:pwa
   npm run check:bundle # confirms api/index.js is committed and in sync with server/
   npm run audit:env    # confirms 0 undocumented vars and 0 browser-reachable secrets
   npm run check:diagnostics
   ```
2. **Vercel build expectations:**
   - Framework preset: `vite` (outputs `dist/`).
   - Serverless function entry: `api/index.js` (`maxDuration: 30` in `vercel.json`, bundled via `esbuild` targeting Node 22+ ESM).
   - `vercel.json` rewrites `/api/(.*)` → `/api/index`, `/assets/(.*)` → `/assets/$1`, `/(.*)` → `/index.html`.
3. **Triggering a safe Preview build (requires explicit user approval):**
   - Push only the working branch (`git push origin arena/0aa823f7-asa-asan`), never `main`.
   - Wait for Vercel Preview deployment to reach `READY` (`target: preview`, never promoted to production).

---

## 5. Staging Validation Commands & Manual Browser Protocol

Replace `<PREVIEW_URL>` with the newly created Preview deployment URL built from the latest Phase 6 commit (never `cosmorax.vercel.app` production):

### A. Automated HTTP & Header Checks (run from a machine with external HTTPS access)
```bash
# 1. Deployment config probe
npm run check:deployment -- <PREVIEW_URL>

# 2. Verify static + API security headers, correlation IDs, and SW cache headers
curl -sSI <PREVIEW_URL>/ | grep -iE 'content-security-policy|permissions-policy|x-content-type-options|x-frame-options|referrer-policy|strict-transport-security|cross-origin-opener-policy'
curl -sSI <PREVIEW_URL>/chat | grep -i 'permissions-policy'
curl -sSI <PREVIEW_URL>/sw.js | grep -i 'cache-control'
curl -sSI -H 'X-Request-Id: staging-probe-001' <PREVIEW_URL>/api/health
curl -sS -H 'X-Request-Id: staging-probe-001' <PREVIEW_URL>/api/health

# 3. Verify fail-closed auth & typed JSON error responses (no stack traces)
curl -sS -i <PREVIEW_URL>/api/nova/life/status
curl -sS -i -X POST -H 'Content-Type: application/json' -d '{broken' <PREVIEW_URL>/api/nova/chat
curl -sS -i -H 'Origin: https://untrusted.example' <PREVIEW_URL>/api/health | grep -i 'access-control'
```

### B. Real-Browser Verification Matrix
Test on Desktop Chromium + Mobile Safari/Chrome (or Playwright/DevTools device emulation clearly labeled as emulated vs physical device) at viewports **`360×800`**, **`390×844`**, **`768×1024`**, **`1366×768`**, and **`1920×1080`**:
- **Surfaces:** Homepage (`/`), Explore (`/explore`), Workspace (`/workspace`), NOVA Chat (`/chat`), Earth Intelligence Lab (`/explore/earth`), Hypothesis Forge (`/explore/research` / workspace), CosmoVision (`/cosmovision`), Community (`/explore/community`), 3D/AR (`/explore/3d`), Settings (`/settings`).
- **Languages:** Switch `en` → `si` → `ta` across Explore & Workspace; verify zero raw keys or clipped overflow.
- **`Permissions-Policy` SPA Test (`QA6-3`):**
  1. Direct load `/chat` → verify `Permissions-Policy: camera=()` in DevTools Network → SPA-navigate to `/explore/3d` → attempt AR camera toggle and record whether browser blocks `getUserMedia` until reload.
  2. Direct load `/explore/3d` → verify `Permissions-Policy: camera=(self)` → SPA-navigate to `/chat` → confirm zero camera activity and tracks cleaned up.
- **10-Step PWA & Offline Lifecycle:**
  1. Fresh profile first visit → verify NO spurious reload on initial SW activation (`hadController === false`).
  2. DevTools → Application → Service Workers: confirm `/sw.js` active and `160` precache entries populated.
  3. Second visit reload → confirm fast static shell load & zero console errors.
  4. Toggle DevTools Network **Offline**.
  5. Navigate static routes (`/`, `/explore`, `/workspace`) → confirm app shell loads offline.
  6. Trigger private/live APIs (`/api/health`, `/api/nova/config`, `/api/workspace/config`, `/api/earth/health`) while offline → confirm `NetworkOnly` fails cleanly and Cache Storage holds **zero** private API responses.
  7. Toggle **Online** → confirm tiles/APIs recover cleanly and freshness badges update from cached/offline to live.
  8. Deploy a second preview revision → reload open tab → confirm new SW activates cleanly and reloads once.
  9. Inspect Cache Storage → confirm old workbox precache revision removed (`cleanupOutdatedCaches`).
  10. Block a lazy chunk request in DevTools → confirm `SurfaceErrorFallback` renders with `role="alert"`, `Reference: err-...`, bounded retry (caps at 2 → Reload page), and working Home/Workspace links.

---

## 6. Safe Cleanup Steps After Staging Verification

1. Delete any synthetic test rows/files and the synthetic QA user from the **staging** Supabase project.
2. Delete the temporary staging Supabase project (or branch) if it is no longer needed, and remove any branch-scoped Preview env var overrides from Vercel.
3. Cancel or expire temporary Preview deployments if desired (Vercel auto-expires after 30 days per project settings).
4. Confirm zero changes were made to `main`, production env vars, DNS, or the `spce` production database.
