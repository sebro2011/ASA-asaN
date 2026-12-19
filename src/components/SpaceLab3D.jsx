'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback, Suspense, memo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  Float,
  AdaptiveDpr,
  AdaptiveEvents,
  PerformanceMonitor,
} from '@react-three/drei';
import DynamicStarfield from './DynamicStarfield.jsx';
import { FallbackPlanet, ModelErrorBoundary } from './FallbackPlanet.jsx';
import SpaceEnvironment from '../three/lighting/SpaceEnvironment';
import CinematicPostprocessing from '../three/postprocessing/CinematicPostprocessing';
import { useDevicePerformance } from '../hooks/useDevicePerformance';
import {
  getLabSceneConfig,
  JWST_HONEYCOMB_OFFSETS,
  LAB_SUN_POSITION,
} from '../three/labConfig';
import { createCameraTweenController } from '../three/cameraTween';
import AdaptiveFpsMonitor from '../three/AdaptiveFpsMonitor';
import WebGLContextRecovery from '../three/WebGLContextRecovery';
import ErrorBoundary from '../ui/ErrorBoundary';
import LightweightEarthFallback from './LightweightEarthFallback';
import {
  createFallbackPlanetaryTexture,
  createLunarRegolithTextures,
} from '../three/textures/proceduralTextures';
import {
  createManagedShaderMaterial,
  createUniforms,
  EARTH_VERTEX_GLSL,
  PLANET_ATMOSPHERE_FRAGMENT_GLSL,
} from '../three/shaders';
import * as THREE from 'three';
import { motion } from 'framer-motion';
import {
  RotateCcw,
  Play,
  Pause,
  Sun,
  Sparkles,
  Gauge,
  Layers,
  Radio,
  ShieldCheck,
  Zap,
  Activity,
} from 'lucide-react';

const LAB_SUN_DIR = new THREE.Vector3(...LAB_SUN_POSITION).normalize();

const SPACE_TARGETS = [
  {
    id: 'mars',
    type: 'planet',
    name: {
      en: 'Mars (The Red Planet)',
      si: 'අඟහරු (රතු ග්‍රහලෝකය)',
      ta: 'செவ்வாய் (சிவப்பு கிரகம்)',
    },
    subtitle: {
      en: 'Olympus Mons • Valles Marineris • Perseverance Active',
      si: 'ඔලිම්පස් මොන්ස් • වැලෙස් මැරිනරිස් • පර්සෙවරන්ස් රෝවරය',
      ta: 'ஒலிம்பஸ் மோன்ஸ் • வாலஸ் மரினரிஸ் • பெர்சவரன்ஸ் பணி',
    },
    cameraPosition: [0, 3, 9.5],
    glowColor: '#ea580c',
    telemetry: {
      velocity: '24.07 km/s',
      distance: '1.524 AU (227.9M km)',
      surfacePressure: '610 Pa (0.088 psi)',
      temperature: '-63°C (-81°F)',
      gravity: '3.721 m/s² (0.38g)',
      atmosphere: '95.3% CO₂, 2.6% N₂',
      status: 'Relay Active • Mars 2020 Online',
    },
  },
  {
    id: 'moon',
    type: 'lunar',
    name: {
      en: 'Moon (Lunar Surface)',
      si: 'චන්ද්‍රයා (සඳ මතුපිට)',
      ta: 'சந்திரன் (நிலவு மேற்பரப்பு)',
    },
    subtitle: {
      en: 'Mare Tranquillitatis • Shackleton Crater • Hard Vacuum',
      si: 'මාරේ ට්‍රැන්ක්විලිටාටිස් • ෂැකල්ටන් ආවාටය • පරම රික්තය',
      ta: 'மேர் டிரான்குவிலிதாடிஸ் • ஷேக்லட்டன் பள்ளம் • முழு வெற்றிடம்',
    },
    cameraPosition: [0, 2.5, 8],
    glowColor: '#cbd5e1',
    telemetry: {
      velocity: '1.022 km/s (Mean Velocity)',
      distance: '384,400 km from Earth',
      surfacePressure: '3 × 10⁻¹⁰ Pa (Vacuum)',
      temperature: 'Day: +120°C | Night: -130°C',
      gravity: '1.62 m/s² (0.166g)',
      atmosphere: 'Zero Scattering (High Contrast)',
      status: 'Tidally Locked • Artemis Target',
    },
  },
  {
    id: 'jwst',
    type: 'spacecraft',
    name: {
      en: 'James Webb Space Telescope (JWST)',
      si: 'ජේම්ස් වෙබ් අභ්‍යවකාශ දුරේක්ෂය',
      ta: 'ஜேம்ஸ் வெப் விண்வெளி தொலைநோக்கி',
    },
    subtitle: {
      en: 'Sun-Earth L2 Lagrange Point • 18 Be-Au Mirrors',
      si: 'සූර්ය-පෘථිවි L2 ලග්‍රාන්ජ් ලක්ෂ්‍යය • 18 රන් මිරර් ඛණ්ඩ',
      ta: 'சூரியன்-பூமி L2 லாக்ராஞ்ச் புள்ளி • 18 தங்க கண்ணாடிகள்',
    },
    cameraPosition: [5.5, 3.8, 8.5],
    glowColor: '#f59e0b',
    telemetry: {
      velocity: '0.20 km/s (Halo Orbit)',
      distance: '1.5M km from Earth (L2)',
      surfacePressure: 'Deep Space Hard Vacuum',
      temperature: 'Cold Side: -233°C (40K)',
      gravity: 'Microgravity Environment',
      atmosphere: 'Infrared Deep Field Vacuum',
      status: '18 Hex Mirrors Phase-Aligned',
    },
  },
];

// ====================================================
// Hook-Safe Local Texture Loader with GPU Disposal
// ====================================================
function useSafeTexture(url, fallbackTexture, anisotropy = 4) {
  const { gl } = useThree();
  const [loadedTexture, setLoadedTexture] = useState(null);

  useEffect(() => {
    if (!url) return undefined;
    let isMounted = true;
    let ownedTexture = null;
    const loader = new THREE.TextureLoader();

    loader.load(
      url,
      (tex) => {
        if (!isMounted) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(anisotropy, gl.capabilities.getMaxAnisotropy());
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        ownedTexture = tex;
        setLoadedTexture(tex);
      },
      undefined,
      () => {
        // Retain deterministic procedural fallback texture
      }
    );

    return () => {
      isMounted = false;
      if (ownedTexture) {
        ownedTexture.dispose();
      }
    };
  }, [url, anisotropy, gl]);

  return loadedTexture || fallbackTexture;
}

// ====================================================
// 1. MARS MODEL (Local NASA Map + Relief + Sun-Aware Dust Limb)
// ====================================================
const MarsModel = memo(function MarsModel({
  autoRotate,
  atmosphereHaze,
  wireframe,
  sphereSegments,
  atmosphereSegments,
  anisotropy,
  sunIntensity,
  enableShadows,
  reducedMotion,
}) {
  const marsRef = useRef(null);
  const fallbackTex = useMemo(() => createFallbackPlanetaryTexture('mars'), []);
  const marsMap = useSafeTexture('/textures/mars.jpg', fallbackTex, anisotropy);

  const atmosphereMaterial = useMemo(
    () =>
      createManagedShaderMaterial({
        vertexShader: EARTH_VERTEX_GLSL,
        fragmentShader: PLANET_ATMOSPHERE_FRAGMENT_GLSL,
        uniforms: createUniforms({
          uSunDirection: LAB_SUN_DIR,
          uDayColor: new THREE.Color('#e0733b'),
          uHorizonColor: new THREE.Color('#ffb584'),
          uNightColor: new THREE.Color('#2a120a'),
          uIntensity: 0.92,
          uFalloff: 2.35,
        }),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      }),
    []
  );

  useEffect(() => {
    atmosphereMaterial.uniforms.uIntensity.value = Math.min(1.4, 0.52 + sunIntensity * 0.18);
  }, [atmosphereMaterial, sunIntensity]);

  useEffect(() => {
    return () => {
      if (fallbackTex) fallbackTex.dispose();
      atmosphereMaterial.dispose();
    };
  }, [fallbackTex, atmosphereMaterial]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !autoRotate || !marsRef.current) return;
    marsRef.current.rotation.y += Math.min(rawDelta, 0.1) * 0.08;
  });

  return (
    <group ref={marsRef}>
      <mesh castShadow={enableShadows} receiveShadow={enableShadows}>
        <sphereGeometry args={[2.7, sphereSegments, sphereSegments]} />
        <meshStandardMaterial
          map={marsMap}
          bumpMap={marsMap}
          bumpScale={0.022}
          roughness={0.86}
          metalness={0}
          wireframe={wireframe}
        />
      </mesh>

      {/* Physically smooth sun-aware Martian CO2 dust limb (respects Dust Haze toggle) */}
      {atmosphereHaze && !wireframe && (
        <mesh scale={1.095} material={atmosphereMaterial}>
          <sphereGeometry args={[2.7, atmosphereSegments, atmosphereSegments]} />
        </mesh>
      )}
    </group>
  );
});

// ====================================================
// 2. MOON MODEL (Real NASA/USGS Map + Cratered Regolith Fallback)
// ====================================================
const MoonModel = memo(function MoonModel({
  autoRotate,
  wireframe,
  sphereSegments,
  anisotropy,
  enableShadows,
  reducedMotion,
}) {
  const { gl } = useThree();
  const moonRef = useRef(null);
  const lunarTextures = useMemo(() => createLunarRegolithTextures(), []);
  const moonMap = useSafeTexture('/textures/moon.jpg', lunarTextures.albedoMap, anisotropy);

  useEffect(() => {
    const maxAniso = Math.min(anisotropy, gl.capabilities.getMaxAnisotropy());
    if (lunarTextures.albedoMap) lunarTextures.albedoMap.anisotropy = maxAniso;
    if (lunarTextures.bumpMap) lunarTextures.bumpMap.anisotropy = maxAniso;
  }, [lunarTextures, anisotropy, gl]);

  useEffect(() => {
    return () => {
      lunarTextures.dispose();
    };
  }, [lunarTextures]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !autoRotate || !moonRef.current) return;
    moonRef.current.rotation.y += Math.min(rawDelta, 0.1) * 0.065;
  });

  return (
    <group rotation={[0.04, 0, 0.116]}>
      <group ref={moonRef} rotation={[0, -1.5, 0]}>
        <mesh castShadow={enableShadows} receiveShadow={enableShadows}>
          <sphereGeometry args={[2.4, sphereSegments, sphereSegments]} />
          <meshStandardMaterial
            map={moonMap}
            bumpMap={moonMap === lunarTextures.albedoMap ? lunarTextures.bumpMap : moonMap}
            bumpScale={0.032}
            color="#f4f6fa"
            roughness={0.94}
            metalness={0}
            wireframe={wireframe}
          />
        </mesh>
      </group>
    </group>
  );
});

function buildSpaceLabSunshieldGeometry(halfWidth = 3.25, fwdLen = 4.85, aftLen = 4.35, sag = 0.15) {
  const segU = 12;
  const segV = 12;
  const cols = segU + 1;
  const positions = [];
  const indices = [];
  for (let j = 0; j <= segV; j += 1) {
    const t = -1 + (2 * j) / segV;
    const spanScale = 1 - Math.abs(t) * 0.94;
    for (let i = 0; i <= segU; i += 1) {
      const s = -1 + (2 * i) / segU;
      const u = s * spanScale;
      const x = u * halfWidth;
      const z = t >= 0 ? t * fwdLen : t * aftLen;
      const r2 = u * u + t * t;
      const y = sag * (r2 * 0.82 - 0.32 * Math.cos(u * Math.PI * 0.5));
      positions.push(x, y, z);
    }
  }
  for (let j = 0; j < segV; j += 1) {
    for (let i = 0; i < segU; i += 1) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = a + cols;
      indices.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function LabStrut({ from, to, radius = 0.036, material }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { position: [mid.x, mid.y, mid.z], quaternion: quat, length: len };
  }, [from, to]);

  return (
    <mesh position={position} quaternion={quaternion} material={material}>
      <cylinderGeometry args={[radius, radius, length, 10]} />
    </mesh>
  );
}

// ====================================================
// 3. JWST MODEL (Aerospace 18-Segment Beveled Gold Mirrors + Curved Sunshield)
// ====================================================
const JWSTModel = memo(function JWSTModel({
  autoRotate,
  wireframe,
  enableShadows,
  reducedMotion,
}) {
  const groupRef = useRef(null);
  const elapsedRef = useRef(0);

  const shared = useMemo(() => {
    const hexCellGeo = new THREE.CylinderGeometry(0.435, 0.445, 0.07, 6);
    const hexRimGeo = new THREE.CylinderGeometry(0.415, 0.428, 0.036, 6);
    const mirrorGeo = new THREE.CylinderGeometry(0.398, 0.412, 0.022, 6);
    const shieldGeo = buildSpaceLabSunshieldGeometry(3.25, 4.85, 4.35, 0.15);

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#ffd78a',
      metalness: 0.98,
      roughness: 0.07,
      clearcoat: 0.95,
      wireframe,
    });
    const kaptonGoldMat = new THREE.MeshStandardMaterial({
      color: '#d89228',
      metalness: 0.9,
      roughness: 0.26,
      wireframe,
    });
    const kaptonTopMat = new THREE.MeshPhysicalMaterial({
      color: '#e2eaf4',
      metalness: 0.93,
      roughness: 0.15,
      side: THREE.DoubleSide,
      wireframe,
    });
    const kaptonLowerMat = new THREE.MeshPhysicalMaterial({
      color: '#c58ad2',
      metalness: 0.86,
      roughness: 0.22,
      side: THREE.DoubleSide,
      wireframe,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#1e242d',
      metalness: 0.65,
      roughness: 0.34,
      wireframe,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#7c8796',
      metalness: 0.84,
      roughness: 0.3,
      wireframe,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: '#102a6b',
      metalness: 0.78,
      roughness: 0.18,
      wireframe,
    });

    return {
      hexCellGeo,
      hexRimGeo,
      mirrorGeo,
      shieldGeo,
      goldMat,
      kaptonGoldMat,
      kaptonTopMat,
      kaptonLowerMat,
      carbonMat,
      titaniumMat,
      solarMat,
    };
  }, [wireframe]);

  useEffect(() => {
    return () => {
      shared.hexCellGeo.dispose();
      shared.hexRimGeo.dispose();
      shared.mirrorGeo.dispose();
      shared.shieldGeo.dispose();
      shared.goldMat.dispose();
      shared.kaptonGoldMat.dispose();
      shared.kaptonTopMat.dispose();
      shared.kaptonLowerMat.dispose();
      shared.carbonMat.dispose();
      shared.titaniumMat.dispose();
      shared.solarMat.dispose();
    };
  }, [shared]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !groupRef.current) return;
    const delta = Math.min(rawDelta, 0.1);
    elapsedRef.current += delta;
    const elapsed = elapsedRef.current;
    groupRef.current.position.y = Math.sin(elapsed * 0.8) * 0.08;
    groupRef.current.rotation.z = Math.sin(elapsed * 0.5) * 0.018;
    if (autoRotate) {
      groupRef.current.rotation.y += delta * 0.14;
    }
  });

  return (
    <group ref={groupRef} scale={0.86}>
      {/* 5-Layer Catenary-Curved Diamond Kapton Sunshield */}
      <group position={[0, -1.42, 0.1]}>
        {[-0.34, -0.17, 0, 0.17, 0.34].map((yOffset, i) => {
          const layerScale = 1 - i * 0.025;
          return (
            <mesh
              key={i}
              position={[0, yOffset, 0]}
              scale={[layerScale, 1, layerScale]}
              geometry={shared.shieldGeo}
              material={i >= 3 ? shared.kaptonTopMat : shared.kaptonLowerMat}
              castShadow={enableShadows}
              receiveShadow={enableShadows}
            />
          );
        })}
        {[-1, 1].map((side) => (
          <LabStrut key={side} from={[side * 0.35, -0.05, 0]} to={[side * 3.22, 0.05, 0]} radius={0.045} material={shared.titaniumMat} />
        ))}
      </group>

      {/* Authentic 18 Hexagonal Beveled Gold-Beryllium Mirrors around Central AOS Baffle */}
      <group position={[0, 0.82, 0.42]}>
        {JWST_HONEYCOMB_OFFSETS.map(([mx, my], index) => (
          <group key={index} position={[mx * 0.79, my * 0.79, 0]}>
            <mesh position={[0, 0, -0.045]} rotation={[Math.PI / 2, 0, Math.PI / 6]} geometry={shared.hexCellGeo} material={shared.carbonMat} />
            <mesh position={[0, 0, 0.008]} rotation={[Math.PI / 2, 0, Math.PI / 6]} geometry={shared.hexRimGeo} material={shared.kaptonGoldMat} />
            <mesh position={[0, 0, 0.032]} rotation={[Math.PI / 2, 0, Math.PI / 6]} geometry={shared.mirrorGeo} material={shared.goldMat} castShadow={enableShadows} />
          </group>
        ))}
        <mesh position={[0, 0, -0.14]} rotation={[Math.PI / 2, 0, Math.PI / 6]} material={shared.carbonMat}>
          <cylinderGeometry args={[1.92, 1.92, 0.14, 6]} />
        </mesh>
        <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, Math.PI / 6]} material={shared.carbonMat}>
          <cylinderGeometry args={[0.24, 0.37, 0.62, 6]} />
        </mesh>
        {/* Secondary Mirror Drum & Precision 4-Strut Tripod */}
        <group position={[0, 0, 2.25]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={shared.carbonMat}>
            <cylinderGeometry args={[0.36, 0.39, 0.22, 24]} />
          </mesh>
          <mesh position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]} material={shared.goldMat}>
            <cylinderGeometry args={[0.31, 0.31, 0.06, 24]} />
          </mesh>
        </group>
        <LabStrut from={[-1.06, 1.36, -0.02]} to={[-0.09, 0.22, 2.24]} radius={0.036} material={shared.carbonMat} />
        <LabStrut from={[1.06, 1.36, -0.02]} to={[0.09, 0.22, 2.24]} radius={0.036} material={shared.carbonMat} />
        <LabStrut from={[-0.22, -1.46, -0.02]} to={[0, -0.25, 2.24]} radius={0.04} material={shared.carbonMat} />
        <LabStrut from={[0.22, -1.46, -0.02]} to={[0, -0.25, 2.24]} radius={0.04} material={shared.carbonMat} />
      </group>

      {/* ISIM Instrument Enclosure, Spacecraft Bus & Solar Array Tail */}
      <mesh position={[0, 0.78, -0.62]} material={shared.carbonMat} castShadow={enableShadows}>
        <boxGeometry args={[1.85, 1.75, 1.18]} />
      </mesh>
      <mesh position={[0, -2.08, -0.18]} material={shared.kaptonGoldMat}>
        <boxGeometry args={[1.48, 0.72, 1.56]} />
      </mesh>
      <mesh position={[0, -2.18, -2.35]} rotation={[-0.08, 0, 0]} material={shared.solarMat}>
        <boxGeometry args={[0.62, 0.04, 2.75]} />
      </mesh>
    </group>
  );
});

// ====================================================
// 4. GSAP Camera Transition with Owned Tween Lifecycle
// ====================================================
function CameraGSAPController({ target, controlsRef, reducedMotion, resetHandlerRef }) {
  const { camera, invalidate } = useThree();
  const controllerRef = useRef(null);

  useEffect(() => {
    const controller = createCameraTweenController(invalidate);
    controllerRef.current = controller;
    return () => {
      controller.killOwned();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [invalidate]);

  // Expose demand-safe camera reset without triggering React re-renders
  useEffect(() => {
    if (!resetHandlerRef) return undefined;
    resetHandlerRef.current = () => {
      if (!target || !controllerRef.current) return;
      controllerRef.current.animateTo(camera.position, controlsRef.current, target.cameraPosition, {
        duration: reducedMotion ? 0.01 : 1.15,
        ease: 'power2.out',
        onUpdate: () => invalidate(),
      });
    };
    return () => {
      resetHandlerRef.current = null;
    };
  }, [target, camera, controlsRef, reducedMotion, resetHandlerRef, invalidate]);

  useEffect(() => {
    if (!target || !controllerRef.current) return undefined;
    controllerRef.current.animateTo(camera.position, controlsRef.current, target.cameraPosition, {
      duration: reducedMotion ? 0.01 : 1.35,
      ease: 'power3.inOut',
      onUpdate: () => invalidate(),
    });
    return () => {
      controllerRef.current?.killOwned();
    };
  }, [target, camera, controlsRef, reducedMotion, invalidate]);

  return null;
}

// ====================================================
// 5. Main SpaceLab3D Component
// ====================================================
function SpaceLab3D({ lang = 'en' }) {
  const { supportsWebGL, qualityProfile, gpuTier, setUserMode } = useDevicePerformance();
  const labConfig = useMemo(() => getLabSceneConfig(qualityProfile), [qualityProfile]);

  const [selectedTargetId, setSelectedTargetId] = useState('mars');
  const [autoRotate, setAutoRotate] = useState(true);
  const [atmosphereHaze, setAtmosphereHaze] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [sunIntensity, setSunIntensity] = useState(2.4);
  const [bloomEnabled, setBloomEnabled] = useState(() => labConfig.enablePostprocessingByDefault);
  const [bloomUserOverridden, setBloomUserOverridden] = useState(false);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [fpsStatus, setFpsStatus] = useState(`60 FPS (${gpuTier.toUpperCase()})`);
  const [activeDpr, setActiveDpr] = useState(labConfig.maxDpr);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  const controlsRef = useRef(null);
  const containerRef = useRef(null);
  const cleanupCanvasRef = useRef(null);
  const resetCameraHandlerRef = useRef(null);
  const [isInView, setIsInView] = useState(true);

  // Keep defaults aligned when GPU tier resolves, unless user manually toggled Bloom.
  useEffect(() => {
    setActiveDpr(labConfig.maxDpr);
    setFpsStatus(`60 FPS (${gpuTier.toUpperCase()})`);
    if (!bloomUserOverridden) {
      setBloomEnabled(labConfig.enablePostprocessingByDefault);
    }
  }, [labConfig, gpuTier, bloomUserOverridden]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Pause 3D animation loop when tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Pause 3D animation loop when scrolled out of viewport
  useEffect(() => {
    if (!containerRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      cleanupCanvasRef.current?.();
      cleanupCanvasRef.current = null;
    };
  }, []);

  const currentTarget =
    SPACE_TARGETS.find((t) => t.id === selectedTargetId) || SPACE_TARGETS[0];

  const handleResetCamera = useCallback(() => {
    resetCameraHandlerRef.current?.();
  }, []);

  const handleToggleBloom = useCallback(() => {
    setBloomUserOverridden(true);
    setBloomEnabled((prev) => !prev);
  }, []);

  const canMeasureCanvas = typeof ResizeObserver !== 'undefined';

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[720px] sm:h-[800px] rounded-3xl overflow-hidden cosmora-viewer border border-cyan-500/30 bg-abyss shadow-2xl flex flex-col justify-between selection:bg-cyan-500/30"
    >
      {/* 3D WebGL Canvas */}
      <div className="absolute inset-0 z-0">
        {!canMeasureCanvas || contextLost || !supportsWebGL ? (
          <WebGLContextRecovery
            reason={contextLost ? 'context-lost' : 'unavailable'}
            onRestore={contextLost ? () => setContextLost(false) : undefined}
            onEnableEco={() => setUserMode('optimized')}
          />
        ) : (
            <ErrorBoundary
              fallback={
                <div className="absolute inset-0 flex items-center justify-center bg-abyss p-6">
                  <LightweightEarthFallback lang={lang} hardwareReason="3d-error" cores={0} memoryGB={0} onLaunchFull3D={() => setUserMode('optimized')} />
                </div>
              }
            >
              <Canvas
            frameloop={!isInView || !tabVisible ? 'never' : autoRotate && !reducedMotion ? 'always' : 'demand'}
            dpr={[1, activeDpr]}
            shadows={labConfig.enableShadows}
            camera={{ position: [0, 3, 9.5], fov: 45 }}
            gl={{
              powerPreference: 'high-performance',
              antialias: labConfig.antialias,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.12,
            }}
            onCreated={({ gl }) => {
              cleanupCanvasRef.current?.();
              const dom = gl.domElement;
              const onLost = (e) => {
                e.preventDefault();
                setContextLost(true);
              };
              const onRestored = () => setContextLost(false);
              dom.addEventListener('webglcontextlost', onLost, false);
              dom.addEventListener('webglcontextrestored', onRestored, false);
              cleanupCanvasRef.current = () => {
                dom.removeEventListener('webglcontextlost', onLost, false);
                dom.removeEventListener('webglcontextrestored', onRestored, false);
              };
            }}
          >
            {/* Dynamically adjusts DPR & steps down bloom if real frame rate drops */}
            <PerformanceMonitor
              onIncline={() => {
                setActiveDpr(labConfig.maxDpr);
                setFpsStatus(`60 FPS (${gpuTier.toUpperCase()})`);
              }}
              onDecline={() => {
                setActiveDpr(1.0);
                setBloomEnabled(false);
                setFpsStatus('Adaptive Eco');
              }}
            />
            <AdaptiveFpsMonitor
              initialTier={gpuTier}
              enabled={isInView && tabVisible && autoRotate && !reducedMotion}
              onAdjust={(snap) => {
                setActiveDpr(snap.budget.maxDpr);
                if (!snap.budget.allowPostprocessing) {
                  setBloomEnabled(false);
                }
                setFpsStatus(`${Math.round(snap.rollingFps)} FPS (${snap.tier.toUpperCase()})`);
              }}
            />

            <AdaptiveDpr pixelated />
            <AdaptiveEvents />

            <CameraGSAPController
              target={currentTarget}
              controlsRef={controlsRef}
              reducedMotion={reducedMotion}
              resetHandlerRef={resetCameraHandlerRef}
            />

            {/* Physically calibrated Space Lighting */}
            <ambientLight intensity={selectedTargetId === 'moon' ? 0.06 : 0.16} />

            <directionalLight
              position={LAB_SUN_POSITION}
              intensity={sunIntensity}
              color="#fffaf0"
              castShadow={labConfig.enableShadows}
              shadow-mapSize-width={labConfig.shadowMapSize || 1024}
              shadow-mapSize-height={labConfig.shadowMapSize || 1024}
            />

            <pointLight position={[-14, -10, -12]} intensity={0.24} color="#38bdf8" />

            {/* Local procedural IBL environment lighting (zero external HDRI fetches) */}
            <SpaceEnvironment
              intensity={selectedTargetId === 'jwst' ? 0.65 : 0.28}
              resolution={labConfig.environmentResolution}
            />

            {/* Tier-Adaptive Starfield */}
            <DynamicStarfield
              count={labConfig.starCount}
              minRadius={85}
              maxRadius={360}
              driftSpeed={0.005}
              reducedMotion={reducedMotion}
            />

            {/* Active Celestial Model with 3D Fallback Planet Error Boundary */}
            <ModelErrorBoundary
              resetKey={selectedTargetId}
              fallback={<FallbackPlanet radius={2.4} color="#0ea5e9" wireframe={true} reducedMotion={reducedMotion} />}
            >
              <Suspense fallback={<FallbackPlanet radius={2.4} color="#0ea5e9" wireframe={true} reducedMotion={reducedMotion} />}>
                <Float
                  speed={reducedMotion ? 0 : currentTarget.type === 'spacecraft' ? 1.1 : 0.2}
                  rotationIntensity={reducedMotion ? 0 : 0.08}
                  floatIntensity={reducedMotion ? 0 : 0.12}
                >
                  {selectedTargetId === 'mars' ? (
                    <MarsModel
                      autoRotate={autoRotate}
                      atmosphereHaze={atmosphereHaze}
                      wireframe={wireframe}
                      sphereSegments={labConfig.sphereSegments}
                      atmosphereSegments={labConfig.atmosphereSegments}
                      anisotropy={labConfig.anisotropy}
                      sunIntensity={sunIntensity}
                      enableShadows={labConfig.enableShadows}
                      reducedMotion={reducedMotion}
                    />
                  ) : selectedTargetId === 'moon' ? (
                    <MoonModel
                      autoRotate={autoRotate}
                      wireframe={wireframe}
                      sphereSegments={labConfig.sphereSegments}
                      anisotropy={labConfig.anisotropy}
                      enableShadows={labConfig.enableShadows}
                      reducedMotion={reducedMotion}
                    />
                  ) : (
                    <JWSTModel
                      autoRotate={autoRotate}
                      wireframe={wireframe}
                      enableShadows={labConfig.enableShadows}
                      reducedMotion={reducedMotion}
                    />
                  )}
                </Float>
              </Suspense>
            </ModelErrorBoundary>

            <OrbitControls
              ref={controlsRef}
              enableDamping
              dampingFactor={0.05}
              minDistance={3.5}
              maxDistance={32}
            />

            {/* Tier-Adaptive Post-Processing (multisampling=0 across every GPU tier) */}
            <CinematicPostprocessing
              enabled={bloomEnabled}
              bloomIntensity={labConfig.bloomIntensity}
              luminanceThreshold={labConfig.bloomLuminanceThreshold}
              vignetteDarkness={0.52}
            />
              </Canvas>
            </ErrorBoundary>
        )}
      </div>

      {/* Top Header & Target Switcher */}
      <div className="relative z-10 p-4 sm:p-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 pointer-events-none">
        <div className="pointer-events-auto apple-liquid-glass rounded-[14px] p-3 shadow-xl flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-[10px] flex items-center justify-center shadow-lg transition-colors"
            style={{
              backgroundColor: `${currentTarget.glowColor}25`,
              borderColor: `${currentTarget.glowColor}50`,
            }}
          >
            <Radio className="w-5 h-5 animate-pulse text-cyan-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-xs sm:text-sm font-bold text-white tracking-wider">
                {currentTarget.name[lang] || currentTarget.name.en}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-signal border border-emerald-500/40 flex items-center gap-1">
                <Activity className="w-3 h-3 text-signal" />
                {fpsStatus}
              </span>
            </div>
            <p className="text-[11px] text-ink-3 font-mono">
              {currentTarget.subtitle[lang] || currentTarget.subtitle.en}
            </p>
          </div>
        </div>

        {/* Mars, Moon, JWST Selector Pill */}
        <div className="pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-[14px] apple-liquid-glass shadow-2xl overflow-x-auto">
          {SPACE_TARGETS.map((target) => {
            const isSelected = selectedTargetId === target.id;
            return (
              <button
                type="button"
                key={target.id}
                onClick={() => setSelectedTargetId(target.id)}
                className={`relative px-4 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors select-none z-10 ${
                  isSelected ? 'text-cyan-200 font-bold' : 'text-ink-3 hover:text-ink'
                }`}
              >
                {isSelected && (
                  <motion.div
                    layoutId="spacelab-opt-pill"
                    className="absolute inset-0 rounded-[10px] bg-gradient-to-r from-cyan-600 via-sky-600 to-blue-600 shadow-md shadow-cyan-500/40 border border-cyan-400/50 -z-10"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  />
                )}
                <span>{target.name[lang] || target.name.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Area: Telemetry HUD & Controls */}
      <div className="relative z-10 p-4 sm:p-6 flex flex-col lg:flex-row items-end justify-between gap-4 pointer-events-none">
        <div className="pointer-events-auto w-full lg:max-w-md apple-liquid-glass rounded-[14px] p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-cyan-400" />
              <span className="font-mono text-xs font-bold text-white uppercase tracking-wider">
                {lang === 'si'
                  ? 'කක්ෂීය සහ පාරිසරික දත්ත'
                  : lang === 'ta'
                  ? 'சுற்றுப்பாதை மற்றும் சுற்றுச்சூழல் தரவு'
                  : 'Orbital & Environmental HUD'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHudExpanded(!hudExpanded)}
              className="text-[11px] text-cyan-400 hover:text-cyan-300 font-mono font-medium"
            >
              {hudExpanded ? 'Hide' : 'Show'}
            </button>
          </div>

          {hudExpanded && (
            <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
              <div className="p-2.5 rounded-[10px] apple-liquid-glass">
                <span className="text-[10px] text-ink-3 block mb-0.5">
                  {lang === 'si' ? 'කක්ෂීය ප්‍රවේගය' : lang === 'ta' ? 'சுற்றுப்பாதை வேகம்' : 'Orbital Velocity'}
                </span>
                <span className="text-cyan-300 font-bold">{currentTarget.telemetry.velocity}</span>
              </div>

              <div className="p-2.5 rounded-[10px] apple-liquid-glass">
                <span className="text-[10px] text-ink-3 block mb-0.5">
                  {lang === 'si' ? 'දුරස්ථභාවය' : lang === 'ta' ? 'தொலைவு' : 'Distance'}
                </span>
                <span className="text-cyan-300 font-bold">{currentTarget.telemetry.distance}</span>
              </div>

              <div className="p-2.5 rounded-[10px] apple-liquid-glass">
                <span className="text-[10px] text-ink-3 block mb-0.5">
                  {lang === 'si' ? 'පෘෂ්ඨීය පීඩනය' : lang === 'ta' ? 'மேற்பரப்பு அழுத்தம்' : 'Pressure / Vacuum'}
                </span>
                <span className="text-signal font-bold">{currentTarget.telemetry.surfacePressure}</span>
              </div>

              <div className="p-2.5 rounded-[10px] apple-liquid-glass">
                <span className="text-[10px] text-ink-3 block mb-0.5">
                  {lang === 'si' ? 'තාප තත්ත්වය' : lang === 'ta' ? 'வெப்பநிலை' : 'Thermal Profile'}
                </span>
                <span className="text-amber-300 font-bold">{currentTarget.telemetry.temperature}</span>
              </div>

              <div className="col-span-2 p-2.5 rounded-[10px] apple-liquid-glass">
                <span className="text-[10px] text-ink-3 block mb-0.5">
                  {lang === 'si' ? 'වායුගෝලය / පරිසරය' : lang === 'ta' ? 'வளிமண்டலம்' : 'Environment & Medium'}
                </span>
                <span className="text-sky-300 font-medium">{currentTarget.telemetry.atmosphere}</span>
              </div>
            </div>
          )}

          <div className="text-[11px] font-mono text-ink-3 flex items-center justify-between pt-1">
            <span>
              Status: <strong className="text-cyan-400">{currentTarget.telemetry.status}</strong>
            </span>
            <span className="text-signal flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> DSN Link Active
            </span>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 p-2 rounded-[14px] apple-liquid-glass shadow-2xl">
          <button
            type="button"
            onClick={() => setAutoRotate(!autoRotate)}
            className={`p-2.5 rounded-[10px] text-xs font-semibold flex items-center gap-1.5 transition ${
              autoRotate ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30' : 'bg-surface-2/70 text-ink-2 hover:text-ink'
            }`}
            title="Toggle Auto Rotation"
          >
            {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span className="hidden sm:inline">
              {autoRotate
                ? lang === 'si'
                  ? 'නවත්වන්න'
                  : lang === 'ta'
                  ? 'நிறுத்து'
                  : 'Pause'
                : lang === 'si'
                ? 'භ්‍රමණය'
                : lang === 'ta'
                ? 'சுழற்று'
                : 'Rotate'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleResetCamera}
            className="p-2.5 rounded-[10px] bg-surface-2/70 hover:bg-slate-700/80 text-ink-2 hover:text-ink text-xs font-semibold flex items-center gap-1.5 transition"
            title="Reset Camera View"
          >
            <RotateCcw className="w-4 h-4 text-cyan-400" />
            <span>{lang === 'si' ? 'මුල් දසුන' : lang === 'ta' ? 'மீட்டமை' : 'Reset View'}</span>
          </button>

          <button
            type="button"
            onClick={() => setWireframe(!wireframe)}
            className={`p-2.5 rounded-[10px] text-xs font-semibold flex items-center gap-1.5 transition ${
              wireframe ? 'bg-indigo-600 text-white' : 'bg-surface-2/70 text-ink-2 hover:text-ink'
            }`}
            title="Show 3D Wireframe Grid"
          >
            <Layers className="w-4 h-4 text-indigo-300" />
            <span>{lang === 'si' ? '3D දැල' : lang === 'ta' ? '3D வலை' : '3D Grid'}</span>
          </button>

          {selectedTargetId === 'mars' && (
            <button
              type="button"
              onClick={() => setAtmosphereHaze(!atmosphereHaze)}
              className={`p-2.5 rounded-[10px] text-xs font-semibold flex items-center gap-1.5 transition ${
                atmosphereHaze ? 'bg-orange-600 text-white' : 'bg-surface-2/70 text-ink-2'
              }`}
              title="Toggle Mars Dust Atmosphere"
            >
              <Sparkles className="w-4 h-4 text-orange-200" />
              <span>{lang === 'si' ? 'වායුගෝලය' : lang === 'ta' ? 'வளிமண்டலம்' : 'Atmosphere'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleBloom}
            className={`p-2.5 rounded-[10px] text-xs font-semibold flex items-center gap-1.5 transition ${
              bloomEnabled ? 'bg-amber-600 text-white' : 'bg-surface-2/70 text-ink-2'
            }`}
            title="Toggle Sunlight Glow"
          >
            <Zap className="w-4 h-4 text-amber-200" />
            <span>{lang === 'si' ? 'ආලෝක දීප්තිය' : lang === 'ta' ? 'ஒளிர்வு' : 'Light Glow'}</span>
          </button>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-abyss/70 border border-line">
            <Sun className="w-3.5 h-3.5 text-caution" />
            <span className="text-[11px] text-ink-2">
              {lang === 'si' ? 'හිරු එළිය' : lang === 'ta' ? 'சூரிய ஒளி' : 'Sunlight'}
            </span>
            <input
              type="range"
              min="0.5"
              max="4.0"
              step="0.2"
              value={sunIntensity}
              onChange={(e) => setSunIntensity(parseFloat(e.target.value))}
              aria-label="Sunlight intensity"
              className="w-16 sm:w-20 accent-cyan-400 h-1 cursor-pointer"
              title={`Sunlight Intensity: ${sunIntensity}x`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(SpaceLab3D);
