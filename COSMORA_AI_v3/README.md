# COSMORA AI v3.0 — Advanced Research Validation Edition

A reproducible research harness for **one-month-ahead monthly climate prediction** over
Colombo, Kandy and Jaffna, using NASA POWER data. It compares MLP, GRU, LSTM and XGBoost
against a GRU+LSTM+MLP ensemble under walk-forward validation with a sealed test tail,
split-conformal prediction intervals (coverage measured on the sealed tail, not
guaranteed — see `docs/DEFECT_REPORT.md` D13) and statistical model comparison with a
multiple-comparison correction.

## Earth Intelligence Lab

Open `/explore/earth#cosmora-v3` to compare one-month-ahead estimates for
Colombo, Kandy and Jaffna in the browser. Choose temperature (°C) or the
monthly average precipitation rate (mm/day). Drag the timeline to inspect a
month or download all 60 replay months as CSV. **Use latest data** requests
recent NASA POWER values for the selected city. The target month follows the
last complete input month, which can lag the calendar. Missing months stop
inference. An unavailable request leaves the historical comparison intact.

The web export trains GRU, LSTM and MLP with seed 7 and averages their
predictions. It fits the scaler and networks on pre-2020 rows. Each estimate
uses 12 consecutive feature rows derived from the preceding 23 months.
Recurrent context crosses the test boundary using earlier observations.
The older study runs several seeds and pads the first test sequences.
Its published metrics are separate from this browser experiment.

**The seasonal mean had lower mean absolute error than this ensemble for all
six city and variable pairs in 2020–2024.** Both errors are shown in the
viewer. This is an educational model. Use official sources for weather alerts.

The `data/web` files are separate monthly downloads from NASA POWER with
request metadata and retrieval times. The older research cache is unchanged.
Each city bundle records its source URL and cache file SHA-256. To reproduce
the browser export from the repository root, use Python 3.12, NumPy 2.3.5
and pandas 2.2.3 (the versions used for this export).

```sh
OPENBLAS_NUM_THREADS=1 python COSMORA_AI_v3/scripts/export_web.py
npm run test:v4
```

Pass `--cache <empty-directory>` to fetch new POWER records into a separate
directory. Rerunning the exporter replaces the web bundles. The test compares
all 360 TypeScript predictions against the Python outputs in the bundles
within 0.00001 of the relevant unit.

## Why a separate package rather than one notebook

The v2 notebook could not be audited after the fact — the uploaded file was a truncated
export with no cells, and its dashboard contained numbers that no code computed. v3 keeps
the science in importable modules with tests, and treats the notebook as a *view* over
those modules (`scripts/build_notebook.py` regenerates it). See
[`docs/00_AUDIT_AND_METHODOLOGY.md`](docs/00_AUDIT_AND_METHODOLOGY.md).

## Quick start

```bash
cd COSMORA_AI_v3
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt

python -m unittest discover -s tests                     # 35 tests, incl. gradient + payload checks
python scripts/run_experiments.py --synthetic --quick    # engine check, ~90 s, NOT science
python scripts/run_experiments.py --config config/experiment_lk_power_2000_2024.json   # real NASA POWER run
```

Open `results/<run_id>/dashboard.html` for the comparison dashboard and
`results/<run_id>/REPORT.md` for the generated narrative.

## Data policy

* Requests go to `power.larc.nasa.gov` and are cached in `data/cache/` with the exact URL,
  retrieval timestamp and a SHA-256 of the payload.
* If POWER is unreachable the run **fails with exit code 2**. No interpolation, no
  forward-fill, no synthetic stand-in.
* The monthly endpoint returns **thirteen** values per year: `YYYY01…YYYY12` plus
  `YYYY13`, the annual aggregate. The thirteenth value is excluded before the month index
  is built, and the count is recorded in the provenance. Keeping it would inject a
  year-mean into a monthly series — see `tests/test_data_payload.py`.
* The three committed payloads in `data/cache/` (Colombo, Kandy, Jaffna, 2000–2024) are
  the source data of the real run. They were captured through a fetch tool and
  transcribed, so each carries a per-value transcription check — POWER's month-13 value
  must equal the mean of the twelve transcribed months. See
  [`data/cache/README.md`](data/cache/README.md).
* `--synthetic` exists only for verifying the code paths. Its output is stamped
  `data_provenance: SYNTHETIC`, `scientific_results: false`, and the dashboard carries a
  red banner saying so.

## What a run produces

```
results/<run_id>/
├── run_manifest.json      config hash, dataset hashes, seeds, versions, timings
├── REPORT.md              generated narrative (validation vs test kept apart)
├── dashboard.html         self-contained; every number interpolated from tables
├── tables/                8 CSVs: validation, test, folds, comparisons, intervals,
│                          seed stability, extremes, location summary
├── figures/               actual-vs-predicted, scatter, comparison, stability, extremes
└── exports/models/        fitted weights + scalers + feature lists, per model per seed
```

## Methodology, in one screen

* **Splits** — expanding-window walk-forward; validation never overlaps training and never
  reaches the final `test_months`, which are used once.
* **Features** — lags ≥ 1 and trailing rolling windows only; a test perturbs a future
  observation and asserts earlier rows are bit-identical.
* **Scaling** — fitted inside each fold on training rows only.
* **Intervals** — split conformal on validation residuals; empirical coverage reported on
  the test tail alongside a Gaussian band for comparison.
* **Comparison** — paired bootstrap (5 000 resamples) *and* Diebold–Mariano; a difference is
  called an improvement only when both agree, otherwise "not distinguishable".
* **Extremes** — threshold = configured quantile of *training* rainfall, in mm/day, because
  POWER's `PRECTOTCORR` is a daily rate and a monthly total would need a day-count factor.

## Two configs, and why

`config/experiment.json` is the full design: 1985–2025, five POWER parameters, 8 folds on
40 years. `config/experiment_lk_power_2000_2024.json` is the configuration that actually
produced the reported real-data numbers: 2000–2024, two parameters (`T2M`,
`PRECTOTCORR`), 120-month initial training to keep 8 folds on the shorter series. Its
`derivation` block lists every difference, and the gap between the two is written up in
[`docs/FINAL_SCIENTIFIC_AUDIT.md`](docs/FINAL_SCIENTIFIC_AUDIT.md) §7.3. Quote results
against the config that produced them.

## Status of the numbers

Real NASA POWER data has been run: 3 cities × 2 targets × 5 seeds × 8 walk-forward
folds plus a sealed 60-month test tail, in 1 014 s, after the four phase-2 corrections
(D11, D12, D14, D15 — `docs/DEFECT_REPORT.md` §9). Headline result, honestly stated:

* **Temperature** is predictable one month ahead — XGBoost test MAE 0.263 / 0.471 /
  0.349 °C (Colombo / Kandy / Jaffna), skill vs climatology +0.61 / +0.22 / +0.23.
  These three numbers are unchanged by the corrections; XGBoost uses none of the fixed code.
* **Rainfall is not**, by this design: skill is negative for every model in every city.
* **The ensemble is comparable but not superior** to XGBoost: of the 24 planned
  comparisons, none favours it once Benjamini–Hochberg is applied, two come out `worse`,
  15 are not distinguishable and 7 are inconclusive. No superiority claim is made.
* **Extreme rainfall is ranked but not detected** — rank-AUC 0.72–0.95, recall 0.00–0.33,
  every observed extreme month under-predicted in magnitude.

The full tables, verdicts and the list of claims these results do **not** support are in
[`docs/FINAL_SCIENTIFIC_AUDIT.md`](docs/FINAL_SCIENTIFIC_AUDIT.md) §8–§9. The synthetic
engine check is §2 and is labelled as such. The data window actually used (2000–2024, two
parameters) differs from the base config's 1985–2025 five-parameter design; §7.3
enumerates the difference.

## Layout

```
config/experiment.json      single source of truth (hash-stamped on every artefact)
src/cosmora_v3/
  config.py data.py features.py splits.py     inputs and leakage guards
  nn.py models.py                             NumPy MLP/GRU/LSTM + XGBoost + ensemble
  metrics.py uncertainty.py stats.py          scoring and inference
  evaluate.py extreme.py plots.py report.py run.py
scripts/                    run_experiments.py · build_notebook.py
tests/                      26 tests: splits, leakage, gradients, metrics, statistics
notebooks/COSMORA_AI_v3.ipynb   generated view over the package
docs/                       00_AUDIT_AND_METHODOLOGY.md · FINAL_SCIENTIFIC_AUDIT.md
```
