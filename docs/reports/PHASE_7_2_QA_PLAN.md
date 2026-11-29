# COSMORA — Phase 7.2 Real-World QA Plan

**Date:** 2026-11-26  
**Branch:** `arena/0aa823f7-asa-asan`  
**Verified Baseline Commit:** `ecd9f720ee606f471c627018ede872c7c307186a` (Phase 7.1 targeted remediation)  
**Prior Milestone Commits:** `1bc1051` (Phase 7) → `384996a` (Phase 7 Independent QA) → `ecd9f72` (Phase 7.1 remediation)  
**Scope:** Task A — Real-world QA, accessibility, PWA/device, staging/integration verification, and historical limitation reassessment. **Documentation and verification only — zero application source modifications, zero deployments, zero production mutations.**

---

## 1. Objectives & Verification Discipline

Phase 7.1 (`ecd9f72`) closed all six Phase 7 QA findings (`QA7-1` through `QA7-6`), two polish items (`QA7-P1`, `QA7-P2`), and historical blank-coordinate coercion (`HIST-5`), with all 55 automated `npm test` stages passing. However, automated jsdom and static checks cannot substitute for real browser rendering, physical assistive technologies, physical mobile devices, or live staging integrations.

Phase 7.2 establishes an honest, evidence-strict real-world release gate with the following rules:

1. **No fabricated results.** Every test case receives exactly one status from the mandatory taxonomy:
   - `PASS` — verified directly against real runtime/artifact evidence matching the test's execution scope.
   - `FAIL` — reproducible defect observed during execution.
   - `BLOCKED` — cannot execute due to missing external prerequisite, sandbox network/access boundary, or safety guardrail (e.g., forbidden production mutation or deployment).
   - `NOT MEASURED` — required instrument (real browser engine, physical screen reader, or physical mobile hardware) is not present in this environment.
   - `NOT APPLICABLE` — test does not apply to the current architecture or surface.
2. **No conflation of jsdom/source assertions with browser rendering.** Passing unit, jsdom, or HTTP checks is recorded separately as supporting automated evidence and **never** promoted to a `PASS` for real browser rendering, visual reflow, screen-reader speech output, or physical device behavior.
3. **Zero side effects.** No application source edits, no `git push`/`merge`/`commit`, no Vercel deployments, no Supabase production database mutations, no paid AI credits, and no exposure of environment variable values, credentials, project references, or tokens.

---

## 2. Environment & Capability Inventory (Verified Before Execution)

| Capability | Status in Current Sandbox | Implication for Phase 7.2 |
| --- | --- | --- |
| Git repository & baseline (`ecd9f72`) | Available (`arena/0aa823f7-asa-asan`, `dev-dist/` untouched) | Full preflight & source inspection executable (`A1`, `A6`) |
| Built production bundle (`dist/` + `api/index.js`) & Node 22 / Express server | Available (`NODE_ENV=production` local HTTP serving on `127.0.0.1`) | Live HTTP route, SPA rewrite, security header, SW/manifest serving checks executable |
| Automated Node / jsdom / React 19 test harness | Available (`55` `npm test` stages, `check:pwa`, `audit:env`, `test:docs-links`) | Supporting automated regression confirmation executable |
| Real headless or GUI browser binary (`chromium`, `chrome`, `firefox`, `webkit`) | **Not installed** (verified via PATH and filesystem probe) | All real-browser visual, layout, zoom/reflow, and browser-SW execution tests must be marked `NOT MEASURED` |
| Browser automation library (`playwright`, `playwright-core`, `puppeteer`) | **Not installed** (`package.json` & `node_modules`) | Cannot execute automated real-browser E2E or axe-core browser sweeps in sandbox |
| Physical assistive technology (NVDA, JAWS, VoiceOver, TalkBack) | **Unavailable** (Linux headless container) | Screen-reader traversal checks must be marked `NOT MEASURED` |
| Physical Android / iOS mobile hardware | **Unavailable** | Physical-device PWA, touch, safe-area, and WebXR/AR checks must be marked `NOT MEASURED` |
| Vercel deployment control plane (read-only metadata) | Connected (read-only inspection only; deployments forbidden) | Verified no Phase 7.1 preview exists (`3df040a` stale + SSO protected) → `BLOCKED` |
| Supabase project control plane (read-only metadata) | Connected (read-only inspection only; production mutations forbidden) | Verified single production project with `0` DB branches (no isolated staging DB) → `BLOCKED` |
| Outbound NASA & external AI API hosts | **Blocked by sandbox egress allowlist** + no local API keys + no paid AI credits | Live NASA API & external AI provider tests → `BLOCKED` |

---

## 3. Test Matrix Overview

### A1 — Preflight Verification
- `A1-01`: `git status --short` clean apart from preserved untracked `dev-dist/`.
- `A1-02`: Active branch `arena/0aa823f7-asa-asan` and HEAD `ecd9f720ee606f471c627018ede872c7c307186a`.
- `A1-03`: Commit ancestry includes `1bc1051`, `384996a`, and `ecd9f72`.
- `A1-04`: Untracked `dev-dist/` untouched (timestamp and 3 files preserved).
- `A1-05`: `docs/reports/PHASE_7_1_FINAL_REPORT.md` matches workspace state and baseline checks (`test:phase7-1`, `test:a11y`, `test:contrast`, `test:focus-trap`, `check:pwa`, `audit:env`, trilingual i18n parity).

### A2 — Real Browser Testing & Local Runtime Verification
- **Local Production Runtime Smoke (`A2-HTTP-01`..`A2-HTTP-05`):** Live `NODE_ENV=production` Express server serving `dist/` across SPA routes (`/`, `/explore`, `/explore/earth`, `/explore/ar`, `/workspace`, `/chat`, `/forge`, `/cosmovision`, `/settings`, `/search`, `/profile`), PWA static files (`/sw.js`, `/manifest.json`, `/registerSW.js`, `/theme-boot.js`), and API endpoints (`/api/health`, `/api/nova/config`, `/api/gemini-live-token`, `/api/workspace/config`, `/api/guardian/status`, unknown `/api/*`).
- **Real Browser Surface & Flow Matrix (`A2-BR-01`..`A2-BR-14`):**
  1. Home (`/`) — hero 3D/poster fallback, APOD/ISS/NeoWs telemetry cards, Liquid Glass hierarchy.
  2. Explore (`/explore`, `/explore/earth`, `/explore/3d`, `/explore/ar`) — tab switching, `#page-top` focus, subviews.
  3. Workspace (`/workspace`) — quick cards, modules, theme toggle (Light/Dark).
  4. NOVA Chat (`/chat`, `/chat/:id`) — saved thread loading (`QA7-1`), in-session send, provider/fallback badges, streaming/error states.
  5. Hypothesis Forge (`/forge`) — deep link, back-to-chat restoration (`QA7-4`), 1,200-char draft enforcement (`QA7-3`), research panel & tables.
  6. Earth Intelligence Lab (`/explore/earth`) — POWER charts, coordinate validation (`QA7-2`/`HIST-5`), Trend Detective, Location Comparison, GIBS map.
  7. Chart views — Recharts rendering, `ChartFrame` accessible descriptions (`QA7-6`), `Sparkline` trend SVG/table (`HIST-2`).
  8. Navigation & deep links — direct URL reload, browser Back/Forward, route-localized `document.title` (`QA7-5`).
  9. Responsive layout — Desktop (`1440×900`), Laptop (`1280×720`), Tablet (`768×1024`), Mobile (`390×844`), Narrow (`320×568`).
  10. Keyboard navigation — full Tab/Shift+Tab, Enter/Space, Escape, Arrow navigation across chrome, tabs, forms, modals.
  11. Focus management — focus trap on modals/drawers/command palette, focus restoration on close, skip links, visible focus rings.
  12. Reduced motion — OS `prefers-reduced-motion: reduce` and in-app reduced-motion toggle across CSS & Three.js scenes.
  13. Error & loading states — skeleton loaders, API offline/503/timeout banners, retry buttons, error boundaries.
  14. Language switching — live `en` ↔ `si` ↔ `ta` switching across every surface, font rendering (`Noto Sans Sinhala`, `Noto Sans Tamil`), zero text clipping.

### A3 — Accessibility Verification
- **Screen Readers (`A3-SR-01`..`A3-SR-09`):** NVDA (Windows/Firefox & Chrome), JAWS (Windows/Chrome & Edge), VoiceOver (macOS Safari & iOS Safari), TalkBack (Android Chrome) — explicitly verifying `QA7-1` (no historical chat replay spam), `QA7-P1` (single live announcement without duplicate `role="status"`/`aria-live`), coordinate form errors (`QA7-2`), charts (`QA7-6`), landmarks/breadcrumbs (`HIST-3`), modals/dialogs, dynamic content, and focus restoration.
- **Zoom & Reflow (`A3-ZM-01`..`A3-ZM-04`):** `100%`, `200%`, `300%`, `400%` browser zoom at `1280px` baseline (`320px` CSS viewport at `400%`) checking WCAG 1.4.10 Reflow (no horizontal page scrolling, no clipped controls, no overlapping sticky chrome, special attention to `ChartFrame` `minWidth={280}` and scrollable tables).
- **Keyboard-Only Navigation (`A3-KB-01`..`A3-KB-06`):** End-to-end mouse-free completion of Home → Explore → Earth Lab → Workspace → Chat → Forge → Settings → Modals/Palette.

### A4 — PWA & Device Verification
- **Artifact & Manifest Checks (`A4-ART-01`..`A4-ART-03`):** `check:pwa`, `dist/manifest.json`, `dist/sw.js` precache & `NetworkOnly` private route rules.
- **Desktop Browser Emulation (`A4-DESK-01`..`A4-DESK-07`):** Installability, offline fallback, cache updates, SW lifecycle (`registerSW.js` + `src/main.tsx` interaction), mid-session app updates, network recovery, cached content provenance badges.
- **Physical Mobile Devices (`A4-MOB-01`..`A4-MOB-06`):** Explicitly separated Physical Android (Chrome) and Physical iOS (Safari) checks for Add-to-Home-Screen/Install, standalone safe areas, offline reload, WebGL thermal/frame stability, and camera/WebXR/QuickLook AR flows.

### A5 — Staging & Integration Verification
- `A5-01`: Vercel Preview deployment built from `ecd9f72` (edge headers, SPA rewrites, serverless `/api/*`).
- `A5-02`: Isolated non-production Supabase project (Auth login/session/logout, RLS-enforced CRUD across workspace/community/guardian/life tables, `knowledge` Storage bucket upload/download/ACL).
- `A5-03`: Live external NASA APIs (APOD, DONKI, NeoWs, Mars Photos, EPIC, POWER, GIBS, FIRMS, ISS/Satellites).
- `A5-04`: Live external AI providers (Arena, OpenRouter, Gemini) + automatic fallback chain to local offline engine (with non-production test budget or explicit user authorization).
- `A5-05`: Edge/Origin deployment header parity audit (`vercel.json` vs `server/securityHeaders.ts`).

### A6 — Historical Limitations Reassessment
- Direct source re-inspection of `HIST-1`, `HIST-2`, `HIST-3`, `HIST-4`, and `HIST-5` to classify current existence, user impact, severity, and minimal correction without modifying application code.

---

## 4. Operator Runbook for Completing `NOT MEASURED` / `BLOCKED` Gates Outside Sandbox

To clear all remaining Phase 7.2 gates on a real QA workstation and isolated staging stack:

1. **Real-Browser & Zoom Gate (Local Production Build):**
   - Run `npm run build && NODE_ENV=production PORT=4173 npm start`.
   - Open `http://127.0.0.1:4173` in real desktop Chromium, Firefox, and Safari.
   - Execute `A2-BR-01`..`A2-BR-14` and test `100%`, `200%`, `300%`, `400%` zoom (specifically verifying `ChartFrame` on Earth Lab at `320px` CSS width and modal/drawer focus traps).
   - Enable DevTools Network → Offline, reload `/`, `/explore/earth`, `/workspace`, `/chat`, and verify offline fallback plus network recovery.
2. **Assistive Technology Gate:**
   - Run NVDA (Windows) and VoiceOver (macOS) over `/chat` (switch between saved threads → verify zero historical reply announcements per `QA7-1`; send one prompt → verify exactly one announcement per `QA7-P1`), `/explore/earth` (submit blank and out-of-range coordinates → verify `aria-invalid` & error announcement per `QA7-2`), `/forge` (paste >1,200 chars → verify counter announcement), and modals/command palette (`Escape` focus restoration).
3. **Physical Mobile Device Gate:**
   - Serve staging preview over HTTPS to one physical Android device (Chrome) and one physical iOS device (Safari).
   - Verify PWA install/A2HS, standalone launch, airplane-mode offline reload, touch targets, WebGL thermal stability in `/explore/3d`, and camera/AR flow in `/explore/ar` and `ArModelViewer`.
4. **Isolated Staging Gate (Requires Explicit User Approval & Non-Production Infrastructure):**
   - Provision a dedicated non-production Supabase project (never production) and apply the 11 SQL files under `supabase/`.
   - Push the approved branch to trigger a Vercel Preview deployment wired exclusively to the staging Supabase project and non-production test API keys (configured with preview bypass or authenticated QA session).
   - Execute `A5-01`..`A5-04` and record HTTP traces without capturing any secret values.
