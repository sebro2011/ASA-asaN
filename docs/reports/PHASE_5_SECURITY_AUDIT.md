# COSMORA — Phase 5 Security Audit

- **Date:** 2026-11-26
- **Branch / Base Commit:** `arena/0aa823f7-asa-asan` (`c939dff`)
- **Critical Findings:** **0 (`CRITICAL`)**
- **Summary:** No critical vulnerabilities were discovered. One `MEDIUM` exported-HTML URL scheme injection defense-in-depth gap (`P5-3`) and six `LOW` `rel="noopener noreferrer"` consistency upgrades (`P5-7`) were identified, remediated, and locked with automated regression tests. All security headers, CORS restrictions, secret boundaries, SSRF controls, rate limiters, Guardian/L.I.F.E. fail-closed authentication, dependency posture, and Supabase RLS schemas passed verification.

---

## 1. Security Findings & Remediation Summary

| ID | Severity | Location | Finding | Remediation | Regression Test |
| --- | --- | --- | --- | --- | --- |
| `P5-3` | `MEDIUM` | `src/lib/forge/passport.ts:388,425,442` | `passportToHtml()` HTML-escaped `item.sourceUrl`, `source.documentationUrl`, and `image.wmsUrl`, which blocks `<script>` tags but still allowed `javascript:` or `data:` URI schemes inside `<a href>` / `<img src>` attributes of exported standalone HTML Evidence Passports. | Added `safeHttpUrl()` protocol allowlist (`http:` / `https:` only). Non-HTTP(S) links render as plain escaped `<span>` text; non-HTTP(S) image URIs omit the `<img>` tag. | `scripts/test-phase5-integration-security.mjs` (`P5-3`) |
| `P5-7` | `LOW` | `NasaNewsFeed.jsx:252,420`, `AnalystPanel.tsx:511`, `ProvenancePanel.tsx:63`, `SriLankaWatch.tsx:213`, `ExportHtmlModal.tsx:109` | Six `target="_blank"` anchors used `rel="noreferrer"` without explicit `noopener`. | Upgraded all six to `rel="noopener noreferrer"` for universal consistency across modern browsers and legacy WebViews. | `scripts/test-phase5-integration-security.mjs` (`P5-7` repo-wide scan) |

*(Note: `P5-2` in `ForgeSurface.tsx:505` fixed the broken Print Passport window by opening `window.open('', '_blank')` and immediately setting `win.opener = null` before writing the sanitized `passportToHtml` document, preserving reverse-tabnabbing protection without breaking print functionality.)*

---

## 2. HTTP Security Headers & Route-Scoped `Permissions-Policy`

Verified live against Express (`server.ts` with `NODE_ENV=production`) and verified in `vercel.json` + `server/securityHeaders.ts`:

- `Content-Security-Policy`: Strict `default-src 'self'`, `frame-ancestors 'self'`, zero inline `<script>` in `index.html` (`/theme-boot.js` externalized).
- `Strict-Transport-Security`: Emitted when `NODE_ENV === 'production'` (`max-age=...`).
- `X-Content-Type-Options`: `nosniff`
- `X-Frame-Options`: `SAMEORIGIN`
- `Referrer-Policy` & `Cross-Origin-Opener-Policy`: Enforced on every response.
- `Permissions-Policy` (Phase 4.2 least-privilege preservation verified):
  - `/explore` (AR-capable Explore route): `camera=(self), microphone=(), geolocation=(), payment=(), usb=()`
  - `/chat` and `/api/health` (non-AR routes): `camera=(), microphone=(), geolocation=(), payment=(), usb=()`

---

## 3. CORS Policy Verification

- Audited `server/cors.ts` and verified live under `NODE_ENV=production`:
  - Cross-origin request with untrusted `Origin: https://evil.example.com` receives **no** `Access-Control-Allow-Origin` header (`undefined`).
  - Same-host `Origin` receives `Access-Control-Allow-Origin` grant alongside `Vary: Origin`.
  - Allowlisted hosts (`CORS_ORIGINS` + Vercel preview/production platform hostnames) are normalized via `URL.host` parsing.

---

## 4. Secrets, Environment Variables & Built Bundle Hygiene

- **`npm run audit:env`:** `48` environment variables tracked; **`0` undocumented**, **`0` leaked** into `src/`.
- **Client `dist/` bundle secret scan:** Scanned built `dist/assets/*.js` for `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `ARENA_API_KEY`, `GUARDIAN_ADMIN_TOKEN`, `CRON_SECRET`, `FIRMS_MAP_KEY`, `AIza...`, `sk-or-...`, `sb_secret_...`: **`0` secrets present** (only user-facing setup hint strings naming `EARTHDATA_BEARER_TOKEN`, `NOAA_CDO_TOKEN`, and `NASA_API_KEY`).
- **Publishable key guard (`server/communityVideos.ts:157` & `server/workspaceCloudConfig.ts`):** Explicitly validates `sb_publishable_` prefix or legacy JWT `role === 'anon'` before returning any Supabase key to the browser, preventing accidental exposure of a service-role key even under operator misconfiguration.
- **Server-side redaction:** `server/nasaRoutes.ts` (`redactApiKeys`), `server/novaDiagnostics.js` (`redactReason`), and `server/guardian/security.ts` (`SECRET_ENV_NAMES` scrubbing) strip credentials before logs or error payloads leave the process.

---

## 5. Dependency Vulnerability Scan (`npm audit`)

- **`npm audit --omit=dev --json` (387 production packages):** `0` critical, `0` high, `0` moderate, `0` low (**0 total vulnerabilities**).
- **`npm audit --json` (832 total production + dev packages):** `0` critical, `0` high, `0` moderate, `0` low (**0 total vulnerabilities**).

---

## 6. XSS, DOM Injection & SSRF Audit

- **Dangerous DOM/JS sinks scan across `src/`:**
  - `eval(`, `new Function(`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `dangerouslySetInnerHTML`: **0 occurrences** in production components.
  - `document.write`: Present only in `ForgeSurface.tsx:515` writing strictly escaped, URL-sanitized `passportToHtml(passport)` into a detached `win.opener = null` print window.
  - `MessageBody.tsx` (NOVA chat markdown renderer): Uses `react-markdown` + `remark-gfm` **without** `rehype-raw` and enforces `ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])` on all links and image-links, opening with `rel="noopener noreferrer"`.
  - `ArModelViewer.jsx`: Validates user-supplied 3D model URLs via `isSafeModelUrl()` (strict `https://` or local `/models/...` ending in `.glb`/`.gltf`).
- **SSRF audit across all `server/` `fetch()` calls:**
  - Audited every `fetch()` and `fetchWithTimeout()` invocation across `server.ts` and `server/**`. Every outbound request targets either a hardcoded upstream origin (`api.nasa.gov`, `power.larc.nasa.gov`, `gibs.earthdata.nasa.gov`, `cmr.earthdata.nasa.gov`, `firms.modaps.eosdis.nasa.gov`, `api.wheretheiss.at`, `www.youtube.com/watch?v=<11-char-id>`, `openrouter.ai`, `generativelanguage.googleapis.com`), a strict static allowlist (`KNMI_ALLOWLIST`), or a validated HTTPS operator-configured Supabase origin. Zero arbitrary-URL SSRF vectors exist.

---

## 7. Authentication, Authorization & Rate-Limiting Boundaries

- **COSMORA Guardian (`server/guardian/security.ts`, `routes.ts`):**
  - Constant-time token comparison (`sha256` + `crypto.timingSafeEqual` + length check).
  - Fail-closed when `GUARDIAN_ADMIN_TOKEN` / `CRON_SECRET` are unset (`403 GUARDIAN_LOCKED` / `503`). Verified live via HTTP (`POST /api/guardian/run` → `403`, `POST /api/guardian/recovery` → `403`, `GET /api/guardian/cron` → `503`).
- **NOVA L.I.F.E. (`server/life/auth.js`):**
  - Verifies browser bearer tokens live against `${SUPABASE_URL}/auth/v1/user` with `redirect: 'error'` and 5s timeout, enforcing single-owner `NOVA_LIFE_OWNER_ID`. Loopback unauthenticated mode is strictly disabled in production (`NODE_ENV === 'production' || VERCEL === '1'`) or whenever any Supabase variable is set. Verified live via HTTP (`GET /api/nova/life/status` → `401`).
- **Rate Limiting & Payload Caps:**
  - `express.json({ limit: '256kb' })` global JSON ceiling.
  - Consolidated NOVA chat limiter (`15/min` across all 4 aliases), translate (`15/min`), community (`20/min`), YouTube meta (`30/min`), Mars (`60/min`), L.I.F.E. (`120/min`), plus per-route Earth, News, and Forge limiters — all using memory-bounded maps.
  - `GET /api/nova/diagnostics` enforces internal cooldowns (`10s` probe, `30s` chat) and redacts keys.

---

## 8. Supabase Database Schema & Row Level Security (RLS) Audit

Programmatically verified across `supabase/cosmovision.sql` and all 8 non-rollback migrations in `supabase/migrations/`:

| SQL File | Tables Created | Tables with RLS Enabled | Unpinned `SECURITY DEFINER` Functions | Status |
| --- | --- | --- | --- | --- |
| `supabase/cosmovision.sql` | 4 | 4 | 0 | **PASS** |
| `20261105000000_nova_workspace.sql` | 9 | 9 | 0 | **PASS** |
| `20261105000001_nova_workspace_storage.sql` | 0 (`storage.objects` RLS enabled) | — | 0 | **PASS** |
| `20261106000000_nova_search.sql` | 0 | — | 0 | **PASS** |
| `20261107000000_nova_knowledge_rag.sql` | 1 | 1 | 0 | **PASS** |
| `20261108000000_nova_life.sql` | 13 | 13 | 0 | **PASS** |
| `20261112000000_guardian.sql` | 6 | 6 | 0 | **PASS** |
| `20261123000000_community_foundation.sql` | 12 | 12 | 0 | **PASS** |
| `20261123000001_community_direct_messages.sql` | 5 | 5 | 0 | **PASS** |
| **Total** | **50** | **50 (100%)** | **0** | **PASS** |

- **No RLS migration changes required.** Live production database verification remains **`BLOCKED`** (no production DB credentials in sandbox, and destructive/production DB execution is prohibited).
