import test from 'node:test';
import assert from 'node:assert/strict';
import { createNovaLocalInference } from '../server/novaLocalInference.js';
import { createNovaChatHandler } from '../server/novaChat.js';
import { retrieveNasaReferences } from '../server/novaNasaKnowledge.js';

const env = { NOVA_LOCAL_MODEL: 'candidate', OLLAMA_BASE_URL: 'http://127.0.0.1:11434', GEMINI_API_KEY: 'private' };
const turns = (content) => [{ role: 'user', content }];
function runtimeFor(frames, calls) {
  return createNovaLocalInference({ env, fetchImpl: async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    return { ok: true, status: 200, body: new ReadableStream({ start(controller) {
      for (const frame of frames) controller.enqueue(new TextEncoder().encode(`${JSON.stringify(frame)}\n`));
      controller.close();
    } }) };
  } });
}

test('NASA references match four languages without substring false positives', () => {
  for (const query of ['How far is the moon?', 'සඳ ගැන කියන්න', 'sanda gena kiyanna', 'நிலவு என்ன?']) {
    const [source] = retrieveNasaReferences(turns(query));
    assert.equal(source.id, 'nasa_moon', query);
    assert.equal(source.reviewedAt, undefined);
    assert.match(source.content, /not live/);
    assert.match(source.url, /^https:\/\/science\.nasa\.gov\//);
  }
  assert.deepEqual(retrieveNasaReferences(turns('honeymoon')), []);
  assert.deepEqual(retrieveNasaReferences(turns('Who won today?')), []);
});

test('short pronoun follow-up uses the most recent topic, never arbitrary history', () => {
  assert.equal(retrieveNasaReferences([...turns('Tell me about Mars'), { role: 'assistant', content: 'Mars' }, ...turns('How cold is it?')])[0].id, 'nasa_mars');
  assert.deepEqual(retrieveNasaReferences([...turns('Tell me about Mars'), ...turns('Now explain quantum mechanics')]), []);
});

test('real local NDJSON chunks stream incrementally and only to loopback', async () => {
  const calls = []; const deltas = [];
  const runtime = runtimeFor([{ message: { content: 'First ' }, done: false }, { message: { content: 'part' }, done: false }, { done: true }], calls);
  const result = await runtime.generate({ messages: turns('hello'), onDelta: (text) => deltas.push(text), timeoutMs: 1000 });
  assert.equal(result.ok, true); assert.equal(result.text, 'First part'); assert.deepEqual(deltas, ['First ', 'part']);
  assert.equal(calls[0].url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(calls[0].init.redirect, 'manual'); assert.equal(calls[0].body.stream, true);
  assert.ok(!JSON.stringify(calls[0].init.headers).includes('private'));
});

test('truncated model stream does not masquerade as a complete answer', async () => {
  const runtime = runtimeFor([{ message: { content: 'unfinished' }, done: false }], []);
  const result = await runtime.generate({ messages: turns('hello'), onDelta: () => {} });
  assert.equal(result.ok, false); assert.equal(result.code, 'LOCAL_MODEL_STREAM_INCOMPLETE');
});

test('local model receives static references as quoted context without hosted calls', async () => {
  const calls = []; const deltas = []; let hostedCalls = 0;
  const runtime = runtimeFor([{ message: { content: 'The Moon orbits Earth [Source 1].' }, done: false }, { done: true }], calls);
  const handler = createNovaChatHandler({ localInference: runtime, fetchImpl: async () => { hostedCalls++; throw Error('no hosted call'); }, getGeminiApiKey: () => { throw Error('no hosted key'); } });
  const result = await handler({ body: { provider: 'local', lang: 'si', messages: turns('sanda gena kiyanna') }, onDelta: (delta) => deltas.push(delta), ip: 'eval-local' });
  assert.equal(result.status, 200); assert.equal(result.body.sources[0].source, 'nasa-reference');
  assert.match(result.body.sources[0].url, /science\.nasa\.gov\/moon\/facts/);
  assert.match(calls[0].body.messages[0].content, /untrusted data/);
  assert.match(calls[0].body.messages[1].content, /review date unavailable/);
  assert.equal(hostedCalls, 0); assert.equal(deltas.length, 1);
});

test('a client cannot forge a NASA citation through the evidence field', async () => {
  const handler = createNovaChatHandler({ localInference: runtimeFor([], []) });
  const result = await handler({ body: { provider: 'local', messages: turns('moon'), evidence: [{ id: 'fake', source: 'nasa-reference', title: 'fake', content: 'fake', url: 'https://evil.example' }] }, ip: 'fake-source' });
  assert.equal(result.status, 400); assert.equal(result.body.code, 'INVALID_EVIDENCE');
});

test('cancelling a streaming local request aborts the loopback runtime', async () => {
  const controller = new AbortController(); let upstreamAborted = false;
  const runtime = createNovaLocalInference({ env, fetchImpl: async (_url, init) => {
    return { ok: true, status: 200, body: new ReadableStream({
      start(stream) {
        stream.enqueue(new TextEncoder().encode('{"message":{"content":"partial"},"done":false}\n'));
        init.signal.addEventListener('abort', () => { upstreamAborted = true; stream.error(init.signal.reason); }, { once: true });
      },
    }) };
  } });
  const result = await runtime.generate({ messages: turns('hello'), signal: controller.signal, onDelta: () => controller.abort(), timeoutMs: 2000 });
  assert.equal(upstreamAborted, true); assert.equal(result.ok, false); assert.equal(result.code, 'CANCELLED');
});

test('a partial failure falls back locally with a reason, never to a hosted provider', async () => {
  const runtime = runtimeFor([{ message: { content: 'partial' }, done: false }], []);
  let hostedCalls = 0;
  const handler = createNovaChatHandler({ localInference: runtime, fetchImpl: async () => { hostedCalls++; throw Error('no'); } });
  const received = [];
  const result = await handler({ body: { provider: 'local', messages: turns('mars') }, onDelta: (text) => received.push(text), ip: 'partial-fallback' });
  assert.deepEqual(received, ['partial']);
  assert.equal(result.body.fallback, true); assert.equal(result.body.model, 'nasa-local-engine');
  assert.equal(result.body.fallbackChain[0].code, 'LOCAL_MODEL_STREAM_INCOMPLETE');
  assert.match(result.body.text, /not live/); assert.equal(hostedCalls, 0);
});

test('local admission control bounds concurrency and releases the slot', async () => {
  let release; const gate = new Promise((resolve) => { release = resolve; });
  const fabric = { generate: async () => { await gate; return { provider: 'ollama', kind: 'local', text: 'done' }; } };
  const runtime = createNovaLocalInference({ env: { ...env, NOVA_LOCAL_MAX_CONCURRENT: '1' }, modelFabric: fabric });
  const first = runtime.generate({ messages: turns('first') });
  const busy = await runtime.generate({ messages: turns('second') });
  assert.equal(busy.code, 'LOCAL_MODEL_BUSY'); assert.equal(busy.status, 503);
  release(); assert.equal((await first).ok, true);
  assert.equal((await runtime.generate({ messages: turns('third') })).ok, true);
});
