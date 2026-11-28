# COSMORA — Phase 5 System Integration, API, AI, Community, Mobile, AR/3D & i18n Audit

- **Date:** 2026-11-26
- **Branch / Base Commit:** `arena/0aa823f7-asa-asan` (`c939dff`)
- **Methodology:** Evidence-based code inspection, live in-process Express HTTP probes (`127.0.0.1:0`), JSDOM destination verification (`verify:explore`), exhaustive `.jsx` identifier checking (`tsc --noEmit --allowJs --checkJs`), dictionary parity checks, and automated regression tests.
- **Verification Boundaries:** Outbound sandbox networking is restricted to GitHub, npm, and PyPI; no headless Chromium/Playwright/WebKit binaries or physical Android/iOS hardware are installed in the sandbox. All live external third-party API calls (NASA, NOAA, OpenRouter, Gemini, YouTube, Supabase cloud) and real-device UX/AR sessions are honestly recorded as **`BLOCKED`** or **`NOT MEASURED`**.

---

## 1. End-to-End Integration & Routing Audit

### 1.1 Explore Destinations (`verify:explore`) & `.jsx` Identifier Audit

- **Baseline defect found (`P5-1` — `HIGH`, Reproducible Runtime Crash):**
  - **File:** `src/components/NASANewsExplorer.jsx:587`
  - **Reproducible Evidence:** Running `npm run verify:explore` crashed the `news` destination with `ReferenceError: lang is not defined`. An exhaustive `npx tsc --noEmit --allowJs --checkJs --pretty false` sweep filtered for `TS2304`/`TS2552` across every `.jsx` file in the repository confirmed `NASANewsExplorer.jsx(587,40)` was the **sole** undefined-identifier bug in the entire `.jsx` tree.
  - **Root Cause:** Line 61 declares `const currentLang = (i18n.language || 'en').slice(0, 2);`, whereas line 587 passed undeclared `lang` into `<GlassModal closeLabel={a11yLabel('close', lang)} />`.
  - **Fix Applied:** Changed `a11yLabel('close', lang)` to `a11yLabel('close', currentLang)`.
  - **Post-Fix Verification:** Re-running `npm run verify:explore` rendered all **15 / 15 Explore destinations** (`home`, `community`, `space-shorts`, `apod`, `3d`, `missions`, `news`, `quiz`, `earth`, `epic`, `iss`, `asteroids`, `exoplanets`, `launch`, `saved`) with `0` errors, `0` empty views, and `news` producing 3,276 characters of localized content cleanly. Legacy `/cosmovision` → `space-shorts` alias resolved properly.

### 1.2 Hypothesis Forge Print Export (`P5-2` — `MEDIUM`, Broken Feature in Real Browsers)

- **File:** `src/features/hypothesis-forge/ForgeSurface.tsx:503-513`
- **Reproducible Evidence:** `printPassport()` invoked `const win = window.open('', '_blank', 'noopener,noreferrer')`, then immediately guarded `if (!win) return;` before calling `win.document.write(passportToHtml(passport))`. Under the HTML Living Standard, passing `noopener` or `noreferrer` in `windowFeatures` guarantees `window.open()` returns `null`, making printing unreachable in Chrome, Firefox, Safari, and Edge.
- **Fix Applied:** Changed to `window.open('', '_blank')`, immediately severed reverse tabnabbing via `try { win.opener = null; } catch {}`, and wrapped writing with `win.document.open(); win.document.write(passportToHtml(passport)); win.document.close();` prior to `win.focus(); win.print();`.

---

## 2. Backend API Integration & Reliability Matrix

Verified against the live Express application (`server.ts`) booted on `127.0.0.1:0` with `NODE_ENV=production` (no mocked Express handlers):

| Endpoint | Verified Behavior (In-Process Live HTTP) | External Upstream Live Probe | Status |
| --- | --- | --- | --- |
| `GET /api/health` | `200 OK` `{ status: "ok" }`, full security headers + HSTS + `camera=()` | N/A (local) | **PASS** |
| `GET /explore` vs `GET /chat` | Route-scoped `Permissions-Policy`: `camera=(self)` on `/explore`, `camera=()` on `/chat` | N/A | **PASS** |
| `GET /api/nova/config` | `200 OK`, no secrets leaked | N/A | **PASS** |
| `POST /api/nova/chat` (`provider: "local"`, `en`/`si`/`ta`) | `200 OK` across all 3 languages; empty `messages: []` rejected with `400` | External Gemini/OpenRouter/Arena calls | **PASS (local) / BLOCKED (external)** |
| `GET /api/nova/diagnostics` | Internal cooldowns (`10s` probe, `30s` chat) + secret redaction verified in code | Live upstream probes | **PASS (static) / BLOCKED (external)** |
| `GET /api/earth/health` & validation | `200 OK`; invalid lat/lon (`999`) → `400`; invalid KNMI id (`evil`) → `400` | NASA POWER / GIBS / NOAA / CMR | **PASS (local) / BLOCKED (external)** |
| `GET /api/guardian/health` & admin routes | `GET /health` `200 OK`; unauthenticated `POST /run` (`403`), `POST /recovery` (`403`), `GET /cron` (`503`) fail closed | N/A | **PASS** |
| `GET /api/nova/life/status` | Unauthenticated request fails closed (`401`) | Supabase Auth live check | **PASS (fail-closed) / BLOCKED (live)** |
| `GET /api/workspace/config` & `/api/community/config` | `200 OK`, publishable-key-only check (`isPublishableKey`); invalid community category → `400` | Live Supabase project | **PASS (local) / BLOCKED (live)** |
| `GET /api/youtube/meta` | Non-YouTube URL rejected (`400`); 11-char ID allowlist + 15s timeout + rate limit (`30/min`) | Live YouTube watch page | **PASS (local) / BLOCKED (external)** |
| `GET /api/forge/catalogue` & `POST /api/forge/investigate` | Catalogue `200 OK`; empty investigate body → `400` | External NASA/NOAA connectors | **PASS (local) / BLOCKED (external)** |
| `GET /api/does-not-exist-phase5` | JSON `404` `{ error: "Not found", code: "NOT_FOUND" }` (never HTML) | N/A | **PASS** |

- **Server-side resilience verified in source & existing tests:**
  - `server/nasaRoutes.ts`: Explicit `AbortController` timeouts (`fetchJsonWithBudget`, `fetchSwpcJson`), `redactApiKeys` stripping `api_key=...`, `normaliseApodMedia` upgrading HTTP to HTTPS and dropping non-HTTP(S) URLs, `isDegradedApodRecord` blocking NASA logo fallback records, bounded TTL caches.
  - `server/spaceNews.ts`: Explicit `UPSTREAM_TIMEOUT_MS`, `httpUrl()` protocol allowlist, bounded cache (`MAX_CACHE_ENTRIES = 60`), per-IP rate limiting (`30/min`).
  - `server/requestRateLimit.ts`: Per-route bounded maps (`5,000` prune threshold, `10,000` hard cap) keyed by resolved `req.ip` with `TRUST_PROXY` support.

---

## 3. NOVA AI Reliability Audit

- **Provider Priority & Timeout Architecture (`server/novaChat.js`):**
  - Preserved untouched: bounded per-attempt timeout (`15s`), automatic chain budget (`25s`), local fallback reserve (`1.2s`), retry only on transient `RETRYABLE_FAILURES` (never silently masking client errors or rejected keys), `sanitizeUntrusted` prompt hygiene, and deterministic local space engine fallback (`en`/`si`/`ta`).
- **Defect Found & Fixed (`P5-4` — `MEDIUM`, Composer Deadlock & Unaborted Unmount Fetch):**
  - **File:** `src/workspace/chat/ChatSurface.tsx:220-415`
  - **Root Cause:** `requestReply()` had no `try / finally` wrapping `retrieveEvidence()`, `sendChat()`, and `thread.append()`, so any thrown exception (e.g., IndexedDB/storage failure or retrieval error) left `sending === true` permanently, locking the composer. In addition, navigating away mid-request never aborted `abortRef.current`.
  - **Fix Applied:** Added unmount cleanup `useEffect(() => () => { abortRef.current?.abort(); }, [])`, wrapped `requestReply` in `try { ... } catch { ... } finally { if (abortRef.current === controller) abortRef.current = null; setSending(false); }`, and extended the `try / catch` in `send()` to include user `thread.append`.

---

## 4. Supabase & Community Integration Audit

- **Authentication & Realtime Lifecycle (`src/auth/AuthProvider.tsx`, `src/community/`):**
  - `AuthProvider.tsx` subscribes via `client.auth.onAuthStateChange` and unsubscribes cleanly on unmount (`line 253`). No leaked Supabase Realtime channels exist in `src/`.
  - `server/communityVideos.ts` verifies every bearer token live via `client.auth.getUser(token)` (never trusts decoded JWT claims), validates `isPublishableKey()` so a service-role key can never be returned by `/config`, enforces per-IP + RPC rate limits, and validates UUIDs/categories/lengths.
- **Defect Found & Fixed (`P5-5` — `LOW`, Stuck Loading State on Network Rejection):**
  - **File:** `src/community/CommunityPage.tsx:44-62`
  - **Root Cause:** `refresh()` checked `{ error }` results from Supabase but lacked a `try / catch` around `await client.from(...)` / `client.rpc(...)`. A thrown network rejection left `loading === true` indefinitely instead of showing the retryable unavailable screen.
  - **Fix Applied:** Wrapped `refresh()` body in `try { ... } catch { setUnavailable(true); setLoading(false); }`.
- **Live Cloud Auth/CRUD Verification:** **`BLOCKED`** — no live production Supabase project credentials are injected in the sandbox; SQL schema & RLS policies are verified offline via PGlite (`test:community`, `test:workspace-sql`, `test:life-sql`) and our Phase 5 SQL RLS gate.

---

## 5. AR / WebXR / 3D Functional Regression Audit

- **Phase 4 & Phase 4.2 Contracts Preserved 100%:**
  - Route-scoped `Permissions-Policy` grants `camera=(self)` strictly on AR-capable Explore routes (`/`, `/explore`, `/explore/*`) and denies `camera=()` on non-AR routes (`/chat`, `/api/*`, etc.) in both `server/securityHeaders.ts` and `vercel.json`. `microphone=()`, `geolocation=()`, `payment=()`, `usb=()` remain denied everywhere.
  - `ARStarMap.jsx` activates `getUserMedia` strictly on explicit user button click and cleanly stops all tracks (`getTracks().forEach(track => track.stop())`) with guarded `playResult?.catch`.
  - `ArModelViewer.jsx` validates custom 3D model URLs via `isSafeModelUrl()` (allowing only `https://` or local `/models/...` `.glb`/`.gltf`), respects `prefers-reduced-motion`, and exposes localized fallback/QR flows.
  - `SpaceLab3D.jsx` and `CelestialLab3D.jsx` preserve `createCameraTweenController(invalidate)` with `onUpdate: () => invalidate()` and `prefers-reduced-motion` guards.
  - All existing 3D/AR/WebGL test stages (`test:3d-foundation`, `test:hero-earth`, `test:lab-3d`, `test:spacecraft-ar`, `test:exoplanet-final3d`, `test:phase4-webgl-perf`, `test:phase4-2-remediation`) continue passing unchanged.
- **Real-Device AR / WebXR Validation:** **`NOT MEASURED` / `BLOCKED`** — requires physical Android (ARCore / Scene Viewer) and iOS (ARKit / Quick Look) devices.

---

## 6. Mobile & Accessibility (A11y) Audit

- **Automated Checks:**
  - `test:a11y` (`test-a11y-controls.mjs`, `test-a11y-icon-buttons.mjs`), `test:contrast` (`test-contrast-tokens.mjs`), and `test:focus-trap` (`test-focus-trap.mjs`) all verify accessible labels, contrast tokens, and modal focus trapping.
  - `<main id="main-content">` landmark present on Explore (`src/explore/ExploreApp.tsx:385`); `sr-only` live regions and form labels verified across `ChatSurface.tsx`, `HomeSurface.tsx`, `StarLibrarySurface.tsx`, `AiStatusCard.tsx`.
  - `prefers-reduced-motion` honored across all 3D viewers, CSS stylesheets (`tokens.css`, `workspace.css`, `liquid-glass.css`, `hypothesis-forge.css`, `forge-research.css`, `guardian.css`, `spaceShorts.css`), and `ExploreApp.tsx`.
  - Fixing `P5-1` restored the localized modal close `aria-label` in `NASANewsExplorer.jsx`.
- **Real Mobile Viewport / Screen Reader Testing:** **`NOT MEASURED`** — no real browser/screen-reader binaries in sandbox.

---

## 7. Multilingual (`en` / `si` / `ta`) Internationalization Audit

- **Dictionary Parity (`src/i18n/{en,si,ta}/index.ts`):**
  - Programmatically audited `enTranslation`, `siTranslation`, and `taTranslation`:
    - **Total keys:** `1,782` (`en`), `1,782` (`si`), `1,782` (`ta`)
    - **Missing keys:** `0`
    - **Extra keys:** `0`
    - **Empty values:** `0`
    - **Unresolved `t('...')` calls across `src/`:** `0`
    - **Asymmetric inline `lang === 'si'` vs `lang === 'ta'` branches in `src/`:** `0`
- **Informational Observations (Low Priority, Preserved):**
  - Three technical loanword keys currently match English text: `wsChatProvider_auto` (`"Auto"` in `si`/`ta`), `wsFieldSeeing` (`"Seeing"` in `si`/`ta`), and `sfUrl` (`"YouTube URL"` in `ta`). Documented for future localization polish without altering existing translations.
- **NOVA Local AI Trilingual Output:** Verified via live HTTP `POST /api/nova/chat` (`provider: "local"`) for `lang: "en"`, `lang: "si"`, and `lang: "ta"` — all three return `200 OK` with language-appropriate responses.
