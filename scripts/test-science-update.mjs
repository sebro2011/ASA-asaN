import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyScience, scienceAnswer } from '../src/workspace/chat/scienceClassifier.js';
import { monthlyComparison, parsePoint } from '../src/lib/earth/monthlyComparison.ts';

test('NOVA distinguishes topical questions from incidental and ambiguous vocabulary', () => {
  for (const [question, id] of [
    ['What makes an aurora green?', 'aurora'],
    ['What makes meteors glow?', 'meteor'],
    ['How does Webb see early galaxies?', 'webb'],
    ['How does a comet develop its tail?', 'comet'],
    ['What makes Titan unusual?', 'titan'],
    ['Why do we get tides?', 'tide'],
    ['වඩදිය බාදිය ඇති වෙන්නේ කොහොමද?', 'tide'],
    ['துருவ ஒளி என்றால் என்ன?', 'aurora'],
    ['chandra grahanayak kiyanne mokakda?', 'eclipse'],
    ['What keeps galaxies together, dark matter?', 'matter'],
    ['What can we do about global warming?', 'climate'],
  ]) assert.equal(classifyScience(question)?.id, id, question);
  for (const question of ['Tell me a joke', 'Where is the ISS now?', 'moon phase on 2026-09-01',
    'constructor', 'NASA', 'solar power', 'Hubble or Voyager?', '']) {
    assert.equal(classifyScience(question), null, question);
  }
});

test('All science topics include three answers, a NASA reference and a contextual follow-up', () => {
  const lessons = JSON.parse(readFileSync(new URL('./science/lessons.json', import.meta.url)));
  assert.equal(new Set(lessons.map(l => l.id)).size, lessons.length);
  for (const {id, url, observations, examples, answers} of lessons) {
    assert.equal(new URL(url).origin, 'https://science.nasa.gov');
    for (const question of examples) assert.equal(classifyScience(question)?.id, id, question);
    for (const lang of [0, 1, 2]) {
      assert.ok(answers[lang].length > 25);
      assert.equal(scienceAnswer(examples[0], '', lang), answers[lang] + '\n\n[NASA Science](' + url + ')');
    }
    const more = scienceAnswer('තව කියන්න', examples[0], 1);
    assert.ok(more.includes(url) && more.replaceAll('\\','').includes(observations[0]));
  }
  assert.equal(scienceAnswer('tell me more', '', 0), null);
});

test('Monthly comparison keeps zeroes and uses only earlier samples of the same month', () => {
  const rows = [[2020,1,20],[2021,1,10],[2022,1,0],[2022,2,9],[2021,2,null],[2020,2,-999],
    [2023,1,200],[2022,3,NaN],[2021,3,1],[2021,3,1]]
    .map(([year,month,T2M]) => ({year,month,values:{T2M}}));
  const results = monthlyComparison(rows, 'T2M', 2022);
  assert.equal(results.length,12);
  assert.deepEqual(results.slice(0,3), [
    {month:1,value:0,baseline:15,count:2,delta:-15},
    {month:2,value:9,baseline:null,count:0,delta:null},
    {month:3,value:null,baseline:1,count:1,delta:null},
  ]);
  assert.ok(monthlyComparison(rows, 'WS2M', 2022).every(r => r.value === null));
});

test('Earth Lab splits numeric coordinates from place names and bounds areas at the poles', () => {
  assert.equal(parsePoint('Colombo, Sri Lanka'), null);
  assert.equal(parsePoint('-91, 10'), 'invalid');
  assert.equal(parsePoint('6.92, 181.1'), 'invalid');
  assert.equal(parsePoint(' +6.92 , 79.8612 ').longitude,79.8612);
  assert.deepEqual(parsePoint('-90,180').bounds,[-90,179.4,-89.4,180]);
});

test('Every featured short ships with a real video and poster', () => {
  for (const name of ['star','blackhole','moon','hubble','orbit','eclipse']) {
    const file = ext => readFileSync(new URL('../public/shorts/' + name + '.' + ext, import.meta.url));
    const video = file('mp4');
    assert.equal(video.toString('ascii',4,8),'ftyp');
    assert.ok(video.indexOf('moov') > 0 && video.indexOf('moov') < video.indexOf('mdat'));
    assert.equal(file('webp').toString('ascii',8,12),'WEBP');
  }
});

test('Server local fallback and the optional local runtime use the same NASA material', async () => {
  const { createNovaChatHandler } = await import('../server/novaChat.js');
  const { retrieveNasaReferences } = await import('../server/novaNasaKnowledge.js');
  const messages = [{ role: 'user', content: 'Why do we get tides?' }];
  const handler = createNovaChatHandler({ getProcessEnv: () => ({}),
    fetchImpl: async () => { throw Error('unexpected network call'); } });
  const result = await handler({ body: { provider: 'local', lang: 'en', messages }, ip: 'local-test' });
  assert.equal(result.status, 200);
  assert.ok(result.body.text.includes(scienceAnswer(messages[0].content, '', 0)));
  messages.push({ role: 'assistant', content: result.body.text }, { role: 'user', content: 'Tell me more' });
  const [source] = retrieveNasaReferences(messages);
  assert.equal(source.url, 'https://science.nasa.gov/moon/tides/');
  assert.ok(source.content.includes(classifyScience('ocean tides').detail));
  assert.deepEqual(retrieveNasaReferences(messages, 0), []);
});
