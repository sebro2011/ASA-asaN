# COSMORA V3 — Phase 11.12 Final QA Report (integrity, accessibility, release readiness)

Date: 2026-11-30 (sandbox clock, UTC).
Companion documents: `COSMORA_V3_PHASE_11_FINAL_QA.md` (11.11 QA, with addendum), `COSMORA_V3_PHASE_11_11_REMEDIATION_REPORT.md`.

**Summary.** The P0 passport comparison gap is closed for new passports: schema v2 stores the root settings and the divergence threshold, and the stored comparison is recomputed and checked. Legacy v1 passports import unchanged and are reported as `unverified`. Several accessibility and language items were re-checked in the browser with zero axe violations in the states tested. The full test chain was run script by script: 55 of 62 scripts pass and 7 fail. Every failure was also run on the base commit and fails there identically, so none was introduced by this phase. Manual screen-reader testing and native Sinhala and Tamil review are **not performed** and remain outstanding. **Sign-off recommendation: not ready for release sign-off** (section 17).

---

## 1. Scope and change control

- Remediation and verification only. No commit, push, merge, deployment, production database change, paid service call, secret read or exposure, Phase 12 work, or destructive Git operation.
- No stash, reset, checkout of another branch, or discard. The pre-existing uncommitted work from earlier phases was preserved.
- Failing suites were classified, not edited to pass. Nothing unrelated was refactored.

## 2. Branch and HEAD

| | Value |
|---|---|
| Branch (original and final) | `arena/a0cc156d-asa-asan` |
| HEAD (original) | `8f9c9d70403088264666921c286ea225a25531c9` (equal to the base `main` commit) |
| HEAD (final) | `8f9c9d70403088264666921c286ea225a25531c9` (unchanged; no commits made) |

## 3. Initial and final status

- Initial `git status --short` (saved at `/tmp/status-initial.txt`): 19 modified tracked files, plus untracked `docs/reports/` documents, `scripts/test-lazy-with-retry.mjs`, `scripts/test-reality-fork.mjs`, `scripts/test-reality-lab.mjs`, `src/lib/realityFork/`, `src/workspace/reality/`. Stashes: 0.
- Final status: the same set, plus two new untracked files, `scripts/fixtures/passport-v1-comparison.json` and `scripts/fixtures/passport-v1-settings-changed.json` (legacy v1 fixtures, section 6). Stashes: 0. Diff against the initial status: exactly those two lines added.

## 4. Differences from the 11.11 report (documented before proceeding)

| 11.11 statement | 11.12 state |
|---|---|
| Passport comparison is stored but unverified; UI exports never include one | Schema v2 stores the root settings and threshold. The UI now passes the Lab's comparison into the export when it belongs to the exported run. A v2 comparison is recomputed and checked. |
| Passport output tampering was a genuine failure | Summary, final-state and checksum tampering is caught (tests H7–H9, passing). Comparison tampering is now caught for v2 (P2, P3). v1 comparison tampering is still not detected and is reported as `unverified` (P11). |
| Sinhala momentum uses `ගමනාගමනය` in 4 keys | In the current uncommitted working tree, `ගමනාගමනය` occurs 0 times in the Sinhala copy and `ගම්‍යතාව` 5 times. This is not in HEAD, which contains neither term for these keys. |
| 3D keyboard interaction not tested; no keyboard-only path | The 11.11 report records rotate and reset buttons. In 11.12 they are found by accessible name and activated by pointer-style click; keyboard activation was not verified. The canvas (OrbitControls) is not keyboard-tested. |
| Lighthouse recorded | Re-run in this phase on the Reality Lab route (sandbox numbers, section 12). |

## 5. Files changed in this phase, and why

| File | Change | Reason |
|---|---|---|
| `src/lib/realityFork/passport.ts` | Schema v2 constants; `inputs.rootSettings` and `inputs.comparisonDivergenceThreshold_m`; `buildPassport` takes `rootSettings`; `reproducePassport` branches on schema; `verifyStoredComparison`; `comparisonStatus`; new statuses `comparison-mismatch`, `inconsistent-inputs` | P0 comparison integrity. v1 path kept byte-for-byte in behaviour. |
| `src/workspace/reality/PassportPanel.tsx` | New `comparison` prop, passed to `buildPassport`; `rootSettings` passed; status text for the new states; `reproduced` text no longer says the comparison is never rechecked | Export must carry a comparison only for the exported run. |
| `src/workspace/reality/RealityLabSurface.tsx` | Passes the comparison to the panel, only when its fork id equals the exported outcome's id and the outcome is not stale | Avoids exporting a comparison for a different run. |
| `scripts/test-reality-fork.mjs` | H10 updated to the correct v2 expectation (no comparison → `absent`); new tests P1–P13 | Integrity and compatibility tests. |
| `scripts/test-reality-lab.mjs`, `scripts/test-reality-fork.mjs` (helper) | Pass `rootSettings` to `buildPassport` | Required argument. |
| `scripts/fixtures/passport-v1-comparison.json`, `passport-v1-settings-changed.json` | Legacy v1 passports generated **before** the change, by the unmodified code | Legacy-import tests run against bytes the old code wrote. |
| `src/i18n/si/workspaceCopy.ts`, `src/i18n/ta/workspaceCopy.ts` | Translated `wsRealityLabDesc` and `wsChatProvider_auto` (were English); marked `NATIVE REVIEW PENDING` | Accidental English fallback (section 10). |
| `docs/README.md` | Index rows for this report and for the 11.11 remediation report (unlinked in the working tree) | Keeps `test:docs-links` from gaining new failures. |
| `docs/reports/COSMORA_V3_PHASE_11_12_FINAL_QA_REPORT.md` | This report | Deliverable. |
| `docs/reports/COSMORA_V3_PHASE_11_FINAL_QA.md` | Addendum linking here | Deliverable. |

Outside the repository (scratch only): `/tmp/qa/`, `/tmp/pw/` browser scripts, `/tmp/basewt/` base-commit copy.

## 6. Passport integrity

**Design.** The stored comparison is recomputed as follows. The baseline run is rebuilt from `inputs.baseline` (converted to body inputs) with the stored `inputs.rootSettings`. The fork run is rebuilt from `inputs.bodies` and `inputs.settings`. `compareRuns` is then run with the stored threshold, and the result is compared with `outputs.comparison` by canonical JSON. Both new fields sit inside the input checksum, so they cannot be changed silently. Settings are needed because a fork can change duration or time step, so the fork's own settings are not the baseline's.

**Results (`npm run test:reality-fork`: 62 of 62 pass).**

| Test | Scenario | Result |
|---|---|---|
| P1 | Valid v2 comparison | `reproduced`, `comparisonStatus: verified`, `unverifiedOutputFields: []` |
| P2 | One stored comparison value doubled | `comparison-mismatch`; both trajectory checksums still match |
| P3 | Divergence flag edited | `comparison-mismatch` |
| P4 | Baseline bodies removed (checksum re-sealed) | `inconsistent-inputs` |
| P5 | Threshold removed while a comparison is present (re-sealed) | `inconsistent-inputs` |
| P6 | Root settings removed (re-sealed) | `inconsistent-inputs`; no guessing |
| P7 | Root duration changed (re-sealed) | Not `reproduced`, not `verified`. Status is `inconsistent-inputs` (the sample grids no longer align, so the baseline cannot be aligned with the fork) or `comparison-mismatch`. The test accepts either. |
| P8 | v2 round trip through the JSON text parser | `reproduced`, `verified` |
| P9 | Legacy v1 with comparison (generated before the change) | Imports unchanged; `unverified`; file not rewritten |
| P10 | Legacy v1 with changed root settings | `reproduced`, `unverified` |
| P11 | Edited v1 comparison | Not detected; reported `unverified` and the note names schema v1. This documents the limit and is not claimed as verified. |
| P12 | v1 input edited | `input-checksum-mismatch` (v1 checksum rules unchanged) |
| P13 | Unknown schema `/3` | `schema-mismatch` |
| H10 (updated) | v2 passport with no comparison | `reproduced`, `unverifiedOutputFields: []`, `comparisonStatus: absent` |

Browser check (Reality Lab, production build on port 4020): an export without a comparison is v2 with `comparison: null`. After Compare, the export is v2 with the comparison stored (threshold 1.496×10⁹ m = 0.01 AU, 366 comparable samples). Re-importing it through the panel shows "Inputs, the trajectory checksum, the stored summary, the final state and the comparison were recomputed … and match", with 0 page errors.

**Compatibility.** v1 passports are never upgraded, rewritten or re-checksummed. The v1 input checksum rule is the same code path as before. v1 is accepted and reported `unverified` whenever a comparison is present, and P11 states that edits to it are not detected.

## 7. Schema compatibility

- `PASSPORT_SCHEMA` now means v2. New passports are written as `cosmora-experiment-passport/2`.
- `PASSPORT_SCHEMA_V1` (`/1`) is still accepted by `reproducePassport`. The schema check is no longer exact-match on one string; `/3` and other values are rejected.
- A v2 passport missing its new fields is rejected as `inconsistent-inputs`, not treated as v1.

## 8. Accessibility (automated)

Automated checks only: axe-core with WCAG 2.0/2.1 A and AA tags plus best practice, run in a headless browser. **No manual WCAG audit and no assistive-technology testing was performed.** axe does not cover every WCAG 2.2 AA criterion (for example target size and focus-not-obscured) and was not used to claim WCAG 2.2 compliance.

| Check | Scope | Result |
|---|---|---|
| axe, six states (1280 px unless noted) | Reality Lab initial; Reality Lab after a run; 3D view; command palette; projects at 390 px; mobile drawer | 0 violations in every state |
| Contrast sweep, dark and light | `/explore`, `/chat`, `/settings`, `/intelligence`, `/reality-lab`, `/guardian`, `/search`, `/news` (16 page × theme combinations) | 0 `color-contrast` violations |
| Chip contrast (in browser) | Reality Lab "Not started" chip | axe: 6.55:1 pass |
| Chip contrast, news chips | Chips on a gradient background | axe reports **incomplete**, not pass. Not resolved in this phase; needs a manual measurement. |
| Gradient text | Not separately measured | **Open** |
| Focus and palette | Command palette opens with focus on a combobox; arrow keys move the active option through `aria-activedescendant`; Escape restores focus to the Search trigger | Pass (`focus.mjs`), 0 page errors |
| 3D region | Canvas, a 6-row text table of body positions, and buttons `Rotate left`, `Rotate right`, `Rotate up`, `Rotate down`, `Reset view` | Text table present. The buttons have accessible names and respond when activated by a Playwright `click()`, which is a pointer-style activation. Keyboard activation (Tab then Enter/Space) of these buttons was **not** verified in this phase. The OrbitControls canvas is not keyboard-tested. |
| Accessible names (fixed earlier in this phase) | Brand link, search field, account footer list, and the Reality Lab language `<select>` (line ~767, already has `aria-label` plus a wrapping label) | Covered by the route sweep and axe states. The language button was not measured on its own. |
| Dialog and menu focus, Escape, pointer-only functions | Palette, mobile drawer | Palette tested (above). Drawer covered by axe only. Pointer-only check not performed as a separate test. |

## 9. Screen reader and keyboard status

- **Screen-reader testing: NOT PERFORMED.** No NVDA, JAWS, VoiceOver or TalkBack session was run. This is **outstanding** and must be done manually before any accessibility claim.
- Keyboard: focus entry and restore were checked for the command palette. A full keyboard walk through the Reality Lab and the mobile drawer was not performed as a separate recorded test.
- Result announcements (live regions) for Reality Lab runs and passport verification were not tested with assistive technology.

## 10. Sinhala and Tamil

| Check | Result |
|---|---|
| Key sets, SI and TA vs EN (`workspaceCopy`, 705 keys each) | Pass. No missing keys. |
| Shell tests (13 of 13), language sync (1 of 1), Phase 8C a11y and i18n (5 of 5) | Pass |
| Momentum term `ගම්‍යතාව` | Used in the Sinhala lab copy (5 occurrences). Not in HEAD (section 4). |
| Fork / branch term | SI `ශාඛාව`, TA `கிளை`. Consistent across the lab copy keys and the translated description. |
| English fallbacks (identical to English) | 13 values per language in the original copy. Two plain English values were translated in this phase: `wsRealityLabDesc` and `wsChatProvider_auto` (`Auto` → SI `ස්වයංක්‍රීය`, TA `தானியங்கி`), both marked `NATIVE REVIEW PENDING`. The remaining 11 are proper names, acronyms or tokens and are kept deliberately: APOD, ISS, Arena, OpenRouter, Gemini, NOVA, Reality Lab, Guardian, and `LOCAL_ONLY`. "Guardian" is an English word used as a product name; the reviewer should decide whether to keep it. |
| Lab controls and headings | **Not translated.** The Reality Lab controls ("Build lab", "Create fork", "Compute run", "Export passport", etc.) are literal English in the component, not i18n keys. Only the explanation panel and the description are localized. Translating them is larger than this phase's minimum scope and is listed as follow-up. |
| Numbers | Not re-checked in this phase. The 11.11 numeric-equivalence check (0 mismatches) was not re-run. |
| Native review | **NOT PERFORMED.** Every SI and TA string touched here is machine-drafted and must be reviewed by a native speaker. No native approval is claimed. |

## 11. Responsive

Method: `layout.mjs` loads `/reality-lab` at each width and reports horizontal overflow and console errors.

| Width | Horizontal overflow | Console and page errors |
|---|---|---|
| 1440 px | None (scrollWidth 1440 = viewport) | 0 |
| 768 px | None (768 = 768) | 0 |
| 390 px | None (390 = 390) | 0 |

Navigation at 390 px: the mobile drawer passes axe. Not checked: visual review of the screenshots in `/tmp/qa/shots/` (they predate this build and were **not** reviewed in this phase). 3D fallback (WebGL off), reduced motion and loading states were **not re-run** in this phase. The 11.11 WebGL-off result (fallback notice present, no canvas, 0 page errors) is carried forward as recorded there, not re-measured.

## 12. Performance

| Item | Result |
|---|---|
| Code changes | None. No measured, low-risk performance problem was identified in this phase. |
| Lighthouse (sandbox, mobile preset, simulated throttling, Speed Index skipped), `/reality-lab` | Performance 81, accessibility 100, best practices 96, SEO 91 |
| Metrics | FCP 3.5 s; LCP 3.8 s; TBT 0 ms; CLS 0; total byte weight 354 KiB |
| LCP interpretation | 3.8 s is in the "needs improvement" band under Lighthouse's thresholds (2.5 s good, 4.0 s poor). |
| Speed Index | Skipped in this run, as in earlier runs. |

These are sandbox numbers from a headless container with simulated throttling. They are **not device measurements** and must not be quoted as field or device performance.

## 13. Individual test results (this phase)

Each script was run on the current working tree.

| Script | Result |
|---|---|
| `test:reality-fork` | 62 / 62 pass (includes P1–P13, updated H10) |
| `test:reality-lab` | 26 / 26 pass |
| `test:a11y` | 7 / 7 and 5 / 5 pass |
| `test:contrast` | 8 / 8 pass |
| `test:focus-trap` | 3 / 3 pass |
| `test:lazy-retry` | 2 / 2 pass |
| `test:phase8c` (a11y and i18n) | 5 / 5 pass |
| `test:hygiene` | 6 / 6 pass |
| Workspace shell (direct `node` run of `test-workspace-shell.mjs`) | 13 / 13 pass |
| `test:lang-sync` | 1 / 1 pass |
| `lint` (`tsc --noEmit`) | Exit 0 |
| `vite build` | Exit 0 (the full `npm run build` was not run, because it also rewrites `api/index.js`) |

## 14. `npm test` status

`npm test` is a single `&&` chain of 62 scripts, so it stops at the first failure. It was **not** run as one command. Each of the 62 scripts in its chain was run separately under `npm run`, with its own exit code (log: `/tmp/qa/full-run.txt`).

- **55 pass, 7 fail.**
- Failing: `test:phase7-1`, `test:phase8a`, `test:api-routes`, `test:docs-links`, `test:any-budget`, `test:space-videos`, `test:workspace`.
- `test:workspace` is a chain of `&&` sub-scripts. It stopped at `test-workspace-auth.mjs` (8 of 10 failing), so the later sub-scripts (settings, search, and any others) did not run in the chain. Settings and search were run separately (section 15).

## 15. Pre-existing failures (classified)

Each failure below was also run on the base commit in `/tmp/basewt` and fails there identically, so none was introduced by this phase.

| Failure | Classification | Notes |
|---|---|---|
| `test:workspace-auth`, 8 of 10 | Pre-existing; **cause not isolated** | With `createClient → null`, the test expects the "Cloud workspace is not configured" panel but the sign-in form renders. Lengthening the settle time did not fix it (4 s tested on the base copy). This is auth status handling, outside this phase; it is recorded as an open question and was not changed. |
| `test:workspace-settings`, 3 of 11 | Pre-existing; test-harness timing | On the base copy with a 1.5 s settle instead of 80 ms, all 11 pass. Not fixed in the repository. |
| `test:workspace-search`, 6 of 6 | Pre-existing; test-harness timing | On the base copy with a 1.5 s settle, all 6 pass. Not fixed in the repository. |
| `test:docs-links` | Pre-existing | Two HEAD documents are not linked from `docs/README.md`: `reports/COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md` and `reports/COSMORA_PERFORMANCE_DIAGNOSIS.md`. This phase linked its own report and the 11.11 remediation report, which was unlinked in the working tree; the two HEAD files remain. |
| `test:phase7-1`, 2 failing | Pre-existing | Chat history announcements (`QA7-1`); Forge button absent in the chat header (`QA7-4`). Not investigated further. |
| `test:phase8a`, 1 failing | Pre-existing | CSP check (`P8A-1`) for `unsafe-script` directives. Not investigated further. |
| `test:api-routes`, 1 failing | Pre-existing; **probably environmental, not verified** | ISS endpoint "unavailable before a fix" test. The sandbox has restricted outbound access, so an external feed may be the cause. Not verified. |
| `test:any-budget`, 1 failing | Pre-existing | Explicit `any` budget of 0 is exceeded on the base. Not investigated further. |
| `test:space-videos`, 1 failing | Pre-existing | Expects `public/sw.js`, which does not exist (`ENOENT`). |

Failures are **not** fixed here, because fixing them would mean changing unrelated functionality or test fixtures, which this phase does not allow.

## 16. Limitations, security and scientific integrity

**Limitations**
- Automated accessibility checks only. Screen-reader testing is not performed. Gradient text and gradient chips are not resolved. WCAG 2.2 AA is not claimed.
- v1 passports: the comparison stays `unverified`. Edits to it are not detected (P11). Only v2 comparisons are verified.
- A verifiable comparison requires the baseline bodies and root settings to be stored (v2). Passports exported before this phase remain v1.
- Comparison verification fails closed when samples cannot be aligned. That is correct behaviour, but it means some legitimate edits to root settings are reported as `inconsistent-inputs` rather than `comparison-mismatch`.
- Lab control labels are English in SI and TA.
- Performance numbers are sandbox numbers, not device measurements.
- Visual review of screenshots, reduced motion, 3D fallback and loading-state checks were not re-run in this phase.

**Security**
- No secrets were read or printed. No new network access, paid service or production call was made. The Supabase and Vercel connections were not used.
- The checksum (SHA-256) detects accidental and unsophisticated edits only. It is not authentication. Anyone who can recompute the checksum can forge a passport; the passport header already states this.
- Passport import is a local JSON parse with a 5 MB limit. Verification runs in the browser and writes nothing.

**Scientific integrity**
- Passing tests show that the recorded results are reproducible under the same engine version and that the comparison is internally consistent. They do **not** show that the physics model is correct. An engine error would reproduce consistently and would still pass.
- A passport's verification is only as strong as its engine version. Engine-version mismatches are reported, not compared.
- The comparison's own `limitations` (`experiment.ts`) cover sampling only: no interpolation between samples, quantised divergence times, and the threshold being a presentation choice. The physics exclusions (no general relativity, no J2 oblateness, no radiation pressure, no drag, no tides, no light-time) are documented in the `nbody.ts` module header and `UNSUPPORTED_EFFECTS`, not in the comparison output.

## 17. Sign-off recommendation

**Not ready for release sign-off.**

Closed in this phase:
- P0: v2 comparison is verified from stored data; v1 is explicitly `unverified`; legacy v1 import is unchanged and tested; tampering tests added.
- TypeScript (`tsc`) passes; `vite build` passes; the Reality-Fork (62) and Reality-Lab (26) suites pass.
- Zero axe violations in the six tested states and in the eight-route light and dark sweep.
- Accessible names fixed earlier in this phase; palette focus and Escape checked.

Open, and blocking sign-off:
1. Manual screen-reader testing has not been performed.
2. Native Sinhala and Tamil review has not been performed. Changed strings are marked `NATIVE REVIEW PENDING`.
3. Seven `npm test` chain scripts fail, and each one also fails on the base commit. The auth-panel failure is not explained.
4. Gradient text and gradient chips are not measured.
5. Lab controls are not translated into Sinhala or Tamil.
6. Keyboard activation of the 3D rotate and reset buttons was not verified (only pointer-style activation was run), and the canvas itself is not keyboard-tested. Reduced motion, the 3D fallback and loading states were not re-run.
7. Uncommitted work (the Reality Lab, passport and i18n changes) has not been committed or reviewed as a change set.

Recommendation: continue to a manual accessibility and native-review pass, resolve or explicitly accept the failing suites, and commit the working tree as reviewed changes. That is a decision for the project owner. This phase did not commit, push or merge anything.
