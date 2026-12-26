/**
 * Reality-Fork — running scenarios and comparing a fork with its baseline.
 *
 * Comparison is done on the common time grid only. Two runs with different
 * durations or steps may share few or no sample times; the engine reports how
 * many samples were comparable rather than interpolating silently.
 */

import { AU_M, RealityForkError, REALITY_FORK_ENGINE_VERSION } from './units';
import { integrate, type RunResult } from './nbody';
import type { ScenarioTree, ResolvedScenario } from './scenario';
import type { Vec3 } from './baseline';
import { distance3, norm3 } from './baseline';

/**
 * Run one resolved scenario through the integrator.
 *
 * The scenario's `gravityScale` (1 unless a gravity modification is on the
 * branch) is handed to the integrator, so a fork's gravity is part of its
 * recorded input rather than a display-only number.
 */
export function runResolved(resolved: ResolvedScenario): RunResult {
  const result = integrate(resolved.bodies, resolved.settings, { gravityScale: resolved.gravityScale ?? 1 });
  return { ...result, engineVersion: REALITY_FORK_ENGINE_VERSION };
}

/** Resolve a node in the tree and run it. */
export function runScenario(tree: ScenarioTree, scenarioId: string): { resolved: ResolvedScenario; run: RunResult } {
  const resolved = tree.resolve(scenarioId);
  return { resolved, run: runResolved(resolved) };
}

export interface BodyDivergence {
  id: string;
  /** Largest separation between fork and baseline over the comparable samples, m. */
  maxPositionDiff_m: number;
  finalPositionDiff_m: number;
  finalPositionDiff_AU: number;
  finalVelocityDiff_mps: number;
  /** First comparable time at which the separation exceeds the divergence threshold, s; null if never. */
  divergenceTime_s: number | null;
}

export interface ComparisonResult {
  comparableSamples: number;
  tStart_s: number;
  tEnd_s: number;
  divergenceThreshold_m: number;
  bodies: BodyDivergence[];
  /** Per comparable sample: largest body separation across all bodies, m. */
  series: { t_s: number[]; maxPositionDiff_m: number[]; energyDifference_J: number[]; angularMomentumDifference: number[] };
  energy: { baselineFinalRelativeDrift: number; forkFinalRelativeDrift: number };
  limitations: string[];
}

const TIME_TOLERANCE_S = 1e-6;

/**
 * Compare two runs. Bodies must be identical in identity and order. Samples
 * are matched on time within a small tolerance.
 */
export function compareRuns(
  baseline: RunResult,
  fork: RunResult,
  options: { divergenceThreshold_m?: number } = {},
): ComparisonResult {
  if (baseline.bodyIds.length !== fork.bodyIds.length || baseline.bodyIds.some((id, i) => id !== fork.bodyIds[i])) {
    throw new RealityForkError('INVALID_INPUT', 'Baseline and fork must contain the same bodies in the same order.');
  }
  const threshold = options.divergenceThreshold_m ?? 1e9;
  if (!(threshold > 0) || !Number.isFinite(threshold)) {
    throw new RealityForkError('INVALID_INPUT', 'divergenceThreshold_m must be a positive finite number.');
  }

  // Pair up samples by time.
  const pairs: Array<[number, number]> = [];
  let j = 0;
  for (let i = 0; i < baseline.t_s.length; i += 1) {
    while (j < fork.t_s.length && fork.t_s[j] < baseline.t_s[i] - TIME_TOLERANCE_S) j += 1;
    if (j < fork.t_s.length && Math.abs(fork.t_s[j] - baseline.t_s[i]) <= TIME_TOLERANCE_S) pairs.push([i, j]);
  }
  if (pairs.length < 2) {
    throw new RealityForkError(
      'INVALID_INPUT',
      'Baseline and fork share fewer than two sample times, so they cannot be compared. Use a duration and step that align.',
    );
  }

  const ids = baseline.bodyIds;
  const bodies: BodyDivergence[] = ids.map((id) => ({
    id,
    maxPositionDiff_m: 0,
    finalPositionDiff_m: 0,
    finalPositionDiff_AU: 0,
    finalVelocityDiff_mps: 0,
    divergenceTime_s: null,
  }));
  const series = { t_s: [] as number[], maxPositionDiff_m: [] as number[], energyDifference_J: [] as number[], angularMomentumDifference: [] as number[] };

  for (const [bi, fi] of pairs) {
    const t = baseline.t_s[bi];
    let worst = 0;
    ids.forEach((_, b) => {
      const d = distance3(baseline.positions_m[bi][b] as Vec3, fork.positions_m[fi][b] as Vec3);
      const rec = bodies[b];
      if (d > rec.maxPositionDiff_m) rec.maxPositionDiff_m = d;
      if (rec.divergenceTime_s === null && d > threshold) rec.divergenceTime_s = t;
      if (d > worst) worst = d;
    });
    series.t_s.push(t);
    series.maxPositionDiff_m.push(worst);
    series.energyDifference_J.push(fork.diagnostics.energy_J[fi] - baseline.diagnostics.energy_J[bi]);
    const lb = baseline.diagnostics.angularMomentum_kg_m2_s[bi];
    const lf = fork.diagnostics.angularMomentum_kg_m2_s[fi];
    series.angularMomentumDifference.push(distance3(lb, lf));
  }

  const [bLast, fLast] = pairs[pairs.length - 1];
  ids.forEach((_, b) => {
    const rec = bodies[b];
    rec.finalPositionDiff_m = distance3(baseline.positions_m[bLast][b], fork.positions_m[fLast][b]);
    rec.finalPositionDiff_AU = rec.finalPositionDiff_m / AU_M;
    const dv: Vec3 = [
      fork.velocities_mps[fLast][b][0] - baseline.velocities_mps[bLast][b][0],
      fork.velocities_mps[fLast][b][1] - baseline.velocities_mps[bLast][b][1],
      fork.velocities_mps[fLast][b][2] - baseline.velocities_mps[bLast][b][2],
    ];
    rec.finalVelocityDiff_mps = norm3(dv);
  });

  return {
    comparableSamples: pairs.length,
    tStart_s: baseline.t_s[pairs[0][0]],
    tEnd_s: baseline.t_s[bLast],
    divergenceThreshold_m: threshold,
    bodies,
    series,
    energy: {
      baselineFinalRelativeDrift: baseline.diagnostics.energyRelativeDrift[bLast],
      forkFinalRelativeDrift: fork.diagnostics.energyRelativeDrift[fLast],
    },
    limitations: [
      'Only samples present in both runs are compared; no interpolation is performed.',
      'Divergence time is the first comparable sample above the threshold, so it is quantised by the sample spacing.',
      'The threshold is a presentation choice, not a physical boundary.',
    ],
  };
}
