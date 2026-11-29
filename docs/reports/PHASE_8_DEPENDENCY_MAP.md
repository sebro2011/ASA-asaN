# COSMORA — Phase 8 Dependency Map & Execution Sequencing

**Date:** 2026-11-26  
**Baseline:** `ecd9f720ee606f471c627018ede872c7c307186a`  
**Purpose:** Visual dependency graph, critical path, parallelizable tracks, external prerequisites, and atomic module/test coupling rules so Phase 8 executes cleanly without merge conflicts or silent breakage.

---

## 1. Subphase Dependency DAG

```text
                    [Verified Baseline: ecd9f72 (Phase 7.1)]
                                       │
                                       ▼
          ┌────────────────────────────────────────────────────────┐
          │  8A: Security, Edge Parity & Browser QA Foundation     │
          │  (vercel.json CSP + /explore/ar camera + E2E harness)  │
          └──────────────────────┬─────────────────┬───────────────┘
                                 │                 │
                ┌────────────────┘                 └────────────────┐
                ▼                                                   ▼
   ┌──────────────────────────┐                       ┌──────────────────────────┐
   │ 8B: PWA Lifecycle &      │                       │ 8C: Accessibility,       │
   │ Precache Optimization    │                       │ Reflow & i18n Polish     │
   │ (single SW, update toast,│                       │ (HIST-1..4, ChartFrame   │
   │  drop 18 .woff fonts)    │                       │  320px reflow)           │
   └────────────┬─────────────┘                       └───────────┬──────────────┘
                │                                                 │
                └───────────────────────┬─────────────────────────┘
                                        ▼
          ┌────────────────────────────────────────────────────────┐
          │ 8D: Bundle Splitting, CSS Scoping & 3D/WebGL Governor  │
          │ (lazy ForgeSurface, route CSS split, single three,     │
          │  adaptive FPS governor & context-loss recovery)        │
          └──────────────┬─────────────────────────┬───────────────┘
                         │                         │
                         ▼                         ▼
        ┌─────────────────────────────┐  ┌─────────────────────────────┐
        │ 8E: NOVA AI Resilience &    │  │ 8F: Scientific Integrity,   │
        │ Grounded Local Fallback     │  │ Provenance & Research       │
        │ (cached NASA grounding,     │  │ Exports + TrendDetective    │
        │  honest UI chips, MD safety)│  │ modularization              │
        └──────────────┬──────────────┘  └──────────────┬──────────────┘
                       │                                │
                       └───────────────┬────────────────┘
                                       ▼
          ┌────────────────────────────────────────────────────────┐
          │ 8G: Liquid Glass Consolidation, Top-5 TS Migration     │
          │ & Tiered Parallel Test Runner (~271s → <90s)           │
          └────────────────────────────┬───────────────────────────┘
                                       │
         ┌─────────────────────────────┴───────────────────────────┐
         │  External Prerequisites Required Before 8H Entry:       │
         │  • Isolated non-production Supabase project + SQL apply │
         │  • User approval for branch push → Vercel Preview       │
         │  • Real browsers (Chrome/FF/Safari), AT & Android/iOS   │
         └─────────────────────────────┬───────────────────────────┘
                                       ▼
          ┌────────────────────────────────────────────────────────┐
          │ 8H: Real-World QA Closure, Staging Sign-Off &          │
          │ Production Release Readiness Gate                      │
          └────────────────────────────────────────────────────────┘
```

---

## 2. Critical Path vs. Parallelizable Tracks

- **Critical Path to Production Release Readiness:**
  `8A (Edge Security & E2E Foundation)` → `8B (PWA Safe Updates)` / `8C (A11y/Reflow/HIST-1..4)` → `8D (Bundle & 3D Stability)` → `8H (Real-World QA & Isolated Staging Sign-Off)`
- **Parallelizable Workstreams (Zero File Overlap):**
  - **`8B` and `8C`** touch disjoint files (`vite.config.ts` + `src/main.tsx` vs. `ExploreApp.tsx` + `Sparkline.tsx` + `TopBar.tsx` + `ChartFrame.tsx` + `src/i18n/`) and can execute in parallel once `8A` lands.
  - **`8E` and `8F`** can largely execute in parallel after `8D` splits `ForgeSurface` out of `ChatSurface.tsx`: `8E` owns `server/novaChat.js`, `src/utils/spaceLocalAiEngine.js`, and `src/workspace/chat/`; `8F` owns `src/lib/science/`, `src/components/earth/TrendDetective.tsx`, and `ForgeSurface.tsx`.
  - **`8G`** deliberately waits until `8D`, `8E`, and `8F` stabilize so `.jsx`/`.js` → `.tsx`/`.ts` migrations (`server/novaChat.js`, `EarthIntelligenceLab.jsx`) and CSS token sweeps do not collide with active feature work.

---

## 3. External Prerequisites Matrix

| Prerequisite | Required By | Current Status | Owner / Action Required |
| --- | :---: | :---: | --- |
| Explicit user approval to begin Phase 8 implementation | `8A` | Pending (awaiting review of this plan) | User authorization |
| Real headless Chromium / Firefox / WebKit runtime (workstation or CI runner with browser binaries) | `8A` (E2E execution), `8C`, `8D`, `8H` | Absent in current sandbox | QA workstation or browser-enabled CI runner |
| Dedicated non-production Supabase project + `11` SQL files applied | `8H` (`RB-1`) | Missing (`0` staging projects / `0` DB branches) | Infrastructure provisioning (never reuse production) |
| Vercel `preview` env vars re-bound to isolated staging Supabase + non-production `NASA_API_KEY` | `8H` (`RB-1`, `RB-6`) | Blocked (currently bound to production Supabase) | Vercel project settings update + approved branch push |
| Physical AT workstations (NVDA, JAWS, VoiceOver macOS) & physical mobile hardware (1 Android + 1 iOS) | `8H` (`RB-4`, `RB-5`) | Unavailable in sandbox | Manual QA device execution |

---

## 4. Atomic Module & Test Coupling Matrix (Do Not Split Across Commits)

The repository has strict cross-file regression guards. Modifying any left-hand file **requires** updating the coupled artifacts in the same atomic change:

| Primary Change | Must Update Atomically | Enforcing Guard |
| --- | --- | --- |
| Any edit to `server.ts`, `server/*`, or `package.json` | Rebuild `api/index.js` via `npm run build:api` | `npm run check:bundle` |
| Updating `server/securityHeaders.ts` CSP or `AR_CAMERA_ROUTE_PATTERN` | Mirror identical headers in `vercel.json` + `scripts/test-security-headers.mjs` | `npm run test:security-headers` |
| Localizing `aria-label="Breadcrumb"` in `TopBar.tsx` & `ExploreApp.tsx` (`HIST-3`) | Update 3 literal assertions in `scripts/test-phase3-ui.mjs` (`lines 115, 119, 308`) | `npm run test:design` |
| Modifying `vite.config.ts` Workbox `runtimeCaching` | Keep `/api/apod`, `/api/iss`, `/api/asteroids/neows` `NetworkOnly` rule **before** any `cacheName:` + verify `dist/sw.js` via `npm run build` | `npm run test:security-performance` & `npm run check:pwa` |
| Adding or renaming any `process.env.*` key | Document in `.env.example` & `docs/NOVA_INSTALLATION_GUIDE.md`; never reference in `src/` | `npm run audit:env` & `npm run test:workspace-security` |
| Adding or removing any i18n key in `src/i18n/en/*` | Add native translations in `src/i18n/si/*` and `src/i18n/ta/*` simultaneously | `npm run test:a11y` & trilingual parity check |
| Adding any report under `docs/reports/` | Index the new file in `docs/README.md` | `npm run test:docs-links` |
| Editing `src/components/earth/*` or `src/features/hypothesis-forge/*` | Verify `npm run verify:stats` + `npm run test:method-consistency`; note `npm run verify:explore` checks `git diff HEAD` and must be re-run post-commit | `npm run verify:stats` & `npm run verify:explore` |
| Migrating `.jsx`/`.js` → `.tsx`/`.ts` (`8G`) | Update explicit extensions in imports/tests and satisfy strict TS with `0` explicit `any` | `npm run lint` & `npm run test:any-budget` |

---

## 5. Recommended Safe Incremental Execution Order (Commit / PR Slicing)

1. **PR-1 (`8A`):** `vercel.json` + `server/securityHeaders.ts` CSP & `/explore/ar` camera parity + `test:security-headers` + optional `scripts/e2e/` scaffold + `api/index.js`.
2. **PR-2 (`8B`):** Single SW registration (`src/lib/pwaUpdate.ts`), draft-safe update banner, drop `.woff` from Workbox precache, verify `check:pwa` ≤ `4.5 MiB`.
3. **PR-3 (`8C`):** `HIST-1`–`HIST-4` fixes (`ExploreApp.tsx`, `Sparkline.tsx`, `TopBar.tsx`, `src/i18n/`, `test-phase3-ui.mjs`) + `ChartFrame.tsx` `320px` reflow hardening.
4. **PR-4 (`8D-1`):** Lazy `ForgeSurface` inside `ChatSurface.tsx` + route CSS splitting (`index.css`) + single `three` deduplication.
5. **PR-5 (`8D-2`):** Adaptive 3D FPS governor (`src/three/runtimeGovernor.ts`) + unified `webglcontextlost` recovery UI across 3D surfaces.
6. **PR-6 (`8E`):** Grounded offline NOVA engine (`spaceLocalAiEngine.js`), honest localized provider/fallback status chips, Markdown URL allowlist, and context compaction.
7. **PR-7 (`8F`):** Unified `ScienceProvenance` envelope, deterministic SHA-256 JSON/CSV/Markdown research exports, and bit-identical `TrendDetective.tsx` modularization.
8. **PR-8 (`8G-1`):** Liquid Glass token consolidation + nested-blur guard test + tiered parallel test runner (`scripts/run-test-tiers.mjs`).
9. **PR-9 (`8G-2`):** Sequential single-file strict TS migrations (`ISSTracker`, `ARStarMap`, `AsteroidRadar`, `EarthIntelligenceLab`, `server/novaChat`) holding `0` explicit `any`.
10. **Gate (`8H`):** Real-browser, physical AT, physical Android/iOS, and isolated staging Supabase/Vercel/NASA sign-off before any production release decision.
