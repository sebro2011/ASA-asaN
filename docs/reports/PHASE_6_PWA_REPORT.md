# COSMORA — Phase 6 PWA & Offline Reliability Report

- **Date:** 2026-11-26
- **Branch:** `arena/0aa823f7-asa-asan`
- **Scope:** Service Worker registration, update flow, offline fallback, Workbox cache lifecycle & private-route exclusion, and manifest installability validation.

---

## 1. Baseline Gaps Found (`7ab5954`)

1. **Outdated precaches not explicitly pruned:** `vite.config.ts` Workbox config did not explicitly declare `cleanupOutdatedCaches: true`.
2. **Private, health, and live-hotspot API routes lacked explicit `NetworkOnly` protection:**
   - The `NetworkFirst` rule for `/api/earth/*` (`maxAgeSeconds: 3 days`) inadvertently matched `/api/earth/health`, `/api/earth/analyst`, and `/api/earth/firms/*`, risking stale health or live wildfire hotspot responses served out of Service Worker cache.
   - Authenticated / AI / community / config endpoints (`/api/nova/`, `/api/workspace/`, `/api/community/`, `/api/guardian/`, `/api/forge/`, `/api/health`, `/api/translate`, `/api/youtube/`) had no explicit `NetworkOnly` safeguard ahead of caching rules.
3. **First-visit spurious reload risk (`src/main.tsx`):** The `controllerchange` listener reloaded unconditionally even when `navigator.serviceWorker.controller` was initially `null` (brand-new visit where `clientsClaim` first claims the page).
4. **CDN caching of `/sw.js` & `/registerSW.js` (`vercel.json`):** No `Cache-Control: public, max-age=0, must-revalidate` header was declared for service worker entry scripts.
5. **Post-build PWA verification gap (`scripts/check-pwa-output.mjs`):** Did not verify `cleanupOutdatedCaches` in `dist/sw.js` or validate `dist/manifest.json` installability fields and icon file existence on disk.

---

## 2. Implemented Improvements

| Area | Path | Change |
| --- | --- | --- |
| **Workbox Cache Hygiene & Private Exclusion** | `vite.config.ts` | Enabled `cleanupOutdatedCaches: true`; preserved `navigateFallbackDenylist: [/^\/api\//]`; expanded the top-priority `NetworkOnly` route (above all `cacheName` routes) to cover `/api/apod`, `/api/iss`, `/api/asteroids/neows`, `/api/health`, `/api/translate`, `/api/earth/power`, `/api/earth/health`, `/api/earth/analyst`, `/api/earth/firms`, `/api/nova/`, `/api/workspace/`, `/api/community/`, `/api/guardian/`, `/api/forge/`, and `/api/youtube/`. |
| **First-Visit SW Reload Guard** | `src/main.tsx` | Captured `const hadController = Boolean(navigator.serviceWorker.controller)` at boot and skipped `window.location.reload()` on first-time SW claim while keeping automatic reload for genuine SW updates. |
| **SW Script Revalidation** | `vercel.json` | Added `Cache-Control: public, max-age=0, must-revalidate` on `/sw.js` and `/registerSW.js`. |
| **Installability & Precache Verification** | `scripts/check-pwa-output.mjs` | Verified `cleanupOutdatedCaches` inside built `dist/sw.js`, valid JSON in `dist/manifest.json`, required `name`/`short_name`/`start_url`/`display: standalone`, and on-disk existence in `dist/` for every declared icon (`192x192`, `512x512`, `maskable`). |

---

## 3. Measured Build Verification

- `npm run build` → `vite-plugin-pwa v1.3.0`: `160` precached entries (`7,779.31 KiB`), `dist/sw.js` (`12.9 kB`), `dist/registerSW.js` (`0.13 kB`), `0` inline `<script>` tags (`CSP script-src 'self'` preserved).
- `npm run check:pwa`: PASS (`cleanupOutdatedCaches` present, all manifest icons exist in `dist/`).
- `P6-7` & `test:security-performance`: PASS (confirms API navigation denylist, `NetworkOnly` precedence, POWER JSON exclusion, and first-visit reload guard).

---

## 4. Real-Device Boundary (`NOT MEASURED`)

Real browser offline/airplane-mode switching, live Service Worker update lifecycle across two deployed revisions, and OS-level PWA install prompts (Chrome/Edge desktop, Android Chrome, iOS Safari) are **`NOT MEASURED`** in this headless sandbox and require real browser verification after deployment.
