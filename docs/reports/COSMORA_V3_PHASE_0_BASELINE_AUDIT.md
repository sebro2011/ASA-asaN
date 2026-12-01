# COSMORA V3 — Phase 0 Baseline Audit

**Date of audit:** 2026-11-30 (UTC)
**Scope:** read-only inspection of the repository before any V3 change, followed by a
baseline run of the existing test suites on the untouched base commit.

---

## 1. Git state

| Item | Value |
| --- | --- |
| Repository | `sebro2011/ASA-asaN` |
| Working branch | `arena/a0cc156d-asa-asan` (fixed for this session; not renamed) |
| Branched from | `main` @ `8f9c9d70403088264666921c286ea225a25531c9` |
| HEAD at start | `8f9c9d7` — "Merge pull request #94 from sebro2011/arena/6f05acfb-asa-asan" |
| Working tree at start | **clean** (`git status --porcelain` empty; 815 tracked files) |
| Existing user work to protect | None found in the tree at the start of this session |

Operations in this session: no `reset --hard`, no `git clean`, no branch switching, no
commit, no push, no merge, no deployment, no database access. `npm ci` created the
ignored `node_modules/`. Test runs left the tracked tree clean (verified after the full
baseline run).

## 2. Repository architecture

Top-level stack (from `package.json` and `README.md`):

- **Frontend:** React 19, Vite 8, TypeScript (strict), Tailwind 4, three.js /
  React Three Fiber, i18next (English, Sinhala, Tamil).
- **Server:** Express 4 on Node 22, TypeScript via `tsx` (`server.ts`); the same app is
  bundled with esbuild into `api/index.js` for Vercel (`server/vercelEntry.ts`).
- **Storage:** Supabase (optional): workspace sync, community, Guardian fleet state, NOVA
  L.I.F.E. memory. 10 migrations under `supabase/migrations/`.
- **Scale (counted):** `src/` has 19 top-level folders; `server/` has 61 TypeScript/JavaScript
  modules; `scripts/` has 142 entries (tests, probes, QA); `docs/` has 120 Markdown files.

Frontend routing (`src/App.tsx`, `src/app/navConfig.ts`): two surfaces. The **workspace**
(`/`, `/chat`, `/news`, `/projects`, `/documents`, `/writing`, `/research`, `/code`,
`/knowledge`, `/tasks`, `/intelligence`, `/guardian`, `/search`, `/settings`, …) and the
**explore** science suite (`/explore`, `/cosmovision`). Heavy surfaces are lazy-loaded.

## 3. Server routes (inventory)

From `server.ts`, `server/nasaRoutes.ts`, and the routers mounted in `server.ts`:

| Prefix | Source | Purpose |
| --- | --- | --- |
| `/api/health` | `server.ts` | Liveness |
| `/api/apod`, `/api/apod-range` | `nasaRoutes.ts` | NASA APOD |
| `/api/asteroids/neows` | `nasaRoutes.ts` | NeoWs |
| `/api/mars` | `marsPhotos.ts` | Mars rover photos |
| `/api/epic`, `/api/solar-weather`, `/api/iss`, `/api/satellites`, `/api/exoplanets`, `/api/nasa-archive` | `nasaRoutes.ts` | EPIC, space weather, ISS, satellites, exoplanets, archive |
| `/api/missions/grounded-search` | `nasaRoutes.ts` | Mission search |
| `/api/translate` | `nasaRoutes.ts` | Translation helper (rate-limited) |
| `/api/nova/*` | `novaChat.js`, `novaDiagnostics.js`, `api/nova/*` | NOVA chat, config, diagnostics |
| `/api/earth/*` | `server/earth/*` | POWER proxy, GIBS, grounded analyst |
| `/api/news`, `/api/space-videos`, `/api/community`, `/api/youtube/meta` | `spaceNews.ts`, `spaceVideos.ts`, `communityVideos.ts` | News, CosmoVision, community |
| `/api/workspace/config` | `workspaceConfig.ts` | Workspace settings (rate-limited) |
| `/api/forge/*` | `server/forgeRoutes.ts` | NOVA Hypothesis Forge |
| `/api/guardian/*` | `server/guardian/routes.ts` | API Guardian diagnostics |

Security middleware present: security headers (`securityHeaders.ts`), CORS (`cors.ts`),
trust-proxy handling, request rate limits (`requestRateLimit.ts`), process guards.

## 4. Feature status against the V3 brief's checklist

Status key: **Present** = code exists and is wired to a route or UI; **Tested** = covered
by a suite that passed on the base commit (see §7). "Present" is not a claim that the live
upstream service works. Live reachability was not verified: egress is restricted to
GitHub, npm and PyPI.

| Capability (brief checklist) | Present in repo | Notes from inspection |
| --- | --- | --- |
| Next.js App Router | **No** | The app is Vite + React with a custom router (`src/app/router.tsx`). The brief's "Next.js" item is not a fact about this repo; no migration was made. |
| React, Tailwind, Framer Motion | Yes (React, Tailwind 4) | Framer Motion not checked in depth; not a dependency decision made here. |
| React Three Fiber / WebGL | Yes | `src/components/CelestialLab3D.jsx`, `src/three/*`, `src/components/hero/*`. |
| WebXR | Yes (partial) | `ARPlanetViewer.jsx`, `ArModelViewer.jsx`, `ARStarMap.jsx`. Device behaviour not verified here. |
| NASA APOD | Yes | `/api/apod`, `/api/apod-range`; tests `test:apod`. |
| DONKI | Yes (via Forge connectors) | `server/forge/connectors.ts`, `src/lib/forge/normalize.ts`. No dedicated `/api/donki` route. |
| NeoWs | Yes | `/api/asteroids/neows`; `test:api-routes` (NeoWs integrity). |
| Mars Rover Photos | Yes | `/api/mars`, `server/marsPhotos.ts`; covered by `test:api-routes`. |
| ISS / orbital visualisation | Yes | `/api/iss`, `/api/satellites`, `components/IssTracker2D.jsx`, `test:orbital-tracker`. The `/api/iss` assertion in `test:api-routes` fails on the base commit (§7). |
| Rocket Launch Simulator | Yes | `components/RocketLaunchSimulator.jsx`, `components/AaaRocketLaunch.jsx`. |
| NOVA AI Assistant | Yes | `server/novaChat.js`, provider fallback, local science engine; `test:nova-*` suites. |
| Earth Intelligence Lab | Yes | `server/earth/*`, `src/lib/earth/*`; `test:earth*` suites. |
| Trilingual interface (en / si / ta) | Yes | `src/i18n/{en,si,ta}/` present; each `base.ts` has the same 129 keys by count; `test:phase8c` covers a11y and i18n. |
| Supabase integration | Yes (optional) | 11 migrations; schema in `supabase/migrations/`. Not applied or inspected live. |
| Space Shorts | Yes | `src/features/space-shorts/*`; `/api/space-videos`. |
| Existing auth routes | Yes | `src/auth/*`, `RequireAuth`; Supabase-backed. |
| **Scientific simulation (pre-V3)** | **Partially** | `src/lib/forge/science/simulation.ts` already contains a projectile (RK4 with drag), a two-body orbit (velocity Verlet with a period-closure check), a damped oscillator and Newton cooling, each with declared assumptions and limitations. `src/components/` Orbit Lab (`src/workspace/modules/OrbitLabSurface.tsx`) computes Kepler period and circular speed from formulas. **No N-body engine existed before V3.** |
| **Evidence passport (pre-V3)** | **Yes, for investigations** | `src/lib/forge/passport.ts` builds JSON / Markdown / HTML evidence passports for Hypothesis Forge investigations. It is not a simulation passport. |

## 5. Environment variables (names only)

`.env.example` documents 70 variable names, including: `NASA_API_KEY`,
`NEXT_PUBLIC_NASA_API_KEY` (documented in `.env.example`; the name prefix suggests a
browser-exposed key — flagged for a security review, not changed here), `GEMINI_API_KEY`,
`OPENROUTER_API_KEY`, `ARENA_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `GUARDIAN_*`, `NOVA_*`,
`EARTHDATA_BEARER_TOKEN`, `FIRMS_MAP_KEY`, `NOAA_CDO_TOKEN`, `YOUTUBE_API_KEY`,
`CRON_SECRET`, `CORS_ORIGINS`, `TRUST_PROXY`, `PORT`. No `.env` file is committed
(`.gitignore` excludes `.env*` except `.env.example`). No values were printed or recorded.

## 6. Dependencies and tooling

- Lockfile: `package-lock.json` only (enforced by `test:hygiene`).
- `npm ci` completed with Node v22.22.3 and npm 10.9.8.
- Lint = `tsc --noEmit`. Baseline lint **passes**.
- Build = `npm run build:api && vite build && npm run check:pwa`. **Not run directly** at baseline.
  It is executed as a side effect of `test:space-build-security` (a `spawnSync('npm', ['run', 'build'])`),
  which regenerates `api/index.js` and creates `dist/` (gitignored). That side effect was observed in the
  post-change regression run; see the final engineering report.

## 7. Baseline test results (base commit, before any V3 change)

`npm test` is a single `&&` chain of 60 suites and stops at the first failure. It stopped
at `test:phase7-1` on the base commit, so every later suite was not reached by that
command. To obtain a complete picture, each suite named in the chain was run
independently.

| Result | Suites |
| --- | --- |
| **Pass** (exit 0) | 51 suites, including `lint` |
| **Fail** (exit 1) | 8 suites (listed below) |
| **Hung, stopped manually** | `test:workspace` (its `test-workspace-shell` part passed 13/13; the sibling `test-workspace-dom.mjs` consumed about 12 CPU-minutes without finishing and was terminated) |

Failing suites on the untouched base commit:

| Suite | Failure (first assertion) | Cause class |
| --- | --- | --- |
| `test:phase7-1` | 2 of 12 fail: historical assistant reply announced; Hypothesis Forge button missing from chat header | Genuine regression in chat accessibility/UI |
| `test:phase8a` | 1 of 4: CSP in `vercel.json` vs Express lacks `script-src 'self'` match | Genuine config mismatch |
| `test:phase8b` | `dist/sw.js must exist after build` | Order-dependent: needs `dist/` from an earlier build. `test:space-build-security` runs `npm run build` later in the chain, so this suite fails on a clean tree. |
| `test:phase8d` | `dist/assets must exist` (2 tests) | Same order dependence as `test:phase8b`. |
| `test:space-videos` | `public/sw.js` not found (1 test) | Build artefact / legacy file expectation |
| `test:api-routes` | 1 of 12: ISS endpoint "unavailable before a fix, last-known fix labelled" | Genuine behaviour mismatch (not investigated further) |
| `test:docs-links` | 1 of 3: two `docs/reports/*` files not linked from `docs/README.md` | Documentation hygiene |
| `test:any-budget` | 1 of 2: explicit `any` budget is 0 and is exceeded | Genuine code-quality regression |

All other suites passed, including `test:forge`, `test:nova-*`, `test:earth*`,
`test:guardian`, `test:security-headers`, `test:rate-limit`, `test:hygiene`, `test:a11y`,
`test:contrast`, `test:focus-trap`, `test:design`, `test:brand`, `test:nasa`.

Tests **not executed** in this session: `test:e2e` (browser QA), `test:earth-smoke`, live
`check:apis` probes. `npm run build` was executed only indirectly (see §6).

**Important:** the failures above were already present before any V3 change. None was
caused by V3 work, and they were not "fixed" to make the suite greener. The V3 work adds a
new suite (`test:reality-fork`) and does not alter any of the eight failing suites.

## 8. Existing technical debt (observed)

- The `npm test` chain is fail-fast: one failing suite hides all later suites.
- `test:workspace-dom` can hang on this sandbox without a timeout.
- Build-dependent suites (`phase8b`, `phase8d`, `space-videos`) depend on `dist/` from an earlier build step; their pass/fail depends on suite order.
- `NEXT_PUBLIC_NASA_API_KEY` is documented, and the `NEXT_PUBLIC_` prefix suggests it can
  reach the browser. This needs a security review.
- `docs/` contains many overlapping phase reports; `docs/README.md` is the index.

## 9. Performance (current, not measured in this session)

No measurement of the existing application's bundle size, load time, or frame rate was
taken in this session. Previously recorded performance reports exist in `docs/reports/`
(for example `COSMORA_P0_PERFORMANCE_OPTIMIZATION_REPORT.md`) and were not re-verified.
Accordingly, no before/after performance claim is made for V3.

## 10. Conclusion of Phase 0

- The project is large, functional in most areas, and has a broad automated test base.
- Eight suites already fail on the base commit; they are reported, not hidden.
- The pre-existing science code is limited to a few formula-level and single-body models.
  There was no N-body engine, no branchable scenario tree, and no experiment passport for
  simulations. These are the gaps Reality-Fork addresses.
- V3 work must not change the behaviour of any existing module. The new code is isolated in
  `src/lib/realityFork/` and `scripts/test-reality-fork.mjs`.
