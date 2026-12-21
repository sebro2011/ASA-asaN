# Build, verify and release

The local version is 4.0.0 on the preview channel. There is no deployment or migration in this delivery. The public labs need no new paid service, account or API key.

## Local production check

Use a recent Node 22 LTS patch or Node 24 with npm. The verification environment used Node 24.22.3. Use the repository root.

```sh
npm ci
npm run lint
npm run test:v4
npm test
npm run build
NODE_ENV=production TRUST_PROXY=0 PORT=4173 npm start
```

The suite includes a production build security test. Run builds one at a time so that two processes cannot replace dist during inspection. The production build bundles server/vercelEntry.ts into the tracked api/index.js, builds the SPA and applies the PWA budget check. Include the regenerated adapter when reviewing the code. After committing in an authorized workflow, CI compares it with a fresh build.

Open `http://127.0.0.1:4173/explore/labs`. For development use `npm run dev`. The Express start command serves built assets if dist exists. Production security headers and browser write checks require NODE_ENV=production.

## Optional browser and science QA

The browser runner uses only localhost and runs a second browser context for the offline check. It requires Chromium, playwright-core and axe-core. From a second shell with the production server listening, install tools outside the application dependency tree.

```sh
npm install --prefix ../cosmora-qa --ignore-scripts playwright-core@1.66.1 axe-core@4.14.1
QA_MODULES=../cosmora-qa CHROMIUM=/usr/bin/chromium PORT=4173 npm run test:v4:browser
node --import tsx scripts/benchmark-v4.mjs
npm run test:reality-lab
npm audit
```

The QA server should have no production credentials or production database connection. The automated survey-failure case deliberately blocks remote calls. To check live reads separately, resolve Sirius, query Gaia at the Orion Nebula, switch survey bands, search M31 in NASA images, and check DOI `10.1103/PhysRevLett.116.061102`. Compare results with the source metadata. The embedded atlas requires WebGL and permitted third-party storage. Use the direct Aladin Lite link when storage is restricted.

## Configuration

- Refer to [the environment template](../../.env.example) and existing server documentation. Keep secret values in the host secret store. Do not copy server-only keys to VITE_ variables or client code. Empty keys are sufficient for the new public tools.
- Direct Express hosting uses TRUST_PROXY=0. With a proxy, set trust to the verified ingress topology and confirm independent clients receive separate rate-limit buckets. Restrict CORS_ORIGINS to controlled hosts. Keep HTTPS, the origin guard and the CSP in server/securityHeaders.ts and vercel.json aligned.
- The API requires outgoing HTTPS to gea.esac.esa.int, mast.stsci.edu, images-api.nasa.gov and api.crossref.org for these lookups. Browser survey features contact aladin.cds.unistra.fr, alasky.cds.unistra.fr and the atlas's selected survey hosts. No geolocation permission is needed.
- Optional signed-in experiment suggestion reuses the existing NOVA local server configuration. See [local inference](../nova/LOCAL_MODEL_SERVER.md). Supply a locally available model through an operator-controlled Ollama or llama.cpp runtime on the same server as the API. Serverless loopback cannot reach a user's laptop. Leave it unset for device inference and selection rules.
- No new SQL is required. Existing workspace, Guardian, service and community features retain their own configuration and authentication. Review the existing Vercel cron entries and Supabase policies separately. Never apply migrations, rollback scripts or seed data as part of this release.

## After explicit release authorization

1. Review source, lockfile metadata, tests, generated adapter, optional service configuration and CSP changes. Verify the deployment platform's Node runtime, build command `npm run build`, output `dist`, and the existing API and SPA rewrites.
2. Use an isolated staging environment with nonproduction credentials. Test direct fragment links, one exported and reimported passport, light and dark modes, offline launch, failed providers, a real low-end phone, keyboard navigation, signed-in behavior and recovery on WebGL context loss. Validate the astronomy service terms and survey attribution.
3. For an approved production release, use the existing project workflow and preserve the previous application artifact. Confirm /api/health, no-store on sensitive routes, the new service worker and versioned client assets. Recheck base routes and user access without modifying stored records.
4. If needed, restore the previous server and matching static assets together. Let the prior worker update normally. Do not clear browser data or drop any database tables. Export active lab sessions before reloading.
