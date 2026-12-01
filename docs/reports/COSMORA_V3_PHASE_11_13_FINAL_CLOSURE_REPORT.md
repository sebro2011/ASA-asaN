# COSMORA V3 — Phase 11.13 Final Closure and Release-Readiness QA

Date: 2026-11-30. Branch `arena/a0cc156d-asa-asan`. Base `8f9c9d70403088264666921c286ea225a25531c9` (`main`).
Companions: `COSMORA_V3_PHASE_11_12_FINAL_QA_REPORT.md`, `COSMORA_V3_PHASE_11_FINAL_QA.md` (closure addendum, §8 below).

Scope: targeted remediation and verification of Phase 11. Not a redesign. No commit, push, merge, deploy, production data change, or Phase 12 work.

## 1. Final recommendation

**B — PHASE 11 CONDITIONALLY APPROVED — MANUAL VERIFICATION REQUIRED**

Reasons (detail in §9):
1. Screen-reader testing has not been performed. Keyboard checks were run with real key presses, but no assistive technology was used.
2. `npm run build` has not been run. Its `build:api` step rewrites the protected file `api/index.js`, and that file already has an unexplained working-tree diff (§6).
3. The full `npm test` chain has not been re-run in this phase. Only the suites that cover the changed areas were run (§5).
4. Lighthouse has not been re-run in this phase.

No P0 scientific integrity issue is open. No confirmed critical accessibility defect remains in the tested states.

## 2. Acceptance criteria

| Criterion | Result | Evidence |
|---|---|---|
| No unresolved P0 scientific integrity issue | PASS (no open P0 found) | Fork, passport and comparison suites pass (§4). Limitations are represented (§7). |
| Passport v2 comparison independently tested; legacy v1 preserved and disclosed | PASS | `test-reality-fork.mjs` P1–P11 pass, including v1 import unchanged (P9), v1 with changed settings stays unverified (P10), and the v1 limitation that edits are not detected (P11). |
| Auth Panel behaviour understood and correctly classified | PASS | 12/12 auth tests pass. Mutation test: removing the `unconfigured` transition fails 5 of 12, so the tests are not vacuous. `AuthProvider.tsx` was restored and confirmed identical. |
| No confirmed critical accessibility defect in tested states | PASS, with caveat | axe colour-contrast: 0 violations in light and dark, initial and after-run. Screen-reader status: **not performed** (§3.4). |
| Keyboard behaviour verified or marked unverified | VERIFIED for the 3D controls, with real key presses only | §3.2. |
| Screen-reader status disclosed | DONE | §3.4. |
| Contrast failures fixed or documented | FIXED (primary button); documented (exempt disabled control) | §3.3. |
| Translation regressions pass | PASS | `test:phase8c` 5/5, `test:workspace-dom` 5/5. Native Sinhala and Tamil review was not performed (carried over from 11.12). |
| TypeScript, lint and production build pass | PASS for `tsc`/lint and Vite build. `npm run build` not run (§6). | §5. |
| Responsive checks pass | PASS at 375, 768 and 1440 px | §3.5. |
| Scientific limitations represented | PASS | §7. |

## 3. Work performed

### 3.1 Pre-flight and Auth Panel

- Branch and HEAD confirmed. Stash list empty. Initial status saved.
- Auth Panel investigated. The `unconfigured` transition is what the tests rely on. The mutation test in a scratch copy confirmed the regression tests detect its removal (5 of 12 fail).

### 3.2 Keyboard checks (real key presses)

Playwright `keyboard.press` was used on `/reality-lab` after a fork and a run, with reduced motion emulated.

- Tab from the 3D toggle reaches "Rotate left" directly.
- Enter and Space on rotate left and right change the canvas. The canvas is stable with no input.
- Enter on Reset restores the initial view.
- Space on the 2D/3D toggle switches the view. `aria-pressed` changes to `true` on 3D.
- No page errors.
- Focus ring on the active "2D plot" button, reached by Tab only: a solid 2 px outline is visible.

**Retraction:** an earlier reading of `outline: none` on that button came from a programmatic `.focus()` after a click. It was an artifact and is withdrawn.

**Limit:** the canvas itself is not keyboard-operable beyond these buttons. Only these controls were verified.

### 3.3 Contrast

The first full-page sampling method was flawed. It sampled a full-page screenshot by coordinates and returned implausible values (for example 1.21:1 on a dark card). Those values are withdrawn and are not used here. The replacement method screenshots each text element on its own with text hidden, then samples a 12×6 interior grid of its background against the computed text colour.

Validation: on a solid control ("Compute run"), the method gives 6.55:1 in dark theme. Axe reports the same value for that element.

Results, after the fix (see below):

| Scope | Dark | Light |
|---|---|---|
| All text elements on the page (171) | 0 below 4.5:1 | 1 below 4.5:1 (disabled "Export passport", exempt — see below) |
| Primary (gradient) buttons, enabled, default | 4.52–4.57:1 | 5.00–5.01:1 |
| Primary button, hover | 6.19:1 | 6.81:1 |
| Skip link, focused (solid background) | 15.67:1 | 15.67:1 |
| Axe `color-contrast` violations | 0 | 0 |

**Defect found and fixed.** Before the fix, the primary gradient button (`nova-btn--primary`) failed AA. White 13px text measured 4.10 to 4.14:1 in dark theme and 4.46 to 4.52:1 in light theme. The failing point was the lighter top stop of the gradient, which was 88% accent plus white. Hover also failed in dark theme (3.88:1), because the hover mix moved toward the light text colour.

Changes to `src/styles/workspace.css` (backup `/tmp/qa/workspace.before1113.css`):
- Gradient top stop: 88% accent + white → 95% accent + white.
- Hover: 86% accent + text colour → 86% accent + black. Darkening raises white-text contrast in both themes.

**Exempt, documented.** The disabled "Export passport (JSON)" button measures 2.26:1 in light theme. WCAG 1.4.3 exempts inactive components, so it is not counted as a failure. When enabled it measures 5.01:1.

**Retraction.** An earlier reading of 3.32:1 for the selected scenario "Earth kicked" was an edge artifact. The interior measurement gives 6.26:1.

**Axe `incomplete`.** Axe reports 39 to 46 nodes as `incomplete`, because their backgrounds are gradients that axe cannot resolve. These are not counted as passes. The element-level measurement above covers them.

### 3.4 Semantics and screen-reader status

- Semantic scan: H1 present. H2 section headings appear before the H1 in DOM order because of the sidebar. This is a heading-hierarchy observation, not an axe violation. No unnamed buttons, no unlabelled inputs, no images without alt.
- **Announcement defect fixed.** Success messages were not announced. `RealityLabSurface.tsx` now has a visually hidden `<p role="status" aria-live="polite" data-testid="lab-announcement">`. Success paths for fork, run and compare set it:
  - "Fork created: Earth kicked."
  - "Run complete: Earth kicked."
  - "Comparison complete: 1 of 6 bodies diverged beyond the threshold."

  Errors keep `role="alert"`. Verified in the accessibility tree.
- **Screen-reader status: NOT PERFORMED.** Only DOM and accessibility-tree inspection through Playwright were done. No NVDA, JAWS, VoiceOver or TalkBack pass was run. This is a manual-verification item.

### 3.5 Responsive

Measured after a fork and a run, on `/reality-lab`:

| Width | Horizontal overflow | Elements past viewport | Touch targets under 24 px in `main` |
|---|---|---|---|
| 375 px | 0 | 0 | 0 |
| 768 px | 0 | 0 | 0 |
| 1440 px | 0 | 0 | 0 |

## 4. Test results

Run in this phase, all exit 0:

| Suite | Result |
|---|---|
| `npm run lint` (`tsc --noEmit`) | pass |
| `test:reality-lab` | 26/26 |
| `test:reality-fork` (incl. passport P1–P11, H10) | 62/62 |
| `test:workspace-auth` | 12/12 |
| `test:contrast` | 8/8 |
| `test:a11y` | 12/12 |
| `test:phase8c` (a11y and i18n) | 5/5 |
| `test:design` | 18/18 |
| `test:workspace-dom` | 5/5 |
| `test:lazy-retry` | 2/2 |
| `test:docs-links` | 2/3 — **1 failure, pre-existing** (see below) |

`test:docs-links` fails on "the index does not grow files that were never written". It lists two tracked documents that no index links to: `docs/reports/COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md` and `docs/reports/COSMORA_PERFORMANCE_DIAGNOSIS.md`. Both are in `HEAD` (merge `8f9c9d7`), and the `HEAD` version of `docs/README.md` does not link them. The failure therefore predates this phase. It is not caused by the 11.13 README link, which points to a file that exists. Classification: documentation hygiene, not a release blocker. Fix: link both from `docs/README.md` or remove them from the index check, in a later phase.

Not run in this phase: the full `npm test` chain (62 scripts, of which 55 passed in 11.12 and 7 fail on the base commit, classified in §15 of the 11.12 report), `check:bundle`, `check:deployment`, `check:pwa`, and the Playwright `test:e2e` runner.

## 5. Build

- `npx tsc --noEmit -p .` → exit 0 (after the lab edit).
- `npx vite build` → exit 0 (run after the contrast fix; the output is in `dist/`).
- **`npm run build` was not run.** Its first step is `npm run build:api`, which runs esbuild with `--outfile=api/index.js`. That would overwrite the protected file `api/index.js`. The instruction for this phase was not to run it in that case. Vite was run directly instead, and `api/index.js` was not written by this phase.

## 6. Protected file: `api/index.js`

`api/index.js` has a working-tree diff against `HEAD`. Its mtime is 2026-12-01 15:55 UTC, about 30 minutes before this phase's Vite build. This phase's Vite build only writes `dist/`, so it did not cause the diff. The origin is not recorded in the repository, so it is not attributed here.

The diff is a regenerated esbuild bundle. The bundled `package.json` script block includes `test:reality-fork`, `test:lazy-retry` and `test:reality-lab` entries that are not in the committed bundle, and it changes the `test` and `test:forge` script strings. In other words, it is a bundle built from a newer source than `HEAD`.

It was not reverted, because its provenance is unknown and reverting could discard work. Before closure, someone with the history should either:
- restore it with `git checkout -- api/index.js` if the change is not intended, or
- regenerate it deliberately with `npm run build:api`, review the diff, and commit it.

Either way, `check:bundle` must pass before closure.

## 7. Scientific limitations

These are represented in the data and the UI:
- Model limitations: the built-in solar baseline is a synthetic circular approximation, not an ephemeris. Results are Newtonian predictions for the stated system, not observations. The unsupported-effects list is included.
- Comparison limitations: only samples present in both runs are compared, with no interpolation. Divergence time is quantised by sample spacing. The threshold is a presentation choice, not a physical boundary.
- Passport disclaimer: a valid checksum shows the file was not altered. It does not show the physics is correct.
- Legacy v1 passports: an edited v1 comparison is not detected and is not claimed verified (P11).

## 8. Open items and manual verification

1. Screen-reader pass (NVDA or JAWS on Windows, VoiceOver on macOS or iOS, TalkBack on Android) for the lab's fork, run and compare flows and the new announcement region.
2. Native Sinhala and Tamil review (carried over from 11.12).
3. Resolve `api/index.js` (§6), then run `npm run build` and `check:bundle`.
4. Full `npm test` chain on the final tree, and the Playwright e2e runner.
5. Lighthouse re-run on the final build.
6. The 11.11 report has no link to the 11.12 report (0 matches). Carried over from 11.12 as an open documentation item. It is not a release blocker.

## 9. Files changed in this phase

- `src/workspace/reality/RealityLabSurface.tsx` — announcement region and success-path announcements.
- `src/styles/workspace.css` — primary gradient top stop 88% → 95%; primary hover mix toward black.
- `docs/reports/COSMORA_V3_PHASE_11_13_FINAL_CLOSURE_REPORT.md` — this report.
- `docs/README.md` — link to this report.
- `docs/reports/COSMORA_V3_PHASE_11_FINAL_QA.md` — closure addendum.
- `dist/` — regenerated by `vite build` (build output, not committed).

Scratch material is outside the repository, in `/tmp/pw/` and `/tmp/qa/`, and will not survive a sandbox restore.
