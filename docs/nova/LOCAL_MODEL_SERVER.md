# NOVA local model — server operator guide

## What this is (and is not)

Local chat means the **NOVA API and model runtime are on the same operator-owned
server**, with the runtime reachable only on literal loopback. The user's
browser sends the conversation to the site/API server; it is not on-device
inference. Local mode never falls through to Gemini, Arena or OpenRouter. An optional,
separately entered NASA Images and NASA Science search sends those explicit search terms (not the
chat history) to NASA; leaving that field empty sends nothing to NASA for this chat search. Device
library excerpts can be included; private cloud-library search is disabled for
Local. Signed-in chat history may still sync according to the user's settings.
Use TLS to the browser, restrict logs/retention and disclose the server operator's
privacy policy. This does not guarantee what a host or machine administrator does.

Vercel's serverless loopback is **not** a connection to a separate Ollama host.
No inference server or paid hosting is provisioned by this change. For a site
using Vercel, arrange an authenticated same-origin gateway/reverse proxy for the
chat API to a standalone NOVA API + runtime on the model machine, or host the
whole application on that machine. Preserve streaming and `Cache-Control:
no-store` through the proxy. Never expose Ollama/llama.cpp ports to the internet
or weaken the loopback guard. Set up TLS, authentication/abuse controls, request
limits, monitoring and firewall rules before serving users. Per-process limits
alone do not protect a multi-worker or multi-instance deployment.

## Setup and candidate selection

1. On the target machine, run `python3 scripts/nova_hardware_preflight.py`.
   Choose an Ollama or llama.cpp runtime and a model compatible with the available
   CPU/GPU, memory and licence. A quantized small multilingual candidate such as
   `qwen2.5:3b` is a **candidate**, not a quality guarantee. Compare alternatives
   and review Sinhala, Singlish and Tamil results with fluent reviewers.
2. Install the runtime through its official operator instructions. Keep Ollama
   listening on `127.0.0.1:11434` only. On the server, install the candidate with
   `npm run pull:nova-local -- qwen2.5:3b`. The operator-only command displays
   the progress Ollama reports; users do not download weights. This command may
   use the internet from the model server and can require significant disk space.
   No chat prompts are sent in this installation request. Ctrl-C cancels the pull.
3. Set server-only environment variables, for example:

   ```dotenv
   NOVA_CHAT_LOCAL_PROVIDER=ollama
   NOVA_LOCAL_MODEL=qwen2.5:3b
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   NOVA_LOCAL_TIMEOUT_MS=60000
   NOVA_LOCAL_MAX_CONCURRENT=2
   ```

   Start the standalone NOVA application on the same machine (`npm run build`,
   then `NODE_ENV=production npm start`) behind the secured gateway. Runtime
   endpoints are deliberately restricted to literal loopback; a redirect to a
   remote service is blocked. llama.cpp and OpenAI-compatible local endpoints
   can instead be configured with the variables in `.env.example`.

4. Run `npm run eval:nova-local > local-eval.json` on that machine. The suite
   runs synthetic astronomy, false-premise, follow-up and unknown questions in
   English, Sinhala, Singlish and Tamil. Review each answer against its rubric;
   execution alone **does not** assert linguistic quality or factual accuracy.
   Record first-token and total elapsed times. `harnessRssBytes` measures the
   evaluation process, **not** the model: separately record the Ollama/llama.cpp
   process's peak RSS/VRAM and the hardware, model version and quantization.
   Reports contain generated text; do not commit them. Remove reports when done.

Local-model failures, timeouts, truncated streams and a busy server fall back to
an explicitly labelled built-in topic summary or matching sources, not a hosted
model. `NOVA_LOCAL_TIMEOUT_MS` is bounded to 1–120 seconds for standalone chat;
on Vercel it is capped at 24 seconds. `NOVA_LOCAL_MAX_CONCURRENT` is capped at
1–8, per process. Configure reverse-proxy timeouts long enough for your limit and
streaming. Disconnecting/Stop aborts the streaming model request.

## Grounding and limitations

Local-model chat retrieves up to two curated NASA Science reference
snapshots for Moon, Mars, Webb and black holes (see `server/novaNasaKnowledge.js`)
without sending the question to NASA or any search provider. Each reference
includes its URL and is labelled static, not live; a reliable review date was not recorded. Short explicit
pronoun follow-ups can inherit the previous user topic. This is a small lexical
index, not a comprehensive or live NASA search; no model can be guaranteed to
cite correctly. Review sources periodically; this static snapshot does not
advance automatically. Other user-provided excerpts are untrusted and cannot
claim to be NASA references.

The existing browser cache path can provide genuinely cached NASA observations
with UTC retrieval timestamps, explicitly marked not live. Missing or outdated
snapshots must not be presented as current. Optional live NASA media archive and NASA Science article
searches are documented in `docs/nova/NASA_CHAT_SEARCH.md`. The model can still hallucinate, misunderstand a language,
or mishandle an instruction: benchmark and human-review before enabling it.
