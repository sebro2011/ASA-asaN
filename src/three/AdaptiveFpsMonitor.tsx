/**
 * React Three Fiber bridge for the Phase 8D rolling-FPS adaptive governor.
 *
 * Observes actual per-frame render deltas inside `<Canvas>` and notifies the
 * parent scene only when a sustained FPS threshold triggers a tier transition.
 */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  createAdaptiveFpsGovernor,
  type AdaptiveFpsSnapshot,
} from './fpsGovernor';
import type { GpuTier } from './quality';

export interface AdaptiveFpsMonitorProps {
  initialTier: GpuTier;
  minTier?: GpuTier;
  enabled?: boolean;
  onAdjust?: (snapshot: AdaptiveFpsSnapshot) => void;
}

export default function AdaptiveFpsMonitor({
  initialTier,
  minTier = 'tier-1',
  enabled = true,
  onAdjust,
}: AdaptiveFpsMonitorProps) {
  const governorRef = useRef(
    createAdaptiveFpsGovernor({
      initialTier,
      ceilingTier: initialTier,
      minTier,
      windowSize: 36,
      cooldownSamples: 72,
    }),
  );

  useEffect(() => {
    governorRef.current = createAdaptiveFpsGovernor({
      initialTier,
      ceilingTier: initialTier,
      minTier,
      windowSize: 36,
      cooldownSamples: 72,
    });
  }, [initialTier, minTier]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const snap = governorRef.current.recordFrame(delta);
    if (snap.transition !== 'steady') {
      onAdjust?.(snap);
    }
  });

  return null;
}
