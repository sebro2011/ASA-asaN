# Architecture and feature map

Cosmora 4.0.0 preview extends the existing React 19 and Express app. The browser history router recognizes the new public `labs` entry through the shared navigation registry. The Explore menu, mobile sheet and home planet carousel expose it. The original `/reality-lab`, `/chat`, `/forge` and workspace routes retain RequireAuth. The chat header links back to Scientist.

## How a run moves through the app

1. `src/features/beyond/ScienceLabs.tsx` resolves an allowlisted URL fragment, loads its view with lazyWithRetry and keeps the last successful experiment and the Mars state in React memory. Invalid fragments select Universe X. Active labs register with the existing PWA draft guard.
2. `Universe.tsx` edits a draft. `universe.ts` reconstructs a bounded, versioned input. `orbit.worker.ts` validates it again, invokes the existing SI integrator with opt-in gravity and contact options and returns samples and diagnostics. The component terminates the worker on completion, error, replacement or unmount. Pinned comparisons and the cursor are local to this view. The plot and downloads refer to the last completed run.
3. `Scientist.tsx` consumes that same result. Statistical calculations use Forge's describe function. Question answering uses the existing trilingual device guide, classifier and safe Markdown renderer. The optional authenticated local-model path may select one of three reviewed experiment families. The output is allowlisted before use. No model text enters numerical results.
4. `ResearchCommunity.tsx` prepares a plain-text discussion draft. A user action passes it to the existing moderated CommunityPage. Publication is a separate action in that form. No account or database writes occur during simulation.
5. A reload clears the new session. Export JSON to retain an orbit. Replay revalidates the inputs and recomputes the trajectory, ignoring even plausible-looking saved results. V3 Reality Fork passports retain the V3 loader and checks. V4 custom passports use their own version suffix and are only accepted by Universe X.

## Destinations under /explore/labs

| Fragment | Capability | Engine or connection |
| --- | --- | --- |
| #universe | Universe X and Universe Sandbox | Reality Fork, CSV, JSON, text report |
| #black-hole | Disk, horizon, photon path, clocks | relativity.ts and on-demand Canvas 2D |
| #telescope | Star and galaxy search, sky chart, schedule | sky.ts, MAST, Gaia, NASA, CDS |
| #nova | Analysis, experiments and citations | NOVA, Forge, Crossref |
| #mars | Build and operate a settlement | colony.ts and lazy Fiber scene with HTML grid |
| #time | Cosmic Time Machine | Analytic age vs redshift |
| #galaxy | Galaxy Explorer | Plummer curve and telescope link |
| #planet | Exoplanet Creator | Energy balance and existing NASA archive link |
| #impact | Asteroid impact | Energy model and NeoWs link |
| #mission | Mission Control Center | Existing curated missions, ISS, launch and training |
| #weather | Space Weather Center | Existing SolarWeather and isolated simulation state |
| #training | Virtual Astronaut Training | Discrete docking exercise |
| #waves | Gravitational Wave Lab | Circular inspiral and waveform |
| #sound | Cosmic Sound Lab | Existing solar catalog and Web Audio |
| #community | Space Research Community | Local note export and existing group/post workflow |

The smaller experiments share MoreLabs and physics.ts. Controls, data plots and client-side downloads are in controls.tsx. Routes are usable without a paid provider. Mars draws only on changes and caps pixel density using the existing quality profile. Explicit Eco mode favors the 2D grid. WebGL loss leaves all site controls usable. Audio requires a click and closes on stop, completion or unmount. Survey imagery waits for pointing to settle. The offline shell contains the lab controller and orbit worker. Large assets and some routes require a first online visit.

## HTTP and data boundaries

| GET path | Allowed input | Result and cache |
| --- | --- | --- |
| /api/observatory/catalog | source=gaia, ra and dec in degrees | Fixed Gaia DR3 0.1° cone, up to 30 rows, one hour |
| /api/observatory/catalog | source=mast and name | STScI MAST name resolution, first position, one hour |
| /api/observatory/doi | id containing one DOI | Matching Crossref DOI and title, 24 hours |
| /api/nasa-archive | Existing q and limit | NASA image records, existing adapter and cache |

Express and the generated api/index.js share the same application. Observatory requests never accept arbitrary URLs. The new caches are process-local with 96 slots each for catalogs and DOI records. Invalid input returns 400, rate limiting returns 429, and invalid or unreachable upstream content returns 502. The client distinguishes no matches from failure. Aladin Lite runs in a cross-origin sandbox. HiPS2Fits cutouts load directly on explicit survey selection. On-device planning requires no location permission.

The version bump changes package metadata only. No new runtime dependency, schema, migration, remote secret, scheduler or backing store is required. See [security review](SECURITY.md) for remaining boundaries.
