#!/usr/bin/env node
// Operator-only: pull an Ollama model on the model server, never from a public route.
import { isLoopbackModelEndpoint } from '../server/novaLocalInference.js';

const model = process.argv[2];
const endpoint = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
if (!model || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/.test(model) || !isLoopbackModelEndpoint(endpoint)) {
  console.error('Usage: node scripts/pull-nova-local-model.mjs <model-id> (OLLAMA_BASE_URL must be loopback)');
  process.exitCode = 1;
} else {
  const abort = new AbortController();
  process.once('SIGINT', () => abort.abort());
  try {
    const response = await fetch(`${endpoint}/api/pull`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'manual',
      body: JSON.stringify({ model, stream: true }), signal: abort.signal,
    });
    if (!response.ok || !response.body) throw new Error(`Ollama returned HTTP ${response.status}`);
    let buffer = '';
    const decoder = new TextDecoder();
    let succeeded = false;
    for await (const bytes of response.body) {
      buffer += decoder.decode(bytes, { stream: true });
      if (buffer.length > 100_000) throw new Error('Unexpected pull response');
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
        if (!line.trim()) continue;
        const frame = JSON.parse(line);
        if (frame.error) throw new Error('Ollama reported a model pull error; inspect the server logs.');
        const total = Number(frame.total), completed = Number(frame.completed);
        const percent = total > 0 && Number.isFinite(completed) ? ` ${Math.min(100, Math.floor(completed / total * 100))}% (${completed}/${total} bytes)` : '';
        const status = typeof frame.status === 'string' ? frame.status.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 100) : 'working';
        console.log(`${status}${percent}`);
        if (frame.status === 'success') succeeded = true;
      }
    }
    if (!succeeded) throw new Error('Model pull ended without a success confirmation.');
    console.log('Model installed on the server. Evaluate it before enabling it for users.');
  } catch (error) {
    console.error(abort.signal.aborted ? 'Pull cancelled.' : `Pull failed: ${error.message}`);
    process.exitCode = 1;
  }
}
