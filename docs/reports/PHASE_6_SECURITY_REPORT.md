# COSMORA — Phase 6 Security, Deployment & Dependency Health Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Scope:** Deployment configuration consistency, static/dynamic header alignment, secret/log hygiene, and dependency/maintenance audit.

---

## 1. Deployment & Security Header Consistency Audit

### Baseline Gap Found (`7ab5954`)
- Express (`server/securityHeaders.ts`) sent full defense-in-depth headers on `/api/*` and standalone server responses, whereas Vercel static CDN responses (`vercel.json` `/(.*)`) sent **only** `Permissions-Policy`, omitting `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`, and `Cross-Origin-Opener-Policy`.

### Minimal Safe Fix Applied
- Added `Cross-Origin-Opener-Policy: same-origin-allow-popups` to `server/securityHeaders.ts` and aligned `vercel.json`'s `/(.*)` catch-all header block with all five baseline headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`).
- Preserved all Phase 4.2 route-scoped `Permissions-Policy` rules verbatim: default-deny `camera=()` everywhere, narrow `camera=(self)` allowlist solely on `/`, `/explore`, `/explore/home`, `/explore/3d`.
- Added `Cache-Control: public, max-age=0, must-revalidate` for `/sw.js` and `/registerSW.js`.
- Verified `api/index.js` rebuilds deterministically (`npm run check:bundle` → PASS, `1.0mb`).

---

## 2. Secret, Env & Log Hygiene Audit

| Check | Result |
| --- | --- |
| `npm run audit:env` | **PASS** — `49` variables documented (`LOG_LEVEL` added to `.env.example`), `0` undocumented, `0` browser-reachable secrets |
| Browser `process.env` leak check | **PASS** — `src/lib/observability.ts` and `src/lib/diagnostics.ts` use Vite `import.meta.env` exclusively |
| Server/client log redaction (`P6-1`, `P6-6`) | **PASS** — strips Bearer/Basic, Gemini/OpenRouter/Arena/Supabase keys, JWTs, query keys, emails, and credential/prompt fields |
| Production `dist/assets/*.js` secret scan | **PASS** — `0` embedded secrets (only `@supabase/supabase-js` SDK's own `startsWith('sb_secret_')` validator) |
| Error response leakage (`P6-2`) | **PASS** — malformed JSON and 5xx errors return typed JSON `{ error, code, requestId }` with `Cache-Control: no-store` and zero stack traces |

---

## 3. Dependency & Maintenance Health Audit

No bulk upgrades or major framework migrations were performed (per Phase 6 policy). Current audited state:

| Metric | Measured Result | Assessment |
| --- | --- | --- |
| Direct runtime dependencies | `33` packages (`react@19.3.1`, `vite@8.3.8`, `three@0.183.2`, `express@4.21`, `@supabase/supabase-js`, `leaflet`, `recharts`, `gsap`, `framer-motion`, etc.) | Healthy |
| Direct devDependencies | `13` packages (`typescript`, `vite-plugin-pwa`, `@electric-sql/pglite`, `jsdom`, `@types/*`, `tailwindcss`, `autoprefixer`) | Healthy (`autoprefixer` is low-risk legacy devDep alongside Tailwind v4; retained untouched to avoid churn) |
| Security overrides | `glob: ^14.0.6`, `minimatch: ^11.0.8` | Active & verified safe with `check:pwa` (`160` entries) |
| `npm audit --json` | **`0` vulnerabilities** (`0` critical / high / moderate / low) across `832` total packages | **CLEAN** |
| Potentially unreferenced runtime deps | `react-is` — confirmed required peer dependency for `recharts` under React 19 | **Keep** (not unused) |
| Duplicate version check (`npm ls three react react-dom`) | Single deduped `react@19.3.1` & `react-dom@19.3.1`; `stats-gl@2.4.2` inside `@react-three/drei` declares nested `three@0.170.0`, already neutralized at bundle time by `vite.config.ts` `resolve.alias.three` + `dedupe: ['three']` | **Mitigated** |
| Script & lockfile hygiene | `package-lock.json` present; `npm test` now runs **53 stages** (`lint` + `test:phase6` + all existing suites); `check:diagnostics` added | Reproducible |

---

## 4. Boundaries (`BLOCKED` / `NOT MODIFIED`)

- Production Vercel deployment, production environment variables, DNS/domain configuration, and live Supabase database migrations were **NOT modified** in Phase 6.
- Live third-party API endpoints and hosted Vercel edge headers remain **`BLOCKED`** / **`NOT MEASURED`** until live post-deployment verification.
