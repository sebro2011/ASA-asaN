# COSMORA V3 — Phase 11 Implementation Report

Branch: `arena/a0cc156d-asa-asan` (base `8f9c9d7` on `main`). Nothing has been committed, pushed, or merged by this work.

## Scope and status

| Item | Scope | Status |
|---|---|---|
| 11.3 | Baseline selector, experiment config and cloning | Implemented, tested |
| 11.4 | Simulation controls, NOVA explanations (EN/SI/TA, from structured outputs only) | Implemented, tested. SI/TA copy is a draft pending native review |
| 11.5 | Scenario tree with comparison, diagnostics, engine-driven 3D view with WebGL fallback and reduced motion | Implemented, tested |
| 11.6 | Passport panel: JSON export, import and reproduction check | Implemented, tested, verified in browser (prior session) |
| 11.7 | Seven-section navigation grouped from existing routes | Implemented, tested, verified in browser |
| 11.8 | Responsive layouts (phone, tablet, desktop) | Lab layout verified at 390, 768, 1024, 1440 px |
| 11.9 | Performance | Partially measured (see below) |
| 11.10 | Final QA | See `COSMORA_V3_PHASE_11_FINAL_QA.md` |

## What was built

- **Lab engine surface** (`src/workspace/reality/RealityLabSurface.tsx`): baseline setup, scenario tree, clone form, simulation playback, diagnostics, explanation panel, 3D view, passport panel.
- **Fork and passport logic** (`src/lib/realityFork/`): baseline presets, validation, `createLab`, fork cloning with modification checks, lab diagnostics (including the momentum-drift check, which judges drift from the scenario's own start), explanations keyed by engine data only, and passport `buildPassport`, `reproducePassport`, `parsePassportText` (5 MB cap).
- **3D view** (`RealityScene3D.tsx`): positions come directly from engine samples; trails start at t = 0 and end at the cursor sample; lazy-loaded.
- **Navigation** (`src/app/navConfig.ts`, `Sidebar.tsx`, `MobileDrawer.tsx`): seven sections built from existing destinations, `NAV_SECTIONS` and `navSections()`. No routes were renamed or removed. Account renders in the sidebar footer.
- **Copy**: `nx*` reality-lab keys and `navSec*` section labels in EN, SI, TA.
- **Tests**: `scripts/test-reality-lab.mjs` (25 tests, A–Y), `scripts/test-reality-fork.mjs` (45 tests), two new navigation tests in `scripts/test-workspace-modules.mjs`. `test:reality-lab` added to `package.json`.

## Navigation grouping (11.7)

| Section | Destinations |
|---|---|
| Home | Mission Control (`workspace`) |
| Explore | Explore, Space News (`news`), Destinations (collapsible) |
| Reality Lab | Reality Lab |
| NOVA | NOVA Chat, Intelligence |
| Workspace | Missions, Observation Logs, Research Journal, Deep-Sky Research, Orbit Lab, Star Library, Observing Plan |
| Guardian | API Guardian |
| Account (footer) | Settings, Profile |

Every destination in `WORKSPACE_NAV`, `EXPLORE_NAV` and `ACCOUNT_NAV` appears in exactly one section. A test enforces this.

## Build and housekeeping

- `tsc --noEmit`: pass.
- `vite build`: pass (`dist/` is gitignored).
- `npm run build:api`: run. The `api/index.js` diff contains only the script strings from `package.json`, and the bundled `test` script equals `package.json`'s.
- `node_modules` was missing after a sandbox restore and was reinstalled with `npm ci`.

## Fix found during Phase 11 QA: lazy routes never rendered

`src/lib/lazyWithRetry.ts` created its `React.lazy` inside a component's `useState`. When the lazy child suspended on first mount, React discarded that state and remounted the wrapper, which created a new lazy component and a new import on every attempt. Every lazy route (Explore, Settings, News, Chat, all module surfaces, Reality Lab) stayed on its loading fallback. The development server showed the same symptom, and it matched the earlier 100% CPU hang in `test-workspace-dom.mjs`.

The fix creates the lazy component once per call site, subscribes mounted instances, and swaps the component on retry. The retry-event behaviour is unchanged. This file is outside the Phase 11 feature code, but it is required for any Phase 11 surface to render, so it is part of this branch.

After the fix:
- All 16 lazy routes render in the production preview (`/explore` to `/cosmovision`).
- The full-app lab flow works: build the lab, create a fork, compute the run, and export the passport (download succeeds, no errors).
- `test-workspace-dom.mjs` completes: 5/5 pass in about 4 seconds, where it previously never finished.
- Related suites still pass: phase 4.2 remediation (6), phase 6 production readiness (9), phase 7 experience (11).

## Known limitations and deferred items

- SI and TA navigation and reality-lab copy are drafts and need native-speaker review.
- The momentum-drift change in `lab.ts` is covered by tests; the full-app flow above does not exercise it directly.
- NOVA explanation and 3D view browser flows were not re-run this session. The WebGL fallback and reduced-motion behaviour were not re-verified.
- No Lighthouse or real-device performance run was done.
