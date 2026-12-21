import { createSolarBaseline, type Vec3 } from '../../lib/realityFork/baseline';
import { DEFAULT_SIMULATION, integrate, type BodyInput, type RunResult } from '../../lib/realityFork/nbody';
import { AU_M, DAY_S, G_SI, REALITY_FORK_ENGINE_VERSION } from '../../lib/realityFork/units';

export type Kind = 'planet' | 'star' | 'black hole';
export type Body = BodyInput & { kind: Kind };
export const version = REALITY_FORK_ENGINE_VERSION + '/universe-x-1';
export interface Experiment {
  version: string;
  bodies: Body[];
  days: number;
  hours: number;
  gravity: number;
}
export type Result = { input: Experiment; run: RunResult };
export const horizon = (kg: number, scale = 1) => (2 * G_SI * scale * kg) / 299792458 ** 2;

export function solar(): Experiment {
  const { bodies } = createSolarBaseline({
    bodyIds: ['sun', 'venus', 'earth', 'mars'],
    phaseDeg: { venus: 217, earth: 35, mars: 135 },
  });
  return {
    version,
    days: 730.5,
    hours: 12,
    gravity: 1,
    bodies: bodies.map(({ provenance, ...b }) => ({
      ...b,
      kind: b.id === 'sun' ? 'star' : 'planet',
    })),
  };
}

export function newBody(kind: Kind, index: number): Body {
  const kg = kind === 'planet' ? 5.972e24 : kind === 'star' ? 1.98847e30 : 1.98847e31;
  const d = (1 + index * 0.35) * AU_M;
  return {
    id: 'body' + index,
    name: kind === 'black hole' ? 'BH ' + index : kind === 'planet' ? 'Planet ' + index : 'Star ' + index,
    kind,
    mass_kg: kg,
    radius_m: kind === 'planet' ? 6371000 : kind === 'star' ? 695700000 : horizon(kg),
    position_m: [d, 0, 0],
    velocity_mps: [0, Math.sqrt(1.3271244e20 / d), 0],
  };
}

export function impact(): Experiment {
  const bodies = [newBody('star', 1), newBody('star', 2)];
  bodies.forEach((b, i) => {
    b.position_m = [(i ? 1 : -1) * 2e9, 0, 0];
    b.velocity_mps = [0, 0, 0];
  });
  return { version, bodies, days: 1, hours: 0.01, gravity: 1 };
}

function bounded(x: unknown, min: number, max: number): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max)
    throw Error('Expected a number from ' + min + ' to ' + max + '.');
  return x;
}
function vec(x: unknown, limit: number): Vec3 {
  if (!Array.isArray(x) || x.length !== 3) throw Error('Expected a three-axis vector.');
  return x.map((v) => bounded(v, -limit, limit)) as Vec3;
}
// Reconstruct only known properties. Never trust exported results or labels on import.
export function validate(input: unknown): Experiment {
  if (!input || typeof input !== 'object') throw Error('Select a Universe X passport.');
  const x = input as Experiment;
  if (x.version !== version || !Array.isArray(x.bodies) || x.bodies.length < 2 || x.bodies.length > 12)
    throw Error('Expected a compatible Universe X passport with 2–12 bodies.');
  const gravity = bounded(x.gravity, 0.01, 10),
    days = bounded(x.days, 0.01, 36525),
    hours = bounded(x.hours, 0.001, 720);
  if (days * 24 < hours || (days * 24) / hours > 200000)
    throw Error('Choose a step that gives 1 to 200,000 steps.');
  const bodies = x.bodies.map((b): Body => {
    if (
      !b ||
      typeof b.id !== 'string' ||
      !/^[a-z][a-z0-9-]{0,23}$/.test(b.id) ||
      typeof b.name !== 'string' ||
      !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,31}$/u.test(b.name) ||
      !['star', 'planet', 'black hole'].includes(b.kind)
    )
      throw Error('Use a body name of 1–32 characters starting with a letter or digit.');
    const mass_kg = bounded(b.mass_kg, b.kind === 'black hole' ? 1e29 : 1e12, 1e38);
    return {
      id: b.id,
      name: b.name,
      kind: b.kind,
      mass_kg,
      radius_m: b.kind === 'black hole' ? horizon(mass_kg, gravity) : bounded(b.radius_m, 1, 1e13),
      position_m: vec(b.position_m, 1e16),
      velocity_mps: vec(b.velocity_mps, 1e7),
    };
  });
  if (
    new Set(bodies.map((b) => b.name)).size !== bodies.length ||
    new Set(bodies.map((b) => b.id)).size !== bodies.length
  )
    throw Error('Give each body a unique name and ID.');
  return { version, bodies, days, hours, gravity };
}

export function simulate(raw: unknown): Result {
  const input = validate(raw);
  const run = integrate(
    input.bodies,
    {
      ...DEFAULT_SIMULATION,
      duration_s: input.days * DAY_S,
      timeStep_s: input.hours * 3600,
      sampleCount: 501,
    },
    { gravityScale: input.gravity, stopAtContact: true },
  );
  run.engineVersion = version;
  if (!Number.isFinite(run.summary.maxEnergyRelativeDrift))
    throw Error('Unstable trajectory. Decrease the step.');
  if (run.summary.maxEnergyRelativeDrift > 1e-4)
    run.warnings.push('Energy drift exceeds 0.01%. Reduce the step and repeat before interpreting.');
  if (input.bodies.some((b) => b.kind === 'black hole'))
    run.warnings.push(
      'Black holes use Newtonian forces and a capture radius. Strong-field paths are unreliable.',
    );
  return { input, run };
}

export function classification(x: Experiment) {
  return x.gravity === 1 && !x.bodies.some((b) => b.kind === 'black hole')
    ? 'Newtonian simulation'
    : 'Hypothetical simulation';
}

export function csv({ run, input }: Result) {
  const lines = [
    'classification,time_s,id,mass_kg,x_m,y_m,z_m,vx_m_s,vy_m_s,vz_m_s,system_energy_J,relative_energy_error',
  ];
  run.t_s.forEach((t, i) =>
    input.bodies.forEach((b, j) =>
      lines.push(
        [
          classification(input),
          t,
          b.id,
          b.mass_kg,
          ...run.positions_m[i][j],
          ...run.velocities_mps[i][j],
          run.diagnostics.energy_J[i],
          run.diagnostics.energyRelativeDrift[i],
        ].join(','),
      ),
    ),
  );
  return lines.join('\r\n');
}

export function report({ input, run }: Result) {
  return [
    'COSMORA • Universe X',
    classification(input) + ' • Synthetic initial conditions',
    version,
    'Velocity Verlet, G = ' +
      G_SI * input.gravity +
      ' m³ kg⁻¹ s⁻², effective step ' +
      run.effectiveTimeStep_s +
      ' s.',
    'Simulated ' + run.t_s.at(-1) + ' seconds. ' + run.steps + ' steps. ' + run.t_s.length + ' samples.',
    'Peak sampled relative energy error ' + run.summary.maxEnergyRelativeDrift + '.',
    'Closest sampled integration pair ' +
      run.summary.minPair?.join(' / ') +
      ' at ' +
      run.summary.minPairSeparation_m +
      ' m.',
    ...run.collisions.map((c) => 'Contact ' + c.a + ' / ' + c.b + ' at ' + c.firstTime_s + ' s.'),
    ...run.warnings,
    'Point masses. Contact on linear drifts. No tides, hydrodynamics or relativity. Repeat with half the step to check convergence.',
    'Initial conditions (SI except hours and days)',
    JSON.stringify(input, null, 2),
  ].join('\n');
}
