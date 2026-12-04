import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';

const run = promisify(execFile);
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const close = (server) => new Promise((resolve) => server.close(resolve));

test('operator model pull displays genuine byte progress and waits for success', async () => {
  const calls = [];
  const mock = http.createServer((req, res) => {
    let input = ''; req.on('data', (part) => { input += part; }); req.on('end', () => {
      calls.push({ path: req.url, body: JSON.parse(input) });
      res.end('{"status":"pulling","total":100,"completed":50}\n{"status":"success"}\n');
    });
  });
  const port = await listen(mock);
  try {
    const { stdout } = await run(process.execPath, ['scripts/pull-nova-local-model.mjs', 'candidate:3b'], { env: { ...process.env, OLLAMA_BASE_URL: `http://127.0.0.1:${port}` } });
    assert.match(stdout, /50% \(50\/100 bytes\)/); assert.match(stdout, /success/);
    assert.deepEqual(calls[0], { path: '/api/pull', body: { model: 'candidate:3b', stream: true } });
    await assert.rejects(run(process.execPath, ['scripts/pull-nova-local-model.mjs', 'candidate'], { env: { ...process.env, OLLAMA_BASE_URL: 'https://example.com' } }));
  } finally { await close(mock); }
});

test('evaluation harness runs synthetic four-language cases without declaring quality', async () => {
  let count = 0;
  const mock = http.createServer((req, res) => {
    req.resume(); req.on('end', () => { count++; res.end('{"message":{"content":"Synthetic answer [Source 1]."},"done":true}\n'); });
  });
  const port = await listen(mock);
  try {
    const { stdout } = await run(process.execPath, ['scripts/eval-nova-local.mjs'], { env: { ...process.env, NOVA_LOCAL_MODEL: 'test-candidate', OLLAMA_BASE_URL: `http://127.0.0.1:${port}` } });
    const report = JSON.parse(stdout);
    assert.equal(report.model, 'test-candidate'); assert.equal(report.results.length, 16);
    assert.ok(count > 16, 'follow-up cases make multiple calls');
    assert.match(report.scoring, /Human review required/); assert.match(report.memoryNote, /excludes the model server/);
    assert.ok(report.results.every((row) => row.fallback === false && row.elapsedMs >= 0 && row.firstTokenMs !== null));
    assert.ok(report.results.some((row) => row.id === 'singlish-follow-up'));
  } finally { await close(mock); }
});
