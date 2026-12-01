# COSMORA V3 — Phase 11.2 Security Review (NASA key and client exposure)

Branch `arena/a0cc156d-asa-asan`. No secret value was read, printed or stored in this review.
Only variable names, file locations and build-output text were examined.

## 1. Question

Is the NASA key (`NASA_API_KEY`, and the misleadingly named `NEXT_PUBLIC_NASA_API_KEY`) a secret
or a public identifier, and is it exposed to the browser?

## 2. Determination

**Treat it as a secret.** Evidence:

- NASA's API service is api.data.gov. Its developer manual states the key "uniquely identifies
  you" and "should be kept private and should not be shared"
  (https://api.data.gov/docs/developer-manual/). The NASA API documentation issues a
  per-user key by email signup (https://api.nasa.gov/).
- The repo's own guardian list already classifies both names as secrets:
  `server/guardian/security.ts` `SECRET_ENV_NAMES` includes `NASA_API_KEY` and
  `NEXT_PUBLIC_NASA_API_KEY`.
- Only the shared `DEMO_KEY` is public in the sense that it is published in the code. It is a
  rate-limited shared key, not an identity credential.

The `NEXT_PUBLIC_` prefix is a naming hazard. Frameworks such as Next.js inline variables with
that prefix into client code, so a developer could reasonably assume it is meant for the browser.
In this codebase it is not inlined (see §3), but the name should not be used for new code.

## 3. Where the key is read

| Location | Runs in | Read |
|---|---|---|
| `server/nasaRoutes.ts` (lines ~764, 893, 972) | Server (Express/Vercel functions) | `NEXT_PUBLIC_NASA_API_KEY \|\| NASA_API_KEY \|\| 'DEMO_KEY'` |
| `server/marsPhotos.ts` (line ~176) | Server | same fallback chain |
| `server/guardian/providers.ts` (line ~122) | Server | `NASA_API_KEY \|\| NEXT_PUBLIC_NASA_API_KEY` |
| `server/forgeRoutes.ts` (line ~88), `server/forge/scienceConnectors.ts` | Server | `NASA_API_KEY` |
| `api/index.js` | Server bundle (regenerated from `server/`) | same as above |
| `src/utils/nasaApiClient.ts` | Browser | **only** the literal `DEMO_KEY` |
| `src/pages/home/homeData.ts` (line ~245) | Browser | a user-facing message that names the variable; no value |

## 4. Client-bundle verification

Commands run: `npm run build` (exit 0; `check:pwa` ok, 104 precache entries) and a grep of
`dist/` for the variable names and the `api_key=` literal.

- `dist/` contains **no** key value. The only `api_key=` literal in the bundle is
  `api_key=DEMO_KEY`, which is the public demo key.
- One chunk, `dist/assets/ExploreAppRoute-*.js`, contains the string
  "setting NASA_API_KEY restores the live feed". This is a user-facing message, not a value.
  It is reported here so the finding is not hidden.
- `vite.config.ts` has no `envPrefix` for NASA and no `define` for these names. Vite exposes
  only `VITE_*` variables to client code by default, so `NASA_API_KEY` and
  `NEXT_PUBLIC_NASA_API_KEY` are not inlined. This matches the grep result.

Sandbox environment at review time: `NASA_API_KEY`, `NEXT_PUBLIC_NASA_API_KEY` and
`VITE_NASA_API_KEY` are all **unset**. The deployed environment was not inspected, so the
production configuration is unverified.

## 5. Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| S-11.2-1 | Info | No client exposure found in source or build output. | Verified (build + grep) |
| S-11.2-2 | Low | `NEXT_PUBLIC_NASA_API_KEY` is read by server code as a fallback. The name suggests a public value and invites a future client-side use. | Documented. Not renamed, to keep existing deployments working. |
| S-11.2-3 | Low | Three server files duplicate the fallback chain with different precedence (`NEXT_PUBLIC_` first in `nasaRoutes.ts` and `marsPhotos.ts`; `NASA_API_KEY` first in `providers.ts`). | Documented. Not changed in this phase. A single helper is recommended. |
| S-11.2-4 | Info | The browser code has no NASA key path and cannot send a non-demo key. | Verified by reading `nasaApiClient.ts` |

No code was changed for this review. Changing the environment variable reads would alter how
existing deployments resolve their key, so that change needs an explicit decision, not a silent edit.

## 6. Recommendations (not implemented)

1. Document `NASA_API_KEY` as the only canonical name; keep `NEXT_PUBLIC_NASA_API_KEY` as a
   deprecated fallback with a log warning.
2. Consolidate the fallback chain into one server helper.
3. Keep every NASA route on the server; do not add `VITE_` or `NEXT_PUBLIC_` NASA variables.
