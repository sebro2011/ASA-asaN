import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const close = (server) => new Promise((resolve) => server.close(resolve));

test('Express local chat streams model chunks before final response and maintains JSON compatibility', async () => {
  const upstream = http.createServer((req, res) => {
    let body = '';
    req.on('data', (bytes) => { body += bytes; });
    req.on('end', () => {
      const parsed = JSON.parse(body);
      assert.equal(parsed.model, 'fake-ollama-model');
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      res.write(JSON.stringify({ message: { content: 'First ' }, done: false }) + '\n');
      setTimeout(() => {
        if (!res.destroyed) res.end(JSON.stringify({ message: { content: 'answer [Source 1].' }, done: true }) + '\n');
      }, 100);
    });
  });
  const upstreamPort = await listen(upstream);
  process.env.NOVA_LOCAL_MODEL = 'fake-ollama-model';
  process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${upstreamPort}`;
  const { app } = await import('../server.ts');
  const server = http.createServer(app); const port = await listen(server);
  const url = `http://127.0.0.1:${port}/api/nova/chat`;
  const originalFetch = globalThis.fetch;
  const nasaCalls = [];
  globalThis.fetch = async (target, init) => {
    if (String(target).startsWith('https://science.nasa.gov/wp-json/wp/v2/search')) return Response.json([]);
    if (String(target).startsWith('https://images-api.nasa.gov/search')) {
      nasaCalls.push({ url: String(target), init });
      return Response.json({ collection: { items: [{ data: [{ nasa_id: 'PIA12345', title: 'Moon picture', description: 'An archival Moon image.', date_created: '2020-05-01T00:00:00Z', media_type: 'image' }] }] } });
    }
    return originalFetch(target, init);
  };
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify({ provider: 'local', lang: 'en', nasaQuery: 'moon', messages: [{ role: 'user', content: 'Moon?' }] }) });
    assert.match(res.headers.get('content-type'), /text\/event-stream/);
    assert.equal(res.headers.get('cache-control'), 'no-store, no-transform');
    const reader = res.body.getReader(); const decoder = new TextDecoder();
    const first = decoder.decode((await reader.read()).value);
    assert.match(first, /event: delta/); assert.match(first, /First /); assert.doesNotMatch(first, /event: result/);
    let rest = ''; while (true) { const part = await reader.read(); if (part.done) break; rest += decoder.decode(part.value, { stream: true }); }
    assert.match(rest, /event: result/); assert.match(rest, /fake-ollama-model/); assert.match(rest, /nasa-reference/); assert.match(rest, /nasa-live/); assert.match(rest, /nasaSearch/);
    assert.equal(new URL(nasaCalls[0].url).searchParams.get('q'), 'moon');
    assert.ok(!nasaCalls[0].url.includes('Moon%3F'));
    const bad = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify({ provider: 'local', messages: [] }) });
    const badText = await bad.text(); assert.match(badText, /event: result/); assert.match(badText, /INVALID_MESSAGES/); assert.match(badText, /"status":400/);
  } finally {
    globalThis.fetch = originalFetch;
    await close(server); await close(upstream);
    delete process.env.NOVA_LOCAL_MODEL; delete process.env.OLLAMA_BASE_URL;
  }
});
