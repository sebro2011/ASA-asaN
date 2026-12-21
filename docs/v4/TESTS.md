# Validation record

Local production build on Linux with Node 24.22.3, npm 11.19.1 and Debian Chromium 156.0.8078.79. Browser QA used Playwright Core 1.66.1, axe-core 4.14.1 and software rendering. The [build guide](DEPLOYMENT.md) includes the commands and setup. The [runner counts](checks.tsv) group Node's test summaries by the active npm command. Some npm commands invoke several test processes.

## Executed checks

| Check | Outcome | Coverage |
| --- | --- | --- |
| npm ci | Completed | Original lockfile. The V4 lockfile edits change version metadata only. |
| npm test | 1,459 passed, zero failed, skipped, cancelled or pending | 116 Node summaries including 16 V4 tests, 62 Reality Fork tests, existing UI, API, PWA, build security, local SQL, NOVA, Guardian and Forge suites |
| npm run test:v4 | 17 passed | Final focused run with the additional analytic free-fall case and elapsed-time assertion |
| npm run test:reality-lab | 26 passed | Separate legacy lab and import regressions |
| npm run lint | Passed | TypeScript no-emit check, repeated after the elapsed-time correction |
| npm run build | Passed | API bundle, SPA, worker and install budget. Regenerated API compared byte-for-byte with the previous local build. Three chunk warning remains. |
| npm run test:v4:browser | Passed | Final production assets served on localhost. Interactive flows, offline reload, reflow, automated accessibility scan, WebGL and touch fallback |
| npm audit and npm audit --omit=dev | Zero known advisories returned | Lockfile snapshot at execution time |
| Kernel benchmark | Recorded | [Timings and asset measurements](PERFORMANCE.md) |

These rows overlap. The full run preceded the final change to NOVA's elapsed-time display for a partial last step. The final targeted tests, lint, production build and extended browser checks cover that change. The full suite was not run a second time after it.

## Numerical checks

- Import [example.json](example.json) in Universe X. This input uses the four-body synthetic preset. The 730.5-day run at 12-hour steps produced 1,461 steps, 488 samples, peak sampled relative energy error 9.5549 × 10⁻⁹ and peak sampled relative angular momentum drift 3.9813 × 10⁻¹⁵. Halving the step produced 2,922 steps and peak sampled relative energy error 1.3610 × 10⁻⁹. These are diagnostics of this calculation only.
- The circular two-body test compares the relative position after an analytic period. It checks that the 12-hour position error is below 0.0002 AU and that the 24-hour to 12-hour error ratio is within 0.1 of four. Additional tests check the effect of changing G, a crossing within one step, rejected initial overlaps, sample bounds, CSV units and recomputation after saved result tampering.
- Starting two equal stellar masses at rest 4 × 10⁹ m apart gives a Newtonian radial fall time of 15,550.673175 s to a separation of 1,391,400,000 m. The table compares this value with the solver's first contact. The displayed elapsed time now comes directly from the last sample.
- Relativity tests cover the Schwarzschild horizon, stable orbit, clock lapse, near-extreme spin, invalid domain, signed spin response and photon capture vs escape at b = 3√3 ± 0.001. The disk image is illustrative. No photometric validation was attempted.
- Other checks include tangent projection, a J2000 zenith, matter plus Λ expansion, Plummer speed, energy balance, diameter cubed impact scaling, binary strain and frequency, a reachable soft dock, survival and failure in the Mars rules, and sample statistics. See [methods](SCIENCE.md) for equations and assumptions.

| Nominal step | Simulated contact time | Absolute difference from analytic time |
| ---: | ---: | ---: |
| 36 s | 15,550.697892 s | 0.024717 s |
| 18 s | 15,550.677875 s | 0.004700 s |
| 9 s | 15,550.673708 s | 0.000533 s |

## Browser checks

[The runner](../../scripts/e2e/v4.mjs) visited 15 lab views at widths 1366, 390 and 320 CSS pixels, with reduced motion requested. No horizontal overflow beyond the one-pixel tolerance was detected. At 1366 pixels axe returned no violations for the WCAG 2.0 and 2.1 A and AA tags within the lab element. This excludes the surrounding legacy shell and external atlas. It does not certify WCAG conformance.

The browser played and paused a run, pinned a reference, ran a collision, downloaded all three export types, rejected an invalid file and replayed the exported passport. NOVA consumed the collision, calculated a mean of 2 from 1, 2, 3, answered in English, Sinhala and Tamil, selected a fallback method and downloaded a research report. The test switched the black hole model, blocked the survey and catalog services, checked the selected iframe URL, built an extractor, advanced one sol, mounted the 3D canvas, returned to the grid, completed a soft dock, started and stopped audio and switched light and Eco modes.

A second context installed the PWA, went offline and reloaded Universe X through a working orbit worker. A separate Chromium launch disabled WebGL and used touch emulation at 360 × 800. All 25 sites were available. Tapping a site, building an extractor and advancing to sol one succeeded. No uncaught errors were recorded on the instrumented pages.

## Public data and negative cases

The local server returned HTTP 200 for the following read-only checks against public services. External results and availability can change.

| Request | Observed result |
| --- | --- |
| MAST, Sirius | One position at RA 101.28715533°, Dec −16.71611586° |
| Gaia DR3 cone at 83.8221°, −5.3911° | 30 rows returned, the configured cap |
| NASA Image Library, M31, limit 5 | Five records including PIA16682, Cool Andromeda |
| Crossref, 10.1103/PhysRevLett.116.061102 | Observation of Gravitational Waves from a Binary Black Hole Merger |
| CDS HiPS2Fits | Browser decoded DSS2, 2MASS and AllWISE cutouts at 960 pixels wide |

The embedded Aladin Lite frame failed to start in the tested Chromium context with third-party storage denied. The same target opened through the external link and loaded DSS2 tiles and two canvases. The built-in finder and three survey cutouts remain usable independently. The automated outage case checks the fallback UI and does not count as a successful live iframe test.

Local tests exercised upstream HTTP errors, malformed and oversized responses, incorrect DOI identity, invalid queries, cache reuse, rate limits, foreign write rejection, malformed JSON and response headers. See [security review](SECURITY.md).

## Scope remaining

No production database, live account writes, authenticated model service, third-party sign-in, production cache, deployment, physical mobile devices, Firefox, Safari, assistive technology session or long-duration load test was used. Local SQL tests ran in isolated fixtures. Test results cannot establish the accuracy of upstream records or guarantee preservation under every existing account configuration.
