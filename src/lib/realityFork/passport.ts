/**
 * COSMORA Experiment Passport — reproducible record of one Reality-Fork run.
 *
 * The passport holds everything needed to recompute the result under the same
 * engine version: the baseline, the modification chain, the resolved inputs,
 * the integrator settings and the output fingerprints.
 *
 * What a checksum does and does not prove:
 *   - inputChecksum and outputChecksum show that the inputs and outputs in the
 *     file are the bytes that were hashed. They detect accidental or deliberate
 *     edits to the file.
 *   - They do NOT show that the physics is correct. A correct-looking passport
 *     for a wrong model has a valid checksum. Correctness is established by the
 *     verification checks and by the test suite, which are stored in the passport
 *     but are separate evidence.
 *   - No blockchain or external notary is used. The record is a local JSON file.
 */

import { REALITY_FORK_ENGINE_VERSION, RealityForkError } from './units';
import {
  UNSUPPORTED_EFFECTS,
  GRAVITY_SCALE_LIMITS,
  integrate,
  type BodyInput,
  type RunResult,
  type SimulationSettings,
} from './nbody';
import { toBodyInputs } from './scenario';
import type { BaselineUniverse } from './baseline';
import type { ResolvedScenario, Modification } from './scenario';
import { compareRuns, type ComparisonResult } from './experiment';
import type { CheckResult, ConvergenceStudy, CheckStatus } from './verify';
import { overallStatus } from './verify';

/**
 * Schema versions.
 *   v1: the original format. Its output checksum covers the trajectory only. The
 *       comparison is stored but cannot be verified in full, because the root
 *       simulation settings and the comparison threshold are not recorded.
 *   v2: adds `inputs.rootSettings` and `inputs.comparisonDivergenceThreshold_m`.
 *       Both are covered by the input checksum, so a v2 comparison can be
 *       recomputed from the passport alone and any change to it is detected.
 * v1 files keep their checksum rules and verify exactly as before. They are not
 * rewritten or upgraded. `PASSPORT_SCHEMA` is the version that buildPassport writes.
 */
export const PASSPORT_SCHEMA_V1 = 'cosmora-experiment-passport/1';
export const PASSPORT_SCHEMA_V2 = 'cosmora-experiment-passport/2';
export const PASSPORT_SCHEMA = PASSPORT_SCHEMA_V2;

/**
 * Deterministic JSON: object keys sorted recursively, no whitespace. Non-finite
 * numbers and non-JSON values are rejected so the hash can never depend on an
 * undefined representation.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalise(value));
}

function canonicalise(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RealityForkError('INVALID_INPUT', 'Non-finite number cannot be canonicalised.');
    return value;
  }
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(canonicalise);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const child = (value as Record<string, unknown>)[key];
      if (child === undefined) continue;
      out[key] = canonicalise(child);
    }
    return out;
  }
  throw new RealityForkError('INVALID_INPUT', `Value of type ${typeof value} cannot be canonicalised.`);
}

/** SHA-256 hex digest. Uses Web Crypto, which exists in browsers and Node 22. */
export async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new RealityForkError('INVALID_INPUT', 'Web Crypto is unavailable; a checksum cannot be produced.');
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface PassportInputs {
  engineVersion: string;
  baseline: BaselineUniverse;
  lineage: string[];
  modifications: Modification[];
  explanations: string[];
  bodies: BodyInput[];
  settings: SimulationSettings;
  /**
   * G multiplier this run used, when it is not 1. Absent means 1 — every
   * passport written before gravity forks existed, and every ordinary fork,
   * hashes exactly as it did before. It is part of `inputs`, so the input
   * checksum covers it: a build that ignored the field would recompute a
   * different trajectory and report an output mismatch, never a false pass.
   */
  gravityScale?: number;
  /** Schema v2 only: settings of the untouched baseline. The fork's `settings` may differ after a duration or time-step change. */
  rootSettings?: SimulationSettings;
  /** Schema v2 only: divergence threshold, m, of the stored comparison; null when there is no comparison. */
  comparisonDivergenceThreshold_m?: number | null;
}

export interface ExperimentPassport {
  schema: typeof PASSPORT_SCHEMA_V1 | typeof PASSPORT_SCHEMA_V2;
  generatedAt: string;
  experiment: {
    id: string;
    name: string;
    scenarioId: string;
    parentScenarioId: string | null;
    lineage: string[];
    note: string;
  };
  /** Full resolved input. Hashing this block is what makes reconstruction possible. */
  inputs: PassportInputs;
  inputChecksumSha256: string;
  physics: {
    model: string;
    equation: string;
    integrator: string;
    requestedTimeStep_s: number;
    effectiveTimeStep_s: number;
    steps: number;
    referenceFrame: string;
    timeScale: string;
    units: { length: 'm'; time: 's'; mass: 'kg'; velocity: 'm/s' };
    assumptions: string[];
    unsupportedEffects: string[];
    randomSeed: null;
    randomSeedNote: string;
  };
  outputs: {
    summary: RunResult['summary'];
    finalState: RunResult['finalState'];
    comparison: ComparisonResult | null;
    outputChecksumSha256: string;
  };
  verification: {
    status: CheckStatus;
    checks: CheckResult[];
    convergence: ConvergenceStudy | null;
    note: string;
  };
  uncertainty: { status: 'not-evaluated'; note: string };
  limitations: string[];
  engineVersion: string;
  disclaimer: string;
}

const MODEL_ASSUMPTIONS = [
  'Point masses with Newtonian gravity only; forces are pairwise and central.',
  'The modelled bodies are the complete system: no unmodelled perturbers.',
  'The barycentre is at rest at the origin at the epoch (momentum removed at creation).',
  'Positions are simulation coordinates in the declared frame; no light-time or observer geometry.',
];

const MODEL_LIMITATIONS = [
  'The built-in solar baseline is a synthetic circular approximation, not an ephemeris.',
  'Results are Newtonian predictions for the stated system; they are not observations.',
  ...UNSUPPORTED_EFFECTS,
];

/**
 * The G multiplier recorded in a passport's inputs, or `1`.
 *
 * A value outside the integrator's bounded range is not clamped silently: it
 * throws, which `reproducePassport` reports as `inconsistent-inputs`, because a
 * file that asks for 1000 × G is not the run it claims to be.
 */
export function gravityScaleOf(inputs: Pick<PassportInputs, 'gravityScale'>): number {
  const value = inputs.gravityScale;
  if (value === undefined) return 1;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < GRAVITY_SCALE_LIMITS.min || value > GRAVITY_SCALE_LIMITS.max) {
    throw new RealityForkError('INVALID_INPUT', 'The gravity scale recorded in this passport is out of range.');
  }
  return value;
}

/** Reconstruction-critical output fingerprint: the complete trajectory and diagnostics. */
export async function outputChecksum(run: RunResult): Promise<string> {
  return sha256Hex(
    canonicalJson({
      t_s: run.t_s,
      positions_m: run.positions_m,
      velocities_mps: run.velocities_mps,
      energy_J: run.diagnostics.energy_J,
      summary: run.summary,
      collisions: run.collisions,
      closeApproaches: run.closeApproaches,
    }),
  );
}

export async function inputChecksum(inputs: PassportInputs): Promise<string> {
  return sha256Hex(canonicalJson(inputs));
}

/** Build a passport for one completed run. */
export async function buildPassport(args: {
  scenarioId: string;
  parentScenarioId: string | null;
  name: string;
  note?: string;
  resolved: ResolvedScenario;
  baseline: BaselineUniverse;
  run: RunResult;
  checks: CheckResult[];
  convergence?: ConvergenceStudy | null;
  comparison?: ComparisonResult | null;
  /** Settings of the untouched baseline (tree.rootSettings). Required for v2 so that a comparison can be recomputed. */
  rootSettings: SimulationSettings;
  generatedAt?: string;
}): Promise<ExperimentPassport> {
  const inputs: PassportInputs = {
    engineVersion: REALITY_FORK_ENGINE_VERSION,
    baseline: structuredClone(args.baseline),
    lineage: [...args.resolved.lineage],
    modifications: structuredClone(args.resolved.modifications),
    explanations: [...args.resolved.explanations],
    bodies: args.resolved.bodies.map((b) => ({ ...b, position_m: [...b.position_m] as BodyInput['position_m'], velocity_mps: [...b.velocity_mps] as BodyInput['velocity_mps'] })),
    settings: { ...args.resolved.settings },
    ...(args.resolved.gravityScale !== 1 ? { gravityScale: args.resolved.gravityScale } : {}),
    rootSettings: { ...args.rootSettings },
    comparisonDivergenceThreshold_m: args.comparison ? args.comparison.divergenceThreshold_m : null,
  };
  const inputHash = await inputChecksum(inputs);
  const outputHash = await outputChecksum(args.run);
  const status = overallStatus(args.checks);
  const verificationNote =
    status === 'pass'
      ? 'All checks passed within their declared tolerances.'
      : status === 'fail'
        ? 'At least one check failed. Do not cite this result as verified.'
        : 'Some checks were not run. Results are unverified for those properties.';

  return {
    schema: PASSPORT_SCHEMA_V2,
    generatedAt: args.generatedAt ?? new Date().toISOString(),
    experiment: {
      id: `exp-${inputHash.slice(0, 16)}`,
      name: args.name,
      scenarioId: args.scenarioId,
      parentScenarioId: args.parentScenarioId,
      lineage: [...args.resolved.lineage],
      note: args.note ?? '',
    },
    inputs,
    inputChecksumSha256: inputHash,
    physics: {
      model: 'Newtonian N-body, point masses',
      equation: 'a_i = G · Σ_{j≠i} m_j (r_j − r_i) / |r_j − r_i|³',
      integrator: args.run.integrator === 'velocity-verlet' ? 'velocity Verlet (kick–drift–kick), second order, symplectic' : args.run.integrator,
      requestedTimeStep_s: args.run.requestedTimeStep_s,
      effectiveTimeStep_s: args.run.effectiveTimeStep_s,
      steps: args.run.steps,
      referenceFrame: args.baseline.frame,
      timeScale: args.baseline.timeScale,
      units: { length: 'm', time: 's', mass: 'kg', velocity: 'm/s' },
      assumptions: [...MODEL_ASSUMPTIONS],
      unsupportedEffects: [...UNSUPPORTED_EFFECTS],
      randomSeed: null,
      randomSeedNote: 'Not applicable: the engine is deterministic and uses no random numbers, so no seed is recorded.',
    },
    outputs: {
      summary: args.run.summary,
      finalState: args.run.finalState,
      comparison: args.comparison ?? null,
      outputChecksumSha256: outputHash,
    },
    verification: {
      status,
      checks: args.checks,
      convergence: args.convergence ?? null,
      note: verificationNote,
    },
    uncertainty: {
      status: 'not-evaluated',
      note: 'No input uncertainties are attached to the synthetic baseline, so no Monte Carlo or confidence statement is made.',
    },
    limitations: [
      ...MODEL_LIMITATIONS,
      ...(args.resolved.gravityScale !== 1
        ? [
            `This run integrates with G × ${args.resolved.gravityScale} instead of the catalogued G. Masses are the catalogued values; the multiplier is recorded in inputs.gravityScale and is part of the input checksum, so a build that ignores it fails verification rather than passing quietly.`,
          ]
        : []),
      ...args.baseline.knownUncertainties,
    ],
    engineVersion: REALITY_FORK_ENGINE_VERSION,
    disclaimer:
      'This is a model prediction produced by a documented engine. A valid checksum shows the file was not altered; it does not show the physics is correct.',
  };
}

export type ReproductionStatus =
  | 'reproduced'
  | 'schema-mismatch'
  | 'input-checksum-mismatch'
  | 'engine-version-mismatch'
  | 'output-mismatch'
  | 'output-payload-mismatch'
  | 'comparison-mismatch'
  | 'inconsistent-inputs';

export interface ReproductionReport {
  status: ReproductionStatus;
  inputChecksumMatches: boolean;
  outputChecksumMatches: boolean;
  recomputedOutputChecksum: string | null;
  note: string;
  /** Stored output fields that this check could not recompute, so they are NOT verified. */
  unverifiedOutputFields?: string[];
  /**
   * v2: 'verified' when the stored comparison was recomputed and matches; 'absent' when there is none.
   * v1: 'unverified' when a comparison is stored (its root settings are not recorded); 'absent' otherwise.
   */
  comparisonStatus?: ComparisonStatus;
}

export type ComparisonStatus = 'verified' | 'unverified' | 'absent';

/**
 * Recompute a passport from its own inputs. Each stage is reported separately so
 * the user can see whether the file, the engine or the output changed.
 */
export async function reproducePassport(passport: ExperimentPassport): Promise<ReproductionReport> {
  if (!passport || (passport.schema !== PASSPORT_SCHEMA_V1 && passport.schema !== PASSPORT_SCHEMA_V2)) {
    return fail('schema-mismatch', false, false, null, 'Not a COSMORA experiment passport of a supported schema.');
  }
  const isV2 = passport.schema === PASSPORT_SCHEMA_V2;
  const inputHash = await inputChecksum(passport.inputs);
  if (inputHash !== passport.inputChecksumSha256) {
    return fail('input-checksum-mismatch', false, false, null, 'The inputs in this file do not match their recorded checksum.');
  }
  // A doctored factor is rejected as structured data before any integration, so a
  // crafted file cannot reach the integrator's guard and escape as a thrown error.
  try {
    gravityScaleOf(passport.inputs);
  } catch {
    return fail('inconsistent-inputs', true, false, null, 'The gravity scale recorded in this passport is outside the supported range (0.01–10 × G).');
  }
  if (isV2 && !v2InputsWellFormed(passport.inputs)) {
    return fail('inconsistent-inputs', true, false, null, 'The v2 passport is missing its root settings or comparison threshold, or they are malformed.');
  }
  if (passport.engineVersion !== REALITY_FORK_ENGINE_VERSION) {
    return fail(
      'engine-version-mismatch',
      true,
      false,
      null,
      `Passport was produced by ${passport.engineVersion}; this engine is ${REALITY_FORK_ENGINE_VERSION}. Outputs are not expected to match.`,
    );
  }
  const run = integrate(passport.inputs.bodies, passport.inputs.settings, {
    gravityScale: gravityScaleOf(passport.inputs),
  });
  const recomputed = await outputChecksum({ ...run, engineVersion: REALITY_FORK_ENGINE_VERSION });
  if (recomputed !== passport.outputs.outputChecksumSha256) {
    return fail('output-mismatch', true, false, recomputed, 'Inputs match, but recomputed outputs differ from the recorded output checksum.');
  }
  // The checksum only covers the trajectory. The stored summary and final state are
  // readable copies of the same run, so they must be compared directly as well.
  const storedPayloadOk = payloadMatches(passport.outputs.summary, run.summary) && payloadMatches(passport.outputs.finalState, run.finalState);
  if (!storedPayloadOk) {
    return fail(
      'output-payload-mismatch',
      true,
      true,
      recomputed,
      'The output checksum matches, but the stored summary or final state differs from the recomputed run. The file was edited after it was made.',
    );
  }
  if (!isV2) {
    // Schema v1: the stored comparison cannot be recomputed in full (root settings and threshold are not recorded).
    const hasComparison = passport.outputs.comparison != null;
    return {
      status: 'reproduced',
      inputChecksumMatches: true,
      outputChecksumMatches: true,
      recomputedOutputChecksum: recomputed,
      note: 'Inputs, the trajectory checksum, the stored summary and the final state were recomputed under the same engine version and match. The stored comparison is not recomputed by this check (schema v1 does not record the root settings it needs).',
      unverifiedOutputFields: ['comparison'],
      comparisonStatus: hasComparison ? 'unverified' : 'absent',
    };
  }
  const comparison = await verifyStoredComparison(passport, run);
  if (!comparison.ok) {
    return fail(comparison.code, true, true, recomputed, comparison.note);
  }
  return {
    status: 'reproduced',
    inputChecksumMatches: true,
    outputChecksumMatches: true,
    recomputedOutputChecksum: recomputed,
    note:
      comparison.status === 'verified'
        ? 'Inputs, the trajectory checksum, the stored summary, the final state and the comparison were recomputed under the same engine version and match.'
        : 'Inputs, the trajectory checksum, the stored summary and the final state were recomputed under the same engine version and match. This passport has no comparison.',
    unverifiedOutputFields: [],
    comparisonStatus: comparison.status,
  };
}

/** A v2 passport must record the root settings and the threshold (or null when there is no comparison). */
function v2InputsWellFormed(inputs: PassportInputs): boolean {
  const threshold = inputs.comparisonDivergenceThreshold_m;
  if (!inputs.rootSettings || typeof inputs.rootSettings !== 'object') return false;
  if (threshold !== null && (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold <= 0)) return false;
  return true;
}

/**
 * Recompute the comparison (baseline run from the stored baseline and root settings,
 * fork run from the stored inputs) and compare it with the stored one, exactly.
 */
async function verifyStoredComparison(
  passport: ExperimentPassport,
  forkRun: RunResult,
): Promise<
  | { ok: true; status: 'verified' | 'absent' }
  | { ok: false; code: 'comparison-mismatch' | 'inconsistent-inputs'; note: string }
> {
  const stored = passport.outputs.comparison;
  const threshold = passport.inputs.comparisonDivergenceThreshold_m ?? null;
  if ((stored == null) !== (threshold === null)) {
    return { ok: false, code: 'inconsistent-inputs', note: 'The stored comparison and the recorded threshold disagree about whether a comparison exists.' };
  }
  if (stored == null || threshold === null) return { ok: true, status: 'absent' };
  const rootSettings = passport.inputs.rootSettings;
  if (!rootSettings) {
    return { ok: false, code: 'inconsistent-inputs', note: 'This v2 passport does not record its root settings.' };
  }
  let recomputed: ComparisonResult;
  try {
    const baselineRun = integrate(toBodyInputs(passport.inputs.baseline.bodies), rootSettings);
    recomputed = compareRuns(baselineRun, forkRun, { divergenceThreshold_m: threshold });
  } catch {
    return { ok: false, code: 'inconsistent-inputs', note: 'The baseline or root settings in this passport cannot be recomputed, so the comparison cannot be verified.' };
  }
  if (canonicalJson(stored) !== canonicalJson(recomputed)) {
    return { ok: false, code: 'comparison-mismatch', note: 'Inputs and outputs match, but the stored comparison differs from the comparison recomputed from the recorded inputs.' };
  }
  return { ok: true, status: 'verified' };
}

/** Exact comparison of a stored output field with the recomputed one, via canonical JSON. */
function payloadMatches(stored: unknown, recomputed: unknown): boolean {
  try {
    return canonicalJson(stored) === canonicalJson(recomputed);
  } catch {
    return false;
  }
}

function fail(
  status: ReproductionStatus,
  inputOk: boolean,
  outputOk: boolean,
  recomputed: string | null,
  note: string,
): ReproductionReport {
  return { status, inputChecksumMatches: inputOk, outputChecksumMatches: outputOk, recomputedOutputChecksum: recomputed, note };
}

/** Largest passport file accepted, bytes. A full six-body run is well under this. */
export const MAX_PASSPORT_BYTES = 5 * 1024 * 1024;

/**
 * Read passport text from a file. Rejects oversize input, invalid JSON and
 * non-object values with a readable error. It does not check the contents:
 * reproducePassport() does that by recomputing.
 */
export function parsePassportText(text: string): ExperimentPassport {
  if (text.length > MAX_PASSPORT_BYTES) {
    throw new RealityForkError('INVALID_INPUT', 'This file is larger than the 5 MB passport limit.');
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new RealityForkError('INVALID_INPUT', 'This file is not valid JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RealityForkError('INVALID_INPUT', 'This file does not contain a passport object.');
  }
  return value as ExperimentPassport;
}
