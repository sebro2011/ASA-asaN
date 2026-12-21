# COSMORA V4 — Beyond Exploration

**Local development preview · 4.0.0**
Base repository [sebro2011/ASA-asaN](https://github.com/sebro2011/ASA-asaN) at [1542e2f](https://github.com/sebro2011/ASA-asaN/commit/1542e2ff071c9c82d415c921047fd546650ac2d4). The handoff contains 20 modified and 35 added files. No files were deleted. No push, merge, deployment, production database change or publication was made.

## Start with a reproducible experiment

Run the app using the [build instructions](DEPLOYMENT.md) and open **Explore → Science Labs** at `/explore/labs`. The main tools are public. **All labs** lists 15 destinations. Universe X also serves as Universe Sandbox.

1. In Universe X, import [the example input](example.json) under **Replay a passport**. The worker recomputes a synthetic inner solar system from the initial state.
2. Pin the run, halve the step and compare sampled energy errors. Export the CSV to compare final coordinates. In the local check, the error dropped from about 9.55 × 10⁻⁹ to 1.36 × 10⁻⁹.
3. Run **Stellar collision**. NOVA Scientist can review that contact time, analyze a pasted series and prepare a research report. Save a JSON passport before leaving the lab if you want to reproduce the orbit later.
4. In Telescope, point at M42 and query Gaia. Survey cutouts and catalog rows come from remote providers. In Mars Colony, choose a site and build an extractor before advancing one sol. The colony uses hypothetical resource rules.

## Delivery by phase

| Phase | Implemented locally |
| --- | --- |
| 0 · Audit | Indexed all 918 tracked files, reviewed the relevant application, data, security and build paths and recorded a baseline and sequential plan before implementation. |
| 1 · Universe X | Extended the existing SI solver with adjustable gravity, custom 3D initial states, surface contact and black hole capture proxies. Added worker execution, playback, projections, plots, comparison, replay and JSON, CSV and text exports. |
| 2 · Black holes | Added Schwarzschild and Kerr horizons, prograde stable orbits, clock calculations, equatorial null rays, a lensed thin disk and explanations. |
| 3 · Telescope | Added a finder chart, selected star patterns, MAST resolution, Gaia DR3, NASA images, optical and infrared survey views, Aladin Lite, altitude planning and schedule export. |
| 4 · NOVA | Connected device lessons and Forge statistics to experiment results, reviewed hypothesis methods, Crossref metadata checks and plain-text reports. English, Sinhala and Tamil are supported in the assistant. |
| 5 · Mars | Implemented a turn-based 3D settlement, keyboard-accessible grid, energy and resource accounting, dust and radiation events, objectives, scoring and survival checks. |
| 6 · Exploration | Shared Universe Sandbox with Universe X. Added cosmic time, galaxy rotation, exoplanet, impact, docking, binary-wave and sound tools. Reused mission, weather and community code. Corrected the simulated weather label and restored the feed on exit. |
| 7 · Interface | Integrated the labs with existing brand, home and navigation. Included glass panels, keyboard focus, mobile reflow, light and dark preferences, reduced motion and Eco controls. |
| 8 · Performance | Lazy-loaded views, bounded the worker and caches, reused adaptive quality and deferred heavy assets. The PWA precache decreased from 4.42 to 4.37 MiB. Aggregate built JS grew by 83,738 raw bytes. |
| 9 · Security | Added request bounds, selected rate limits, origin checks for browser writes, header alignment, typed public adapters and restricted imports. No new runtime package, paid service or key is required for the public labs. |
| 10 · Validation | Completed the aggregate regression run, focused numerical and API tests, live public data checks, production build, automated browser and accessibility checks, offline reload and no-WebGL test. |

## Readiness and known limitations

The local build passed the 4.5 MiB install budget. The aggregate test run passed 1,459 tests. A subsequent display correction for partial final steps passed 17 focused V4 tests, type checking, a fresh build and the extended browser suite. See [validation results](TESTS.md) for precise scope.

- **Model validity.** Universe X allows 2–12 bodies and up to 200,000 steps. The Newtonian solver ends at estimated first contact. It has no hydrodynamics or merger prediction. Modified gravity, capture proxies and settlement rules are hypothetical. The horizon, clock and ray calculations use specified relativistic models. Disk bending uses a Schwarzschild approximation with a spin-dependent inner edge. The simulation presets have synthetic phases. No ephemeris, radiation transport or flight certification is implied.
- **Sky coverage.** The offline finder has 29 named positions and three selected line figures. Larger searches need network access. Aladin Lite can be blocked by third-party storage policy. Its direct link and the separate survey cutouts worked during verification. The altitude schedule omits atmospheric and local observing conditions.
- **Research scope.** NOVA's suggested experiments cover three reviewed families. Its local language model integration is optional and limited to method selection. Numerical results come from code and user input. Crossref checks bibliographic identity only. Some tool controls and technical reports remain in English. The smaller experiments use simplified teaching models.
- **Persistence and accounts.** New orbit and Mars state is held in the lab session. Reloading clears it. Orbit passports support replay. Mars has no persistent save. Existing account, community and optional inference features retain their original configuration requirements. No authenticated community publication or remote model call was tested.
- **Compatibility and operations.** Chromium desktop and emulated mobile checks passed within the documented scope. Real low-end devices, other browsers, assistive technologies and staging authentication still need coverage. The existing Three chunk exceeds Vite's warning threshold. Some routes require an online first visit. Per-instance limits and caches are independent on different serverless workers.

## Review materials

| Document | Content |
| --- | --- |
| [Baseline audit and roadmap](AUDIT.md) · [File inventory](inventory.tsv) | Original code, APIs, database areas, risk review and implementation order |
| [Architecture](ARCHITECTURE.md) · [Changed files](files.tsv) | Source map, fragment links, state lifetime, interfaces, modified and added paths |
| [Scientific methods](SCIENCE.md) · [Example input](example.json) | Units, equations, assumptions, references and reproducible input |
| [Security review](SECURITY.md) | Implemented safeguards, privacy, provider and infrastructure boundaries |
| [Performance comparison](PERFORMANCE.md) | Baseline and V4 build sizes, precache, benchmarks and tradeoffs |
| [Validation results](TESTS.md) · [Test counts](checks.tsv) | Executed commands, numerical results, public service checks and limitations |
| [Build and deployment guide](DEPLOYMENT.md) | Local setup, optional services, staging checks, release and rollback procedure |
