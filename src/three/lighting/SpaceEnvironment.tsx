'use client';

/**
 * SpaceEnvironment — 100% local procedural IBL lighting rig for 3D space scenes.
 *
 * Replaces remote HDRI `<Environment preset="..." />` fetches (which depended
 * on external CDNs and failed offline or under strict egress/CSP policies) with
 * procedural `<Lightformer>` emitters baked once into a lightweight cubemap
 * (`frames={1}`).
 *
 * Physical orbital lighting composition:
 *  - Intense solar photosphere core + warm corona ring for crisp gold/chrome speculars
 *  - Broad curved Earth-albedo oceanic & cloud-top bounce panels from below
 *  - Warm orbital sunrise/terminator horizon strip for natural metallic color variation
 *  - Cool galactic / starlight fill & rim strips across mid-latitudes so polished
 *    spacecraft hulls, mirrors, and solar arrays never reflect flat black voids
 */

import React, { memo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { useDevicePerformance } from '../../hooks/useDevicePerformance';

export interface SpaceEnvironmentProps {
  /** Overall environment reflection strength. Defaults to 0.55. */
  intensity?: number;
  /** Optional explicit cubemap resolution override; otherwise adapts to GPU tier. */
  resolution?: number;
}

export const SpaceEnvironment: React.FC<SpaceEnvironmentProps> = memo(function SpaceEnvironment({
  intensity = 0.55,
  resolution,
}) {
  const { qualityProfile } = useDevicePerformance();
  const resolvedResolution = resolution ?? qualityProfile.environmentResolution;

  if (resolvedResolution <= 0) {
    return null;
  }

  return (
    <Environment resolution={resolvedResolution} frames={1} environmentIntensity={intensity}>
      {/* Deep-space ambient starlight shell so dark metals retain subtle depth */}
      <color attach="background" args={['#060d1c']} />

      {/* Solar photosphere core — sharp high-energy specular pinpoint */}
      <Lightformer
        form="circle"
        intensity={5.2}
        color="#fffaf0"
        position={[12, 7.5, 10]}
        scale={3.6}
        target={[0, 0, 0]}
      />

      {/* Solar corona halo — smooth specular falloff around gold mirrors & chrome */}
      <Lightformer
        form="ring"
        intensity={1.65}
        color="#fde68a"
        position={[11.5, 7.2, 9.6]}
        scale={8.5}
        target={[0, 0, 0]}
      />

      {/* Broad sunlit Earth cloud-top & ocean albedo bounce from nadir */}
      <Lightformer
        form="rect"
        intensity={1.35}
        color="#7dd3fc"
        position={[-6, -9, 5]}
        scale={[22, 12, 1]}
        target={[0, 0, 0]}
      />
      <Lightformer
        form="rect"
        intensity={0.85}
        color="#e0f2fe"
        position={[5, -8.5, 4]}
        scale={[16, 8, 1]}
        target={[0, 0, 0]}
      />

      {/* Warm orbital twilight terminator ribbon across side speculars */}
      <Lightformer
        form="rect"
        intensity={0.55}
        color="#fed7aa"
        position={[13, -1.5, -3]}
        scale={[14, 3.2, 1]}
        target={[0, 0, 0]}
      />

      {/* Cool aerospace studio softbox fill opposite the Sun */}
      <Lightformer
        form="rect"
        intensity={0.62}
        color="#93c5fd"
        position={[-13, 4, -5]}
        scale={[16, 8, 1]}
        target={[0, 0, 0]}
      />

      {/* Deep-space azure zenith rim ring for crisp dark-side silhouette separation */}
      <Lightformer
        form="ring"
        intensity={0.58}
        color="#60a5fa"
        position={[0, 11, -10]}
        scale={18}
        target={[0, 0, 0]}
      />

      {/* Aft starlight counter-rim */}
      <Lightformer
        form="rect"
        intensity={0.38}
        color="#bae6fd"
        position={[4, 2, -14]}
        scale={[14, 5, 1]}
        target={[0, 0, 0]}
      />
    </Environment>
  );
});

export default SpaceEnvironment;
