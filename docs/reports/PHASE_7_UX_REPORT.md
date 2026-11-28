# COSMORA — Phase 7 UX, Navigation & Workspace Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Baseline Commit:** `9e47114`

---

## 1. Experience Architecture & Unified Navigation Findings

Phase 7 audited the full user journey across both primary COSMORA surfaces — the scientific Explorer (`/`, `/explore/*`, `/cosmovision`) and the NOVA Workspace (`/workspace`, `/chat`, `/forge`, `/news`, `/settings`, `/search`, `/profile`, and module views) — and resolved concrete friction points without rewriting the UI or replacing the Liquid Glass Engine.

### 1.1 Explore Destination Focus & Reduced-Motion Respect (`P7-1`)
- **File:** `src/explore/ExploreApp.tsx`
- **Defect:** `<main id="main-content">` omitted `tabIndex={-1}` and `outline-none`, so the skip-to-content link could not reliably land keyboard focus until `dismissWelcome()` dynamically mutated `tabindex`. Additionally, `handleTabSwitch()` hardcoded `behavior: 'smooth'` even when `reducedMotion` from `useTheme()` was active, and switching tabs did not move focus into `#main-content`.
- **Fix:** Added `ref={mainRef} tabIndex={-1}` and `outline-none` directly on `<main id="main-content">`, honored `reducedMotion` (`const scrollBehavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'`), and added a post-mount destination-change effect that gently focuses `mainRef.current` with `{ preventScroll: true }` (matching `AppShell.tsx`).

### 1.2 Localized Lazy-Route Transitions (`P7-2`)
- **Files:** `src/App.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts`
- **Defect:** All 7 `<Suspense>` fallbacks (`ExploreLoading`, `ChatLoading`, Search, Space News, Settings, Profile, Module) rendered hardcoded English strings, causing untranslated English flashes for Sinhala and Tamil users.
- **Fix:** Wired all 7 labels through `useTranslation()` (`loadingExplore`, `loadingChat`, `loadingSearch`, `loadingSpaceNews`, `loadingSettings`, `loadingProfile`, `loadingModule`) with native Sinhala and Tamil copy, and added `aria-live="polite"` to `SurfaceLoading`.

### 1.3 Workspace Orientation & Document Title Accuracy (`P7-3`)
- **Files:** `src/app/TopBar.tsx`, `src/app/AppShell.tsx`
- **Defect:** `TopBar.tsx` rendered `"Astronomy workspace"` in hardcoded English across every desktop workspace screen despite `wsHomeEyebrow` already existing across `en`, `si`, and `ta`. `AppShell.tsx` checked `route.name === 'home'` (unreachable inside `AppShell`, where the workspace root is `route.name === 'workspace'`) and resolved Explore labels via `entry.labels.en` instead of the active locale.
- **Fix:** Replaced `"Astronomy workspace"` with `{t('wsHomeEyebrow')}` (preserving the semantic `aria-label="Breadcrumb"` contract tested by `test-phase3-ui.mjs`), updated `AppShell` to check `route.name === 'workspace'`, resolved Explore labels in the active language, and surfaced the localized Hypothesis Forge title when viewing `/forge`.

### 1.4 Shareable `/forge` Deep-Link Route & Direct Discoverability (`P7-4`)
- **Files:** `src/app/router.tsx`, `src/app/AppShell.tsx`, `src/app/CommandPalette.tsx`, `src/workspace/chat/ChatSurface.tsx`, `src/workspace/home/HomeSurface.tsx`
- **Defect:** Hypothesis Forge was reachable only through ephemeral local React state inside `ChatSurface`, meaning users could not bookmark or share Hypothesis Forge, refreshing the browser dropped users back to empty Chat, and Workspace Home (`/workspace`) plus the Command Palette (`⌘K`) lacked direct launch paths.
- **Fix:**
  - Extended `parseRoute()` and `routeHref()` in `src/app/router.tsx` to support `/forge` (`{ name: 'chat', mode: 'forge', path: '/forge' }`, rejecting `/forge/extra` as `notFound`).
  - Synchronized `ChatSurface` mode bidirectionally with `route.mode` and browser history (`openForge` navigates to `/forge`; `exitForge` navigates back to `/chat` or `/chat/:id`).
  - Added a direct Hypothesis Forge launch link (`<Link to="/forge">`) inside the Astronomy Studio header on `HomeSurface.tsx` (preserving the 4-card `.nova-quick-card` layout invariant tested by `test-workspace-home.mjs`) and registered Hypothesis Forge in `CommandPalette.tsx` (`id: 'nav:forge'`).

### 1.5 NOVA Chat Live Status & Honest Local Fallback Feedback (`P7-7`)
- **Files:** `src/workspace/chat/ChatSurface.tsx`, `src/i18n/{en,si,ta}/interfaceCopy.ts`
- **Defect:** Error replies (`row.is_error`) lacked `role="alert"`, the pending thinking indicator omitted `aria-live="polite"`, and completed replies produced no screen-reader status announcement.
- **Fix:** Added `role="alert"` on error message text, `aria-live="polite"` on the loading card and pending thinking item, and an `sr-only` polite live announcement distinguishing `novaReplyLocalFallback` (when `provider === 'local'`) from `novaReplyArrived` — preserving complete truthfulness without ever claiming external search occurred when local fallback answered.

### 1.6 Phase 6 QA Follow-Ups (`QA6-1`, `QA6-2`)
- **Files:** `src/lib/observability.ts`, `src/ui/ErrorBoundary.tsx`, `vite.config.ts`
- **Fix (`QA6-1`):** `recordClientEvent()` and `recordClientError()` now accept an optional correlation `id?: string`; `ErrorBoundary.componentDidCatch()` passes `this.state.errorId`, guaranteeing a 1:1 match between the visible fallback reference ID and the ring-buffer diagnostic event (verified in live jsdom mount test).
- **Fix (`QA6-2`):** Explicitly added `url.pathname === '/api/gemini-live-token'` inside the top-priority Workbox `NetworkOnly` route in `vite.config.ts`.

---

## 2. Visual Consistency & Liquid Glass Preservation

- All existing centralized Liquid Glass primitives (`lg-panel`, `lg-nav`, `lg-modal`, `lg-backdrop`, `lg-specular`, `GlassModal`) and dark/light adaptive tokens were preserved intact.
- `npm run test:design` (including `test-design-tokens.mjs`, `test-liquid-glass.mjs`, and `test-phase3-ui.mjs`) passed 100%, confirming zero rogue blur values, zero duplicate scroll locks, intact mobile touch targets (`>= 48px`), and full Liquid Glass compliance.

---

## 3. Verification Boundaries

- **Verified Locally (`PASS`):** `test:phase7` (11/11), `test:phase6` (9/9), `test:design`, `test:workspace`, `test:forge`, `lint`, `build`, `check:pwa`, `check:diagnostics`.
- **Deferred / Not Measured Locally (`BLOCKED` / `NOT MEASURED`):** Live physical-device visual walkthrough across Safari/Chrome/Firefox, real touch-gesture latency on phones/tablets, and hosted Vercel staging navigation checks (deferred under Option 1 authorization).
