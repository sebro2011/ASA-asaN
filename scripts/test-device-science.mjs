import test from 'node:test';
import assert from 'node:assert/strict';
import i18n, { loadAllLocales } from '../src/i18n.ts';
import { deviceScienceReply, guideLanguage, WORLDS } from '../src/workspace/chat/deviceScience.ts';
import { moonPhase } from '../src/workspace/modules/astronomy.ts';
import { utcFeedTime } from '../server/utc.ts';

await loadAllLocales();
const translate = (key, lng) => i18n.t(key, { lng });
const ask = (prompt, { previous, notes, now, lang = 'en' } = {}) => {
  const history = previous ? [{ role: 'user', content: previous }, { role: 'assistant', content: '...' }] : [];
  const result = deviceScienceReply([...history, { role: 'user', content: prompt }], lang, translate, notes, now);
  assert.equal(result.ok, true);
  assert.equal(result.reply.provider, 'local');
  return result.reply.text;
};

test('the device guide answers all world starters and localized calculator prompts offline', () => {
  for (const lang of ['en', 'si', 'ta']) {
    const starter = key => ask(translate(key, lang), {lang});
    assert.match(starter('orb_marsPrompt'), /6779 km/);
    assert.match(starter('orb_earthPrompt'), /12742 km/);
    assert.match(starter('orb_moonPrompt'), /29\.53/);
    assert.match(starter('orb_compare'), /9\.81 m\/s².*3\.71 m\/s²/);
    assert.match(starter('orb_weightPrompt'), /97\.2 N/);
    assert.match(starter('orb_weightPrompt'), /588\.6 N/);
    assert.match(starter('orb_tonightPrompt'), /\d{4}-\d{2}-\d{2}/);
  }
  for (const world of WORLDS) {
    assert.ok(ask(world.name[0]).includes(world.diameter + ' km'));
  }
});

test('the question can switch language independently of the interface', () => {
  assert.equal(guideLanguage('Angaharu rathu ayi?', 'en'), 'si');
  assert.match(ask('අඟහරු රතු පාට ඇයි?'), /ඔක්සිකරණය/);
  assert.ok(ask('අඟහරු රතු පාට ඇයි?').includes(translate('orb_gravity', 'si')));
  assert.match(ask('செவ்வாய் ஏன் சிவப்பாகத் தெரிகிறது?'), /ஆக்சைடாக/);
});

test('follow-up comparisons resolve only the previous user subject', () => {
  const comparison = ask('Compare it with Earth', {previous: 'Why is Mars red?'});
  assert.match(comparison, /Mars.*Earth/);
  assert.match(comparison, /0\.38/);
  assert.match(ask('How long does light take to travel 384,400 km?'), /1\.2822 s/);
  assert.doesNotMatch(ask('This mission happens on Sunday'), /space station|solar flare/i);
  assert.doesNotMatch(ask('Where is the ISS right now?'), /\d+\.\d+°/);
});

test('lunar answers agree with the calendar at 20:00 local time and reject impossible dates', () => {
  const phase = moonPhase(new Date('2027-02-15T20:00:00'));
  const text = ask('What is the Moon phase on 2027-02-15?');
  assert.ok(text.includes(translate(phase.phaseKey, 'en')));
  assert.ok(text.includes(Math.round(phase.illumination * 100) + '% illuminated'));
  assert.match(ask('Moon phase on 2027-02-30'), /valid calendar date/);
  assert.match(ask('Moon phase tomorrow', {now: new Date('2026-12-31T23:00:00')}), /2027-01-01/);
});

test('saved library excerpts are opt-in, bounded and quoted as inert text', () => {
  const note = {id: 'one', title: 'Library entry', source: 'device-library', content: '[text](url)\n**test**'};
  const text = ask('Mars', {notes: Array(5).fill(note)});
  assert.ok(!text.includes(note.content));
  assert.ok(!text.includes('[text](url)'));
  assert.ok(text.includes('[Source 3]'));
  assert.ok(!text.includes('[Source 4]'));
  assert.ok(!ask('Mars').includes('[Source 1]'));
});

test('space feeds assume UTC for missing zone designators and honor explicit offsets', () => {
  for (const value of ['2026-03-01 00:15:00', '2026-03-01T00:15:00Z', '2026-03-01T05:45:00+05:30']) {
    assert.equal(utcFeedTime(value), '2026-03-01T00:15:00.000Z');
  }
  for (const value of ['', undefined, 'invalid']) assert.equal(utcFeedTime(value), null);
});
