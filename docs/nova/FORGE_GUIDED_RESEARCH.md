# Guided investigations in NOVA Hypothesis Forge

Open `/forge` in the existing NOVA shell. The guided investigation is the starting view. The expandable quick investigation, project editor, scientific lab, evidence filters and previous reports are still available.

## From a question to a report

1. Enter the question and discipline. Set the region, time unit and inclusive UTC window. NASA POWER needs explicit coordinates. Choose two different variables or select elapsed time as the predictor. Describe assumptions and limitations you already know.
2. Enter a statement, null and alternative hypotheses, prediction, observations and falsification criteria. The comparison table shows every claim in the same study. Each claim keeps its own variables, sources, direction, threshold, assumptions and lifecycle. Archiving retains it. The shared question, place and dates belong to the study.
3. Search the catalogue and explicitly select the sources that publish the chosen variables. Review their documented windows, attribution, cadence, expected UTC slots and key requirements. An expected slot is a possible measurement. Only retrieval establishes whether it exists.
4. Retrieve, read the summary and inspect data quality. Expand the analysis for formulas, aligned pairs, timestamps, values, gaps and units. Inspect the evidence and its decision rule. Review challenges and record actions independently from the data.
5. Download the Evidence Passport or open History to compare runs. Editing a draft leaves the earlier result intact. Use the coverage step to repeat a test. A new run receives its own ID even if the connectors return cached data.

## Scope of the scientific decision

The guided engine (`study/1`) reuses the Forge connectors, normalizers, statistical functions, evidence rules and conclusion engine. Free text records the researcher's reasoning. It is never parsed as executable code or used to invent a missing input. The structured direction, variables, time selection and minimum absolute correlation define the primary test. A prediction about a different statistic or a causal mechanism requires separate work.

| Source | Supported observation and constraint |
| --- | --- |
| NASA POWER | Monthly temperature and corrected precipitation at the chosen grid point. Choose whole calendar months. |
| NOAA SWPC | Planetary Kp uses three-hour UTC slots. The real-time solar wind feed uses one-minute slots from the active monitor. The published windows roll and the feeds can have gaps. |
| NASA DONKI | Event times and available CME speeds. The guided request covers at most 30 days. |
| NASA NeoWs | A maximum of seven days. Pair variables for the same returned close approach, even when different events share a date. |
| ISS TLE | Altitude derived from the available orbital elements at the reported epoch. A single epoch cannot establish a time trend. |
| Imagery | The catalogue distinguishes contextual sources from measured variables. |

Regular series are cropped to the requested UTC grid. Duplicate timestamps are ambiguous and missing readings remain null. An event catalogue has no known total number of expected events. There is no interpolation, cadence conversion, alternative source or automatic adjustment of dates. Distinct cadences and unmatched events cannot support a paired inference. A partial or unavailable source suppresses the primary inference. Usable single-series summaries remain explicitly descriptive.

Pearson correlation uses at least 10 aligned pairs. Trends require at least 12 observations and fit a least-squares slope against elapsed time. A constant series, insufficient pairs or unconfirmed assumptions prevent inference. The researcher must assess linearity, error independence and approximate normality. The checkbox records that assessment. Seasonality, autocorrelation and selection effects can invalidate it.

The two-sided decision uses p ≤ 0.05 and the recorded minimum |r| (initially 0.30). Passing both cutoffs in the expected direction supports the prediction within limits. The opposite direction counts against it. Missing a cutoff is neutral. A skipped test is insufficient. Fisher intervals are given where available. The shorter window (first 75% of pairs), stricter effect floor and one native interval lag are diagnostics. They do not add independent votes to the primary verdict. No causal or multiple-comparison inference is made. Priority on an action describes urgency only.

## Privacy and reproducibility

- Drafts, action notes and history use separate localStorage entries on this device. A full or blocked store triggers a warning. Deleting a result removes its action notes. Clearing history preserves the editable drafts. Deleting a draft preserves saved results. Export important results before clearing site data.
- The guided API validates the selected design on the server. Data services receive query parameters for the observations. The guided analysis and PDF producer use no model. The separate optional assistant receives a bounded project context. Server credentials never belong in public Vite configuration.
- JSON contains the selected design, observations, aligned pairs, thresholds, methods, findings, retrieval times and available FNV-1a payload fingerprints. The fingerprints support change detection, not authentication. The upstream feeds can change or expire. Reuse the exported observations to inspect a saved result.
- Markdown, Print and direct PDF share a report structure. The PDF button sends only the report text blocks and validated links to `POST /api/forge/passport.pdf` on the NOVA server. The response uses no-store and a PDF attachment. The browser names the file with the investigation ID and date. A failed download offers a retry without rerunning the science.
- Deploy the generated `api/index.js`, runtime dependencies including harfbuzzjs and its WASM asset, and the three static Noto fonts in `server/forge/fonts`. The font files are TrueType conversions of Fontsource Noto Sans Latin, Sinhala and Tamil regular subsets. Their OFL licenses are adjacent. Vercel includes these files through `vercel.json`. HarfBuzz shapes glyphs server-side. The PDF embeds the fonts and retains Unicode text. Other scripts and emoji are outside the supported font set.

## Verification

Run from the repository root with dependencies installed.

```sh
npm run lint
npm run test:forge
npm run test:workspace
npm run build
npm run check:bundle
```

The Forge suite includes `scripts/test-forge-study.mjs`. To also check extraction with Poppler and inspect the PDFs, set `FORGE_PDF_QA` to an existing output directory. For the post-build browser test install Playwright Core and axe-core in a separate QA directory, set `QA_MODULES` to its path and set `CHROMIUM` to the Chromium executable if it differs from `/usr/bin/chromium`.

```sh
node --import tsx scripts/e2e/forge-study.mjs
```

The browser test uses local upstream fixtures and the real Express router. It exercises English at 1280 px, Sinhala at 375 px and Tamil at 320 px with reduced motion. It checks keyboard focus, accessibility rules, responsive width, comparison, notes, repeat runs, PDF failure, retry and download. Automated checks do not replace testing with a human screen-reader user or native-language scientific review.
