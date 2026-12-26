/**
 * Reality-Fork engine — public API.
 *
 * Pure scientific core: no DOM, no network, no AI provider. The UI and NOVA
 * consume these functions; they never reimplement the physics.
 */

export { REALITY_FORK_ENGINE_VERSION, RealityForkError, toMeters, toMetersPerSecond, toSeconds, fromMeters, AU_M, DAY_S, G_SI } from './units';
export type { LengthUnit, SpeedUnit, TimeUnit, RealityForkErrorCode } from './units';
export {
  BODY_CATALOG,
  SOLAR_BASELINE_ID,
  createSolarBaseline,
  validateBaseline,
  totalMomentum,
  removeBarycentricMotion,
} from './baseline';
export type { BaselineUniverse, BodyState, DataProvenance, Vec3 } from './baseline';
export { integrate, validateSimulation, validateBodies, energyOf, momentaOf, DEFAULT_SIMULATION, UNSUPPORTED_EFFECTS, MAX_STEPS, MAX_BODIES } from './nbody';
export type { BodyInput, RunResult, SimulationSettings, PairEvent } from './nbody';
export { ScenarioTree, ROOT_ID, parseModification, applyModification, MASS_FACTOR_LIMITS, GRAVITY_FACTOR_LIMITS, MODIFICATION_KINDS } from './scenario';
export type { Modification, ScenarioNode, ResolvedScenario, Axis } from './scenario';
export { runResolved, runScenario, compareRuns } from './experiment';
export type { ComparisonResult, BodyDivergence } from './experiment';
export {
  DEFAULT_TOLERANCES,
  checkConservation,
  checkTimeReversal,
  checkConvergence,
  checkZeroPerturbation,
  overallStatus,
} from './verify';
export type { CheckResult, CheckStatus, ConvergenceStudy } from './verify';
export { PASSPORT_SCHEMA, MAX_PASSPORT_BYTES, canonicalJson, sha256Hex, buildPassport, reproducePassport, outputChecksum, inputChecksum, parsePassportText } from './passport';
export type { ExperimentPassport, ReproductionReport, ReproductionStatus, PassportInputs } from './passport';
export {
  BASELINE_PRESETS,
  DEFAULT_LAB_CONFIG,
  LAB_LIMITS,
  presetById,
  validateLabConfig,
  settingsFromConfig,
  createLab,
  cloneScenario,
  runLabScenario,
  momentumDriftCheck,
  compareWithBaseline,
  createPlayback,
  startPlayback,
  pausePlayback,
  resumePlayback,
  resetPlayback,
  advancePlayback,
  seekPlayback,
  progressOf,
  timeAtCursorDays,
  describeModification,
} from './lab';
export type { BaselinePreset, LabConfig, Diagnostics, RunOutcome, Playback, PlaybackStatus } from './lab';
