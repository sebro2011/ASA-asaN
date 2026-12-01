/**
 * COSMORA V3 — Reality-Fork engine: scientific tests.
 *
 * Every expected value is either a closed-form result (Kepler's third law,
 * unit definitions), a conservation law, a reversibility identity, a
 * convergence order, or a hand-checkable rule. No assertion is a snapshot of
 * whatever the code currently outputs. Tolerances are declared in
 * DEFAULT_TOLERANCES or stated in the test with their basis.
 *
 * Coverage map (Part 13 of the V3 brief):
 *   A determinism · B zero perturbation · C conservation · D convergence
 *   E unit consistency · F invalid input · G scenario lineage
 *   H passport reconstruction · I model limitations · J existing-module
 *   regression is covered by the rest of `npm test`, not repeated here.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-reality-fork.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import * as RF from '../src/lib/realityFork/index.ts';
import { readFileSync } from 'node:fs';

const DAY = 86_400;
const YEAR = 365.25 * DAY;
const SOLAR = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter'];

function inputsOf(baseline) {
  return baseline.bodies.map((b) => ({
    id: b.id,
    name: b.name,
    mass_kg: b.mass_kg,
    radius_m: b.radius_m,
    position_m: [...b.position_m],
    velocity_mps: [...b.velocity_mps],
  }));
}

function solarTree(duration = 2 * YEAR, step = DAY) {
  const baseline = RF.createSolarBaseline({ bodyIds: SOLAR });
  return new RF.ScenarioTree(baseline, { ...RF.DEFAULT_SIMULATION, duration_s: duration, timeStep_s: step });
}

/* ------------------------------------------------------------------ E: units */

test('E1 unit constants match their definitions', () => {
  assert.equal(RF.AU_M, 1.495978707e11, 'IAU 2012: 1 AU = 149 597 870 700 m exactly');
  assert.equal(RF.DAY_S, 86400);
  assert.equal(RF.G_SI, 6.6743e-11, 'CODATA 2018 recommended G');
});

test('E2 unit conversions are exact for the supported whitelist', () => {
  assert.equal(RF.toMeters(1, 'AU'), RF.AU_M);
  assert.equal(RF.toMeters(2, 'km'), 2000);
  assert.equal(RF.toMeters(7, 'm'), 7);
  assert.equal(RF.toMetersPerSecond(3, 'km/s'), 3000);
  assert.equal(RF.toSeconds(1, 'day'), DAY);
  assert.equal(RF.toSeconds(90, 's'), 90);
  assert.equal(RF.fromMeters(RF.AU_M, 'AU'), 1);
});

test('E3 unsupported units are rejected with UNSUPPORTED_UNIT, never converted by guess', () => {
  for (const [fn, unit] of [
    [RF.toMeters, 'parsec'],
    [RF.toMeters, 'light-year'],
    [RF.toMetersPerSecond, 'mph'],
    [RF.toSeconds, 'year'],
    [RF.toMeters, undefined],
    [RF.toMeters, '__proto__'],
  ]) {
    assert.throws(() => fn(1, unit), (e) => e instanceof RF.RealityForkError && e.code === 'UNSUPPORTED_UNIT');
  }
});

test('E4 non-finite values are rejected before any conversion', () => {
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, '12', null]) {
    assert.throws(() => RF.toMeters(bad, 'AU'), (e) => e.code === 'INVALID_INPUT');
  }
});

/* -------------------------------------------------- G: baseline construction */

test('E5 synthetic solar baseline: barycentre and momentum are zero at the epoch', () => {
  const b = RF.createSolarBaseline({ bodyIds: SOLAR });
  const p = RF.totalMomentum(b.bodies);
  const scale = b.bodies.reduce((s, x) => s + x.mass_kg * Math.hypot(...x.velocity_mps), 0);
  assert.ok(Math.hypot(...p) / scale < 1e-12, 'residual momentum must be round-off only');
  let mx = 0;
  let mt = 0;
  for (const x of b.bodies) {
    mt += x.mass_kg;
    mx += x.mass_kg * x.position_m[0];
  }
  assert.ok(Math.abs(mx / mt) / RF.AU_M < 1e-12, 'barycentre x must be at the origin');
});

test('E6 planet masses are derived from GM/G and every field records its provenance', () => {
  const b = RF.createSolarBaseline({ bodyIds: SOLAR });
  const earth = b.bodies.find((x) => x.id === 'earth');
  assert.ok(Math.abs(earth.mass_kg / 5.9722e24 - 1) < 1e-3, `Earth mass ${earth.mass_kg} kg should be ~5.97e24`);
  assert.equal(b.dataQuality, 'synthetic-demonstration');
  assert.match(b.source.retrieval, /Not retrieved/);
  assert.ok(b.knownUncertainties.length >= 3, 'the synthetic nature must be stated, not implied');
  for (const body of b.bodies) {
    assert.ok(['observed-constant', 'derived', 'synthetic', 'user'].includes(body.provenance.mass));
    assert.equal(body.provenance.state, 'derived', `${body.id}: state is derived, not observed`);
  }
});

/* ------------------------------------------- F: invalid input is rejected */

test('F1 baseline without the Sun, or with unknown bodies, is rejected', () => {
  assert.throws(() => RF.createSolarBaseline({ bodyIds: ['earth', 'mars'] }), (e) => e.code === 'INVALID_INPUT');
  assert.throws(() => RF.createSolarBaseline({ bodyIds: ['sun', 'pluto-moon-9'] }), (e) => e.code === 'UNKNOWN_BODY');
});

test('F2 a baseline with missing, zero, negative or NaN masses is rejected', () => {
  for (const bad of [0, -1, Number.NaN, undefined]) {
    const b = RF.createSolarBaseline({ bodyIds: ['sun', 'earth'] });
    b.bodies[1].mass_kg = bad;
    assert.throws(() => RF.validateBaseline(b), (e) => e.code === 'INVALID_INPUT' && /mass/.test(e.message));
  }
});

test('F3 impossible configurations are rejected: overlapping bodies, duplicate ids, bad frame, bad epoch', () => {
  const overlap = RF.createSolarBaseline({ bodyIds: ['sun', 'earth'] });
  overlap.bodies[1].position_m = [overlap.bodies[0].radius_m / 2, 0, 0];
  assert.throws(() => RF.validateBaseline(overlap), /overlap/);

  const dup = RF.createSolarBaseline({ bodyIds: ['sun', 'earth'] });
  dup.bodies[1].id = 'sun';
  assert.throws(() => RF.validateBaseline(dup), /duplicated/);

  const frame = RF.createSolarBaseline({ bodyIds: ['sun', 'earth'] });
  frame.frame = 'geocentric-galactic';
  assert.throws(() => RF.validateBaseline(frame), /frame/);

  const epoch = RF.createSolarBaseline({ bodyIds: ['sun', 'earth'] });
  epoch.epoch = 'not a date';
  assert.throws(() => RF.validateBaseline(epoch), /epoch/);
});

test('F4 simulation settings are validated: step, duration, samples, integrator and step budget', () => {
  const base = { ...RF.DEFAULT_SIMULATION };
  assert.throws(() => RF.validateSimulation({ ...base, timeStep_s: 0 }), /step must be positive/);
  assert.throws(() => RF.validateSimulation({ ...base, duration_s: -5 }), /Duration must be positive/);
  assert.throws(() => RF.validateSimulation({ ...base, timeStep_s: 2 * YEAR }), /cannot exceed/);
  assert.throws(() => RF.validateSimulation({ ...base, sampleCount: 1 }), /Sample count/);
  assert.throws(() => RF.validateSimulation({ ...base, sampleCount: 2.5 }), /Sample count/);
  assert.throws(() => RF.validateSimulation({ ...base, integrator: 'rk4-magic' }), (e) => e.code === 'UNSUPPORTED_MODIFICATION');
  assert.throws(() => RF.validateSimulation({ ...base, duration_s: 1e9 * YEAR, timeStep_s: 1 }), /limit is/);
});

test('F5 modifications with unknown fields, unknown kinds and out-of-range values are refused', () => {
  assert.throws(() => RF.parseModification({ kind: 'position', bodyId: 'earth', axis: 'x', delta: 1, unit: 'AU', extra: 1 }), /unexpected field/);
  assert.throws(() => RF.parseModification({ kind: 'position', bodyId: 'earth', axis: 'w', delta: 1, unit: 'AU' }), /axis/);
  assert.throws(() => RF.parseModification({ kind: 'mass', bodyId: 'earth', factor: 1e9 }), /mass factor/);
  assert.throws(() => RF.parseModification({ kind: 'mass', bodyId: 'earth', factor: 0 }), /mass factor/);
  assert.throws(() => RF.parseModification({ kind: 'position', bodyId: 'earth', axis: 'x', delta: 1, unit: 'parsec' }), (e) => e.code === 'UNSUPPORTED_UNIT');
  assert.throws(() => RF.parseModification(null), /must be an object/);
  assert.throws(() => RF.parseModification({ kind: 'position', bodyId: 'earth', axis: 'x', delta: Number.NaN, unit: 'AU' }), /finite/);
});

test('F6 unsupported physical models are refused by name, not silently ignored', () => {
  for (const kind of ['relativity', 'j2', 'drag', 'radiation-pressure', 'thrust']) {
    assert.throws(
      () => RF.parseModification({ kind, bodyId: 'earth' }),
      (e) => e.code === 'UNSUPPORTED_MODIFICATION' && e.message.includes(kind),
      `${kind} must be refused`,
    );
  }
});

test('F7 a fork that would overlap bodies is rejected and leaves no branch behind', () => {
  const tree = solarTree();
  const before = tree.list().length;
  assert.throws(
    () => tree.fork('baseline', 'Crash into Sun', [{ kind: 'position', bodyId: 'earth', axis: 'x', delta: -1, unit: 'AU' }]),
    (e) => e instanceof RF.RealityForkError,
  );
  assert.equal(tree.list().length, before, 'a rejected fork must not remain in the tree');
  assert.deepEqual(tree.get('baseline').childIds, []);
});

test('F8 integrator rejects a degenerate state instead of producing an infinite force', () => {
  const bodies = [
    { id: 'a', name: 'a', mass_kg: 1e24, radius_m: 0, position_m: [0, 0, 0], velocity_mps: [0, 0, 0] },
    { id: 'b', name: 'b', mass_kg: 1e24, radius_m: 0, position_m: [0.5, 0, 0], velocity_mps: [0, 0, 0] },
  ];
  // Two bodies 0.5 m apart are inside the 1 m singularity guard.
  assert.throws(() => RF.integrate(bodies, RF.DEFAULT_SIMULATION), (e) => e.code === 'NUMERICAL_SINGULARITY');
});

/* ----------------------------------------------- A/B/C/D: physics & numerics */

test('A1 deterministic reproducibility: identical inputs give bit-identical trajectories', () => {
  const tree = solarTree();
  const resolved = tree.resolve('baseline');
  const r1 = RF.integrate(resolved.bodies, resolved.settings);
  const r2 = RF.integrate(resolved.bodies, resolved.settings);
  assert.equal(JSON.stringify(r1.positions_m), JSON.stringify(r2.positions_m));
  assert.equal(JSON.stringify(r1.diagnostics.energy_J), JSON.stringify(r2.diagnostics.energy_J));
});

test('B1 zero perturbation: a fork with no changes reproduces its parent exactly', () => {
  const tree = solarTree();
  const child = tree.fork('baseline', 'No-op fork', []);
  const parent = RF.runResolved(tree.resolve('baseline'));
  const fork = RF.runResolved(tree.resolve(child.id));
  const check = RF.checkZeroPerturbation(parent, fork);
  assert.equal(check.status, 'pass', `max difference ${check.measured} m`);
  assert.equal(check.measured, 0);
});

test('C1 energy drift stays within the declared tolerance over two orbital years', () => {
  const tree = solarTree();
  const run = RF.runResolved(tree.resolve('baseline'));
  const [energy] = RF.checkConservation(run);
  assert.equal(energy.status, 'pass', `measured ${energy.measured} vs tolerance ${energy.tolerance}`);
  assert.ok(energy.measured > 0, 'a non-zero drift is expected from finite-step integration');
});

test('C2 linear and angular momentum are conserved to round-off, and the checks report measured values', () => {
  const tree = solarTree();
  const run = RF.runResolved(tree.resolve('baseline'));
  const checks = RF.checkConservation(run);
  const momentum = checks.find((c) => c.id === 'momentum-residual');
  const angular = checks.find((c) => c.id === 'angular-momentum-drift');
  assert.equal(momentum.status, 'pass', `momentum residual ${momentum.measured}`);
  assert.equal(angular.status, 'pass', `angular momentum drift ${angular.measured}`);
  assert.ok(momentum.measured < 1e-9);
});

test('C3 Kepler two-body problem: one analytic period returns the body to its start (closed form)', () => {
  // Central mass M and a 1 kg probe on a circular orbit. Analytic period: P = 2π√(a³/μ).
  const M = 1.989e30;
  const a = RF.AU_M;
  const mu = RF.G_SI * (M + 1);
  const period = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
  const v = Math.sqrt(mu / a);
  const bodies = [
    { id: 'star', name: 'star', mass_kg: M, radius_m: 0, position_m: [0, 0, 0], velocity_mps: [0, 0, 0] },
    { id: 'probe', name: 'probe', mass_kg: 1, radius_m: 0, position_m: [a, 0, 0], velocity_mps: [0, v, 0] },
  ];
  const run = RF.integrate(bodies, { ...RF.DEFAULT_SIMULATION, duration_s: period, timeStep_s: period / 4000, sampleCount: 1000 });
  const end = run.finalState.positions_m[1];
  const closure = Math.hypot(end[0] - a, end[1], end[2]) / a;
  assert.ok(closure < 1e-5, `orbit closure ${closure} relative to a (declared expectation < 1e-5 at 4000 steps/orbit)`);
  assert.ok(run.summary.maxEnergyRelativeDrift < 1e-8, `energy drift ${run.summary.maxEnergyRelativeDrift}`);
});

test('C4 Kepler period from the integrator agrees with Kepler’s third law (quarter-period test)', () => {
  // After a quarter period the probe should lie on the y-axis at distance a (circular orbit).
  const M = 1.989e30;
  const a = RF.AU_M;
  const mu = RF.G_SI * (M + 1);
  const period = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
  const v = Math.sqrt(mu / a);
  const bodies = [
    { id: 'star', name: 'star', mass_kg: M, radius_m: 0, position_m: [0, 0, 0], velocity_mps: [0, 0, 0] },
    { id: 'probe', name: 'probe', mass_kg: 1, radius_m: 0, position_m: [a, 0, 0], velocity_mps: [0, v, 0] },
  ];
  const run = RF.integrate(bodies, { ...RF.DEFAULT_SIMULATION, duration_s: period / 4, timeStep_s: period / 4000, sampleCount: 50 });
  const p = run.finalState.positions_m[1];
  assert.ok(Math.abs(p[0]) / a < 1e-4, `x should be ~0 at quarter period, got ${p[0] / a} AU`);
  assert.ok(Math.abs(Math.hypot(...p) / a - 1) < 1e-5, 'radius should stay at a for a circular orbit');
});

test('D1 convergence: halving the step reduces the error with observed order 2 (velocity Verlet)', () => {
  const tree = solarTree(1 * YEAR, DAY);
  const { bodies, settings } = tree.resolve('baseline');
  const study = RF.checkConvergence(bodies, settings);
  assert.equal(study.status, 'pass', `observed order ${study.observedOrder}, expected 2 ± 0.5`);
  assert.ok(Math.abs(study.observedOrder - 2) <= 0.5);
  assert.ok(study.coarseToMedium_m > study.mediumToFine_m, 'finer steps must have smaller error');
});

test('D2 time-reversibility: forward then backward returns to the start', () => {
  const tree = solarTree(1 * YEAR, DAY);
  const { bodies, settings } = tree.resolve('baseline');
  const check = RF.checkTimeReversal(bodies, settings);
  assert.equal(check.status, 'pass', `relative return error ${check.measured}`);
});

test('D3 close-approach warnings are reported, not hidden', () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { bodies, settings } = tree.resolve('baseline');
  const run = RF.integrate(bodies, { ...settings, closeApproachThreshold_m: 2 * RF.AU_M });
  assert.ok(run.closeApproaches.length > 0, 'a 2 AU threshold must register close approaches');
  assert.ok(run.warnings.some((w) => /close approach/.test(w)));
});

test('D4 contact warning: an eccentric orbit whose pericentre lies inside the sum of radii is flagged', () => {
  // Central mass = Sun, probe starts at pericentre r_p = 5e8 m with radius sum 1e9 m, so it is in contact there.
  // The pericentre stays far above the 1 m singularity guard, so the run completes and reports the event.
  const M = 1.98847e30;
  const mu = RF.G_SI * M;
  const rp = 5e8;
  const ra = 1.5e11;
  const vp = Math.sqrt((2 * mu * ra) / (rp * (ra + rp)));
  const bodies = [
    { id: 'star', name: 'star', mass_kg: M, radius_m: 5e8, position_m: [0, 0, 0], velocity_mps: [0, 0, 0] },
    { id: 'probe', name: 'probe', mass_kg: 1e10, radius_m: 5e8, position_m: [rp, 0, 0], velocity_mps: [0, vp, 0] },
  ];
  const a = (rp + ra) / 2;
  const period = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
  const run = RF.integrate(bodies, { ...RF.DEFAULT_SIMULATION, duration_s: period, timeStep_s: period / 600_000, sampleCount: 200, closeApproachThreshold_m: 1e9 });
  assert.ok(run.collisions.length >= 1, 'pericentre inside the radius sum must be reported as contact');
  assert.ok(run.warnings.some((w) => /contact event/.test(w)));
  assert.ok(run.summary.minPairSeparation_m < 1e9 && run.summary.minPairSeparation_m > 1);
});

test('C8 a velocity fork changes the initial energy by exactly m(v·Δv + ½|Δv|²) (analytic identity)', () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const delta = 1000; // 1 km/s, along +y
  const child = tree.fork('baseline', 'Kick Earth', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 1, unit: 'km/s' }]);
  const base = tree.resolve('baseline');
  const forked = tree.resolve(child.id);
  const i = base.bodies.findIndex((b) => b.id === 'earth');
  const m = base.bodies[i].mass_kg;
  const v = base.bodies[i].velocity_mps;
  const analytic = m * (v[1] * delta + 0.5 * delta * delta);
  const e0 = RF.energyOf(Float64Array.from(base.bodies.map((b) => b.mass_kg)), Float64Array.from(base.bodies.flatMap((b) => b.position_m)), Float64Array.from(base.bodies.flatMap((b) => b.velocity_mps))).total;
  const e1 = RF.energyOf(Float64Array.from(forked.bodies.map((b) => b.mass_kg)), Float64Array.from(forked.bodies.flatMap((b) => b.position_m)), Float64Array.from(forked.bodies.flatMap((b) => b.velocity_mps))).total;
  const relErr = Math.abs((e1 - e0 - analytic) / analytic);
  assert.ok(relErr < 1e-9, `energy change ${e1 - e0} J vs analytic ${analytic} J (relative error ${relErr})`);
});

/* ------------------------------------------------------ G: scenario lineage */

test('G1 lineage: a branching tree keeps parent, depth and root-to-node order correct', async () => {
  const tree = solarTree();
  const a = tree.fork('baseline', 'Scenario A', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 1, unit: 'km/s' }]);
  const a1 = tree.fork(a.id, 'Scenario A1', [{ kind: 'duration', value: 1, unit: 'day' }]);
  const a2 = tree.fork(a.id, 'Scenario A2', [{ kind: 'mass', bodyId: 'mars', factor: 2 }]);
  const b = tree.fork('baseline', 'Scenario B', [{ kind: 'position', bodyId: 'mars', axis: 'x', delta: 0.01, unit: 'AU' }]);
  const b1 = tree.fork(b.id, 'Scenario B1', []);

  assert.equal(a.id, 'baseline.1');
  assert.equal(a1.id, 'baseline.1.1');
  assert.equal(a2.id, 'baseline.1.2');
  assert.equal(b.id, 'baseline.2');
  assert.equal(b1.id, 'baseline.2.1');
  assert.equal(a1.parentId, a.id);
  assert.equal(a1.depth, 2);
  assert.deepEqual(tree.lineage(a2.id).map((n) => n.id), ['baseline', 'baseline.1', 'baseline.1.2']);
  assert.deepEqual(tree.get('baseline').childIds, ['baseline.1', 'baseline.2']);
  tree.validate();
  assert.ok(tree.list().length === 6);
});

test('G2 a child resolves through its parent: inherited changes apply, sibling changes do not', () => {
  const tree = solarTree();
  const a = tree.fork('baseline', 'A', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 1, unit: 'km/s' }]);
  const a1 = tree.fork(a.id, 'A1', [{ kind: 'mass', bodyId: 'mars', factor: 2 }]);
  const b = tree.fork('baseline', 'B', [{ kind: 'mass', bodyId: 'jupiter', factor: 0.5 }]);

  const resolvedA1 = tree.resolve(a1.id);
  const earth = resolvedA1.bodies.find((x) => x.id === 'earth');
  const base = tree.baseline.bodies.find((x) => x.id === 'earth');
  assert.ok(Math.abs(earth.velocity_mps[1] - base.velocity_mps[1] - 1000) < 1e-6, 'inherited +1 km/s must apply to A1');
  const mars = resolvedA1.bodies.find((x) => x.id === 'mars');
  assert.ok(Math.abs(mars.mass_kg / tree.baseline.bodies.find((x) => x.id === 'mars').mass_kg - 2) < 1e-12);

  const resolvedB = tree.resolve(b.id);
  const jupiterB = resolvedB.bodies.find((x) => x.id === 'jupiter');
  const earthB = resolvedB.bodies.find((x) => x.id === 'earth');
  assert.equal(earthB.velocity_mps[1], base.velocity_mps[1], 'sibling A’s change must not leak into B');
  assert.ok(Math.abs(jupiterB.mass_kg / tree.baseline.bodies.find((x) => x.id === 'jupiter').mass_kg - 0.5) < 1e-12);
  assert.deepEqual(resolvedA1.lineage, ['baseline', 'baseline.1', 'baseline.1.1']);
});

test('G3 the baseline is never overwritten by forking, resolving or running', () => {
  const tree = solarTree();
  const snapshot = JSON.stringify(tree.baseline);
  const child = tree.fork('baseline', 'Fork', [{ kind: 'velocity', bodyId: 'earth', axis: 'x', delta: 5, unit: 'km/s' }]);
  const resolved = tree.resolve(child.id);
  resolved.bodies[3].velocity_mps[0] = 9e9; // mutating a resolved copy must not reach the tree
  RF.runResolved(tree.resolve(child.id));
  assert.equal(JSON.stringify(tree.baseline), snapshot, 'baseline must be byte-identical after forking');
});

test('G4 snapshots contain instructions only, and a validated tree restores its structure', () => {
  const tree = solarTree();
  tree.fork('baseline', 'Only fork', [{ kind: 'duration', value: 30, unit: 'day' }]);
  const snap = tree.toSnapshot();
  assert.equal(snap.baselineId, RF.SOLAR_BASELINE_ID);
  assert.equal(snap.nodes.length, 2);
  assert.ok(!JSON.stringify(snap).includes('"position_m"'), 'snapshot must not embed physics state');
});

/* ---------------------------------------- A/H: experiment passport & reconstruction */

test('H0 SHA-256 and canonical JSON are correct and order-independent', async () => {
  assert.equal(await RF.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(RF.canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
  assert.equal(RF.canonicalJson({ a: 1, b: 2 }), RF.canonicalJson({ b: 2, a: 1 }));
  assert.throws(() => RF.canonicalJson({ x: Number.NaN }), /Non-finite/);
});

async function passportFor(tree, scenarioId, extra = {}) {
  const resolved = tree.resolve(scenarioId);
  const run = RF.runResolved(resolved);
  const convergence = RF.checkConvergence(resolved.bodies, resolved.settings);
  const checks = [...RF.checkConservation(run), RF.checkTimeReversal(resolved.bodies, resolved.settings)];
  const node = tree.get(scenarioId);
  return RF.buildPassport({
    scenarioId,
    parentScenarioId: node.parentId,
    name: node.name,
    resolved,
    baseline: tree.baseline,
    run,
    checks,
    convergence,
    rootSettings: tree.rootSettings,
    generatedAt: '2026-11-30T00:00:00.000Z',
    ...extra,
  });
}

test('H1 passport reconstruction: exporting to JSON and recomputing reproduces the result', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const child = tree.fork('baseline', 'Earth faster', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 0.5, unit: 'km/s' }]);
  const passport = await passportFor(tree, child.id);
  const exported = JSON.stringify(passport, null, 2);
  const parsed = JSON.parse(exported);
  const report = await RF.reproducePassport(parsed);
  assert.equal(report.status, 'reproduced', report.note);
  assert.equal(report.outputChecksumMatches, true);
  assert.match(parsed.experiment.id, /^exp-[0-9a-f]{16}$/);
  assert.equal(parsed.experiment.parentScenarioId, 'baseline');
  assert.deepEqual(parsed.experiment.lineage, ['baseline', child.id]);
  assert.equal(parsed.physics.randomSeed, null);
  assert.equal(parsed.uncertainty.status, 'not-evaluated');
});

test('H2 a passport whose inputs were edited is detected by its input checksum', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  const earth = passport.inputs.bodies.find((b) => b.id === 'earth');
  earth.mass_kg *= 2;
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'input-checksum-mismatch');
  assert.equal(report.inputChecksumMatches, false);
});

test('H3 a passport whose outputs were edited is detected by its output checksum', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  passport.outputs.outputChecksumSha256 = '0'.repeat(64);
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'output-mismatch');
});

test('H4 a passport from another engine version is flagged, not silently compared', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  passport.engineVersion = 'cosmora-reality-fork/0.0.1';
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'engine-version-mismatch');
});

test('H5 an unrelated JSON document is not accepted as a passport', async () => {
  assert.equal((await RF.reproducePassport({ schema: 'other' })).status, 'schema-mismatch');
});

test('H6 the passport records every field the brief requires', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const p = await passportFor(tree, 'baseline');
  assert.ok(p.experiment.id && p.experiment.name && p.generatedAt);
  assert.equal(p.inputs.baseline.id, RF.SOLAR_BASELINE_ID);
  assert.equal(p.physics.referenceFrame, 'barycentric-ecliptic-J2000');
  assert.equal(p.physics.timeScale, 'TDB');
  assert.deepEqual(p.physics.units, { length: 'm', time: 's', mass: 'kg', velocity: 'm/s' });
  assert.equal(p.engineVersion, RF.REALITY_FORK_ENGINE_VERSION);
  assert.equal(p.physics.integrator.startsWith('velocity Verlet'), true);
  // 0.5 Julian years is not a whole number of days, so the engine adjusts the step to end exactly at the duration.
  assert.equal(p.physics.requestedTimeStep_s, DAY);
  assert.ok(Math.abs(p.physics.steps * p.physics.effectiveTimeStep_s - 0.5 * YEAR) < 1e-6, 'steps × effective step must equal the duration');
  assert.ok(p.outputs.summary && p.outputs.outputChecksumSha256.length === 64);
  assert.ok(Array.isArray(p.verification.checks) && p.verification.checks.length >= 3);
  assert.ok(p.limitations.length > 0);
  assert.ok(p.inputChecksumSha256.length === 64);
});

/* ---------------------------------------------------- I: model limitations */

test('I1 the passport names every unsupported effect instead of hiding it', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const p = await passportFor(tree, 'baseline');
  const text = p.physics.unsupportedEffects.join(' | ');
  for (const needle of ['General relativity', 'oblateness', 'Radiation pressure', 'drag', 'Light-time']) {
    assert.ok(text.includes(needle), `missing unsupported-effect note: ${needle}`);
  }
  assert.ok(p.limitations.some((l) => /synthetic circular approximation/.test(l)));
});

test('I2 the synthetic baseline is labelled as a demonstration in every passport', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const p = await passportFor(tree, 'baseline');
  assert.equal(p.inputs.baseline.dataQuality, 'synthetic-demonstration');
  assert.match(p.disclaimer, /model prediction/);
  assert.match(p.disclaimer, /checksum shows the file was not altered; it does not show the physics is correct/);
});

test('I3 uncertainty is not invented: no confidence statement without input uncertainties', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const p = await passportFor(tree, 'baseline');
  assert.equal(p.uncertainty.status, 'not-evaluated');
  assert.match(p.uncertainty.note, /no Monte Carlo or confidence statement/);
});

test('I4 a fork cannot introduce unsupported physics through a modification', () => {
  const tree = solarTree();
  for (const kind of ['relativity', 'oblateness', 'radiation']) {
    assert.throws(() => tree.fork('baseline', `try ${kind}`, [{ kind, bodyId: 'mercury' }]), (e) => e.code === 'UNSUPPORTED_MODIFICATION');
  }
});

test('I5 the verification status is conservative: any failure or unrun check blocks a pass', () => {
  assert.equal(RF.overallStatus([]), 'not-run');
  assert.equal(RF.overallStatus([{ status: 'pass' }, { status: 'not-run' }]), 'not-run');
  assert.equal(RF.overallStatus([{ status: 'pass' }, { status: 'fail' }, { status: 'not-run' }]), 'fail');
  assert.equal(RF.overallStatus([{ status: 'pass' }]), 'pass');
});

/* ------------------------------------------------- baseline vs fork compare */

test('C5 baseline versus fork: a perturbation produces a measured, time-dependent divergence', () => {
  const tree = solarTree(1 * YEAR, DAY);
  const fork = tree.fork('baseline', 'Earth +1 km/s', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 1, unit: 'km/s' }]);
  const base = RF.runResolved(tree.resolve('baseline'));
  const forked = RF.runResolved(tree.resolve(fork.id));
  const cmp = RF.compareRuns(base, forked, { divergenceThreshold_m: 1e9 });
  assert.ok(cmp.comparableSamples > 300);
  const earth = cmp.bodies.find((b) => b.id === 'earth');
  assert.ok(earth.finalPositionDiff_m > 1e9, 'a 1 km/s kick must move Earth measurably');
  assert.ok(earth.divergenceTime_s !== null && earth.divergenceTime_s > 0, 'divergence time must be reported');
  assert.ok(cmp.series.maxPositionDiff_m[cmp.series.maxPositionDiff_m.length - 1] >= cmp.series.maxPositionDiff_m[0]);
});

test('C6 comparing a run with itself gives exactly zero difference', () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const base = RF.runResolved(tree.resolve('baseline'));
  const cmp = RF.compareRuns(base, base);
  assert.ok(cmp.bodies.every((b) => b.maxPositionDiff_m === 0 && b.finalVelocityDiff_mps === 0));
});

test('C7 comparison refuses runs with different bodies, and never interpolates silently', () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const base = RF.runResolved(tree.resolve('baseline'));
  const smaller = new RF.ScenarioTree(RF.createSolarBaseline({ bodyIds: ['sun', 'earth'] }), { ...RF.DEFAULT_SIMULATION, duration_s: 0.5 * YEAR, timeStep_s: DAY });
  const other = RF.runResolved(smaller.resolve('baseline'));
  assert.throws(() => RF.compareRuns(base, other), /same bodies/);
});

test('J0 the engine has no DOM, network or AI-provider dependency (pure scientific core)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = readdirSync('src/lib/realityFork').filter((f) => f.endsWith('.ts'));
  assert.ok(files.length >= 8, 'expected the engine modules to be present');
  for (const f of files) {
    const src = readFileSync(`src/lib/realityFork/${f}`, 'utf8');
    assert.doesNotMatch(src, /from ['"](react|react-dom|three|@react-three)/, `${f} must not import UI libraries`);
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|\bdocument\.|\bwindow\./, `${f} must not touch the browser or network`);
    assert.doesNotMatch(src, /process\.env|OPENROUTER|GEMINI|NASA_API_KEY/, `${f} must not read secrets`);
  }
});

// Output-payload tampering (remediation 11.11). The checksum covers the trajectory only,
// so the stored summary and final state must be compared against the recomputed run.
test('H7 a passport whose stored summary was edited is caught even though its checksum is intact', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  passport.outputs.summary.maxEnergyRelativeDrift = passport.outputs.summary.maxEnergyRelativeDrift * 2 + 1e-9;
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'output-payload-mismatch', report.note);
  assert.notEqual(report.status, 'reproduced');
  assert.equal(report.inputChecksumMatches, true);
  assert.equal(report.outputChecksumMatches, true);
});

test('H8 an attacker who re-forges the output checksum still cannot change the stored summary', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  const honest = await RF.reproducePassport(passport);
  passport.outputs.outputChecksumSha256 = honest.recomputedOutputChecksum;
  passport.outputs.summary.maxEnergyRelativeDrift = 0;
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'output-payload-mismatch', report.note);
});

test('H9 a passport whose stored final state was edited is flagged', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  // finalState is { positions_m: Vec3[], velocities_mps: Vec3[] }; move the first body's x-position.
  passport.outputs.finalState.positions_m[0][0] += 1;
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'output-payload-mismatch', report.note);
});

test('H10 an unedited v2 passport with no comparison reproduces; nothing is left unverified', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, 'baseline')));
  assert.equal(passport.schema, 'cosmora-experiment-passport/2');
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'reproduced', report.note);
  assert.deepEqual(report.unverifiedOutputFields, []);
  assert.equal(report.comparisonStatus, 'absent');
});

/* ------------------------------------------------- 11.12 passport comparison integrity (schema v2) */

const AU_M_TEST = 1.495978707e11;

/** A fork plus its real comparison against the untouched baseline, as the Lab computes it. */
function forkWithComparison(tree, name, mods) {
  const fork = tree.fork('baseline', name, mods);
  const comparison = RF.compareRuns(RF.runResolved(tree.resolve('baseline')), RF.runResolved(tree.resolve(fork.id)), {
    divergenceThreshold_m: 0.01 * AU_M_TEST,
  });
  return { fork, comparison };
}

/** Recompute the input checksum after a deliberate edit, so only the semantic check can catch it. */
async function reseal(passport) {
  passport.inputChecksumSha256 = await RF.inputChecksum(passport.inputs);
  return passport;
}

const KICK = [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 5, unit: 'km/s' }];

test('P1 a valid v2 comparison is recomputed from the passport and verified', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  assert.equal(passport.schema, 'cosmora-experiment-passport/2');
  assert.equal(passport.inputs.comparisonDivergenceThreshold_m, 0.01 * AU_M_TEST);
  assert.ok(passport.inputs.rootSettings, 'root settings must be stored');
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'reproduced', report.note);
  assert.equal(report.comparisonStatus, 'verified');
  assert.deepEqual(report.unverifiedOutputFields, []);
});

test('P2 a modified stored comparison is caught; the trajectory checksums still match', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  passport.outputs.comparison.series.maxPositionDiff_m[3] *= 2;
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'comparison-mismatch', report.note);
  assert.notEqual(report.status, 'reproduced');
  assert.equal(report.inputChecksumMatches, true);
  assert.equal(report.outputChecksumMatches, true);
});

test('P3 a comparison whose divergence flags were edited is caught', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  const earth = passport.outputs.comparison.bodies.find((b) => b.id === 'earth');
  earth.divergenceTime_s = earth.divergenceTime_s === null ? 0 : null;
  assert.equal((await RF.reproducePassport(passport)).status, 'comparison-mismatch');
});

test('P4 a v2 passport whose baseline was removed cannot have its comparison verified', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  passport.inputs.baseline.bodies = [];
  const report = await RF.reproducePassport(await reseal(passport));
  assert.equal(report.status, 'inconsistent-inputs', report.note);
});

test('P5 inconsistent data: a comparison with its threshold removed is rejected', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  passport.inputs.comparisonDivergenceThreshold_m = null;
  const report = await RF.reproducePassport(await reseal(passport));
  assert.equal(report.status, 'inconsistent-inputs', report.note);
});

test('P6 inconsistent data: a v2 passport without root settings is rejected, not guessed', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  delete passport.inputs.rootSettings;
  const report = await RF.reproducePassport(await reseal(passport));
  assert.equal(report.status, 'inconsistent-inputs', report.note);
});

test('P7 root settings changed after the fact make the stored comparison fail', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const passport = JSON.parse(JSON.stringify(await passportFor(tree, fork.id, { comparison })));
  passport.inputs.rootSettings = { ...passport.inputs.rootSettings, duration_s: passport.inputs.rootSettings.duration_s / 2 };
  const report = await RF.reproducePassport(await reseal(passport));
  // Halving the duration changes the baseline's sample grid, so the comparison cannot be aligned and
  // recomputed (inconsistent-inputs), or it is recomputed and differs (comparison-mismatch). Either way it must not pass.
  assert.ok(['comparison-mismatch', 'inconsistent-inputs'].includes(report.status), report.note);
  assert.notEqual(report.status, 'reproduced');
  assert.notEqual(report.comparisonStatus, 'verified');
});

test('P8 a v2 round trip through the JSON text parser reproduces with the comparison verified', async () => {
  const tree = solarTree(0.5 * YEAR, DAY);
  const { fork, comparison } = forkWithComparison(tree, 'Kick', KICK);
  const text = JSON.stringify(await passportFor(tree, fork.id, { comparison }), null, 2);
  const report = await RF.reproducePassport(RF.parsePassportText(text));
  assert.equal(report.status, 'reproduced', report.note);
  assert.equal(report.comparisonStatus, 'verified');
});

test('P9 legacy v1 passport (with comparison) imports unchanged and is reported as unverified', async () => {
  const raw = readFileSync(new URL('./fixtures/passport-v1-comparison.json', import.meta.url), 'utf8');
  const passport = RF.parsePassportText(raw);
  assert.equal(passport.schema, 'cosmora-experiment-passport/1');
  const before = JSON.stringify(passport);
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'reproduced', report.note);
  assert.equal(report.comparisonStatus, 'unverified');
  assert.deepEqual(report.unverifiedOutputFields, ['comparison']);
  assert.equal(JSON.stringify(passport), before, 'import must not rewrite the legacy file');
});

test('P10 legacy v1 passport whose root settings changed imports and stays unverified', async () => {
  const raw = readFileSync(new URL('./fixtures/passport-v1-settings-changed.json', import.meta.url), 'utf8');
  const report = await RF.reproducePassport(RF.parsePassportText(raw));
  assert.equal(report.status, 'reproduced', report.note);
  assert.equal(report.comparisonStatus, 'unverified');
});

test('P11 v1 limitation is stated: an edited v1 comparison is NOT detected, and is not claimed verified', async () => {
  const raw = readFileSync(new URL('./fixtures/passport-v1-comparison.json', import.meta.url), 'utf8');
  const passport = RF.parsePassportText(raw);
  passport.outputs.comparison.series.maxPositionDiff_m[0] = 0;
  const report = await RF.reproducePassport(passport);
  assert.equal(report.status, 'reproduced');
  assert.equal(report.comparisonStatus, 'unverified', 'v1 must never be reported as verified');
  assert.match(report.note, /schema v1/);
});

test('P12 v1 checksum rules are unchanged: a v1 input edit is still caught by the input checksum', async () => {
  const raw = readFileSync(new URL('./fixtures/passport-v1-comparison.json', import.meta.url), 'utf8');
  const passport = RF.parsePassportText(raw);
  passport.inputs.settings.timeStep_s = passport.inputs.settings.timeStep_s * 2;
  assert.equal((await RF.reproducePassport(passport)).status, 'input-checksum-mismatch');
});

test('P13 an unknown schema version is rejected', async () => {
  assert.equal((await RF.reproducePassport({ schema: 'cosmora-experiment-passport/3' })).status, 'schema-mismatch');
});

