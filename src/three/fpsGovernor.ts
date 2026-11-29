/**
 * Phase 8D — Rolling-FPS Adaptive Quality Governor for COSMORA 3D / WebGL scenes.
 *
 * Pure, DOM-free deterministic controller so unit tests and R3F scenes share
 * identical adaptive tier-stepping rules:
 *  - Maps hardware tiers to Desktop (High), Mid-range (Balanced), Low-end (Lite),
 *    and Eco 2D fallback budgets.
 *  - Clamps single-frame deltas (<= 0.25s) so background tab resumes or shader
 *    compiles never trigger a false downgrade.
 *  - Applies hysteresis and cooldown between step-downs and cautious step-ups
 *    (bounded by the hardware ceiling tier) to prevent visual thrashing.
 */
import { QUALITY_PROFILES, type GpuTier, type QualityProfile } from './quality';

export type DeviceProfileBand = 'desktop-ultra' | 'desktop-midrange' | 'low-end' | 'eco-2d';

export interface AdaptiveDeviceBudget {
  readonly tier: GpuTier;
  readonly band: DeviceProfileBand;
  readonly label: string;
  readonly targetFps: number;
  readonly downgradeFloorFps: number;
  readonly upgradeCeilingFps: number;
  readonly maxDpr: number;
  readonly allowPostprocessing: boolean;
  readonly allowShadows: boolean;
}

export const DEVICE_QUALITY_BUDGETS: Readonly<Record<GpuTier, Readonly<AdaptiveDeviceBudget>>> =
  Object.freeze({
    'tier-3': Object.freeze({
      tier: 'tier-3',
      band: 'desktop-ultra',
      label: 'Desktop High',
      targetFps: 60,
      downgradeFloorFps: 34,
      upgradeCeilingFps: 58,
      maxDpr: QUALITY_PROFILES['tier-3'].dpr[1],
      allowPostprocessing: true,
      allowShadows: true,
    }),
    'tier-2': Object.freeze({
      tier: 'tier-2',
      band: 'desktop-midrange',
      label: 'Mid-Range Balanced',
      targetFps: 60,
      downgradeFloorFps: 28,
      upgradeCeilingFps: 55,
      maxDpr: QUALITY_PROFILES['tier-2'].dpr[1],
      allowPostprocessing: true,
      allowShadows: false,
    }),
    'tier-1': Object.freeze({
      tier: 'tier-1',
      band: 'low-end',
      label: 'Low-End Lite',
      targetFps: 45,
      downgradeFloorFps: 22,
      upgradeCeilingFps: 52,
      maxDpr: QUALITY_PROFILES['tier-1'].dpr[1],
      allowPostprocessing: false,
      allowShadows: false,
    }),
    'tier-0': Object.freeze({
      tier: 'tier-0',
      band: 'eco-2d',
      label: 'Eco 2D Fallback',
      targetFps: 30,
      downgradeFloorFps: 0,
      upgradeCeilingFps: 60,
      maxDpr: 1,
      allowPostprocessing: false,
      allowShadows: false,
    }),
  });

const TIER_ORDER: readonly GpuTier[] = ['tier-0', 'tier-1', 'tier-2', 'tier-3'];

export function tierIndex(tier: GpuTier): number {
  return TIER_ORDER.indexOf(tier);
}

export function stepTierDown(tier: GpuTier, minTier: GpuTier = 'tier-1'): GpuTier {
  const current = tierIndex(tier);
  const floor = tierIndex(minTier);
  if (current <= floor) return TIER_ORDER[Math.max(0, floor)];
  return TIER_ORDER[current - 1];
}

export function stepTierUp(tier: GpuTier, ceilingTier: GpuTier): GpuTier {
  const current = tierIndex(tier);
  const ceil = tierIndex(ceilingTier);
  if (current >= ceil) return TIER_ORDER[Math.max(0, ceil)];
  return TIER_ORDER[current + 1];
}

export interface AdaptiveFpsGovernorOptions {
  initialTier: GpuTier;
  ceilingTier?: GpuTier;
  minTier?: GpuTier;
  windowSize?: number;
  cooldownSamples?: number;
  allowUpgrade?: boolean;
}

export interface AdaptiveFpsSnapshot {
  readonly tier: GpuTier;
  readonly profile: Readonly<QualityProfile>;
  readonly budget: Readonly<AdaptiveDeviceBudget>;
  readonly rollingFps: number;
  readonly sampleCount: number;
  readonly transition: 'downgraded' | 'upgraded' | 'steady';
  readonly adjustments: number;
}

export interface AdaptiveFpsGovernor {
  recordFrame(deltaSeconds: number): AdaptiveFpsSnapshot;
  getSnapshot(): AdaptiveFpsSnapshot;
  reset(tier?: GpuTier): AdaptiveFpsSnapshot;
}

const MIN_DELTA_S = 1 / 240;
const MAX_DELTA_S = 0.25;

export function createAdaptiveFpsGovernor(
  options: AdaptiveFpsGovernorOptions,
): AdaptiveFpsGovernor {
  const ceilingTier = options.ceilingTier ?? options.initialTier;
  const minTier = options.minTier ?? 'tier-1';
  const windowSize = Math.max(10, Math.floor(options.windowSize ?? 30));
  const cooldownSamples = Math.max(windowSize, Math.floor(options.cooldownSamples ?? windowSize * 2));
  const allowUpgrade = options.allowUpgrade ?? true;

  let currentTier: GpuTier = options.initialTier;
  let samples: number[] = [];
  let samplesSinceAdjustment = cooldownSamples;
  let adjustments = 0;
  let lastRollingFps = 60;

  function makeSnapshot(transition: AdaptiveFpsSnapshot['transition']): AdaptiveFpsSnapshot {
    return {
      tier: currentTier,
      profile: QUALITY_PROFILES[currentTier],
      budget: DEVICE_QUALITY_BUDGETS[currentTier],
      rollingFps: Math.round(lastRollingFps * 10) / 10,
      sampleCount: samples.length,
      transition,
      adjustments,
    };
  }

  return {
    recordFrame(deltaSeconds: number): AdaptiveFpsSnapshot {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
        return makeSnapshot('steady');
      }
      // Clamp extreme spikes (tab switch, GC pause, shader compile) so a single
      // stall cannot distort the rolling FPS average.
      const clamped = Math.min(MAX_DELTA_S, Math.max(MIN_DELTA_S, deltaSeconds));
      samples.push(clamped);
      if (samples.length > windowSize) {
        samples.shift();
      }
      samplesSinceAdjustment += 1;

      const avgDelta = samples.reduce((acc, value) => acc + value, 0) / samples.length;
      lastRollingFps = avgDelta > 0 ? 1 / avgDelta : 60;

      if (samples.length < windowSize || samplesSinceAdjustment < cooldownSamples) {
        return makeSnapshot('steady');
      }

      const budget = DEVICE_QUALITY_BUDGETS[currentTier];
      if (lastRollingFps < budget.downgradeFloorFps) {
        const next = stepTierDown(currentTier, minTier);
        if (next !== currentTier) {
          currentTier = next;
          samples = [];
          samplesSinceAdjustment = 0;
          adjustments += 1;
          return makeSnapshot('downgraded');
        }
      } else if (allowUpgrade && lastRollingFps >= budget.upgradeCeilingFps) {
        const next = stepTierUp(currentTier, ceilingTier);
        if (next !== currentTier) {
          currentTier = next;
          samples = [];
          samplesSinceAdjustment = 0;
          adjustments += 1;
          return makeSnapshot('upgraded');
        }
      }

      return makeSnapshot('steady');
    },

    getSnapshot(): AdaptiveFpsSnapshot {
      return makeSnapshot('steady');
    },

    reset(nextTier?: GpuTier): AdaptiveFpsSnapshot {
      if (nextTier) {
        currentTier = nextTier;
      }
      samples = [];
      samplesSinceAdjustment = cooldownSamples;
      lastRollingFps = 60;
      return makeSnapshot('steady');
    },
  };
}
