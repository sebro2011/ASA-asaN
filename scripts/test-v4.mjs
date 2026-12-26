import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { Body, Observer, SearchLunarEclipse } from 'astronomy-engine';
import { localEvents, lunarEvents, lunarShadow, observingWindow } from '../src/features/beyond/eclipse.ts';
import { once } from 'node:events';
import { observatory, catalogRows, catalogUrl, boundedJson } from '../server/observatory.ts';
import { parseRoute } from '../src/app/router.tsx';
import { AU_M, DAY_S, G_SI } from '../src/lib/realityFork/units.ts';
import { distance3 } from '../src/lib/realityFork/baseline.ts';
import {
  solar,
  simulate,
  impact,
  classification,
  report,
  validate,
  csv,
  newBody,
} from '../src/features/beyond/universe.ts';
import { kerr, photon, lensTable } from '../src/features/beyond/relativity.ts';
import { project, targets, altitude } from '../src/features/beyond/sky.ts';
import { compassPoint, skyCities, skyPosition, sriLankaDate, telescopeHref, telescopePointing, tonight } from '../src/features/beyond/tonight.ts';
import { advance, build, landing, forecast, objectives } from '../src/features/beyond/colony.ts';
import { seriesStats, interpret, prediction } from '../src/features/beyond/research.ts';
import {
  age,
  impactEnergy,
  planet,
  circularSpeed,
  dock,
  approach,
  binary,
} from '../src/features/beyond/physics.ts';
const near = (value, expected, tol) => assert.ok(Math.abs(value - expected) < tol, value + ' vs ' + expected);
test('public labs route leaves V3 and alias routes intact', () => {
  assert.equal(parseRoute('/explore/labs#universe').tab, 'labs');
  assert.equal(parseRoute('/reality-lab').name, 'reality-lab');
  assert.equal(parseRoute('/explore/ar').tab, '3d');
});
test('Tonight’s Sky keeps the Sri Lankan observing night through midnight and rolls over at dawn', () => {
  const city = skyCities.find(item => item.name === 'Colombo');
  const evening = tonight(city, Date.parse('2026-12-21T17:00:00+05:30'));
  const midnight = Date.parse('2026-12-22T00:00:00+05:30');
  const late = tonight(city, midnight);
  assert.equal(evening.start, late.start);
  assert.equal(sriLankaDate(late.start), '2026-12-21');
  assert.equal(sriLankaDate(late.end), '2026-12-22');
  assert.equal(sriLankaDate(tonight(city, late.end + 60000).start), '2026-12-22');
  near(late.moonrise.getTime(), Date.parse('2026-12-21T15:13:00+05:30'), 120000);
  near(late.moonset.getTime(), Date.parse('2026-12-22T04:08:00+05:30'), 120000);
  assert.ok(late.targets.some(item => item.body === 'Jupiter'));
  for (const { best, samples } of late.targets) {
    assert.ok(best.altitude >= 10 && best.time >= midnight && best.time <= late.end);
    assert.equal(best.altitude, Math.max(...samples.filter(s => s.time >= midnight).map(s => s.altitude)));
  }
  assert.deepEqual([0, 45, 90, 135, 180, 225, 270, 315, 359].map(compassPoint),
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']);
});
test('Tonight’s Sky points the finder at the selected city, object and instant', () => {
  const city = skyCities.find(item => item.name === 'Kandy');
  const sky = tonight(city, Date.parse('2026-12-21T14:00:00Z'));
  const moon = sky.targets.find(item => item.body === 'Moon');
  const url = new URL(telescopeHref(city, moon), 'https://example.org');
  assert.equal(url.hash, '#telescope');
  const pointing = telescopePointing(url.search);
  assert.equal(pointing.city.name, 'Kandy');
  assert.equal(pointing.target.name, 'Moon');
  assert.equal(pointing.date.getTime(), moon.best.time);
  near(altitude(pointing.target, city.latitude, city.longitude, moon.best.time), moon.best.altitude, 1);
  for (const key of ['city', 'body', 'at']) {
    const params = new URLSearchParams(url.search);
    params.set(key, 'invalid');
    assert.equal(telescopePointing(params.toString()), null);
  }
});
test('lunar eclipse contacts, the shadow projection and disc coverage agree across all three kinds', () => {
  const events = lunarEvents(2026);
  const september = events.find(e => sriLankaDate(e.peak) === '2025-09-07');
  near(september.peak, Date.parse('2025-09-07T18:12:00Z'), 120_000);
  assert.deepEqual(september.contacts.map(c => c.name),
    ['penumbralStart', 'partialStart', 'totalStart', 'peak', 'totalEnd', 'partialEnd', 'penumbralEnd']);
  assert.equal(sriLankaDate(september.end), '2025-09-08');
  assert.deepEqual(new Set(events.map(e => e.kind)), new Set(['total', 'partial', 'penumbral']));
  for (const event of events) {
    const info = SearchLunarEclipse(new Date(event.start - 86400000));
    near(lunarShadow(event.peak).fraction, info.obscuration, 0.0001);
    assert.equal(event.contacts.length, { penumbral: 3, partial: 5, total: 7 }[event.kind]);
    for (const { name, time } of event.contacts) {
      if (name === 'peak') continue;
      const { x, y, umbra, penumbra } = lunarShadow(time);
      const edge = name.startsWith('penumbral') ? penumbra + 1 : umbra + (name.startsWith('total') ? -1 : 1);
      near(Math.hypot(x, y), edge, 0.01);
    }
  }
});

test('Sri Lankan eclipse windows handle moonrise after maximum, moonset, and hidden events', () => {
  const events = lunarEvents(2026);
  const on = date => events.find(event => sriLankaDate(event.peak) === date);
  for (const { latitude, longitude } of skyCities) {
    const observer = new Observer(latitude, longitude, 0);
    const at = time => skyPosition(Body.Moon, observer, time).altitude;
    const march = on('2026-03-03');
    const rising = observingWindow(march, observer);
    assert.ok(rising.start > march.phases[2].end && rising.start < march.phases[1].end);
    near(at(rising.start), 0, 0.01);
    assert.equal(rising.end, march.end);
    const february = on('2027-02-21');
    const setting = observingWindow(february, observer);
    assert.equal(setting.start, february.start);
    near(at(setting.end), 0, 0.01);
    assert.ok(setting.end < february.end);
    assert.equal(observingWindow(on('2026-08-28'), observer), null);
    const { preferred, visible, hidden, past } = localEvents(events, observer, Date.parse('2026-12-01T00:00Z'));
    assert.equal(visible[0], february);
    assert.equal(preferred, on('2028-12-31'));
    assert.deepEqual(observingWindow(preferred, observer), { start: preferred.start, end: preferred.end });
    assert.equal(new Set([...visible, ...hidden, ...past]).size, events.length);
    assert.equal(localEvents(events, observer, february.peak).preferred, february);
  }
});

test('circular two-body orbit converges quadratically after one analytic period', () => {
  const x = solar();
  x.bodies = [x.bodies[0], x.bodies[2]];
  const [sun, earth] = x.bodies,
    mu = G_SI * (sun.mass_kg + earth.mass_kg);
  sun.position_m = [0, 0, 0];
  sun.velocity_mps = [0, 0, 0];
  earth.position_m = [AU_M, 0, 0];
  earth.velocity_mps = [0, Math.sqrt(mu / AU_M), 0];
  x.days = (2 * Math.PI * Math.sqrt(AU_M ** 3 / mu)) / DAY_S;
  const error = (hours) => {
    const r = simulate({ ...x, hours }).run;
    const [s, e] = r.finalState.positions_m;
    return (
      distance3(
        e.map((n, i) => n - s[i]),
        earth.position_m,
      ) / AU_M
    );
  };
  const coarse = error(24),
    fine = error(12);
  assert.ok(fine < 0.0002);
  near(coarse / fine, 4, 0.1);
});
test('adjusted gravity scales potential energy and force consistently', () => {
  const x = impact(),
    a = simulate(x),
    b = simulate({ ...x, gravity: 2 });
  assert.equal(b.run.diagnostics.energy_J[0], 2 * a.run.diagnostics.energy_J[0]);
  near(a.run.t_s.at(-1) / b.run.t_s.at(-1), Math.SQRT2, 0.002);
  assert.match(classification(b.input), /Hypothetical/);
});
test('swept test stops at first contact, even within one long step', () => {
  const x = impact();
  x.hours = 24;
  x.bodies.forEach((b, i) => {
    b.mass_kg = 1e15;
    b.radius_m = 400;
    b.kind = 'planet';
    b.position_m = [i ? 1e6 : -1e6, 0, 0];
    b.velocity_mps = [i ? -100 : 100, 0, 0];
  });
  const r = simulate(x).run;
  near(r.collisions[0].firstTime_s, 9996, 0.1);
  near(distance3(...r.finalState.positions_m), 800, 0.001);
  assert.equal(r.steps, 1);
  assert.ok(interpret({ input: x, run: r }, 'en').includes('t = ' + r.t_s.at(-1) + ' s'));
});
test('stellar contact converges to radial free fall from rest at finite radius', () => {
  const input = impact();
  const [a, b] = input.bodies;
  const r0 = distance3(a.position_m, b.position_m);
  const x = (a.radius_m + b.radius_m) / r0;
  const mu = G_SI * (a.mass_kg + b.mass_kg);
  const exact = Math.sqrt(r0 ** 3 / (2 * mu)) * (Math.acos(Math.sqrt(x)) + Math.sqrt(x * (1 - x)));
  for (const [hours, tolerance] of [
    [0.01, 0.03],
    [0.005, 0.006],
    [0.0025, 0.001],
  ]) {
    const run = simulate({ ...input, hours }).run;
    near(run.t_s.at(-1), exact, tolerance);
    near(distance3(...run.finalState.positions_m), a.radius_m + b.radius_m, 0.001);
  }
});
test('replaying trusted inputs ignores tampered results and preserves units', () => {
  const a = simulate(solar());
  const copy = JSON.parse(JSON.stringify(a));
  copy.run.t_s[0] = 54;
  assert.deepEqual(simulate(copy.input), a);
  assert.ok(a.run.t_s.length <= 501);
  assert.ok(a.run.summary.maxEnergyRelativeDrift < 1e-7);
  assert.ok(a.run.summary.maxAngularMomentumRelativeDrift < 1e-10);
  assert.equal(csv(a).split('\r\n').length, 1 + 4 * a.run.t_s.length);
  assert.match(report(a), /Synthetic/);
});
test('passport constraints, contact guard, identifiers and capture radius', () => {
  for (const change of [
    { days: NaN },
    { hours: 0 },
    { gravity: Infinity },
    { days: 36525, hours: 0.001 },
    { version: 'unknown' },
    { bodies: Array(13) },
  ])
    assert.throws(() => validate({ ...solar(), ...change }));
  const x = solar();
  x.bodies[0].id = '=A1';
  assert.throws(() => simulate(x));
  x.bodies[0].id = 'sun';
  x.bodies[0].position_m = x.bodies[1].position_m;
  assert.throws(() => simulate(x));
  x.bodies[0] = newBody('black hole', 5);
  near(validate(x).bodies[0].radius_m, 29534, 0.9);
});
test('Schwarzschild radius, ISCO, equatorial clock, Kerr limit and invalid domain', () => {
  const s = kerr(1, 0, 6);
  near(s.outer * s.rg, 2.95325, 0.00001);
  assert.equal(s.isco, 6);
  near(s.lapse, Math.sqrt(2 / 3), 1e-12);
  const k = kerr(1, 0.998, 6);
  near(k.isco, 1.237, 0.001);
  near(k.outer, 1.0632, 0.0001);
  assert.throws(() => kerr(10, 1.2, 6));
  assert.throws(() => kerr(10, 0, 2));
});
test('null rays straddle exact capture threshold and respond to signed spin', () => {
  const critical = 3 * Math.sqrt(3);
  assert.equal(photon(0, critical - 0.001).outcome, 'Captured');
  assert.equal(photon(0, critical + 0.001).outcome, 'Escaped');
  assert.equal(photon(0.9, 3).outcome, 'Escaped');
  assert.equal(photon(0.9, -3).outcome, 'Captured');
  const t = lensTable();
  assert.ok(t.every(Number.isFinite));
  assert.ok(t.some((v) => v > 6));
});
test('tangent chart and local sidereal zenith at J2000', () => {
  assert.deepEqual(project(targets[7], targets[7], 42), [360, 230]);
  near(altitude({ ra: 280.46061837, dec: 0 }, 0, 0, Date.UTC(2000, 0, 1, 12)), 90, 1e-5);
  near(altitude({ ra: 0, dec: 90 }, -35, 0, Date.now()), -35, 1e-7);
});
test('Mars construction, water limits, dust and radiation, viable colony and failure', () => {
  let s = landing();
  const site = build(s, 12, 'Solar');
  assert.equal(site, s);
  assert.equal(forecast({ ...s, water: 0, sites: ['Oxygen', 'Solar'] }).oxygen, s.oxygen - 3.36);
  assert.ok(forecast({ ...s, sol: 7 }).available < forecast(s).available);
  for (const [i, m] of ['Extractor', 'Oxygen', 'Farm', 'Solar', 'Solar', 'Shield'].entries())
    s = build(s, i, m);
  assert.equal(s.parts, 0);
  assert.equal(forecast({ ...s, sol: 11 }).radiation, 4);
  for (let i = 0; i < 12; i++) s = advance(s);
  assert.ok(objectives(s).every((g) => g[1]));
  s = landing();
  for (let i = 0; i < 16; i++) s = advance(s);
  assert.equal(s.health, 0);
  assert.equal(advance(s), s);
});
test('NOVA summaries use actual sample variance and reject missing/invalid values', () => {
  assert.equal(seriesStats('1,2,3').sd, 1);
  assert.equal(seriesStats('1 2 3').mean, 2);
  for (const bad of ['', '1,,2', 'NaN,2', '1,1e500', '3', '0x1,2']) assert.equal(seriesStats(bad), null);
  const result = simulate(solar());
  assert.match(interpret(result, 'si'), /[\u0d80-\u0dff]/);
  assert.match(interpret(result, 'ta'), /[\u0b80-\u0bff]/);
  assert.match(prediction(1, 2, 'en'), /8.0000/);
});
test('cosmology model, planet energy balance, Plummer sphere and cubic impact law', () => {
  near(age(0, 67.4, 0.315), 13.797, 0.01);
  assert.ok(age(10, 67.4, 0.315) < 0.5);
  near(planet(1, 1, 1, 0.3, 1).temperature, 254.6, 0.1);
  near(circularSpeed(8, 100, 0), 231.86, 0.1);
  const energy = (d) => impactEnergy(d, 3000, 17).joules;
  assert.equal(energy(2), energy(1) * 8);
});
test('inspiral distance and frequency scaling, reachable soft dock', () => {
  const a = binary(1.4, 1.4, 20, 100),
    b = binary(1.4, 1.4, 40, 100);
  near(a.chirp, 1.21877, 0.0001);
  near(a.seconds / b.seconds, 2 ** (8 / 3), 1e-10);
  near(a.strain / binary(1.4, 1.4, 20, 200).strain, 2, 1e-9);
  let s = approach;
  for (let i = 0; i < 5; i++) s = dock(s, 0);
  for (let i = 0; i < 8; i++) s = dock(s, -1);
  for (let i = 0; i < 3; i++) s = dock(s, 0);
  assert.ok(s.range === 0 && s.speed <= 0.2);
});
test('catalog request constraints and malformed / oversized upstream failures', async () => {
  assert.equal(catalogUrl({ source: 'gaia', ra: '-1', dec: '1' }), null);
  assert.equal(catalogUrl({ source: 'mast', name: 'https://example.org' }), null);
  assert.throws(() => catalogRows({ data: [['A', 361, 0, 5]] }, true));
  const u = new URL('https://example.org');
  await assert.rejects(() => boundedJson(u, async () => new Response('x'.repeat(262145))), /budget/);
  await assert.rejects(() => boundedJson(u, async () => new Response('broken')));
});
test('local API integration, exact DOI check, cache and failure mapping', async (t) => {
  const app = express();
  let count = 0;
  app.use(
    observatory(async (url) => {
      count++;
      if (url.hostname === 'api.crossref.org')
        return Response.json({ message: { DOI: '10.1234/a', title: ['Test fixture'] } });
      if (url.hostname === 'mast.stsci.edu') throw Error('offline');
      assert.equal(url.hostname, 'gea.esac.esa.int');
      return Response.json({ data: [['Test fixture', 20, 10, 5]] });
    }),
  );
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const get = (path) => fetch('http://127.0.0.1:' + server.address().port + path);
  for (let i = 0; i < 2; i++) assert.equal((await get('/catalog?source=gaia&ra=1&dec=2')).status, 200);
  assert.equal(count, 1);
  assert.equal((await get('/catalog?source=mast&name=M31')).status, 502);
  assert.equal((await get('/catalog?source=gaia&ra=1&dec=100')).status, 400);
  assert.equal((await get('/doi?id=10.1234/a')).status, 200);
  assert.equal((await get('/doi?id=10.1234/b')).status, 502);
});

test('production middleware refuses foreign browser writes, rate-limits catalog and protects malformed requests', async (t) => {
  const original = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const { app } = await import('../server.ts');
  t.after(() => {
    if (original == null) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (origin) =>
    fetch(base + '/api/observatory/catalog', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: '{',
    });
  assert.equal((await post('https://foreign.invalid')).status, 403);
  const malformed = await post(base);
  assert.equal(malformed.status, 400);
  assert.equal(malformed.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(malformed.headers.get('x-powered-by'), null);
  assert.match(malformed.headers.get('content-security-policy'), /https:\/\/aladin.cds.unistra.fr/);
  const url = base + '/api/observatory/catalog?source=bad';
  for (let i = 0; i < 19; i++) assert.equal((await fetch(url)).status, 400);
  const limited = await fetch(url);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
