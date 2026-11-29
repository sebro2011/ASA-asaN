# COSMORA — Phase 8 Acceptance Criteria

**Date:** 2026-11-26  
**Baseline Reference:** `ecd9f720ee606f471c627018ede872c7c307186a`  
**Purpose:** Concrete, measurable, binary pass/fail gates across all 10 required quality dimensions. No criterion may be signed off using subjective impressions or unmeasured assumptions.

---

## 1. Performance Targets (Tiered by Device Class)

All metrics must be measured on the production build (`npm run build` served via `NODE_ENV=production`) in a real Chromium engine (Desktop unthrottled; Mid-range Mobile `4×` CPU throttle + Fast 3G/4G; Low-end `6×` CPU throttle + Save-Data):

| Metric | Current Baseline (`ecd9f72`) | Phase 8 Target — Desktop (`tier-2`/`tier-3`) | Phase 8 Target — Mid-Range Mobile (`tier-1`) | Phase 8 Target — Low-End (`tier-0` / Save-Data) | Verification Method |
| --- | --- | --- | --- | --- | --- |
| Eager `index-*.js` | `368 KB` raw (`118 KB` gz) | `≤ 320 KB` raw (`≤ 105 KB` gz) | `≤ 320 KB` raw (`≤ 105 KB` gz) | `≤ 320 KB` raw (`≤ 105 KB` gz) | Vite build manifest / bundle test |
| Eager `index-*.css` | `359 KB` raw (`68.6 KB` gz) | `≤ 220 KB` raw (`≤ 45 KB` gz) | `≤ 220 KB` raw (`≤ 45 KB` gz) | `≤ 220 KB` raw (`≤ 45 KB` gz) | Vite build manifest / bundle test |
| `ChatSurface-*.js` chunk | `319 KB` raw (`88.1 KB` gz) | `≤ 200 KB` raw (`≤ 58 KB` gz) | `≤ 200 KB` raw (`≤ 58 KB` gz) | `≤ 200 KB` raw (`≤ 58 KB` gz) | Vite build manifest (after lazy `ForgeSurface`) |
| SW Precache Total (`dist/sw.js`) | `7.79 MiB` (`160` entries) | `≤ 4.5 MiB` (`0` `.woff` files) | `≤ 4.5 MiB` (`0` `.woff` files) | `≤ 4.5 MiB` (`0` `.woff` files) | `npm run check:pwa` |
| LCP (Home & Workspace) | `NOT MEASURED` | `≤ 2.0 s` | `≤ 2.5 s` | `≤ 3.5 s` (poster fallback, zero 3D fetch) | Real Chromium Lighthouse / Performance API |
| INP (Interaction to Next Paint) | `NOT MEASURED` | `≤ 100 ms` | `≤ 200 ms` | `≤ 250 ms` | Real browser trace across tab/route/filter clicks |
| CLS (Cumulative Layout Shift) | `NOT MEASURED` | `≤ 0.05` | `≤ 0.05` | `≤ 0.05` | Real browser LayoutShift trace (`en`/`si`/`ta`) |
| 3D Scene Frame Pacing | `NOT MEASURED` | `≥ 55 FPS` steady (full shaders & clouds) | `≥ 40 FPS` steady (adaptive governor steps down if `< 35 FPS` > `3 s`) | Eco 2D Poster fallback (`0` WebGL crashes; explicit opt-in WebGL override works) | Real browser / device FPS telemetry |
| WebGL Context-Loss & Singleton | `stats-gl` warns duplicate `three` | `0` duplicate `three` warnings; clean recovery UI on `webglcontextlost`; `≤ 1` active WebGL context | Same | `0` WebGL context allocations by default | `verify:explore` + simulated `WEBGL_lose_context` |

---

## 2. Security & Privacy Criteria

- **Edge/Origin CSP Parity:** `vercel.json` and `server/securityHeaders.ts` emit identical production `Content-Security-Policy` headers with `script-src 'self'` (zero `'unsafe-inline'`, zero `'unsafe-eval'`) on both CDN static HTML and `/api/*`, verified by `test:security-headers`.
- **Least-Privilege `Permissions-Policy`:** `camera=(self)` granted exclusively on `/`, `/explore`, `/explore/home`, `/explore/3d`, and `/explore/ar`; strictly `camera=()` on `/api/*`, `/workspace`, `/chat`, `/forge`, `/settings`, `/profile`, `/search`, `/cosmovision`; `microphone=(), geolocation=(), payment=(), usb=()` globally enforced.
- **Zero Secret Exposure:** `npm run audit:env` passes with `0` undocumented variables and `0` secrets reachable from `src/`; `scripts/test-workspace-security.mjs` passes with `0` service-role key references in browser code.
- **Private Cache Isolation:** `Cache-Control: no-store` enforced on `/api/gemini-live-token`, `/api/workspace/*`, `/api/guardian/*`, `/api/nova/chat`, `/api/community/*`; Workbox `NetworkOnly` rule remains index 0 above all caching rules.
- **Database Isolation & RLS:** `50/50` Supabase SQL tables keep RLS enabled; staging tests execute exclusively against an isolated non-production Supabase project (never production).
- **Local AI SSRF Protection:** `server/novaLocalInference.js` accepts only literal loopback endpoints (`127.0.0.0/8` or `::1`), blocks redirects, and refuses remote hosts.
- **Safe Output Sanitization:** Zero `dangerouslySetInnerHTML` in NOVA chat/Forge; Markdown links strictly allowlisted (`https:`, `http:`, `mailto:`); CSV research exports escape formula-injection prefixes.

---

## 3. Accessibility Criteria (WCAG 2.1 AA)

- **Automated Browser Accessibility:** Real-browser Playwright + axe-core sweep across `/`, `/explore`, `/explore/earth`, `/workspace`, `/chat`, `/forge`, `/settings`, `/cosmovision` yields **`0` critical** and **`0` serious** WCAG 2.1 A/AA violations in both Dark and Light themes.
- **Historical Defects Closed:** `HIST-1` (post-commit `#page-top` focus), `HIST-2` (localized `Sparkline.tsx`), and `HIST-3` (localized Breadcrumb landmark) all verified `PASS` by automated and manual checks.
- **Zoom & Reflow:** Real-browser inspection at `100%`, `200%`, `300%`, and `400%` zoom (`320px` CSS width) demonstrates **`0` page-level horizontal overflow** (`document.documentElement.scrollWidth <= window.innerWidth`), zero clipped buttons, and clean `ChartFrame` adaptation (`P72-4`).
- **Keyboard-Only Operability:** `100%` of primary workflows (navigation, tab switching, Earth Lab coordinate entry, NOVA Chat send, Hypothesis Forge submit/exit, modal/drawer/command-palette open & `Escape` restore) completable via keyboard alone with visible focus indicators.
- **Contrast & Preferences:** `npm run test:contrast` PASS across all palettes; `prefers-reduced-motion: reduce`, `prefers-reduced-transparency: reduce`, `prefers-contrast: more`, and `forced-colors: active` verified in real browser.
- **Screen-Reader Verification:** Manual sign-off completed on NVDA, JAWS, VoiceOver (macOS & iOS), and TalkBack confirming `QA7-1` (0 historical chat replay spam), `QA7-P1` (single live announcement), `QA7-2` (coordinate error announcement), and modal focus restoration.

---

## 4. Scientific Integrity Criteria

- **Zero Fabricated Data:** Every NASA/NOAA/ESA endpoint failure renders either an explicitly timestamped cached snapshot or an honest unavailable state — zero invented values, zero silent `0` coordinate coercions (`HIST-5` regression locked).
- **Bit-Identical Statistical Math:** `npm run test:stats`, `npm run test:method-consistency`, and `npm run verify:stats` pass with zero numerical drift across Theil–Sen, Mann–Kendall, Yue–Pilon pre-whitening, Pettitt change-point, and bootstrap CIs.
- **100% Provenance Coverage:** Every Home telemetry card, Earth Lab analysis panel, and Hypothesis Forge evidence view renders `source`, `dataset`, `retrievalUtc`, explicit `units`, `sampleSize` (where applicable), and `live | cached | unavailable` freshness badge.
- **Reproducible Exports:** Research exports (JSON/CSV/Markdown) include query inputs, method configuration, provenance envelope, null/inconclusive caveats, and deterministic SHA-256 checksum verified across repeat exports of identical inputs.

---

## 5. AI Reliability Criteria (NOVA)

- **Immutable Provider Priority:** Automated test confirms `Arena → OpenRouter → Gemini → Optional Local Loopback → Bundled Offline` priority order is unchanged and zero paid dependencies were added.
- **Bounded Latency:** Per-hop (`15 s`) and total automatic chain (`25 s`) ceilings remain strictly within Vercel `30 s` `maxDuration` with guaranteed reserve for offline fallback.
- **100% Zero-Key Availability:** With zero external API keys configured, NOVA answers in `en`, `si`, and `ta`, integrates attached cached NASA evidence payloads with UTC source attribution, and explicitly refuses to fabricate live telemetry.
- **Honest Provider Status:** Every assistant response displays a localized badge identifying the answering engine (`Online`, `Local Runtime`, or `Offline Reference`) and a concise, secret-free fallback reason whenever `fallback === true`.

---

## 6. PWA & Offline Criteria

- **Precache Efficiency:** `dist/sw.js` precaches `≤ 4.5 MiB` total and **`0` `.woff` files** (`woff2`-only), verified by `npm run check:pwa`.
- **Single SW Lifecycle & Draft-Safe Updates:** Exactly one `navigator.serviceWorker.register('/sw.js')` path exists; deploying a new SW version surfaces a localized non-destructive "Update Available — Reload" banner and **never** reloads while the user has unsaved Chat/Forge/Earth Lab input.
- **Offline App Shell & Network Recovery:** In real desktop Chrome/Safari and physical Android/iOS, toggling Airplane Mode/Offline still loads `/`, `/workspace`, `/explore`, `/chat`, renders cached NASA/GIBS content with explicit cached timestamps, and cleanly refreshes live tiles upon reconnection.
- **Installability:** Valid `manifest.json` passes real-browser installability checks on Desktop Chrome/Edge, Physical Android Chrome, and Physical iOS Safari Add-to-Home-Screen with safe-area padding intact.

---

## 7. Internationalization Criteria (`en` / `si` / `ta`)

- **Exact Key Parity:** `en`, `si`, and `ta` dictionaries have `100%` identical key sets (`0` missing, `0` extra).
- **Zero English UI Bleed:** `HIST-2` (`Sparkline.tsx`), `HIST-3` (`Breadcrumb`), and `HIST-4` (`wsFieldSeeing`, `sfUrl`) resolved; automated script-integrity scan confirms native Sinhala (`\u0D80–\u0DFF`) and Tamil (`\u0B80–\u0BFF`) coverage across all non-technical UI keys.
- **Real-Browser Typography:** Visual review across `320px`–`1440px` confirms `Noto Sans Sinhala` and `Noto Sans Tamil` render without tofu glyphs, line-height clipping, or overflowing buttons/tabs.

---

## 8. Visual & Liquid Glass Quality Criteria

- **Zero Unsolicited Redesign:** COSMORA's Deep Space dark palette, adaptive Workspace Light/Dark themes, brand identity, and layout structure remain intact.
- **100% Token Consolidation:** `scripts/test-liquid-glass.mjs` confirms zero nested `backdrop-filter` rules and zero new ad-hoc blur/glass declarations outside `--lg-*` tokens across all 7 surface families.
- **Accessibility Media Parity:** Real-browser visual inspection verifies opaque crisp surfaces under `prefers-reduced-transparency: reduce`, reinforced borders under `prefers-contrast: more`, and intact outlines under `forced-colors: active`.

---

## 9. Automated Test Coverage Criteria

- `npm run lint` (`tsc --noEmit`): **`0` errors**.
- `npm run test:any-budget`: **`0` explicit `any`** across all TypeScript files (including newly migrated `.tsx`/`.ts` monoliths).
- `npm test`: **100% of stages PASS** (all 55 baseline stages + new Phase 8 tests for `8A`–`8G`) in **`< 90 s`** via tiered parallel runner (`8G`) with zero flaky retries.
- `npm run build` + `npm run check:bundle` + `npm run check:pwa` + `npm run audit:env` + `npm run test:docs-links` + `npm run verify:stats`: **100% PASS**.
- Optional `npm run test:e2e` (when browser binary is available): **100% PASS** with `0` uncaught console errors, `0` CSP violations, and `0` axe-core critical/serious issues.

---

## 10. Real-World Verification Gate (Mandatory Before Production Promotion)

No production release may be authorized until all 5 external gates record empirical `PASS` results with dated evidence logs:

1. **Desktop Real Browsers:** Chromium, Firefox, and Safari across all 14 `A2-BR` surfaces/flows + `100%`–`400%` zoom.
2. **Physical Assistive Tech:** NVDA, JAWS, VoiceOver (macOS/iOS), and TalkBack sign-off on `A3-SR-01`..`A3-SR-09`.
3. **Physical Mobile Hardware:** Minimum 1 physical Android device (Chrome) and 1 physical iOS device (Safari) verifying install, offline, safe areas, 3D FPS/thermals, and `/explore/ar` camera/AR.
4. **Isolated Staging Stack:** Dedicated non-production Supabase project (Auth + RLS CRUD + `knowledge` Storage) wired to a fresh Vercel Preview built from the release candidate commit.
5. **Live Upstream Services:** Verified NASA API probes (`check:apis`, `verify:earth`) and bounded NOVA fallback check on staging with zero secret leakage.
