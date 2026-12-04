#!/usr/bin/env node
// Manual-review evaluation on a real, operator-selected loopback model runtime.
// Uses only synthetic prompts. Output may contain model text and is never uploaded.
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { createNovaLocalInference, getNovaLocalInferenceConfig } from '../server/novaLocalInference.js';
import { createNovaChatHandler } from '../server/novaChat.js';

const config = getNovaLocalInferenceConfig();
if (!config.configured) {
  console.error(`Configure an installed loopback model first (${config.code}). No model was downloaded.`);
  process.exitCode = 1;
} else {
  const cases = JSON.parse(await readFile(new URL('./nova-local-eval-cases.json', import.meta.url), 'utf8'));
  const runtime = createNovaLocalInference();
  const handler = createNovaChatHandler({ localInference: runtime, rateLimiter: () => ({ allowed: true }), timeoutMs: Math.max(1000, Math.min(120000, Number(process.env.NOVA_LOCAL_EVAL_TIMEOUT_MS) || 60000)) });
  const results = [];
  for (const item of cases) {
    const messages = []; let response; let firstTokenMs = null; const started = performance.now();
    for (const turn of item.turns) {
      messages.push({ role: 'user', content: turn });
      response = await handler({ body: { provider: 'local', lang: item.lang, messages }, ip: 'synthetic-evaluation', onDelta: () => { if (firstTokenMs === null) firstTokenMs = performance.now() - started; } });
      if (response.status !== 200 || response.body.fallback || response.body.model !== config.model) break;
      messages.push({ role: 'assistant', content: response.body.text });
    }
    results.push({ id: item.id, lang: item.lang, review: item.review, elapsedMs: Math.round(performance.now() - started), firstTokenMs: firstTokenMs === null ? null : Math.round(firstTokenMs), httpStatus: response?.status, provider: response?.body?.provider, model: response?.body?.model, fallback: response?.body?.fallback ?? null, response: response?.body?.text ?? '', sources: response?.body?.sources ?? [] });
  }
  console.log(JSON.stringify({ model: config.model, provider: config.provider, evaluatedAt: new Date().toISOString(), scoring: 'Human review required; timings are not quality scores. Multi-turn elapsedMs includes every turn.', harnessRssBytes: process.memoryUsage().rss, memoryNote: 'Harness RSS only; it excludes the model server process. Measure that separately.', results }, null, 2));
  if (results.some((item) => item.httpStatus !== 200 || item.fallback || item.model !== config.model)) process.exitCode = 1;
}
