import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls';
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { modules, type Module } from './colony';

function Structure({ name }: { name: Module }) {
  const color = modules[name].color;
  if (name === 'Solar')
    return (
      <group>
        <mesh position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.06, 0.09, 0.65, 8]} />
          <meshStandardMaterial color="#cbcac9" />
        </mesh>
        <group position={[0, 0.76, 0]} rotation={[0.38, 0, 0]}>
          <mesh>
            <boxGeometry args={[1.45, 0.08, 1.16]} />
            <meshStandardMaterial color="#dedacc" />
          </mesh>
          {Array.from({ length: 12 }, (_, i) => (
            <mesh key={i} position={[((i % 4) - 1.5) * 0.35, 0.055, (Math.floor(i / 4) - 1) * 0.37]}>
              <boxGeometry args={[0.32, 0.04, 0.34]} />
              <meshStandardMaterial color="#1d4471" metalness={0.46} roughness={0.24} />
            </mesh>
          ))}
        </group>
      </group>
    );
  const dome = name === 'Farm' || name === 'Habitat' || name === 'Shield';
  return (
    <group>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.76, 0.85, 0.33, 12]} />
        <meshStandardMaterial color="#524746" />
      </mesh>
      {dome ? (
        <group position={[0, 0.33, 0]}>
          <mesh>
            <sphereGeometry args={[0.75, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={color} />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[0.778, 1]} />
            <meshStandardMaterial color="#696061" wireframe />
          </mesh>
          <mesh position={[0, 0.17, 0.68]}>
            <boxGeometry args={[0.39, 0.49, 0.25]} />
            <meshStandardMaterial color="#535464" />
          </mesh>
          <mesh position={[0, 0.25, 0.818]}>
            <boxGeometry args={[0.25, 0.09, 0.03]} />
            <meshBasicMaterial color="#83def1" />
          </mesh>
        </group>
      ) : (
        [-0.36, 0.36].map((x) => (
          <group key={x} position={[x, 0.71, 0]}>
            <mesh>
              <cylinderGeometry args={[0.31, 0.31, 1, 12]} />
              <meshStandardMaterial color={color} />
            </mesh>
            <mesh position={[0, 0.51, 0]}>
              <sphereGeometry args={[0.306, 12, 8]} />
              <meshStandardMaterial color="#e5e1d3" />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.32, 0.32, 0.17, 12]} />
              <meshStandardMaterial color="#48383b" />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
}

function ContextGuard({ lost }: { lost: () => void }) {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [canvas, lost]);
  return null;
}

export default function ColonyScene({
  sites,
  selected,
  select,
  lost,
  dpr,
}: {
  sites: (Module | null)[];
  selected: number;
  select: (i: number) => void;
  lost: () => void;
  dpr: number;
}) {
  // This WebGL layer mirrors the interactive, keyboard-accessible HTML site grid.
  return (
    <div className="bx-scene" aria-hidden="true">
      <Canvas frameloop="demand" camera={{ position: [9, 10, 11], fov: 42 }} dpr={[1, dpr]}>
        <ContextGuard lost={lost} />
        <color attach="background" args={['#d19172']} />
        <fog attach="fog" args={['#df987b', 17, 44]} />
        <hemisphereLight args={['#fff0da', '#9a4e40', 1.7]} />
        <directionalLight position={[6, 7, 2]} intensity={2.2} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.055, 0]}>
          <planeGeometry args={[100, 100]} />
          <meshStandardMaterial color="#ae5237" />
        </mesh>
        {Array.from({ length: 46 }, (_, i) => (
          <mesh
            key={i}
            position={[Math.sin(i * 3.2) * (9 + (i % 6)), -0.35, Math.cos(i * 3.2) * (9 + (i % 6))]}
            scale={[1.2, (i % 4) * 0.43 + 0.4, 1]}
          >
            <dodecahedronGeometry args={[1 + (i % 3) * 0.45, 0]} />
            <meshStandardMaterial flatShading color="#91472f" />
          </mesh>
        ))}
        {sites.map((name, i) => (
          <group
            aria-hidden="true"
            key={i}
            position={[((i % 5) - 2) * 2, 0, (Math.floor(i / 5) - 2) * 2]}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta < 5) select(i);
            }}
          >
            <mesh>
              <boxGeometry args={[1.93, 0.1, 1.93]} />
              <meshStandardMaterial color={selected === i ? '#ffbf71' : name ? '#95553d' : '#bd6545'} />
            </mesh>
            {name && (
              <>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.12, 0.055, -0.08]} scale={[1, 0.83, 1]}>
                  <circleGeometry args={[0.88, 22]} />
                  <meshBasicMaterial transparent opacity={0.32} color="#411c13" />
                </mesh>
                <Structure name={name} />
              </>
            )}
          </group>
        ))}
        <OrbitControls enablePan={false} minDistance={6} maxDistance={25} maxPolarAngle={Math.PI * 0.46} />
      </Canvas>
    </div>
  );
}
