# COSMORA — Phase 8B Implementation Report
## PWA Lifecycle, Draft-Safe Updates & Precache Optimization

**Date:** 2026-11-26  
**Branch:** `arena/0aa823f7-asa-asan`  
**Resolves:** `P72-3` (duplicate SW registration, unprompted `controllerchange` auto-reload, and `7.79 MiB` precache bloat with `18` redundant `.woff` fonts).

---

## 1. Summary of Changes

1. **Single Authoritative Service Worker Registration Lifecycle:**
   - Kept `VitePWA`'s external `/registerSW.js` (`injectRegister: 'script'`) as the **sole** `navigator.serviceWorker.register('/sw.js')` caller (preserving strict `script-src 'self'` CSP).
   - Removed the duplicate `navigator.serviceWorker.register('/sw.js')` call from `src/main.tsx`.
   - Switched `VitePWA` from `registerType: 'autoUpdate'` to `registerType: 'prompt'` so newly installed workers stay in `waiting` until explicit user action.
2. **Draft-Safe, User-Controlled Update Notification & Offline Recovery UI:**
   - Created `src/lib/pwaUpdate.ts` — passive SW lifecycle observer (`getRegistration` / `ready` / `updatefound`), unsaved-draft registry (`registerUnsavedDraft` / `clearUnsavedDraft`), explicit user-consent gate (`isUpdateReloadApproved()`), and online/offline transition tracker.
   - Updated `src/main.tsx` `controllerchange` listener to reload **only** after `hadController && !swRefreshing && isUpdateReloadApproved()`.
   - Created `src/ui/PwaStatusBanner.tsx` mounted in `src/app/AppShell.tsx` with Liquid Glass styling and localized `en`/`si`/`ta` banners for Offline mode, Connection Restored, and Update Ready (warning users when unsaved drafts are active and offering **Reload to update** / **Later**).
   - Wired unsaved-draft protection into NOVA Chat (`src/workspace/chat/ChatSurface.tsx`), Hypothesis Forge (`src/features/hypothesis-forge/ForgeSurface.tsx`), and Earth Intelligence Lab (`src/components/earth/LocationComparison.tsx`).
3. **Precache Optimization (`7.79 MiB` → `4.16 MiB`, `-46.6%`):**
   - Audited all `18` precached `.woff` files (`422.3 kB`): all EN/SI/TA and Latin/Cyrillic/Greek webfonts ship `.woff2` equivalents (`23` files, `493.1 kB`); dropped `.woff` from Workbox `globPatterns`.
   - Excluded archived unused icons (`brand/legacy/**`), crawler-only `brand/og-image.png`, `standalone.html`, and duplicate root copies (`logo.png`, `pwa-192x192.png`, `pwa-512x512.png`, keeping all `manifest.json` icons `/brand/icon-192.png`, `/brand/icon-512.png`, `/pwa-maskable-512x512.png`).
   - Moved heavyweight on-demand chunks (`three.module`, `model-viewer`, `Space3DViewer`, `react-three-fiber`, `proceduralTextures`, `CelestialLab3D`, `SpaceLab3D`, `ARStarMap`, `ARPlanetViewer`, `ArModelViewer`, `AdvancedMarsGlobe`, `Globe3D`, `BarChart`, `leaflet-src`, `vendor-highlight`, `vendor-markdown`) out of install-time precache and added a same-origin `CacheFirst` runtime rule (`cosmora-ondemand-assets`) **below** the `NetworkOnly` private-route rule so they cache immediately on first use without penalizing initial mobile install.
   - Preserved all `NetworkOnly` private/auth/AI/live-hotspot exclusions and `navigateFallbackDenylist: [/^\/api\//]` verbatim.
   - Strengthened `scripts/check-pwa-output.mjs` to enforce `0` `.woff` entries and `<= 4.50 MiB` precache budget.

---

## 2. Measured Precache Delta

| Metric | Before (Phase 7.1 `ecd9f72`) | After (Phase 8B) | Delta |
| --- | :---: | :---: | :---: |
| Precached entries | `160` | `118` | `-42` entries |
| Total precache size | `7.79 MiB` (`7.73 MiB` disk) | **`4.16 MiB`** (`4,239.85 KiB`) | **`-46.6%`** (`≤ 4.50 MiB` target met) |
| Legacy `.woff` entries | `18` (`422.3 kB`) | **`0`** | `-18` |
| Modern `.woff2` entries | `23` (`493.1 kB`) | **`23`** (`493.1 kB`) | Preserved `100%` |
| Generated `dist/sw.js` size | `13.0 kB` | **`10.4 kB`** | `-2.6 kB` |
| Inline `<script>` tags | `0` | **`0`** | Strict CSP preserved |

---

## 3. Files Changed

- `vite.config.ts`
- `src/main.tsx`
- `src/lib/pwaUpdate.ts` *(new)*
- `src/ui/PwaStatusBanner.tsx` *(new)*
- `src/app/AppShell.tsx`
- `src/workspace/chat/ChatSurface.tsx`
- `src/features/hypothesis-forge/ForgeSurface.tsx`
- `src/components/earth/LocationComparison.tsx`
- `src/i18n/{en,si,ta}/interfaceCopy.ts`
- `scripts/check-pwa-output.mjs`
- `scripts/test-phase8b-pwa.mjs` *(new)*
- `package.json`
- `api/index.js`
- `docs/reports/PHASE_8B_IMPLEMENTATION_REPORT.md` *(new)*
- `docs/README.md`

---

## 4. Verification Results

- `npm run build` (`build:api` + `vite build` + `check:pwa`): **`PASS`** (`118` entries, `4.16 MiB`, `0` `.woff`, `0` inline scripts, `10.4 kB` SW).
- `npm run lint`, `npm run test:phase8b` (`5/5`), `npm run test:phase6`, `npm run test:phase7-1`, `npm run test:security-headers`, `npm run test:security-performance`, `npm run test:a11y`, `npm run test:any-budget`, `npm run audit:env`, `npm run test:docs-links`: **`PASS`**.
- Real-browser Cache Storage & Service Worker install/offline execution: **`NOT MEASURED`** in sandbox (no browser binary available; tracked in Phase 8H).
