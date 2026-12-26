/**
 * Reality-Fork — Newtonian N-body integrator and diagnostics.
 *
 * Governing equation (point masses, no other forces):
 *
 *     a_i = G · Σ_{j≠i} m_j (r_j − r_i) / |r_j − r_i|³
 *
 * Integrator: velocity Verlet (kick–drift–kick). It is second-order accurate,
 * time-reversible and symplectic, so the energy error stays bounded instead of
 * drifting secularly. Its second-order behaviour is checked in the verification
 * module by halving the step, not assumed.
 *
 * What this module does NOT model (see UNSUPPORTED_EFFECTS): general relativity,
 * planetary oblateness (J2), radiation pressure, drag, tides, light-time, and any
 * body not present in the input. A visually plausible orbit from this engine is
 * a Newtonian prediction and must not be presented as a real ephemeris.
 *
 * Nothing in this file knows about the DOM, the network or an AI provider.
 */

import { AU_M, DAY_S, G_SI, RealityForkError, requireFinite } from './units';
import type { Vec3 } from './baseline';

export const INTEGRATOR_IDS = ['velocity-verlet'] as const;
export type IntegratorId = (typeof INTEGRATOR_IDS)[number];

export const MAX_BODIES = 12;
export const MAX_STEPS = 2_000_000;
export const MAX_SAMPLES = 5_000;

/**
 * Gravity multiplier the integrator accepts: the run uses G × factor.
 *
 * Bounded on both sides because this is a "what if gravity were different"
 * experiment, not a free parameter: 0.01–10 × G keeps the step size physically
 * meaningful for this synthetic system, and a value outside it is refused
 * rather than integrated into nonsense.
 */
export const GRAVITY_SCALE_LIMITS = { min: 0.01, max: 10 } as const;

export const UNSUPPORTED_EFFECTS: readonly string[] = [
  'General relativity (e.g. Mercury perihelion precession, ~43 arcsec per century, is absent).',
  'Planetary oblateness (J2 and higher gravitational harmonics).',
  'Radiation pressure, solar wind, Poynting–Robertson and Yarkovsky effects.',
  'Atmospheric drag and any other non-gravitational force.',
  'Tides, rotation-dependent effects and body shape (bodies are point masses).',
  'Light-time and aberration: the output is in simulation coordinates, not observer coordinates.',
  'Bodies that are not in the input state (no implicit moons, asteroids or spacecraft).',
];

export interface SimulationSettings {
  integrator: IntegratorId;
  /** Requested simulated duration, s. */
  duration_s: number;
  /** Requested fixed step, s. The effective step is duration / round(duration / step). */
  timeStep_s: number;
  /** Target number of stored samples (including t = 0 and t = duration). */
  sampleCount: number;
  /** Pair separation below which a close-approach warning is recorded, m. */
  closeApproachThreshold_m: number;
}

export const DEFAULT_SIMULATION: SimulationSettings = {
  integrator: 'velocity-verlet',
  duration_s: 365.25 * DAY_S,
  timeStep_s: DAY_S,
  sampleCount: 400,
  closeApproachThreshold_m: 0.05 * AU_M,
};

export interface BodyInput {
  id: string;
  name: string;
  mass_kg: number;
  radius_m: number;
  position_m: Vec3;
  velocity_mps: Vec3;
}

export interface PairEvent {
  a: string;
  b: string;
  firstTime_s: number;
  minSeparation_m: number;
  stepsInside: number;
}

export interface RunDiagnostics {
  energy_J: number[];
  energyRelativeDrift: number[];
  linearMomentum_kg_m_s: number[];
  angularMomentum_kg_m2_s: Vec3[];
  angularMomentumRelativeDrift: number[];
}

export interface RunResult {
  engineVersion: string;
  integrator: IntegratorId;
  requestedTimeStep_s: number;
  effectiveTimeStep_s: number;
  steps: number;
  sampleStride: number;
  bodyIds: string[];
  t_s: number[];
  /** [sample][body] → [x, y, z] in metres. */
  positions_m: Vec3[][];
  /** [sample][body] → [vx, vy, vz] in m/s. */
  velocities_mps: Vec3[][];
  diagnostics: RunDiagnostics;
  summary: {
    maxEnergyRelativeDrift: number;
    maxAngularMomentumRelativeDrift: number;
    maxLinearMomentumRatio: number;
    minPairSeparation_m: number;
    minPairSeparationRatio: number;
    minPair: [string, string] | null;
  };
  collisions: PairEvent[];
  closeApproaches: PairEvent[];
  warnings: string[];
  finalState: { positions_m: Vec3[]; velocities_mps: Vec3[] };
}

/** Validate and normalise simulation settings. Returns effective step information. */
export function validateSimulation(input: SimulationSettings): SimulationSettings & { steps: number; effectiveTimeStep_s: number } {
  if (!(INTEGRATOR_IDS as readonly string[]).includes(input.integrator)) {
    throw new RealityForkError(
      'UNSUPPORTED_MODIFICATION',
      `integrator "${String(input.integrator)}" is not supported (allowed: ${INTEGRATOR_IDS.join(', ')})`,
    );
  }
  const duration = requireFinite(input.duration_s, 'duration');
  const step = requireFinite(input.timeStep_s, 'time step');
  const samples = requireFinite(input.sampleCount, 'sample count');
  const threshold = requireFinite(input.closeApproachThreshold_m, 'close-approach threshold');
  if (!(duration > 0)) throw new RealityForkError('INVALID_INPUT', 'Duration must be positive.');
  if (!(step > 0)) throw new RealityForkError('INVALID_INPUT', 'Time step must be positive.');
  if (step > duration) throw new RealityForkError('INVALID_INPUT', 'Time step cannot exceed the duration.');
  if (!Number.isInteger(samples) || samples < 2 || samples > MAX_SAMPLES) {
    throw new RealityForkError('INVALID_INPUT', `Sample count must be an integer from 2 to ${MAX_SAMPLES}.`);
  }
  if (!(threshold >= 0)) throw new RealityForkError('INVALID_INPUT', 'Close-approach threshold cannot be negative.');
  const steps = Math.max(1, Math.round(duration / step));
  if (steps > MAX_STEPS) {
    throw new RealityForkError('INVALID_INPUT', `This run needs ${steps} steps; the limit is ${MAX_STEPS}. Increase the time step.`);
  }
  return {
    ...input,
    duration_s: duration,
    timeStep_s: step,
    sampleCount: samples,
    closeApproachThreshold_m: threshold,
    steps,
    effectiveTimeStep_s: duration / steps,
  };
}

/** Validate body inputs for the integrator (stricter than the baseline check). */
export function validateBodies(bodies: readonly BodyInput[]): void {
  if (bodies.length < 2) throw new RealityForkError('INVALID_INPUT', 'At least two bodies are required.');
  if (bodies.length > MAX_BODIES) throw new RealityForkError('INVALID_INPUT', `At most ${MAX_BODIES} bodies are supported.`);
  const ids = new Set<string>();
  for (const b of bodies) {
    if (ids.has(b.id)) throw new RealityForkError('INVALID_INPUT', `Body "${b.id}" is duplicated.`);
    ids.add(b.id);
    requireFinite(b.mass_kg, `mass of ${b.id}`);
    if (!(b.mass_kg > 0)) throw new RealityForkError('INVALID_INPUT', `Mass of ${b.id} must be positive.`);
    requireFinite(b.radius_m, `radius of ${b.id}`);
    if (b.radius_m < 0) throw new RealityForkError('INVALID_INPUT', `Radius of ${b.id} cannot be negative.`);
    for (const k of [0, 1, 2]) {
      requireFinite(b.position_m[k], `position of ${b.id}`);
      requireFinite(b.velocity_mps[k], `velocity of ${b.id}`);
    }
  }
}

/** Kinetic, potential and total energy of a state, J. */
export function energyOf(masses: Float64Array, r: Float64Array, v: Float64Array, gravity = G_SI): { kinetic: number; potential: number; total: number } {
  const n = masses.length;
  let kinetic = 0;
  let potential = 0;
  for (let i = 0; i < n; i += 1) {
    const vx = v[3 * i];
    const vy = v[3 * i + 1];
    const vz = v[3 * i + 2];
    kinetic += 0.5 * masses[i] * (vx * vx + vy * vy + vz * vz);
    for (let j = i + 1; j < n; j += 1) {
      const dx = r[3 * j] - r[3 * i];
      const dy = r[3 * j + 1] - r[3 * i + 1];
      const dz = r[3 * j + 2] - r[3 * i + 2];
      potential -= (gravity * masses[i] * masses[j]) / Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
  }
  return { kinetic, potential, total: kinetic + potential };
}

/** Linear and angular momentum of a state. */
export function momentaOf(masses: Float64Array, r: Float64Array, v: Float64Array): { linear: Vec3; angular: Vec3 } {
  const linear: Vec3 = [0, 0, 0];
  const angular: Vec3 = [0, 0, 0];
  for (let i = 0; i < masses.length; i += 1) {
    const m = masses[i];
    const x = r[3 * i];
    const y = r[3 * i + 1];
    const z = r[3 * i + 2];
    const vx = v[3 * i];
    const vy = v[3 * i + 1];
    const vz = v[3 * i + 2];
    linear[0] += m * vx;
    linear[1] += m * vy;
    linear[2] += m * vz;
    angular[0] += m * (y * vz - z * vy);
    angular[1] += m * (z * vx - x * vz);
    angular[2] += m * (x * vy - y * vx);
  }
  return { linear, angular };
}

interface PairTracker {
  minSeparation: number;
  minPair: [number, number] | null;
  minRatio: number;
  collisions: Map<string, PairEvent>;
  closeApproaches: Map<string, PairEvent>;
}

/**
 * Compute accelerations into `acc`. Also updates the pair tracker. A zero
 * separation is a numerical singularity, not a physical state: it is rejected
 * rather than allowed to produce an infinite force.
 */
function accelerations(
  masses: Float64Array,
  radii: Float64Array,
  ids: string[],
  r: Float64Array,
  acc: Float64Array,
  t: number,
  threshold: number,
  tracker: PairTracker,
  gravity: number,
): void {
  const n = masses.length;
  acc.fill(0);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const dx = r[3 * j] - r[3 * i];
      const dy = r[3 * j + 1] - r[3 * i + 1];
      const dz = r[3 * j + 2] - r[3 * i + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const d = Math.sqrt(d2);
      if (!(d >= 1)) {
        throw new RealityForkError(
          'NUMERICAL_SINGULARITY',
          `Bodies "${ids[i]}" and "${ids[j]}" are closer than 1 m (separation ${d}). Reduce the time step or change the initial state.`,
        );
      }
      const contact = radii[i] + radii[j];
      const key = `${ids[i]}|${ids[j]}`;
      if (d < tracker.minSeparation) {
        tracker.minSeparation = d;
        tracker.minPair = [i, j];
      }
      const ratio = contact > 0 ? d / contact : Number.POSITIVE_INFINITY;
      if (ratio < tracker.minRatio) tracker.minRatio = ratio;
      if (contact > 0 && d < contact) {
        const ev = tracker.collisions.get(key) ?? { a: ids[i], b: ids[j], firstTime_s: t, minSeparation_m: d, stepsInside: 0 };
        ev.minSeparation_m = Math.min(ev.minSeparation_m, d);
        ev.stepsInside += 1;
        tracker.collisions.set(key, ev);
      }
      if (d < threshold) {
        const ev = tracker.closeApproaches.get(key) ?? { a: ids[i], b: ids[j], firstTime_s: t, minSeparation_m: d, stepsInside: 0 };
        ev.minSeparation_m = Math.min(ev.minSeparation_m, d);
        ev.stepsInside += 1;
        tracker.closeApproaches.set(key, ev);
      }
      const invD3 = 1 / (d2 * d);
      const fi = gravity * masses[j] * invD3;
      const fj = gravity * masses[i] * invD3;
      acc[3 * i] += fi * dx;
      acc[3 * i + 1] += fi * dy;
      acc[3 * i + 2] += fi * dz;
      acc[3 * j] -= fj * dx;
      acc[3 * j + 1] -= fj * dy;
      acc[3 * j + 2] -= fj * dz;
    }
  }
}

/** First intersection along the linear Verlet drift. A swept test also catches
 * a fast body crossing its neighbour between the two step endpoints. */
function firstContact(r: Float64Array, v: Float64Array, radii: Float64Array, dt: number) {
  let hit: { i: number; j: number; seconds: number } | undefined;
  for (let i = 0; i < radii.length; i++) {
    for (let j = i + 1; j < radii.length; j++) {
      const radius = radii[i] + radii[j];
      let a = 0, b = 0, c = -radius * radius;
      for (let k = 0; k < 3; k++) {
        const x = r[3*i+k] - r[3*j+k];
        const u = v[3*i+k] - v[3*j+k];
        a += u*u;
        b += x*u;
        c += x*x;
      }
      if (c <= 0) throw new RealityForkError('INVALID_INPUT', 'Bodies start in contact. Increase their separation.');
      const disc = b*b - a*c;
      if (b >= 0 || disc < 0) continue;
      const seconds = c / (-b + Math.sqrt(disc));
      if (seconds <= dt && (!hit || seconds < hit.seconds)) hit = {i, j, seconds};
    }
  }
  return hit;
}

/**
 * Integrate an N-body system with velocity Verlet and record diagnostics.
 * Pure function: the input arrays are not mutated.
 */
export function integrate(bodies: readonly BodyInput[], settingsInput: SimulationSettings,
  options: { gravityScale?: number; stopAtContact?: boolean } = {}): RunResult {
  const scale = options.gravityScale ?? 1;
  if (!(scale >= GRAVITY_SCALE_LIMITS.min && scale <= GRAVITY_SCALE_LIMITS.max && Number.isFinite(scale))) {
    throw new RealityForkError(
      'INVALID_INPUT',
      `Choose gravity between ${GRAVITY_SCALE_LIMITS.min} and ${GRAVITY_SCALE_LIMITS.max} × G.`,
    );
  }
  const gravity = G_SI * scale;
  validateBodies(bodies);
  const settings = validateSimulation(settingsInput);
  const n = bodies.length;
  const steps = settings.steps;
  const dt = settings.effectiveTimeStep_s;
  const stride = Math.max(1, (options.stopAtContact ? Math.ceil : Math.floor)(steps / (settings.sampleCount - 1)));

  const ids = bodies.map((b) => b.id);
  const masses = new Float64Array(n);
  const radii = new Float64Array(n);
  const r = new Float64Array(3 * n);
  const v = new Float64Array(3 * n);
  const acc = new Float64Array(3 * n);
  bodies.forEach((b, i) => {
    masses[i] = b.mass_kg;
    radii[i] = b.radius_m;
    for (let k = 0; k < 3; k += 1) {
      r[3 * i + k] = b.position_m[k];
      v[3 * i + k] = b.velocity_mps[k];
    }
  });

  const tracker: PairTracker = {
    minSeparation: Number.POSITIVE_INFINITY,
    minPair: null,
    minRatio: Number.POSITIVE_INFINITY,
    collisions: new Map(),
    closeApproaches: new Map(),
  };

  const out = {
    t: [] as number[],
    pos: [] as Vec3[][],
    vel: [] as Vec3[][],
    energy: [] as number[],
    eDrift: [] as number[],
    linear: [] as number[],
    angular: [] as Vec3[],
    aDrift: [] as number[],
  };

  let e0 = 0;
  let l0: Vec3 = [0, 0, 0];

  const record = (step: number, t: number) => {
    const e = energyOf(masses, r, v, gravity);
    const { linear, angular } = momentaOf(masses, r, v);
    if (step === 0) {
      e0 = e.total;
      l0 = [...angular] as Vec3;
      if (!(Math.abs(e0) > 0)) {
        throw new RealityForkError('INVALID_INPUT', 'Total energy is zero: relative energy drift cannot be defined for this state.');
      }
    }
    const lMag0 = Math.hypot(l0[0], l0[1], l0[2]);
    const dL = Math.hypot(angular[0] - l0[0], angular[1] - l0[1], angular[2] - l0[2]);
    out.t.push(t);
    const pos: Vec3[] = [];
    const vel: Vec3[] = [];
    for (let i = 0; i < n; i += 1) {
      pos.push([r[3 * i], r[3 * i + 1], r[3 * i + 2]]);
      vel.push([v[3 * i], v[3 * i + 1], v[3 * i + 2]]);
    }
    out.pos.push(pos);
    out.vel.push(vel);
    out.energy.push(e.total);
    out.eDrift.push(Math.abs(e.total - e0) / Math.abs(e0));
    out.linear.push(Math.hypot(linear[0], linear[1], linear[2]));
    out.angular.push(angular);
    out.aDrift.push(lMag0 > 0 ? dL / lMag0 : dL);
  };

  accelerations(masses, radii, ids, r, acc, 0, settings.closeApproachThreshold_m, tracker, gravity);
  record(0, 0);

  let completed = steps;
  const previousAcc = options.stopAtContact ? new Float64Array(acc.length) : null;
  for (let step = 1; step <= steps; step += 1) {
    const t = step * dt;
    // Velocity Verlet: half kick, full drift, recompute, half kick.
    for (let k = 0; k < 3 * n; k += 1) v[k] += 0.5 * dt * acc[k];
    const hit = options.stopAtContact && firstContact(r, v, radii, dt);
    if (hit && previousAcc) {
      previousAcc.set(acc);
      const seconds = hit.seconds;
      const contactTime = (step - 1) * dt + seconds;
      for (let k = 0; k < 3 * n; k++) r[k] += seconds * v[k];
      accelerations(masses, radii, ids, r, acc, contactTime, settings.closeApproachThreshold_m, tracker, gravity);
      for (let k = 0; k < 3 * n; k++) v[k] += 0.5 * ((seconds - dt) * previousAcc[k] + seconds * acc[k]);
      const a = ids[hit.i], b = ids[hit.j];
      tracker.collisions.set(a + '|' + b, {a,b,firstTime_s: contactTime,
        minSeparation_m: radii[hit.i] + radii[hit.j], stepsInside: 0});
      record(step, contactTime);
      completed = step;
      break;
    }
    for (let k = 0; k < 3 * n; k += 1) r[k] += dt * v[k];
    accelerations(masses, radii, ids, r, acc, t, settings.closeApproachThreshold_m, tracker, gravity);
    for (let k = 0; k < 3 * n; k += 1) v[k] += 0.5 * dt * acc[k];
    if (step % stride === 0 || step === steps) {
      record(step, step === steps ? settings.duration_s : t);
    }
  }

  // The final sample is always the last stored one; make sure it is present.
  const lastT = out.t[out.t.length - 1];
  if (lastT !== settings.duration_s && !(options.stopAtContact && tracker.collisions.size)) {
    // Only possible if stride skipped the final step; cannot happen with the rule above,
    // kept as a defensive invariant.
    throw new RealityForkError('INVALID_INPUT', 'Internal sampling invariant failed: final sample missing.');
  }

  const maxE = Math.max(...out.eDrift);
  const maxA = Math.max(...out.aDrift);
  // Residual momentum relative to Σ m|v| at each sample (dimensionless).
  const maxLinearRatio = out.linear.reduce((mx, p, idx) => {
    const scale = sumAbsMomentumScale(bodies, out.vel[idx]);
    return Math.max(mx, scale > 0 ? p / scale : p);
  }, 0);

  const warnings: string[] = [];
  const collisions = [...tracker.collisions.values()];
  const closeApproaches = [...tracker.closeApproaches.values()];
  if (options.stopAtContact && collisions.length) warnings.push('Stopped at estimated first surface contact. No fragmentation or merger model.');
  else if (collisions.length > 0) warnings.push(`${collisions.length} contact event(s): bodies came closer than the sum of their radii.`);
  if (closeApproaches.length > 0) warnings.push(`${closeApproaches.length} close approach(es) below ${settings.closeApproachThreshold_m} m.`);
  if (settings.effectiveTimeStep_s !== settings.timeStep_s) {
    warnings.push(`Requested step ${settings.timeStep_s} s was adjusted to ${settings.effectiveTimeStep_s} s so the run ends exactly at the duration.`);
  }

  const last = out.pos.length - 1;
  return {
    engineVersion: '',
    integrator: settings.integrator,
    requestedTimeStep_s: settings.timeStep_s,
    effectiveTimeStep_s: settings.effectiveTimeStep_s,
    steps: completed,
    sampleStride: stride,
    bodyIds: ids,
    t_s: out.t,
    positions_m: out.pos,
    velocities_mps: out.vel,
    diagnostics: {
      energy_J: out.energy,
      energyRelativeDrift: out.eDrift,
      linearMomentum_kg_m_s: out.linear,
      angularMomentum_kg_m2_s: out.angular,
      angularMomentumRelativeDrift: out.aDrift,
    },
    summary: {
      maxEnergyRelativeDrift: maxE,
      maxAngularMomentumRelativeDrift: maxA,
      maxLinearMomentumRatio: maxLinearRatio,
      minPairSeparation_m: tracker.minSeparation,
      minPairSeparationRatio: tracker.minRatio,
      minPair: tracker.minPair ? [ids[tracker.minPair[0]], ids[tracker.minPair[1]]] : null,
    },
    collisions,
    closeApproaches,
    warnings,
    finalState: {
      positions_m: out.pos[last],
      velocities_mps: out.vel[last],
    },
  };
}

/** Σ m|v|: the natural scale against which residual momentum is judged. */
function sumAbsMomentumScale(bodies: readonly BodyInput[], vel: Vec3[]): number {
  let s = 0;
  bodies.forEach((b, i) => {
    s += b.mass_kg * Math.hypot(vel[i][0], vel[i][1], vel[i][2]);
  });
  return s;
}
