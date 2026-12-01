# COSMORA V3 — Phase 11.11 Critical Remediation Report

Branch: `arena/a0cc156d-asa-asan` · Base: `8f9c9d70403088264666921c286ea225a25531c9`
Status: changes are in the working tree only. **No commits, pushes, merges, deployments, production database changes or paid resources.** No existing user change was reset or cleaned. Phase 12 has not been started.

Sign-off: **not signed off.** Items marked *Unresolved* below must be closed before Phase 11 can be signed off. No native-speaker approval is claimed for any Sinhala or Tamil text.

---

## 1. Summary

| Area | Result |
|---|---|
| P0 passport output tampering | **Fixed.** Stored summary and final state are now verified against the recomputed run. Browser tamper test shows the mismatch. |
| P1 accessibility | **Fixed** for: palette ARIA structure, accessible names that omit visible text (5 instances), NOVA "Checks pass" chip contrast in light theme (2.46:1 → 5.37:1), keyboard alternatives for 3D, focus restore and Escape (verified). Axe WCAG 2 A/AA + best-practice: 0 violations on lab (initial, after run, 3D), palette, and mobile drawer. |
| P1 Sinhala / Tamil | **Fixed** S-1 to S-6 and T-1 (wording). **Unresolved**: native review; English-only lab controls (translation scope listed in §4.3). |
| P2 performance | **Investigated.** Cause located; no LCP change made because no measured improvement was obtained. Real-device numbers not available. |
| `lazyWithRetry.ts` review | **Fixed** one defect found in review: retry remounted healthy surfaces. Covered by a new test. |

Tests: 49/49 reality-fork (was 45 in the earlier QA run), 26/26 reality-lab (was 25, +1 Sinhala/Tamil test), 2/2 lazy-retry (new), 8/8 contrast-tokens (was 7 plus one new chip test), and all focused a11y, palette, focus, 3D, phase3/phase7/phase8c and workspace-modules suites pass. `tsc --noEmit` clean, `vite build` rc 0.

---

## 2. P0 — Experiment passport output tampering

### Finding (confirmed before the fix)
`outputChecksumSha256` covers only trajectory, energy, summary, collisions and close approaches. `outputs.summary` and `outputs.finalState` are stored in the file but were **not** compared to the recomputed run. A file whose stored summary had been edited returned `reproduced`. `outputs.comparison` is not covered by any check.

### Change
- `src/lib/realityFork/passport.ts`
  - `reproducePassport()` now, after the existing checksum check, compares the stored `outputs.summary` and `outputs.finalState` with the recomputed run using canonical JSON. Any difference returns the new status **`output-payload-mismatch`**.
  - The v1 checksum formula is **unchanged**, so existing passports keep their checksums (backward compatible). No schema bump was needed.
  - `ReproductionReport` gains optional `unverifiedOutputFields`. A successful reproduction reports `['comparison']`, because `comparison` depends on a second run and cannot be recomputed from one passport.
- `src/workspace/reality/PassportPanel.tsx`: status text for the new status; the "Reproduced" text no longer claims the comparison was checked.

### Tests (independent, `scripts/test-reality-fork.mjs`)
| Test | Case | Result |
|---|---|---|
| H1 | valid export, reparsed, reproduces | pass |
| H2 | input edited → `input-checksum-mismatch` | pass |
| H3 | checksum edited → `output-mismatch` | pass |
| H7 | stored summary edited, checksum intact → `output-payload-mismatch` | pass (was: reproduced) |
| H8 | attacker re-forges the checksum and edits summary → `output-payload-mismatch` | pass |
| H9 | stored final-state position edited → `output-payload-mismatch` | pass |
| H10 | unedited passport reproduces; `comparison` reported unverified | pass |

Browser check (`/tmp/pw/tamper-out.mjs`, port 4020): the good export shows "Reproduced"; the same file with `summary.maxEnergyRelativeDrift` edited shows "The output checksum matches, but the stored summary or final state was edited." Zero page errors.

### Residual risk (Unresolved)
- `outputs.comparison` is still not verified. Closing this needs either the baseline run stored in the passport or a schema v2 that covers the comparison in the checksum. Recorded for Phase 12 or a later remediation; it is not claimed as fixed.

---

## 3. P1 — Accessibility

### 3.1 Command palette ARIA structure — Fixed
Previously `ul[role=listbox]` contained `li` group headers with nested `ul`s, which is invalid listbox ownership. Now: `div[role=listbox]` > `div[role=group][aria-labelledby]` > `button[role=option]`. Group headings are `role=presentation` labels. The empty state is a separate `role=status`. Verified in browser: 4 labelled groups (Workspace, Explore NASA science, Appearance, Language), 0 `<li>` elements, `aria-controls` resolves, `aria-activedescendant` follows ArrowDown.

### 3.2 Accessible names without visible text — Fixed (5 instances, each confirmed by axe)
| Element | Problem | Fix |
|---|---|---|
| Language button | name "Language: English", visible "EN" | name starts with visible short code: `EN Language: English` |
| Sidebar + mobile drawer home link | visible "NOVA AI Space Science" not in name | name "NOVA AI Space Science — Home"; wordmark spans now separated by real spaces so the text tokens match |
| Top-bar search button | visible "Search⌘K", name lacked it | desktop name "Search ⌘K — Open search and commands"; `aria-keyshortcuts="Meta+K Control+K"`; decorative key glyphs `aria-hidden` |
| Reality Lab 2D / 3D toggle | icon-free but text "2D"/"3D" failed the repository's scanner | names "2D plot" / "3D view" (label contained in name) |
| Account footer list | unnamed `ul` | `aria-label` from existing `navSecAccount` key |

Note on how axe matches: it compares visible tokens as a contiguous run in the name, and `visibleVirtual` does not add spaces between inline spans. Hence the explicit separators.

### 3.3 NOVA chip contrast — Fixed (light theme)
- `.nova-chip--ok` used the hard-coded dark-theme green `#39d98a`. On white (light theme) this measured **2.46:1** at 10 px (fails AA 4.5:1). This is the failure the earlier QA report recorded as A-2 / R-2.
- Fixed to `var(--color-ws-success)`: `#0f7a4d` on white = **5.37:1**; on page background `#f7f8fb` = 5.06:1. Dark theme `#4ade9b` on surface = 10.87:1.
- Regression test `C-chip` in `scripts/test-contrast-tokens.mjs` fails on any fixed hex text colour in a `nova-chip` rule.
- Sweep (axe colour-contrast, 8 routes × 2 themes): 0 violations measured. Caveat: axe marks chips over gradients as *incomplete* (not measured), e.g. `.nova-chip-glass` on `/chat` and the active chips on `/news`. Their token colours pass against their solid surfaces (computed: text-2 6.55:1 dark, 6.03:1 light), but the gradient backdrop was not measured pixel-by-pixel. **Unresolved for those glass chips**: needs a pixel-sampling check.

### 3.4 Keyboard alternatives for 3D — Fixed
`RealityScene3D.tsx`: the canvas responded only to pointer drag (OrbitControls has no keyboard binding here). Added:
- Visible buttons: Rotate left / right / up / down (≈11° steps, polar angle clamped), Reset view. Keyboard reachable (tab order: 5 buttons, then the table disclosure).
- A text table of body positions (AU, x/y/z) in a `<details>` disclosure. Also rendered **without WebGL**, where previously only a notice appeared.
- Verified in browser: buttons operate with 0 page errors; table lists 6 bodies. **Not verified**: that the camera visibly moved after each button. No before/after image comparison was run.
- 2D plot, scene data, reduced-motion behaviour (`frameloop='demand'`, no auto-rotate) and WebGL fallback are unchanged. `test-lab-3d` and `test-phase4-webgl-perf` pass.

### 3.5 Escape, focus restore, screen-reader semantics — Verified
- Palette opens via the search button, Escape closes it (dialog count 0), focus returns to the search button (`Search ⌘K — Open search and commands`).
- Drawer: Escape closes (verified).
- Axe (WCAG 2 A/AA, wcag21, best-practice) on `/reality-lab` initial, after a run, in 3D; palette open; mobile drawer; `/projects` at 390 px: **0 violations**.
- Keyboard sweep of the lab: 44 stops, 0 without a visible focus indicator.
- Screen reader output was **not** tested with an actual screen reader (no AT in the sandbox). Semantics verified structurally only.

### 3.6 Dark-theme contrast
Chip, token and axe checks above ran in both themes on 8 routes; 0 measured violations. Gradient-backed surfaces: see the caveat in §3.3.

---

## 4. P1 — Sinhala and Tamil

### 4.1 Corrections applied (`src/i18n/si/workspaceCopy.ts`, `ta/workspaceCopy.ts`)
| ID | Key(s) | Change |
|---|---|---|
| S-1 | `nxMomentumOk`, `nxMomentumDrift` | ගමනාගමනය (traffic/transit) → **ගම්‍යතාව** (momentum) |
| S-2 | `nxAngularOk`, `nxAngularDrift` | ගමනාගමනය → ගම්‍යතාව (angular momentum) |
| S-3 | `nxNetMomentumAdded` | ගමනාගමනය → ගම්‍යතාව |
| S-4 | `nxBaselineOnly` | "විකල්ප මැවන්න" (create alternatives) → **ශාඛාවක් මවන්න** (create a branch). One term for fork in SI. |
| S-5 | `nxCloseApproach` | ළඟ යාම → **ළං වීම** |
| S-6 | `nxCircularLimitation` | "JPL එෆෙමෙරිසියක් නොවේ" → "JPL ephemeris නොවේ" (Latin name kept visible) |
| T-1 | `nxBaselineOnly` (TA) | Already கிளை (branch). Consistency checked; **no change needed**. TA momentum (உந்தம்) already correct. |

The SI momentum word is written with U+200D after the virama, matching the report's form. Verified there are no other occurrences of the wrong word in the SI file (5 found, all fixed).

### 4.2 Standard terms adopted
- EN: *fork* (UI and copy, unchanged).
- SI: **ශාඛාව / ශාඛාවක්** (branch).
- TA: **கிளை** (branch).
Regression test `I.` in `scripts/test-reality-lab.mjs` enforces the momentum word and branch terms.

NOVA numbers: EN/SI/TA explanation numbers compared in the browser (`/tmp/pw/numeq.mjs`): 5 items per language, **0 number mismatches**.

### 4.3 Minimum translation work for English-only lab controls — *Unresolved*
The Reality Lab controls are hard-coded English and are not translated (only NOVA explanations are). Minimum set for a Sinhala or Tamil reader to operate the lab, to be reviewed by a native speaker:
1. Setup: "Baseline universe", "Bodies", "Duration (days)", "Time step (days)", "Build lab", and the building notice.
2. Scenario tree and fork form: "Scenario tree", "Create fork from", "Name", "Amount", change-type labels.
3. Run and passport: "Compute run", "Export passport", "Import and check passport", the status strings in `PassportPanel` (5 statuses) and the chip verdicts.
4. Plot and 3D: "Plot view", "2D plot", "3D view", rotate/reset labels, "Body positions as text", table headers, figcaption.
5. Diagnostics table headings.
Estimated: roughly 60–80 short strings. No translation was added in this remediation; no native reviewer is available here, so none is claimed.

### 4.4 Native-speaker review — *Unresolved*
S-1 to S-6 and T-1 changes are corrected by reasoning from the term's meaning. They have **not** been approved by a native Sinhala or Tamil speaker. A native reviewer must check: momentum terminology in physics teaching usage, ශාඛාව vs another branch term, and the Tamil branch term கிளை.

---

## 5. P2 — Performance (mobile Reality Lab LCP)

### Measurements (this sandbox only; not device numbers)
| Measure | Value | Tool / condition |
|---|---|---|
| Lighthouse mobile, `/reality-lab`, Speed Index skipped | Perf 81 · A11y 100 · BP 96 · SEO 91 | Lighthouse, simulated throttling, **partial** (SI skipped) |
| FCP / LCP / TBT / CLS / TTI | 3.5 s / 3.8 s / 0 ms / 0 / 3.8 s | same run |
| Browser timeline, unthrottled, 390 px | intro text at 438 ms, LCP observed 883 ms | Playwright, no CPU/network throttling |
| Browser timeline, Fast-4G-like, 4× CPU | intro text at 2,038 ms, LCP observed 2,557 ms | Playwright + CDP throttling (emulated) |
| Transfer size, `/reality-lab` | 353 KiB JS total | Lighthouse |

### Findings
- **LCP element:** the lab's intro paragraph (`p.mt-2` in the lab header), not the 3D canvas.
- **3D is not on the path:** `RealityScene3D` is a separate lazy chunk and is not requested on load. `RealityLabSurface` is about 20 KB. Three.js is not in the initial waterfall.
- **Waterfall:** shell JS (index ≈79 KB, vendor-react ≈66 KB, vendor-motion ≈40 KB) → lab chunk → five small icon chunks → Inter and JetBrains Mono fonts (≈90 KB). The intro can only paint after the lab chunk and its icon imports.
- **Unused JS:** Lighthouse estimates 86 KiB unused, mainly vendor-motion, vendor-react and index.
- **Render gate:** the fallback "Loading module…" is visible until about 1.6 s under the throttled emulation, so most of the delay is shell bootstrap shared by every route, not the lab.

### Decision
No LCP code change was made. Candidate levers (each needs a measured before/after on a real device, and each risks behaviour): preload the lab chunk and icon set on route intent; flatten the icon import waterfall; defer motion for non-animated routes; font display strategy. None was measured, so none is claimed.

### Lighthouse limits (must be recorded)
- Full Lighthouse run gives performance **0** in this sandbox because Speed Index needs screenshots that the headless runner does not provide. Reported numbers therefore use `skipSI` and are **partial**.
- Lighthouse mobile figures use simulated throttling; the browser timeline uses emulated throttling. Neither is a device measurement.
- No real-device or field (CrUX) data was collected.

### Layout checks
- Tablet 768 px and mobile 390 px on `/reality-lab`: `scrollWidth = clientWidth` (no horizontal overflow). Screenshots reviewed: mobile lab layout clean; mobile drawer shows seven sections with the account footer.
- Desktop: sidebar sections present (Home, Explore, Reality Lab, NOVA, Workspace, Guardian; Account in the footer).

---

## 6. `lazyWithRetry.ts` review

Reviewed separately as requested.

**Defect found:** after the earlier fix, every `asa:retry-lazy` event (dispatched by any error boundary "Try again") recreated the lazy component for **every** wrapped surface, including ones that had already loaded. Mounted healthy surfaces therefore remounted and lost state.

**Fix:** track the outcome of the latest import (`idle` / `loaded` / `failed`). `retry()` swaps the component only when the last import failed.

**Tests:** new `scripts/test-lazy-with-retry.mjs` (R1: a loaded component is not re-imported on retry; R2: a failed import is re-imported and renders). Added as `npm run test:lazy-retry` and to the `test` chain. Both pass.

**Remaining note:** listeners are registered at module load for each call site and never removed. That is acceptable because call sites are module-level; it is not a per-render leak.

Routes: all 16 module routes render in the browser after the change (`/tmp/pw/routes.mjs`).

---

## 7. Baseline comparison

| Check | Before 11.11 (earlier QA) | After 11.11 | Notes |
|---|---|---|---|
| `test-reality-fork` | 45/45 | **49/49** | +H7–H10 |
| `test-reality-lab` | 25 | **26/26** | +I (SI/TA terms) |
| `test-lazy-with-retry` | — | **2/2** | new |
| `test-contrast-tokens` | 7 | **8/8** | +C-chip |
| `test-a11y-icon-buttons` | — | 5/5 | was 1 failure (2D/3D names) during this work, now fixed |
| `test-workspace-modules` | 14 expected | **12/12** | the two navigation tests pass; the file has 12 tests (the "14" in earlier notes was a miscount) |
| `tsc --noEmit` | clean | clean | |
| `vite build` | rc 0 | rc 0 | |
| axe WCAG 2 A/AA + BP | not run in earlier QA | 0 violations on 6 states | |

### Pre-existing failures (identical at base commit `8f9c9d7`, verified in a `git archive` copy)
| Suite | Result at base | Result now | Cause |
|---|---|---|---|
| `test-workspace-search` | 0 pass / 6 fail | 0 / 6 | surface shows the signed-out gate ("Sign in to search your workspace"); no cloud configuration in the sandbox |
| `test-workspace-settings` | 8 / 3 fail | 8 / 3 | signed-in provider tests need the signed-in state |
| `test-docs-links` | 2 / 1 fail | 2 / 1 | two tracked reports not linked from the index: `COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md`, `COSMORA_PERFORMANCE_DIAGNOSIS.md` |

These were not introduced by this work and are not fixed here.

### Not re-run in full
The full `npm test` chain (many suites, long) was not executed end-to-end in this pass. The focused, related and broader-workspace suites listed above were run.

---

## 8. Fixed / pre-existing / unresolved

### Fixed in 11.11
- P0 passport output-payload tampering (H7–H10; browser tamper test).
- Command palette listbox structure.
- Five accessible names that did not contain visible text (language, home link in sidebar and drawer, search button, 2D/3D toggle, account list unnamed).
- NOVA "Checks pass" chip contrast in light theme (2.46 → 5.37:1), with regression test.
- 3D keyboard alternatives (rotate, reset, text positions, also without WebGL).
- `lazyWithRetry` remounting of healthy surfaces.
- SI momentum term (S-1 to S-3), branch-term standard (S-4, T-1), S-5, S-6.
- "Reproduced" status wording now states what is checked (comparison excluded).

### Pre-existing (not caused by 11.11)
- `test-workspace-search` (6), `test-workspace-settings` (3), `test-docs-links` (1): see §7.

### Unresolved
1. `outputs.comparison` not verified by `reproducePassport` (§2).
2. Glass chips on gradients not measured for contrast (§3.3).
3. No screen reader test performed (§3.5).
4. Camera movement after 3D buttons not image-verified (§3.4).
5. Sinhala/Tamil: native review required for all corrected terms (§4.4).
6. English-only lab controls not translated; minimum scope listed (§4.3).
7. LCP: cause located, no measured fix; real-device numbers unavailable; Speed Index not measured (§5).
8. Full `npm test` not run end-to-end in this pass.

---

## 9. Files changed in 11.11

- `src/lib/realityFork/passport.ts` — payload verification, new status, `unverifiedOutputFields`.
- `src/workspace/reality/PassportPanel.tsx` — status text.
- `src/workspace/reality/RealityScene3D.tsx` — keyboard controls, text table, WebGL-fallback table.
- `src/workspace/reality/RealityLabSurface.tsx` — 2D/3D toggle names.
- `src/app/CommandPalette.tsx` — ARIA structure.
- `src/app/LanguageMenu.tsx`, `src/app/Sidebar.tsx`, `src/app/MobileDrawer.tsx`, `src/app/Brand.tsx`, `src/app/TopBar.tsx` — accessible names and label/visible-text fixes.
- `src/styles/workspace.css` — `.nova-chip--ok` theme token.
- `src/lib/lazyWithRetry.ts` — retry only failed imports.
- `src/i18n/si/workspaceCopy.ts`, `src/i18n/ta/workspaceCopy.ts` — S-1 to S-6 and T-1 wording.
- `scripts/test-reality-fork.mjs` (H7–H10), `scripts/test-reality-lab.mjs` (I), `scripts/test-contrast-tokens.mjs` (C-chip), `scripts/test-lazy-with-retry.mjs` (new), `package.json` (`test:lazy-retry`).
- `docs/reports/COSMORA_V3_PHASE_11_11_REMEDIATION_REPORT.md` (this file); `docs/reports/COSMORA_V3_PHASE_11_FINAL_QA.md` (addendum).

Browser scripts used are outside the repository in `/tmp/pw/` and `/tmp/qa/` and will not survive a sandbox restore.
