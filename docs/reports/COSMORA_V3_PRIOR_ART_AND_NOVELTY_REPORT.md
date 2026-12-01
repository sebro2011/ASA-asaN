# COSMORA V3 — Prior Art and Novelty Report

**Date of investigation:** 2026-11-30 (UTC)
**Status:** partial. The investigation covered the systems below for which a source was
retrieved in this session. Several requested areas were **not investigated** and are listed
in §8. Nothing in this report is a claim of world-first status.

---

## 1. Summary

- Mature, well-documented tools already exist for the individual parts of the problem:
  N-body integration (REBOUND), ephemerides and frame handling (NASA SPICE), SPICE-driven
  mission visualisation (OpenSpace), and browser mission visualisation (NASA Eyes).
- Reality-Fork's N-body integrator is **not** a technical novelty. Velocity Verlet is a
  standard second-order symplectic method, and REBOUND ships several symplectic and
  high-accuracy integrators. COSMORA's engine should be described as a small, validated
  implementation of a standard method.
- The candidate differentiator is the **workflow**: a baseline with explicit per-field
  provenance, a branching tree of modifications that replays from an untouched baseline,
  per-run conservation and convergence checks, and an exportable passport with SHA-256
  checksums of inputs and outputs, all in one browser-deployable product. This is the only
  point at which the claim is made, and it is stated as an original COSMORA implementation,
  not as a first.
- Whether this workflow already exists elsewhere in equivalent form has **not been
  established**. §8 lists what remains to be searched.

## 2. Date and method

Searches were run on 2026-11-30 against the public web. Each source below was retrieved as a
search result or a fetched page in this session; the excerpt is what the source states. Where
a claim rests on a secondary source it is marked as such.

## 3. Existing technology and capabilities (verified in this session)

### 3.1 JPL Horizons and the SSD API

- The SSD API documentation states a fair-use policy: limit requests to what is reasonably
  necessary, submit **only one API request at a time**, cache and reuse results where
  practical, and "You may *not* embed these APIs in your website (per NASA CORS policy)."
  Source: [JPL SSD API documentation](https://ssd-api.jpl.nasa.gov/doc/index.php) and the
  [SSD/CNEOS API server index](https://ssd-api.jpl.nasa.gov/index.php), which lists Horizons,
  Horizons File and Horizons Lookup.
- **Consequence for COSMORA:** Horizons must not be called from the browser, and a backend
  proxy used to work around the missing CORS header would circumvent an explicit
  restriction. Reality-Fork therefore does not call Horizons. The baseline is a labelled
  synthetic approximation (see the architecture document).

### 3.2 REBOUND (N-body code)

- REBOUND is described as an open-source multi-purpose N-body code with integrators
  "WHFast, WH, SEI, LEAPFROG" (symplectic), "IAS15" (high-accuracy, adaptive, non-symplectic)
  and collision detection. Papers cited by the project: Rein & Liu (2012, A&A 537, A128),
  Rein & Spiegel (2015, MNRAS 446, 1424), and Rein & Tamayo on WHFast (arXiv:1506.01084).
  Source: [REBOUND on PyPI](https://pypi.org/project/rebound/1.2.0/) (project documentation
  as published there).
- A secondary source reproduces the integrator table, which lists LEAPFROG as "second order,
  symplectic" and WHFast as second-order with corrector terms. Source (secondary):
  [quasars100/Resonance_testing_scripts](https://github.com/quasars100/Resonance_testing_scripts).

### 3.3 NASA SPICE

- SPICE provides SPK kernels (ephemerides), PCK, IK, frame kernels, leap-second tables and
  meta-kernels, and "Two-body Keplerian propagation", TLE propagation, light-time and stellar
  aberration, and frame transformations. Source: [NAIF SPICE tutorial (PDF)](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/Tutorials/pdf/individual_docs/SPICE_Tutorials_all.pdf).
- SPICE explicitly carries time scales (TDB, ET, UTC). This is the standard against which
  COSMORA's "frame and time-scale" fields should be measured in future work.

### 3.4 OpenSpace

- OpenSpace is "open source interactive data visualization software" that uses SPICE kernels
  "to replicate previously flown and planned missions", including OSIRIS-REx. Source:
  [OpenSpace, IEEE Computer Graphics and Applications 38(5), 2018](https://doi.org/10.1109/mcg.2018.053491735);
  the article's text is also summarised in a [CDS article](https://medium.com/center-for-data-science/openspace-bringing-nasa-research-to-the-public-18727ecaa110).
- OpenSpace's emphasis is immersive visualisation of mission-accurate SPICE data, not
  branchable counterfactual experiments.

### 3.5 NASA Eyes on the Solar System

- NASA's Eyes provides a browser 3D view of planets and missions. A 2026 NASA blog post
  describes a **Trajectory View** that draws full mission paths for Artemis I/II and
  Voyager 1/2, with more missions "to be added". Source: [NASA Science, "Trajectory View feature goes live!"](https://science.nasa.gov/blogs/eyes/2026/04/30/trajectory-view-feature-goes-live/).
- Eyes is a visualisation of NASA trajectory data. It is not documented here as offering a
  scenario tree, a user-modified state, or an exportable experiment record.

### 3.6 COSMORA's own prior work (in-repository)

| Existing artefact | What it does | Overlap with Reality-Fork |
| --- | --- | --- |
| `src/lib/forge/science/simulation.ts` | Two-body Kepler orbit by velocity Verlet with a period-closure check; projectile with drag (RK4); damped oscillator; Newton cooling. Each has declared assumptions and limitations. | Overlaps the integrator choice. Single two-body only; no branching, no passport. |
| `src/lib/forge/passport.ts` | JSON / Markdown / HTML **evidence passport** for Hypothesis Forge investigations, with source provenance and payload hashes. | Overlaps the passport concept. It is not a simulation passport and records no simulation inputs. |
| `src/workspace/modules/OrbitLabSurface.tsx` | Kepler period and circular speed from formulas with the substituted figures shown. | Formula calculator, not a simulation. |

These artefacts were built before V3. Reality-Fork reuses none of their code. The overlap is
recorded so the novelty argument does not depend on pretending they do not exist.

## 4. Comparison table

| Technology | What it already does (per the sources in §3) | Similarity to Reality-Fork | Difference (what COSMORA V3 does differently) | Source |
| --- | --- | --- | --- | --- |
| JPL Horizons / SSD API | Ephemerides and small-body data via an API under a fair-use policy that forbids embedding in websites | Supplies state vectors for the same kind of baseline | COSMORA does **not** call it; it uses a labelled synthetic baseline. Adapter boundary documented, not implemented. | [SSD API doc](https://ssd-api.jpl.nasa.gov/doc/index.php) |
| NASA SPICE | Kernel-based ephemerides, frames, time scales, Keplerian and TLE propagation | Same reference-frame and time-scale concerns | No SPICE kernel reader is implemented. COSMORA states frame and time scale in every baseline and passport. | [NAIF tutorial](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/Tutorials/pdf/individual_docs/SPICE_Tutorials_all.pdf) |
| OpenSpace | Open-source immersive visualisation of SPICE-driven missions | Both visualise solar-system motion | OpenSpace visualises mission data; COSMORA proposes branched, Newtonian counterfactuals with conservation diagnostics. (UI work for V3 is not yet built.) | [IEEE CG&A 2018](https://doi.org/10.1109/mcg.2018.053491735) |
| NASA Eyes | Browser 3D with mission trajectories (Trajectory View, 2026) | Browser-based solar-system view | Eyes presents NASA trajectories; COSMORA lets a user change a state and compare with the baseline. | [NASA Science 2026](https://science.nasa.gov/blogs/eyes/2026/04/30/trajectory-view-feature-goes-live/) |
| REBOUND | N-body integrators (WHFast, WH, SEI, LEAPFROG, IAS15), collisions, Python and C | Same physical model (point-mass N-body); velocity Verlet is one of the standard methods | REBOUND is a research library with far higher performance and more integrators. COSMORA has a small pure-TypeScript engine with 6 bodies in the default baseline and no collision resolution. COSMORA adds the scenario tree and passport. | [REBOUND on PyPI](https://pypi.org/project/rebound/1.2.0/) |
| COSMORA Forge two-body (pre-V3) | Two-body Kepler by velocity Verlet with a closure check | Same integrator family | Single body pair, no branching, no passport, no multi-body verification. | in-repo |
| COSMORA Forge evidence passport (pre-V3) | Passport for statistical investigations with provenance | Same genre (reproducible record) | Records investigation evidence, not simulation inputs or integrator settings. | in-repo |
| Astropy, GMAT, SkyPortal, ASTRA, scientific digital twins, counterfactual-simulation literature, AI hypothesis generation, provenance systems | **Not investigated in this session** | — | — | — |

## 5. Where Reality-Fork is similar to existing work

- Point-mass Newtonian N-body integration, with a symplectic method, is textbook and is
  implemented by REBOUND and others.
- Reference frames and time scales are declared, as SPICE does, though COSMORA's are nominal.
- Visual browser exploration of the solar system is provided by NASA Eyes and OpenSpace.
- Reproducible records already exist in COSMORA's Forge passport.

## 6. Where it differs, and the limits of the difference

| Area | Reality-Fork (this milestone) | Limit |
| --- | --- | --- |
| Baseline | Per-field provenance (`observed-constant`, `derived`, `synthetic`, `user`); synthetic demonstration flagged in every passport | No real ephemeris; positions are circular approximations |
| Branching | Tree of modifications; children resolve from the untouched baseline; rejected forks leave no branch | Modifications limited to position, velocity, mass and time settings |
| Verification | Conservation, step-halving convergence, time-reversal, zero-perturbation checks, each with a measured value and declared tolerance | Tolerances are engineering thresholds, not theorems |
| Passport | Canonical JSON, SHA-256 of inputs and outputs, reproduction routine, explicit unsupported-physics list | A checksum shows the file was not altered, not that the physics is right |
| Honesty mechanisms | Refusal of named unsupported models (e.g. relativity, J2, drag) rather than silent omission | Scope of the refusal list is finite |

## 7. Technical limitations, undocumented assumptions and open questions

Limitations (stated in the engine and passport):

- Newtonian point masses only. Mercury's relativistic perihelion precession is absent.
- No J2, radiation pressure, drag, tides, light-time or non-gravitational forces.
- O(N²) force evaluation, at most 12 bodies.
- Collisions are flagged, not resolved; contact is point-mass contact against radius sums.
- The integrator is fixed-step velocity Verlet. Adaptive methods (IAS15) are not implemented.

Assumptions that are not documented elsewhere and that a reviewer should check:

- The GM and mean-radius constants were entered manually from literature values and were not
  retrieved live. Each is marked in the code for verification against the cited JPL / IAU
  source before scientific publication.
- The synthetic baseline sets all initial phases to zero, a demonstration choice.
- Comparison between runs with different step sizes uses only the shared sample times.

## 8. Relevant citations and areas requiring further research

Cited in this report (all retrieved 2026-11-30):

1. JPL SSD API fair-use and documentation — https://ssd-api.jpl.nasa.gov/doc/index.php
2. SSD/CNEOS API server — https://ssd-api.jpl.nasa.gov/index.php
3. REBOUND (PyPI listing with paper citations) — https://pypi.org/project/rebound/1.2.0/
4. NAIF SPICE tutorial — https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/Tutorials/pdf/individual_docs/SPICE_Tutorials_all.pdf
5. OpenSpace, IEEE CG&A 2018 — https://doi.org/10.1109/mcg.2018.053491735
6. NASA Science, Eyes "Trajectory View" (2026-04-30) — https://science.nasa.gov/blogs/eyes/2026/04/30/trajectory-view-feature-goes-live/
7. Secondary: REBOUND integrator table as reproduced in a GitHub project — https://github.com/quasars100/Resonance_testing_scripts

Areas requiring further research (**not** investigated; no claims are made about them):

- Original REBOUND papers (Rein & Liu 2012; Rein & Spiegel 2015; Rein & Tamayo WHFast) read at source, not via secondary summaries.
- GMAT, Astropy, SkyPortal, ASTRA: documented capabilities and any branching or experiment-record features.
- Scientific digital twins and counterfactual physical simulation in the literature (e.g. via arXiv, Google Scholar, Crossref).
- AI-assisted hypothesis generation in astronomy and the reproducibility of those systems.
- Provenance and experiment-record standards and tools for computational science.
- The JPL and IAU sources for every GM and radius constant used in the engine.

## 9. Proposed differentiator, stated with its limit

> "COSMORA Reality-Fork is an original COSMORA implementation of an integrated, branchable,
> reproducible scientific experimentation workflow for a Newtonian point-mass Solar System
> model, with per-field baseline provenance, validated modification chains, verification
> checks and a checksummed experiment passport."

This wording avoids the claims "first", "unique" and "nobody has done this". It should be
revised if the §8 investigation finds an existing system with the same combination of
features.
