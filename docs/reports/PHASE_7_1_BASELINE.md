# COSMORA — Phase 7.1 Remediation Baseline

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan` *(continued on the active working branch per session branch-tracking discipline; no separate branch created so all work stays bound to this session without disturbing history or uncommitted `dev-dist/`)*
- **Baseline Commit (HEAD):** `384996a` (`384996afcd140987b6c4a72a47a1434bc166996a`) — `docs(qa): add Phase 7 independent QA report`
- **Prior Phase 7 Implementation Commit:** `1bc1051` (`1bc10517b954c52f71c34b31d267ebfdfc83744e`)
- **Working Tree Before Phase 7.1 Edits:** Clean tracked tree + untouched untracked `dev-dist/` (`Nov 27 10:26`)
- **Inbound Independent QA Verdict:** `CONDITIONAL PASS` (`docs/reports/PHASE_7_INDEPENDENT_QA.md`)

---

## 1. Authorized Remediation Scope

| Finding ID | Severity | Affected Files | Pre-Remediation Defect Summary |
| :--- | :---: | :--- | :--- |
| **`QA7-1`** | MEDIUM | `src/workspace/chat/ChatSurface.tsx` | Opening a saved thread immediately populates `.sr-only` polite status with `"NOVA replied..."` for prior history, and historical `row.is_error` bubbles mount with `role="alert"`. |
| **`QA7-2`** | LOW | `src/components/earth/LocationComparison.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts` | Coordinate validation error `inputErr` is hardcoded in English; `customLat`/`customLon` lack `aria-invalid` and `aria-describedby`. Pre-existing `HIST-5`: blank inputs coerce via `Number("") === 0`. |
| **`QA7-3`** | LOW | `src/features/hypothesis-forge/ForgeSurface.tsx` | `readForgeDraft()` restores arbitrary lengths from `sessionStorage['cosmora.forge.draft']` without enforcing the textarea's `maxLength={1200}` bound (reproduced at 50,000 chars). |
| **`QA7-4`** | LOW | `src/app/router.tsx`, `src/workspace/chat/ChatSurface.tsx` | Navigating `/chat/:id` -> `/forge` drops `route.id`; clicking Back to Chat (`exitForge()`) always returns to `/chat` instead of restoring `/chat/:id`. |
| **`QA7-5`** | LOW | `src/app/AppShell.tsx` | Workspace root `document.title` is hardcoded English `'COSMORA — AI workspace'` on `/workspace` in Sinhala and Tamil sessions. |
| **`QA7-6`** | LOW | `src/ui/ChartFrame.tsx`, `src/components/earth/TrendDetective.tsx`, `src/components/earth/MultiSourceResearchHub.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts` | `ChartFrame` falls back to hardcoded English `'Chart'` when `title` and `eyebrow` are omitted — affecting 6 Earth Lab call sites (`TrendDetective.tsx:831,1013,1314,1427,2145`; `MultiSourceResearchHub.tsx:996`). |
| **`QA7-P1`** | INFO (Advisory) | `src/features/hypothesis-forge/ForgeSurface.tsx`, `src/workspace/chat/ChatSurface.tsx` | Redundant explicit `aria-live="assertive"` on `role="alert"` and `aria-live="polite"` on `role="status"` may trigger double announcements in some screen readers (e.g., VoiceOver). |
| **`QA7-P2`** | INFO (Advisory) | `server.ts` (`line 165`) | Unimplemented `/api/gemini-live-token` remains listed in `CACHEABLE_GET` (`public, max-age=60`), conflicting with Workbox `NetworkOnly` (`QA6-2`). |

---

## 2. Pre-Remediation Guardrail Baseline (Verified on `1bc1051` / `384996a`)

- **TypeScript (`npm run lint`):** PASS (`0` errors)
- **Automated Regression Suite (`npm test`):** `54/54` stages PASS (`test:phase7` `11/11`, `test:phase6` `9/9`)
- **Production Build & PWA (`npm run build`, `check:pwa`, `check:bundle`):** PASS (`160` precached entries, SW `13.0 kB`, `api/index.js` in sync)
- **Science & Explore Invariants (`verify:explore`, `verify:stats`, `check:diagnostics`, `audit:env`):** PASS (`15/15` destinations, `11/11` diagnostics, `49` env vars / `0` undocumented / `0` browser leaks)
- **i18n Parity Baseline:** `1,805` keys per locale (`en` / `si` / `ta`), `0` missing/extra/corrupt keys
- **Preserved Constraints:** No `git push`, no `git merge`, no deployment, no production DB mutation, no paid API credits, no Phase 8 scope, `dev-dist/` untouched, and all Phase 6 & Phase 7 reports (including `docs/reports/PHASE_7_INDEPENDENT_QA.md`) preserved unchanged.
