# Phase 0 · Cosmora V4

Reviewed main at `1542e2ff071c9c82d415c921047fd546650ac2d4` before implementation. [File inventory](inventory.tsv) indexes all 918 tracked files by size, lines, imports, network/storage indicators, exported symbols and literal route paths. The scan covers the entire tree. Manual review focused on runtime entry points, adjacent science, security, storage, builds and tests. Counts are lexical indicators and omit dynamic calls. This is a source review, without access to production configuration or data.

## What is already here

- React 19, TypeScript, Vite 8, Tailwind 4, Motion, i18next, Lucide, Three / Fiber, Leaflet, Recharts, Workbox. History routing in src/app/router.tsx. App → public ExploreApp at / and /explore/* or RequireAuth → AppShell. The front door already has planet switching, lunar calendar, soundscape, picture of the day and live feed states. Shared navigation drives desktop and mobile.
- Existing Explore includes spacecraft AR, Earth POWER and GIBS, rover images, EPIC, ISS, missions, solar weather, quizzes, launch, asteroid and exoplanet catalogs, CosmoVision, community, and saved items. Workspace includes chat, Hypothesis Forge, local classifier, astronomy notebooks, search, L.I.F.E., Guardian, Orbit and Reality Labs. The root components/ and lib/ and COSMORA_AI_v3 tree are distinct from the active src/ shell.
- Express 4 in server.ts and the generated Vercel API bundle share routes. NASA proxies, news, videos, workspace config, NOVA inference, Forge science connectors, Earth analysis and Guardian have different caches, auth and budgets. See [API inventory](../API_STATUS_REPORT.md). Browser state spans local storage, outbox, cache and auth. Supabase SQL covers profiles, projects, tasks, conversations/messages, documents, revisions, storage, knowledge/retrieval, L.I.F.E. records, Guardian leases and counters, CosmoVision moderation, community groups/posts/DMs, blocks, reports and news snapshots. Rollbacks and successive definitions coexist. No migration should be inferred from file order alone.
- Reality Fork uses SI velocity Verlet, a synthetic solar catalog, conservation diagnostics, scenarios, playback and versioned passports. Its inputs cannot represent a custom body catalog. A changed G is representable as a bounded `gravity` modification (0.01–10 × G, absolute along a branch, recorded in `ResolvedScenario.gravityScale` and in a passport's `inputs.gravityScale`), and the Lab, the explanation panel and the passport all state the factor; a passport written by a build that ignores the field fails verification instead of passing. It detects overlap on steps and continues through contact. The sample stride can exceed its target. Running two million steps synchronously risks freezing the UI. Preserve legacy passport semantics and add bounded options only for new runs.
- Server-side secrets, CSP, per-instance rate limits and typed data adapters are present. Unknown CORS origins receive no read grant, which by itself does not prevent request execution. The JSON parser runs ahead of route limits. Production CSP allows broad HTTPS connections and restricts frame destinations. Isolate observational access, limit input and response size and avoid arbitrary URL proxies. No production probes or database changes. npm audit --omit=dev reported zero known advisories on this lockfile.
- Clean npm ci, npm run lint and npm run build succeeded on Node 24.22.3. Baseline build wall time 19.673 s, 138 entries / 4.42 MiB in check:pwa, entry JS 314.13 kB (95.75 gzip), Three 716.39 kB. Little margin remains under the 4.5 MiB install cap. Keep heavy tools on demand. Existing README test counts are historical.

## Sequential roadmap

1. Extend the shared integrator for public Universe X, editor, replay, comparison and export.
2. Implement horizon and clock calculations with a separate lensing and null-ray viewer.
3. Add sky coordinates, schedules and read-only Aladin, Gaia and NASA adapters.
4. Connect NOVA's local model and Forge with reproducible analysis, reports and source checks.
5. Implement turn-based Mars systems, construction and 3D with an accessible alternative.
6. Connect existing science destinations and implement missing experiments and training.
7. Integrate the labs into the home, Explore navigation and adaptive glass theme.
8. Profile and bound CPU, install cache, assets, worker and renderer lifetimes.
9. Review request boundaries, headers, input limits, permissions and privacy.
10. Run numerical, integration, failure, browser, accessibility and production checks. Record measured changes and remaining release gates.
