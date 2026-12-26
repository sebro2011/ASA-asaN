# API Keys — Complete Reference

Every API key, token, and secret used by this project, in one place, with its
exact environment variable name.

- **Last verified:** 2026-12-26
- **Sources checked:** `.env.example`, all server code (`server/`, `server.ts`,
  `api/`, `lib/`), `vite.config.ts`, and `npm run audit:env`
  (`scripts/audit-env.mjs`)
- **Companion file:** [`.env.example`](../.env.example) — the copy-ready,
  blank template for local setup. This document explains what each name is for.

> **Security rule — read this first**
>
> This file lists key **names only, never key values.** Actual secret values
> belong in exactly two places: your local `.env` file (git-ignored, never
> committed) and your hosting dashboard (for example, Vercel → Project →
> Settings → Environment Variables). Never paste a real key into this file,
> into GitHub, into a chat, or into a `VITE_*` variable. Any name starting
> with `VITE_` is inlined into the browser bundle by Vite — no secret may use
> that prefix, with the single legacy exception discussed under
> `NEXT_PUBLIC_NASA_API_KEY` below (it is still read server-side only).

## At a glance

| Category | Secret names | Public (browser-safe) names |
| --- | --- | --- |
| AI providers (NOVA chat) | `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `ARENA_API_KEY`, `OPENAI_COMPAT_API_KEY`, `EARTH_ANALYST_OSS_API_KEY` | — |
| NASA & Earth data | `NASA_API_KEY`, `NEXT_PUBLIC_NASA_API_KEY`, `FIRMS_MAP_KEY`, `EARTHDATA_BEARER_TOKEN`, `NOAA_CDO_TOKEN` | — |
| Space news | `GNEWS_API_KEY`, `NEWSAPI_KEY`, `GUARDIAN_NEWS_API_KEY`, `GUARDIAN_API_KEY` (deprecated alias) | — |
| Video | `YOUTUBE_API_KEY` | — |
| Supabase | `SUPABASE_SERVICE_ROLE_KEY`, `GUARDIAN_STORE_KEY` | `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ANON_KEY` (legacy alias) |
| Self-made tokens (you invent these) | `GUARDIAN_ADMIN_TOKEN`, `CRON_SECRET` | — |
| **Total** | **19 secret variable names** | **2 public variable names (one value — set only one)** |

Notes on the total:

- `GUARDIAN_STORE_KEY` reuses the Supabase **service-role** value (see its
  entry), so there are 18 distinct credential values behind the 19 names.
- `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_ANON_KEY` are two names for the
  same public value — set one, never both.
- `GUARDIAN_API_KEY` is a deprecated alias of `GUARDIAN_NEWS_API_KEY` — same
  value, old name. Set the canonical name; the alias exists only so an
  existing deployment never has to rotate a key because of a rename.
- Several sources need **no key at all** and are not listed as secrets:
  Spaceflight News (api.spaceflightnewsapi.net v4), arXiv (`/api/news/papers`),
  and NASA POWER. The news surface and those feeds work out of the box.
- Hardcoded key-pattern scan of the whole repository found no real embedded
  secrets — only labelled test fixtures (for example `sk-abcdef...` in
  redaction benchmarks and fake keys in test scripts). The only literal
  credential value in the codebase is NASA's shared public `DEMO_KEY`
  fallback, which is a quota-limited public demo key, not a private secret.

## Master table

All names below are **server-only secrets** unless the Scope column says
otherwise. "Optional" means the app runs without it and that feature degrades
gracefully (503 / not-configured / fallback), as noted in the last column.

| # | Environment variable name | Service / feature | Scope | Required? | If missing, what happens | Where to get it |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `GEMINI_API_KEY` | Google Gemini — NOVA chat, translation, Earth Analyst | Server-only secret | Optional (one of the AI providers) | NOVA falls through to the next provider, then to the bundled local engine | Google AI Studio: https://aistudio.google.com/apikey |
| 2 | `OPENROUTER_API_KEY` | OpenRouter — NOVA chat (incl. thinking ladder), Earth Analyst, Forge assistant | Server-only secret | Optional (one of the AI providers) | Same fall-through order as above | https://openrouter.ai/keys |
| 3 | `ARENA_API_KEY` | Arena AI — NOVA chat (preferred in Auto mode), Earth/Forge assistants | Server-only secret | Optional (one of the AI providers) | NOVA tries OpenRouter, then Gemini, then the local engine | Your Arena instance → Administration → API Keys (key format `arena-sk-...`; the exact base URL is shown on the key-creation screen) |
| 4 | `OPENAI_COMPAT_API_KEY` | Local / self-hosted OpenAI-compatible server for NOVA Local chat and L.I.F.E. | Server-only secret (only if your local server requires auth) | Optional | Local chat still works keyless if the server allows it | Issued by your own local server, if it uses authentication |
| 5 | `EARTH_ANALYST_OSS_API_KEY` | Self-hosted Earth Analyst model endpoint (open-source provider) | Server-only secret (only if that endpoint requires auth) | Optional | The OSS provider is skipped; hosted providers still work | Issued by your own self-hosted endpoint, if it uses authentication |
| 6 | `NASA_API_KEY` | NASA Open APIs (APOD, NeoWs, EPIC, Mars photos, Forge connectors) | Server-only secret | Optional | Falls back to `NEXT_PUBLIC_NASA_API_KEY`, then to the shared `DEMO_KEY` with strict rate limits | Free key: https://api.nasa.gov |
| 7 | `NEXT_PUBLIC_NASA_API_KEY` | Same NASA Open APIs as above; checked **first** by the server | Server-only in this codebase, despite the `NEXT_PUBLIC_` prefix (see warning below) | Optional | Falls back to `NASA_API_KEY`, then `DEMO_KEY` | Same free key as #6: https://api.nasa.gov |
| 8 | `FIRMS_MAP_KEY` | NASA FIRMS fire/hotspot area API (Earth Intelligence Lab) | Server-only secret | Optional | Hotspot counts report "not-configured"; the Lab never estimates them | Free MAP_KEY: https://firms.modaps.eosdis.nasa.gov/api/ |
| 9 | `EARTHDATA_BEARER_TOKEN` | NASA Earthdata Login token (GES DISC Data Rods, SWOT, MODIS/VIIRS subsets) | Server-only secret | Optional | Earthdata/GES DISC features answer "auth-required" with the reason | Earthdata Login: https://earthdata.nasa.gov/ (generate a token under your profile) |
| 10 | `NOAA_CDO_TOKEN` | NOAA Climate Data Online (GHCN station series) | Server-only secret | Optional | NOAA features answer "not configured" and name this variable | Free token: https://www.ncei.noaa.gov/cdo-web/token |
| 11 | `GNEWS_API_KEY` | GNews — astronomy/space news search (`/api/news`) | Server-only secret | Optional | GNews source is skipped; other news sources still work | https://gnews.io/ (free tier) |
| 12 | `NEWSAPI_KEY` | NewsAPI.org — news search (`/api/news`), sent as `X-Api-Key` | Server-only secret | Optional | NewsAPI source is skipped; other news sources still work | https://newsapi.org/register |
| 13 | `GUARDIAN_NEWS_API_KEY` | The Guardian newspaper Open Platform — science desk feed (`/api/news`) | Server-only secret | Optional | Guardian source is skipped; other news sources still work | https://open-platform.theguardian.com/access/ |
| 14 | `GUARDIAN_API_KEY` | **Deprecated alias** of #13 (same value, old name) | Server-only secret | Optional — do not set if #13 is set | Nothing; read only when `GUARDIAN_NEWS_API_KEY` is empty | Same as #13 |
| 15 | `YOUTUBE_API_KEY` | YouTube Data API v3 — video metadata and CosmoVision (`/api/space-videos`, `/api/youtube/meta`) | Server-only secret | Optional | CosmoVision falls back to a small labelled curated collection | Google Cloud Console → enable "YouTube Data API v3" → Credentials: https://console.cloud.google.com/apis/credentials |
| 16 | `SUPABASE_SERVICE_ROLE_KEY` | Supabase privileged server access (community videos, news cache, workspace cloud) | Server-only secret — **most sensitive key in this list** | Required only for Supabase-backed features | Those features answer 503 "unavailable"; the rest of the app still runs | Supabase dashboard → your project → Settings → API → `service_role` secret key |
| 17 | `GUARDIAN_STORE_KEY` | COSMORA API Guardian fleet store (Supabase/Postgres state) | Server-only secret | Optional | Guardian state stays in-process memory (single instance only); a publishable key here is rejected | Same Supabase **service-role** value as #16 — set it under this second name |
| 18 | `GUARDIAN_ADMIN_TOKEN` | COSMORA API Guardian admin actions (`/api/guardian/*` action routes) | Server-only secret, **self-made** | Optional (but required to use admin actions) | Every Guardian action fails closed with `GUARDIAN_LOCKED` | You invent it: generate a long random string, e.g. `openssl rand -hex 32` |
| 19 | `CRON_SECRET` | Bearer secret for the Guardian cron sweep (`GET /api/guardian/cron`) | Server-only secret, **self-made** | Optional (but required for scheduled sweeps) | The cron endpoint answers 503 `SCHEDULE_SECRET_MISSING` | You invent it: generate a long random string, e.g. `openssl rand -hex 32` |
| 20 | `SUPABASE_PUBLISHABLE_KEY` | Supabase public key — browser sign-in and public reads | **Public** — deliberately sent to the browser | Required (with #22 URL) for Supabase-backed features | Sign-in / community features are unavailable | Supabase dashboard → your project → Settings → API → publishable (or legacy anon) key |
| 21 | `SUPABASE_ANON_KEY` | **Legacy alias** of #20 (same public value, old name) | **Public** | Optional — set #20 **or** this one, never both | Nothing; read only when #20 is empty | Same as #20 |

> Row numbers 20–21 are the public keys; rows 1–19 are the 19 secret names
> counted above.

### Warnings on confusable names

- **`NEXT_PUBLIC_NASA_API_KEY` (#7):** the name suggests a browser-exposed
  key, but in this codebase it is read **only on the server** and classified
  as a secret by `server/guardian/security.ts` and `npm run audit:env`.
  The server checks it before `NASA_API_KEY`. Keep it server-only like every
  other key; do not rename it to a `VITE_*` variable.
- **`GUARDIAN_NEWS_API_KEY` / `GUARDIAN_API_KEY` (#13–14) vs.
  `GUARDIAN_ADMIN_TOKEN` (#18):** completely different things that share a
  prefix. The first two are The Guardian *newspaper's* news API key and only
  configure `/api/news`. `GUARDIAN_ADMIN_TOKEN` is COSMORA's own Guardian
  dashboard credential and authorizes `/api/guardian/*` actions. Neither
  Guardian-news name authenticates any Guardian route.
- **`NEWSAPI_KEY` (#12) vs. `NEWS_API_KEY`:** `NEWS_API_KEY` (with an
  underscore between NEWS and API) appears only in the Guardian's list of
  names to scrub from output (`SECRET_ENV_NAMES` in
  `server/guardian/security.ts`). The news adapter actually reads
  `NEWSAPI_KEY`. Setting `NEWS_API_KEY` alone will not configure NewsAPI.
- **`SUPABASE_SERVICE_ROLE_KEY` (#16) vs. `SUPABASE_PUBLISHABLE_KEY` (#20):**
  the service-role key bypasses row-level security and must never reach the
  browser. The publishable key is designed to be public. Never swap them,
  and never put the service-role key in a `VITE_*` variable.
- **`GUARDIAN_STORE_KEY` (#17)** must be a service-role key (the same value
  as #16). A publishable key is rejected by design.

## Per-key details

Grouped by category. "Used by" names the main server-side consumers, so you
can trace any key to the code that reads it.

### A. AI providers — NOVA chat, Earth Analyst, Forge assistant

NOVA Auto prefers **Arena**, then **OpenRouter**, then **Gemini**, and falls
back to a bundled local space engine when none are configured. Setting any
one of the three gives working chat; setting more than one gives failover.

1. **`GEMINI_API_KEY`** — Google Gemini. Used by NOVA chat (`server/novaChat.js`),
   the server entry point (`server.ts`), NASA routes, the Earth Analyst and
   Forge providers (`server/earth/providers.ts`, `server/forge/projectAssistant.ts`),
   and translation (`/api/translate`). Model override: `NOVA_GEMINI_MODEL`.
   See also `docs/nova/GEMINI_ACCESS_RUNBOOK.md`.
2. **`OPENROUTER_API_KEY`** — OpenRouter. Used by NOVA chat (including the
   thinking ladder — flash / flash-thinking / thinking / deep-thinking),
   Earth Analyst, and Forge assistant. Model overrides: `NOVA_OPENROUTER_MODEL`
   and the four `NOVA_OPENROUTER_*_MODEL` thinking-level pins.
3. **`ARENA_API_KEY`** — Arena AI (format `arena-sk-...`). Used by NOVA chat,
   Earth/Forge providers, and diagnostics. Companion setting:
   `ARENA_BASE_URL` (defaults to `https://api.arena.ai/v1/chat/completions`).
   Model override: `NOVA_ARENA_MODEL`.
4. **`OPENAI_COMPAT_API_KEY`** — optional credential for *your own* local
   OpenAI-compatible inference server, used by NOVA Local chat
   (`server/novaLocalInference.js`, `server/life/modelFabric.js`). Leave
   empty if your local server needs no authentication. Companion settings:
   `OPENAI_COMPAT_BASE_URL` (loopback only for workspace chat) and its
   legacy alias `LOCAL_OPENAI_BASE_URL`.
5. **`EARTH_ANALYST_OSS_API_KEY`** — optional credential for a self-hosted
   Earth Analyst endpoint (`server/earth/providers.ts`, open-source
   provider). Used only when `EARTH_ANALYST_OSS_BASE_URL` points at your own
   endpoint; keyless endpoints are detected from the base URL. Model:
   `EARTH_ANALYST_OSS_MODEL` (default `qwen2.5:7b-instruct`). This name is
   read by the code but was previously missing from `.env.example`; it is now
   documented there as well.

### B. NASA and Earth data

6. **`NASA_API_KEY`** — free NASA Open API key for APOD, asteroid NeoWs,
   EPIC, Mars photos, and Forge science connectors. If unset, the server
   falls back to `NEXT_PUBLIC_NASA_API_KEY`, then to the shared `DEMO_KEY`
   (30 requests/hour per IP; NeoWs only 25/hour), and tells you so in the
   response (`keySource: "DEMO_KEY"`).
7. **`NEXT_PUBLIC_NASA_API_KEY`** — the same NASA key under its legacy name;
   the server checks this one **first**. Despite the prefix it is treated as
   a server-only secret in this project (scrubbed from output, flagged by the
   env audit). Safest practice: set `NASA_API_KEY` and leave this empty,
   unless an existing deployment already uses this name.
8. **`FIRMS_MAP_KEY`** — NASA FIRMS area API key for real wildfire hotspot
   counts in the Earth Intelligence Lab (`server/earthIntelligence.ts`).
   Without it the Lab reports counts as unavailable — it never estimates.
9. **`EARTHDATA_BEARER_TOKEN`** — NASA Earthdata Login bearer token for
   GES DISC Data Rods, SWOT granules, and MODIS/VIIRS subsets
   (`server/earthIntelligence.ts`). Without it those features answer
   "auth-required" and suggest the keyless NASA POWER alternative.
10. **`NOAA_CDO_TOKEN`** — NOAA Climate Data Online token for GHCN station
    series (`server/earthIntelligence.ts`). Without it the feature answers
    "not configured" and names this variable.

### C. Space news (`/api/news`, `/api/news/sources`)

Keys are server-only: the browser is told only whether a source is
configured (boolean), never the key (`server/spaceNews.ts`). Spaceflight
News and arXiv need no key, so the news surface works out of the box.

11. **`GNEWS_API_KEY`** — GNews search (https://gnews.io/, free tier).
12. **`NEWSAPI_KEY`** — NewsAPI.org (https://newsapi.org/register), sent as
    the `X-Api-Key` header.
13. **`GUARDIAN_NEWS_API_KEY`** — The Guardian newspaper's Open Platform key
    (https://open-platform.theguardian.com/access/), science desk feed only.
14. **`GUARDIAN_API_KEY`** — deprecated alias of #13, read only when #13 is
    empty. Kept so an existing deployment never has to rotate its key.

### D. Video

15. **`YOUTUBE_API_KEY`** — YouTube Data API v3 key (`server/spaceVideos.ts`),
    used for video metadata and the CosmoVision community collection.
    Enable "YouTube Data API v3" in Google Cloud, then create an API key
    under Credentials. Without it, CosmoVision uses a small, clearly
    labelled curated collection.

### E. Supabase (database, auth, storage)

Configure all three `SUPABASE_*` server values together, after applying the
SQL in `supabase/` (for example `supabase/cosmovision.sql`).

- **`SUPABASE_URL`** (companion setting, not a key) — your project URL,
  `https://<project-ref>.supabase.co`, from Settings → API.
- **`SUPABASE_PUBLISHABLE_KEY`** (#20, public) — publishable/anon key. It is
  deliberately returned to the browser for sign-in. It is **not** a secret,
  but it must never be the service-role key.
- **`SUPABASE_ANON_KEY`** (#21, public) — legacy name for the same value.
  Set one or the other, never both.
- **`SUPABASE_SERVICE_ROLE_KEY`** (#16, secret) — privileged server-only key.
  Never put it in `VITE_*`, never commit it, never print it, never send it
  to the browser (`server/communityVideos.ts`, `server/spaceNews.ts`,
  `server/workspaceCloudConfig.ts`).
- **`GUARDIAN_STORE_KEY`** (#17, secret) — the same service-role value under
  a second name, used by the Guardian's fleet store
  (`server/guardian/store.ts`). Defaults to `SUPABASE_URL`'s project via
  `GUARDIAN_STORE_URL` when that variable is empty. Without the pair, the
  Guardian runs on in-memory state and the dashboard says so.

### F. Self-made Guardian tokens (not issued by any provider)

These two values are invented by you, the operator. They appear in no
provider dashboard. Generate long random strings
(`openssl rand -hex 32`) and store them only in `.env` / your host's
environment settings.

18. **`GUARDIAN_ADMIN_TOKEN`** — authorizes every Guardian *action* route
    (`/api/guardian/*`). Read routes need nothing. Without it, actions fail
    closed (`GUARDIAN_LOCKED`). It is never stored by the browser and never
    put in a URL; send it as `Authorization: Bearer <token>` or the
    `x-guardian-token` header (`server/guardian/security.ts`).
19. **`CRON_SECRET`** — bearer secret for `GET /api/guardian/cron`. Vercel
    sends it automatically when the variable exists; any external scheduler
    can send `Authorization: Bearer <value>` too. Without it the sweep
    endpoint is disabled (503).

## Copy-ready blank template (secrets only)

Copy this block into your local `.env` file (or your host's environment
settings) and fill in the values **there** — never in this committed file.
This mirrors `.env.example`, which also contains all the non-secret
companion settings below.

```dotenv
# AI providers (set at least one for NOVA chat)
GEMINI_API_KEY=""
OPENROUTER_API_KEY=""
ARENA_API_KEY=""
OPENAI_COMPAT_API_KEY=""
EARTH_ANALYST_OSS_API_KEY=""

# NASA & Earth data
NASA_API_KEY="DEMO_KEY"
NEXT_PUBLIC_NASA_API_KEY="DEMO_KEY"
FIRMS_MAP_KEY=""
EARTHDATA_BEARER_TOKEN=""
NOAA_CDO_TOKEN=""

# Space news
GNEWS_API_KEY=""
NEWSAPI_KEY=""
GUARDIAN_NEWS_API_KEY=""
GUARDIAN_API_KEY=""

# Video
YOUTUBE_API_KEY=""

# Supabase
SUPABASE_SERVICE_ROLE_KEY=""
GUARDIAN_STORE_KEY=""

# Self-made Guardian tokens (invent long random values)
GUARDIAN_ADMIN_TOKEN=""
CRON_SECRET=""

# Public Supabase key (set SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY, not both)
SUPABASE_PUBLISHABLE_KEY=""
# SUPABASE_ANON_KEY=""
```

## Companion settings that go with the keys (not secrets)

These are not keys, but several keys do nothing without them. Full defaults
and comments are in [`.env.example`](../.env.example).

| Setting name | Goes with | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Supabase keys | Project URL the keys belong to |
| `ARENA_BASE_URL` | `ARENA_API_KEY` | Arena chat-completions endpoint (default `https://api.arena.ai/v1/chat/completions`) |
| `NOVA_GEMINI_MODEL`, `NOVA_OPENROUTER_MODEL`, `NOVA_ARENA_MODEL` | AI provider keys | Default model per provider |
| `NOVA_OPENROUTER_FLASH_MODEL`, `NOVA_OPENROUTER_FLASH_THINKING_MODEL`, `NOVA_OPENROUTER_THINKING_MODEL`, `NOVA_OPENROUTER_DEEP_THINKING_MODEL` | `OPENROUTER_API_KEY` | Optional per-level model pins for the thinking ladder |
| `NOVA_ANALYST_MODEL`, `EARTH_ANALYST_OPENROUTER_MODEL`, `EARTH_ANALYST_ARENA_MODEL`, `FORGE_ASSISTANT_OPENROUTER_MODEL`, `FORGE_ASSISTANT_ARENA_MODEL` | AI provider keys | Optional Earth Analyst / Forge assistant model overrides (fall back to the NOVA models) |
| `EARTH_ANALYST_OSS_BASE_URL`, `EARTH_ANALYST_OSS_MODEL` | `EARTH_ANALYST_OSS_API_KEY` | Self-hosted Earth Analyst endpoint and model (model default `qwen2.5:7b-instruct`) |
| `OPENAI_COMPAT_BASE_URL` (legacy alias `LOCAL_OPENAI_BASE_URL`) | `OPENAI_COMPAT_API_KEY` | Local OpenAI-compatible server URL (loopback only) |
| `OLLAMA_BASE_URL`, `LLAMA_CPP_BASE_URL`, `LLAMA_CPP_MODEL`, `LLAMA_CPP_ENABLED`, `NOVA_LOCAL_MODEL`, `NOVA_EMBED_MODEL`, `NOVA_ALLOW_REMOTE_LOCAL` | Local-model keys/settings | NOVA Local chat runtime (Ollama / llama.cpp); embedding model defaults to `nomic-embed-text`; `NOVA_ALLOW_REMOTE_LOCAL=1` permits a non-loopback local provider |
| `GUARDIAN_STORE_URL`, `GUARDIAN_NAMESPACE`, `GUARDIAN_PROBE_LIMIT` | `GUARDIAN_STORE_KEY` | Guardian fleet-store URL (defaults to `SUPABASE_URL`), table namespace (default `cosmora`), probe cap |
| `APP_URL` | OpenRouter attribution, OAuth callbacks | URL where the app is hosted |

## How to check which keys are set (without printing values)

- **Local / any environment:** `npm run audit:env` lists every variable the
  server reads, whether `.env.example` documents it, and whether it is set
  in the current environment — names and booleans only, never values.
- **Vercel:** Project → Settings → Environment Variables shows which names
  exist per environment (Production / Preview / Development). Values are
  masked there; copy the names from this document.
- **At runtime:** `/api/nova/diagnostics` reports AI-provider readiness,
  `/api/news/sources` reports which news keys are configured (booleans
  only), and the Guardian status routes (`/api/guardian/status`,
  `/api/guardian/providers`) report readiness by name only.

## Other environment variables (complete list, for reference)

Everything else the server, build, or platform reads. None of these are API
keys; several are supplied automatically by the platform and should never be
set by hand.

- **Runtime:** `PORT` (default `3000`), `NODE_ENV`, `LOG_LEVEL`,
  `TRUST_PROXY` (default `1`), `CORS_ORIGINS`, `DISABLE_HMR`
- **Platform-provided (Vercel injects these):** `VERCEL`, `VERCEL_ENV`,
  `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`,
  `VERCEL_GIT_COMMIT_SHA`, `VERCEL_GIT_COMMIT_REF`, `VERCEL_REGION`
- **NOVA local runtime:** `NOVA_CHAT_LOCAL_PROVIDER`, `NOVA_LOCAL_MODEL`,
  `NOVA_LOCAL_CONTEXT`, `NOVA_LOCAL_TIMEOUT_MS`, `NOVA_LOCAL_MAX_CONCURRENT`,
  `NOVA_LOCAL_ONLY`, `NOVA_RESOURCE_PROFILE`, `NOVA_GPU_VRAM_GB`,
  `NOVA_GPU_VENDOR`, `OLLAMA_BASE_URL`, `OPENAI_COMPAT_BASE_URL`,
  `LOCAL_OPENAI_BASE_URL`, `LLAMA_CPP_ENABLED`, `LLAMA_CPP_BASE_URL`,
  `LLAMA_CPP_MODEL`
- **NOVA L.I.F.E.:** `NOVA_LIFE_ALLOW_EXECUTE`, `NOVA_LIFE_DB`,
  `NOVA_LIFE_ALLOW_UNAUTHENTICATED_LOCAL`, `NOVA_LIFE_OWNER_ID`

## Keeping this list accurate

When adding a new environment variable:

1. Add it to [`.env.example`](../.env.example) with a comment.
2. Add a row to the master table above (name, service, scope, required?,
   missing-behaviour, where to get it).
3. If it is a secret, add its **name** to `SECRET_ENV_NAMES` in
   `server/guardian/security.ts` so its value is scrubbed from all output.
4. Run `npm run audit:env` and confirm the new name shows as documented.

Known pre-existing audit notes (not introduced by this document):

- `npm run audit:env` scans only top-level server files, so variables read
  exclusively in nested modules (for example `server/earth/providers.ts`,
  `server/life/modelFabric.js`) do not appear in its output. This document
  was compiled with a recursive scan to cover them.
- The audit currently also reports that `src/main.tsx` reads
  `import.meta.env` (Vite inlines those values). That is a pre-existing
  finding about Vite built-ins, not a leaked project secret.
