# COSMORA

### Explore space. Understand Earth. Ask NOVA.

COSMORA is a trilingual space-exploration workspace in **English · සිංහල · தமிழ்**.
It brings NASA imagery, Earth observations, mission data, interactive science
tools, and **NOVA**, a local-first AI assistant, into one application.

[Get started](#quick-start) · [Features](#features) · [Verification](#testing-and-verification) · [Documentation](docs/README.md) · [GitHub Actions](https://github.com/sebro2011/ASA-asaN/actions/workflows/verify.yml)

## Features

| Area | What you can explore |
| --- | --- |
| **NASA discovery** | Astronomy Picture of the Day and its archive, missions, Mars imagery, asteroids, and space weather |
| **Earth Intelligence Lab** | NASA POWER observations, GIBS imagery, and a data-grounded analyst |
| **Interactive science** | A 3D celestial lab, exoplanet exploration, and rocket-launch simulation |
| **NOVA workspace** | Chat powered by the bundled local science engine, with optional Gemini, OpenRouter, or Arena providers |
| **Research tools** | Hypothesis Forge, statistics, source connectors, news, and astronomy papers |
| **Personal workspace** | Local guest chat and optional signed-in persistence through Supabase |

Scientific observations, simulations, and AI interpretations are distinct.
External data and provider availability depend on network access, configuration,
upstream quotas, and service status. See [known limitations](docs/KNOWN_LIMITATIONS.md)
and the [API status report](docs/API_STATUS_REPORT.md) before relying on a result.

## Quick start

### Requirements

- **Node.js 22.22+** and npm; see the supported engine range in [`package.json`](package.json).
- Network access for dependency installation and live external data.
- Optional API credentials for cloud AI and additional data sources.
- Optional Supabase configuration for accounts and cloud persistence.

```bash
git clone https://github.com/sebro2011/ASA-asaN.git
cd ASA-asaN
npm ci
cp .env.example .env
npm run dev
```

Open **http://localhost:3000**. Development runs Express and Vite together; `PORT`
can override the default. On Windows, copy `.env.example` to `.env` using your
shell or file manager instead of `cp`.

You can start without cloud AI or database credentials. NOVA has a bundled local
science engine, and guest chat stays on the device. Live data still needs network
access; unconfigured services do not become available simply by starting the app.

### Configuration

Use [`.env.example`](.env.example) as the configuration reference and set only
what you need:

- **Cloud AI:** `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `ARENA_API_KEY`.
- **Arena endpoint:** `ARENA_BASE_URL` accepts an HTTPS origin, a `/v1` API base,
  or a full `/v1/chat/completions` endpoint.
- **NASA and other sources:** optional credentials and source-specific settings
  are described in the example file.
- **Supabase:** use the documented public client settings and server-only settings
  for the features you enable.

Keep provider keys and service-role credentials **server-side**. Never place them
in `VITE_*` variables, frontend code, or committed environment files. Public
Supabase client configuration is not a substitute for database access policies.

## Chat persistence

- **Guest chat** stays separate from signed-in data and is never automatically uploaded.
- **Signed-in mutations** are saved to an account-scoped device outbox before
  network delivery, then retried on reconnect, focus, or manual sync.
- **Pending is not synced:** the sync badge distinguishes queued work from cloud delivery.
- **Storage failures are visible:** blocked or full device storage is reported as
  unsaved rather than silently discarding older pending edits.

Device storage can be cleared by the browser or user. An offline queue is not a
backup; wait for cloud delivery before removing local application data.

## Testing and verification

| Command | Purpose |
| --- | --- |
| `npm run lint` | TypeScript checks (`tsc --noEmit`) |
| `npm test` | Typecheck and the deterministic Node test suites |
| `npm run test:review` | Migration ordering, durable chat, sync, runtime, and review regressions |
| `npm run build` | API bundle, production client build, and PWA output checks |
| `npm run check:bundle` | Check that the committed API bundle matches server source |
| `npm run test:e2e -- --strict` | Real-browser production, accessibility, and reflow checks |
| `npm run check:apis` | Optional live API probes; requires outbound network |

### Real-browser checks

```bash
npx playwright install --with-deps chromium
npm run build
npm run test:e2e -- --strict
```

Strict mode fails if Chromium or axe is unavailable. Screenshots, Playwright
trace, report, and server log are written to `test-results/browser/`.
Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an existing Chromium installation.

### Scientific Python checks

The scientific engine has a separate Python test suite. Use a Python 3.12 virtual
environment to match CI. The following commands use a POSIX shell:

```bash
cd COSMORA_AI_v3
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
MPLBACKEND=Agg python -m unittest discover -s tests -v
```

### What verification proves

[The Verify workflow](.github/workflows/verify.yml) runs separate Node,
production-browser, and scientific Python jobs. Browser diagnostics are uploaded
even on failure; these jobs do not deploy or need production credentials.

Check the [latest Actions results](https://github.com/sebro2011/ASA-asaN/actions/workflows/verify.yml)
for the commit you intend to use. A local pass is not a CI pass, and neither
proves that a live NASA endpoint, AI provider, or database is reachable. Embedded
migration tests validate SQL composition with stand-ins for managed objects,
not an existing production schema or its migration history. Historical audits
and test reports in `docs/` describe their own verification scope, not a guarantee
that the current branch is green.

## Architecture

- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS 4, three.js, and i18next.
- **Server:** Express 4 on Node.js, with TypeScript run through `tsx`.
- **Deployment bundle:** `server/vercelEntry.ts` is bundled into the committed
  `api/index.js`; the client build is written to `dist/`.
- **Persistence:** browser storage for local state and optional Supabase for
  accounts, workspace sync, community, and Guardian fleet state.

### API areas

| Prefix | Purpose |
| --- | --- |
| `/api/nova/*` | Chat, configuration, diagnostics, and the L.I.F.E. local engine |
| `/api/earth/*` | POWER proxy, GIBS tiles/domains, and grounded analyst |
| `/api/news`, `/api/space-videos`, `/api/community` | News, video discovery, and community |
| `/api/mars`, `/api/apod`, `/api/neows`, `/api/epic`, `/api/solar-weather` | NASA data proxies with caching |
| `/api/forge/*` | Hypothesis Forge statistics, connectors, and research |
| `/api/guardian/*` | Dependency diagnostics; see [Guardian documentation](docs/audits/COSMORA_GUARDIAN.md) |

## Production and deployment

```bash
npm run build
npm start
```

`npm start` enforces production security and serves the static build. It fails
if `dist/index.html` is missing instead of falling back to the development
server. The server uses `tsx` because Node's type stripping cannot transform
all TypeScript syntax used in the project.

Vercel builds with `npm run build` and routes `/api/*` to `api/index.js`; other
paths fall through to the SPA. See [`vercel.json`](vercel.json) and the
[installation guide](docs/NOVA_INSTALLATION_GUIDE.md) for details. Review Guardian
migration and cron limitations before enabling those features.

### Database migration safety

> **Existing Supabase projects: stop before running `supabase db push`.**
> Historical migration versions were renamed to remove duplicates. File renames
> do not update a remote migration ledger, and blindly reapplying SQL can fail
> or change an existing database.

Read [database changes and migration safety](supabase/README.md) first:

1. Back up the database and storage.
2. Compare the remote migration history with the actual schema, including storage
   buckets and policies.
3. Rehearse reconciliation on a non-production copy.
4. Repair only migration entries whose SQL is verified fully applied, with
   operator approval, before applying genuinely pending migrations.

Forward migrations live in `supabase/migrations/`. Destructive manual recovery
scripts live separately in `supabase/rollbacks/` and must not run during deploy.
Application startup does not apply migrations automatically.

## Documentation

| Resource | Contents |
| --- | --- |
| [Documentation index](docs/README.md) | Start here for guides, audits, and reports |
| [Installation guide](docs/NOVA_INSTALLATION_GUIDE.md) | Setup and runtime configuration |
| [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md) | Application structure and services |
| [NOVA architecture](docs/NOVA_NEXUS_ARCHITECTURE.md) | Local engine and provider fabric |
| [API status report](docs/API_STATUS_REPORT.md) | Sources, caching, failure modes, and recorded live status |
| [Test results](docs/TEST_RESULTS.md) | Recorded verification and its limits |
| [Known limitations](docs/KNOWN_LIMITATIONS.md) | Operational and feature constraints |
| [Development changelog](docs/DEVELOPMENT_CHANGELOG.md) | Dated changes and verification |
| [Migration safety](supabase/README.md) | New-project setup and existing-project reconciliation |
