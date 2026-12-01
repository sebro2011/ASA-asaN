# COSMORA V3 — Phase 11.1 Scientific Review

Branch `arena/a0cc156d-asa-asan`, base `main@8f9c9d70403088264666921c286ea225a25531c9`.
Scope: the Reality-Fork engine constants and orbit initialisation in `src/lib/realityFork/`.

## 1. Sources checked

| Source | Used for |
|---|---|
| https://ssd.jpl.nasa.gov/astro_par.html | DE440 GM values (km³ s⁻²), `GMsun`, G, AU definition |
| https://ssd.jpl.nasa.gov/planets/phys_par.html | Mean radii (km) |
| https://ssd.jpl.nasa.gov/planets/approx_pos.html | Table 1 mean semi-major axes (AU), J2000 reference |

Reading note: the `approx_pos` page was read for Table 1 only; its element-set
ranges (1800–2050 AD) were not used for any computed value beyond the semi-major axes.

## 2. Comparison and decision

Each value below was compared with the JPL source. "Fix" means the engine value was changed
in `src/lib/realityFork/baseline.ts` (the only place these constants live).

| Quantity | Engine (before) | JPL | Result |
|---|---|---|---|
| G | 6.6743e-11 | CODATA 2018, as used by JPL | matches (no change) |
| AU | 1.495978707e11 m | IAU 2012 B2 (exact), JPL | matches (no change) |
| GM_sun | 1.32712440041e20 | 1.32712440041279419e20 | matches to 11 digits (no change) |
| Sun radius | 6.957e8 m | nominal 695 700 km | matches (no change) |
| Mercury GM | 2.2031868551e13 | 22031.868551 km³/s² | matches |
| Mercury mean radius | **2.4397e6 m** | **2439.4 km** | **error, fixed to 2.4394e6 m** |
| Mercury a | 0.38709927 AU | 0.38709927 AU | matches |
| Venus GM / radius / a | 3.24858592e14 / 6.0518e6 / 0.72333566 | 324858.592 / 6051.8 km / 0.72333566 | matches |
| Earth GM | 3.986004356e14 | 398600.435507 km³/s² | rounding only (relative 1e-10); fixed to full digits 3.98600435507e14 |
| Earth radius / a | 6.371e6 / 1.00000261 | 6371.0 km / 1.00000261 | matches |
| Mars GM | 4.282837362e13 | 42828.375816 (Mars system) | **error, fixed to 4.2828375816e13** (relative 5e-8) |
| Mars radius | 3.3895e6 | 3389.5 km | matches |
| **Mars a** | **1.523679 AU** | **1.52371034 AU** | **error, fixed to 1.52371034 AU** (≈4 800 km) |
| Jupiter GM | 1.26686534e17 | 126712764.1 km³/s² (Jupiter system) | **error, fixed to 1.267127641e17** (relative 2.0e-4, i.e. ~0.02 %) |
| Jupiter radius | 6.9911e7 | 69911 km | matches |
| **Jupiter a** | **5.2044 AU** | **5.20288700 AU** | **error, fixed to 5.20288700 AU** (≈2.3e8 km; the largest error found) |

Definition note: the Mars and Jupiter GM values are the JPL *system* values (planet plus
satellites). This is the correct choice for the heliocentric orbit of the planet's barycentre,
which is what the engine integrates. Using the body-only values would change the result by
the satellite mass only.

The `constantsNote` field now cites these JPL pages in place of the previous statement
"Not retrieved live in this session". Its contents are the same records the UI already shows.

## 3. Effect on tests

No test expected value was edited to make a test pass. After the corrections,
`node --import tsx --test --test-force-exit scripts/test-reality-fork.mjs` reports
**45 / 45 pass** (run in this sandbox; output in the session log). The tests check closed-form
Kepler results, conservation, reversibility, convergence and passport reconstruction; none of
them compares against a stored snapshot of the old constants.

## 4. Numerical methods

Not changed. Integrator, time step, tolerances, the circular-orbit initialisation and the
unit-conversion code are unchanged. This is consistent with the rule "do not change working
numerical methods without justification": only input data were corrected.

## 5. Remaining scientific limitations (unchanged, documented)

- Initial states are coplanar, circular approximations from mean semi-major axes. They are
  **not an ephemeris**. Eccentricity, inclination and true phases are omitted; the engine UI
  already says so. Replacing this with JPL's full Keplerian elements at J2000 would be a model
  change and is not part of 11.1.
- Positions for Mars and Jupiter are therefore phase-approximate at the 10⁻¹ level in their
  true positions. Any scientific claim about a real date must use a JPL ephemeris, not this engine.
- **Correction (Phase 11.3 check):** the catalogue contains six bodies only: Sun, Mercury, Venus,
  Earth, Mars and Jupiter (`BODY_CATALOG`, verified by running the engine). An earlier draft of
  this report wrongly listed Mercury–Neptune. Saturn, Uranus and Neptune are not in the engine,
  and their JPL values were not checked or added in this phase. Pluto, moons and asteroids are
  not included.
- The engine is a Newtonian point-mass model. General relativity, tides and non-gravitational
  forces are listed as unsupported (`UNSUPPORTED_EFFECTS`).

## 6. Verdict

Three scientific data errors (Mars a, Jupiter a, Jupiter GM) and one radius error (Mercury)
were demonstrable against JPL and have been corrected. Two rounding-level mismatches were
also brought to the JPL digits. No numerical method was changed. The engine is still a
circular-orbit approximation, and that is stated, not hidden.
