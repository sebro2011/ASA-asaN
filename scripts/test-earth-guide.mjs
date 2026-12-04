import test from 'node:test';
import assert from 'node:assert/strict';
import { layerForCategory, powerMatchesArea, researchBounds } from '../src/lib/earth/guide.ts';
import { fetchPowerDataset, fetchPowerMonthly } from '../src/lib/earth/power.ts';
import { cacheClear } from '../src/lib/earth/cache.ts';
import { earthIntelligenceEn } from '../src/i18n/en/earthIntelligence.ts';
import { earthIntelligenceSi } from '../src/i18n/si/earthIntelligence.ts';
import { earthIntelligenceTa } from '../src/i18n/ta/earthIntelligence.ts';

test('localised guide covers all modes, data sources and interpolation', () => {
  const keys = Object.keys(earthIntelligenceEn).filter(key => key.startsWith('earthGuide'));
  assert.ok(keys.length > 30);
  for (const copy of [earthIntelligenceSi, earthIntelligenceTa]) {
    for (const key of keys) {
      assert.ok(copy[key], key);
      assert.notEqual(copy[key], earthIntelligenceEn[key], key);
      const vars = v => [...v.matchAll(/{{(.*?)}}/g)].map(x => x[1]).sort();
      assert.deepEqual(vars(copy[key]), vars(earthIntelligenceEn[key]), key);
    }
  }
});

test('location guard matches POWER request precision and not another location', () => {
  const point = { latitude: 6.9271, longitude: 79.8612 };
  assert.ok(powerMatchesArea(point, point));
  assert.ok(powerMatchesArea(point, { latitude: 6.92711, longitude: 79.86119 }));
  assert.equal(powerMatchesArea(point, { latitude: 6.9272, longitude: 79.8612 }), false);
  assert.equal(powerMatchesArea(null, point), false);
});

test('research bounding boxes use south west north east order or a safe approximate box', () => {
  assert.deepEqual(researchBounds({ latitude: 6.9, longitude: 79.9, bounds: [6, 79, 7, 80] }), { bbox: { south: 6, west: 79, north: 7, east: 80 }, approximate: false });
  const fallback = researchBounds({ latitude: 90, longitude: 180 });
  assert.equal(fallback.approximate, true);
  assert.ok(fallback.bbox.north <= 90 && fallback.bbox.east <= 180);
  assert.ok(fallback.bbox.south < fallback.bbox.north && fallback.bbox.west < fallback.bbox.east);
  assert.equal(researchBounds({ latitude: 0, longitude: 0, bounds: [1, 1, 0, 0] }).approximate, true);
});

test('category switch selects a real visible layer', () => {
  assert.equal(layerForCategory('a', [{ id: 'a' }, { id: 'b' }]), 'a');
  assert.equal(layerForCategory('a', [{ id: 'b' }]), 'b');
  assert.equal(layerForCategory('a', []), 'a');
});

test('shared POWER requests and cache retain each caller’s location label', async () => {
  cacheClear();
  const originalFetch = globalThis.fetch;
  let resolveFetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await new Promise(resolve => { resolveFetch = resolve; });
    return { ok: true, json: async () => ({ ok: true, payload: { properties: { parameter: { T2M: { '202001': 25 } } } }, usedParameters: ['T2M'] }) };
  };
  try {
    const args = { latitude: 1, longitude: 2, startYear: 2020, endYear: 2020, parameters: ['T2M'] };
    const a = fetchPowerDataset({ ...args, placeLabel: 'First' });
    const b = fetchPowerDataset({ ...args, placeLabel: 'Second' });
    resolveFetch();
    const [first, second] = await Promise.all([a, b]);
    assert.equal(calls, 1);
    assert.equal(first.data.placeLabel, 'First');
    assert.equal(second.data.placeLabel, 'Second');
    const third = await fetchPowerDataset({ ...args, placeLabel: 'Third' });
    const fourth = await fetchPowerMonthly({ ...args, placeLabel: 'Fourth' });
    assert.equal(third.status, 'cached');
    assert.equal(third.data.placeLabel, 'Third');
    assert.equal(fourth.data.placeLabel, 'Fourth');
    assert.equal(first.data.placeLabel, 'First');
  } finally { globalThis.fetch = originalFetch; cacheClear(); }
});
