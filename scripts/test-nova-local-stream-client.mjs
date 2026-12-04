import test from 'node:test';
import assert from 'node:assert/strict';
import { sendChat } from '../src/workspace/chat/chatClient.ts';
import { citedSources, withCitationReferences } from '../src/workspace/chat/citations.ts';

test('client reads split real SSE chunks, receives final metadata and preserves citations', async () => {
  const original = globalThis.fetch; const chunks = []; let options;
  const text = 'event: delta\ndata: {"delta":"Hello "}\n\nevent: delta\ndata: {"delta":"Moon"}\n\nevent: result\ndata: {"status":200,"body":{"text":"Hello Moon [Source 1]","provider":"Ollama (local)","model":"candidate","sources":[{"id":"nasa_moon","source":"nasa-reference","title":"NASA Moon","url":"https://science.nasa.gov/moon/facts/","reviewedAt":"2026-12-02"}]}}\n\n';
  globalThis.fetch = async (_url, init) => {
    options = init;
    const bytes = new TextEncoder().encode(text);
    return new Response(new ReadableStream({ start(c) { c.enqueue(bytes.slice(0, 13)); c.enqueue(bytes.slice(13, 87)); c.enqueue(bytes.slice(87)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
  };
  try {
    const result = await sendChat({ provider: 'local', lang: 'en', messages: [{ role: 'user', content: 'moon' }], onDelta: (chunk) => chunks.push(chunk) });
    assert.equal(options.headers.Accept, 'text/event-stream'); assert.deepEqual(chunks, ['Hello ', 'Moon']);
    assert.equal(result.ok, true); assert.equal(result.reply.model, 'candidate');
    const refs = withCitationReferences(result.reply.text, citedSources(result.reply.text, result.reply.sources), { heading: 'Sources', device: 'device', private: 'private', nasaSnapshot: 'not live' });
    assert.match(refs, /https:\/\/science\.nasa\.gov\/moon\/facts\//); assert.match(refs, /2026-12-02 \(not live\)/);
  } finally { globalThis.fetch = original; }
});

test('a stream without the final result is a failure, not a valid partial answer', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('event: delta\ndata: {"delta":"partial"}\n\n', { headers: { 'content-type': 'text/event-stream' } });
  try {
    const result = await sendChat({ provider: 'local', lang: 'en', messages: [{ role: 'user', content: 'hi' }], onDelta: () => {} });
    assert.deepEqual(result, { ok: false, code: 'NETWORK' });
  } finally { globalThis.fetch = original; }
});

test('streaming client accepts JSON from an older server, and rejects forged NASA URLs', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ text: 'Answer [Source 1]', sources: [{ id: 'bad', source: 'nasa-reference', title: 'fake', url: 'https://evil.test/', reviewedAt: '2026-12-02' }] });
  try {
    const result = await sendChat({ provider: 'local', lang: 'en', messages: [{ role: 'user', content: 'hi' }], onDelta: () => {} });
    assert.equal(result.ok, true); assert.deepEqual(result.reply.sources, []);
  } finally { globalThis.fetch = original; }
});

test('NASA search metadata is preserved safely without making uncited results look cited', async () => {
  const { withUncitedNasaResults } = await import('../src/workspace/chat/citations.ts');
  const original = globalThis.fetch; let sent;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(init.body);
    return Response.json({ text: 'A summary.', nasaSearch: { status: 'stale', retrievedAt: '2026-12-02T12:00:00.000Z' }, sources: [
      { id: 'source1', source: 'nasa-live', title: 'Moon Image', url: 'https://images.nasa.gov/details/PIA12345', createdAt: '2020-05-01T00:00:00.000Z', retrievedAt: '2026-12-02T12:00:00.000Z', stale: true },
      { id: 'source3', source: 'nasa-science-live', title: 'Science Article', url: 'https://science.nasa.gov/mars/example/', createdAt: '2025-01-02T12:00:00.000Z', retrievedAt: '2026-12-02T12:00:00.000Z' },
      { id: 'source2', source: 'nasa-live', title: 'Fraud', url: 'https://evil.test/details/PIA12345', retrievedAt: '2026-12-02T12:00:00.000Z' },
    ] });
  };
  try {
    const result = await sendChat({ provider: 'local', lang: 'en', nasaQuery: 'moon', messages: [{ role: 'user', content: 'A private question' }] });
    assert.equal(sent.nasaQuery, 'moon'); assert.equal(result.ok, true); assert.equal(result.reply.nasaSearch.status, 'stale');
    assert.equal(result.reply.sources.length, 2); assert.equal(result.reply.sources[0].stale, true);
    const output = withUncitedNasaResults(result.reply.text, result.reply.sources, { heading: 'Uncited results', nasaRetrieved: 'retrieved', nasaCreated: 'created', nasaPublished: 'published', nasaStale: 'stale' });
    assert.match(output, /Uncited results/); assert.match(output, /images.nasa.gov\/details\/PIA12345/);
    assert.match(output, /created 2020-05-01/); assert.match(output, /published 2025-01-02/); assert.match(output, /science.nasa.gov/); assert.match(output, /stale/); assert.doesNotMatch(output, /evil/);
  } finally { globalThis.fetch = original; }
});
