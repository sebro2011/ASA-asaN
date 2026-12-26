# Documentation index

Start here. Every document below is current unless it says otherwise; the two
older phase reports are kept for provenance and are marked at the top of the file.

## Start with these

| Document | What it answers |
| --- | --- |
| [`../README.md`](../README.md) | What the app is, how to run it |
| [`audits/MASTER_AUDIT_REPORT.md`](audits/MASTER_AUDIT_REPORT.md) | What is broken, what was fixed, what still needs a decision |
| [`audits/PHASE3_AUDIT_2026-11-18.md`](audits/PHASE3_AUDIT_2026-11-18.md) | 2026-11-18 pass: rate-limiter memory, eight science/provenance repairs, four stale PRs, live verification |
| [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) | What does not work, stated plainly |
| [`COSMORA_ROADMAP.md`](COSMORA_ROADMAP.md) | Audit of the current platform, the defects found, and the phased plan for the COSMORA redesign |
| [`TEST_RESULTS.md`](TEST_RESULTS.md) | What was actually run, and what it proves |
| [`API_STATUS_REPORT.md`](API_STATUS_REPORT.md) | Every route: source, cache, failure mode, live status |
| [`API_KEYS.md`](API_KEYS.md) | Every API key and token in one place: exact variable name, service, scope, required or optional, and where to get it (names only — never values) |
| [CosmoVision media credits](SCIENCE_MEDIA.md) | NASA source clips, creators and edits |
| [`DEVELOPMENT_CHANGELOG.md`](DEVELOPMENT_CHANGELOG.md) | Dated changes with their verification |

## COSMORA V3 (in progress)

| Document | Contents |
| --- | --- |
| [`reports/COSMORA_V3_PHASE_0_BASELINE_AUDIT.md`](reports/COSMORA_V3_PHASE_0_BASELINE_AUDIT.md) | Git state, architecture, routes, baseline test results on the untouched base commit |
| [`reports/COSMORA_V3_PRIOR_ART_AND_NOVELTY_REPORT.md`](reports/COSMORA_V3_PRIOR_ART_AND_NOVELTY_REPORT.md) | Verified prior art (REBOUND, NASA SPICE, OpenSpace, NASA Eyes, JPL fair use), what is and is not claimed, what is not yet investigated |
| [`reports/COSMORA_V3_ARCHITECTURE.md`](reports/COSMORA_V3_ARCHITECTURE.md) | Reality-Fork engine design, scenario lifecycle, experiment passport model, verification design; built vs planned |
| [`reports/COSMORA_V3_FINAL_ENGINEERING_REPORT.md`](reports/COSMORA_V3_FINAL_ENGINEERING_REPORT.md) | What this milestone delivered, what was tested, measured results, known issues and incomplete work |
| [`reports/COSMORA_V3_PHASE_11_1_SCIENCE_REVIEW.md`](reports/COSMORA_V3_PHASE_11_1_SCIENCE_REVIEW.md) | JPL check of Reality-Fork constants; Mars and Jupiter semi-major axes, Jupiter and Mars GM and Mercury radius corrected |
| [`reports/COSMORA_V3_PHASE_11_2_SECURITY_REVIEW.md`](reports/COSMORA_V3_PHASE_11_2_SECURITY_REVIEW.md) | NASA key classification (secret), where it is read, client-bundle verification, findings |
| [`reports/COSMORA_V3_PHASE_11_IMPLEMENTATION_REPORT.md`](reports/COSMORA_V3_PHASE_11_IMPLEMENTATION_REPORT.md) | Phase 11 implementation: baseline selector, fork/passport logic, engine-driven 3D, seven-section navigation, lazy-route fix |
| [`reports/COSMORA_V3_PHASE_11_FINAL_QA.md`](reports/COSMORA_V3_PHASE_11_FINAL_QA.md) | Phase 11 final QA: WebGL/reduced-motion, Lighthouse and accessibility findings, SI/TA review, passport tamper results, open risks |
| [`reports/COSMORA_V3_PHASE_11_11_REMEDIATION_REPORT.md`](reports/COSMORA_V3_PHASE_11_11_REMEDIATION_REPORT.md) | Phase 11.11 remediation of the Phase 11 QA findings |
| [`reports/COSMORA_V3_PHASE_11_12_FINAL_QA_REPORT.md`](reports/COSMORA_V3_PHASE_11_12_FINAL_QA_REPORT.md) | Phase 11.12 final integrity, accessibility and release-readiness QA: passport comparison schema v2, test classification, SI/TA, sign-off recommendation |
| [`reports/COSMORA_V3_PHASE_11_13_FINAL_CLOSURE_REPORT.md`](reports/COSMORA_V3_PHASE_11_13_FINAL_CLOSURE_REPORT.md) | Phase 11.13 final closure QA: primary-button contrast fix, keyboard and announcement checks, screen-reader status, build protected-file issue, recommendation B

## Architecture and operations

| Document | Contents |
| --- | --- |
| [`TECHNICAL_ARCHITECTURE.md`](TECHNICAL_ARCHITECTURE.md) | System architecture |
| [`NOVA_INSTALLATION_GUIDE.md`](NOVA_INSTALLATION_GUIDE.md) | Environment setup, variable **names** only |
| [`NOVA_LOCAL_RUNTIME_GUIDE.md`](NOVA_LOCAL_RUNTIME_GUIDE.md) | Running the local engine |
| [`BRAND_ASSETS.md`](BRAND_ASSETS.md) | Icons, social preview, asset pipeline |
| [`audits/COSMORA_GUARDIAN.md`](audits/COSMORA_GUARDIAN.md) | Guardian: storage, breakers, rate limits, monitoring |
| [`audits/COSMORA_GUARDIAN_TEST_RESULTS.md`](audits/COSMORA_GUARDIAN_TEST_RESULTS.md) | Guardian verification |
| [`reports/PHASE_4_BASELINE.md`](reports/PHASE_4_BASELINE.md) | Phase 4 preflight & baseline bundle/test snapshot |
| [`reports/PHASE_4_WEBGL_AUDIT.md`](reports/PHASE_4_WEBGL_AUDIT.md) | Phase 4 evidence-based WebGL, 3D rendering & lifecycle audit |
| [`reports/PHASE_4_FINAL_REPORT.md`](reports/PHASE_4_FINAL_REPORT.md) | Phase 4 optimization report, measured deltas & verification |
| [`reports/PHASE_4_1_REAL_DEVICE_QA.md`](reports/PHASE_4_1_REAL_DEVICE_QA.md) | Phase 4.1 read-only real-device & QA audit findings (`QA-1`–`QA-6`) |
| [`reports/PHASE_4_2_FINAL_REPORT.md`](reports/PHASE_4_2_FINAL_REPORT.md) | Phase 4.2 critical performance, WebGL & AR remediation report |
| [`reports/PHASE_5_BASELINE.md`](reports/PHASE_5_BASELINE.md) | Phase 5 preflight baseline snapshot (`c939dff`) & sandbox boundaries |
| [`reports/PHASE_5_INTEGRATION_AUDIT.md`](reports/PHASE_5_INTEGRATION_AUDIT.md) | Phase 5 end-to-end integration, API, NOVA AI, Community, AR/3D, Mobile/A11y & i18n audit |
| [`reports/PHASE_5_EARTH_LAB_AUDIT.md`](reports/PHASE_5_EARTH_LAB_AUDIT.md) | Phase 5 Earth Intelligence Lab scientific math, POWER/GIBS & reliability audit |
| [`reports/PHASE_5_SECURITY_AUDIT.md`](reports/PHASE_5_SECURITY_AUDIT.md) | Phase 5 security headers, CORS, secrets, XSS/SSRF, auth & Supabase RLS audit |
| [`reports/PHASE_5_FINAL_REPORT.md`](reports/PHASE_5_FINAL_REPORT.md) | Phase 5 final integration, reliability & security verification report |
| [`reports/PHASE_5_INDEPENDENT_QA.md`](reports/PHASE_5_INDEPENDENT_QA.md) | Independent QA re-verification of Phase 5 (`7ab5954`) — PASS gate verdict |
| [`reports/PHASE_6_BASELINE.md`](reports/PHASE_6_BASELINE.md) | Phase 6 preflight baseline (`7ab5954`) & evidence-backed gap register |
| [`reports/PHASE_6_OBSERVABILITY_REPORT.md`](reports/PHASE_6_OBSERVABILITY_REPORT.md) | Phase 6 structured logging, correlation IDs, redaction & diagnostics report |
| [`reports/PHASE_6_RELIABILITY_REPORT.md`](reports/PHASE_6_RELIABILITY_REPORT.md) | Phase 6 error boundaries, bounded retries, deduplication & freshness report |
| [`reports/PHASE_6_PWA_REPORT.md`](reports/PHASE_6_PWA_REPORT.md) | Phase 6 PWA cache lifecycle, private route exclusion & update guard report |
| [`reports/PHASE_6_SECURITY_REPORT.md`](reports/PHASE_6_SECURITY_REPORT.md) | Phase 6 deployment header parity, secret hygiene & dependency health report |
| [`reports/PHASE_6_FINAL_REPORT.md`](reports/PHASE_6_FINAL_REPORT.md) | Phase 6 final production readiness, observability & platform maturity report |
| [`reports/PHASE_6_INDEPENDENT_QA.md`](reports/PHASE_6_INDEPENDENT_QA.md) | Independent QA re-verification of Phase 6 (`4d26509`) — PASS gate verdict & 3 non-blocking findings |
| [`reports/PHASE_6_STAGING_SETUP_GUIDE.md`](reports/PHASE_6_STAGING_SETUP_GUIDE.md) | Controlled Vercel Preview & isolated non-production Supabase staging setup & verification guide |
| [`reports/PHASE_6_STAGING_VERIFICATION.md`](reports/PHASE_6_STAGING_VERIFICATION.md) | Stage 2 controlled staging verification report (local prod Express PASS; live staging BLOCKED) |
| [`reports/PHASE_7_BASELINE.md`](reports/PHASE_7_BASELINE.md) | Phase 7 pre-change Experience Excellence audit & finding register (`QA6-1`, `QA6-2`, `P7-1`–`P7-8`) |
| [`reports/PHASE_7_UX_REPORT.md`](reports/PHASE_7_UX_REPORT.md) | Phase 7 UX, navigation, `/forge` deep-link, NOVA chat & Liquid Glass consistency report |
| [`reports/PHASE_7_SCIENCE_UX_REPORT.md`](reports/PHASE_7_SCIENCE_UX_REPORT.md) | Phase 7 scientific discovery, Earth Intelligence Lab & Hypothesis Forge UX report |
| [`reports/PHASE_7_ACCESSIBILITY_REPORT.md`](reports/PHASE_7_ACCESSIBILITY_REPORT.md) | Phase 7 accessibility improvements, automated checks & unmeasured manual scope |
| [`reports/PHASE_7_I18N_REPORT.md`](reports/PHASE_7_I18N_REPORT.md) | Phase 7 trilingual (`en`/`si`/`ta`) key parity & hardcoded English leak remediation report |
| [`reports/PHASE_7_FINAL_REPORT.md`](reports/PHASE_7_FINAL_REPORT.md) | Phase 7 final Experience Excellence verification report & guardrail summary |
| [`reports/PHASE_7_INDEPENDENT_QA.md`](reports/PHASE_7_INDEPENDENT_QA.md) | Independent adversarial QA audit of Phase 7 (`1bc1051`) — CONDITIONAL PASS verdict & 6 non-critical findings |
| [`reports/PHASE_7_1_BASELINE.md`](reports/PHASE_7_1_BASELINE.md) | Phase 7.1 targeted remediation baseline (`384996a`) and scope register |
| [`reports/PHASE_7_1_REMEDIATION_REPORT.md`](reports/PHASE_7_1_REMEDIATION_REPORT.md) | Phase 7.1 per-finding remediation report (`QA7-1`–`QA7-6`, `QA7-P1`, `QA7-P2`) |
| [`reports/PHASE_7_1_FINAL_REPORT.md`](reports/PHASE_7_1_FINAL_REPORT.md) | Phase 7.1 final verification summary, guardrail checks & Phase 8 readiness |
| [`reports/PHASE_7_2_QA_PLAN.md`](reports/PHASE_7_2_QA_PLAN.md) | Phase 7.2 real-world QA test plan, capability inventory & external runbook |
| [`reports/PHASE_7_2_REAL_WORLD_QA_REPORT.md`](reports/PHASE_7_2_REAL_WORLD_QA_REPORT.md) | Phase 7.2 evidence-based QA report (HTTP runtime, A2–A6 status matrix, `HIST-1`–`HIST-5`) |
| [`reports/PHASE_7_2_RELEASE_READINESS.md`](reports/PHASE_7_2_RELEASE_READINESS.md) | Phase 7.2 release readiness verdict, blocker register & sign-off prerequisites |
| [`reports/PHASE_8_ARCHITECTURE_REVIEW.md`](reports/PHASE_8_ARCHITECTURE_REVIEW.md) | Phase 8 13-domain architecture audit, tiered performance, NOVA AI, science & Liquid Glass strategy |
| [`reports/PHASE_8_MASTER_ROADMAP.md`](reports/PHASE_8_MASTER_ROADMAP.md) | Phase 8 master implementation roadmap (`8A`–`8H`) with scope, tests & rollback plans |
| [`reports/PHASE_8_RISK_REGISTER.md`](reports/PHASE_8_RISK_REGISTER.md) | Phase 8 risk register (`R8-01`–`R8-18`) with mitigations & contingencies |
| [`reports/PHASE_8_ACCEPTANCE_CRITERIA.md`](reports/PHASE_8_ACCEPTANCE_CRITERIA.md) | Phase 8 measurable acceptance criteria across all 10 quality dimensions |
| [`reports/PHASE_8_DEPENDENCY_MAP.md`](reports/PHASE_8_DEPENDENCY_MAP.md) | Phase 8 dependency DAG, critical path, module coupling matrix & PR slicing order |
| [`reports/PHASE_8A_IMPLEMENTATION_REPORT.md`](reports/PHASE_8A_IMPLEMENTATION_REPORT.md) | Phase 8A security edge CSP parity, `/explore/ar` camera policy, voice fallback & E2E foundation |
| [`reports/PHASE_8B_IMPLEMENTATION_REPORT.md`](reports/PHASE_8B_IMPLEMENTATION_REPORT.md) | Phase 8B single SW registration, draft-safe updates, offline banner & precache optimization (`4.16 MiB`) |
| [`reports/PHASE_8C_IMPLEMENTATION_REPORT.md`](reports/PHASE_8C_IMPLEMENTATION_REPORT.md) | Phase 8C accessibility, `HIST-1`–`HIST-4` closure, `ChartFrame` reflow & trilingual polish |
| [`reports/PHASE_8D_IMPLEMENTATION_REPORT.md`](reports/PHASE_8D_IMPLEMENTATION_REPORT.md) | Phase 8D lazy Forge splitting, CSS budget (`136.8 kB`), Three.js dedupe & adaptive FPS governor |
| [`reports/PHASE_8E_IMPLEMENTATION_REPORT.md`](reports/PHASE_8E_IMPLEMENTATION_REPORT.md) | Phase 8E grounded NOVA AI, cached-NASA UTC citations, strict Markdown URLs & VRAM advisories |
| [`reports/COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md`](reports/COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md) | P0 performance pass: JS bundle split and 3D lazy loading (P1–P3 not authorised) |
| [`reports/COSMORA_PERFORMANCE_DIAGNOSIS.md`](reports/COSMORA_PERFORMANCE_DIAGNOSIS.md) | Read-only root-cause investigation of website performance |

## NOVA

- [`NOVA_NEXUS_ARCHITECTURE.md`](NOVA_NEXUS_ARCHITECTURE.md) — engine, provider fabric, routing
- [`NOVA_API_REFERENCE.md`](NOVA_API_REFERENCE.md) — endpoints and request shapes
- [`NOVA_SECURITY_MODEL.md`](NOVA_SECURITY_MODEL.md) — keys, prompt handling, what is server-side
- [`NOVA_EVALUATION_FRAMEWORK.md`](NOVA_EVALUATION_FRAMEWORK.md) — how answers are judged
- [`NOVA_PHASE2_EVALUATION_PLAN.md`](NOVA_PHASE2_EVALUATION_PLAN.md) — Phase 2 gates, repository provenance audit, and local-model evaluation protocol
- [`NOVA_WORKSPACE_V5.md`](NOVA_WORKSPACE_V5.md) — workspace surfaces
- [`NOVA_MEMORY_SYSTEM.md`](NOVA_MEMORY_SYSTEM.md), [`NOVA_SKILL_EVOLUTION.md`](NOVA_SKILL_EVOLUTION.md), [`NOVA_RESEARCH_AND_NOVELTY.md`](NOVA_RESEARCH_AND_NOVELTY.md), [`NOVA_LIFE_TECHNICAL_SPEC.md`](NOVA_LIFE_TECHNICAL_SPEC.md)
- [`NOVA_DEVELOPMENT_REPORT.md`](NOVA_DEVELOPMENT_REPORT.md), [`NOVA_OPENROUTER.md`](NOVA_OPENROUTER.md)
- [`nova/AI_PROVIDER_DIAGNOSTICS.md`](nova/AI_PROVIDER_DIAGNOSTICS.md) — what `/api/nova/diagnostics` reports and what each `code` means
- [`nova/PROVIDER_RESILIENCE.md`](nova/PROVIDER_RESILIENCE.md) — the 502/504 repair: root causes, timeouts, retries, model discovery, `?chat=1` self-test
- [`nova/GEMINI_ACCESS_RUNBOOK.md`](nova/GEMINI_ACCESS_RUNBOOK.md) — **Sinhala**: the console steps for Gemini access (env pin, redeploy, probe, rollback)

### Hypothesis Forge (a NOVA sub-system, 10 documents)

Start at the specification, then follow the track you need:

| Document | Contents |
| --- | --- |
| [`NOVA_HYPOTHESIS_FORGE_SPECIFICATION.md`](NOVA_HYPOTHESIS_FORGE_SPECIFICATION.md) | Scope and contract |
| [`NOVA_HYPOTHESIS_FORGE_ARCHITECTURE.md`](NOVA_HYPOTHESIS_FORGE_ARCHITECTURE.md) | How it is built |
| [`NOVA_HYPOTHESIS_FORGE_DATA_SOURCES.md`](NOVA_HYPOTHESIS_FORGE_DATA_SOURCES.md) | Where evidence comes from |
| [`NOVA_HYPOTHESIS_FORGE_SCIENTIFIC_METHOD.md`](NOVA_HYPOTHESIS_FORGE_SCIENTIFIC_METHOD.md) | Method and its limits |
| [`NOVA_HYPOTHESIS_FORGE_RESEARCH_AND_NOVELTY.md`](NOVA_HYPOTHESIS_FORGE_RESEARCH_AND_NOVELTY.md) | Positioning |
| [`NOVA_HYPOTHESIS_FORGE_EVALUATION.md`](NOVA_EVALUATION_FRAMEWORK.md) | Evaluation |
| [`NOVA_HYPOTHESIS_FORGE_SECURITY_AND_PRIVACY.md`](NOVA_HYPOTHESIS_FORGE_SECURITY_AND_PRIVACY.md) | Security model |
| [`NOVA_HYPOTHESIS_FORGE_UI_UX.md`](NOVA_HYPOTHESIS_FORGE_UI_UX.md) | Surface design |
| [`NOVA_HYPOTHESIS_FORGE_TESTING_AND_VERIFICATION.md`](NOVA_HYPOTHESIS_FORGE_TESTING_AND_VERIFICATION.md) | Tests |
| [`NOVA_HYPOTHESIS_FORGE_IMPLEMENTATION_REPORT.md`](NOVA_HYPOTHESIS_FORGE_IMPLEMENTATION_REPORT.md) | What was built |
| [`NOVA_HYPOTHESIS_FORGE_LIMITATIONS_AND_ROADMAP.md`](NOVA_HYPOTHESIS_FORGE_LIMITATIONS_AND_ROADMAP.md) | Limits and next steps |

## Earth and science

- [`EARTH_INTELLIGENCE_LAB_UPGRADE.md`](EARTH_INTELLIGENCE_LAB_UPGRADE.md) — POWER pipeline, trends, methodology notes
- Earth Intelligence Lab package: [`earth-lab/README.md`](earth-lab/README.md) —
  [overview](earth-lab/00_OVERVIEW.md), [audit](earth-lab/01_AUDIT.md),
  [official brief](earth-lab/02_OFFICIAL_BRIEF.md),
  [statistical method](earth-lab/03_STATISTICAL_METHOD.md),
  [design and build plan](earth-lab/04_DESIGN_AND_BUILD_PLAN.md),
  [test plan](earth-lab/05_TEST_PLAN.md),
  [scientific correction report](earth-lab/06_SCIENTIFIC_CORRECTION_REPORT.md)
- [`UX_SIMPLIFICATION_AUDIT.md`](UX_SIMPLIFICATION_AUDIT.md) — the earlier UX pass
- [`nova/`](nova/) — the earlier NOVA phase-1 audit and design notes

## Features and recovery

- [`space-shorts.md`](space-shorts.md) — CosmoVision (`/cosmovision`; the pre-rename `/space-shorts` alias redirects here), including the cinematic player's controls and the two capabilities it does not offer
- Recovery notes, written during incident work and kept because they still
  describe how to diagnose a deployment:
  [`VERCEL_PRODUCTION_DIAGNOSTICS.md`](recovery/VERCEL_PRODUCTION_DIAGNOSTICS.md),
  [`BROWSER_TEST_CHECKLIST.md`](recovery/BROWSER_TEST_CHECKLIST.md) (a checklist —
  nothing in it has been executed here),
  [`DONKI_PLAN.md`](recovery/DONKI_PLAN.md),
  [`PLANETARY_DEFENSE_PLAN.md`](recovery/PLANETARY_DEFENSE_PLAN.md)

## Provenance only — not current guidance

These describe the tree as it was and were moved here from the repository root
(audit **m6**). Each carries a "Moved" notice:

- [`audits/PHASE1_AUDIT_REPORT.md`](audits/PHASE1_AUDIT_REPORT.md)
- [`audits/PHASE7_VALIDATION_REPORT.md`](audits/PHASE7_VALIDATION_REPORT.md)
- [`PHASE7_FINAL_REPORT.md`](PHASE7_FINAL_REPORT.md)

- [Community platform foundation progress (not release-ready)](community-platform-progress.md)

## COSMORA V4 · Beyond Exploration

- [Baseline audit and roadmap](v4/AUDIT.md)
- [Architecture and feature map](v4/ARCHITECTURE.md)
- [Scientific methods](v4/SCIENCE.md)
- [Security review](v4/SECURITY.md)
- [Performance measurements](v4/PERFORMANCE.md)
- [Validation and test results](v4/TESTS.md)
- [Deployment guide](v4/DEPLOYMENT.md)
- [V4 development report and known limitations](v4/REPORT.md)
