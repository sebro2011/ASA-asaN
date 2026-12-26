/**
 * Reality Lab session model — pure, no DOM, no React, no network.
 *
 * The Lab UI and tests use these functions; the physics stays in nbody.ts and
 * experiment.ts. Playback is a cursor over a run that the engine has already
 * computed in one pass (`integrate` is a batch function). Pause, resume, reset
 * and progress therefore move through the stored samples, and the UI says so.
 */

import { BODY_CATALOG, createSolarBaseline, type BaselineUniverse } from './baseline';
import { DEFAULT_SIMULATION, MAX_STEPS, type RunResult, type SimulationSettings } from './nbody';
import { compareRuns, runResolved, type ComparisonResult } from './experiment';
import { ScenarioTree, ROOT_ID, type Modification, type ScenarioNode } from './scenario';
import { DAY_S, RealityForkError } from './units';
import type { ResolvedScenario } from './scenario';
import { DEFAULT_TOLERANCES, checkConservation, overallStatus, type CheckResult, type CheckStatus } from './verify';

export interface BaselinePreset {
  id: string;
  label: string;
  bodyIds: readonly string[];
}

/** Baseline choices offered by the Lab. Every id must exist in BODY_CATALOG. */
export const BASELINE_PRESETS: readonly BaselinePreset[] = [
  { id: 'full', label: 'Sun + Mercury to Jupiter', bodyIds: ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter'] },
  { id: 'inner', label: 'Sun + inner planets', bodyIds: ['sun', 'mercury', 'venus', 'earth', 'mars'] },
  { id: 'earth-mars', label: 'Sun, Earth and Mars', bodyIds: ['sun', 'earth', 'mars'] },
  { id: 'earth-jupiter', label: 'Sun, Earth and Jupiter', bodyIds: ['sun', 'earth', 'jupiter'] },
];

export const LAB_LIMITS = {
  durationDays: { min: 1, max: 36525 },
  timeStepDays: { min: 0.01, max: 30 },
} as const;

export interface LabConfig {
  presetId: string;
  durationDays: number;
  timeStepDays: number;
}

export const DEFAULT_LAB_CONFIG: LabConfig = { presetId: 'full', durationDays: 365.25, timeStepDays: 1 };

export function presetById(id: string): BaselinePreset {
  const preset = BASELINE_PRESETS.find((p) => p.id === id);
  if (!preset) throw new RealityForkError('INVALID_INPUT', `Unknown baseline preset "${id}".`);
  return preset;
}

function requireInRange(value: number, range: { min: number; max: number }, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < range.min || value > range.max) {
    throw new RealityForkError(
      'INVALID_INPUT',
      `${label} must be between ${range.min} and ${range.max} days.`,
    );
  }
  return value;
}

/** Validate a Lab configuration. Throws RealityForkError with a readable message. */
export function validateLabConfig(config: LabConfig): LabConfig {
  presetById(config.presetId);
  requireInRange(config.durationDays, LAB_LIMITS.durationDays, 'Duration');
  requireInRange(config.timeStepDays, LAB_LIMITS.timeStepDays, 'Time step');
  if (config.timeStepDays > config.durationDays) {
    throw new RealityForkError('INVALID_INPUT', 'Time step cannot exceed the duration.');
  }
  const steps = Math.round(config.durationDays / config.timeStepDays);
  if (steps > MAX_STEPS) {
    throw new RealityForkError('INVALID_INPUT', `This run needs ${steps} steps; the limit is ${MAX_STEPS}. Increase the time step.`);
  }
  return { ...config };
}

export function settingsFromConfig(config: LabConfig): SimulationSettings {
  return {
    ...DEFAULT_SIMULATION,
    duration_s: config.durationDays * DAY_S,
    timeStep_s: config.timeStepDays * DAY_S,
  };
}

/** Build a baseline and a scenario tree for the given configuration. */
export function createLab(config: LabConfig): { baseline: BaselineUniverse; tree: ScenarioTree; config: LabConfig } {
  const valid = validateLabConfig(config);
  const preset = presetById(valid.presetId);
  const baseline = createSolarBaseline({ bodyIds: preset.bodyIds });
  const tree = new ScenarioTree(baseline, settingsFromConfig(valid));
  return { baseline, tree, config: valid };
}

/** Clone a scenario (or the baseline) into a named fork with modifications. */
export function cloneScenario(
  tree: ScenarioTree,
  parentId: string,
  name: string,
  modifications: unknown[],
  note = '',
): ScenarioNode {
  return tree.fork(parentId, name, modifications, note);
}

export interface Diagnostics {
  scenarioId: string;
  samples: number;
  durationDays: number;
  energyRelativeDrift: number;
  angularMomentumRelativeDrift: number;
  /** Largest change of total linear momentum from the scenario's own initial value, relative to Σm|v|. */
  linearMomentumDriftRatio: number;
  /** Net linear momentum of the scenario relative to Σm|v| (engine absolute residual). Non-zero when a change adds momentum. */
  netLinearMomentumRatio: number;
  minPairSeparationAU: number;
  minPair: [string, string] | null;
  collisions: number;
  checks: CheckResult[];
  status: CheckStatus;
}

export interface RunOutcome {
  scenarioId: string;
  resolved: ResolvedScenario;
  run: RunResult;
  diagnostics: Diagnostics;
}

const AU_M_LOCAL = 1.495978707e11;

/**
 * Momentum conservation measured against the scenario's own initial momentum.
 *
 * The engine's `momentum-residual` check measures |P| against Σm|v|, which is
 * only meaningful for a barycentred system (the baseline). A fork that adds
 * velocity to one body legitimately carries net momentum, and the integrator
 * conserves it exactly. This check therefore asks the right question: does
 * P(t) stay equal to P(0)? Masses come from the resolved scenario; velocities
 * from the stored samples.
 */
export function momentumDriftCheck(resolved: ResolvedScenario, run: RunResult): { ratio: number; check: CheckResult } {
  const masses = resolved.bodies.map((b) => b.mass_kg);
  const totalP = (sample: number): [number, number, number] => {
    const p: [number, number, number] = [0, 0, 0];
    run.velocities_mps[sample].forEach((v, i) => {
      p[0] += masses[i] * v[0];
      p[1] += masses[i] * v[1];
      p[2] += masses[i] * v[2];
    });
    return p;
  };
  const p0 = totalP(0);
  let scale = 0;
  let maxDrift = 0;
  run.velocities_mps.forEach((_, sample) => {
    let sumMv = 0;
    run.velocities_mps[sample].forEach((v, i) => {
      sumMv += masses[i] * Math.hypot(v[0], v[1], v[2]);
    });
    scale = Math.max(scale, sumMv);
    const p = totalP(sample);
    maxDrift = Math.max(maxDrift, Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]));
  });
  const ratio = scale > 0 ? maxDrift / scale : 0;
  const tolerance = DEFAULT_TOLERANCES.momentumRatio;
  return {
    ratio,
    check: {
      id: 'momentum-drift',
      description: 'Maximum change of total linear momentum from the scenario’s initial value, relative to Σm|v|',
      measured: ratio,
      tolerance,
      status: ratio <= tolerance ? 'pass' : 'fail',
      basis: 'Pairwise forces conserve total momentum exactly; only round-off should remain. Measured against this scenario’s own P(0), so a deliberate velocity change does not count as drift.',
    },
  };
}

/** Compute a scenario's run with the engine and derive its diagnostics. */
export function runLabScenario(tree: ScenarioTree, scenarioId: string): RunOutcome {
  const resolved = tree.resolve(scenarioId);
  const run = runResolved(resolved);
  const engineChecks = checkConservation(run);
  const momentum = momentumDriftCheck(resolved, run);
  const checks = engineChecks.map((c) => (c.id === 'momentum-residual' ? momentum.check : c));
  const summary = run.summary;
  const diagnostics: Diagnostics = {
    scenarioId,
    samples: run.t_s.length,
    durationDays: run.t_s[run.t_s.length - 1] / DAY_S,
    energyRelativeDrift: summary.maxEnergyRelativeDrift,
    angularMomentumRelativeDrift: summary.maxAngularMomentumRelativeDrift,
    linearMomentumDriftRatio: momentum.ratio,
    netLinearMomentumRatio: summary.maxLinearMomentumRatio,
    minPairSeparationAU: summary.minPairSeparation_m / AU_M_LOCAL,
    minPair: summary.minPair,
    collisions: run.collisions.length,
    checks,
    status: overallStatus(checks),
  };
  return { scenarioId, resolved, run, diagnostics };
}

/** Compare a fork against the baseline (root) run. Both are computed by the engine. */
export function compareWithBaseline(
  tree: ScenarioTree,
  forkId: string,
  divergenceThreshold_AU = 0.01,
): { baseline: RunOutcome; fork: RunOutcome; comparison: ComparisonResult } {
  const baseline = runLabScenario(tree, ROOT_ID);
  const fork = runLabScenario(tree, forkId);
  const comparison = compareRuns(baseline.run, fork.run, { divergenceThreshold_m: divergenceThreshold_AU * AU_M_LOCAL });
  return { baseline, fork, comparison };
}

/* ------------------------------------------------------------------ playback */

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'finished';

export interface Playback {
  status: PlaybackStatus;
  /** Index into the run's stored samples. */
  cursor: number;
  /** Number of stored samples in the run. */
  samples: number;
}

export function createPlayback(samples: number): Playback {
  if (!Number.isInteger(samples) || samples < 1) throw new RealityForkError('INVALID_INPUT', 'Playback needs at least one sample.');
  return { status: 'idle', cursor: 0, samples };
}

/** Start from the beginning, or resume if the run is paused. */
export function startPlayback(p: Playback): Playback {
  if (p.status === 'playing') return p;
  if (p.status === 'finished' || p.status === 'idle') return { ...p, status: 'playing', cursor: 0 };
  return { ...p, status: 'playing' };
}

export function pausePlayback(p: Playback): Playback {
  return p.status === 'playing' ? { ...p, status: 'paused' } : p;
}

export function resumePlayback(p: Playback): Playback {
  return p.status === 'paused' ? { ...p, status: 'playing' } : p;
}

export function resetPlayback(p: Playback): Playback {
  return { ...p, status: 'idle', cursor: 0 };
}

/** Move the cursor forward by `steps` samples; stops at the last sample. */
export function advancePlayback(p: Playback, steps: number): Playback {
  if (p.status !== 'playing') return p;
  const last = p.samples - 1;
  const cursor = Math.min(last, p.cursor + Math.max(0, Math.floor(steps)));
  return cursor >= last ? { ...p, cursor: last, status: 'finished' } : { ...p, cursor };
}

export function seekPlayback(p: Playback, cursor: number): Playback {
  const clamped = Math.min(p.samples - 1, Math.max(0, Math.floor(cursor)));
  return { ...p, cursor: clamped, status: clamped >= p.samples - 1 ? 'finished' : p.status === 'finished' ? 'paused' : p.status };
}

export function progressOf(p: Playback): number {
  return p.samples <= 1 ? 1 : p.cursor / (p.samples - 1);
}

/** Simulated time at the cursor, in days. */
export function timeAtCursorDays(run: RunResult, p: Playback): number {
  return (run.t_s[Math.min(p.cursor, run.t_s.length - 1)] ?? 0) / DAY_S;
}

export function describeModification(mod: Modification): string {
  switch (mod.kind) {
    case 'position':
      return `${mod.bodyId} ${mod.axis}-position ${mod.delta >= 0 ? '+' : ''}${mod.delta} ${mod.unit}`;
    case 'velocity':
      return `${mod.bodyId} ${mod.axis}-velocity ${mod.delta >= 0 ? '+' : ''}${mod.delta} ${mod.unit}`;
    case 'mass':
      return `${mod.bodyId} mass × ${mod.factor}`;
    case 'duration':
      return `duration = ${mod.value} ${mod.unit}`;
    case 'timeStep':
      return `time step = ${mod.value} ${mod.unit}`;
    case 'gravity':
      return `gravity = ${mod.factor} × G`;
    default:
      return 'modification';
  }
}

export { BODY_CATALOG };
