# COSMORA — Phase 5 Earth Intelligence Lab Scientific & Reliability Audit

- **Date:** 2026-11-26
- **Branch / Base Commit:** `arena/0aa823f7-asa-asan` (`c939dff`)
- **Scope:** `src/components/EarthIntelligenceLab.jsx`, `src/components/earth/*`, `src/lib/earth/*`, `server/earthIntelligence.ts`, `server/earth/*`.
- **Verification Boundaries:** All scientific parsing, missing-value semantics, statistical estimators, API validation, rate-limit memory bounds, and export logic were independently verified in Node/tsx. Live third-party network calls to NASA POWER, NASA GIBS WMTS/DescribeDomains, NASA CMR SWOT, NASA GES DISC, NASA FIRMS, NOAA CDO, and KNMI Climate Explorer are **`BLOCKED`** by sandbox egress restrictions and are explicitly marked as such.

---

## 1. NASA POWER Data Parsing & Missing-Value Integrity

Audited `src/lib/earth/power.ts` (`parseParameter`, `parsePowerResponse`, `buildSeriesStats`, `daysInMonth`, `buildPowerUrl`) with an independent synthetic test fixture containing out-of-order months, POWER's `-999` fill sentinel, POWER's month `13` annual aggregate, `null`, empty strings `""`, and true `0.0` observations:

| Invariant | Expected Behavior | Verified Result | Status |
| --- | --- | --- | --- |
| Month `13` (`YYYY13`) annual aggregate | Excluded (recomputed from clean monthly values) | Excluded (`parsed.has("202013") === false`) | **PASS** |
| Fill sentinel (`<= -900`, e.g., `-999`) | Mapped to `null`, never treated as a valid reading | `2020-02` → `values.T2M === null` | **PASS** |
| `null` / `""` / malformed values | Never coerced to `0` via `Number(null)` | Omitted / `null` | **PASS** |
| True `0` observation (e.g., `0 °C`, `0 mm/day`) | Preserved intact as numeric `0` | `2020-06` → `values.T2M === 0` | **PASS** |
| Chronological ordering | Rows sorted strictly ascending by `YYYY-MM` | `['2020-01', '2020-02', '2020-03', '2020-06']` | **PASS** |
| Unavailable parameter reporting | Reported explicitly in `unavailable[]`, never fabricated | `available: ['T2M', 'PRECTOTCORR']`, `unavailable: ['WS2M']` | **PASS** |
| Leap-year calendar days (`mm/day` → `mm/month`) | `daysInMonth(2024, 2) === 29`, `daysInMonth(2023, 2) === 28` | Exact match | **PASS** |
| Community routing (`AG` vs `RE`) | Switches to `AG` when soil wetness (`GWET*`) requested | Verified in `buildPowerUrl()` | **PASS** |

---

## 2. Independent Statistical & Trend Method Verification

Verified both via the repository's statistical calibration checker (`npm run verify:stats` — **PASS**) and via independent closed-form test series in `scripts/test-phase5-integration-security.mjs`:

| Statistical Method | Test Input | Independent Analytical Expectation | Measured Output | Status |
| --- | --- | --- | --- | --- |
| `buildSeriesStats` (mean/min/max) | `T2M` `[25, 29, 0]` (`-999` excluded) | `count=3`, `mean=18.0`, `min=0`, `max=29` | `count=3`, `mean=18.0`, `min=0`, `max=29` | **PASS** |
| `computeOlsTrend` | Exact linear `y = 25 + 0.1*(t - 2000)` (`n=20`) | `slopePerDecade = 1.0`, `R² = 1.0` | `1.0`, `1.0` (`< 1e-9` error) | **PASS** |
| `computeSenSlope` (Theil-Sen) | Exact linear `y = 25 + 0.1*(t - 2000)` (`n=20`) | `slopePerDecade = 1.0` | `1.0` (`< 1e-9` error) | **PASS** |
| `mannKendallTest` (AR(1)-aware) | Strictly increasing 20-year linear series | `direction = 'increasing'`, `p < 0.01` | `direction = 'increasing'`, `p = 0.000001` | **PASS** |
| `pettittChangePointTest` | Known `+5 °C` step shift at `2011` (`2001–2020`) | `changeYear = 2011`, `p < 0.01` | `changeYear = 2011`, `p = 0.001581` | **PASS** |
| Full calibration suite (`npm run verify:stats`) | Mann-Kendall AR(1), block bootstrap, epoch t-test, seasonal MK, Pettitt | All statistical invariants pass | **PASS** (`exit_code: 0`) | **PASS** |

---

## 3. Map & Imagery Lifecycle Stability (`P5-6` — `LOW`, Fixed)

- **File:** `src/components/earth/ImageryMap.tsx:257-268`
- **Reproducible Evidence:** Running `npm run verify:explore` in a canvas-less environment surfaced `TypeError: Cannot read properties of undefined (reading '_removePath')` inside Leaflet when `mapPrimary.current?.remove()` ran during component unmount. Because neither `.remove()` call was guarded, an exception in `mapPrimary` skipped `mapSecondary.current?.remove()` and ref nullification.
- **Fix Applied:** Wrapped both `mapPrimary.current?.remove()` and `mapSecondary.current?.remove()` inside independent `try / catch` blocks before clearing refs.
- **Post-Fix Verification:** Re-running `npm run verify:explore` cleanly unmounted `earth` with zero `_removePath` exceptions; regression-tested in `P5-6`.

---

## 4. Earth Server Endpoints, Caching & Rate-Limit Memory Safety

Audited `server/earthIntelligence.ts` (1,404 lines):

- **Input validation & SSRF protection:**
  - Verified live via in-process HTTP: `/api/earth/health` → `200 OK`; `/api/earth/power?lat=999&lon=999` → `400`; `/api/earth/knmi/index?id=evil` → `400`.
  - Every upstream URL is built against a hardcoded origin (`power.larc.nasa.gov`, `gibs.earthdata.nasa.gov`, `cmr.earthdata.nasa.gov`, `firms.modaps.eosdis.nasa.gov`, `climexp.knmi.nl` strict 2-entry allowlist `nino34`/`dmi`, GES DISC `hydro1.gesdisc.eosdis.nasa.gov`). Zero user-controlled host SSRF vectors exist.
- **Bounded memory:**
  - Response cache capped at `CACHE_MAX_ENTRIES = 600` with expired-entry sweep + earliest-expiry eviction.
  - Rate-limit buckets capped at `EARTH_RATE_PRUNE_THRESHOLD = 5,000` and `EARTH_RATE_MAX_BUCKETS = 10,000` (verified by `test:earth-rate-memory`).
- **Explicit timeouts:** Every `fetchWithTimeout()` enforces explicit 15s–25s `AbortController` deadlines.
- **Optional secrets:** `FIRMS_MAP_KEY`, `NOAA_CDO_TOKEN`, and `EARTHDATA_BEARER_TOKEN` stay strictly server-side; when absent, routes fail gracefully with clear documentation pointers and keyless NASA POWER fallbacks.

---

## 5. Exports, Provenance & External Link Hardening

- **External links (`P5-7` — `LOW`, Fixed):** Upgraded `rel="noreferrer"` → `rel="noopener noreferrer"` on `AnalystPanel.tsx:511`, `ProvenancePanel.tsx:63`, and `SriLankaWatch.tsx:213`.
- **CSV Export Observation (`P5-8` — `INFORMATIONAL`, Preserved Intentionally):**
  - `src/lib/earth/context.ts:221-229` (`powerSeriesCsv`) declares columns `month, <CODE>..., <CODE>_unit...`, writes units onto a blank-month second row under the numeric columns, and leaves the `*_unit` columns blank on data rows. Because existing regression tests (`scripts/test-earth-intelligence.mjs:379` and `scripts/test-earth-intelligence-v2.mjs:416`) explicitly assert this format (`/^2022-05,,,,$/m`), this contract was intentionally preserved without breaking downstream consumers.

---

## 6. External Live Service Verification Status

| External Service | Automated Offline / Mock Verification | Live Network Verification |
| --- | --- | --- |
| NASA POWER Monthly Point API | **PASS** (`test:earth`, `test:earth-v2`, `test:phase5`) | **BLOCKED** (sandbox egress restricted) |
| NASA GIBS DescribeDomains & WMTS Tiles | **PASS** (`test:earth`, `test:earth-server`) | **BLOCKED** (sandbox egress restricted) |
| NASA FIRMS / NOAA CDO / NASA CMR SWOT / GES DISC / KNMI | **PASS** (`test:earth-space-apps`, `test:earth-server`) | **BLOCKED** (sandbox egress & no live keys) |
| Grounded Earth AI Analyst (Gemini / OpenRouter / OSS / Local fallback) | **PASS** (`test:earth-analyst`, `test:earth-analyst-ui`) | **BLOCKED** (external AI providers) |
