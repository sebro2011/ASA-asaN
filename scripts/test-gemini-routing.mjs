import test from 'node:test';
import assert from 'node:assert/strict';
import { createNovaChatHandler, geminiModelCandidates, geminiGenerationConfig, pickGeminiChatModels } from '../server/novaChat.js';
import { classifyGeminiRequest, selectGeminiModel } from '../server/geminiRouting.js';
import { createModelFabric } from '../server/life/modelFabric.js';

const user = content => [{ role: 'user', content }];
const body = (content, thinking = 'auto') => ({ provider: 'gemini', lang: 'en', thinking, messages: user(content) });
const ok = { status: 200, ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'A real mocked answer.' }] } }] }) };

function makeHandler(fetchImpl, model = 'gemini-3.8-flash') {
  return createNovaChatHandler({ getApiKey: () => '', getArenaApiKey: () => '', getGeminiApiKey: () => 'fake-test-key', getGeminiModel: () => model, fetchImpl });
}

test('conservative auto routing and explicit choices', () => {
  for (const prompt of ['Hi', 'What is a black hole?', 'What is a mathematical proof?', 'මෙය කුමක්ද?', 'இது என்ன?']) {
    assert.equal(classifyGeminiRequest(user(prompt)).tier, 'flash', prompt);
  }
  for (const prompt of ['Give an in-depth analysis of orbital decay', 'මෙය ගැඹුරින් විශ්ලේෂණය කරන්න', 'இதனை ஆழமான பகுப்பாய்வு செய்க', 'gaburu prashna vishleshanaya']) {
    assert.equal(classifyGeminiRequest(user(prompt)).tier, 'deep', prompt);
  }
  assert.deepEqual(classifyGeminiRequest(user('Prove the theorem using induction')), { tier: 'deep', rigorous: true });
  assert.equal(classifyGeminiRequest(user('Prove the theorem using induction'), 'flash').tier, 'flash');
  assert.equal(classifyGeminiRequest(user('hello'), 'deep-thinking').tier, 'deep');
  // Only the last user message is considered, not older turns or retrieved evidence.
  assert.equal(classifyGeminiRequest([...user('in-depth analysis'), { role: 'assistant', content: 'ok' }, ...user('hello')]).tier, 'flash');
  assert.equal(selectGeminiModel('gemini-4-carbon', { tier: 'flash' }), 'gemini-3.8-flash');
  assert.equal(selectGeminiModel('gemini-2.5-pro', { tier: 'flash' }), 'gemini-3.8-flash');
  assert.equal(selectGeminiModel('gemini-5-ultra', { tier: 'flash' }), 'gemini-3.8-flash');
});

test('routine requests stay on Flash even if advanced ids are discovered', async () => {
  const calls = [];
  const handler = makeHandler(async (url, init) => { calls.push({ url, init }); return ok; }, 'gemini-4-carbon');
  const response = await handler({ body: body('What is a planet?'), ip: '192.0.2.10' });
  assert.equal(response.body.model, 'gemini-3.8-flash');
  assert.match(calls[0].url, /gemini-3\.8-flash:generateContent/);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'fake-test-key');
  assert.ok(!calls[0].url.includes('fake-test-key'));
  assert.deepEqual(geminiModelCandidates('gemini-3.8-flash'), ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  assert.deepEqual(pickGeminiChatModels(['gemini-4-carbon', 'gemini-4-neon', 'gemini-3.1-pro-preview', 'gemini-3.8-flash']), ['gemini-3.8-flash']);
});

test('Gemini 4 is reserved for deep requests and reports the actual model', async () => {
  const calls = [];
  const handler = makeHandler(async (url, init) => { calls.push({ url, payload: JSON.parse(init.body) }); return ok; });
  const explicit = await handler({ body: body('Explain the mission', 'deep-thinking'), ip: '192.0.2.11' });
  assert.equal(explicit.body.model, 'gemini-4-neon');
  assert.equal(calls[0].payload.generationConfig.thinkingConfig.thinkingLevel, 'high');
  assert.equal('temperature' in calls[0].payload.generationConfig, false);
  const rigorous = await handler({ body: body('Prove the theorem using induction'), ip: '192.0.2.12' });
  assert.equal(rigorous.body.model, 'gemini-4-carbon');
  assert.equal(rigorous.body.thinking, 'deep-thinking');
  const override = await handler({ body: body('Prove the theorem using induction', 'flash'), ip: '192.0.2.13' });
  assert.equal(override.body.model, 'gemini-3.8-flash');
  assert.deepEqual(geminiGenerationConfig('gemini-4-carbon', 'deep-thinking').thinkingConfig, { thinkingLevel: 'high' });
});

test('a premium quota refusal falls back to Flash, not another paid model', async () => {
  const urls = [];
  const handler = makeHandler(async url => {
    urls.push(String(url));
    if (String(url).includes('gemini-4-neon')) return { status: 429, ok: false, text: async () => '{}', json: async () => ({}) };
    return ok;
  });
  const response = await handler({ body: body('a difficult question', 'deep-thinking'), ip: '192.0.2.16' });
  assert.equal(response.body.model, 'gemini-3.8-flash');
  assert.equal(response.body.requestedModel, 'gemini-4-neon');
  assert.equal(response.body.modelFallback, true);
  assert.ok(urls.every(url => !url.includes('gemini-4-carbon')));
});

test('deep model 404 falls back honestly; ordinary 404 never calls Neon or Carbon', async () => {
  const urls = [];
  const handler = makeHandler(async url => {
    urls.push(String(url));
    if (String(url).includes('gemini-4-neon') || String(url).includes('gemini-3.8-flash')) return { status: 404, ok: false, text: async () => '{}', json: async () => ({}) };
    return ok;
  });
  const deep = await handler({ body: body('deep analysis', 'deep-thinking'), ip: '192.0.2.14' });
  assert.equal(deep.body.model, 'gemini-4-carbon');
  assert.equal(deep.body.requestedModel, 'gemini-4-neon');
  assert.equal(deep.body.modelFallback, true);
  urls.length = 0;
  const regular = await handler({ body: body('hello'), ip: '192.0.2.15' });
  assert.equal(regular.body.model, 'gemini-3.6-flash');
  assert.ok(urls.every(url => !/gemini-4-(neon|carbon)/.test(url)));
});

test('Life Gemini adapter uses explicit complexity and keeps the key out of URLs', async () => {
  const calls = [];
  const fabric = createModelFabric({ env: { GEMINI_API_KEY: 'fake-test-key' }, fetchImpl: async (url, init) => {
    calls.push({ url: String(url), init });
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) };
  }, authorizeTransmission: async () => {} });
  assert.equal(fabric.selectModel({ providerId: 'gemini', complexity: 'simple' }).model, 'gemini-3.8-flash');
  assert.equal(fabric.selectModel({ providerId: 'gemini', complexity: 'complex' }).model, 'gemini-4-neon');
  const regular = await fabric.generate({ provider: 'gemini', model: 'gemini-4-carbon', messages: user('hello') });
  assert.equal(regular.model, 'gemini-3.8-flash');
  calls.length = 0;
  await fabric.generate({ provider: 'gemini', complexity: 'complex', messages: user('hello') });
  assert.match(calls[0].url, /gemini-4-neon:generateContent/);
  assert.ok(!calls[0].url.includes('fake-test-key'));
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'fake-test-key');
  const payload = JSON.parse(calls[0].init.body);
  assert.equal('temperature' in payload.generationConfig, false);
  assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel, 'low');
});
