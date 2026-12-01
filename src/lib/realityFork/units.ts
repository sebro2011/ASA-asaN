/**
 * Reality-Fork — units, physical constants and input validation.
 *
 * The engine works internally in SI units only (m, s, kg, m/s). User-facing
 * values are accepted in a small whitelist of units and converted once, at the
 * boundary, so a number can never reach the integrator with an unknown unit.
 *
 * Nothing in this file touches the network, the DOM or an AI provider.
 */

export const REALITY_FORK_ENGINE_VERSION = 'cosmora-reality-fork/0.1.0';

/** Newtonian gravitational constant, m³ kg⁻¹ s⁻² (CODATA 2018 recommended value). */
export const G_SI = 6.6743e-11;
/** One astronomical unit in metres (IAU 2012 Resolution B2, exact). */
export const AU_M = 1.495978707e11;
/** One day in seconds (SI day, exact). */
export const DAY_S = 86_400;

export const LENGTH_UNITS_M = { m: 1, km: 1e3, AU: AU_M } as const;
export type LengthUnit = keyof typeof LENGTH_UNITS_M;

export const SPEED_UNITS_MPS = { 'm/s': 1, 'km/s': 1e3 } as const;
export type SpeedUnit = keyof typeof SPEED_UNITS_MPS;

export const TIME_UNITS_S = { s: 1, day: DAY_S } as const;
export type TimeUnit = keyof typeof TIME_UNITS_S;

export type RealityForkErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_UNIT'
  | 'UNSUPPORTED_MODIFICATION'
  | 'UNKNOWN_BODY'
  | 'INVALID_TREE'
  | 'NUMERICAL_SINGULARITY'
  | 'PASSPORT_INVALID';

/** Every rejection the engine makes carries a stable machine-readable code. */
export class RealityForkError extends Error {
  readonly code: RealityForkErrorCode;

  constructor(code: RealityForkErrorCode, message: string) {
    super(message);
    this.name = 'RealityForkError';
    this.code = code;
  }
}

export function requireFinite(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RealityForkError('INVALID_INPUT', `${name} must be a finite number`);
  }
  return value;
}

function toSI(table: Record<string, number>, value: unknown, unit: unknown, name: string): number {
  if (typeof unit !== 'string' || !Object.prototype.hasOwnProperty.call(table, unit)) {
    throw new RealityForkError(
      'UNSUPPORTED_UNIT',
      `${name}: unit "${String(unit)}" is not supported (allowed: ${Object.keys(table).join(', ')})`,
    );
  }
  return requireFinite(value, name) * table[unit];
}

/** Convert a length in a supported unit to metres. */
export function toMeters(value: unknown, unit: unknown, name = 'length'): number {
  return toSI(LENGTH_UNITS_M, value, unit, name);
}

/** Convert a speed in a supported unit to metres per second. */
export function toMetersPerSecond(value: unknown, unit: unknown, name = 'speed'): number {
  return toSI(SPEED_UNITS_MPS, value, unit, name);
}

/** Convert a duration or time step in a supported unit to seconds. */
export function toSeconds(value: unknown, unit: unknown, name = 'time'): number {
  return toSI(TIME_UNITS_S, value, unit, name);
}

/** Convert metres back to a display unit (used only for presenting results). */
export function fromMeters(valueM: number, unit: LengthUnit): number {
  return valueM / LENGTH_UNITS_M[unit];
}
