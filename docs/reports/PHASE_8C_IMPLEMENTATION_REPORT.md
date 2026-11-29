# COSMORA — Phase 8C Implementation Report
## Accessibility, Reflow & Trilingual Polish (`HIST-1`–`HIST-4`, `P72-4`)

**Date:** 2026-11-26  
**Branch:** `arena/0aa823f7-asa-asan`  
**Resolves:** `HIST-1` (Explore `#page-top` focus timing), `HIST-2` (`Sparkline.tsx` localization), `HIST-3` (`Breadcrumb` landmark localization + atomic `test-phase3-ui.mjs` update), `HIST-4` (remaining Sinhala/Tamil strings), and `P72-4` (`ChartFrame.tsx` narrow-screen / `400%` zoom reflow).

---

## 1. Summary of Changes

1. **`HIST-1` — Safe Post-Render Explore Focus (`src/explore/ExploreApp.tsx`):**
   - Replaced synchronous `#page-top` lookup inside `handleTabSwitch` with a ref-gated post-commit `useEffect` (`pendingTabTransitionRef`) scheduling scroll alignment + `target.focus({ preventScroll: true })` via `requestAnimationFrame` with clean `cancelAnimationFrame` teardown.
   - Added `tabIndex={-1}` and `outline-none` on `#page-top` so keyboard/screen-reader focus moves cleanly after tab render without firing on initial mount.
2. **`HIST-2` — Localized Home Sparkline (`src/pages/home/Sparkline.tsx`):**
   - Localized SVG `aria-label`, `<figcaption>` summary, `<caption className="sr-only">`, `<th>Year</th>`, and `* incomplete year` footnote across `en`, `si`, and `ta` via `interfaceCopy.ts`.
   - Preserved 100% of underlying geometry, plotted values, provisional markers, and scientific data.
3. **`HIST-3` — Localized Breadcrumb Landmarks (`TopBar.tsx`, `ExploreApp.tsx`, `scripts/test-phase3-ui.mjs`):**
   - Added `navBreadcrumb` (`Breadcrumb` / `මඟපෙන්වීම් පථය` / `வழித்தடப் பாதை`) across all three locales, wired `aria-label={t('navBreadcrumb', 'Breadcrumb')}` in both `TopBar.tsx` and `ExploreApp.tsx`, and updated the legacy literal-string assertions in `scripts/test-phase3-ui.mjs` atomically.
4. **`HIST-4` — Residual `si`/`ta` Dictionary Strings:**
   - Translated `wsFieldSeeing` in `src/i18n/si/workspaceCopy.ts` (`වායුගෝලීය දෘශ්‍යතාව`) and `src/i18n/ta/workspaceCopy.ts` (`வளிமண்டலத் தெளிவு`).
   - Translated `sfUrl` in `src/i18n/ta/scienceFeed.ts` (`YouTube இணைப்பு முகவரி`).
   - Verified exact 100% trilingual key parity (`1,826` keys across `en`, `si`, and `ta`; `0` missing, `0` extra).
5. **`P72-4` — Responsive Chart Reflow (`src/ui/ChartFrame.tsx`):**
   - Lowered Recharts `ResponsiveContainer` `minWidth` from `280` to `240` inside a scroll-isolated wrapper (`w-full min-w-0 overflow-x-auto overscroll-x-contain`), fitting cleanly inside padded `320px` CSS (`400%` zoom) cards while preserving desktop `width="100%"` and `initialDimension={{ width: 720, height }}`.
   - Bounded the `<details>` data-table popover with `w-[min(22rem,calc(100vw-2rem))]` so narrow screens never clip horizontally.

---

## 2. Files Changed

- `src/explore/ExploreApp.tsx`
- `src/app/TopBar.tsx`
- `src/pages/home/Sparkline.tsx`
- `src/ui/ChartFrame.tsx`
- `src/ui/PwaStatusBanner.tsx` *(aligned to centralized `lg-floating` Liquid Glass class, replacing raw Tailwind blur utility)*
- `src/i18n/{en,si,ta}/interfaceCopy.ts`
- `src/i18n/{si,ta}/workspaceCopy.ts`
- `src/i18n/ta/scienceFeed.ts`
- `scripts/test-phase3-ui.mjs`
- `scripts/test-phase7-experience.mjs`
- `scripts/test-phase8c-a11y-i18n.mjs` *(new)*
- `package.json`
- `api/index.js`
- `docs/reports/PHASE_8C_IMPLEMENTATION_REPORT.md` *(new)*
- `docs/README.md`

---

## 3. Verification Results

- `npm run lint`, `npm run test:phase8c` (`5/5`), `npm run test:design` (incl. `test-phase3-ui.mjs`), `npm run test:charts`, `npm run test:a11y`, `npm run test:contrast`, `npm run test:focus-trap`, `npm run test:phase7`, `npm run test:phase7-1`, `npm run test:any-budget`, `npm run test:docs-links`: **`PASS`**.
- Real-browser visual `400%` reflow & physical AT (NVDA/JAWS/VoiceOver/TalkBack): **`NOT MEASURED`** in sandbox (tracked in Phase 8H).
