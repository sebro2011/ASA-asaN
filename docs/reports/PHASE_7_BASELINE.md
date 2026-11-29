# COSMORA — Phase 7 Baseline Experience Audit

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Baseline Commit:** `9e47114` (`9e471148044d00571642a0f67db9726848f21727`)
- **Authorization Mode:** Option 1 — Phase 7 Experience Excellence authorized locally (deferred live hosted staging verification, isolated non-production Supabase testing, live external API probes, and real-browser/device PWA testing remain explicitly documented as deferred/blocked).
- **Pre-change Workspace Status:** Clean working tree (`dev-dist/` preserved untouched), all 9 Phase 6 reports and `docs/reports/PHASE_6_STAGING_SETUP_GUIDE.md` intact, zero existing Phase 7 reports.

---

## 1. Executive Summary

Prior to Phase 7 modifications, COSMORA has a strong production engineering foundation from Phases 1–6:
- Dual-surface architecture cleanly separating the dark scientific Explorer (`/`, `/explore/*`, `/cosmovision`) from the NOVA Workspace (`/workspace`, `/chat`, `/news`, `/projects`, `/documents`, `/writing`, `/research`, `/code`, `/knowledge`, `/tasks`, `/intelligence`, `/guardian`, `/settings`, `/search`, `/profile`).
- Centralized Liquid Glass design tokens and surfaces (`lg-panel`, `lg-nav`, `lg-modal`, `lg-backdrop`, `lg-specular`, `GlassModal`) with ref-counted scroll locking (`useBodyScrollLock`) and keyboard focus trapping (`useFocusTrap`).
- Full trilingual translation parity across `en`, `si`, and `ta` (`1,786` keys per locale, zero missing keys across dictionary modules).
- Provenance-honest scientific UI (`DataStateBadge`, `SignalStrip`, `ChartFrame`, `ForgeSurface`, `EarthIntelligenceLab`) backed by 53 passing test stages.

However, a structured audit across all 9 Phase 7 domains identified **2 authorized non-blocking Phase 6 QA follow-ups (`QA6-1`, `QA6-2`)** and **8 concrete, evidence-backed experience defects (`P7-1` through `P7-8`)** affecting focus continuity, reduced-motion respect, screen-reader live announcements, Hypothesis Forge discoverability/deep-linking and draft safety, chart accessibility semantics, and hardcoded English strings leaking into Sinhala (`si`) and Tamil (`ta`) sessions.

---

## 2. Domain-by-Domain Baseline Audit

### A. Experience Architecture
- **Entry & Mental Model (`src/App.tsx`, `src/explore/ExploreApp.tsx`, `src/workspace/home/HomeSurface.tsx`):**
  - `/` renders `ExploreSurface` (`HomePage` + NASA science suite) while `/workspace` hosts NOVA Mission Control (`HomeSurface`).
  - Lazy route chunks use `<Suspense>` fallbacks in `src/App.tsx:66-182`.
  - **Gap (`P7-2`):** All 7 Suspense loading labels (`"Loading explore"`, `"Loading chat…"`, `"Loading search…"`, `"Loading space news…"`, `"Loading settings…"`, `"Loading profile…"`, `"Loading module…"`) are hardcoded English strings, and `SurfaceLoading` omits `aria-live="polite"`.
  - **Gap (`QA6-1`):** `src/ui/ErrorBoundary.tsx` displays `this.state.errorId` from `getDerivedStateFromError()`, while `componentDidCatch()` calls `recordClientError()` in `src/lib/observability.ts`, which mints a second distinct `err-*` correlation ID in the diagnostic ring buffer.

### B. Unified Navigation & Orientation
- **Explore Navigation (`src/explore/ExploreApp.tsx`, `src/ui/AppHeader.tsx`, `src/ui/MobileTabBar.tsx`, `src/ui/navigation.ts`):**
  - Desktop header (`AppHeader`), mobile tab bar (`MobileTabBar`), and sub-page breadcrumbs are well structured with `aria-current="page"`.
  - **Gap (`P7-1`):** `<main id="main-content">` (`src/explore/ExploreApp.tsx:385`) omits `tabIndex={-1}` and `outline-none` (requiring an ad-hoc `setAttribute('tabindex', '-1')` only inside `dismissWelcome()`), so skip-to-content fails prior to modal dismissal; furthermore, `handleTabSwitch()` (`src/explore/ExploreApp.tsx:148-162`) hardcodes `behavior: 'smooth'` ignoring `reducedMotion` from `useTheme()` and does not move focus into `#main-content` when switching destinations.
- **Workspace Navigation (`src/app/router.tsx`, `src/app/AppShell.tsx`, `src/app/TopBar.tsx`, `src/app/Sidebar.tsx`, `src/app/MobileBar.tsx`):**
  - `AppShell` handles `⌘K` / `/` command palette, `⌘\` sidebar toggle, and focus transfer to `<main id="nova-main" tabIndex={-1}>`.
  - **Gap (`P7-3`):** `src/app/TopBar.tsx:91` hardcodes `"Astronomy workspace"` in English on every desktop workspace view despite `wsHomeEyebrow` already existing in `en`, `si`, and `ta`. Additionally, `src/app/AppShell.tsx:105` checks `route.name === 'home'` (unreachable inside `AppShell`, where the workspace root is `route.name === 'workspace'`), and `titleFor()` (`src/app/AppShell.tsx:22`) returns `entry.labels.en` instead of the active locale label.
  - **Gap (`P7-4`):** Hypothesis Forge has no shareable route or URL state in `src/app/router.tsx` (only ephemeral local React state `mode` in `src/workspace/chat/ChatSurface.tsx:178`), so page refresh drops the user out of Forge mode back to empty Chat, and `HomeSurface.tsx:237-248` provides no quick-action entry card to launch Hypothesis Forge.

### C. Scientific Discovery Experience
- **Modules Audited:** `src/pages/home/SignalStrip.tsx`, `src/pages/home/Sparkline.tsx`, `src/components/ApodViewer.tsx`, `src/components/NASANewsExplorer.jsx`, `src/components/AsteroidRadar.jsx`, `src/components/MarsRoverExplorer.jsx`, `src/components/ISSTracker.jsx`, `src/components/MissionsAnalytics.tsx`.
- **Strengths:** Explicit provenance states (`live`, `cached`, `derived`, `static`, `unavailable`), per-tile retry in `SignalStrip`, unit annotations, and keyboard-trapped modals (`GlassModal`, `ApodViewer` lightbox).
- **Gap (`P7-8`):**
  - `src/pages/home/SignalStrip.tsx:96-108` renders failure sentences in plain `<p>` elements without `role="alert"`, and decorative tile icons lack `aria-hidden="true"`.
  - `src/components/MissionsAnalytics.tsx:550, 664, 760` mounts three Recharts `ResponsiveContainer` visualizations without accessible `role="img"` + descriptive `aria-label` wrappers summarizing each chart's metric and units.
  - `src/pages/home/Sparkline.tsx:113, 215` hardcodes English `"Not enough complete years to plot a series"` and `"data table"` (even though `hfDataTable` already exists across `en`/`si`/`ta`).

### D. Earth Intelligence Lab
- **Modules Audited:** `src/components/EarthIntelligenceLab.jsx`, `src/components/earth/TrendDetective.tsx`, `src/components/earth/LocationComparison.tsx`, `src/ui/ChartFrame.tsx`.
- **Strengths:** Strict NASA POWER provenance labeling, explicit statistical disclaimers (ordinary least squares, correlation vs. causation, incomplete-year exclusion), accessible tabular fallbacks, and clean dual-axis chart contracts (`scripts/test-chart-contracts.mjs`).
- **Gap (`P7-5`):**
  - `src/ui/ChartFrame.tsx:111-125`: Recharts plot area lacks an accessible `role="img"` + descriptive `aria-label` wrapper (combining title, axis units, and active series), and `"data table"` is hardcoded English instead of using localized `hfDataTable`.
  - `src/components/earth/TrendDetective.tsx:641`: Climate analysis subtab `div[role="tablist"]` hardcodes `aria-label="Climate analysis views"`, and decorative tab icons omit `aria-hidden="true"`.
  - `src/components/earth/LocationComparison.tsx:375-420`: Custom coordinate controls hardcode English `"Add"`, `"Label"`, `"Lat"`, `"Lon"`, `"Custom location label"`, `"Custom latitude"`, `"Custom longitude"`, and `"Add custom coordinates"`; coordinate validation error `<p>{inputErr}</p>` lacks `role="alert"`.

### E. Hypothesis Forge
- **Modules Audited:** `src/features/hypothesis-forge/ForgeSurface.tsx`, `src/features/hypothesis-forge/ForgeCharts.tsx`, `src/workspace/chat/ChatSurface.tsx`.
- **Strengths:** Clear separation of user question, hypotheses/claims, retrieved evidence, confidence scores, methodology caveats, and live/local evidence disclosure.
- **Gaps (`P7-4`, `P7-6`):**
  - No deep-linkable URL (`/forge`) or Workspace Home launch card (`P7-4`).
  - `src/features/hypothesis-forge/ForgeSurface.tsx:251`: Research question draft lives solely in volatile React state (`useState('')`), losing the user's question on accidental refresh or tab reload.
  - `src/features/hypothesis-forge/ForgeSurface.tsx:582-594`: Error banner omits `aria-live="assertive"`, notice banner omits `aria-live="polite"`, and active investigation/interpretation states (`busy !== 'idle'`) do not announce status changes via an accessible `role="status" aria-live="polite"` region.

### F. NOVA Workspace & AI Chat
- **Modules Audited:** `src/workspace/chat/ChatSurface.tsx`, `src/workspace/home/HomeSurface.tsx`, `src/app/CommandPalette.tsx`.
- **Strengths:** Multi-provider routing preserved intact, local/guest fallback works without login, explicit provider/mode badges, responsive touch targets on rename buttons (`h-9 w-9 sm:h-7 sm:w-7`).
- **Gap (`P7-7`):**
  - `src/workspace/chat/ChatSurface.tsx:913`: Error reply bubbles (`row.is_error`) render plain `<p>` without `role="alert"`.
  - `src/workspace/chat/ChatSurface.tsx:972`: Pending thinking indicator has `role="status"` without `aria-live="polite"`.
  - Assistant reply completions and local fallback responses lack a dedicated polite `sr-only` live announcement so screen-reader users know when a reply has arrived (and honestly reflect local fallback when used).

### G. Accessibility (Target: WCAG 2.2 AA — Not Formal Certification)
- **Measured Locally (Static/DOM/Contract Checks):**
  - Contrast tokens, modal focus traps, body scroll lock, keyboard shortcuts, and mobile touch target sizes (`>= 48px` on nav bars) are covered by existing Phase 3–6 tests.
  - Identified static/DOM A11y defects tracked in `P7-1`, `P7-2`, `P7-5`, `P7-6`, `P7-7`, and `P7-8` (`tabIndex={-1}` on Explore `<main>`, reduced-motion scroll respect, `aria-live` / `role="alert"` on async status/validation/error surfaces, accessible `role="img"` + `aria-label` summaries on Recharts containers, `aria-hidden="true"` on decorative icons).
- **Deferred / Not Measured Locally:** Live browser screen-reader traversal (NVDA/JAWS/VoiceOver), live visual zoom at 200%/400% across physical viewports, and formal third-party WCAG 2.2 AA certification audit.

### H. Internationalization (`en` / `si` / `ta`)
- **Dictionary Baseline:** `1,786` keys present identically across `en`, `si`, and `ta` (`interfaceCopy`, `workspaceCopy`, `hypothesisForge`, `translation`). Zero missing keys and zero untranslated prose leftovers in dictionary files.
- **UI Leak Baseline:** Hardcoded English strings bypass `i18n` in `src/App.tsx` (7 loading labels), `src/app/TopBar.tsx` (`"Astronomy workspace"`), `src/app/AppShell.tsx` (`entry.labels.en`), `src/ui/ChartFrame.tsx` (`"data table"`), `src/pages/home/Sparkline.tsx` (`"Not enough complete years to plot a series"`, `"data table"`), `src/components/earth/TrendDetective.tsx` (`"Climate analysis views"`), and `src/components/earth/LocationComparison.tsx` (8 custom coordinate strings).

### I. Visual Consistency & PWA Defense-in-Depth
- **Liquid Glass Engine:** Consistent use of `lg-panel`, `lg-nav`, `lg-modal`, `lg-backdrop`, `lg-specular`, and dark/light tokens across Explore and Workspace surfaces. No replacement or redesign needed.
- **PWA Defense-in-Depth (`QA6-2`):** `vite.config.ts:88-105` omits `/api/gemini-live-token` from its explicit top-priority `NetworkOnly` Workbox rule.

---

## 3. Phase 7 Finding & Remediation Register

| ID | Domain | Exact File(s) | Severity | User Impact | Planned Minimal Safe Fix |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **QA6-1** | Observability | `src/lib/observability.ts`, `src/ui/ErrorBoundary.tsx` | LOW | Error reference ID shown to user differs from ring-buffer diagnostic event ID | Accept optional `id?: string` in `recordClientEvent`/`recordClientError`; pass `this.state.errorId` from `ErrorBoundary.componentDidCatch()` |
| **QA6-2** | PWA / Security | `vite.config.ts` | LOW | `/api/gemini-live-token` relies on implicit fallthrough rather than explicit `NetworkOnly` | Add `url.pathname === '/api/gemini-live-token'` to top-priority `NetworkOnly` rule |
| **P7-1** | Navigation & A11y | `src/explore/ExploreApp.tsx` | MEDIUM | Skip-to-content fails before welcome dismissal; tab switches ignore reduced-motion and leave focus behind | Add `tabIndex={-1}` + `outline-none` on `<main id="main-content">`; respect `reducedMotion` in `handleTabSwitch` and focus `#main-content` on destination change |
| **P7-2** | Architecture / i18n / A11y | `src/App.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts` | MEDIUM | English loading flashes for `si`/`ta` users; missing `aria-live="polite"` on `SurfaceLoading` | Localize all 7 Suspense labels across `en`/`si`/`ta` and add `aria-live="polite"` |
| **P7-3** | Navigation / i18n | `src/app/TopBar.tsx`, `src/app/AppShell.tsx` | MEDIUM | `"Astronomy workspace"` hardcoded in English on all workspace views; `AppShell` checks unreachable `route.name === 'home'` and uses `entry.labels.en` | Use `t('wsHomeEyebrow')` in `TopBar` (preserving `aria-label="Breadcrumb"` contract), check `route.name === 'workspace'` and active locale in `AppShell` |
| **P7-4** | Hypothesis Forge / Navigation | `src/app/router.tsx`, `src/app/AppShell.tsx`, `src/workspace/chat/ChatSurface.tsx`, `src/workspace/home/HomeSurface.tsx` | MEDIUM | Hypothesis Forge cannot be deep-linked/bookmarked, refresh loses Forge mode, and Mission Control has no launch card | Add `/forge` deep-link route (`{ name: 'chat', mode: 'forge', path: '/forge' }`), sync Chat/Forge toggle with URL & TopBar title, add Forge quick-action card to `HomeSurface` |
| **P7-5** | Earth Lab / A11y / i18n | `src/ui/ChartFrame.tsx`, `src/components/earth/TrendDetective.tsx`, `src/components/earth/LocationComparison.tsx`, `src/pages/home/Sparkline.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts` | MEDIUM | Climate charts lack accessible `role="img"` summaries; Location Comparison validation errors silent to screen readers; hardcoded English controls in `si`/`ta` | Add `role="img"` + descriptive `aria-label` in `ChartFrame`, localize `data table` / `Sparkline` / `TrendDetective` / `LocationComparison` controls, add `role="alert"` to `inputErr` & `aria-hidden="true"` to decorative icons |
| **P7-6** | Hypothesis Forge / A11y | `src/features/hypothesis-forge/ForgeSurface.tsx` | MEDIUM | Research question draft lost on reload; busy/error/notice states lack consistent live-region politeness | Safely persist non-sensitive research draft in `sessionStorage`, add explicit `aria-live="assertive"` / `aria-live="polite"` on error, notice, and active investigation status |
| **P7-7** | NOVA Workspace / A11y | `src/workspace/chat/ChatSurface.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts` | MEDIUM | Screen-reader users do not receive polite announcements for error bubbles, thinking progress, or completed/local-fallback replies | Add `role="alert"` to error message text, `aria-live="polite"` to pending status, and an `sr-only` polite completion status reflecting live vs. local fallback honestly |
| **P7-8** | Science UX / A11y | `src/pages/home/SignalStrip.tsx`, `src/components/MissionsAnalytics.tsx` | LOW | Telemetry tile failure text lacks `role="alert"`; 3 Recharts mission analytics charts lack accessible `role="img"` labels | Add `role="alert"` to `SignalTile` failure message + `aria-hidden="true"` on tile icons; add `role="img"` + localized `aria-label` on all 3 chart wrappers in `MissionsAnalytics` |

---

## 4. Non-Regression & Scope Boundaries

All fixes in this register strictly preserve:
- WebGL, Three.js, React Three Fiber, WebXR, AR (`ArModelViewer`, `ARStarMap`), Supabase auth/sync, NASA API endpoints, and multi-provider AI routing priorities.
- All Earth Intelligence Lab statistical calculations, OLS regressions, anomaly math, and provenance honesty rules.
- Centralized Liquid Glass Engine classes and existing Phase 1–6 test invariants (including `scripts/test-phase3-ui.mjs`, `scripts/test-chart-contracts.mjs`, `scripts/test-workspace-shell.mjs`, and `scripts/test-phase6-production-readiness.mjs`).
- Zero added npm dependencies, zero database mutations, zero production deployments, and untouched `dev-dist/`.
