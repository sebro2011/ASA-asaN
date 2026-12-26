/**
 * 3D view of a Reality-Fork run (COSMORA V3, 11.5).
 *
 * Draws only `sceneFrame()` output, which is engine data. Bodies are placed at
 * the engine's sample positions; trails are the engine's own samples. Sphere
 * sizes are symbolic (not to scale), and the caption says so.
 *
 * Keyboard and screen-reader alternatives (11.11): the 3D canvas responds only
 * to pointer drag, so visible buttons rotate and reset the camera, and a text
 * table gives the same body positions. The table is also shown without WebGL.
 * With reduced motion the camera does not auto-rotate and there is no camera
 * tween. The page keeps its 2D plot in both cases.
 */
import { Suspense, useState, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Spherical,
  SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { bodyNameKey } from './bodyNames';
import { useDevicePerformance } from '../../hooks/useDevicePerformance';
import ErrorBoundary from '../../ui/ErrorBoundary';
import { sceneFrame, type SceneFrame } from '../../lib/realityFork/scene';
import type { RunResult } from '../../lib/realityFork/nbody';

const BODY_COLOURS: Record<string, string> = {
  sun: '#facc15',
  mercury: '#a8a29e',
  venus: '#fbbf24',
  earth: '#38bdf8',
  mars: '#f87171',
  jupiter: '#fb923c',
};

/** Symbolic display radius in scene units (1 unit = 1 AU). Not physical. */
const DISPLAY_RADIUS: Record<string, number> = { sun: 0.12, jupiter: 0.09 };
const DEFAULT_DISPLAY_RADIUS = 0.05;

/** Imperative handle the buttons use. Null until the Canvas has mounted. */
export interface OrbitKeyboard {
  rotate: (dTheta: number, dPhi: number) => void;
  reset: () => void;
}

const ROTATE_STEP = 0.2; // radians per button press (about 11 degrees)
const DEFAULT_CAMERA = new Vector3(0, -7, 5);
const POLAR_LIMIT = 0.15;

// Small illustrative maps for bodies without a bundled survey texture.
function orbitalMap(id: string) {
  const width = 256, height = 128;
  const data = new Uint8Array(width * height * 4);
  const noise = new ImprovedNoise();
  for (let j = 0; j < height; j++) {
    const lat = Math.PI * (j / (height - 1) - 0.5);
    const y = Math.sin(lat);
    for (let i = 0; i < width; i++) {
      const lon = Math.PI * 2 * i / width;
      const x = Math.cos(lat) * Math.cos(lon);
      const z = Math.cos(lat) * Math.sin(lon);
      const n = noise.noise(x * 6, y * 6, z * 6);
      const fine = noise.noise(x * 54, y * 54, z * 54);
      const band = Math.sin(31 * y + n + fine * 0.26) + 0.3 * Math.sin(92 * y + n * 3);
      const t = 0.5 + 0.32 * band + 0.14 * n;
      const offset = (j * width + i) * 4;
      if (id === 'sun') {
        data.set([255, 213 + 32 * fine, 132 + 55 * fine, 255], offset);
      } else if (id === 'mercury') {
        const grey = Math.round(144 + n * 52 + fine * 32);
        data.set([grey + 6, grey, grey - 6, 255], offset);
      } else if (id === 'venus') {
        data.set([235 + 14 * t, 192 + 38 * t, 130 + 61 * t, 255], offset);
      } else {
        data.set([166 + 76 * t, 104 + 116 * t, 67 + 134 * t, 255], offset);
      }
    }
  }
  const map = new DataTexture(data, width, height);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function BodySurface({ id }: { id: string }) {
  const [map, setMap] = useState<Texture | null>(null);
  useEffect(() => {
    const path = id === 'earth' ? '/textures/earth/earth-day-1024.webp'
      : id === 'mars' ? '/textures/mars.jpg' : null;
    let active = true;
    const texture = path ? new TextureLoader().load(path, loaded => {
      if (active) setMap(loaded);
    }) : orbitalMap(id);
    texture.colorSpace = SRGBColorSpace;
    if (!path) setMap(texture);
    return () => {
      active = false;
      texture.dispose();
    };
  }, [id]);
  const color = map ? '#ffffff' : BODY_COLOURS[id] ?? '#e5e7eb';
  return id === 'sun'
    ? <meshBasicMaterial map={map} color={color} toneMapped={false} />
    : <meshStandardMaterial map={map} color={color} roughness={id === 'earth' ? 0.63 : 0.93} />;
}

function Scene({
  frame,
  reducedMotion,
  bridge,
}: {
  frame: SceneFrame;
  reducedMotion: boolean;
  bridge: MutableRefObject<OrbitKeyboard | null>;
}) {
  const controlsRef = useRef<{ target: Vector3; update: () => void } | null>(null);
  const { camera, invalidate } = useThree();

  useEffect(() => {
    bridge.current = {
      rotate(dTheta, dPhi) {
        const controls = controlsRef.current;
        if (!controls) return;
        const offset = new Vector3().subVectors(camera.position, controls.target);
        const spherical = new Spherical().setFromVector3(offset);
        spherical.theta += dTheta;
        spherical.phi = Math.min(Math.max(spherical.phi + dPhi, POLAR_LIMIT), Math.PI - POLAR_LIMIT);
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        camera.lookAt(controls.target);
        controls.update();
        invalidate();
      },
      reset() {
        const controls = controlsRef.current;
        if (!controls) return;
        controls.target.set(0, 0, 0);
        camera.position.copy(DEFAULT_CAMERA);
        camera.lookAt(controls.target);
        controls.update();
        invalidate();
      },
    };
    return () => {
      bridge.current = null;
    };
  }, [bridge, camera, invalidate]);

  // Trails are built once per frame from engine samples; bodies are placed at the cursor.
  const trailLines = useMemo(
    () =>
      frame.trails
        .filter((t) => t.id !== 'sun')
        .map((t) => ({
          id: t.id,
          positions: new Float32Array(t.points_AU.flatMap((p) => [p[0], p[1], p[2]])),
          colour: BODY_COLOURS[t.id] ?? '#e5e7eb',
        })),
    [frame],
  );
  return (
    <>
      <ambientLight intensity={0.6} />
      <pointLight position={frame.bodies.find(body => body.id === 'sun')?.position_AU ?? [0, 0, 0]} intensity={3.2} decay={0} />
      {frame.bodies.map((b) => (
        <mesh key={b.id} position={b.position_AU} rotation={[Math.PI / 2, 0, 0]} scale={[1, b.id === 'jupiter' ? 0.935 : 1, 1]}>
          <sphereGeometry args={[DISPLAY_RADIUS[b.id] ?? DEFAULT_DISPLAY_RADIUS, 24, 16]} />
          <BodySurface id={b.id} />
        </mesh>
      ))}
      {trailLines.map((line) => (
        <line key={`trail-${line.id}`}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[line.positions, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color={line.colour} transparent opacity={0.55} />
        </line>
      ))}
      <OrbitControls
        ref={controlsRef as never}
        enablePan={false}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.4}
        makeDefault
      />
    </>
  );
}

const ROTATE_BUTTONS: Array<{ labelKey: string; dTheta: number; dPhi: number }> = [
  { labelKey: 'rl3DRotateLeft', dTheta: -ROTATE_STEP, dPhi: 0 },
  { labelKey: 'rl3DRotateRight', dTheta: ROTATE_STEP, dPhi: 0 },
  { labelKey: 'rl3DRotateUp', dTheta: 0, dPhi: -ROTATE_STEP },
  { labelKey: 'rl3DRotateDown', dTheta: 0, dPhi: ROTATE_STEP },
];

/** Same positions as the canvas, as text. Available with or without WebGL. */
function PositionTable({ frame }: { frame: SceneFrame }) {
  const { t } = useTranslation();
  const bodyLabel = (id: string) =>
    (bodyNameKey(id) ? t(bodyNameKey(id)!) : id.charAt(0).toUpperCase() + id.slice(1));
  const day = frame.time_days.toFixed(2);
  return (
    <details className="mt-2 text-[12px] text-ws-text-2">
      <summary className="cursor-pointer select-none text-ws-text-2 underline-offset-2 hover:underline">
        {t('rl3DTableSummary', { day })}
      </summary>
      <table className="mt-2 w-full border-collapse text-left font-mono text-[11.5px]">
        <caption className="sr-only">{t('rl3DTableCaption', { day })}</caption>
        <thead>
          <tr className="border-b border-ws-line">
            <th scope="col" className="py-1 pr-3 font-medium">{t('rlTableBody')}</th>
            <th scope="col" className="py-1 pr-3 font-medium">x (AU)</th>
            <th scope="col" className="py-1 pr-3 font-medium">y (AU)</th>
            <th scope="col" className="py-1 font-medium">z (AU)</th>
          </tr>
        </thead>
        <tbody>
          {frame.bodies.map((b) => (
            <tr key={b.id} className="border-b border-ws-line/50">
              <th scope="row" className="py-1 pr-3 font-normal">{bodyLabel(b.id)}</th>
              <td className="py-1 pr-3">{b.position_AU[0].toFixed(4)}</td>
              <td className="py-1 pr-3">{b.position_AU[1].toFixed(4)}</td>
              <td className="py-1">{b.position_AU[2].toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export default function RealityScene3D({ run, cursor }: { run: RunResult; cursor: number }) {
  const { t } = useTranslation();
  const { supportsWebGL } = useDevicePerformance();
  const reducedMotion = useReducedMotion() ?? false;
  const frame = useMemo(() => sceneFrame(run, Math.min(Math.max(0, cursor), run.positions_m.length - 1)), [run, cursor]);
  const bridge = useRef<OrbitKeyboard | null>(null);

  if (!supportsWebGL) {
    return (
      <div className="mt-4">
        <p role="status" className="rounded-md border border-dashed border-ws-text-3/30 p-4 text-center text-[12px] text-ws-text-3">
          {t('rl3DNeedsWebGL')}
        </p>
        <PositionTable frame={frame} />
      </div>
    );
  }

  return (
    <figure className="mt-3">
      <div role="group" aria-label={t('rl3DControlsAria')} className="mb-2 flex flex-wrap gap-2">
        {ROTATE_BUTTONS.map((b) => (
          <button
            key={b.labelKey}
            type="button"
            className="nova-btn nova-btn--ghost text-[12px]"
            onClick={() => bridge.current?.rotate(b.dTheta, b.dPhi)}
          >
            {t(b.labelKey)}
          </button>
        ))}
        <button type="button" className="nova-btn nova-btn--ghost text-[12px]" onClick={() => bridge.current?.reset()}>
          {t('rl3DResetView')}
        </button>
      </div>
      <div className="h-[360px] w-full overflow-hidden rounded-md border border-ws-text-3/20 bg-black/40">
        <Suspense fallback={<p className="p-4 text-[12px] text-ws-text-3">{t('rlLoading3D')}</p>}>
          <ErrorBoundary
            name="RealityScene3DCanvas"
            fallback={
              <p role="status" className="flex h-full items-center justify-center p-4 text-center text-[12px] text-ws-text-3">
                {t('rl3DSceneFailed')}
              </p>
            }
          >
            <Canvas
            camera={{ position: [0, -7, 5], fov: 45, near: 0.01, far: 200 }}
            dpr={[1, 1.5]}
            frameloop={reducedMotion ? 'demand' : 'always'}
            aria-label={t('rl3DAria', { day: frame.time_days.toFixed(2) })}
            role="img"
          >
            <Scene frame={frame} reducedMotion={reducedMotion} bridge={bridge} />
            </Canvas>
          </ErrorBoundary>
        </Suspense>
      </div>
      <figcaption className="mt-1 text-center text-[11px] leading-relaxed text-ws-text-3">
        {t('rl3DCaption', { day: frame.time_days.toFixed(2), sample: frame.sampleIndex + 1 })}
        {reducedMotion ? ` ${t('rl3DReducedMotion')}` : ''}
      </figcaption>
      <PositionTable frame={frame} />
    </figure>
  );
}
