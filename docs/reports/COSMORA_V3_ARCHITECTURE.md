# COSMORA V3 — Architecture

**Date:** 2026-11-30 (UTC) · **Engine version:** `cosmora-reality-fork/0.1.0`
**Status key:** **Built** = implemented and tested · **Planned** = designed here, not implemented.

The architecture follows the existing repository. It adds one isolated module tree and
does not migrate the framework or alter existing routes.

---

## 1. System layout

```
src/lib/realityFork/          Built   pure scientific core (no DOM, no network, no AI)
  units.ts                    Built   SI constants, unit whitelist, RealityForkError codes
  baseline.ts                 Built   body catalogue, provenance, synthetic baseline, validation
  nbody.ts                    Built   velocity Verlet N-body, diagnostics, collision tracking
  scenario.ts                 Built   modification parser, scenario tree, lineage, resolve
  experiment.ts               Built   run a resolved scenario; compare fork with baseline
  verify.ts                   Built   conservation, convergence, time-reversal, zero-perturbation
  passport.ts                 Built   canonical JSON, SHA-256, passport build, reproduction
  index.ts                    Built   public API

scripts/test-reality-fork.mjs Built   45 scientific tests (npm run test:reality-fork)

Reality Lab UI, Universe Explorer, NOVA explanations, Experiment Library, Scientific
Intelligence views, data-source adapters                              Planned (not built)
```

Existing modules (`src/lib/forge/*`, `src/components/*`, `server/*`, routes, i18n) are
unchanged by this milestone.

## 2. Scientific data flow

```
 Source (planned adapters)       Baseline (built)              Engine (built)
 ─────────────────────────       ─────────────────             ──────────────
 JPL Horizons  ──✗ not called    createSolarBaseline()  ─┐
   (fair-use: no browser         or user-provided input  │     integrate()
    use; no proxy)                                       ├──▶  velocity Verlet
 NASA/SPICE kernels ── planned   validateBaseline()     ─┘     + diagnostics
 user CSV/JSON ─────── planned                                       │
                                                                     ▼
                                                              compareRuns()
                                                                     │
                                  checkConservation / checkConvergence /
                                  checkTimeReversal / checkZeroPerturbation
                                                                     │
                                                                     ▼
                                                 buildPassport() → JSON export
```

Rules enforced in code:

- Every baseline field carries a provenance tag: `observed-constant`, `derived`, `synthetic`
  or `user`. Missing or invalid provenance is rejected by `validateBaseline`.
- Missing masses, non-positive masses, non-finite vectors, duplicate ids, overlapping
  bodies at the epoch, unsupported frames, unsupported time scales and non-SI baseline units
  are rejected with `INVALID_INPUT`.
- No value is silently invented. The synthetic solar baseline states its limits in
  `knownUncertainties`, and every passport carries them.

## 3. Physics engine design

**Equation:** `a_i = G Σ_{j≠i} m_j (r_j − r_i) / |r_j − r_i|³`, with `G = 6.6743×10⁻¹¹`.

**Integrator:** velocity Verlet (kick–drift–kick). Second order, time-reversible, symplectic.
Chosen because it is simple to audit, conserves momentum exactly for pairwise forces, and has
bounded energy error. Its order is checked numerically by step halving (see §8).

**Step handling:** the requested step is converted to `round(duration / step)` equal steps, so
the run ends exactly at the requested duration. The effective step is recorded in the
passport and a warning is emitted when it differs from the request.

**Numerical safeguards:**

| Condition | Response |
| --- | --- |
| Pair separation below 1 m | `NUMERICAL_SINGULARITY`; run aborted, not returned as a result |
| Pair separation below the sum of radii | Contact event recorded with first time, minimum separation and step count; run continues |
| Pair separation below the close-approach threshold | Close-approach event recorded |
| More than 2×10⁶ steps, more than 12 bodies, more than 5000 samples | Rejected with `INVALID_INPUT` |

**Diagnostics recorded per sample:** total, kinetic and potential energy; relative energy
drift; linear momentum magnitude; angular-momentum vector and its relative drift; and summary
maxima for each.

**Explicitly unsupported (named in every passport):** general relativity, planetary
oblateness (J2), radiation pressure, drag, tides, light-time, and bodies not in the input.

## 4. Reality-Fork lifecycle

```
 createSolarBaseline()  →  ScenarioTree(baseline, settings)
                               │
                 fork(parentId, name, modifications[])
                               │   parseModification()  rejects unknown kinds/fields/units
                               │   resolve()            replays the chain from the baseline
                               │   rollback on failure  (no half-built branch)
                               ▼
                 resolve(id) → { bodies, settings, lineage, explanations }
                               │
                 runResolved() → RunResult  →  compareRuns(baselineRun, forkRun)
                               │
                 buildPassport() → ExperimentPassport  →  JSON export
```

Supported modifications (the only ones the engine accepts):

| Kind | Fields | Units accepted |
| --- | --- | --- |
| `position` | body, axis, delta | m, km, AU |
| `velocity` | body, axis, delta | m/s, km/s |
| `mass` | body, factor (0.001 to 1000) | dimensionless |
| `duration` | value | s, day |
| `timeStep` | value | s, day |

Any other kind is refused by name. Requests for `relativity`, `j2`, `drag`,
`radiation-pressure` and similar are answered with `UNSUPPORTED_MODIFICATION` and an
explanation, never silently dropped.

**Scenario tree.** Node ids are deterministic (`baseline`, `baseline.1`, `baseline.1.2`).
Each node stores only its parent, its own modifications and a name. Physics state is never
stored in the tree; it is recomputed by replaying the chain from the untouched baseline. The
baseline is deep-copied when the tree is created, and tests verify that forking, resolving and
running leave it byte-identical.

## 5. Comparison design

`compareRuns` pairs samples by time within 10⁻⁶ s. It reports, for every body: maximum
position difference, final position difference (m and AU), final velocity difference, and the
first time the separation exceeds a stated threshold (default 10⁹ m, a presentation choice).
Energy and angular-momentum differences are reported as time series.

It does not interpolate. If the runs share fewer than two sample times it refuses to compare.

## 6. Experiment Passport model

The passport is one JSON document (`cosmora-experiment-passport/1`) with these blocks:

| Block | Contents |
| --- | --- |
| `experiment` | id (derived from the input checksum), name, scenario id, parent, lineage, note |
| `inputs` | engine version, full baseline, lineage, modifications, explanations, resolved bodies, settings |
| `inputChecksumSha256` | SHA-256 of the canonical JSON of `inputs` |
| `physics` | model, equation, integrator, requested and effective step, steps, frame, time scale, units, assumptions, unsupported effects, random-seed status (none) |
| `outputs` | summary, final state, optional comparison, `outputChecksumSha256` |
| `verification` | overall status (`pass` / `fail` / `not-run`), each check with measured value and tolerance, convergence study |
| `uncertainty` | `not-evaluated`, with the reason |
| `limitations`, `disclaimer` | Model limits and the statement of what a checksum does and does not prove |

**Canonical JSON:** keys sorted recursively; non-finite numbers rejected. The same input
therefore always hashes to the same value.

**Reproduction:** `reproducePassport` checks, in order: schema; input checksum; engine
version; then reruns the integrator from the passport's own inputs and compares the output
checksum. Each failure has its own status, so a user can see whether the file, the engine or
the output changed.

## 7. UI architecture (planned)

Not built in this milestone. The intended integration:

- Reality Lab as a new workspace route, lazy-loaded, using the existing `ErrorBoundary`,
  `Suspense` and route-naming conventions (`src/app/router.tsx`, `src/app/navConfig.ts`).
- Every new user-visible string added to `en`, `si` and `ta` at the same time, with the
  existing i18n parity tests extended.
- 3D views reuse the existing React Three Fiber setup and must provide a non-WebGL fallback.
- Scientific calculations never depend on the renderer; the UI reads results from the engine.

## 8. Verification architecture

| Check | Method | Basis of the tolerance |
| --- | --- | --- |
| Energy drift | Maximum relative drift over the run | Engineering threshold (1×10⁻⁴) for velocity Verlet at the stated step |
| Momentum | Residual `|P| / Σm|v|` | Exact for pairwise forces; tolerance 10⁻⁹ is round-off |
| Angular momentum | Maximum relative drift | Same engineering threshold |
| Convergence | Run at Δt, Δt/2, Δt/4; observed order `log₂(e₁/e₂)` | Pass if within ±0.5 of the theoretical 2 |
| Time reversibility | Forward, flip velocities, backward; compare to start | Round-off |
| Zero perturbation | Fork with no changes vs parent | Bit-identical required |
| Analytic Kepler | One period returns the body; quarter-period position | Closed form `P = 2π√(a³/μ)` |
| Analytic energy kick | Initial energy change equals `m(v·Δv + ½|Δv|²)` | Exact identity |

Statuses use the vocabulary `pass`, `fail`, `not-run`. The overall status is conservative: any
failure fails the result; any unrun check leaves it not-run.

## 9. NOVA integration (planned)

NOVA should receive **structured outputs** (the summary, the comparison and the verification
list), never raw trajectories it must reinterpret. It must not generate numerical results.
Explanations must cite the passport's fields. The existing NOVA provider fallback is retained.
No NOVA code was changed in this milestone.

## 10. Security boundaries

- The engine is pure TypeScript with no network, DOM or secret access. A test enforces this
  (`J0` in `scripts/test-reality-fork.mjs`).
- User input is parsed through `parseModification` and `validateSimulation`. Unknown fields are
  rejected, so mistyped input cannot be silently ignored.
- Imported passports are treated as untrusted: they are validated and their inputs are
  checksummed before they are recomputed.
- Server routes for Reality-Fork are not added. If they are added later, they must use the
  existing rate-limit and security-header middleware.

## 11. Performance strategy

- The engine is O(N²) per step with N ≤ 12, so the default six-body, two-year run completes
  in tens of milliseconds on the development sandbox (measured; see the final report).
- Heavy 3D code must stay lazy-loaded and out of the workspace entry chunk (planned).
- The integrator runs synchronously; a long run should move to a Web Worker before the UI
  exposes large step counts (planned).
