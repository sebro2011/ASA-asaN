# COSMORA V4 — Beyond Exploration

Open **Science Labs** at `/explore/labs` for Universe X, black holes, telescope surveys, NOVA Scientist and Mars. Choose **All labs** to reach the other experiments. [Development report](docs/v4/REPORT.md) · [Methods](docs/v4/SCIENCE.md) · [Deployment](docs/v4/DEPLOYMENT.md).

Explore NASA imagery, the space station, planetary science and missions in English,
සිංහල and தமிழ். Switch between Earth, the Moon and Mars on the home page.
The Moon calendar estimates phase and illumination at 20:00 local time using a
mean lunar cycle. It does not predict moonrise, local visibility or eclipses.

Select **Lunar eclipses** on the home page or open `/explore/labs#eclipses`.
Choose Colombo, Kandy, Jaffna or Galle, then play an eclipse, drag the timeline
or select a stage. Times use Sri Lanka Standard Time. You can save the part
of an upcoming eclipse when the Moon is above your horizon to the Observing Plan
on this device. The [eclipse model](docs/v4/SCIENCE.md#lunar-eclipses) runs offline
after the app finishes installing its service worker.

**NOVA** runs a built-in science guide in the browser. Ask “Why is Mars red?”,
then “Compare it with Earth”, or try “What would I weigh on the Moon at 60 kg?”.
The guide combines topic matching, reference facts and calculations. Chat
history stays in this browser profile. Clearing site data removes local history.
The server chat endpoint still requires a verified session for provider access.
Adding a server key alone will not switch the device workspace to a cloud model.

After the production service worker finishes installing over HTTPS or localhost,
the main explorer, Moon calendar, language packs and device chat work offline.
Live feeds require a connection. Audio starts only on request. The selected mix,
volume and preference for interaction sounds persist across visits.

- **Frontend:** React 19, Vite 8, TypeScript, Tailwind 4, three.js, i18next
- **Server:** Express 4 on Node 22, TS via `tsx`; the same app is exported for
  Vercel (`api/index.js`, built by esbuild from `server/vercelEntry.ts`)
- **Storage:** Browser storage for the device workspace. Supabase integrations are optional on the server.

---

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/welcome.webp" alt="First-visit welcome screen with the Earth-from-orbit artwork and language picker" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/home.webp" alt="Home page: 'Our home in orbit' hero with the live 3D Earth, Earth/Moon/Mars switcher and Moon calendar" width="100%"></td>
  </tr>
  <tr>
    <td><sub><b>First visit</b> — welcome overlay, English / සිංහල / தமிழ், one tap to enter.</sub></td>
    <td><sub><b>Home</b> — 3D Earth hero, switchable to the Moon and Mars, with tonight's Moon phase.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/science-labs.webp" alt="Science Labs, Universe X tab: Newtonian N-body sandbox with orbit canvas and initial-condition controls" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/earth-lab.webp" alt="Earth Intelligence Lab with place picker, satellite imagery, climate history and compare tools" width="100%"></td>
  </tr>
  <tr>
    <td><sub><b>Science Labs</b> — Universe X N-body sandbox, with black holes, telescope, NOVA Scientist and Mars labs behind it.</sub></td>
    <td><sub><b>Earth Intelligence Lab</b> — NASA POWER climate history, GIBS imagery and place comparison for any coordinates.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/orbital-tracking.webp" alt="Orbital tracking: spacecraft selector and interactive map showing the ISS over Africa, with its live card" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/space-lab-3d.webp" alt="3D Space Lab: Planet Earth (Terra) model with orbital velocity, distance, diameter and period cards" width="100%"></td>
  </tr>
  <tr>
    <td><sub><b>Orbital tracking</b> — ISS and tracked satellites on an interactive map; propagates the orbit when upstream is unreachable.</sub></td>
    <td><sub><b>3D Space Lab</b> — planets, NASA spacecraft, 360° sky star map and phone AR, each with plain-language facts.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/nova-workspace.webp" alt="NOVA workspace Mission Control in dark theme with the chat composer and quick actions" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/mobile-home.webp" alt="Mobile home page at 390 px wide: Earth hero, actions and bottom navigation" width="100%"></td>
  </tr>
  <tr>
    <td><sub><b>NOVA workspace</b> — Mission Control chat, Reality Lab, Forge and Guardian in one dark-theme shell.</sub></td>
    <td><sub><b>Mobile</b> — the same explorer at 390 px: bottom navigation, no horizontal scroll.</sub></td>
  </tr>
</table>

The gallery is generated, not hand-taken: run `npm run dev` in one terminal and
`npm run screenshots` in another, and `scripts/screenshots.mjs` rewrites every
file in `docs/screenshots/` (Playwright or `puppeteer-core`; nothing is
downloaded automatically). Set `BASE_URL=https://cosmorax.vercel.app` to capture
the deployment instead, or `SHOT_ONLY=home,earth-lab` to retake a subset.

These frames were captured at 1440×900 (mobile 390×844) from a local build whose
outbound network was restricted. Panels that need a live feed therefore show
their documented "unavailable" states — the Earth Lab climate cards, for example
— instead of NASA values. Capture against a networked build when the published
gallery should show live data.

---

## Quick start

```bash
npm install
cp .env.example .env      # every variable is documented there; all are optional
npm run dev               # http://localhost:3000 (Vite middleware + API)
```

Production-style run and checks:

```bash
npm run build             # bundles server/vercelEntry.ts → api/index.js, then Vite
npm start                 # tsx server.ts (serves dist/ if it exists)
npm run lint              # tsc --noEmit — must stay clean
npm test                  # Typecheck and run all automated suites
```

Requires Node 22+. `npm start` uses `tsx` because Node's type stripping cannot
transform TypeScript parameter properties.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Express + Vite dev middleware on `PORT` (default 3000) |
| `npm start` | Production mode: static `dist/` + API |
| `npm run build` | Server bundle + client build |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | lint + every suite (API, APOD, Earth, NOVA, videos, news, community, workspace, NASA, Guardian, Forge, rate limiting) |
| `npm run test:guardian` | Fleet diagnostics suite only (56 tests) |
| `npm run screenshots` | Regenerate `docs/screenshots/` for the README (needs `npm run dev` plus Playwright or `puppeteer-core`) |
| `npm run check:apis` · `verify:earth` · `verify:explore` | Optional live probes (need outbound network) |

## How the API is organised

| Prefix | Purpose |
| --- | --- |
| `/api/nova/*` | Chat, config, diagnostics, L.I.F.E. local engine |
| `/api/earth/*` | POWER proxy, GIBS tiles/domains, grounded analyst |
| `/api/news`, `/api/space-videos`, `/api/community` | Spaceflight news, papers, CosmoVision |
| `/api/mars`, `/api/apod`, `/api/neows`, `/api/epic`, `/api/solar-weather` | NASA data proxies with caching |
| `/api/forge/*` | [NOVA Hypothesis Forge](docs/nova/FORGE_GUIDED_RESEARCH.md) (statistics, connectors, research) |
| `/api/guardian/*` | Dependency diagnostics — see [`docs/audits/COSMORA_GUARDIAN.md`](docs/audits/COSMORA_GUARDIAN.md) |

Every AI key is read server-side only. No key is ever sent to the browser, put in a
URL, or written to a log; upstream bodies are scrubbed before they leave the server.

## Historical verification before V4

See the [V4 test report](docs/v4/TESTS.md) for current results.

| Claim | Status |
| --- | --- |
| 67 suites / 819 tests, `tsc` clean, build reproducible | verified in this environment on 2026-11-13 |
| Bilingual parity — 1,732 keys in en/si/ta, 0 missing | verified by script |
| Guardian fleet behaviour (breakers, budgets, lease, recovery) | verified with two coordinators over one store — not multi-region |
| Live NASA / Gemini / OpenRouter / Supabase reachability | **not verified here** (egress restricted); see `docs/API_STATUS_REPORT.md` |
| Supabase migration for the Guardian | written, **not applied** (needs approval) |
| Browser-level rendering | jsdom in the suites; the gallery above is captured in headless Chromium — see `docs/screenshots/` |

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/README.md`](docs/README.md) | **Documentation index — start here** |
| [`docs/audits/MASTER_AUDIT_REPORT.md`](docs/audits/MASTER_AUDIT_REPORT.md) | Current audit: 2 critical + 8 major findings, what was fixed, what needs a decision |
| [`docs/audits/PHASE3_AUDIT_2026-11-18.md`](docs/audits/PHASE3_AUDIT_2026-11-18.md) | Latest pass: bounded rate-limit state, science/provenance repairs (D17–D30), pull-request triage, live API status |
| [`docs/TECHNICAL_ARCHITECTURE.md`](docs/TECHNICAL_ARCHITECTURE.md) | System architecture |
| [`docs/API_STATUS_REPORT.md`](docs/API_STATUS_REPORT.md) | Every route: source, cache, failure mode, live status |
| [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md) | What was run, and what it proves |
| [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) | Limits, stated plainly |
| [`docs/DEVELOPMENT_CHANGELOG.md`](docs/DEVELOPMENT_CHANGELOG.md) | Dated changes with their verification |
| [`docs/NOVA_NEXUS_ARCHITECTURE.md`](docs/NOVA_NEXUS_ARCHITECTURE.md) | NOVA engine and provider fabric |

## Deployment

Vercel builds with `npm run build` and serves `api/index.js` for `/api/*`; all other
paths fall through to the SPA (`vercel.json`). Set only the variables you need —
`.env.example` marks which are public, which are server-only, and which must be a
service-role key. Do not deploy the Guardian migration or cron entry without
reading its limitations first.

## NOVA science training

The bundled classifier learns a weighted TF–IDF profile for each of 24 topics.
The [training set](scripts/science/lessons.json) includes source URLs, 96 short
NASA Science excerpts, 231 labelled queries and English, Sinhala and Tamil
summaries. Examples include Singlish. It uses a fixed snapshot. Chats never
enter the training set. The browser runs the model locally and links to NASA.
Try “aurora hadenne kohomada?” followed by “තව කියන්න” for the source excerpt.

To update a lesson, review its linked page, edit the excerpts, examples and
translations, then run `npm run train:science` and `npm run test:workspace-chat`.
Commit the regenerated model and run `npm run build` to refresh the API bundle.
Tests check reproduction, training coverage, new prompts and ambiguous topics.
The model selects reviewed answers. A configured local language model can use
the same material as reference context. Its own weights remain unchanged.

## CosmoVision, AR and Earth Lab

- `/cosmovision?view=shorts` lists the newest videos first, followed by six
  packaged [NASA clips](docs/SCIENCE_MEDIA.md); a `?clip=` link opens with its
  clip on top. Press Play, choose a thumbnail or swipe horizontally. Clips load
  on demand. YouTube availability and embed restrictions still apply to the
  external feed.
- `/explore/ar?model=jwst` opens the spacecraft viewer. Use HTTPS and a compatible
  phone for AR. The QR code encodes a catalog URL locally. Camera permission
  is requested by the device when launching AR. The 3D view works separately.
- In `/explore/earth`, enter a place or coordinates such as `6.9271, 79.8612`.
  The comparison uses earlier years of the same month from the available NASA
  POWER series. Missing observations are excluded. The CSV contains all 12
  months, units, baseline counts and differences. These are grid estimates.
