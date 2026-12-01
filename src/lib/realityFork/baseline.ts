/**
 * Reality-Fork — baseline universes.
 *
 * A baseline is the scientifically defined starting state that a fork is
 * compared against. Every field records where it came from, because the
 * distinction matters more than the number:
 *
 *   observed-constant  a measured or adopted constant (e.g. a GM value)
 *   derived            computed from other inputs (e.g. a circular-orbit state)
 *   synthetic          a demonstration choice with no observational basis
 *   user               typed in by the user
 *
 * IMPORTANT: the built-in solar baseline is a SYNTHETIC CIRCULAR APPROXIMATION.
 * It is not an ephemeris. No JPL/SPICE state vectors are bundled or fetched in
 * this session, so positions and velocities are derived from mean semi-major
 * axes with coplanar circular orbits. Results from it are model predictions for
 * a demonstration system, never observations of the real Solar System.
 */

import { AU_M, G_SI, RealityForkError } from './units';

export type Vec3 = [number, number, number];
export type DataProvenance = 'observed-constant' | 'derived' | 'synthetic' | 'user';

export const SUPPORTED_FRAMES = ['barycentric-ecliptic-J2000'] as const;
export const SUPPORTED_TIME_SCALES = ['TDB'] as const;

export interface CatalogBody {
  id: string;
  name: string;
  /** Standard gravitational parameter GM, m³ s⁻². */
  gm_m3_s2: number;
  /** Mean radius, m, used only for collision warnings. */
  meanRadius_m: number;
  /** Mean semi-major axis, m, used only to derive the synthetic circular state. */
  meanSemiMajorAxis_m: number | null;
  /** Where the GM and radius values come from, stated for the reader to check. */
  constantsNote: string;
}

const CONSTANTS_NOTE =
  'JPL DE440 GM (ssd.jpl.nasa.gov/astro_par.html, system values for Mars and Jupiter), JPL mean radii (ssd.jpl.nasa.gov/planets/phys_par.html) and JPL J2000-era mean semi-major axes (ssd.jpl.nasa.gov/planets/approx_pos.html, Table 1). Checked in Phase 11.1; see docs/reports/COSMORA_V3_PHASE_11_1_SCIENCE_REVIEW.md.';

/** Bodies the solar baseline can contain. The Sun is the required central body. */
export const BODY_CATALOG: readonly CatalogBody[] = [
  { id: 'sun', name: 'Sun', gm_m3_s2: 1.32712440041e20, meanRadius_m: 6.957e8, meanSemiMajorAxis_m: null, constantsNote: CONSTANTS_NOTE },
  { id: 'mercury', name: 'Mercury', gm_m3_s2: 2.2031868551e13, meanRadius_m: 2.4394e6, meanSemiMajorAxis_m: 0.38709927 * AU_M, constantsNote: CONSTANTS_NOTE },
  { id: 'venus', name: 'Venus', gm_m3_s2: 3.24858592e14, meanRadius_m: 6.0518e6, meanSemiMajorAxis_m: 0.72333566 * AU_M, constantsNote: CONSTANTS_NOTE },
  { id: 'earth', name: 'Earth', gm_m3_s2: 3.98600435507e14, meanRadius_m: 6.371e6, meanSemiMajorAxis_m: 1.00000261 * AU_M, constantsNote: CONSTANTS_NOTE },
  { id: 'mars', name: 'Mars', gm_m3_s2: 4.2828375816e13, meanRadius_m: 3.3895e6, meanSemiMajorAxis_m: 1.52371034 * AU_M, constantsNote: CONSTANTS_NOTE },
  { id: 'jupiter', name: 'Jupiter', gm_m3_s2: 1.267127641e17, meanRadius_m: 6.9911e7, meanSemiMajorAxis_m: 5.20288700 * AU_M, constantsNote: CONSTANTS_NOTE },
];

export interface BodyState {
  id: string;
  name: string;
  mass_kg: number;
  radius_m: number;
  position_m: Vec3;
  velocity_mps: Vec3;
  provenance: { mass: DataProvenance; radius: DataProvenance; state: DataProvenance };
}

export interface BaselineUniverse {
  id: string;
  label: string;
  /** `solar-synthetic` for the built-in demonstration, `user` for user-provided states. */
  system: 'solar-synthetic' | 'user';
  /** Epoch label, ISO 8601. For the synthetic baseline this is a nominal label, not an observation time. */
  epoch: string;
  frame: (typeof SUPPORTED_FRAMES)[number];
  timeScale: (typeof SUPPORTED_TIME_SCALES)[number];
  units: { length: 'm'; time: 's'; mass: 'kg'; velocity: 'm/s' };
  source: { name: string; url: string | null; retrieval: string };
  sourceTimestamp: string | null;
  dataQuality: 'synthetic-demonstration' | 'user-provided';
  knownUncertainties: string[];
  bodies: BodyState[];
}

export const SOLAR_BASELINE_ID = 'baseline-solar-synthetic-v1';
export const SOLAR_BASELINE_EPOCH = '2000-01-01T12:00:00Z';

const KNOWN_UNCERTAINTIES_SYNTHETIC = [
  'Positions and velocities are coplanar circular-orbit approximations from mean semi-major axes. They are not an ephemeris and omit eccentricity, inclination and true orbital phases.',
  'Initial phase angles are a synthetic choice (default 0°). They do not represent the real configuration on any date.',
  'The epoch label is nominal. No observation time is implied.',
  'Masses are derived from GM/G with G = 6.6743e-11 m³ kg⁻¹ s⁻² (CODATA 2018); G itself carries a relative uncertainty of about 2.2e-5.',
];

/** Euclidean norm of a Vec3. */
export function norm3(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function distance3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Build the synthetic solar baseline.
 *
 * Each planet is placed on a circular, coplanar orbit of its mean semi-major
 * axis, with speed sqrt(μ/a) where μ = GM_sun + GM_planet. The total momentum
 * is then removed so the system's barycentre is at rest at the origin. Without
 * that correction the Sun would drift and every drift diagnostic would be
 * polluted by a frame artefact rather than physics.
 */
export function createSolarBaseline(options: {
  bodyIds?: readonly string[];
  /** Initial orbital phase per body, degrees. Defaults to 0 for every body (synthetic choice). */
  phaseDeg?: Readonly<Record<string, number>>;
} = {}): BaselineUniverse {
  const ids = options.bodyIds ?? BODY_CATALOG.map((b) => b.id);
  if (!ids.includes('sun')) {
    throw new RealityForkError('INVALID_INPUT', 'A solar baseline must include the Sun as the central body.');
  }
  const catalog = new Map(BODY_CATALOG.map((b) => [b.id, b] as const));
  const sun = catalog.get('sun')!;
  const bodies: BodyState[] = [];
  for (const id of ids) {
    const entry = catalog.get(id);
    if (!entry) throw new RealityForkError('UNKNOWN_BODY', `Body "${id}" is not in the catalogue.`);
    const mass = entry.gm_m3_s2 / G_SI;
    const phase = ((options.phaseDeg?.[id] ?? 0) * Math.PI) / 180;
    if (id === 'sun') {
      bodies.push({
        id,
        name: entry.name,
        mass_kg: mass,
        radius_m: entry.meanRadius_m,
        position_m: [0, 0, 0],
        velocity_mps: [0, 0, 0],
        provenance: { mass: 'observed-constant', radius: 'observed-constant', state: 'derived' },
      });
      continue;
    }
    const a = entry.meanSemiMajorAxis_m;
    if (a === null) throw new RealityForkError('INVALID_INPUT', `Body "${id}" has no semi-major axis for a circular state.`);
    const mu = sun.gm_m3_s2 + entry.gm_m3_s2;
    const speed = Math.sqrt(mu / a);
    bodies.push({
      id,
      name: entry.name,
      mass_kg: mass,
      radius_m: entry.meanRadius_m,
      position_m: [a * Math.cos(phase), a * Math.sin(phase), 0],
      velocity_mps: [-speed * Math.sin(phase), speed * Math.cos(phase), 0],
      provenance: { mass: 'observed-constant', radius: 'observed-constant', state: 'derived' },
    });
  }

  removeBarycentricMotion(bodies);

  return {
    id: SOLAR_BASELINE_ID,
    label: 'Inner and outer planets — synthetic circular baseline',
    system: 'solar-synthetic',
    epoch: SOLAR_BASELINE_EPOCH,
    frame: 'barycentric-ecliptic-J2000',
    timeScale: 'TDB',
    units: { length: 'm', time: 's', mass: 'kg', velocity: 'm/s' },
    source: {
      name: 'COSMORA synthetic circular approximation (no ephemeris retrieved)',
      url: null,
      retrieval: 'Not retrieved. Derived in-engine from mean semi-major axes; see knownUncertainties.',
    },
    sourceTimestamp: null,
    dataQuality: 'synthetic-demonstration',
    knownUncertainties: [...KNOWN_UNCERTAINTIES_SYNTHETIC],
    bodies,
  };
}

/** Shift positions and velocities so total momentum and barycentre are zero. */
export function removeBarycentricMotion(bodies: BodyState[]): void {
  let mTotal = 0;
  const rc: Vec3 = [0, 0, 0];
  const vc: Vec3 = [0, 0, 0];
  for (const b of bodies) {
    mTotal += b.mass_kg;
    for (let k = 0; k < 3; k += 1) {
      rc[k] += b.mass_kg * b.position_m[k];
      vc[k] += b.mass_kg * b.velocity_mps[k];
    }
  }
  for (let k = 0; k < 3; k += 1) {
    rc[k] /= mTotal;
    vc[k] /= mTotal;
  }
  for (const b of bodies) {
    for (let k = 0; k < 3; k += 1) {
      b.position_m[k] -= rc[k];
      b.velocity_mps[k] -= vc[k];
    }
  }
}

/** Total linear momentum of a body set, kg·m/s. */
export function totalMomentum(bodies: readonly Pick<BodyState, 'mass_kg' | 'velocity_mps'>[]): Vec3 {
  const p: Vec3 = [0, 0, 0];
  for (const b of bodies) for (let k = 0; k < 3; k += 1) p[k] += b.mass_kg * b.velocity_mps[k];
  return p;
}

const VALID_PROVENANCE: ReadonlySet<string> = new Set(['observed-constant', 'derived', 'synthetic', 'user']);

/**
 * Validate a baseline and return non-fatal warnings. Throws one RealityForkError
 * that lists every fatal problem, so a user fixes the whole input at once.
 */
export function validateBaseline(baseline: BaselineUniverse): string[] {
  const problems: string[] = [];
  const warnings: string[] = [];

  if (!baseline || typeof baseline !== 'object') throw new RealityForkError('INVALID_INPUT', 'Baseline must be an object.');
  if (typeof baseline.id !== 'string' || baseline.id.trim() === '') problems.push('baseline id is required');
  if (!(SUPPORTED_FRAMES as readonly string[]).includes(baseline.frame)) {
    problems.push(`frame "${String(baseline.frame)}" is not supported (allowed: ${SUPPORTED_FRAMES.join(', ')})`);
  }
  if (!(SUPPORTED_TIME_SCALES as readonly string[]).includes(baseline.timeScale)) {
    problems.push(`time scale "${String(baseline.timeScale)}" is not supported (allowed: ${SUPPORTED_TIME_SCALES.join(', ')})`);
  }
  if (
    baseline.units?.length !== 'm' ||
    baseline.units?.time !== 's' ||
    baseline.units?.mass !== 'kg' ||
    baseline.units?.velocity !== 'm/s'
  ) {
    problems.push('baseline units must be SI (m, s, kg, m/s)');
  }
  if (!Number.isFinite(Date.parse(baseline.epoch))) problems.push('epoch must be an ISO 8601 date-time');
  if (!Array.isArray(baseline.bodies)) {
    problems.push('bodies must be an array');
  } else {
    if (baseline.bodies.length < 2) problems.push('a baseline needs at least two bodies');
    if (baseline.bodies.length > 12) problems.push('at most 12 bodies are supported');
    const seen = new Set<string>();
    for (const b of baseline.bodies) {
      const tag = `body "${String(b.id)}"`;
      if (typeof b.id !== 'string' || b.id === '') problems.push('every body needs an id');
      else if (seen.has(b.id)) problems.push(`${tag} is duplicated`);
      else seen.add(b.id);
      if (typeof b.mass_kg !== 'number' || !(b.mass_kg > 0) || !Number.isFinite(b.mass_kg)) {
        problems.push(`${tag} has a missing or non-positive mass`);
      }
      if (typeof b.radius_m !== 'number' || !(b.radius_m >= 0) || !Number.isFinite(b.radius_m)) {
        problems.push(`${tag} has a missing or negative radius`);
      }
      for (const field of ['position_m', 'velocity_mps'] as const) {
        const vec = b[field];
        if (!Array.isArray(vec) || vec.length !== 3 || !vec.every((x) => Number.isFinite(x))) {
          problems.push(`${tag} has an invalid ${field}`);
        }
      }
      for (const key of ['mass', 'radius', 'state'] as const) {
        if (!VALID_PROVENANCE.has(b.provenance?.[key])) problems.push(`${tag} has no valid ${key} provenance`);
      }
    }
    if (problems.length === 0) {
      // Overlapping spheres at the epoch are an impossible configuration.
      for (let i = 0; i < baseline.bodies.length; i += 1) {
        for (let j = i + 1; j < baseline.bodies.length; j += 1) {
          const a = baseline.bodies[i];
          const b = baseline.bodies[j];
          const d = distance3(a.position_m, b.position_m);
          if (d < a.radius_m + b.radius_m) {
            problems.push(`bodies "${a.id}" and "${b.id}" overlap at the epoch`);
          }
        }
      }
      const p = totalMomentum(baseline.bodies);
      const scale = baseline.bodies.reduce((s, b) => s + b.mass_kg * norm3(b.velocity_mps), 0);
      if (scale > 0 && norm3(p) / scale > 1e-9) {
        warnings.push('total momentum is not zero: the system barycentre is drifting in this frame');
      }
    }
  }
  if (problems.length > 0) {
    throw new RealityForkError('INVALID_INPUT', `Invalid baseline: ${problems.join('; ')}`);
  }
  return warnings;
}
