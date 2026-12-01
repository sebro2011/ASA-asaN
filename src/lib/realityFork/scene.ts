/**
 * Scene data for the Reality Lab 3D view (COSMORA V3, 11.5).
 *
 * Renderer-free. Every number here is read from a RunResult the engine produced:
 * a body's position at the cursor is exactly `positions_m[cursor][i] / AU_M`, and
 * a trail is a list of the engine's own stored samples. Nothing is interpolated,
 * extrapolated or invented, so the 3D view cannot show a state the engine did
 * not compute.
 */
import { AU_M } from './units';
import type { RunResult } from './nbody';
import type { Vec3 } from './baseline';

export interface SceneBody {
  id: string;
  /** Position at the cursor, AU. Exactly the engine sample divided by AU_M. */
  position_AU: Vec3;
}

export interface SceneTrail {
  id: string;
  /** Engine sample positions from t = 0 up to the cursor, AU. Subsampled to `maxPoints`, always including the cursor sample. */
  points_AU: Vec3[];
}

export interface SceneFrame {
  sampleIndex: number;
  time_days: number;
  bodies: SceneBody[];
  trails: SceneTrail[];
}

/** Scene for one sample. Throws on an out-of-range cursor rather than clamping silently. */
export function sceneFrame(run: RunResult, cursor: number, maxTrailPoints = 240): SceneFrame {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= run.positions_m.length) {
    throw new RangeError(`cursor ${cursor} is outside the ${run.positions_m.length} stored samples`);
  }
  const toAU = (v: Vec3): Vec3 => [v[0] / AU_M, v[1] / AU_M, v[2] / AU_M];
  const bodies: SceneBody[] = run.bodyIds.map((id, i) => ({
    id,
    position_AU: toAU(run.positions_m[cursor][i]),
  }));
  const trails: SceneTrail[] = run.bodyIds.map((id, i) => {
    const indices = subsampleIndices(cursor, maxTrailPoints);
    return { id, points_AU: indices.map((k) => toAU(run.positions_m[k][i])) };
  });
  return { sampleIndex: cursor, time_days: run.t_s[cursor] / 86400, bodies, trails };
}

/**
 * Evenly spaced sample indices from 0 to `cursor`, inclusive at both ends.
 * Only indices that exist in the engine output are returned.
 */
export function subsampleIndices(cursor: number, maxPoints: number): number[] {
  if (cursor < 0) return [];
  const count = cursor + 1;
  if (count <= maxPoints) return Array.from({ length: count }, (_, k) => k);
  const out: number[] = [];
  for (let j = 0; j < maxPoints; j += 1) {
    out.push(Math.round((j * cursor) / (maxPoints - 1)));
  }
  // Remove any duplicate produced by rounding, keeping order.
  return [...new Set(out)];
}
