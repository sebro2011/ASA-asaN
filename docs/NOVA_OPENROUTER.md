# NOVA AI — Local, Gemini, and OpenRouter setup

NOVA uses a same-origin chat API: `POST /api/nova/chat`. Vercel serves the shared handler through the bundled Express entry at `api/index.js`; the local Express server exposes the same handler during `npm run dev`. The bundled local space engine is available when no hosted-provider API keys are configured.

## Authentication

Every NOVA chat POST alias (`/api/nova/chat`, `/api/chat`, `/api/openrouter/chat`, and `/api/nasa-ai`) requires a valid Supabase Auth access token. The server verifies it with Supabase Auth before chat validation or provider/local-engine work; it never trusts a client-supplied user ID or unverified token claims. This applies to Auto, Local, Gemini, OpenRouter, and Arena. Missing or invalid sessions receive `401`; unavailable or invalid server-side Supabase auth configuration receives `503`.

The Workspace client reads the active session and sends its token only as `Authorization: Bearer …`, never in the JSON body. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or the documented legacy anon-key name) for sign-in. Chat authentication uses the public/publishable key, not a service-role key.

## Provider modes

The NOVA chat provider selector offers:

- **Auto** — tries configured online providers in this order: OpenRouter, then Gemini. If neither is configured or both fail, NOVA answers with the bundled local space-knowledge engine.
- **Local** — runs the bundled space-knowledge engine through the same-origin chat API without calling a hosted model provider. It still requires a verified Workspace session and an available chat server.
- **Gemini** — sends chat requests to Google Gemini using `GEMINI_API_KEY`.
- **OpenRouter** — sends chat requests to OpenRouter using `OPENROUTER_API_KEY` and the selected model.

The UI receives only provider availability flags from `GET /api/nova/config`; it never receives API key values. NOVA does not log conversation prompts or key values. When Auto falls back to the local engine, the response is labeled **NOVA Local Space Engine** rather than presented as a Gemini/OpenRouter answer. The built-in engine is a deterministic, trilingual NASA/space knowledge and intent engine—not a downloaded local LLM.

## Configure keys

### Local development

Copy `.env.example` to an ignored `.env` file. Configure Supabase Auth for Workspace sign-in, then add one or more server-only provider keys if you want hosted models:

```dotenv
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_PUBLISHABLE_KEY="sb_publishable_…"
GEMINI_API_KEY="your-gemini-key"
OPENROUTER_API_KEY="your-openrouter-key"
```

Do not add `VITE_` or `NEXT_PUBLIC_` prefixes to server-only provider keys. Restart `npm run dev` after changing the environment. Provider keys are optional: signed-in users can still use Local and Auto modes with the bundled engine. Supabase Auth configuration is required for every NOVA chat mode.

### Vercel

In **Vercel → Project → Settings → Environment Variables**, configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` for Workspace sign-in, and add `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or both when you want hosted providers. Keep provider keys server-side; never put them in client-side code, browser storage, or frontend-prefixed variables. After changing environment variables, redeploy so the new function runtime receives them.

## Models and routing

Defaults are `gemini-3.8-flash` and OpenRouter's `openrouter/free` router. Set `NOVA_GEMINI_MODEL` or `NOVA_OPENROUTER_MODEL` server-side to override either model. The OpenRouter key can be used with any model available to that key; free-model availability and rate limits can vary.

## Limits and privacy

- Requests are limited to 24 KiB, 12 messages, 4,000 characters per message, and 20 KiB total message content.
- The in-memory limiter allows 8 NOVA requests per IP per minute per warm server process. For a public deployment-wide quota, configure a distributed rate limiter at the hosting layer.
- Chat content is sent only to the selected online provider. Local mode does not make a provider request. Avoid sending sensitive personal information; provider and hosting data-handling policies still apply.
- Provider keys are read from the server environment and are not returned by `/api/nova/config` or `/api/nova/chat`.
