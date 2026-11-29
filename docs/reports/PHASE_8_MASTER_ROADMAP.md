# COSMORA — Phase 8 Master Implementation Roadmap

**Date:** 2026-11-26  
**Baseline Commit:** `ecd9f720ee606f471c627018ede872c7c307186a` (`arena/0aa823f7-asa-asan`)  
**Planning Status:** **DRAFT FOR USER APPROVAL — ZERO CODE IMPLEMENTED IN THIS TURN**  
**Guiding Principle:** Incremental, test-gated, independently rollbackable subphases that preserve 100% of working COSMORA features, NASA/Earth/Forge science math, AI provider priority (`Arena → OpenRouter → Gemini → Optional Local Loopback → Bundled Offline`), 3D/AR experiences, trilingual EN/SI/TA support, Supabase RLS, and Liquid Glass identity.

---

## Roadmap Overview

| Subphase | Name | Primary Goal | Complexity | Blocks Release? |
| :---: | --- | --- | :---: | :---: |
| **8A** | Security, Edge Parity & Browser QA Foundation | Fix Vercel static CSP (`P72-1`) & `/explore/ar` camera policy (`P72-2`); establish Playwright E2E/a11y harness & staging prep | Medium | Yes (`RB-1`, `RB-2`, `RB-3`) |
| **8B** | PWA Lifecycle, Precache Optimization & Offline Resilience | Eliminate duplicate SW registration, replace silent update reload with draft-safe banner, drop `18` legacy `.woff` precache files (`P72-3`) | Medium | Recommended before release |
| **8C** | Accessibility, Reflow & Trilingual Polish | Resolve `HIST-1`–`HIST-4` and `ChartFrame` `320px`/400% zoom watch item (`P72-4`); run real-browser axe-core & keyboard sweeps | Low–Medium | Yes (a11y polish) |
| **8D** | Bundle Splitting, CSS Scoping & Tiered 3D/WebGL Performance | Split `ForgeSurface` out of `ChatSurface` (`319 KB`), scope heavy route CSS (`359 KB` `index.css`), fix duplicate `three` warning, add adaptive FPS governor & WebGL context-loss UI | High | No (major UX/mobile win) |
| **8E** | NOVA AI Resilience, Grounded NASA Retrieval & Local Fallback | Upgrade offline engine with structured cached-NASA grounding, honest EN/SI/TA provider/fallback UI, URL/Markdown hardening, context compaction (exact priority preserved) | Medium–High | No |
| **8F** | Scientific Integrity, Unified Provenance & Earth/Forge Exports | Standardize Provenance Envelope across NASA/Earth/Forge modules, add deterministic SHA-256 research exports, modularize `TrendDetective.tsx` (`2,302` LOC) with bit-identical math | High | No |
| **8G** | Liquid Glass Consolidation, TS Hygiene & Fast Parallel CI | Consolidate residual glass rules onto `--lg-*`, migrate top legacy `.jsx`/`.js` monoliths (`ISSTracker`, `ARStarMap`, `novaChat`) keeping `0` explicit `any`, parallelize `npm test` tiers | High | No |
| **8H** | Real-World QA Closure, Staging Sign-Off & Release Gate | Execute full Phase 7.2 real-browser, AT (NVDA/JAWS/VoiceOver/TalkBack), physical Android/iOS, and isolated staging Supabase/Vercel/NASA verification | Medium | Yes (`RB-1`..`RB-6`) |

---

## Subphase 8A — Security, Edge Parity & Real-Browser QA Foundation

- **Objective:** Close the two deployment header parity gaps discovered in Phase 7.2 (`P72-1` missing static-HTML CSP in `vercel.json`; `P72-2` missing `/explore/ar` camera policy) and establish a repeatable headless real-browser E2E + axe-core verification harness (plus staging environment readiness docs) without altering application features.
- **User Benefits:** Strong XSS/clickjacking protection on CDN-served static HTML in production; reliable camera access when deep-linking directly to `/explore/ar`; real browser layout/a11y regression protection before any release.
- **Technical Scope:**
  1. Add production `Content-Security-Policy` header to `vercel.json` matching `buildCsp({ isSecure: true })` in `server/securityHeaders.ts` and add an automated drift test asserting exact parity between `vercel.json` and `server/securityHeaders.ts`.
  2. Extend `AR_CAMERA_ROUTE_PATTERN` in `server/securityHeaders.ts` and route headers in `vercel.json` to include `/explore/ar` (while keeping `/api/*` and non-AR routes strictly `camera=()`).
  3. Clarify `VoiceSearchInput.tsx` / `useVoiceNavigation.js` graceful capability detection against global `microphone=()` policy so users never see an unhandled permission failure.
  4. Add an optional, dev-only real-browser smoke suite (e.g., Playwright + `@axe-core/playwright` invoked only via dedicated script `npm run test:e2e`, never breaking offline/browserless `npm test`) targeting local `NODE_ENV=production` `server.ts`.
- **Affected Files / Modules:** `vercel.json`, `server/securityHeaders.ts`, `scripts/test-security-headers.mjs`, `src/components/VoiceSearchInput.tsx`, `src/hooks/useVoiceNavigation.js`, `scripts/e2e/` (new optional browser test folder), `package.json`, `api/index.js` (rebuilt via `npm run build:api`).
- **Dependencies:** Approved Phase 8 plan; clean baseline `ecd9f72`. For staging verification (deferred to 8H): user-provisioned isolated Supabase project.
- **Risks & Mitigations:**
  - *Risk:* Overly restrictive CSP in `vercel.json` breaks YouTube/Vimeo embeds, NASA GIBS tiles, Supabase auth, or `theme-boot.js`. *Mitigation:* Mirror exact already-tested directives from `server/securityHeaders.ts` and validate in real Chromium against all 11 routes before pushing.
  - *Risk:* Adding browser automation breaks offline sandbox `npm test`. *Mitigation:* Keep browser E2E strictly in a separate `test:e2e` script; keep existing 55 `npm test` stages 100% browser-free.
- **Security, Performance, Accessibility & i18n Requirements:** Zero `'unsafe-inline'` in `script-src`; least-privilege `camera=(self)` scoped strictly to AR routes; zero runtime perf penalty; zero new browser secrets; accessible error copy localized across `en`/`si`/`ta` if voice search is unavailable.
- **Automated Test Requirements:** Updated `test:security-headers` verifying `vercel.json` ↔ `server/securityHeaders.ts` CSP and `/explore/ar` parity; `check:bundle`; `audit:env`; `npm test` 100% PASS.
- **Manual Verification Requirements:** Inspect `curl -I` / DevTools Network response headers on `/` and `/explore/ar` against local production server and (when approved) Vercel Preview; confirm zero CSP console violations across Home, Explore, Earth Lab, Chat, Forge, CosmoVision.
- **Acceptance Criteria:** Exact CSP parity enforced by test; `/explore/ar` returns `camera=(self)` while `/chat`, `/workspace`, `/api/*` return `camera=()`; zero CSP console errors across all core routes in real Chromium.
- **Estimated Complexity:** Medium (1–2 focused commits).
- **Rollback Strategy:** Revert single `8A` commit (`git revert <sha>`) and rebuild `api/index.js`; zero schema or storage state affected.

---

## Subphase 8B — PWA Lifecycle, Precache Optimization & Offline Resilience

- **Objective:** Resolve all three PWA defects surfaced in `A4-ART-03` (`P72-3`): remove duplicate SW registration, replace silent mid-session reload with a draft-safe update banner, and shrink the SW precache footprint from `7.79 MiB` (`160` entries) by removing `18` redundant legacy `.woff` fonts.
- **User Benefits:** Over 40% smaller initial offline install download on mobile data; zero lost Hypothesis Forge drafts, Earth Lab comparisons, or NOVA Chat inputs during background app deployments; clear offline & reconnect status feedback.
- **Technical Scope:**
  1. Exclude legacy `.woff` from Workbox `globPatterns` in `vite.config.ts` (keep modern `.woff2` supported by all evergreen Chromium/Safari/Firefox browsers since 2016) and exclude unused oversized icons if duplicated.
  2. Switch `VitePWA` to a single coordinated registration path (`injectRegister: false` or `registerType: 'prompt'` controlled exclusively by a dedicated `src/lib/pwaUpdate.ts` module imported in `src/main.tsx`), eliminating duplicate `/registerSW.js` + `src/main.tsx` registration.
  3. Replace unconditional `window.location.reload()` on `controllerchange` with an accessible Liquid Glass "New version ready — Reload" toast (`role="status"`), auto-reloading only when safe or upon explicit user action, while retaining `vite:preloadError` chunk-recovery guard.
  4. Add explicit offline/reconnecting status indicator in `AppShell` and verify cached NASA tiles display clear UTC retrieval badges while offline.
- **Affected Files / Modules:** `vite.config.ts`, `src/main.tsx`, `src/lib/pwaUpdate.ts` (new), `src/app/AppShell.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts`, `scripts/check-pwa-output.mjs`, `scripts/test-phase6-production-readiness.mjs`, `scripts/test-security-performance.mjs`.
- **Dependencies:** `8A` (so CSP headers & `/sw.js` caching stay aligned).
- **Risks & Mitigations:**
  - *Risk:* Stale SW keeps serving old chunks after deploy. *Mitigation:* Retain `cleanupOutdatedCaches: true`, `max-age=0, must-revalidate` on `/sw.js`, `vite:preloadError` one-shot guard, and explicit user-triggered `SKIP_WAITING` action.
  - *Risk:* Breaking `scripts/test-security-performance.mjs:142` route-order assertions. *Mitigation:* Keep `NetworkOnly` rule verbatim at index 0 above all `cacheName:` blocks.
- **Security, Performance, Accessibility & i18n Requirements:** Zero relaxation of `NetworkOnly` private/auth/AI/live-hotspot exclusions; SW precache ≤ `4.5 MiB` (down from `7.79 MiB`); update toast keyboard-focusable with `Escape` dismiss and localized `en`/`si`/`ta` strings.
- **Automated Test Requirements:** Updated `check:pwa` asserting `0` `.woff` precache entries and single SW registration; unit/jsdom tests for update prompt state machine & draft-safe reload; `test:security-performance` & `test:phase6` PASS.
- **Manual Verification Requirements:** Real Chromium DevTools Application → Service Workers test: simulate v1 → v2 deploy with an unsaved Forge draft, confirm banner appears without wiping input, click Reload, confirm clean activation and offline reload recovery.
- **Acceptance Criteria:** Precache size reduced to ≤ `4.5 MiB` (≥ 40% reduction); `0` duplicate `navigator.serviceWorker.register` paths; `0` unprompted reloads while editing; offline app shell loads cleanly in real browser.
- **Estimated Complexity:** Medium.
- **Rollback Strategy:** Revert `8B` commit and run `npm run build`; Workbox `cleanupOutdatedCaches: true` cleanly reconciles client caches on next SW update.

---

## Subphase 8C — Accessibility, Reflow & Trilingual Polish (`HIST-1`–`HIST-4` + `P72-4`)

- **Objective:** Close every remaining historical accessibility/i18n limitation (`HIST-1`, `HIST-2`, `HIST-3`, `HIST-4`), harden `ChartFrame` reflow at `320px` (`400%` zoom, `P72-4`), and verify WCAG 2.1 AA compliance in a real browser via axe-core and keyboard-only scripts.
- **User Benefits:** Complete Sinhala and Tamil localization with zero English leaks in breadcrumbs, sparklines, observation logs, and science feeds; reliable post-render keyboard focus on Explore tab switches; zero horizontal page overflow at `400%` browser zoom.
- **Technical Scope:**
  1. **`HIST-1`:** Defer `#page-top` focus in `src/explore/ExploreApp.tsx` until after React commits the new tab (`requestAnimationFrame` / post-commit `useEffect` with cleanup).
  2. **`HIST-2`:** Localize all 5 hardcoded English strings in `src/pages/home/Sparkline.tsx` (`aria-label`, `<figcaption>`, `<caption className="sr-only">`, `<th>Year</th>`, `* incomplete year`) across `en`/`si`/`ta`.
  3. **`HIST-3`:** Localize `aria-label` on breadcrumb `<nav>` in `src/app/TopBar.tsx` and `src/explore/ExploreApp.tsx`, updating the 3 legacy literal-string assertions in `scripts/test-phase3-ui.mjs` atomically.
  4. **`HIST-4`:** Translate the 3 residual English values (`wsFieldSeeing` in `si`/`ta` `workspaceCopy.ts`, `sfUrl` in `ta/scienceFeed.ts`).
  5. **`P72-4`:** Make `ChartFrame.tsx` adapt `minWidth` cleanly (`minWidth={0}` inside responsive grid/scroll container or adaptive width ≤ `240px` at `320px` viewports) so Recharts never forces page-level horizontal scroll at `400%` zoom.
- **Affected Files / Modules:** `src/explore/ExploreApp.tsx`, `src/pages/home/Sparkline.tsx`, `src/app/TopBar.tsx`, `src/ui/ChartFrame.tsx`, `src/i18n/{en,si,ta}/pageCopy.ts`, `src/i18n/{si,ta}/workspaceCopy.ts`, `src/i18n/ta/scienceFeed.ts`, `scripts/test-phase3-ui.mjs`, `scripts/test-phase7-1-remediation.mjs` (or new `scripts/test-phase8-a11y-i18n.mjs`).
- **Dependencies:** `8A` (if executing real-browser axe-core verification immediately).
- **Risks & Mitigations:**
  - *Risk:* `ResponsiveContainer` with `minWidth={0}` throws Recharts warning on collapsed hidden tabs. *Mitigation:* Guard render with `ResizeObserver` / non-zero container width check and test in `test:charts`.
  - *Risk:* Legacy test `scripts/test-phase3-ui.mjs` fails on localized Breadcrumb label. *Mitigation:* Update the 3 assertions in the same commit to verify localized `navBreadcrumb` keys across `en`/`si`/`ta`.
- **Security, Performance, Accessibility & i18n Requirements:** `100%` trilingual key parity maintained; native script checks pass for all new `si`/`ta` strings; WCAG 2.1 AA contrast & `0` horizontal overflow at `320px`; zero duplicate ARIA live regions.
- **Automated Test Requirements:** New unit/jsdom tests proving `HIST-1`–`HIST-4` resolved; `test:design`, `test:a11y`, `test:contrast`, `test:focus-trap`, `test:charts`, `test:phase7-1` all PASS; optional real-browser axe-core run `0` critical/serious violations.
- **Manual Verification Requirements:** Real browser test at `100%`/`200%`/`300%`/`400%` zoom across `en`, `si`, `ta`; keyboard-only walkthrough of Explore tabs, Home Sparkline, Earth Lab charts, and Workspace breadcrumbs.
- **Acceptance Criteria:** `HIST-1`–`HIST-4` all transition to `RESOLVED`; `0` residual English UI leaks in `si`/`ta` dictionaries; `0` horizontal page overflow at `320px` CSS width across all core routes.
- **Estimated Complexity:** Low–Medium.
- **Rollback Strategy:** Single `git revert` of `8C` commit; zero backend or database changes.

---

## Subphase 8D — Bundle Architecture, CSS Splitting & Tiered 3D/WebGL Performance

- **Objective:** Reduce initial JS/CSS parse cost (`index.js` `368 KB`, `index.css` `359 KB`, `ChatSurface` `319 KB`), eliminate the duplicate `three` instance warning, and add adaptive runtime WebGL frame-pacing and context-loss recovery across Desktop, Mid-range Mobile, and Low-end devices — while preserving 100% of 3D visual quality.
- **User Benefits:** Faster first paint and interactive readiness on mobile and desktop; instant `/chat` loads without downloading `ForgeSurface`; smooth, thermally stable 3D Earth/Solar/Exoplanet scenes on mid-range phones without crashes or black WebGL canvases.
- **Technical Scope:**
  1. **Lazy-split `ForgeSurface` inside `src/workspace/chat/ChatSurface.tsx`:** Convert static `import ForgeSurface` (`ChatSurface.tsx:79`) to `React.lazy` with accessible `Suspense` skeleton, cutting `ChatSurface-*.js` by ~40%–50%.
  2. **Scope heavy route CSS out of eager `index.css`:** Move route-only stylesheets (`hypothesis-forge.css` `1,914` LOC, `forge-research.css`, `guardian.css`, `earth-lab.css`) so they load only with their lazy route chunks, targeting eager `index-*.css` ≤ `200 KB` raw (down from `359 KB`).
  3. **Eliminate duplicate `three` instance warning:** Pin/override `stats-gl`'s nested `three` dependency (or lazy-load dev-only stats only when explicitly toggled) so Node/tsx and Vite share one `three@0.183.x` singleton.
  4. **Adaptive Runtime 3D Governor & Context-Loss Recovery:** Add a lightweight rolling-FPS monitor inside `src/three/` that gracefully steps DPR / postprocessing down one tier if sustained frame rate drops `< 35 FPS` for `> 3 s` on `tier-1`/`tier-2` devices (with manual override in Settings), enforce strict single-active-WebGL-canvas + `document.hidden` pause, and standardize `webglcontextlost` / `webglcontextrestored` recovery banners across `Space3DViewer`, `Globe3D`, `OrbitalEarth`, `CelestialLab3D`, and `AdvancedMarsGlobe`.
- **Affected Files / Modules:** `src/workspace/chat/ChatSurface.tsx`, `src/index.css`, `src/features/hypothesis-forge/ForgeSurface.tsx`, `src/workspace/guardian/GuardianSurface.tsx`, `src/components/EarthIntelligenceLab.jsx`, `src/three/quality.ts`, `src/three/runtimeGovernor.ts` (new), `src/components/Space3DViewer.tsx`, `src/components/earth/Globe3D.tsx`, `src/components/hero/OrbitalEarth.tsx`, `package.json`, `vite.config.ts`.
- **Dependencies:** `8B` (so precache size verification reflects the newly split CSS/JS chunks cleanly).
- **Risks & Mitigations:**
  - *Risk:* CSS cascade order changes when splitting route stylesheets cause visual regressions on Workspace or Forge. *Mitigation:* Keep `tokens.css`, `nova-tokens.css`, and `liquid-glass.css` strictly in eager `index.css`; split only self-prefixed surface sheets (`.forge-*`, `.fr-*`, `.gd-*`, `.el-*`) and verify visual snapshots in real Chromium across Light/Dark themes.
  - *Risk:* Adaptive governor downgrades capable desktops during initial shader compile hitch. *Mitigation:* Ignore first `3 s` after mount/resize and require sustained rolling average `< 35 FPS` over `3` consecutive `1 s` windows before stepping down.
- **Security, Performance, Accessibility & i18n Requirements:** Zero change to CSP; eager `index.css` ≤ `220 KB` raw, `ChatSurface` ≤ `200 KB` raw; WebGL context-loss fallback banner localized in `en`/`si`/`ta` with keyboard-accessible "Retry 3D View" & "Switch to Eco 2D" buttons; reduced-motion continues to halt orbit animations.
- **Automated Test Requirements:** New unit tests for `runtimeGovernor.ts` (step-down hysteresis, compile-hitch immunity, manual override); bundle-size budget test; all 5 existing 3D suites (`test:3d-foundation`, `test:hero-earth`, `test:lab-3d`, `test:spacecraft-ar`, `test:exoplanet-final3d`, `test:phase4-webgl-perf`, `test:phase4-2-remediation`) PASS with zero duplicate `three` warning.
- **Manual Verification Requirements:** Desktop GPU (`tier-2`/`tier-3`) and throttled mobile emulation / physical Android & iOS verification of 3D Earth, Celestial Lab, and simulated `WEBGL_lose_context` recovery.
- **Acceptance Criteria:** `ChatSurface` chunk reduced ≥ 35%; eager `index.css` reduced ≥ 35%; `0` `THREE.WARNING: Multiple instances` in `verify:explore`; WebGL context-loss recovery verified cleanly; 3D visual fidelity preserved on desktop.
- **Estimated Complexity:** High (split into 2 clean commits: CSS/JS splitting first, 3D governor/recovery second).
- **Rollback Strategy:** Independent `git revert` per commit; pure frontend/build changes with zero API or DB side effects.

---

## Subphase 8E — NOVA AI Resilience, Grounded NASA Retrieval & Local Fallback Depth

- **Objective:** Deepen NOVA's zero-cost offline fallback, NASA evidence grounding, honest provider/fallback UX, response safety, and context budgeting while **strictly preserving** the existing provider priority chain (`Arena → OpenRouter → Gemini → Optional Local Loopback → Bundled Offline`) and adding zero paid dependencies.
- **User Benefits:** Useful, source-attributed answers even when completely offline or when cloud keys are absent/throttled; unmistakable visual clarity on whether an answer came from Cloud AI, Local Runtime, or Offline Reference; safer Markdown/link rendering and smarter multi-turn context retention.
- **Technical Scope:**
  1. **Grounded Offline Engine Upgrade (`src/utils/spaceLocalAiEngine.js`):** Enhance `generateLocalSpaceResponse` to parse structured `validated.evidence` items (cached APOD, ISS, NeoWs, POWER, Mars, Forge summaries) passed by the workspace/client, emitting explicit source/UTC citations and honest "real-time telemetry unavailable offline — showing last cached record / static astrophysics reference" notices in `en`/`si`/`ta`.
  2. **Honest Provider & Fallback Status UI (`ChatSurface.tsx`):** Surface concise localized status chips (`Cloud: Arena/OpenRouter/Gemini`, `Local Runtime`, `Offline Reference`) plus expandable human-readable fallback reason when `fallback === true` (using safe fixed vocabulary codes, never raw error stacks/URLs).
  3. **Safe Markdown & Prompt-Defense Hardening:** Enforce strict URL scheme allowlist (`https:`, `http:`, `mailto:` only — rejecting `javascript:`, `data:`, `vbscript:`) in NOVA Markdown renderer and add regression tests for Markdown link spoofing and untrusted evidence injection.
  4. **Deterministic Context Compaction & Hardware Advisories:** Compact oldest conversational turns first while preserving pinned scientific evidence inside the existing `12`-message / `20 KB` ceiling; surface clear local-hardware advisory copy (RAM/VRAM limits) when `localInference` is configured on constrained machines.
- **Affected Files / Modules:** `src/utils/spaceLocalAiEngine.js`, `server/novaChat.js`, `server/novaLocalInference.js`, `src/workspace/chat/ChatSurface.tsx`, `src/workspace/chat/MessageRenderer.tsx` (or equivalent Markdown component), `src/i18n/{en,si,ta}/workspaceCopy.ts`, `scripts/test-nova-chat.mjs`, `scripts/test-nova-local-inference.mjs`, `scripts/test-nova-resilience.mjs`, `scripts/test-workspace-chat.mjs`, `api/index.js`.
- **Dependencies:** `8C` (clean i18n/a11y baseline), `8D` (split `ChatSurface` chunk).
- **Risks & Mitigations:**
  - *Risk:* Accidentally altering provider priority or timeouts. *Mitigation:* Add explicit regression assertion in `scripts/test-nova-chat.mjs` pinning exact order `['arena', 'openrouter', 'gemini']` and `25 s` total budget.
  - *Risk:* Offline engine fabricates current orbital/weather data. *Mitigation:* Strict scientific-integrity test verifying offline engine refuses to invent current timestamps or live coordinates when no evidence payload is supplied.
- **Security, Performance, Accessibility & i18n Requirements:** Zero new paid APIs; strict loopback-only local inference unchanged; `Cache-Control: no-store` on chat responses; status chips use non-disruptive semantics (preserving `QA7-1` & `QA7-P1`); 100% `en`/`si`/`ta` copy parity.
- **Automated Test Requirements:** All existing NOVA suites (`test:nova-chat`, `test:nova-local-inference`, `test:nova-diagnostics`, `test:nova-resilience`, `test:nova-routes`, `test:nova-retrieval`, `test:workspace-chat`) plus new tests for evidence-grounded offline answers, URL scheme sanitization, and provider-priority lock.
- **Manual Verification Requirements:** Test `/chat` in real browser with (a) no cloud keys (offline engine with & without cached NASA evidence), (b) simulated 503/timeout fallback chain, (c) `en`/`si`/`ta` language switching, and (d) optional local Ollama loopback test if available.
- **Acceptance Criteria:** Provider order invariant 100% locked by test; offline engine grounds answers on attached NASA evidence with UTC citations; `0` unsafe Markdown link schemes rendered; honest localized provider chip rendered for every assistant turn.
- **Estimated Complexity:** Medium–High.
- **Rollback Strategy:** Revert `8E` commit and run `npm run build:api`; no DB schema changes.

---

## Subphase 8F — Scientific Integrity, Unified Provenance & Earth/Forge Modularization

- **Objective:** Standardize scientific provenance metadata across Home tiles, Earth Intelligence Lab, and Hypothesis Forge; introduce deterministic, auditable research export bundles (JSON/CSV/Markdown with SHA-256 hash); and decompose the `2,302`-line `TrendDetective.tsx` monolith into clean pure sub-modules without changing a single verified statistical equation.
- **User Benefits:** Consistent dataset citations, units, sample sizes, uncertainty ranges, and live-vs-cached badges on every scientific surface; reproducible research exports suitable for classroom, Space Apps, and citizen-science citations; safer future maintenance of Earth Lab.
- **Technical Scope:**
  1. **Shared Provenance Contract (`src/lib/science/provenance.ts`):** Define typed `ScienceProvenance` envelope (`source`, `dataset`, `retrievalUtc`, `units`, `sampleSize`, `uncertainty`, `freshness: 'live' | 'cached' | 'unavailable'`, `citationUrl`) and reusable accessible `<ProvenanceBadge />` component.
  2. **Deterministic Research Export Utility (`src/lib/science/researchExport.ts`):** Generate reproducible JSON, CSV, and Markdown briefs from Earth Lab and Hypothesis Forge containing full query inputs, provenance metadata, statistical method parameters, null/inconclusive caveats, and a Web Crypto SHA-256 digest.
  3. **Bit-Identical Decomposition of `TrendDetective.tsx` (`2,302` LOC):** Extract pure state/formatting helpers and focused chart/panel sub-components (`TrendControls`, `TrendSummaryGrid`, `TrendDiagnosticsTable`) while keeping `src/lib/earth/climateStatistics.ts` math **100% untouched** (verified bit-for-bit via `verify:stats`).
  4. **Explicit Uncertainty & Null-Result Guardrails:** Verify every Forge verdict and Earth Lab trend surfaces sample size (`n`), confidence bounds, and explicit "insufficient data" explanations when thresholds aren't met.
- **Affected Files / Modules:** `src/lib/science/provenance.ts` (new), `src/lib/science/researchExport.ts` (new), `src/ui/ProvenanceBadge.tsx` (new), `src/components/earth/TrendDetective.tsx` + extracted `src/components/earth/trend/` submodules, `src/features/hypothesis-forge/ForgeSurface.tsx`, `src/i18n/{en,si,ta}/earthIntelligence.ts`, `src/i18n/{en,si,ta}/hypothesisForge.ts`.
- **Dependencies:** `8C` (`ChartFrame` reflow & i18n parity), `8D` (split `ForgeSurface`).
- **Risks & Mitigations:**
  - *Risk:* Refactoring `TrendDetective.tsx` alters chart bindings or statistical displays. *Mitigation:* Freeze `climateStatistics.ts`, snapshot existing `verify:stats` and `test:earth*` outputs before refactoring, and require bit-identical statistical assertions plus `verify:explore` pass.
- **Security, Performance, Accessibility & i18n Requirements:** Export downloads use client-side `Blob` with CSV formula-injection escaping (`=`, `+`, `-`, `@` prefix guard); accessible `<dl>`/`<table>` provenance markup; 100% `en`/`si`/`ta` parity; zero fabricated data fallback.
- **Automated Test Requirements:** `test:stats`, `test:method-consistency`, `verify:stats`, `test:earth`, `test:earth-v2`, `test:earth-space-apps`, `test:forge`, `test:home-cards`, plus new unit tests for `provenance.ts`, deterministic SHA-256 export repeatability, and CSV formula-injection protection.
- **Manual Verification Requirements:** Export JSON/CSV/Markdown from Earth Lab and Hypothesis Forge in real browser, inspect timestamps/units/caveats/checksums, and confirm zero missing units across `en`/`si`/`ta`.
- **Acceptance Criteria:** `verify:stats` & `test:method-consistency` bit-identical PASS; `TrendDetective.tsx` decomposed to `< 800` LOC orchestrator; CSV injection guard verified; 100% of Earth Lab & Forge outputs display explicit source, units, UTC timestamp, and uncertainty/sample size.
- **Estimated Complexity:** High.
- **Rollback Strategy:** Revert `8F` commit cleanly; zero backend/DB schema dependencies.

---

## Subphase 8G — Liquid Glass Consolidation, Incremental TypeScript Migration & Parallel CI

- **Objective:** Finish Liquid Glass token consolidation across all remaining legacy stylesheets/components (without redesigning COSMORA), migrate the highest-risk legacy `.jsx`/`.js` monoliths to strict TypeScript (`0` explicit `any`), and split serial `npm test` (`~271 s`) into fast parallelizable tiers while preserving 100% of checks.
- **User Benefits:** Crisp, uniform Apple-inspired Liquid Glass optical polish across every dark/light/high-contrast/reduced-transparency surface; fewer runtime type bugs in ISS/AR/Asteroid/NOVA core modules; faster contributor iteration and regression detection.
- **Technical Scope:**
  1. **Liquid Glass Token Audit & Consolidation:** Replace residual ad-hoc `backdrop-filter` / hardcoded translucent backgrounds in `workspace.css`, `hypothesis-forge.css`, `ISSTracker`, `AsteroidRadar`, and `ARStarMap` with `--lg-*` tokens; add an automated CSS linter test rejecting nested `backdrop-filter` rules and raw un-tokenized blur declarations.
  2. **Incremental Strict TypeScript Migration (Top 5 Hotspots):** Migrate `src/components/ISSTracker.jsx` (`2,148` LOC), `src/components/ARStarMap.jsx` (`1,678` LOC), `src/components/AsteroidRadar.jsx` (`1,327` LOC), `src/components/EarthIntelligenceLab.jsx` (`1,309` LOC), and `server/novaChat.js` (`1,523` LOC) to `.tsx`/`.ts` in small atomic PRs while holding `test:any-budget` strictly at `0`.
  3. **Tiered Parallel Test Runner (`scripts/run-test-tiers.mjs`):** Group the 55+ independent Node test scripts into 4 bounded parallel worker pools (`unit`, `dom`, `security-sql`, `integration`) keeping `npm test` deterministic and cutting full-suite wall time from `~271 s` to `< 90 s` while keeping every individual `npm run test:*` script intact.
- **Affected Files / Modules:** `src/styles/workspace.css`, `src/styles/hypothesis-forge.css`, `src/styles/liquid-glass.css`, `src/components/{ISSTracker,ARStarMap,AsteroidRadar,EarthIntelligenceLab}.tsx`, `server/novaChat.ts`, `scripts/test-liquid-glass.mjs`, `scripts/run-test-tiers.mjs` (new), `package.json`, `api/index.js`.
- **Dependencies:** `8D`, `8E`, `8F` (avoid merge conflicts while `ChatSurface`, `novaChat`, and `TrendDetective` are actively changing).
- **Risks & Mitigations:**
  - *Risk:* Mass `.jsx` → `.tsx` rename breaks import paths or introduces regressions. *Mitigation:* Migrate one file per atomic commit, run full module-specific tests (`test:orbital-tracker`, `test:spacecraft-ar`, `test:earth*`, `test:nova-chat`) after each file.
  - *Risk:* Parallel tests collide on shared temp SQLite files or ports. *Mitigation:* Isolate worker temp directories (`os.tmpdir()` unique prefix) and enforce ephemeral port `0` binding across all server tests.
- **Security, Performance, Accessibility & i18n Requirements:** `test:any-budget` stays `0`; WCAG AA contrast preserved in Dark/Light/High-Contrast modes; zero nested `backdrop-filter`; zero behavioral drift in migrated modules.
- **Automated Test Requirements:** Full `npm test` (100% stages PASS in `< 90 s`), `lint` (`0` errors), `test:any-budget` (`0`), `test:liquid-glass` (zero nested blur / token compliance), `test:contrast`, `check:bundle`.
- **Manual Verification Requirements:** Side-by-side visual check of Explore, Workspace (Light & Dark), Chat, Forge, Earth Lab, Modals, and Mobile Nav under normal, `prefers-reduced-transparency: reduce`, and `prefers-contrast: more`.
- **Acceptance Criteria:** `0` nested `backdrop-filter` violations; top 5 legacy monoliths converted to strict TS with `0` explicit `any`; full `npm test` wall time reduced ≥ 50% with zero skipped tests.
- **Estimated Complexity:** High (executed as small sequential file-scoped commits).
- **Rollback Strategy:** Each file migration and runner change is an isolated commit reversible via `git revert` without touching neighboring modules.

---

## Subphase 8H — Real-World QA Closure, Isolated Staging Sign-Off & Production Release Gate

- **Objective:** Close every `NOT MEASURED` and `BLOCKED` gate carried over from Phase 7.2 (`RB-1` through `RB-6`) using real desktop browsers, physical assistive technologies, physical Android & iOS hardware, and a newly provisioned isolated non-production staging stack.
- **User Benefits:** Verified real-world reliability, accessibility, installability, and live NASA/Supabase/AI integration prior to any production release.
- **Technical Scope:**
  1. **Isolated Staging Stack Setup (User-Approved Infrastructure):** Provision non-production Supabase project, apply all `11` SQL files in `supabase/`, verify `50/50` RLS & `knowledge` bucket ACLs, bind Vercel `preview` env vars solely to staging Supabase + non-production test keys, and push approved branch for Vercel Preview build.
  2. **Cross-Browser & Reflow Gate:** Execute full `A2-BR-01`..`A2-BR-14` + `100%`/`200%`/`300%`/`400%` zoom + Playwright/axe-core suite across real Chromium, Firefox, and Safari.
  3. **Assistive Technology Gate:** Execute manual NVDA, JAWS, VoiceOver (macOS & iOS), and TalkBack (Android) checklists covering `QA7-1`, `QA7-P1`, `QA7-2`, `QA7-6`, `HIST-1`–`HIST-3`, modals, and focus restoration.
  4. **Physical Mobile Device Gate:** Verify physical Android Chrome and physical iOS Safari for PWA install/A2HS, standalone safe areas, offline reload, network recovery, non-destructive update banner (`8B`), 3D thermal/FPS pacing (`8D`), and camera/WebXR/QuickLook AR (`/explore/ar` `8A`).
  5. **Live Staging Integration Gate:** Run `check:apis`, `verify:earth`, isolated Supabase Auth/DB/Storage CRUD/RLS verification, and bounded NOVA fallback verification on staging preview; publish final `PHASE_8_RELEASE_READINESS.md` sign-off report.
- **Affected Files / Modules:** Documentation & QA evidence only (`docs/reports/PHASE_8_FINAL_REPORT.md`, `docs/reports/PHASE_8_REAL_WORLD_QA_SIGNOFF.md`, `docs/README.md`).
- **Dependencies:** `8A`–`8G` complete + explicit user approval for staging infrastructure & branch push.
- **Risks & Mitigations:**
  - *Risk:* Staging preview accidentally connects to production Supabase. *Mitigation:* Verify non-production project URL/hostname separation before executing a single Auth/DB write test; record zero secrets in reports.
- **Security, Performance, Accessibility & i18n Requirements:** Every single release blocker `RB-1`–`RB-6` must record empirical `PASS` evidence (zero `FAIL` blockers, zero unverified critical paths).
- **Automated Test Requirements:** Full `npm test`, `npm run build`, `npm run check:bundle`, `npm run check:pwa`, `npm run audit:env`, `npm run test:docs-links`, `npm run verify:stats`, and `npm run test:e2e` all `PASS`.
- **Manual Verification Requirements:** Signed evidence logs for Chromium/Firefox/Safari, NVDA/JAWS/VoiceOver/TalkBack, physical Android & iOS, and isolated staging Vercel/Supabase/NASA/AI probes.
- **Acceptance Criteria:** `0` open release blockers (`RB-1`–`RB-6` all `PASS`), independent QA review verdict `PASS`, ready for explicit user authorization to merge/deploy.
- **Estimated Complexity:** Medium (coordination-heavy across real devices and staging).
- **Rollback Strategy:** No production changes occur in `8H`; any staging regression halts promotion while production remains untouched.
