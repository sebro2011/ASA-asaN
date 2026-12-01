# COSMORA V3 — Phase 11 Final QA (closure)

Date: 2026-11-30 (sandbox clock). Branch `arena/a0cc156d-asa-asan`. Base `8f9c9d70403088264666921c286ea225a25531c9` (`main`).
Companion: `COSMORA_V3_PHASE_11_IMPLEMENTATION_REPORT.md`.

Status: **QA closure run complete. Phase 11 is not signed off.** Two genuine failures (passport output tampering, a serious contrast failure) and several accessibility issues are open. No code was changed for these in this closure; they are documented for approval.

## 1. Checklist

Result key: **PASS** = verified with evidence; **FAIL** = verified as broken; **PARTIAL** = some of the claim verified; **BLOCKED** = could not be performed here, with reason.

### 1.1 WebGL and reduced motion

| # | Check | Result | Evidence |
|---|---|---|---|
| W1 | WebGL genuinely unavailable: browser launched with `--disable-webgl --disable-3d-apis --disable-webgl2`; probe confirms no `webgl`/`webgl2` context | PASS (environment confirmed) | Probe returned `webgl:false, webgl2:false` |
| W2 | 3D view shows the fallback notice, renders no canvas | PASS | "3D view needs WebGL…" notice present, 0 canvases, 0 page errors |
| W3 | 2D plot and playback still available with WebGL off | PARTIAL | Playback code is 2D and separate from 3D; the 2D plot was not re-measured in the no-WebGL session |
| R1 | `prefers-reduced-motion: reduce` honoured (emulated) | PASS (signal) | `matchMedia` returns true; hint reads "Auto-rotation is off because reduced motion is on." |
| R2 | Auto-rotation actually stopped (not only announced) | PARTIAL | Code sets `autoRotate={!reducedMotion}` and `frameloop="demand"`; not measured frame-by-frame |
| R3 | Animations degrade without motion | PARTIAL | Scene uses demand rendering under reduce; no visual diff captured |

Not performed: 3D keyboard interaction (OrbitControls) was not tested; the 3D view has no keyboard-only path, see §4.

### 1.2 Sinhala and Tamil review

| # | Check | Result |
|---|---|---|
| L1 | All 19 `nx*` keys present in SI and TA; no missing or untranslated key | PASS (scripted: `nxcheck`, 0 problems) |
| L2 | Placeholders (`{{…}}`) identical to English in every key | PASS (scripted) |
| L3 | Numerical equivalence in rendered output (5 live items in this scenario, EN vs SI vs TA) | PASS: 0 number mismatches |
| L4 | Scientific terminology correct | **FAIL** — Sinhala uses `ගමනාගමනය` (traffic/transit) for momentum in 4 keys (§3) |
| L5 | Grammar and consistency | PARTIAL (one inconsistent term for "fork" in SI and TA, §3) |
| L6 | Native-speaker sign-off | BLOCKED — this review is a reviewer's reading, not a native speaker |

### 1.3 Lighthouse and performance

| # | Check | Result |
|---|---|---|
| P1 | Lighthouse runs on production build (`vite preview`, port 4020) | PASS |
| P2 | Performance score, valid | PARTIAL — Speed Index could not be measured (see §2) |
| P3 | Mobile FCP/LCP/TBT/CLS measured | PASS |
| P4 | Lab bundle size | PASS: 19.5 KB gzip, lazy |
| P5 | Tablet responsiveness | PARTIAL — no 768 px Lighthouse run; layout checked at 768 px with zero overflow |
| P6 | Physical device testing | **BLOCKED** — none available; no device claims are made |

### 1.4 Accessibility

| # | Check | Result |
|---|---|---|
| A1 | Keyboard: Tab order on the lab, focus indicator on each stop | PASS: 44 stops, all visible focus indicator |
| A2 | Escape closes command palette and mobile drawer | PASS |
| A3 | Focus returns to the trigger after dialog close | BLOCKED — not measured |
| A4 | Labels: form controls on the lab | PASS (axe) |
| A5 | Label-in-name (WCAG 2.5.3) | **FAIL** — serious (§2) |
| A6 | Colour contrast, lab NOVA verdict chip (light theme) | **FAIL** — serious: 2.46:1 (§2) |
| A7 | Command palette ARIA structure | **FAIL** — critical (§2) |
| A8 | Contrast in dark theme | BLOCKED — not measured |
| A9 | Screen-reader run (NVDA/VoiceOver) | BLOCKED — no screen reader in sandbox |
| A10 | 3D interaction, keyboard and non-visual alternative | **FAIL (by design gap)** — 3D is pointer-only; the 2D plot and text diagnostics are the non-visual alternative. Not tested with a screen reader |

### 1.5 Passport output tampering

| # | Check | Result | Evidence |
|---|---|---|---|
| T1 | Unit tests U–Y (round trip, input tamper, output-checksum tamper, schema, reader) | PASS, 25/25 | `test-reality-lab.mjs` |
| T2 | Input data tamper detected in browser | PASS | "inputs … changed since the passport was made" |
| T3 | Recorded checksum tamper detected | PASS (unit W) | W sets `outputs.outputChecksumSha256` |
| T4 | **Recorded output data tamper detected** (e.g. `outputs.summary.maxEnergyRelativeDrift` edited, inputs intact) | **FAIL** | Browser: file `passport-out-tampered.json` loaded and reported "Reproduced: inputs and outputs match … exactly." |

Root cause (read from `reproducePassport`): the check recomputes outputs from the inputs and compares only with the stored `outputChecksumSha256`. The stored output *data* (`summary`, `finalState`, `comparison`) is never checked against that checksum, so editing it is invisible. Unit test W does not cover this; it changes the checksum field, not the data. The earlier claim that output tampering is caught was therefore only partly true.

### 1.6 Final verification (current tree vs base `8f9c9d7`)

| Check | Base `8f9c9d7` | Current | Verdict |
|---|---|---|---|
| `tsc --noEmit` | pass | pass | no regression |
| `vite build` | not re-run on base | pass | — |
| `test-workspace-shell` | 13/13 | 13/13 | no regression |
| `test-workspace-modules` | 10/10 | 12/12 (+2 new nav tests) | no regression |
| `test-workspace-dom` | **timeout (rc 124)** | 5/5 | pre-existing hang, fixed by `lazyWithRetry.ts` |
| `test-phase7-experience` | 11/11 | 11/11 | no regression |
| `test-phase6-production-readiness` | 9/9 | 9/9 | no regression |
| `test-phase4-2-remediation` | 6/6 | 6/6 | no regression |
| `test-reality-lab` | not present | 25/25 | new |
| `test-reality-fork` | not present | 45/45 | new |
| `test-hygiene` | 6/6 | 6/6 | no regression |
| `test-docs-links` | fails (2 files) | fails (same 2 files) | **pre-existing**; my 2 new reports now linked, no new failure |

Pre-existing `test-docs-links` failures (base and current): `docs/reports/COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md`, `docs/reports/COSMORA_PERFORMANCE_DIAGNOSIS.md` — not linked from `docs/README.md`. Not changed in this closure.

Not run: the full `npm test` chain (roughly 150 suites); only the suites above were run. Lint is `tsc --noEmit`.

## 2. Lighthouse and accessibility findings

### 2.1 Lighthouse (sandbox Chromium, production build, simulated throttling)

Speed Index was skipped in every run: this sandbox's Chromium produces no screenshots, so the audit errors. Lighthouse scores an errored audit as 0; the first run scored performance 0 for that reason. Performance numbers below are therefore **partial** (Lighthouse renormalises the remaining weights).

| Page | Preset | Perf* | A11y | Best Practices | SEO | FCP | LCP | TBT | CLS | TTI |
|---|---|---|---|---|---|---|---|---|---|---|
| `/reality-lab` | mobile | 81 | 100 | 96 | 91 | 3.5 s | 3.8 s | 0 ms | 0 | 3.8 s |
| `/reality-lab` | desktop | 99 | 100 | 100 | 91 | 0.7 s | 0.8 s | 0 ms | 0 | 0.8 s |
| `/projects` | mobile | 85 | 100 | 96 | 91 | 3.2 s | 3.3 s | 0 ms | 0 | 3.3 s |

\* Performance without Speed Index. Sandbox server benchmark index 2180; these are not device numbers.

The accessibility score of 100 is misleading: Lighthouse gives the failing `label-content-name-mismatch` audit zero weight, so the category still shows 100. axe (below) reports it as serious.

Mobile LCP of 3.8 s is the main performance concern. Not investigated further in this closure.

### 2.2 axe-core accessibility (WCAG 2.0/2.1 A and AA, best-practice)

| ID | Severity | Where | Finding | Owner |
|---|---|---|---|---|
| A-1 | **Serious** | Every page: header logo link (`aria-label="COSMORA — Home"`), language button (visible "EN", name "Language: English"), mobile menu buttons (`.nova-btn--ghost`) | Accessible name does not contain the visible text (WCAG 2.5.3). Voice-control users cannot target them by the label they see | Workspace shell (not Phase 11) |
| A-2 | **Serious** | Reality Lab, after a run, light theme: NOVA verdict chip "Checks pass" | Text `#32bb7a` on `#ffffff` = **2.46:1**, 10 px regular. Required: 4.5:1. Chip is `nova-chip--ok` in `RealityLabSurface` | **Phase 11** |
| A-3 | **Critical** | Command palette (`#nova-command-list`) | `aria-required-parent` (38 nodes: options outside a listbox), `aria-required-children` (listbox missing required children), `listitem` outside a list (4). Screen readers will not announce results correctly | Workspace shell (not Phase 11); not checked against base |

Not checked: dark theme contrast (A8), focus return after dialogs (A3), screen-reader output (A9).

Pages axe-checked: `/reality-lab` (initial, after run, 3D), `/projects` at 1280 and 390 px, command palette, mobile drawer.

## 3. Sinhala and Tamil review (proposed corrections, NOT applied)

Scope: all 19 `nx*` NOVA explanation keys in SI and TA, read against the English source. Method: scripted key/placeholder/untranslated checks and a rendered comparison of the five items shown in this scenario, plus a reviewer's reading of terminology. **This is not a native-speaker review.** Each correction below needs a native speaker before it is applied.

### 3.1 Corrections

| # | Lang | Key(s) | Current | Proposed | Reason | Severity |
|---|---|---|---|---|---|---|
| S-1 | SI | `nxMomentumOk`, `nxMomentumDrift` | මුළු **ගමනාගමනය** | මුළු **ගම්‍යතාව** | `ගමනාගමනය` means traffic/transit. Momentum is `ගම්‍යතාව` | High (wrong physics term) |
| S-2 | SI | `nxAngularOk`, `nxAngularDrift` | කෝණික **ගමනාගමනය** | කෝණික **ගම්‍යතාව** | Same as S-1 | High |
| S-3 | SI | `nxNetMomentumAdded` | ශුද්ධ **ගමනාගමනය** | ශුද්ධ **ගම්‍යතාව** | Same as S-1 | High |
| S-4 | SI | `nxBaselineOnly`, `nxDivergence` context | "විකල්ප මැවන්න" for "create a fork" | fixed Sinhala term for *fork*, used everywhere | "විකල්ප" means "alternatives"; the fork is a branch of the scenario tree | Medium (consistency) |
| S-5 | SI | `nxCloseApproach` | ළඟ යාම කුඩා දෝෂ විශාල කළ හැක | ළං වීම කුඩා දෝෂ විශාල කළ හැක | "ළඟ යාම" is awkward for a close encounter; "ළං වීම" is the usual phrase | Low |
| S-6 | SI | `nxCircularLimitation` | JPL එෆෙමෙරිසියක් | JPL ephemeris (Latin) with Sinhala gloss | Transliterated proper term; keep the source name visible | Low |
| T-1 | TA | `nxBaselineOnly` | ஒரு **கிளையை** உருவாக்கவும் | Same term as S-4 for *fork* | "கிளை" (branch) is reasonable, but must match the chosen term across the lab | Medium (consistency) |

### 3.2 Confirmed correct (no change proposed)

- Tamil momentum (`உந்தம்`) in `nxMomentumOk`, `nxAngularOk`, `nxMomentumDrift`, `nxNetMomentumAdded`.
- Tamil `nxEnergyOk`, `nxVerdictPass`, `nxVerdictAttention`.
- Sinhala `nxCircularLimitation` semi-major-axis term (`අර්ධ-ප්‍රධාන අක්ෂ`).
- All placeholders preserved in both languages.

### 3.3 Coverage gap (not a translation error)

Only the NOVA explanations are translated. The lab's surrounding interface — "Build lab", "Compute run", "Create fork from", "Export passport", the diagnostics table headings and the 3D notice — is hard-coded English. A Sinhala or Tamil reader sees English controls around translated explanations. This is recorded as a limitation, not a Phase 11 translation defect.

## 4. Remaining risks and limitations

| # | Risk | Severity | Status |
|---|---|---|---|
| R-1 | Passport output data can be edited without detection (§1.5 T4) | **High** for provenance claims | Open; fix needed in `reproducePassport` (compare stored output payload with its checksum, not only the checksum field). Not applied; needs approval |
| R-2 | NOVA verdict chip contrast 2.46:1 (A-2) | Serious | Open |
| R-3 | Command palette ARIA structure (A-3) | Critical for screen-reader users | Open; workspace shell, not Phase 11 |
| R-4 | Label-in-name failures on header and language control (A-1) | Serious | Open; workspace shell |
| R-5 | SI momentum term wrong in four keys (S-1–S-3) | High (scientific wording) | Open; needs native review |
| R-6 | SI/TA review is not by a native speaker | Medium | Open |
| R-7 | Lab UI is English-only outside NOVA explanations | Medium for SI/TA users | Known limitation |
| R-8 | 3D view is pointer-only, no keyboard path | Medium | Known limitation; 2D plot and diagnostics are the alternative |
| R-9 | Performance measured only in sandbox, Speed Index missing, no device testing | Medium | Known limitation |
| R-10 | Mobile LCP 3.8 s on lab (sandbox throttling) | Medium | Open, not investigated |
| R-11 | `lazyWithRetry.ts` change is outside Phase 11 feature code | Medium (review scope) | Must be reviewed with the Phase 11 commit; it fixes the lazy-route hang that blocked all surfaces |
| R-12 | Dark-theme contrast, focus return after dialogs, screen-reader output not tested | Medium | Not performed |
| R-13 | `test-docs-links` fails on two pre-existing P0 reports | Low | Pre-existing; not changed |
| R-14 | Full `npm test` chain not run | Medium | Only the suites in §1.6 were run |

## 5. Test artifacts (sandbox, not in repo)

- Browser scripts: `/tmp/pw/` (`webgl.mjs`, `lh.mjs`, `axe.mjs`, `contrast.mjs`, `tamper-out.mjs`, `numeq.mjs`, `nxcheck.mjs`, `checks.mjs`). Outside the repo; will be lost on sandbox restore.
- Screenshots: `/tmp/qa/shots/3d-nowebgl.png`, `/tmp/qa/shots/3d-reduce.png`.
- Passport files: `/tmp/qa/passport-out-good.json`, `/tmp/qa/passport-out-tampered.json`.

## 6. Git state at closure

- Branch: `arena/a0cc156d-asa-asan`
- HEAD: `8f9c9d70403088264666921c286ea225a25531c9` (no commits made in this closure)
- Working tree: 13 modified tracked files, 9 untracked paths (Phase 11 reports and sources, new tests, `src/lib/realityFork/`, `src/workspace/reality/`)
- Changes made in this closure: `docs/README.md` (two index links for the Phase 11 reports) and this report. Nothing else.
- No commit, push, merge, deployment, production database change, paid service, or Phase 12 work.

## 7. Verdict and sign-off prerequisites

Phase 11 functional work (11.3–11.8) is implemented and passes its automated suites. The WebGL-unavailable fallback and reduced-motion signal were verified in the browser.

Phase 11 is **not ready for sign-off**. Before sign-off:

1. Decide on R-1 (passport output tamper). Proposed fix: verify the stored output payload against its checksum, and add a browser test for it.
2. Fix A-2 (chip contrast). Proposed: darken the green on the light theme to at least 4.5:1, or add a dark-text variant.
3. Approve or reject the SI/TA corrections in §3.1, and get a native-speaker review.
4. Decide scope for A-1 and A-3 (workspace shell accessibility).
5. Run the dark-theme, focus-return and screen-reader checks (R-12).

---

## Addendum — Phase 11.11 remediation status

Full details: `docs/reports/COSMORA_V3_PHASE_11_11_REMEDIATION_REPORT.md`. Phase 11 remains **not signed off**.

| Earlier item | Status after 11.11 |
|---|---|
| A-2 / R-2 NOVA "Checks pass" chip contrast 2.46:1 (light) | **Fixed**: `.nova-chip--ok` uses `--color-ws-success` (5.37:1). Regression test `C-chip`. Glass chips on gradients still unmeasured. |
| Passport output tampering (not verified by `reproducePassport`) | **Fixed** for summary and final state (`output-payload-mismatch`). `comparison` still unverified (**open**). |
| R-5 / S-1–S-3 SI momentum term | **Fixed** (ගම්‍යතාව). Native review **still required**. |
| S-4, S-5, S-6, T-1 | **Fixed** (wording); native review required. |
| A3 focus return, A9 screen-reader output, A8 dark-theme contrast | Focus return and Escape **verified**; screen-reader output **not tested**; dark theme measured by axe (0 violations), gradient surfaces unmeasured. |
| Command palette ARIA | **Fixed**. |
| 3D keyboard access | **Fixed** (rotate/reset buttons, text positions). |
| Lab English-only controls (scope in 11.11 report §4.3) | **Open**; minimum scope listed in the remediation report. |
| Mobile Reality Lab LCP 3.8 s | Cause investigated; **no measured fix**; partial Lighthouse only (Speed Index skipped). |
| Pre-existing suite failures (`test-workspace-search`, `test-workspace-settings`, `test-docs-links`) | Reproduced identically at base commit; **not** introduced by this work. |

## Addendum — Phase 11.12 (2026-11-30)

Full details: [`COSMORA_V3_PHASE_11_12_FINAL_QA_REPORT.md`](COSMORA_V3_PHASE_11_12_FINAL_QA_REPORT.md).

- **Passport comparison (P0):** schema v2 stores the root settings and divergence threshold. The stored comparison is recomputed and verified; modified values are caught. Legacy v1 passports import unchanged and remain `unverified`; edits to a v1 comparison are not detected. Tests: `test:reality-fork` 62/62 (P1–P13).
- **Accessibility:** axe, six states, zero violations; contrast sweep (8 routes, light and dark) zero violations. Gradient text and gradient chips are not resolved. Screen-reader testing was **not performed**. Keyboard activation of the 3D rotate and reset buttons is not verified.
- **Sinhala and Tamil:** two English fallbacks translated and marked for native review. Lab controls remain English. Native review **not performed**.
- **Test chain:** `npm test` was run script by script, 55 of 62 pass. The 7 failures also fail on the base commit and are classified in §15 of the 11.12 report.
- **Sign-off:** not ready for release sign-off (see §17 of the 11.12 report).

## 8. Phase 11.13 closure addendum

Full detail: `COSMORA_V3_PHASE_11_13_FINAL_CLOSURE_REPORT.md`.

- **Contrast:** the primary gradient button failed AA (about 4.1:1 dark, 4.46–4.52:1 light) and its dark-theme hover failed (3.88:1). Fixed in `workspace.css`: gradient top stop 88% → 95% accent, hover mix toward black. Now 4.52–5.01:1 default and 6.19–6.81:1 hover. The disabled "Export passport" button (2.26:1 light) is exempt under WCAG 1.4.3.
- **Keyboard:** the 3D controls were verified with real key presses. The canvas is not keyboard-operable beyond the buttons.
- **Announcements:** success messages for fork, run and compare are now announced via a polite live region. Screen-reader testing was not performed.
- **Build:** `vite build` and `tsc` pass. `npm run build` was not run because it would overwrite the protected `api/index.js`, which already has an unexplained working-tree diff.
- **Recommendation: B — PHASE 11 CONDITIONALLY APPROVED — MANUAL VERIFICATION REQUIRED.**
