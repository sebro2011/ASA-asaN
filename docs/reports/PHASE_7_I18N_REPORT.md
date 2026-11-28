# COSMORA — Phase 7 Internationalization (`en` / `si` / `ta`) Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Supported Locales Audited:** English (`en`), Sinhala (`si`), Tamil (`ta`)

---

## 1. Baseline & Post-Fix Dictionary Status

- **Baseline (`9e47114`):** `1,786` keys per locale across `interfaceCopy`, `workspaceCopy`, `hypothesisForge`, and `translation` with full structural key parity.
- **Post-Phase 7:** **`1,805` keys per locale** (+19 new UI keys in `src/i18n/{en,si,ta}/interfaceCopy.ts`), maintaining **100% key parity** across `en`, `si`, and `ta` with genuine Sinhala and Tamil translations (verified programmatically in `scripts/test-phase7-experience.mjs`).

---

## 2. Hardcoded English UI Leaks Eliminated

| Surface / File | Previously Hardcoded English | Phase 7 Localized Key(s) |
| :--- | :--- | :--- |
| `src/App.tsx` | `"Loading explore"`, `"Loading chat…"`, `"Loading search…"`, `"Loading space news…"`, `"Loading settings…"`, `"Loading profile…"`, `"Loading module…"` | `loadingExplore`, `loadingChat`, `loadingSearch`, `loadingSpaceNews`, `loadingSettings`, `loadingProfile`, `loadingModule` |
| `src/app/TopBar.tsx` | `"Astronomy workspace"` | `wsHomeEyebrow` (reused existing trilingual key) |
| `src/app/AppShell.tsx` | `entry.labels.en` | `entry.labels[lang] \|\| entry.labels.en` + `t('hfTitle')` on `/forge` |
| `src/ui/ChartFrame.tsx` | `"data table"` | `hfDataTable` (reused existing trilingual key) |
| `src/pages/home/Sparkline.tsx` | `"Not enough complete years to plot a series"`, `"data table"` | `sparklineInsufficientYears`, `hfDataTable` |
| `src/components/earth/TrendDetective.tsx` | `"Climate analysis views"` | `earthClimateViewsLabel` |
| `src/components/earth/LocationComparison.tsx` | `"Add"`, `"Label"`, `"Lat"`, `"Lon"`, `"Custom location label"`, `"Custom latitude"`, `"Custom longitude"`, `"Add custom coordinates"` | `earthAddLocationBtn`, `earthCustomLabel`, `earthCustomLabelAria`, `earthCustomLat`, `earthCustomLatAria`, `earthCustomLon`, `earthCustomLonAria`, `earthAddCustomCoords` |
| `src/workspace/chat/ChatSurface.tsx` | New screen-reader completion status | `novaReplyArrived`, `novaReplyLocalFallback` |
| `src/components/MissionsAnalytics.tsx` | New chart accessible labels | Inline trilingual (`en`/`si`/`ta`) `aria-label` descriptions matching component convention |

---

## 3. Intentional Preservation Notes

- `aria-label="Breadcrumb"` on `TopBar.tsx` and `ExploreApp.tsx` was deliberately preserved because `scripts/test-phase3-ui.mjs` enforces that exact landmark attribute contract across both source and jsdom tests.
- Scientific identifiers, SI units (`°C`, `mm/day`, `W/m²`, `km`), NASA mission/catalog names (`APOD`, `ISS`, `NASA POWER`, `COSMORA`, `NOVA`), and ISO timestamps remain standardized across locales for scientific accuracy.
- Dynamic language switching in `src/i18n.ts` and font bundling (`Noto Sans Sinhala`, `Noto Sans Tamil`, `Inter`, `JetBrains Mono`) remain intact in the Vite production build (`dist/assets/si-*.js`, `dist/assets/ta-*.js`, and `.woff2` font chunks verified in `npm run build`).

---

## 4. Verification Status

- **Verified Locally (`PASS`):**
  - `scripts/test-phase7-experience.mjs` validates full `interfaceCopy` key equality across `en`/`si`/`ta`, verifies all 19 Phase 7 keys are non-empty and distinct from English in `si` and `ta`, and renders `ChartFrame` + `Sparkline` in live Sinhala (`i18n.changeLanguage('si')`) confirming Sinhala DOM output (`දත්ත වගුව` and `ශ්‍රේණියක් ඇඳීමට සම්පූර්ණ වසර ප්‍රමාණවත් නොවේ`).
  - `test:workspace` (`test-workspace-shell.mjs`), `test:forge`, `test:space-videos`, and `test:cosmovision` i18n parity tests all PASS.
- **Not Measured Locally (`NOT MEASURED`):** Native-speaker linguistic review and live browser visual overflow inspection for long Sinhala/Tamil strings at narrow mobile widths (320–375px).
