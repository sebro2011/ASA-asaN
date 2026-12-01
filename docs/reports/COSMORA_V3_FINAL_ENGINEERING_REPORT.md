# COSMORA V3 — Final Engineering Report (Milestone 1)

**Date:** 2026-11-30 (UTC) · **Branch:** `arena/a0cc156d-asa-asan` (base `8f9c9d7`)
**Engine version:** `cosmora-reality-fork/0.1.0`
**Commits:** none. Nothing pushed, merged or deployed.

---

## 1. Executive summary

The V3 brief describes eleven phases and a full redesign. This session completed the **scientific
foundation** of the Reality-Fork engine, its experiment passport, and the verification and test
layers, plus the required audit and prior-art documents. It did **not** build the Reality Lab
interface, NOVA integration, the new navigation, or any live data adapter. The brief asks for a
working, tested milestone rather than many incomplete interfaces, so those parts are left as
planned work (§16).

What works, and is tested:

- Baseline universes with per-field provenance (observed-constant, derived, synthetic, user).
- Forking from a baseline through five validated modification kinds, with unsupported physics refused by name.
- A branching scenario tree with deterministic ids, lineage, rollback on rejected forks, and a baseline that is never overwritten.
- A velocity-Verlet N-body integrator with energy, momentum and angular-momentum diagnostics, collision and close-approach tracking, and singularity guards.
- Baseline-versus-fork comparison on a shared time grid.
- Verification checks, each reporting a measured value against a declared tolerance.
- An experiment passport with canonical JSON, SHA-256 checksums of inputs and outputs, and a reproduction routine that detects tampering and engine-version changes.

Test status: **45 of 45** Reality-Fork scientific tests pass. Lint passes. Against the untouched
base commit, the existing suites show **no new failures**; the suites that fail were already
failing (§10).

## 2. Original repository state

See [`COSMORA_V3_PHASE_0_BASELINE_AUDIT.md`](COSMORA_V3_PHASE_0_BASELINE_AUDIT.md). In short: a
clean tree at `8f9c9d7`; a large, working Vite/React/Express application; eight suites already
failing on the base commit; no N-body engine before this work.

## 3. Implemented architecture

See [`COSMORA_V3_ARCHITECTURE.md`](COSMORA_V3_ARCHITECTURE.md). The engine is a pure TypeScript
module tree in `src/lib/realityFork/` with no DOM, network or secret access (enforced by test J0).
No existing module was edited.

## 4. New technology

**Reality-Fork engine** — a Newtonian point-mass N-body core whose inputs are a provenance-tagged
baseline, a validated chain of modifications, and whose outputs are verified against conservation,
convergence and reversibility checks and recorded in a checksummed passport.

The claim is limited to that combination as an **original COSMORA implementation**. Velocity Verlet
and N-body integration are standard, and REBOUND provides far more capable integrators. See
[`COSMORA_V3_PRIOR_ART_AND_NOVELTY_REPORT.md`](COSMORA_V3_PRIOR_ART_AND_NOVELTY_REPORT.md) for the
verified prior art and the parts not yet investigated. No "first" or "unique" claim is made.

## 5. Scientific methodology

- **Equation:** `a_i = G Σ_{j≠i} m_j (r_j − r_i)/|r_j − r_i|³`, `G = 6.6743×10⁻¹¹ m³ kg⁻¹ s⁻²` (CODATA 2018).
- **Integrator:** velocity Verlet, fixed step; effective step = duration / round(duration / requested step), so runs end exactly at the duration.
- **Units:** SI internally. Inputs accepted in m/km/AU, m/s / km/s, s/day; 1 AU = 1.495978707×10¹¹ m (IAU 2012).
- **Baseline:** synthetic circular coplanar orbits from mean semi-major axes, with the barycentre and total momentum removed. Labelled `synthetic-demonstration`. **Not an ephemeris.**
- **Constants:** GM and mean radii entered manually from literature values. Each is flagged for verification against the cited JPL/IAU source before publication. They were **not** retrieved live in this session.
- **Verification:** conservation (energy, momentum, angular momentum), step-halving convergence (observed order), time reversibility, zero perturbation, closed-form Kepler orbit, and an analytic energy identity for velocity kicks. Tolerances are declared in `DEFAULT_TOLERANCES` with their basis.

## 6. Prior-art findings

Verified and cited: JPL SSD API fair-use terms (no embedding in websites; one request at a time);
REBOUND's integrators and papers; NASA SPICE's kernel and propagation capabilities; OpenSpace's
SPICE-driven visualisation (IEEE CG&A 2018); NASA Eyes' 2026 Trajectory View.

The report also records two pre-existing COSMORA artefacts that overlap with this work: the
two-body Verlet in `src/lib/forge/science/simulation.ts` and the Hypothesis Forge evidence passport
in `src/lib/forge/passport.ts`. Reality-Fork does not reuse their code.

Not investigated: GMAT, Astropy, SkyPortal, ASTRA, digital-twin and counterfactual-simulation
literature, AI hypothesis-generation systems, and provenance standards. No claims are made about them.

## 7. Features implemented

| Feature | Status | Evidence |
| --- | --- | --- |
| Unit conversion with whitelist and rejection of unknown units | Built | E1–E4 |
| Synthetic solar baseline with barycentre removal and provenance | Built | E5, E6 |
| Baseline validation (masses, vectors, duplicates, overlap, frame, epoch, units) | Built | F1–F3 |
| Simulation-setting validation (step, duration, samples, integrator, budget) | Built | F4 |
| Modification parsing (strict keys; five kinds; refusal of unsupported models) | Built | F5, F6, I4 |
| Velocity-Verlet N-body integrator with diagnostics | Built | A1, C1–C4 |
| Singularity guard (< 1 m) and contact / close-approach events | Built | F8, D3, D4 |
| Scenario tree: deterministic ids, lineage, inheritance, rollback, validation | Built | F7, G1–G4 |
| Baseline-versus-fork comparison on shared samples | Built | C5–C7 |
| Verification checks (conservation, convergence, reversibility, zero perturbation) | Built | B1, C1–C2, D1–D2 |
| Experiment passport with SHA-256 input and output checksums and canonical JSON | Built | H0–H6 |
| Reproduction routine with separate input, engine and output failure statuses | Built | H1–H4 |
| Explicit unsupported-physics list in every passport | Built | I1–I3 |
| Passport JSON **export** | Built as a JSON object (`buildPassport` → `JSON.stringify`); no download UI | H1 |
| Reality Lab UI, fork editor, timeline, scenario-tree view, 3D views | **Not built** | — |
| NOVA explanations of results | **Not built** | — |
| Experiment Library / saved experiments | **Not built** | — |
| Live data adapters (SPICE kernels, user import) | **Not built** | — |
| Monte Carlo / uncertainty propagation | **Not built**; no input uncertainties exist, so none is claimed | I3 |
| Web Worker execution | **Not built** | — |

## 8. Files changed

**Added**

- `src/lib/realityFork/units.ts`, `baseline.ts`, `nbody.ts`, `scenario.ts`, `experiment.ts`, `verify.ts`, `passport.ts`, `index.ts` (≈1,850 lines)
- `scripts/test-reality-fork.mjs` (45 tests)
- `docs/reports/COSMORA_V3_PHASE_0_BASELINE_AUDIT.md`
- `docs/reports/COSMORA_V3_PRIOR_ART_AND_NOVELTY_REPORT.md`
- `docs/reports/COSMORA_V3_ARCHITECTURE.md`
- `docs/reports/COSMORA_V3_FINAL_ENGINEERING_REPORT.md` (this file)

**Modified**

- `package.json`: adds `test:reality-fork` and appends it to the `test` chain (text edit; formatting unchanged).
- `docs/README.md`: new "COSMORA V3" section linking the four reports.
- `api/index.js`: **regenerated** by the existing `test:space-build-security` suite (it runs `npm run build`). The bundle embeds `package.json`'s scripts, so the diff contains only the three script lines changed above. This is what `check:bundle` expects. It must be committed with the `package.json` change.

**Ignored and generated (not tracked):** `node_modules/`, `dist/`.

**Not modified:** every existing source file, server route, Supabase migration, environment file,
and existing test.

## 9. Features preserved

No existing feature was removed or edited. Evidence: the per-suite regression run in §10 compares
each existing suite with its base-commit result. No suite that passed at baseline fails now.

## 10. Tests executed

| Command | Result |
| --- | --- |
| `npm run lint` (`tsc --noEmit`) | **Pass** (before and after) |
| `npm run test:reality-fork` | **45 / 45 pass** |
| Per-suite run of every suite in `npm test`, base commit | 51 pass, 9 not passing (8 fail, 1 hang) |
| Per-suite run of every suite in `npm test`, after change | 54 pass, 7 not passing (6 fail, 1 hang) |
| `test:docs-links`, `test:hygiene`, `test:any-budget` | see below |

Per-suite results (after change). A **Yes** means the suite was already failing on the base commit with the same cause.

| Suite | Base | After | Note |
| --- | --- | --- | --- |
| `test:phase7-1` | fail | fail | Yes — 2 of 12 (chat announcements; Forge button) |
| `test:phase8a` | fail | fail | Yes — CSP `script-src 'self'` mismatch |
| `test:phase8b` | fail | **pass** | Order-dependent; see note A |
| `test:phase8d` | fail | **pass** | Order-dependent; see note A |
| `test:api-routes` | fail | fail | Yes — ISS endpoint assertion |
| `test:space-videos` | fail | fail | Yes — `public/sw.js` missing |
| `test:docs-links` | fail | fail | Yes — 2 pre-existing `docs/reports/*` files are unlinked |
| `test:any-budget` | fail | fail | Yes — explicit `any` count above budget of 0 |
| `test:workspace` | hang | hang | Yes — `test-workspace-dom.mjs` does not finish in this sandbox |
| `test:reality-fork` | — | **pass** | New; 45 tests |
| All other suites | pass | pass | — |

Note A. `test:space-build-security` runs `npm run build`, which creates `dist/`. `phase8b` and `phase8d` read `dist/`, so they fail on a clean tree when they run before that suite and pass after it. This is pre-existing test-order coupling, not a change caused by V3.

`docs-links` note: the two pre-existing unlinked files are unchanged. The new V3 documents are linked, so this suite does not get worse. Its third check is the same one that failed at baseline.

Not run: `test:e2e` (browser QA), `test:earth-smoke`, `check:apis` (live probes), and a browser visual check of any layout (no UI was changed).

## 11. Test results — scientific tests (Part 13 coverage)

| Part 13 test | Covered by | Result |
| --- | --- | --- |
| A — deterministic reproducibility | A1 (bit-identical trajectories) | Pass |
| B — zero perturbation | B1 (fork with no change equals parent exactly) | Pass |
| C — conservation | C1, C2, C8 | Pass |
| D — time-step convergence | D1 (observed order), D2 (time reversal) | Pass |
| E — unit consistency | E1–E4 | Pass |
| F — invalid input rejection | F1–F8 | Pass |
| G — scenario lineage | G1–G4 | Pass |
| H — passport reconstruction | H0–H6 | Pass |
| I — physics model limitations | I1–I5 | Pass |
| J — existing COSMORA regression | §10 per-suite comparison | No new failures |

Scientific checks (measured in this sandbox, default 2-year run, 1-day step, six bodies):

| Quantity | Measured | Tolerance | Status |
| --- | --- | --- | --- |
| Max relative energy drift | 1.72 × 10⁻⁸ | 1 × 10⁻⁴ | pass |
| Max residual momentum / Σm\|v\| | 2.29 × 10⁻¹⁵ | 1 × 10⁻⁹ | pass |
| Max relative angular-momentum drift | 3.97 × 10⁻¹⁵ | 1 × 10⁻⁴ | pass |
| Observed convergence order (steps 731 / 1461 / 2922) | 1.995 | 2 ± 0.5 | pass |
| Time-reversal relative return error | 1.57 × 10⁻¹⁴ | 1 × 10⁻⁶ | pass |
| Kepler closure after one analytic period (4000 steps/orbit) | 5.2 × 10⁻⁶ relative | < 1 × 10⁻⁵ (test threshold) | pass |
| Kepler energy drift over one period | 1.5 × 10⁻¹² | < 1 × 10⁻⁸ (test threshold) | pass |

The tolerances marked "test threshold" were chosen before the run and are not tuned to the output.
The measured Kepler closure (5.2 × 10⁻⁶) is well inside them. The figures above were taken from a
direct run of the engine during this session.

One test was adjusted during development. H6 originally assumed the requested step would be used
exactly, but 0.5 Julian years is not a whole number of days, so the engine correctly adjusts the step.
The test was corrected to assert the actual invariant (steps × effective step = duration). The
engine was not changed.

## 12. Performance measurements

Measured in this sandbox (Node v22.22.3), one run each, no warm-up control:

| Run | Steps | Wall time |
| --- | --- | --- |
| 6 bodies, 2 years, 1-day step | 731 | 20.9 ms (includes JIT warm-up) |
| 6 bodies, 10 years, 1-day step | 3653 | 3.7 ms |
| Convergence study (three runs) | 731 + 1461 + 2922 | not separately timed |

No before/after comparison with the existing application was made. The existing application's
performance was **not** measured in this session, so no improvement claim is made. The target
hardware in the brief (i5-3330-class CPU, 8 GB RAM, GTX 960) was not available and was not
emulated.

## 13. Security findings

- **Engine boundary:** the engine has no network, DOM or secret access. Test J0 enforces this with a static check.
- **Input handling:** unknown modification fields and kinds are refused, not ignored. Unknown units are refused. Numeric inputs must be finite. Step budget and body count are capped.
- **Imported passports** are treated as untrusted: their inputs are checksummed before recomputation, and their schema and engine version are checked.
- **Checksum scope:** SHA-256 detects edits to a file. It does not establish scientific correctness. The passport's disclaimer says so.
- **JPL:** the SSD/Horizons API is not called, not proxied, and not referenced in any code path, per its fair-use terms.
- **Finding (pre-existing, not changed):** `.env.example` documents `NEXT_PUBLIC_NASA_API_KEY`. The `NEXT_PUBLIC_` prefix usually means a value is exposed to the browser bundle. This needs a review of whether a key is ever set in production. No secret was read or printed in this session.
- **Finding (pre-existing):** `test:space-build-security` rebuilds `api/index.js` and `dist/` as a side effect. A test suite that writes tracked files can leave the working tree dirty.
- **Finding (pre-existing):** `test:workspace-dom` can hang without a timeout.

## 14. Scientific limitations

- **Synthetic baseline.** Positions and velocities are circular coplanar approximations. They are not an ephemeris, and no result from the built-in baseline describes the real Solar System on any date.
- **Newtonian point masses only.** Mercury's relativistic perihelion precession is absent. Planetary oblateness, radiation pressure, drag, tides, light-time and non-gravitational forces are not modelled. Every passport lists these.
- **Body set.** Only the bodies in the input exist. Moons, asteroids and spacecraft are absent unless added.
- **Integrator.** Fixed-step velocity Verlet. Close encounters with separations comparable to the step may need a smaller step, which the user must choose. Contacts are flagged, not resolved.
- **Frame and time scale.** Declared but nominal: no SPICE kernel, no light-time, no observer geometry, and no conversion from TDB to any other scale.
- **Comparison.** Only samples with matching times are compared. There is no interpolation, so different steps can leave few common samples.
- **Constants.** GM and radius values were entered manually and need verification against the cited sources.
- **Tolerances.** The energy and angular-momentum tolerances (1 × 10⁻⁴) are engineering thresholds, not theorems.
- **No uncertainty.** No input uncertainties exist, so no confidence statement is made.

## 15. Known issues

1. Eight pre-existing suite failures remain, unchanged (§10). They were not fixed, because each is outside this milestone's scope and fixing them would mean changing existing behaviour.
2. `test:workspace` hangs in this sandbox (pre-existing).
3. `api/index.js` must be committed together with `package.json` when the branch is committed. It is regenerated but not committed.
4. `dist/` now exists in the working tree (ignored by Git). It was created by an existing suite's build.
5. The engine's `integrate` is synchronous. Long runs with many samples would block the UI if called on the main thread (no UI exists yet).
6. Passports embed the full resolved input, so passports for large systems will be large. No size limit beyond the engine's step and sample caps is enforced on export.
7. The `note` field of a scenario is stored in the passport as text and has a 500-character cap. It is not otherwise sanitised; it must be escaped if ever rendered as HTML.

## 16. Incomplete work

Planned and **not** delivered in this milestone:

- **Phase 4 — Reality Lab UI:** baseline selector, fork editor, scenario tree, timeline, comparison charts and 3D overlays. Requires trilingual strings (en/si/ta), responsive layouts, and an accessibility check.
- **Phase 6 — NOVA integration:** explanation of structured outputs. Must cite passport fields and must not generate numbers.
- **Phase 7 — Navigation redesign:** Command Center, Universe Explorer, Experiment Library, and integration of the existing modules into the new navigation. Existing modules must stay reachable.
- **Phase 8 — Performance:** measurement of the existing application and the Reality Lab before and after the change; route-level code splitting; a Web Worker for long integrations.
- **Scientific data:** SPICE kernel reader or permitted imported dataset; a source-attributed adapter boundary. The JPL restriction stands.
- **Passport export UI:** a download control. The JSON is already produced by `buildPassport`.
- **Browser QA:** `test:e2e`, mobile and desktop screenshots. None were produced.
- **Prior art:** the un-investigated items in the novelty report.

## 17. Recommended next phase

1. **Fix the existing test-hygiene issues first**, separately from V3: make `test:phase8b`/`8d` build their own `dist/` or be explicitly ordered; add a timeout to `test:workspace-dom`; make `test:space-build-security` not write tracked files, or write them to a temp path; and address the eight pre-existing failures one at a time with their own reports.
2. **Complete the novelty investigation** (§8 of the novelty report) before the UI names the feature. Read the REBOUND papers at source.
3. **Verify the GM and radius constants** against the JPL planetary-constants document and record the exact version used.
4. **Build the Reality Lab UI** as a single lazy-loaded route that consumes only `src/lib/realityFork/index.ts`, with en/si/ta strings added together and the i18n parity test extended.
5. **Commit** the work on this branch once the reviewer has read the reports. Remember `api/index.js` and `package.json` belong in the same commit.
