# COSMORA — Phase 7.2 Real-World QA Report

**Date:** 2026-11-26  
**Branch:** `arena/0aa823f7-asa-asan`  
**Verified Commit:** `ecd9f720ee606f471c627018ede872c7c307186a`  
**Execution Mode:** Read-only verification & empirical audit — zero application source code modified, zero deployments triggered, zero production database mutations, zero secrets exposed.

---

## 1. Executive Summary of Test Outcomes

| Section | Total Checks | `PASS` | `FAIL` | `BLOCKED` | `NOT MEASURED` | `NOT APPLICABLE` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **A1 — Preflight & Automated Baseline** | 6 | 6 | 0 | 0 | 0 | 0 |
| **A2 — Local Prod HTTP Runtime (Supporting)** | 5 | 5 | 0 | 0 | 0 | 0 |
| **A2 — Real Browser Surfaces & Flows** | 14 | 0 | 0 | 0 | 14 | 0 |
| **A3 — Screen Readers, Zoom/Reflow & Keyboard** | 19 | 0* | 0 | 0 | 19 | 0 |
| **A4 — PWA Artifacts (Supporting)** | 3 | 2 | 1† | 0 | 0 | 0 |
| **A4 — Desktop Browser & Physical Mobile PWA/Device** | 13 | 0 | 0 | 0 | 13 | 0 |
| **A5 — Staging, Edge Config & External Integrations** | 5 | 0 | 1‡ | 4 | 0 | 0 |
| **A6 — Historical Limitations (`HIST-1`–`HIST-5`)** | 5 | 1 (Resolved) | 4 (Still Present) | 0 | 0 | 0 |

\* Supporting automated jsdom/ARIA tests (`test:phase7-1` 12/12, `test:a11y` 12/12, `test:contrast` 7/7, `test:focus-trap` 3/3) all `PASS`, but are deliberately **excluded** from real-browser / screen-reader `PASS` counts so automated DOM assertions are never misrepresented as real-browser or AT verification.  
† `A4-ART-03` (`FAIL` — non-blocking configuration/lifecycle defect): Dual service-worker registration (`registerSW.js` injected by `vite-plugin-pwa` AND `src/main.tsx:78-94`) combined with unprompted `window.location.reload()` on `controllerchange` (`src/main.tsx:75`) and `18` legacy `.woff` files precached alongside `23` `.woff2` files (`7.79 MiB` total precache across `160` entries).  
‡ `A5-05` (`FAIL` — deployment header parity defect found by static config audit): `vercel.json` omits `Content-Security-Policy` on CDN-served static HTML routes (whereas `server/securityHeaders.ts` enforces strict CSP on Express/API routes) and restricts `Permissions-Policy: camera=(self)` to `/`, `/explore`, `/explore/home`, `/explore/3d` — omitting `/explore/ar` (where `ARStarMap.jsx:460` invokes `getUserMedia`).

---

## 2. A1 — Preflight Verification Results

| Test ID | Check | Status | Measured Evidence |
| --- | --- | :---: | --- |
| `A1-01` | Clean working tree (`git status --short`) | `PASS` | Only untracked `?? dev-dist/` present prior to report creation; zero modified tracked files |
| `A1-02` | Branch & HEAD commit match Phase 7.1 | `PASS` | Branch `arena/0aa823f7-asa-asan`; HEAD `ecd9f720ee606f471c627018ede872c7c307186a` |
| `A1-03` | Prior milestone commit chain intact | `PASS` | `git log --oneline` confirms `1bc1051` → `384996a` → `ecd9f72` |
| `A1-04` | `dev-dist/` preserved untouched | `PASS` | `dev-dist/` unchanged (`Nov 27 10:26`, 3 files: `registerSW.js`, `sw.js`, `workbox-8c364c36.js`) |
| `A1-05` | Phase 7.1 final report & automated baseline spot-check | `PASS` | Re-ran `test:phase7-1` (`12/12`), `test:a11y` (`12/12`), `test:contrast` (`7/7`), `test:focus-trap` (`3/3`), `check:pwa` (`160` entries, `13.0 kB` SW, `0` inline scripts), `audit:env` (`49` vars, `0` browser secrets) — all `PASS` |
| `A1-06` | Trilingual i18n dictionary parity (`en`/`si`/`ta`) | `PASS` | Verified live via `tsx`: `1,809` keys in `en`, `1,809` in `si`, `1,809` in `ta`; `0` missing, `0` extra |

---

## 3. A2 — Real Browser Testing & Local Production Runtime Verification

### 3.1 Supporting Local Production HTTP Verification (Real `dist/` via `NODE_ENV=production` `server.ts`)

An ephemeral production server (`NODE_ENV=production PORT=34721 node --import tsx server.ts`) was started against the real built `dist/` artifacts and cleanly terminated after verifying 21 live HTTP endpoints:

| Test ID | Target | Status | Measured Evidence |
| --- | --- | :---: | --- |
| `A2-HTTP-01` | SPA routes (`/`, `/explore`, `/explore/earth`, `/explore/ar`, `/workspace`, `/chat`, `/forge`, `/cosmovision`, `/settings`, `/search`, `/profile`) | `PASS` | All 11 routes returned `200 OK`, `text/html; charset=UTF-8`, `3,513` bytes containing `<div id="root">`, `Cache-Control: public, max-age=0`, and `Content-Security-Policy` |
| `A2-HTTP-02` | PWA & boot assets (`/sw.js`, `/manifest.json`, `/registerSW.js`, `/theme-boot.js`) | `PASS` | All 4 returned `200 OK` with expected MIME types (`13,267 B`, `1,450 B`, `134 B`, `2,169 B`) and `Content-Security-Policy` |
| `A2-HTTP-03` | Public API health & NOVA config (`/api/health`, `/api/nova/config`) | `PASS` | Both returned `200 OK`, `application/json`, `Cache-Control: public, max-age=60, stale-while-revalidate=120`, and strict CSP |
| `A2-HTTP-04` | Sensitive/private API headers (`/api/gemini-live-token`, `/api/workspace/config`, `/api/guardian/status`) | `PASS` | `/api/gemini-live-token` returned `404` JSON with `Cache-Control: no-store` (`QA7-P2` verified live); `/api/workspace/config` (`200`) and `/api/guardian/status` (`200`) both enforced `Cache-Control: no-store` |
| `A2-HTTP-05` | Unknown API route JSON fallback (`/api/does-not-exist`) | `PASS` | Returned `404` `application/json` (`76 B`), never falling through to SPA `index.html` |

### 3.2 Real Browser Testing Matrix (Sandbox Constraint: Zero Browser Binaries Installed)

A direct probe of `PATH`, `node_modules`, and the container filesystem confirmed **no Chromium, Chrome, Firefox, or WebKit binary and no Playwright/Puppeteer installation exist in this sandbox**. Per evidence-honesty rules, every real-browser test below is marked `NOT MEASURED`:

| Test ID | Surface / User Flow | Status | Real-Browser Gap & Supporting Evidence / Watch Items |
| --- | --- | :---: | --- |
| `A2-BR-01` | Home (`/`) — hero Earth, APOD/ISS/NeoWs tiles, Liquid Glass rendering | `NOT MEASURED` | No real browser engine. Live HTTP returns `200` SPA shell; automated `test:home-cards` & `test:resilience` pass in jsdom. |
| `A2-BR-02` | Explore (`/explore`, `/explore/earth`, `/explore/3d`, `/explore/ar`) | `NOT MEASURED` | No real browser engine. Static audit confirms `HIST-1` sync `#page-top` focus race remains in `ExploreApp.tsx:162`. |
| `A2-BR-03` | Workspace (`/workspace`) — modules, theme Light/Dark, layout | `NOT MEASURED` | No real browser engine. Automated `test:workspace-home` & `test:contrast` pass in jsdom/Node. |
| `A2-BR-04` | NOVA Chat (`/chat`, `/chat/:id`) — thread switching, send, fallback chips | `NOT MEASURED` | No real browser engine. `test:phase7-1` (`QA7-1`, `QA7-P1`) passes in jsdom; requires real-browser verification of composer focus & scroll behavior. |
| `A2-BR-05` | Hypothesis Forge (`/forge`) — deep link, draft clamp, exit-to-chat | `NOT MEASURED` | No real browser engine. `test:phase7-1` (`QA7-3`, `QA7-4`) passes in jsdom; requires real-browser scroll & table overflow check. |
| `A2-BR-06` | Earth Intelligence Lab (`/explore/earth`) — POWER charts, LocationComparison, GIBS | `NOT MEASURED` | No real browser engine. `test:phase7-1` (`QA7-2`/`HIST-5`, `QA7-6`) passes in jsdom; requires real-browser Leaflet/GIBS tile & chart render check. |
| `A2-BR-07` | Chart views — Recharts SVG, `ChartFrame`, `Sparkline` | `NOT MEASURED` | No real browser engine. Watch item: `src/ui/ChartFrame.tsx:120` sets `minWidth={280}`, which approaches horizontal overflow inside padded cards at `320px` CSS width (`400%` zoom). |
| `A2-BR-08` | Navigation & deep links — reload, Back/Forward, `document.title` | `NOT MEASURED` | No real browser engine. Live HTTP confirms SPA rewrite returns `200` on all 11 routes; `test:phase7-1` (`QA7-5`) verifies `document.title` logic in jsdom. |
| `A2-BR-09` | Responsive layout (Desktop / Tablet / Mobile / `320px`) | `NOT MEASURED` | No real browser layout engine. Static CSS audit confirms `.fr-table`, `.gd-table`, and `.forge-table` are wrapped in `overflow-x: auto` containers. |
| `A2-BR-10` | Keyboard navigation in rendered browser | `NOT MEASURED` | No real browser engine. Supporting jsdom `test:a11y` (`12/12`) passes, but visual tab order and browser focus scrolling are unverified. |
| `A2-BR-11` | Focus management & visible focus rings | `NOT MEASURED` | No real browser engine. Supporting `test:focus-trap` (`3/3`) passes in jsdom; real browser `:focus-visible` contrast over Liquid Glass requires visual check. |
| `A2-BR-12` | Reduced motion (`prefers-reduced-motion: reduce` + app toggle) | `NOT MEASURED` | No real browser engine. Static CSS audit confirms `@media (prefers-reduced-motion: reduce)` across `tokens.css`, `liquid-glass.css`, `workspace.css`, `hypothesis-forge.css`, `forge-research.css`, `guardian.css`. |
| `A2-BR-13` | Error & loading states (API outage, retry, skeleton, error boundary) | `NOT MEASURED` | No real browser engine. Supporting `test:resilience` & `test:phase6` pass in jsdom. |
| `A2-BR-14` | Language switching (`en` ↔ `si` ↔ `ta`) & font rendering | `NOT MEASURED` | No real browser engine. Dictionary parity `1,809/1,809/1,809` verified; real Sinhala/Tamil glyph shaping, line-height, and button overflow require real browser testing. |

---

## 4. A3 — Accessibility Verification Results

### 4.1 Screen Reader Testing (NVDA, JAWS, VoiceOver, TalkBack)

Physical screen readers cannot run in a headless Linux container. Every check is strictly `NOT MEASURED`:

| Test ID | Screen Reader / Target | Status | Notes & Phase 7.1 Focus Points |
| --- | --- | :---: | --- |
| `A3-SR-01` | NVDA (Windows) — NOVA Chat `QA7-1` & `QA7-P1` live announcements | `NOT MEASURED` | Verify saved-thread switch emits 0 announcements; new reply/error emits exactly 1 announcement via implicit `role="status"` / `role="alert"`. |
| `A3-SR-02` | JAWS (Windows) — NOVA Chat `QA7-1` & `QA7-P1` live announcements | `NOT MEASURED` | Verify JAWS virtual cursor & live-region politeness behavior on `/chat` and `/forge`. |
| `A3-SR-03` | VoiceOver (macOS Safari) — full route & `QA7-1`/`QA7-P1` sweep | `NOT MEASURED` | Verify Safari `backdrop-filter` stacking does not break VoiceOver focus ring or ARIA region discovery. |
| `A3-SR-04` | TalkBack (Android Chrome) — mobile nav, sheets & Chat/Forge | `NOT MEASURED` | Verify mobile bottom bar, sheet focus trap, and gesture swipe traversal. |
| `A3-SR-05` | VoiceOver (iOS Safari) — mobile nav, sheets & Chat/Forge | `NOT MEASURED` | Verify iOS Safari touch exploration and `aria-describedby` form announcements. |
| `A3-SR-06` | Forms & coordinate validation (`LocationComparison`, `QA7-2`, `ForgeSurface`, `QA7-3`) | `NOT MEASURED` | Supporting jsdom test `QA7-2` confirms `aria-invalid`, unique `aria-describedby`, and trilingual messages; speech output unverified. |
| `A3-SR-07` | Charts (`ChartFrame` `QA7-6`, `Sparkline` `HIST-2`) | `NOT MEASURED` | Supporting jsdom test `QA7-6` confirms localized `aria-label` across 6 Earth Lab call sites; note `Sparkline` remains English-only (`HIST-2`). |
| `A3-SR-08` | Navigation landmarks, breadcrumbs (`HIST-3`), skip links | `NOT MEASURED` | Note `TopBar.tsx:71` & `ExploreApp.tsx:422` still emit English `"Breadcrumb"` (`HIST-3`) across `si`/`ta`. |
| `A3-SR-09` | Modals, command palette, drawers & focus restoration | `NOT MEASURED` | Supporting `test:focus-trap` (`3/3`) passes in jsdom; AT virtual-buffer confinement (`aria-modal`) requires real screen-reader verification. |

### 4.2 Zoom & Reflow (`100%` / `200%` / `300%` / `400%`)

| Test ID | Zoom Level | Status | Static CSS Reflow Risk Notes |
| --- | :---: | :---: | --- |
| `A3-ZM-01` | `100%` desktop baseline (`1280×720` / `1440×900`) | `NOT MEASURED` | No real browser layout engine available. |
| `A3-ZM-02` | `200%` zoom (WCAG 1.4.4 Resize Text) | `NOT MEASURED` | No real browser layout engine available. Verify nav bar wrapping in Sinhala/Tamil (`si`/`ta` strings are longer than English). |
| `A3-ZM-03` | `300%` zoom (`~427px` CSS width) | `NOT MEASURED` | No real browser layout engine available. |
| `A3-ZM-04` | `400%` zoom (`320px` CSS width — WCAG 1.4.10 Reflow) | `NOT MEASURED` | **Targeted risk flagged by static CSS audit:** `ChartFrame.tsx:120` enforces `minWidth={280}` inside padded cards (`272px`–`288px` inner width at `320px` viewport). Tables (`.fr-table`, `.gd-table`, `.forge-table`) are safely enclosed in `overflow-x: auto` wrappers. |

### 4.3 Keyboard-Only Navigation

| Test ID | Keyboard Flow | Status | Supporting Automated Evidence (Non-Browser) |
| --- | --- | :---: | --- |
| `A3-KB-01` | Global Tab / Shift+Tab order across AppShell, TopBar, Sidebar, MobileBar | `NOT MEASURED` | `test:a11y` (`12/12`) confirms zero keyboard-unreachable clickable containers and zero unlabeled icon buttons. |
| `A3-KB-02` | Skip-to-content link & Explore tab `#page-top` focus (`HIST-1`) | `NOT MEASURED` | `HIST-1` (`ExploreApp.tsx:162`) remains a documented synchronous focus-lookup timing risk. |
| `A3-KB-03` | Enter / Space activation & Arrow-key tablists | `NOT MEASURED` | `test:a11y` confirms `activateOnKey` handles Enter/Space and prevents Space page scroll. |
| `A3-KB-04` | Escape dismissal & focus restoration on modals, sheets, command palette | `NOT MEASURED` | `test:focus-trap` (`3/3`) verifies trap & restoration logic in jsdom. |
| `A3-KB-05` | Forms & Forge/Chat keyboard submission without focus loss | `NOT MEASURED` | `test:phase7-1` verifies jsdom DOM behavior only. |
| `A3-KB-06` | Focus-ring visibility over Liquid Glass in Dark, Light, and High-Contrast modes | `NOT MEASURED` | `test:a11y` confirms unified focus ring CSS; visual legibility over blurred backdrops requires real browser inspection. |

---

## 5. A4 — PWA & Device Verification Results

### 5.1 PWA Build & Manifest Artifacts (Measured Locally)

| Test ID | Check | Status | Measured Evidence |
| --- | --- | :---: | --- |
| `A4-ART-01` | `dist/manifest.json` structure & icons | `PASS` | Valid JSON (`1,450 B`), `id: "/"`, `display: "standalone"`, `display_override`, `theme_color: "#08090D"`, `192px`/`512px`/maskable icons, linked via `<link rel="manifest" href="/manifest.json">` in `index.html`. |
| `A4-ART-02` | Service worker Workbox `NetworkOnly` private-route exclusion | `PASS` | `vite.config.ts:81-110` & `dist/sw.js` (`13.0 kB`) keep `/api/apod`, `/api/iss`, `/api/asteroids/neows`, `/api/health`, `/api/translate`, `/api/gemini-live-token`, `/api/earth/power`, `/api/earth/health`, `/api/earth/analyst`, `/api/earth/firms*`, `/api/nova/*`, `/api/workspace/*`, `/api/community/*`, `/api/guardian/*`, `/api/forge/*`, `/api/youtube/*` strictly `NetworkOnly` above all caching routes; `navigateFallbackDenylist: [/^\/api\//]`. |
| `A4-ART-03` | SW registration hygiene, update UX & precache efficiency | `FAIL` | **Three non-critical real-world PWA defects found by artifact/code audit:** (1) `vite-plugin-pwa` (`injectRegister: 'script'`) loads `/registerSW.js` while `src/main.tsx:78-94` **also** calls `navigator.serviceWorker.register('/sw.js')` (duplicate registration path); (2) `src/main.tsx:72-76` triggers `window.location.reload()` on `controllerchange` without warning users with unsaved Chat/Forge/Earth Lab drafts; (3) `dist/sw.js` precaches `160` entries (`7.79 MiB`) including `18` legacy `.woff` font files alongside `23` `.woff2` files (wasting mobile bandwidth & quota). |

### 5.2 Desktop Browser Emulation vs. Physical Mobile Devices (Explicitly Separated)

| Test ID | Environment | Check | Status | Reason |
| --- | --- | --- | :---: | --- |
| `A4-DESK-01` | Desktop Browser Emulation | PWA Installability prompt & standalone window | `NOT MEASURED` | No real Chromium/Edge/Safari browser in sandbox |
| `A4-DESK-02` | Desktop Browser Emulation | Offline app-shell fallback across routes | `NOT MEASURED` | No real browser Service Worker / Cache Storage runtime |
| `A4-DESK-03` | Desktop Browser Emulation | Cache updates & outdated cache cleanup | `NOT MEASURED` | No real browser SW lifecycle runtime |
| `A4-DESK-04` | Desktop Browser Emulation | SW lifecycle (`install` → `waiting` → `active` → `controllerchange`) | `NOT MEASURED` | No real browser SW runtime (note `A4-ART-03` silent reload risk) |
| `A4-DESK-05` | Desktop Browser Emulation | Mid-session app update & `vite:preloadError` recovery | `NOT MEASURED` | No real browser runtime |
| `A4-DESK-06` | Desktop Browser Emulation | Network drop → offline → reconnect recovery | `NOT MEASURED` | No real browser runtime |
| `A4-DESK-07` | Desktop Browser Emulation | Cached NASA/GIBS content display with provenance timestamps | `NOT MEASURED` | No real browser runtime |
| `A4-MOB-01` | **Physical Android (Chrome)** | Install / Add to Home Screen & standalone launch | `NOT MEASURED` | No physical Android device available |
| `A4-MOB-02` | **Physical Android (Chrome)** | Airplane-mode offline navigation & network recovery | `NOT MEASURED` | No physical Android device available |
| `A4-MOB-03` | **Physical Android (Chrome)** | WebGL 3D thermal/FPS pacing & WebXR/camera AR (`ARStarMap`) | `NOT MEASURED` | No physical Android device available (see also `A5-05` camera policy gap on `/explore/ar`) |
| `A4-MOB-04` | **Physical iOS (Safari)** | Add to Home Screen, `apple-mobile-web-app-capable`, safe-area insets | `NOT MEASURED` | No physical iOS device available |
| `A4-MOB-05` | **Physical iOS (Safari)** | Offline reload, `-webkit-backdrop-filter` Liquid Glass compositing | `NOT MEASURED` | No physical iOS device available |
| `A4-MOB-06` | **Physical iOS (Safari)** | Quick Look USDZ AR (`public/models/*.usdz`) & `getUserMedia` camera AR | `NOT MEASURED` | No physical iOS device available |

---

## 6. A5 — Staging & Integration Verification Results

All checks below used strictly **read-only** control-plane metadata and local config inspection. Zero deployments were created, zero production database operations were executed, zero paid credits were consumed, and zero credentials or sensitive IDs are recorded.

| Test ID | Integration Area | Status | Evidence & Exact Unblocking Prerequisites |
| --- | --- | :---: | --- |
| `A5-01` | Vercel Preview deployment of Phase 7.1 (`ecd9f72`) | `BLOCKED` | Read-only Vercel inspection of project `cosmora.` confirms: (1) production is on `main` at an earlier pre-Phase 1–7.1 commit (`91cf06c`); (2) the latest preview on `arena/0aa823f7-asa-asan` is stale at `3df040a` because Phase 7.1 commits are local-only (push/deploy forbidden); (3) Vercel SSO Deployment Protection (`all_except_custom_domains`) gates preview access. **Prerequisite:** Explicit user approval to push branch, trigger a preview build, and provide authenticated preview access. |
| `A5-02` | Isolated Supabase (Auth, DB CRUD/RLS, Storage) | `BLOCKED` | Read-only Supabase inspection confirms **only one production project exists** (`ap-southeast-1`, Postgres 17, `ACTIVE_HEALTHY`) with **0 database branches** (`list_branches` returned empty), and Vercel `preview` environment variables point to that same production project. Creating a staging project or writing test data to production is strictly forbidden. **Prerequisite:** Provision a dedicated non-production Supabase project (or branch), apply the 11 SQL migrations in `supabase/`, and bind Vercel `preview` env vars solely to that staging instance. |
| `A5-03` | Live External NASA APIs (APOD, DONKI, NeoWs, Mars, ISS, POWER, GIBS, FIRMS, EPIC) | `BLOCKED` | Sandbox outbound network allowlist excludes NASA/NOAA/ESA hosts (`api.nasa.gov`, `power.larc.nasa.gov`, `gibs.earthdata.nasa.gov`, etc.) and no `NASA_API_KEY` is configured locally. **Prerequisite:** Run `npm run check:apis` and `npm run verify:earth` on an internet-enabled staging host with a non-production `NASA_API_KEY`. |
| `A5-04` | Live External AI Providers (Arena, OpenRouter, Gemini) | `BLOCKED` | Paid AI credits are strictly forbidden, AI API hosts are outside sandbox egress allowlist, and no provider API keys are configured locally (`audit:env`: `0` set). **Prerequisite:** Explicit user authorization for a bounded non-production probe on staging (or local loopback Ollama test for `novaLocalInference`). |
| `A5-05` | Edge vs. Origin Security & Permissions Header Parity (`vercel.json` vs. `server/securityHeaders.ts`) | `FAIL` | **Two concrete deployment config gaps found by read-only config audit:** (1) `vercel.json` omits `Content-Security-Policy` on CDN-served static HTML routes (`/` and SPA rewrites), whereas `server/securityHeaders.ts` enforces strict production CSP on Express/API routes (and `index.html` carries no `<meta>` CSP); (2) `vercel.json` and `server/securityHeaders.ts:27` (`AR_CAMERA_ROUTE_PATTERN`) allow `camera=(self)` on `/`, `/explore`, `/explore/home`, `/explore/3d`, but **not** on `/explore/ar` even though `ARStarMap.jsx:460` requests `getUserMedia` camera access. *(Read-only observation — not modified in Phase 7.2; queued for Phase 8A.)* |

---

## 7. A6 — Historical Limitations Reassessment (`HIST-1`–`HIST-5`)

Every historical limitation was re-verified directly against source lines at `ecd9f72` (zero application code edited):

| ID | Original Description | Still Exists? | Verified Source Location | User Impact | Severity | Minimal Recommended Correction (Deferred to Phase 8C) |
| --- | --- | :---: | --- | --- | :---: | --- |
| `HIST-1` | Synchronous `#page-top` focus lookup on Explore tab transitions before React commits new tab DOM | **YES** | `src/explore/ExploreApp.tsx:154-169` (`document.getElementById('page-top')` runs synchronously in `navigateTab`) | Keyboard & screen-reader users switching Explore tabs may miss `#page-top` focus when a lazy tab mounts asynchronously | Low | Defer `target.focus()` inside a `requestAnimationFrame` (or post-commit `useEffect` keyed by active tab) with cleanup on unmount. |
| `HIST-2` | Hardcoded English strings inside Home `Sparkline` SVG `aria-label`, `<figcaption>`, table caption/header, and footnote | **YES** | `src/pages/home/Sparkline.tsx:125, 210, 219, 222, 237` (`aria-label`, `<figcaption>`, `Year`, `* incomplete year`) | Sinhala (`si`) and Tamil (`ta`) screen-reader & visual readers encounter English chart labels/table headers on Home | Low–Medium | Add 5 localized i18n keys across `en`/`si`/`ta` (`homeSparklineAria`, `homeSparklineCaption`, `homeSparklineTableCaption`, `homeSparklineYear`, `homeSparklineIncompleteYear`) and replace inline English literals. |
| `HIST-3` | Hardcoded English `aria-label="Breadcrumb"` on navigation breadcrumbs | **YES** | `src/app/TopBar.tsx:71`, `src/explore/ExploreApp.tsx:422` (locked by 3 literal assertions in `scripts/test-phase3-ui.mjs:115, 119, 308`) | Sinhala (`si`) and Tamil (`ta`) screen-reader users hear English "Breadcrumb navigation" landmark | Low | Add localized `navBreadcrumb` key across `en`/`si`/`ta`, wire it in `TopBar.tsx` and `ExploreApp.tsx`, and update the 3 literal-string assertions in `scripts/test-phase3-ui.mjs` in the same commit. |
| `HIST-4` | Residual untranslated English strings in `si`/`ta` dictionaries (`wsFieldSeeing`, `sfUrl`, `earthLabBriefTitle`) | **PARTIAL (3 strings remain)** | `src/i18n/si/workspaceCopy.ts:514` (`wsFieldSeeing: 'Seeing'`), `src/i18n/ta/workspaceCopy.ts:515` (`wsFieldSeeing: 'Seeing'`), `src/i18n/ta/scienceFeed.ts:15` (`sfUrl: 'YouTube URL'`). *Verified already localized:* `si/scienceFeed.ts` (`sfUrl: 'YouTube සබැඳිය'`) and `earthLabBriefTitle` across all 3 locales. | Minor English label bleed in Workspace Observation Log (`si`/`ta`) and Science Feed form (`ta`) | Low | Translate the 3 remaining values (`wsFieldSeeing` in `si`/`ta`, `sfUrl` in `ta`) into idiomatic native script with script-integrity tests. |
| `HIST-5` | Blank/whitespace coordinate inputs in `LocationComparison` coercing via `Number("") === 0` (`0°, 0°`) | **NO (RESOLVED)** | `src/components/earth/LocationComparison.tsx:127-141` (`validateCustomCoordinates()` rejects blank/whitespace inputs; verified by `scripts/test-phase7-1-remediation.mjs` Test 2) | Resolved in Phase 7.1 (`ecd9f72` under `QA7-2`); blank coordinates now surface localized inline error and `aria-invalid="true"` | Resolved | None — preserve regression tests in `scripts/test-phase7-1-remediation.mjs`. |

---

## 8. Newly Identified Real-World Risks Surfaced During Phase 7.2

1. **`P72-1` (Medium — Security / Edge Parity):** `vercel.json` lacks a `Content-Security-Policy` header for static CDN HTML routes, creating parity drift with `server/securityHeaders.ts`.
2. **`P72-2` (Medium — AR / Edge Policy):** `vercel.json` and `server/securityHeaders.ts` omit `/explore/ar` from `Permissions-Policy: camera=(self)`, risking camera denial when navigating directly to `/explore/ar`.
3. **`P72-3` (Medium — PWA UX & Bandwidth):** Duplicate SW registration (`registerSW.js` + `src/main.tsx`), silent `controllerchange` page reload without draft protection, and `18` legacy `.woff` fonts inflating precache to `7.79 MiB` (`160` entries).
4. **`P72-4` (Low–Medium — Reflow Watch Item):** `ChartFrame.tsx:120` sets `minWidth={280}`, which must be verified in a real browser at `400%` zoom (`320px` CSS viewport) to confirm zero horizontal page overflow.
5. **`P72-5` (High — Release Infrastructure Blocker):** No isolated non-production Supabase project/branch exists and Vercel `preview` env vars currently point at the single production Supabase instance.
