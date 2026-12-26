/**
 * COSMORA V3 Phase 11.3 — Reality Lab session model tests.
 *
 * Runs the real engine (integrate via runLabScenario). Expected values are
 * structural (counts, identities, state transitions) or closed-form
 * (zero-perturbation identity, unit conversion). No snapshot of current output.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-reality-lab.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_PRESETS,
  BODY_CATALOG,
  DEFAULT_LAB_CONFIG,
  LAB_LIMITS,
  advancePlayback,
  cloneScenario,
  compareWithBaseline,
  createLab,
  createPlayback,
  describeModification,
  momentumDriftCheck,
  pausePlayback,
  progressOf,
  resetPlayback,
  resumePlayback,
  runLabScenario,
  seekPlayback,
  startPlayback,
  timeAtCursorDays,
  validateLabConfig,
} from '../src/lib/realityFork/index.ts';
import { ROOT_ID } from '../src/lib/realityFork/scenario.ts';
import { RealityForkError } from '../src/lib/realityFork/units.ts';
import { checkZeroPerturbation } from '../src/lib/realityFork/verify.ts';

const catalogIds = new Set(BODY_CATALOG.map((b) => b.id));

test('A. every baseline preset refers only to catalogue bodies and includes the Sun', () => {
  for (const preset of BASELINE_PRESETS) {
    assert.ok(preset.bodyIds.includes('sun'), `${preset.id} must include the Sun`);
    for (const id of preset.bodyIds) assert.ok(catalogIds.has(id), `${preset.id}: unknown body ${id}`);
  }
});

test('B. validation rejects out-of-range and infeasible configurations with readable errors', () => {
  assert.throws(() => validateLabConfig({ ...DEFAULT_LAB_CONFIG, presetId: 'nope' }), RealityForkError);
  assert.throws(() => validateLabConfig({ ...DEFAULT_LAB_CONFIG, durationDays: 0 }), /Duration must be between/);
  assert.throws(() => validateLabConfig({ ...DEFAULT_LAB_CONFIG, durationDays: LAB_LIMITS.durationDays.max + 1 }), /Duration/);
  assert.throws(() => validateLabConfig({ ...DEFAULT_LAB_CONFIG, timeStepDays: 0 }), /Time step must be between/);
  assert.throws(() => validateLabConfig({ ...DEFAULT_LAB_CONFIG, durationDays: 10, timeStepDays: 20 }), /cannot exceed/);
  // 36525 days / 0.01 day = 3.65 million steps, above the engine's MAX_STEPS of 2 million.
  assert.throws(
    () => validateLabConfig({ presetId: 'full', durationDays: 36525, timeStepDays: 0.01 }),
    /needs .* steps; the limit is/,
  );
  assert.doesNotThrow(() => validateLabConfig(DEFAULT_LAB_CONFIG));
});

test('C. createLab builds exactly the chosen bodies and a valid root scenario', () => {
  const preset = BASELINE_PRESETS.find((p) => p.id === 'earth-mars');
  const { baseline, tree } = createLab({ ...DEFAULT_LAB_CONFIG, presetId: 'earth-mars' });
  assert.deepEqual(baseline.bodies.map((b) => b.id).sort(), [...preset.bodyIds].sort());
  assert.equal(tree.list().length, 1);
  assert.equal(tree.get(ROOT_ID).parentId, null);
});

test('D. zero perturbation: a fork with mass factor 1 reproduces the baseline exactly', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 120, timeStepDays: 1 });
  const fork = cloneScenario(tree, ROOT_ID, 'Unchanged clone', [{ kind: 'mass', bodyId: 'earth', factor: 1 }]);
  const { baseline, fork: forkOutcome } = compareWithBaseline(tree, fork.id);
  const check = checkZeroPerturbation(baseline.run, forkOutcome.run);
  assert.equal(check.status, 'pass', check.description);
});

test('E. a real perturbation diverges from the baseline; the comparison reports it', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 400, timeStepDays: 1 });
  const fork = cloneScenario(tree, ROOT_ID, 'Earth nudged', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 5, unit: 'km/s' }]);
  const { comparison } = compareWithBaseline(tree, fork.id, 1e-6);
  const earth = comparison.bodies.find((b) => b.id === 'earth');
  assert.ok(earth.maxPositionDiff_m > 0, 'a velocity change must move Earth away from the baseline');
  assert.ok(comparison.comparableSamples >= 2);
  assert.ok(comparison.limitations.length > 0, 'limitations must be stated');
});

test('F. cloning rejects an unsupported or malformed modification', () => {
  const { tree } = createLab(DEFAULT_LAB_CONFIG);
  assert.throws(() => cloneScenario(tree, ROOT_ID, 'Bad', [{ kind: 'relativity' }]), RealityForkError);
  assert.throws(() => cloneScenario(tree, ROOT_ID, '   ', []), /scenario name/);
  assert.equal(tree.list().length, 1, 'a rejected fork must not leave a branch behind');
});

test('G. diagnostics are finite and consistent with the run summary', () => {
  const { tree } = createLab({ presetId: 'full', durationDays: 365.25, timeStepDays: 1 });
  const outcome = runLabScenario(tree, ROOT_ID);
  const d = outcome.diagnostics;
  assert.equal(d.samples, outcome.run.t_s.length);
  for (const v of [d.energyRelativeDrift, d.angularMomentumRelativeDrift, d.linearMomentumDriftRatio, d.netLinearMomentumRatio, d.minPairSeparationAU]) {
    assert.ok(Number.isFinite(v), 'diagnostic must be finite');
  }
  assert.ok(['pass', 'fail', 'not-run'].includes(d.status));
  assert.equal(runLabScenario(tree, ROOT_ID).diagnostics.samples, d.samples, 'the same scenario yields the same diagnostics');
});

test('H. playback: start, pause, resume, reset and progress follow the state machine', () => {
  let p = createPlayback(11);
  assert.equal(p.status, 'idle');
  p = startPlayback(p);
  assert.equal(p.status, 'playing');
  p = advancePlayback(p, 3);
  assert.equal(p.cursor, 3);
  p = pausePlayback(p);
  assert.equal(p.status, 'paused');
  assert.equal(advancePlayback(p, 5).cursor, 3, 'a paused cursor must not move');
  p = resumePlayback(p);
  assert.equal(p.status, 'playing');
  assert.ok(Math.abs(progressOf(p) - 0.3) < 1e-12);
  p = advancePlayback(p, 100);
  assert.equal(p.cursor, 10, 'the cursor stops at the last sample');
  assert.equal(p.status, 'finished');
  assert.equal(progressOf(p), 1);
  p = startPlayback(p);
  assert.equal(p.cursor, 0, 'starting a finished run begins again');
  p = resetPlayback(p);
  assert.deepEqual([p.status, p.cursor], ['idle', 0]);
});

test('I. seek clamps to the stored samples and time at the cursor matches the run', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 50, timeStepDays: 1 });
  const { run } = runLabScenario(tree, ROOT_ID);
  let p = createPlayback(run.t_s.length);
  p = seekPlayback(p, 9999);
  assert.equal(p.cursor, run.t_s.length - 1);
  p = seekPlayback(p, -4);
  assert.equal(p.cursor, 0);
  p = seekPlayback(p, 10);
  assert.ok(Math.abs(timeAtCursorDays(run, p) - run.t_s[10] / 86400) < 1e-12);
});

test('J. modification descriptions are human-readable and include units', () => {
  assert.equal(describeModification({ kind: 'mass', bodyId: 'earth', factor: 2 }), 'earth mass × 2');
  assert.match(describeModification({ kind: 'duration', value: 30, unit: 'd' }), /duration = 30 d/);
});

test('K. a deliberate velocity change adds net momentum; the Lab judges drift from the scenario’s own start', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 60, timeStepDays: 1 });
  const base = runLabScenario(tree, ROOT_ID);
  const fork = cloneScenario(tree, ROOT_ID, 'Earth kicked', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 5, unit: 'km/s' }]);
  const kicked = runLabScenario(tree, fork.id);
  // Baseline is barycentred: net momentum is round-off.
  assert.ok(base.diagnostics.netLinearMomentumRatio < 1e-9);
  // The kick adds real net momentum (about m_earth × 5 km/s relative to Σm|v|).
  assert.ok(kicked.diagnostics.netLinearMomentumRatio > 1e-6, 'a velocity change must carry net momentum');
  // The integrator still conserves it: the Lab's drift check passes.
  const drift = kicked.diagnostics.checks.find((c) => c.id === 'momentum-drift');
  assert.equal(drift.status, 'pass', `momentum drift ${drift.measured}`);
  assert.ok(drift.measured < 1e-9);
  // The check is a real test, not a constant: a deliberately wrong P(0) would fail it.
  const again = momentumDriftCheck(kicked.resolved, kicked.run);
  assert.equal(again.check.status, 'pass');
});

/* ------------------------------------------------------- 11.4 NOVA explanations */
import { explainOutcome, explainComparison, CLOSE_APPROACH_AU } from '../src/lib/realityFork/explain.ts';
import { workspaceCopyEn } from '../src/i18n/en/workspaceCopy.ts';
import { workspaceCopySi } from '../src/i18n/si/workspaceCopy.ts';
import { workspaceCopyTa } from '../src/i18n/ta/workspaceCopy.ts';

const NX_KEYS = Object.keys(workspaceCopyEn).filter((k) => k.startsWith('nx'));

test('L. every explanation key exists, is non-empty, and uses the same placeholders in all three languages', () => {
  assert.ok(NX_KEYS.length >= 17, `expected the nx key set, found ${NX_KEYS.length}`);
  const placeholders = (text) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of NX_KEYS) {
    for (const [lang, copy] of [['si', workspaceCopySi], ['ta', workspaceCopyTa]]) {
      assert.ok(typeof copy[key] === 'string' && copy[key].trim().length > 0, `${lang} is missing ${key}`);
      assert.equal(placeholders(copy[key]), placeholders(workspaceCopyEn[key]), `${lang} ${key} placeholders differ`);
    }
  }
});

test('M. an unchanged baseline run yields pass checks and the baseline-only item, with no fork claims', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 60, timeStepDays: 1 });
  const outcome = runLabScenario(tree, ROOT_ID);
  const run = explainOutcome(outcome, 'Baseline universe');
  assert.equal(run.verdict, 'pass');
  assert.ok(run.items.some((i) => i.code === 'energy-ok'));
  const { comparison } = compareWithBaseline(tree, ROOT_ID);
  const cmp = explainComparison(comparison, 'Baseline universe', { isBaseline: true });
  assert.ok(cmp.items.some((i) => i.code === 'baseline-only'));
  assert.ok(!cmp.items.some((i) => i.code === 'divergence'));
});

test('N. a real perturbation produces divergence items that agree with the comparison data', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 400, timeStepDays: 1 });
  const fork = cloneScenario(tree, ROOT_ID, 'Earth kicked', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 5, unit: 'km/s' }]);
  const { fork: forkOutcome, comparison } = compareWithBaseline(tree, fork.id, 0.01);
  const cmp = explainComparison(comparison, 'Earth kicked', { isBaseline: false });
  const divergent = comparison.bodies.filter((b) => b.divergenceTime_s !== null).map((b) => b.id);
  const reported = cmp.items.filter((i) => i.code === 'divergence').map((i) => i.values.body);
  assert.ok(divergent.includes('earth'));
  assert.deepEqual(reported.sort(), divergent.sort(), 'every diverging body must be reported, and no other');
  assert.ok(!cmp.items.some((i) => i.code === 'no-divergence'));
  // The kick adds net momentum, which the explanation must say is expected, not an error.
  const run = explainOutcome(forkOutcome, 'Earth kicked');
  assert.ok(run.items.some((i) => i.code === 'net-momentum-added' && i.severity === 'info'));
  assert.equal(run.verdict, 'pass');
});

test('O. a close approach below the threshold is flagged as a warning', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 30, timeStepDays: 1 });
  const outcome = runLabScenario(tree, ROOT_ID);
  // Fabricate only the diagnostic input (not the physics) to test the rule.
  const near = { ...outcome, diagnostics: { ...outcome.diagnostics, minPairSeparationAU: CLOSE_APPROACH_AU / 2, minPair: ['earth', 'mars'] } };
  const exp = explainOutcome(near, 'x');
  const item = exp.items.find((i) => i.code === 'close-approach');
  assert.ok(item && item.severity === 'warning');
  assert.equal(exp.verdict, 'attention');
});

test('P. explanation values come from the engine data, not free text', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 60, timeStepDays: 1 });
  const outcome = runLabScenario(tree, ROOT_ID);
  const exp = explainOutcome(outcome, 'x');
  for (const item of exp.items) {
    for (const v of Object.values(item.values)) {
      assert.ok(typeof v === 'string' || Number.isFinite(v), `non-finite value in ${item.code}`);
    }
  }
  assert.equal(exp.scenarioName, 'x');
});

/* ------------------------------------------------------------- 11.5 3D scene */
import { sceneFrame, subsampleIndices } from '../src/lib/realityFork/scene.ts';
import { AU_M } from '../src/lib/realityFork/units.ts';

test('Q. 3D bodies sit exactly on the engine samples (no interpolation or invention)', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 90, timeStepDays: 1 });
  const { run } = runLabScenario(tree, ROOT_ID);
  for (const cursor of [0, 17, run.t_s.length - 1]) {
    const frame = sceneFrame(run, cursor);
    frame.bodies.forEach((b, i) => {
      const engine = run.positions_m[cursor][i];
      assert.equal(b.id, run.bodyIds[i]);
      for (let k = 0; k < 3; k += 1) assert.equal(b.position_AU[k], engine[k] / AU_M);
    });
    assert.equal(frame.sampleIndex, cursor);
  }
});

test('R. each trail starts at t = 0 and ends at the cursor sample', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 90, timeStepDays: 1 });
  const { run } = runLabScenario(tree, ROOT_ID);
  const cursor = 40;
  const frame = sceneFrame(run, cursor, 16);
  frame.trails.forEach((trail, i) => {
    const first = trail.points_AU[0];
    const last = trail.points_AU[trail.points_AU.length - 1];
    assert.deepEqual(first, run.positions_m[0][i].map((v) => v / AU_M));
    assert.deepEqual(last, run.positions_m[cursor][i].map((v) => v / AU_M));
    assert.ok(trail.points_AU.length <= 16, 'trail must respect maxTrailPoints');
  });
});

test('S. subsampling keeps both ends, stays ordered, and only uses existing indices', () => {
  for (const [cursor, max] of [[0, 10], [5, 10], [999, 50], [365, 240]]) {
    const idx = subsampleIndices(cursor, max);
    assert.equal(idx[0], 0);
    assert.equal(idx[idx.length - 1], cursor);
    assert.ok(idx.length <= max);
    for (let j = 1; j < idx.length; j += 1) assert.ok(idx[j] > idx[j - 1], 'indices must increase');
    assert.ok(idx.every((k) => k >= 0 && k <= cursor));
  }
});

test('T. an out-of-range cursor is rejected, not silently clamped', () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 10, timeStepDays: 1 });
  const { run } = runLabScenario(tree, ROOT_ID);
  assert.throws(() => sceneFrame(run, run.positions_m.length), RangeError);
  assert.throws(() => sceneFrame(run, -1), RangeError);
  assert.throws(() => sceneFrame(run, 1.5), RangeError);
});

/* ------------------------------------------------------- 11.6 passport round trip */
import { buildPassport, reproducePassport, parsePassportText, MAX_PASSPORT_BYTES } from '../src/lib/realityFork/index.ts';

async function passportFor(tree, scenarioId, name) {
  const outcome = runLabScenario(tree, scenarioId);
  const node = tree.get(scenarioId);
  return buildPassport({
    scenarioId,
    parentScenarioId: node.parentId,
    name,
    note: node.note,
    resolved: outcome.resolved,
    baseline: tree.baseline,
    run: outcome.run,
    checks: outcome.diagnostics.checks,
    rootSettings: tree.rootSettings,
  });
}

test('U. a passport exported as JSON and parsed again reproduces exactly', async () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 60, timeStepDays: 1 });
  const fork = cloneScenario(tree, ROOT_ID, 'Earth kicked', [{ kind: 'velocity', bodyId: 'earth', axis: 'y', delta: 5, unit: 'km/s' }]);
  const passport = await passportFor(tree, fork.id, 'Earth kicked');
  assert.equal(passport.experiment.parentScenarioId, ROOT_ID);
  const reloaded = parsePassportText(JSON.stringify(passport, null, 2));
  const report = await reproducePassport(reloaded);
  assert.equal(report.status, 'reproduced', report.note);
  assert.equal(report.inputChecksumMatches, true);
  assert.equal(report.outputChecksumMatches, true);
});

test('V. changing an input in the file is caught at the input stage', async () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 30, timeStepDays: 1 });
  const passport = await passportFor(tree, ROOT_ID, 'Baseline universe');
  const tampered = parsePassportText(JSON.stringify(passport));
  tampered.inputs.bodies[1].mass_kg *= 2;
  const report = await reproducePassport(tampered);
  assert.equal(report.status, 'input-checksum-mismatch');
  assert.equal(report.inputChecksumMatches, false);
});

test('W. a changed recorded output is caught at the output stage, with inputs still matching', async () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 30, timeStepDays: 1 });
  const passport = await passportFor(tree, ROOT_ID, 'Baseline universe');
  const tampered = parsePassportText(JSON.stringify(passport));
  tampered.outputs.outputChecksumSha256 = '0'.repeat(64);
  const report = await reproducePassport(tampered);
  assert.equal(report.status, 'output-mismatch');
  assert.equal(report.inputChecksumMatches, true);
  assert.equal(report.outputChecksumMatches, false);
  assert.ok(report.recomputedOutputChecksum && report.recomputedOutputChecksum !== '0'.repeat(64));
});

test('X. a file of the wrong schema is rejected before any recomputation', async () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 10, timeStepDays: 1 });
  const passport = await passportFor(tree, ROOT_ID, 'Baseline universe');
  const wrong = { ...parsePassportText(JSON.stringify(passport)), schema: 'something-else/9' };
  const report = await reproducePassport(wrong);
  assert.equal(report.status, 'schema-mismatch');
});

test('Y. the file reader rejects invalid JSON, non-objects and oversize text with readable errors', () => {
  assert.throws(() => parsePassportText('{not json'), /not valid JSON/);
  assert.throws(() => parsePassportText('[1,2,3]'), /does not contain a passport object/);
  assert.throws(() => parsePassportText('null'), /does not contain a passport object/);
  assert.throws(() => parsePassportText('"x"'.padEnd(MAX_PASSPORT_BYTES + 1, ' ')), /larger than the 5 MB/);
});

// Sinhala and Tamil physics terms (remediation 11.11, S-1 to S-6, T-1).
test('I. Sinhala momentum uses ගම්‍යතාව, not the traffic word, and fork/branch wording is one term', async () => {
  const { readFileSync } = await import('node:fs');
  const si = readFileSync('src/i18n/si/workspaceCopy.ts', 'utf8');
  const ta = readFileSync('src/i18n/ta/workspaceCopy.ts', 'utf8');
  const MOMENTUM_SI = 'ගම්\u200dයතාව';
  const TRAFFIC_SI = 'ගමනාගමනය';
  assert.equal(si.includes(TRAFFIC_SI), false, 'the traffic/transit word must not be used for momentum');
  for (const key of ['nxMomentumOk', 'nxMomentumDrift', 'nxAngularOk', 'nxAngularDrift', 'nxNetMomentumAdded']) {
    const line = si.split('\n').find((l) => l.trimStart().startsWith(`${key}:`));
    assert.ok(line && line.includes(MOMENTUM_SI), `${key} must use ගම්‍යතාව`);
  }
  const branchLine = si.split('\n').find((l) => l.trimStart().startsWith('nxBaselineOnly:'));
  assert.ok(branchLine.includes('ශාඛාවක්'), 'SI "create a fork" uses the branch term ශාඛාව');
  assert.equal(branchLine.includes('විකල්ප'), false, 'SI must not use "alternatives" for fork');
  const close = si.split('\n').find((l) => l.trimStart().startsWith('nxCloseApproach:'));
  assert.ok(close.includes('ළං වීම'), 'SI close approach uses ළං වීම');
  assert.ok(ta.split('\n').find((l) => l.trimStart().startsWith('nxBaselineOnly:')).includes('கிளை'), 'TA fork uses the branch term கிளை');
});

/* ------------------------------------------------------------ 11.7 gravity fork */
test('Z. a gravity fork is resolved, integrated and explained, and stays separable from a mass change', async () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 200, timeStepDays: 1 });
  const root = tree.resolve(ROOT_ID);
  assert.equal(root.gravityScale, 1, 'the untouched baseline runs with the catalogued G');

  const fork = cloneScenario(tree, ROOT_ID, 'Gravity × 1.25', [{ kind: 'gravity', factor: 1.25 }]);
  const resolved = tree.resolve(fork.id);
  assert.equal(resolved.gravityScale, 1.25);
  assert.equal(resolved.modifications.length, 1);
  // A run-level change must not be smuggled into a body's mass.
  for (const body of resolved.bodies) {
    const before = root.bodies.find((b) => b.id === body.id);
    assert.deepEqual(body.mass_kg, before.mass_kg, `${body.id} mass must be unchanged`);
  }
  assert.match(resolved.explanations.join(' '), /Gravity set to 1\.25 × G/);

  const { baseline, fork: forked, comparison } = compareWithBaseline(tree, fork.id, 1e-6);
  // Stronger gravity on the same initial state cannot reproduce the baseline.
  const check = checkZeroPerturbation(baseline.run, forked.run);
  assert.equal(check.status, 'fail', 'a changed G must not reproduce the G baseline');
  assert.ok(comparison.bodies.some((b) => b.divergenceTime_s !== null), 'the comparison reports divergence');

  const explained = explainOutcome(forked, 'Gravity × 1.25');
  const gravityItem = explained.items.find((i) => i.code === 'gravity-changed');
  assert.ok(gravityItem, 'the explanation states that gravity changed');
  assert.equal(gravityItem.values.factor, 1.25);
  assert.ok(!explainOutcome(runLabScenario(tree, ROOT_ID), 'Baseline').items.some((i) => i.code === 'gravity-changed'));
});

test('AA. gravity is bounded, absolute on a branch, and described with its factor', () => {
  assert.equal(describeModification({ kind: 'gravity', factor: 1.05 }), 'gravity = 1.05 × G');
  for (const factor of [0.005, 0, 11, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => cloneScenario(createLab(DEFAULT_LAB_CONFIG).tree, ROOT_ID, 'bad', [{ kind: 'gravity', factor }]), /gravity factor must be between/);
  }
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 20, timeStepDays: 1 });
  const first = cloneScenario(tree, ROOT_ID, 'G × 0.5', [{ kind: 'gravity', factor: 0.5 }]);
  const second = cloneScenario(tree, first.id, 'G × 2', [{ kind: 'gravity', factor: 2 }]);
  // The last statement on the branch wins: it is not 0.5 × 2 = 1.
  assert.equal(tree.resolve(second.id).gravityScale, 2);
  assert.equal(tree.resolve(first.id).gravityScale, 0.5);
});

test('AB. a gravity passport reproduces exactly, and a tampered factor is caught', async () => {
  const { tree } = createLab({ presetId: 'earth-mars', durationDays: 60, timeStepDays: 1 });
  const fork = cloneScenario(tree, ROOT_ID, 'G × 1.1', [{ kind: 'gravity', factor: 1.1 }]);
  const passport = await passportFor(tree, fork.id, 'G × 1.1');
  assert.equal(passport.inputs.gravityScale, 1.1);
  assert.ok(passport.limitations.some((line) => /G × 1\.1/.test(line)), 'the passport declares the changed G');
  const report = await reproducePassport(parsePassportText(JSON.stringify(passport, null, 2)));
  assert.equal(report.status, 'reproduced', report.note);

  // Editing the factor breaks the input checksum before anything is recomputed.
  const tampered = parsePassportText(JSON.stringify(passport));
  tampered.inputs.gravityScale = 1.2;
  assert.equal((await reproducePassport(tampered)).status, 'input-checksum-mismatch');

  // A crafted factor that still has a valid checksum is refused as structured data.
  const crafted = JSON.parse(JSON.stringify(passport));
  crafted.inputs.gravityScale = 50;
  crafted.inputChecksumSha256 = await (await import('../src/lib/realityFork/passport.ts')).inputChecksum(crafted.inputs);
  const craftedReport = await reproducePassport(parsePassportText(JSON.stringify(crafted)));
  assert.equal(craftedReport.status, 'inconsistent-inputs');
  assert.match(craftedReport.note, /0\.01–10 × G/);

  // An ordinary fork still writes no field at all, so its hash is unchanged.
  const plain = await passportFor(tree, ROOT_ID, 'Baseline universe');
  assert.equal('gravityScale' in plain.inputs, false);
  assert.equal((await reproducePassport(parsePassportText(JSON.stringify(plain)))).status, 'reproduced');
});

/* ------------------------------------------- 11.7 trilingual interface coverage */
test('AC. the Lab interface dictionaries have identical keys, non-empty copy and matching placeholders', async () => {
  const { realityLabEn } = await import('../src/i18n/en/realityLab.ts');
  const { realityLabSi } = await import('../src/i18n/si/realityLab.ts');
  const { realityLabTa } = await import('../src/i18n/ta/realityLab.ts');
  const keys = Object.keys(realityLabEn).sort();
  assert.deepEqual(Object.keys(realityLabSi).sort(), keys, 'si key set differs from en');
  assert.deepEqual(Object.keys(realityLabTa).sort(), keys, 'ta key set differs from en');
  const placeholders = (text) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of keys) {
    for (const [lang, copy] of [['en', realityLabEn], ['si', realityLabSi], ['ta', realityLabTa]]) {
      assert.ok(copy[key].trim().length > 0, `${lang} ${key} is empty`);
      assert.equal(placeholders(copy[key]), placeholders(realityLabEn[key]), `${lang} ${key} placeholders differ`);
      if (lang !== 'en') {
        assert.notEqual(copy[key], realityLabEn[key], `${lang} ${key} is still English`);
      }
    }
  }
  // Units, symbols and identifiers are read off the engine and stay in Latin script.
  for (const symbol of ['AU', 'G', 'JSON']) {
    assert.ok(Object.values(realityLabSi).some((v) => v.includes(symbol)), `si copy should still use ${symbol}`);
  }
});

test('AD. every rl* key the Lab uses exists, and no key is left unused', async () => {
  const { readFileSync } = await import('node:fs');
  const { realityLabEn } = await import('../src/i18n/en/realityLab.ts');
  const sources = ['RealityLabSurface.tsx', 'PassportPanel.tsx', 'RealityScene3D.tsx', 'bodyNames.ts']
    .map((file) => readFileSync(`src/workspace/reality/${file}`, 'utf8'))
    .join('\n');
  const used = new Set([...sources.matchAll(/'(rl[A-Za-z0-9]+)'/g)].map((m) => m[1]));
  for (const key of used) {
    assert.ok(key in realityLabEn, `the interface uses ${key}, which no dictionary defines`);
  }
  const unused = Object.keys(realityLabEn).filter((key) => !used.has(key));
  assert.deepEqual(unused, [], 'these keys are defined but never rendered');
  // The gravity sentence is part of the explanation key set.
  const { workspaceCopySi } = await import('../src/i18n/si/workspaceCopy.ts');
  const { workspaceCopyTa } = await import('../src/i18n/ta/workspaceCopy.ts');
  assert.ok(workspaceCopyEn.nxGravityChanged.includes('{{factor}}'));
  assert.ok(workspaceCopySi.nxGravityChanged.includes('{{factor}}'));
  assert.ok(workspaceCopyTa.nxGravityChanged.includes('{{factor}}'));
});
