/**
 * Reality-Fork — scenarios, modifications and the branching scenario tree.
 *
 * A scenario never stores a copy of the physics state. It stores only its
 * parent, its own modifications and a human explanation. The resolved input is
 * recomputed by replaying the chain of modifications from the untouched
 * baseline. This keeps the lineage honest: a child can never disagree with its
 * parent about anything the parent did not change, and the baseline is never
 * overwritten.
 */

import {
  AU_M,
  G_SI,
  LENGTH_UNITS_M,
  RealityForkError,
  SPEED_UNITS_MPS,
  TIME_UNITS_S,
  toMeters,
  toMetersPerSecond,
  toSeconds,
  type LengthUnit,
  type SpeedUnit,
  type TimeUnit,
} from './units';
import { validateBaseline, type BaselineUniverse, type BodyState } from './baseline';
import {
  DEFAULT_SIMULATION,
  GRAVITY_SCALE_LIMITS,
  validateSimulation,
  type BodyInput,
  type SimulationSettings,
} from './nbody';

export const MODIFICATION_KINDS = ['position', 'velocity', 'mass', 'duration', 'timeStep', 'gravity'] as const;
export type ModificationKind = (typeof MODIFICATION_KINDS)[number];

/** Mass factor bounds, mirrored by `parseModification`. */
export const MASS_FACTOR_LIMITS = { min: 1e-3, max: 1e3 } as const;

/**
 * Gravity-factor bounds for a gravity modification. The same range the
 * integrator enforces when it is handed `gravityScale`.
 */
export const GRAVITY_FACTOR_LIMITS = GRAVITY_SCALE_LIMITS;

export type Axis = 'x' | 'y' | 'z';
const AXES: readonly Axis[] = ['x', 'y', 'z'];

export type Modification =
  | { kind: 'position'; bodyId: string; axis: Axis; delta: number; unit: LengthUnit }
  | { kind: 'velocity'; bodyId: string; axis: Axis; delta: number; unit: SpeedUnit }
  | { kind: 'mass'; bodyId: string; factor: number }
  | { kind: 'duration'; value: number; unit: TimeUnit }
  | { kind: 'timeStep'; value: number; unit: TimeUnit }
  /**
   * Run-level change: integrate with G × factor. Masses stay as catalogued, so
   * this is the "what if gravity were stronger/weaker" experiment rather than a
   * mass change — the two are physically different and the Lab keeps them apart.
   */
  | { kind: 'gravity'; factor: number };

/** Physical models the user may ask for but the engine does not implement. Named so the refusal is explicit. */
const KNOWN_UNSUPPORTED_MODELS = [
  'relativity',
  'j2',
  'oblateness',
  'drag',
  'radiation',
  'radiation-pressure',
  'yarkovsky',
  'tides',
  'thrust',
];

const ALLOWED_KEYS: Record<ModificationKind, readonly string[]> = {
  position: ['kind', 'bodyId', 'axis', 'delta', 'unit'],
  velocity: ['kind', 'bodyId', 'axis', 'delta', 'unit'],
  mass: ['kind', 'bodyId', 'factor'],
  duration: ['kind', 'value', 'unit'],
  timeStep: ['kind', 'value', 'unit'],
  gravity: ['kind', 'factor'],
};

/**
 * Validate an untrusted modification object (e.g. from a request body or an
 * imported passport). Unknown keys are rejected, so a mistyped field can never
 * be silently ignored.
 */
export function parseModification(raw: unknown): Modification {
  if (!raw || typeof raw !== 'object') throw new RealityForkError('INVALID_INPUT', 'Each modification must be an object.');
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind;
  if (typeof kind !== 'string') throw new RealityForkError('INVALID_INPUT', 'Each modification needs a "kind".');
  if (!(MODIFICATION_KINDS as readonly string[]).includes(kind)) {
    const hint = KNOWN_UNSUPPORTED_MODELS.includes(kind.toLowerCase())
      ? ` "${kind}" is a physical model the engine does not implement; it is refused rather than ignored.`
      : '';
    throw new RealityForkError(
      'UNSUPPORTED_MODIFICATION',
      `Modification kind "${kind}" is not supported (allowed: ${MODIFICATION_KINDS.join(', ')}).${hint}`,
    );
  }
  const k = kind as ModificationKind;
  const extra = Object.keys(obj).filter((key) => !ALLOWED_KEYS[k].includes(key));
  if (extra.length > 0) {
    throw new RealityForkError('INVALID_INPUT', `Modification "${k}" has unexpected field(s): ${extra.join(', ')}.`);
  }

  switch (k) {
    case 'position':
    case 'velocity': {
      const axis = obj.axis;
      if (!AXES.includes(axis as Axis)) throw new RealityForkError('INVALID_INPUT', 'axis must be x, y or z.');
      if (typeof obj.bodyId !== 'string' || obj.bodyId === '') throw new RealityForkError('INVALID_INPUT', 'bodyId is required.');
      if (typeof obj.delta !== 'number' || !Number.isFinite(obj.delta)) {
        throw new RealityForkError('INVALID_INPUT', `${k} delta must be a finite number.`);
      }
      if (k === 'position') {
        if (!Object.prototype.hasOwnProperty.call(LENGTH_UNITS_M, String(obj.unit))) {
          throw new RealityForkError('UNSUPPORTED_UNIT', `position unit "${String(obj.unit)}" is not supported (allowed: m, km, AU).`);
        }
        return { kind: 'position', bodyId: obj.bodyId, axis: axis as Axis, delta: obj.delta, unit: obj.unit as LengthUnit };
      }
      if (!Object.prototype.hasOwnProperty.call(SPEED_UNITS_MPS, String(obj.unit))) {
        throw new RealityForkError('UNSUPPORTED_UNIT', `velocity unit "${String(obj.unit)}" is not supported (allowed: m/s, km/s).`);
      }
      return { kind: 'velocity', bodyId: obj.bodyId, axis: axis as Axis, delta: obj.delta, unit: obj.unit as SpeedUnit };
    }
    case 'mass': {
      if (typeof obj.bodyId !== 'string' || obj.bodyId === '') throw new RealityForkError('INVALID_INPUT', 'bodyId is required.');
      const f = obj.factor;
      if (typeof f !== 'number' || !Number.isFinite(f) || f < MASS_FACTOR_LIMITS.min || f > MASS_FACTOR_LIMITS.max) {
        throw new RealityForkError(
          'INVALID_INPUT',
          `mass factor must be between ${MASS_FACTOR_LIMITS.min} and ${MASS_FACTOR_LIMITS.max}.`,
        );
      }
      return { kind: 'mass', bodyId: obj.bodyId, factor: f };
    }
    case 'gravity': {
      const f = obj.factor;
      if (typeof f !== 'number' || !Number.isFinite(f)
        || f < GRAVITY_FACTOR_LIMITS.min || f > GRAVITY_FACTOR_LIMITS.max) {
        throw new RealityForkError(
          'INVALID_INPUT',
          `gravity factor must be between ${GRAVITY_FACTOR_LIMITS.min} and ${GRAVITY_FACTOR_LIMITS.max} (× G).`,
        );
      }
      return { kind: 'gravity', factor: f };
    }
    case 'duration':
    case 'timeStep': {
      if (!Object.prototype.hasOwnProperty.call(TIME_UNITS_S, String(obj.unit))) {
        throw new RealityForkError('UNSUPPORTED_UNIT', `${k} unit "${String(obj.unit)}" is not supported (allowed: s, day).`);
      }
      if (typeof obj.value !== 'number' || !Number.isFinite(obj.value)) {
        throw new RealityForkError('INVALID_INPUT', `${k} value must be a finite number.`);
      }
      return { kind: k, value: obj.value, unit: obj.unit as TimeUnit };
    }
  }
}

/**
 * Apply one modification to a mutable working copy. Returns a human-readable
 * explanation with the substituted value, so the passport can show exactly what
 * changed and why it is physically meaningful.
 */
export function applyModification(
  bodies: BodyInput[],
  settings: SimulationSettings,
  mod: Modification,
): { explanation: string } {
  switch (mod.kind) {
    case 'position': {
      const body = findBody(bodies, mod.bodyId);
      const deltaM = toMeters(mod.delta, mod.unit, 'position delta');
      body.position_m[AXIS_INDEX[mod.axis]] += deltaM;
      return {
        explanation: `${body.id}: ${mod.axis}-position shifted by ${mod.delta} ${mod.unit} (= ${deltaM.toExponential(4)} m; 1 AU = ${AU_M} m).`,
      };
    }
    case 'velocity': {
      const body = findBody(bodies, mod.bodyId);
      const deltaMps = toMetersPerSecond(mod.delta, mod.unit, 'velocity delta');
      body.velocity_mps[AXIS_INDEX[mod.axis]] += deltaMps;
      return {
        explanation: `${body.id}: ${mod.axis}-velocity changed by ${mod.delta} ${mod.unit} (= ${deltaMps.toExponential(4)} m/s).`,
      };
    }
    case 'mass': {
      const body = findBody(bodies, mod.bodyId);
      const before = body.mass_kg;
      body.mass_kg = before * mod.factor;
      return {
        explanation: `${body.id}: mass multiplied by ${mod.factor} (${before.toExponential(4)} kg → ${body.mass_kg.toExponential(4)} kg).`,
      };
    }
    case 'duration': {
      const seconds = toSeconds(mod.value, mod.unit, 'duration');
      settings.duration_s = seconds;
      return { explanation: `Simulated duration set to ${mod.value} ${mod.unit} (= ${seconds} s).` };
    }
    case 'gravity':
      // Run-level, not body-level: `resolve()` turns it into the run's gravity
      // scale instead of folding it into a body's mass. Reaching this switch
      // means a caller tried to apply it to the body list.
      throw new RealityForkError(
        'UNSUPPORTED_MODIFICATION',
        'gravity applies to the whole run, not to a body; resolve it on the branch instead.',
      );
    case 'timeStep': {
      const seconds = toSeconds(mod.value, mod.unit, 'time step');
      settings.timeStep_s = seconds;
      return { explanation: `Requested integration step set to ${mod.value} ${mod.unit} (= ${seconds} s).` };
    }
  }
}

const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

function findBody(bodies: BodyInput[], id: string): BodyInput {
  const body = bodies.find((b) => b.id === id);
  if (!body) throw new RealityForkError('UNKNOWN_BODY', `Body "${id}" is not part of this baseline.`);
  return body;
}

/** Convert a baseline body to the integrator's input shape (deep copy). */
export function toBodyInputs(bodies: readonly BodyState[]): BodyInput[] {
  return cloneBodies(bodies);
}

export interface ScenarioNode {
  id: string;
  name: string;
  parentId: string | null;
  depth: number;
  childIds: string[];
  modifications: Modification[];
  /** Settings the node was created with; children inherit and may override them via modifications. */
  note: string;
}

export interface ResolvedScenario {
  id: string;
  lineage: string[];
  bodies: BodyInput[];
  settings: SimulationSettings;
  /** G multiplier for this run: 1 for the untouched baseline. */
  gravityScale: number;
  modifications: Modification[];
  explanations: string[];
}

export const ROOT_ID = 'baseline';

/**
 * Scenario tree. Node ids are deterministic (`baseline.1`, `baseline.1.2`, …)
 * so identical experiments always get identical ids.
 */
export class ScenarioTree {
  readonly baseline: BaselineUniverse;
  readonly rootSettings: SimulationSettings;
  private readonly nodes = new Map<string, ScenarioNode>();

  constructor(baseline: BaselineUniverse, rootSettings: SimulationSettings = DEFAULT_SIMULATION) {
    validateBaseline(baseline);
    this.baseline = structuredClone(baseline);
    this.rootSettings = validateSimulation(rootSettings);
    this.nodes.set(ROOT_ID, {
      id: ROOT_ID,
      name: 'Baseline universe',
      parentId: null,
      depth: 0,
      childIds: [],
      modifications: [],
      note: 'Unmodified baseline. Never overwritten by a fork.',
    });
  }

  get(id: string): ScenarioNode {
    const node = this.nodes.get(id);
    if (!node) throw new RealityForkError('INVALID_TREE', `Scenario "${id}" does not exist.`);
    return node;
  }

  has(id: string): boolean {
    return this.nodes.has(id);
  }

  list(): ScenarioNode[] {
    return [...this.nodes.values()];
  }

  /** Root → node, inclusive. */
  lineage(id: string): ScenarioNode[] {
    const chain: ScenarioNode[] = [];
    let cursor: ScenarioNode | undefined = this.get(id);
    while (cursor) {
      chain.unshift(cursor);
      cursor = cursor.parentId === null ? undefined : this.get(cursor.parentId);
    }
    return chain;
  }

  /**
   * Create a fork. The modifications are parsed and validated here, and the
   * resolved scenario is replayed once so that an impossible configuration is
   * rejected at creation time instead of at simulation time.
   */
  fork(parentId: string, name: string, rawModifications: unknown[], note = ''): ScenarioNode {
    this.get(parentId);
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (trimmed === '' || trimmed.length > 80) {
      throw new RealityForkError('INVALID_INPUT', 'A scenario name is required (1–80 characters).');
    }
    if (!Array.isArray(rawModifications)) throw new RealityForkError('INVALID_INPUT', 'modifications must be an array.');
    const modifications = rawModifications.map(parseModification);
    const parent = this.get(parentId);
    const siblingIndex = parent.childIds.length + 1;
    const id = parentId === ROOT_ID ? `${ROOT_ID}.${siblingIndex}` : `${parentId}.${siblingIndex}`;
    const node: ScenarioNode = {
      id,
      name: trimmed,
      parentId,
      depth: parent.depth + 1,
      childIds: [],
      modifications,
      note: note.slice(0, 500),
    };
    this.nodes.set(id, node);
    parent.childIds.push(id);
    try {
      this.resolve(id);
    } catch (error) {
      // Roll back so a rejected fork never leaves a half-built branch behind.
      this.nodes.delete(id);
      parent.childIds.pop();
      throw error;
    }
    return node;
  }

  /**
   * Replay the chain of modifications from the untouched baseline. The result
   * is always a fresh object: callers may mutate it without affecting the tree.
   */
  resolve(id: string): ResolvedScenario {
    const chain = this.lineage(id);
    const bodies = toBodyInputs(this.baseline.bodies);
    const settings: SimulationSettings = { ...this.rootSettings };
    const explanations: string[] = [];
    const applied: Modification[] = [];
    let gravityScale = 1;
    for (const node of chain.slice(1)) {
      for (const mod of node.modifications) {
        if (mod.kind === 'gravity') {
          // Absolute, not multiplicative: the last gravity statement on the
          // branch decides the run, so a child fork never silently inherits a
          // product of factors it never chose.
          gravityScale = mod.factor;
          explanations.push(
            `Gravity set to ${mod.factor} × G (${(G_SI * mod.factor).toExponential(5)} m³ kg⁻¹ s⁻²); masses stay as catalogued.`,
          );
          applied.push(mod);
          continue;
        }
        explanations.push(applyModification(bodies, settings, mod).explanation);
        applied.push(mod);
      }
    }
    // Re-validate the modified state against the baseline's own rules.
    const resolvedBaseline: BaselineUniverse = {
      ...this.baseline,
      bodies: bodies.map((b, i) => ({
        ...this.baseline.bodies[i],
        id: b.id,
        mass_kg: b.mass_kg,
        position_m: [...b.position_m] as BodyState['position_m'],
        velocity_mps: [...b.velocity_mps] as BodyState['velocity_mps'],
      })),
    };
    validateBaseline(resolvedBaseline);
    return {
      id,
      lineage: chain.map((n) => n.id),
      bodies: cloneBodies(bodies),
      settings: validateSimulation(settings),
      gravityScale,
      modifications: applied,
      explanations,
    };
  }

  /** Structural checks: parents exist, depths are consistent, every node is reachable from the root. */
  validate(): void {
    const root = this.nodes.get(ROOT_ID);
    if (!root || root.parentId !== null || root.depth !== 0) throw new RealityForkError('INVALID_TREE', 'Root node is missing or malformed.');
    for (const node of this.nodes.values()) {
      if (node.id === ROOT_ID) continue;
      if (node.parentId === null || !this.nodes.has(node.parentId)) {
        throw new RealityForkError('INVALID_TREE', `Node "${node.id}" has a missing parent.`);
      }
      const parent = this.nodes.get(node.parentId)!;
      if (node.depth !== parent.depth + 1) throw new RealityForkError('INVALID_TREE', `Node "${node.id}" has an inconsistent depth.`);
      if (!parent.childIds.includes(node.id)) throw new RealityForkError('INVALID_TREE', `Node "${node.id}" is not listed by its parent.`);
      // Lineage must terminate at the root; a cycle would never reach it.
      if (this.lineage(node.id)[0]?.id !== ROOT_ID) throw new RealityForkError('INVALID_TREE', `Node "${node.id}" does not reach the root.`);
    }
  }

  /** Plain, JSON-safe snapshot of the tree (no physics state, only the instructions). */
  toSnapshot(): { baselineId: string; nodes: ScenarioNode[] } {
    return { baselineId: this.baseline.id, nodes: this.list().map((n) => structuredClone(n)) };
  }
}

/** Deep copy of integrator bodies, so resolved inputs never alias the tree. */
export function cloneBodies(bodies: readonly BodyInput[]): BodyInput[] {
  return bodies.map((b) => ({
    id: b.id,
    name: b.name,
    mass_kg: b.mass_kg,
    radius_m: b.radius_m,
    position_m: [...b.position_m] as BodyInput['position_m'],
    velocity_mps: [...b.velocity_mps] as BodyInput['velocity_mps'],
  }));
}
