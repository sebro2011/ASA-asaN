/**
 * Reality-Fork — scientific verification.
 *
 * Every check reports the MEASURED value next to its tolerance. A check never
 * passes because a number was chosen to pass: tolerances are declared up front
 * in DEFAULT_TOLERANCES, and their basis is written next to them.
 *
 * Verification status vocabulary:
 *   'pass'     measured value within the declared tolerance
 *   'fail'     measured value outside the declared tolerance
 *   'not-run'  the check was not executed for this result
 */

import { integrate, type BodyInput, type RunResult, type SimulationSettings } from './nbody';

export type CheckStatus = 'pass' | 'fail' | 'not-run';

export interface CheckResult {
  id: string;
  description: string;
  measured: number | null;
  tolerance: number | null;
  status: CheckStatus;
  basis: string;
}

export const DEFAULT_TOLERANCES = {
  /**
   * Maximum relative energy drift |E(t) − E₀| / |E₀| over the run. Basis: velocity
   * Verlet has bounded energy error; this bound is an engineering acceptance
   * threshold for the default 1-day step, not a theorem.
   */
  energyRelativeDrift: 1e-4,
  /** Residual momentum |P| / Σm|v|. Basis: P₀ = 0 by construction; only round-off remains. */
  momentumRatio: 1e-9,
  /** Maximum relative angular-momentum drift. Basis: same acceptance threshold as energy. */
  angularMomentumRelativeDrift: 1e-4,
  /** Time-reversal return error, relative to the largest initial separation. Basis: round-off accumulation. */
  timeReversalRelative: 1e-6,
} as const;

export function checkConservation(run: RunResult, tol: Partial<typeof DEFAULT_TOLERANCES> = {}): CheckResult[] {
  const t = { ...DEFAULT_TOLERANCES, ...tol };
  return [
    {
      id: 'energy-drift',
      description: 'Maximum relative energy drift over the run',
      measured: run.summary.maxEnergyRelativeDrift,
      tolerance: t.energyRelativeDrift,
      status: run.summary.maxEnergyRelativeDrift <= t.energyRelativeDrift ? 'pass' : 'fail',
      basis: 'Engineering acceptance threshold for velocity Verlet at the given step (see DEFAULT_TOLERANCES).',
    },
    {
      id: 'momentum-residual',
      description: 'Maximum residual linear momentum relative to Σm|v|',
      measured: run.summary.maxLinearMomentumRatio,
      tolerance: t.momentumRatio,
      status: run.summary.maxLinearMomentumRatio <= t.momentumRatio ? 'pass' : 'fail',
      basis: 'Total momentum is conserved exactly by pairwise forces; only round-off remains.',
    },
    {
      id: 'angular-momentum-drift',
      description: 'Maximum relative angular-momentum drift over the run',
      measured: run.summary.maxAngularMomentumRelativeDrift,
      tolerance: t.angularMomentumRelativeDrift,
      status: run.summary.maxAngularMomentumRelativeDrift <= t.angularMomentumRelativeDrift ? 'pass' : 'fail',
      basis: 'Central pairwise forces conserve angular momentum; the drift measures integration error.',
    },
  ];
}

/**
 * Time-reversal test. Velocity Verlet is time-reversible: integrating forward,
 * flipping every velocity and integrating for the same number of steps must
 * return the system to its starting positions, up to round-off.
 */
export function checkTimeReversal(bodies: readonly BodyInput[], settings: SimulationSettings, tol = DEFAULT_TOLERANCES.timeReversalRelative): CheckResult {
  const forward = integrate(bodies, settings);
  const reversedStart: BodyInput[] = bodies.map((b, i) => ({
    ...b,
    position_m: [...forward.finalState.positions_m[i]] as BodyInput['position_m'],
    velocity_mps: forward.finalState.velocities_mps[i].map((v) => -v) as BodyInput['velocity_mps'],
  }));
  const back = integrate(reversedStart, settings);
  let scale = 0;
  for (const b of bodies) scale = Math.max(scale, Math.hypot(...b.position_m));
  let worst = 0;
  bodies.forEach((_, i) => {
    const p0 = bodies[i].position_m;
    const p1 = back.finalState.positions_m[i];
    worst = Math.max(worst, Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]));
  });
  const relative = scale > 0 ? worst / scale : worst;
  return {
    id: 'time-reversibility',
    description: 'Forward then backward integration returns to the start (relative position error)',
    measured: relative,
    tolerance: tol,
    status: relative <= tol ? 'pass' : 'fail',
    basis: 'Velocity Verlet is time-reversible; error here is round-off accumulation.',
  };
}

export interface ConvergenceStudy {
  /** Largest position change between runs with step Δt and Δt/2, m. */
  coarseToMedium_m: number;
  /** Same between Δt/2 and Δt/4, m. */
  mediumToFine_m: number;
  /** log₂(coarseToMedium / mediumToFine): the observed order of accuracy. */
  observedOrder: number | null;
  /** Theoretical order for velocity Verlet. */
  expectedOrder: 2;
  steps: [number, number, number];
  status: CheckStatus;
}

/**
 * Step-halving convergence study. Runs the same physical problem with steps
 * Δt, Δt/2 and Δt/4 and measures the observed order of accuracy. The check passes
 * when the observed order is within ±0.5 of the theoretical 2. If the ratio of
 * errors is not finite (for example, the errors are zero), the study is reported
 * as not-run rather than as a pass.
 */
export function checkConvergence(bodies: readonly BodyInput[], settings: SimulationSettings): ConvergenceStudy {
  const base = integrate(bodies, settings);
  const half = integrate(bodies, { ...settings, timeStep_s: settings.timeStep_s / 2 });
  const quarter = integrate(bodies, { ...settings, timeStep_s: settings.timeStep_s / 4 });
  const last = (run: RunResult) => run.finalState.positions_m;
  const maxDiff = (a: ReturnType<typeof last>, b: ReturnType<typeof last>) => {
    let m = 0;
    a.forEach((p, i) => {
      m = Math.max(m, Math.hypot(p[0] - b[i][0], p[1] - b[i][1], p[2] - b[i][2]));
    });
    return m;
  };
  const e1 = maxDiff(last(base), last(half));
  const e2 = maxDiff(last(half), last(quarter));
  const order = e1 > 0 && e2 > 0 ? Math.log2(e1 / e2) : null;
  const passed = order !== null && Number.isFinite(order) && Math.abs(order - 2) <= 0.5;
  return {
    coarseToMedium_m: e1,
    mediumToFine_m: e2,
    observedOrder: order,
    expectedOrder: 2,
    steps: [base.steps, half.steps, quarter.steps],
    status: order === null ? 'not-run' : passed ? 'pass' : 'fail',
  };
}

/** Zero-perturbation test: a fork with no changes must reproduce its parent exactly. */
export function checkZeroPerturbation(parent: RunResult, child: RunResult): CheckResult {
  if (parent.t_s.length !== child.t_s.length) {
    return {
      id: 'zero-perturbation',
      description: 'A fork with no changes reproduces its parent',
      measured: null,
      tolerance: 0,
      status: 'fail',
      basis: 'Sample counts differ, so the runs are not comparable.',
    };
  }
  let worst = 0;
  parent.positions_m.forEach((frame, s) => {
    frame.forEach((p, b) => {
      const q = child.positions_m[s][b];
      worst = Math.max(worst, Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]));
    });
  });
  return {
    id: 'zero-perturbation',
    description: 'A fork with no changes reproduces its parent (max absolute position difference, m)',
    measured: worst,
    tolerance: 0,
    status: worst === 0 ? 'pass' : 'fail',
    basis: 'Same inputs and same engine must give bit-identical output.',
  };
}

/** Conservative overall status: a failed check fails the whole result; an unrun check leaves it not-run; otherwise pass. */
export function overallStatus(checks: readonly CheckResult[]): CheckStatus {
  if (checks.length === 0) return 'not-run';
  if (checks.some((c) => c.status === 'fail')) return 'fail';
  if (checks.some((c) => c.status === 'not-run')) return 'not-run';
  return 'pass';
}

