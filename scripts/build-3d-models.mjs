/**
 * build-3d-models.mjs — High-detail aerospace PBR 3D asset generator.
 *
 * Builds five NASA-accurate, physically shaded 3D spacecraft models offline and
 * exports paired assets loaded by `SpacecraftViewer` (useGLTF) and
 * `ArModelViewer` (@google/model-viewer / Android Scene Viewer / iOS Quick Look):
 *
 *   public/models/<id>.glb   — WebGL & Android Scene Viewer
 *   public/models/<id>.usdz  — iOS Quick Look AR
 *
 * Engineering & performance architecture:
 *  - Pure indexed/merged PBR geometry (zero KHR_draco WASM CDN fetches, zero external
 *    textures) so strict CSP (`script-src 'self'`) and offline PWA work anywhere.
 *  - Geometries sharing a material are merged via `mergeGeometries` so hundreds of
 *    aerospace sub-components (lattice trusses, wheel cleats, RCS nozzles, beveled
 *    hex mirrors, solar cell grids, catenary sunshield layers) pack into < 1.5 MB
 *    total across all 5 GLBs.
 *  - Normalised to a ~4.2-unit bounding sphere centred at the origin.
 *
 * Run:  node scripts/build-3d-models.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.();
      });
    }
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'public', 'models');
fs.mkdirSync(OUT_DIR, { recursive: true });

/* ------------------------------------------------------ Aerospace Materials */

const mat = (name, color, metalness, roughness, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({
    name,
    color,
    metalness,
    roughness,
    ...extra,
  });
  return m;
};

const M = {
  // Structural metals & thermal foils
  chromeSilver: mat('ChromeMylar', 0xdce4ee, 0.92, 0.16),
  brushedAlum: mat('BrushedAluminum', 0xb8c4d2, 0.84, 0.28),
  trussMetal: mat('TrussAlloy', 0x9aa7b6, 0.86, 0.32),
  titanium: mat('Titanium', 0x6c7684, 0.82, 0.34),
  carbonFiber: mat('CarbonComposite', 0x1e242d, 0.12, 0.36),
  matteBlack: mat('OpticalBaffleBlack', 0x0b0e14, 0.25, 0.72),

  // Spacecraft hulls, beta cloth & thermal protection
  betaWhite: mat('BetaClothWhite', 0xedece6, 0.02, 0.76),
  hullWarmGrey: mat('HullModuleGrey', 0xd3dbe3, 0.32, 0.44),
  russianTan: mat('RussianSegment', 0xc9c2b4, 0.28, 0.54),
  radiatorWhite: mat('ThermalRadiator', 0xf8fafc, 0.22, 0.28),
  heatShield: mat('AblativeAvcoat', 0x2c221e, 0.34, 0.68),

  // Optics, mirrors, Kapton & solar cells
  mirrorGold: mat('BerylliumGold', 0xffd78a, 0.98, 0.08),
  kaptonGold: mat('KaptonFoilGold', 0xd89228, 0.9, 0.28),
  kaptonAmber: mat('KaptonCopperBack', 0xb86824, 0.86, 0.3),
  sunshieldRose: mat('SiliconKaptonSun', 0xc58ad2, 0.84, 0.24),
  sunshieldMid: mat('KaptonMidLayer', 0xd6cde0, 0.88, 0.2),
  sunshieldSilver: mat('VdaSilverShield', 0xe2eaf4, 0.93, 0.16),
  solarCell: mat('PhotovoltaicBlue', 0x172846, 0.38, 0.24),
  solarGrid: mat('SolarBusbarSilver', 0xcbd5e1, 0.88, 0.24),
  opticGlass: mat('CameraOpticLens', 0x091a2e, 0.94, 0.06),

  // Propulsion & accent hardware
  nozzleNiobium: mat('EngineBellNiobium', 0x3a3538, 0.88, 0.3),
  copperBell: mat('CopperAlloy', 0xb86236, 0.88, 0.28),
  redAccent: mat('HardwareAccentRed', 0xb8332a, 0.45, 0.42),
};

/* ----------------------------------------------------- Geometry Assembler */

class PartBuilder {
  constructor(name) {
    this.name = name;
    this.buckets = new Map();
  }

  add(geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    let g = geometry.clone();
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    matrix.compose(new THREE.Vector3(x, y, z), quat, new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') {
        g.deleteAttribute(key);
      }
    }
    if (!g.index) {
      g = mergeVertices(g, 1e-4);
    }
    if (!this.buckets.has(material)) this.buckets.set(material, []);
    this.buckets.get(material).push(g);
  }

  /** Connects point A -> point B with a cylinder of radius r. */
  addStrut(a, b, radius, material, radialSegments = 8) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const dir = end.clone().sub(start);
    const len = dir.length();
    if (len < 1e-5) return;
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const g = new THREE.CylinderGeometry(radius, radius, len, radialSegments, 1);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const matrix = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(matrix);
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    }
    if (!this.buckets.has(material)) this.buckets.set(material, []);
    this.buckets.get(material).push(g);
  }

  buildGroup() {
    const group = new THREE.Group();
    group.name = this.name;
    for (const [material, list] of this.buckets.entries()) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, material);
      m.name = `${this.name}_${material.name}`;
      group.add(m);
    }
    return group;
  }
}

/** Builds a smooth-shaded curved catenary diamond membrane (for JWST sunshield). */
function createCurvedSunshieldLayer(halfWidth, fwdLen, aftLen, thickness = 0.012, sag = 0.085) {
  const segU = 10;
  const segV = 10;
  const cols = segU + 1;
  const positions = [];
  const indices = [];

  const kitePoint = (s, t, yOff) => {
    const spanScale = 1 - Math.abs(t) * 0.94;
    const u = s * spanScale;
    const v = t;
    const x = u * halfWidth;
    const z = v >= 0 ? -v * fwdLen : -v * aftLen;
    const r2 = u * u + v * v;
    const y = yOff + sag * (r2 * 0.85 - 0.35 * Math.cos(u * Math.PI * 0.5));
    return [x, y, z];
  };

  // Top sheet (smooth vertex normals) + Bottom sheet (smooth downward normals)
  const buildSheet = (yOff, flip) => {
    const startIdx = positions.length / 3;
    const sheetPos = [];
    const sheetIdx = [];
    for (let j = 0; j <= segV; j += 1) {
      const t = -1 + (2 * j) / segV;
      for (let i = 0; i <= segU; i += 1) {
        const s = -1 + (2 * i) / segU;
        const p = kitePoint(s, t, yOff);
        sheetPos.push(p[0], p[1], p[2]);
      }
    }
    for (let j = 0; j < segV; j += 1) {
      for (let i = 0; i < segU; i += 1) {
        const a = j * cols + i;
        const b = a + 1;
        const c = a + cols + 1;
        const d = a + cols;
        if (!flip) {
          sheetIdx.push(a, b, c, a, c, d);
        } else {
          sheetIdx.push(a, c, b, a, d, c);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(sheetPos, 3));
    g.setIndex(sheetIdx);
    g.computeVertexNormals();
    return { g, startIdx };
  };

  const top = buildSheet(thickness * 0.5, false).g;
  const bot = buildSheet(-thickness * 0.5, true).g;
  return mergeGeometries([top, bot], false);
}

/* ================================================================ 1. ISS */

function buildISS() {
  const b = new PartBuilder('ISS');

  // 1. Integrated Open-Lattice Truss Structure (X from -5.2 to +5.2)
  const trussHalf = 5.15;
  const trussW = 0.24;
  const railOffsets = [
    [0, trussW * 0.5, trussW * 0.5],
    [0, trussW * 0.5, -trussW * 0.5],
    [0, -trussW * 0.5, trussW * 0.5],
    [0, -trussW * 0.5, -trussW * 0.5],
  ];
  for (const [, ry, rz] of railOffsets) {
    b.add(new THREE.BoxGeometry(trussHalf * 2, 0.028, 0.028), M.trussMetal, 0, ry, rz);
  }
  const bays = 24;
  for (let i = 0; i <= bays; i += 1) {
    const x = -trussHalf + (i / bays) * trussHalf * 2;
    b.add(new THREE.BoxGeometry(0.022, trussW, 0.022), M.trussMetal, x, 0, trussW * 0.5);
    b.add(new THREE.BoxGeometry(0.022, trussW, 0.022), M.trussMetal, x, 0, -trussW * 0.5);
    b.add(new THREE.BoxGeometry(0.022, 0.022, trussW), M.trussMetal, x, trussW * 0.5, 0);
    b.add(new THREE.BoxGeometry(0.022, 0.022, trussW), M.trussMetal, x, -trussW * 0.5, 0);
    if (i < bays) {
      const nx = -trussHalf + ((i + 1) / bays) * trussHalf * 2;
      const flip = i % 2 === 0 ? 1 : -1;
      b.addStrut([x, -flip * trussW * 0.5, trussW * 0.5], [nx, flip * trussW * 0.5, trussW * 0.5], 0.011, M.trussMetal, 6);
      b.addStrut([x, flip * trussW * 0.5, -trussW * 0.5], [nx, -flip * trussW * 0.5, -trussW * 0.5], 0.011, M.trussMetal, 6);
    }
  }

  // Solar Alpha Rotary Joints (SARJ) & S0 central saddle
  for (const sx of [-2.85, 2.85]) {
    b.add(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 18), M.titanium, sx, 0, 0, 0, 0, Math.PI / 2);
    b.add(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 18), M.kaptonGold, sx, 0, 0, 0, 0, Math.PI / 2);
  }
  b.add(new THREE.BoxGeometry(1.5, 0.3, 0.34), M.brushedAlum, 0, 0.04, 0);

  // 2. 8 High-Aspect Twin-Blanket Solar Array Wings (SAW) + 6 Angled iROSA Overlays
  const wingStations = [-4.75, -3.55, 3.55, 4.75];
  for (const wx of wingStations) {
    // Beta gimbal electronics canister
    b.add(new THREE.BoxGeometry(0.32, 0.34, 0.28), M.hullWarmGrey, wx, 0, 0);
    for (const dirZ of [-1, 1]) {
      const mastLen = 3.25;
      const centerZ = dirZ * (0.26 + mastLen * 0.5);
      // Central deployment mast
      b.add(new THREE.CylinderGeometry(0.022, 0.022, mastLen, 8), M.trussMetal, wx, 0, centerZ, Math.PI / 2, 0, 0);
      // Base blanket stowage boxes
      b.add(new THREE.BoxGeometry(0.86, 0.07, 0.11), M.titanium, wx, 0, dirZ * 0.24);

      // Twin slender solar blankets (port & starboard of mast) with copper/blue faces & silver grid lines
      for (const sideX of [-0.24, 0.24]) {
        b.add(new THREE.BoxGeometry(0.38, 0.014, mastLen - 0.12), M.solarCell, wx + sideX, 0.006, centerZ);
        b.add(new THREE.BoxGeometry(0.38, 0.01, mastLen - 0.12), M.kaptonAmber, wx + sideX, -0.006, centerZ);
        // Transverse silver cell-bay dividers
        for (let s = -3; s <= 3; s += 1) {
          b.add(
            new THREE.BoxGeometry(0.385, 0.024, 0.016),
            M.solarGrid,
            wx + sideX,
            0,
            centerZ + s * 0.42
          );
        }
      }

      // Tip spreader bar
      b.add(new THREE.BoxGeometry(0.88, 0.04, 0.05), M.solarGrid, wx, 0, dirZ * (0.24 + mastLen));

      // Modern canted iROSA Roll-Out Solar Array overlay on inner pairs & starboard outer
      if (Math.abs(wx) < 4.0 || wx > 0) {
        const irosaLen = 1.95;
        const irosaZ = dirZ * (0.34 + irosaLen * 0.5);
        b.add(
          new THREE.BoxGeometry(0.46, 0.014, irosaLen),
          M.solarCell,
          wx,
          0.14,
          irosaZ,
          dirZ * -0.08,
          0,
          0.14
        );
        b.add(
          new THREE.BoxGeometry(0.48, 0.02, irosaLen),
          M.solarGrid,
          wx,
          0.135,
          irosaZ,
          dirZ * -0.08,
          0,
          0.14,
          1.02,
          0.5,
          1.0
        );
      }
    }
  }

  // 3. Accordion-Pleated White Thermal Rejection Radiators (EATCS on S1/P1 + PVR on S4/P4)
  for (const rx of [-1.65, 1.65]) {
    for (let p = -1; p <= 1; p += 1) {
      b.add(
        new THREE.BoxGeometry(0.32, 0.018, 1.55),
        M.radiatorWhite,
        rx + p * 0.36,
        -0.12,
        -0.98,
        0.12,
        0,
        p * 0.06
      );
    }
  }
  for (const prx of [-3.95, 3.95]) {
    b.add(new THREE.BoxGeometry(0.52, 0.018, 1.05), M.radiatorWhite, prx, -0.24, -0.62, 0.25, 0, 0);
  }

  // 4. Pressurised Module Stack along Z (aft -Z Russian Segment -> forward +Z US/Partner Segment)
  const addRibbedModule = (x, y, z, radius, len, matBody, axis = 'z', ribs = 4) => {
    const rx = axis === 'z' ? Math.PI / 2 : 0;
    const rz = axis === 'x' ? Math.PI / 2 : 0;
    b.add(new THREE.CylinderGeometry(radius, radius, len, 22), matBody, x, y, z, rx, 0, rz);
    // Conical end bulkheads + Whipple circumferential rings
    for (let r = 0; r <= ribs; r += 1) {
      const offset = -len * 0.46 + (r / ribs) * len * 0.92;
      const px = axis === 'x' ? x + offset : x;
      const py = axis === 'y' ? y + offset : y;
      const pz = axis === 'z' ? z + offset : z;
      b.add(new THREE.CylinderGeometry(radius * 1.035, radius * 1.035, 0.028, 22), M.brushedAlum, px, py, pz, rx, 0, rz);
    }
  };

  // Destiny US Lab + Unity Node 1 + Harmony Node 2
  addRibbedModule(0, -0.28, 0.45, 0.26, 1.18, M.betaWhite, 'z', 4); // Destiny
  addRibbedModule(0, -0.28, -0.38, 0.25, 0.58, M.hullWarmGrey, 'z', 2); // Unity Node 1
  addRibbedModule(0, -0.28, 1.28, 0.26, 0.68, M.betaWhite, 'z', 3); // Harmony Node 2

  // Columbus (ESA Starboard Lab, +X) & Kibo JEM (JAXA Port Lab, -X, with Exposed Facility porch!)
  addRibbedModule(0.68, -0.28, 1.28, 0.23, 0.78, M.hullWarmGrey, 'x', 3); // Columbus
  addRibbedModule(-0.82, -0.28, 1.28, 0.27, 1.08, M.betaWhite, 'x', 4); // Kibo PM
  addRibbedModule(-0.72, 0.08, 1.28, 0.21, 0.46, M.betaWhite, 'y', 2); // Kibo ELM-PS top logistics module
  // Kibo Exposed Facility ("porch") + payload boxes
  b.add(new THREE.BoxGeometry(0.58, 0.09, 0.44), M.trussMetal, -1.62, -0.32, 1.28);
  b.add(new THREE.BoxGeometry(0.16, 0.14, 0.16), M.kaptonGold, -1.55, -0.21, 1.18);
  b.add(new THREE.BoxGeometry(0.18, 0.13, 0.15), M.betaWhite, -1.72, -0.21, 1.38);

  // Tranquility Node 3 + Nadir 7-Window Cupola Dome + Quest Airlock
  addRibbedModule(-0.62, -0.28, -0.38, 0.24, 0.66, M.betaWhite, 'x', 3);
  b.add(new THREE.CylinderGeometry(0.15, 0.2, 0.12, 14), M.titanium, -0.62, -0.56, -0.38);
  b.add(new THREE.SphereGeometry(0.15, 14, 10), M.opticGlass, -0.62, -0.62, -0.38, 0, 0, 0, 1, 0.45, 1);
  addRibbedModule(0.56, -0.28, -0.38, 0.18, 0.54, M.betaWhite, 'x', 2); // Quest Airlock

  // Russian Orbital Segment: Zarya FGB + Zvezda Service Module + Nauka + Aft Progress + Twin Russian Solar Wings
  addRibbedModule(0, -0.26, -1.18, 0.24, 1.05, M.russianTan, 'z', 4); // Zarya
  addRibbedModule(0, -0.26, -2.18, 0.25, 0.92, M.russianTan, 'z', 3); // Zvezda main
  b.add(new THREE.CylinderGeometry(0.18, 0.24, 0.36, 18), M.russianTan, 0, -0.26, -1.62, Math.PI / 2, 0, 0);
  // Zvezda twin solar wings
  for (const dirX of [-1, 1]) {
    b.add(new THREE.BoxGeometry(1.18, 0.016, 0.32), M.solarCell, dirX * 0.84, -0.26, -2.15);
    b.add(new THREE.BoxGeometry(1.2, 0.022, 0.03), M.solarGrid, dirX * 0.84, -0.26, -2.15);
  }
  // Nauka nadir module & docked Soyuz MS capsule
  addRibbedModule(0, -0.78, -1.25, 0.2, 0.76, M.russianTan, 'y', 3);
  b.add(new THREE.SphereGeometry(0.17, 16, 12), M.matteBlack, 0, -0.72, -2.18); // Soyuz orbital module
  b.add(new THREE.CylinderGeometry(0.16, 0.18, 0.38, 16), M.matteBlack, 0, -1.02, -2.18);
  b.add(new THREE.BoxGeometry(0.86, 0.014, 0.18), M.solarCell, 0, -1.04, -2.18);

  // Forward PMA-2 + Docked SpaceX Crew Dragon Capsule & Trunk
  b.add(new THREE.CylinderGeometry(0.14, 0.2, 0.26, 16), M.matteBlack, 0, -0.28, 1.74, Math.PI / 2, 0, 0);
  b.add(new THREE.ConeGeometry(0.22, 0.42, 18), M.betaWhite, 0, -0.28, 2.02, -Math.PI / 2, 0, 0);
  b.add(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 18), M.betaWhite, 0, -0.28, 2.38, Math.PI / 2, 0, 0);
  b.add(new THREE.CylinderGeometry(0.225, 0.225, 0.18, 18), M.solarCell, 0, -0.28, 2.42, Math.PI / 2, 0, 0);

  // 5. Canadarm2 Articulated Robotic Manipulator on Destiny/S0
  b.addStrut([0.18, 0.16, 0.15], [0.78, 0.58, 0.62], 0.032, M.betaWhite, 8);
  b.add(new THREE.SphereGeometry(0.05, 10, 8), M.kaptonGold, 0.78, 0.58, 0.62);
  b.addStrut([0.78, 0.58, 0.62], [0.35, 0.24, 1.28], 0.028, M.betaWhite, 8);
  b.add(new THREE.CylinderGeometry(0.038, 0.038, 0.14, 10), M.titanium, 0.35, 0.24, 1.28);

  return b.buildGroup();
}

/* =============================================================== 2. JWST */

function buildJWST() {
  const b = new PartBuilder('JWST');

  // 1. 18 Beveled Gold-Beryllium Hexagonal Mirror Segments + Graphite Backplane
  const mirrorCenterY = 0.55;
  const mirrorZ = -0.08;
  const mirrorOffsets = [
    [-0.52, 0],
    [0.52, 0],
    [-0.26, 0.45],
    [0.26, 0.45],
    [-0.26, -0.45],
    [0.26, -0.45],
    [-1.04, 0],
    [1.04, 0],
    [-0.78, 0.45],
    [0.78, 0.45],
    [-0.78, -0.45],
    [0.78, -0.45],
    [-0.52, 0.9],
    [0, 0.9],
    [0.52, 0.9],
    [-0.52, -0.9],
    [0, -0.9],
    [0.52, -0.9],
  ];

  const hexBackGeo = new THREE.CylinderGeometry(0.292, 0.298, 0.048, 6);
  const hexGoldRimGeo = new THREE.CylinderGeometry(0.278, 0.288, 0.026, 6);
  const hexGoldFaceGeo = new THREE.CylinderGeometry(0.268, 0.278, 0.016, 6);

  for (const [mx, my] of mirrorOffsets) {
    const py = my + mirrorCenterY;
    // Graphite beryllium support cell
    b.add(hexBackGeo, M.carbonFiber, mx, py, mirrorZ + 0.03, Math.PI / 2, 0, Math.PI / 6);
    // Chamfered 24k gold optical segment with crisp gap between neighbours
    b.add(hexGoldRimGeo, M.kaptonGold, mx, py, mirrorZ - 0.004, Math.PI / 2, 0, Math.PI / 6);
    b.add(hexGoldFaceGeo, M.mirrorGold, mx, py, mirrorZ - 0.02, Math.PI / 2, 0, Math.PI / 6);
  }

  // Primary Mirror Backplane Support Truss & Wing Hinges
  b.add(new THREE.CylinderGeometry(1.24, 1.24, 0.09, 6), M.carbonFiber, 0, mirrorCenterY, mirrorZ + 0.095, Math.PI / 2, 0, Math.PI / 6);
  for (const hx of [-0.74, 0.74]) {
    b.add(new THREE.BoxGeometry(0.09, 1.45, 0.14), M.titanium, hx, mirrorCenterY, mirrorZ + 0.12);
  }

  // Central Aft Optical Subsystem (AOS) tapered black baffle snout
  b.add(new THREE.CylinderGeometry(0.16, 0.245, 0.42, 6), M.matteBlack, 0, mirrorCenterY, mirrorZ - 0.19, Math.PI / 2, 0, Math.PI / 6);
  b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.44, 12), M.opticGlass, 0, mirrorCenterY, mirrorZ - 0.195, Math.PI / 2, 0, 0);

  // 2. Secondary Mirror Drum & Precision 3-Strut Carbon-Fiber Tripod
  const secPos = [0, mirrorCenterY, -1.42];
  b.add(new THREE.CylinderGeometry(0.23, 0.25, 0.14, 20), M.carbonFiber, secPos[0], secPos[1], secPos[2] - 0.03, Math.PI / 2, 0, 0);
  b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20), M.mirrorGold, secPos[0], secPos[1], secPos[2] + 0.035, Math.PI / 2, 0, 0);
  b.add(new THREE.SphereGeometry(0.21, 16, 10), M.kaptonGold, secPos[0], secPos[1], secPos[2] - 0.09, 0, 0, 0, 1, 1, 0.42);

  // Upper twin A-frame struts + lower V-frame twin struts
  b.addStrut([-0.68, mirrorCenterY + 0.88, mirrorZ + 0.02], [secPos[0] - 0.06, secPos[1] + 0.14, secPos[2]], 0.024, M.carbonFiber, 8);
  b.addStrut([0.68, mirrorCenterY + 0.88, mirrorZ + 0.02], [secPos[0] + 0.06, secPos[1] + 0.14, secPos[2]], 0.024, M.carbonFiber, 8);
  b.addStrut([-0.14, mirrorCenterY - 0.95, mirrorZ + 0.02], [secPos[0], secPos[1] - 0.16, secPos[2]], 0.026, M.carbonFiber, 8);
  b.addStrut([0.14, mirrorCenterY - 0.95, mirrorZ + 0.02], [secPos[0], secPos[1] - 0.16, secPos[2]], 0.026, M.carbonFiber, 8);

  // 3. ISIM Cryogenic Science Instrument Module & Radiator Louvers behind mirror
  b.add(new THREE.BoxGeometry(1.18, 1.12, 0.78), M.carbonFiber, 0, mirrorCenterY - 0.04, 0.54);
  b.add(new THREE.BoxGeometry(0.86, 0.54, 0.12), M.radiatorWhite, 0, mirrorCenterY + 0.32, 0.96);
  b.add(new THREE.CylinderGeometry(0.18, 0.22, 0.68, 12), M.titanium, 0, -0.22, 0.22); // Deployable Tower Assembly (DTA)

  // 4. 5-Layer Catenary-Curved Diamond Kapton Sunshield + 6 Spreader Bars
  const shieldSpecs = [
    { y: -0.92, scale: 1.0, mat: M.sunshieldRose },
    { y: -0.82, scale: 0.975, mat: M.sunshieldRose },
    { y: -0.72, scale: 0.95, mat: M.sunshieldMid },
    { y: -0.62, scale: 0.925, mat: M.sunshieldSilver },
    { y: -0.52, scale: 0.9, mat: M.sunshieldSilver },
  ];
  for (const layer of shieldSpecs) {
    const geo = createCurvedSunshieldLayer(1.78 * layer.scale, 2.55 * layer.scale, 2.28 * layer.scale, 0.013, 0.075);
    b.add(geo, layer.mat, 0, layer.y, 0.06);
  }

  // Port, starboard, forward, and aft sunshield tensioning spreader booms & masts
  for (const side of [-1, 1]) {
    b.addStrut([side * 0.2, -0.76, 0.06], [side * 1.78, -0.72, 0.06], 0.028, M.trussMetal, 8);
    b.add(new THREE.BoxGeometry(0.05, 0.48, 0.14), M.titanium, side * 1.74, -0.72, 0.06);
  }
  // Forward & aft unitized pallet structures + spreader masts
  b.addStrut([0, -0.78, 0.06], [0, -0.72, -2.44], 0.03, M.trussMetal, 8);
  b.add(new THREE.BoxGeometry(0.26, 0.46, 0.07), M.titanium, 0, -0.72, -2.42);
  b.addStrut([0, -0.78, 0.06], [0, -0.72, 2.28], 0.03, M.trussMetal, 8);
  b.add(new THREE.BoxGeometry(0.32, 0.46, 0.07), M.titanium, 0, -0.72, 2.26);

  // Aft Momentum Trim Flap
  b.add(new THREE.BoxGeometry(0.86, 0.02, 0.48), M.kaptonGold, 0, -0.94, 2.52, 0.38, 0, 0);

  // 5. Spacecraft Bus, Deployed Solar Array Tail & Ka-Band Dish Antenna underneath sunshield
  b.add(new THREE.BoxGeometry(0.88, 0.46, 0.96), M.kaptonGold, 0, -1.22, 0.24);
  b.add(new THREE.BoxGeometry(0.92, 0.18, 0.42), M.carbonFiber, 0, -1.36, -0.1);
  // Deployed Solar Array Wing extending aft from spacecraft bus
  b.add(new THREE.BoxGeometry(0.36, 0.022, 1.65), M.solarCell, 0, -1.28, 1.52, 0.08, 0, 0);
  b.add(new THREE.BoxGeometry(0.38, 0.016, 1.67), M.solarGrid, 0, -1.29, 1.52, 0.08, 0, 0);
  // Ka-Band High-Gain Dish Antenna & Earth-pointing Star Trackers
  b.add(new THREE.SphereGeometry(0.19, 14, 10), M.betaWhite, 0.36, -1.48, 0.48, 0.5, 0, 0, 1, 0.35, 1);
  b.addStrut([0.28, -1.35, 0.42], [0.36, -1.48, 0.48], 0.018, M.titanium, 6);

  return b.buildGroup();
}

/* ======================================================= 3. PERSEVERANCE */

function buildPerseverance() {
  const b = new PartBuilder('Perseverance');

  // 1. Warm Electronics Box (WEB) Rover Chassis & Top Equipment Deck (front = -Z, rear = +Z)
  b.add(new THREE.BoxGeometry(1.36, 0.46, 1.78), M.betaWhite, 0, 0.68, 0);
  // Chamfered upper deck & gold Kapton thermal side panels
  b.add(new THREE.BoxGeometry(1.24, 0.09, 1.68), M.hullWarmGrey, 0, 0.94, 0);
  b.add(new THREE.BoxGeometry(1.39, 0.28, 1.46), M.kaptonGold, 0, 0.64, 0.04);
  // Belly Sample Caching System cover plate & front hazcam stereo housing
  b.add(new THREE.BoxGeometry(0.92, 0.08, 1.15), M.titanium, 0, 0.42, -0.08);
  b.add(new THREE.BoxGeometry(0.46, 0.14, 0.14), M.carbonFiber, 0, 0.58, -0.94);
  for (const hx of [-0.14, -0.05, 0.05, 0.14]) {
    b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 10), M.opticGlass, hx, 0.58, -1.01, Math.PI / 2, 0, 0);
  }

  // 2. 6 Spoked Cleated Aluminum Wheels + Articulated Rocker-Bogie Suspension
  const wheelPositions = [
    [-1.04, 0.34, -0.96, true],
    [1.04, 0.34, -0.96, true],
    [-1.08, 0.34, 0.04, false],
    [1.08, 0.34, 0.04, false],
    [-1.02, 0.34, 0.98, true],
    [1.02, 0.34, 0.98, true],
  ];

  for (const [wx, wy, wz, steerable] of wheelPositions) {
    const signX = Math.sign(wx);
    // Outer aluminum tire rim + recessed inner cavity + central hub motor
    b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.27, 22, 1, true), M.carbonFiber, wx, wy, wz, 0, 0, Math.PI / 2);
    b.add(new THREE.CylinderGeometry(0.325, 0.325, 0.26, 22), M.titanium, wx - signX * 0.01, wy, wz, 0, 0, Math.PI / 2);
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.29, 14), M.kaptonGold, wx, wy, wz, 0, 0, Math.PI / 2);

    // 6 Curved spokes on outer wheel face
    for (let s = 0; s < 6; s += 1) {
      const ang = (s / 6) * Math.PI * 2;
      const sy = wy + Math.cos(ang) * 0.19;
      const sz = wz + Math.sin(ang) * 0.19;
      b.add(
        new THREE.BoxGeometry(0.025, 0.21, 0.032),
        M.brushedAlum,
        wx + signX * 0.135,
        sy,
        sz,
        ang + 0.22,
        0,
        0
      );
    }

    // 12 Traction cleats/grousers around tire circumference
    for (let c = 0; c < 12; c += 1) {
      const ang = (c / 12) * Math.PI * 2;
      const cy = wy + Math.cos(ang) * 0.342;
      const cz = wz + Math.sin(ang) * 0.342;
      b.add(new THREE.BoxGeometry(0.265, 0.018, 0.022), M.brushedAlum, wx, cy, cz, ang, 0, 0);
    }

    // Vertical corner steering actuator housing on front & rear wheels
    if (steerable) {
      b.add(new THREE.CylinderGeometry(0.048, 0.048, 0.34, 10), M.carbonFiber, wx, wy + 0.36, wz);
      b.addStrut([wx, wy + 0.18, wz], [wx, wy + 0.5, wz], 0.034, M.titanium, 8);
    }
  }

  // Rocker-Bogie tubular titanium suspension linkages + top differential balance bar
  for (const side of [-1, 1]) {
    const sx = side * 0.84;
    const mainPivot = [side * 0.74, 0.78, -0.18];
    const bogiePivot = [sx, 0.64, 0.52];
    b.add(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 12), M.titanium, mainPivot[0], mainPivot[1], mainPivot[2], 0, 0, Math.PI / 2);
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), M.titanium, bogiePivot[0], bogiePivot[1], bogiePivot[2], 0, 0, Math.PI / 2);
    // Main rocker forward arm -> front steering knuckle
    b.addStrut(mainPivot, [side * 0.98, 0.82, -0.78], 0.036, M.carbonFiber, 8);
    b.addStrut([side * 0.98, 0.82, -0.78], [side * 1.04, 0.68, -0.96], 0.034, M.carbonFiber, 8);
    // Main rocker aft arm -> bogie pivot
    b.addStrut(mainPivot, bogiePivot, 0.036, M.carbonFiber, 8);
    // Bogie arms -> middle & rear wheels
    b.addStrut(bogiePivot, [side * 1.08, 0.42, 0.04], 0.032, M.carbonFiber, 8);
    b.addStrut(bogiePivot, [side * 1.02, 0.68, 0.98], 0.032, M.carbonFiber, 8);
    // Differential turnbuckle rod to top deck bar
    b.addStrut([mainPivot[0], mainPivot[1] + 0.08, mainPivot[2]], [side * 0.58, 1.04, -0.05], 0.02, M.trussMetal, 6);
  }
  b.addStrut([-0.62, 1.04, -0.05], [0.62, 1.04, -0.05], 0.026, M.carbonFiber, 8);
  b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12), M.titanium, 0, 1.02, -0.05);

  // 3. Remote Sensing Mast ("Head & Neck") — SuperCam, Mastcam-Z, Navcams & MEDA Wind Booms
  const mastX = -0.38;
  const mastZ = -0.56;
  b.add(new THREE.CylinderGeometry(0.058, 0.068, 0.96, 12), M.betaWhite, mastX, 1.42, mastZ);
  b.add(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 12), M.kaptonGold, mastX, 1.24, mastZ);
  // MEDA atmospheric wind sensor booms jutting from mast
  b.addStrut([mastX, 1.48, mastZ], [mastX - 0.28, 1.5, mastZ - 0.14], 0.018, M.betaWhite, 6);
  b.addStrut([mastX, 1.4, mastZ], [mastX + 0.12, 1.42, mastZ - 0.26], 0.018, M.betaWhite, 6);

  // Camera Head: SuperCam upper cyclops box + Mastcam-Z stereo eyes + Navcam wide bar
  b.add(new THREE.BoxGeometry(0.36, 0.22, 0.26), M.betaWhite, mastX, 2.02, mastZ);
  // SuperCam large circular laser/telescope aperture
  b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 16), M.titanium, mastX + 0.04, 2.04, mastZ - 0.13, Math.PI / 2, 0, 0);
  b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.055, 16), M.opticGlass, mastX + 0.04, 2.04, mastZ - 0.135, Math.PI / 2, 0, 0);
  // Mastcam-Z twin rectangular stereo zoom cameras below head + wide Navcam wings
  b.add(new THREE.BoxGeometry(0.56, 0.09, 0.16), M.hullWarmGrey, mastX, 1.86, mastZ - 0.02);
  for (const cx of [-0.12, 0.12]) {
    b.add(new THREE.BoxGeometry(0.09, 0.08, 0.12), M.carbonFiber, mastX + cx, 1.87, mastZ - 0.1);
    b.add(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 12), M.opticGlass, mastX + cx, 1.87, mastZ - 0.16, Math.PI / 2, 0, 0);
  }
  for (const nx of [-0.23, 0.23]) {
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10), M.opticGlass, mastX + nx, 1.86, mastZ - 0.1, Math.PI / 2, 0, 0);
  }

  // 4. Articulated 5-DOF Front Robotic Arm + Heavy Rotary Coring Turret (SHERLOC / PIXL / Drill)
  const shoulder = [0.42, 0.74, -0.88];
  const elbow = [0.68, 0.94, -1.36];
  const wrist = [0.16, 0.64, -1.64];
  b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 12), M.titanium, shoulder[0], shoulder[1], shoulder[2], 0, 0, Math.PI / 2);
  b.addStrut(shoulder, elbow, 0.048, M.betaWhite, 10);
  b.add(new THREE.SphereGeometry(0.068, 12, 10), M.kaptonGold, elbow[0], elbow[1], elbow[2]);
  b.addStrut(elbow, wrist, 0.044, M.betaWhite, 10);
  // Instrument Turret Cluster at end of arm
  b.add(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 14), M.titanium, wrist[0], wrist[1], wrist[2], Math.PI / 2, 0, 0);
  b.add(new THREE.BoxGeometry(0.16, 0.22, 0.2), M.kaptonGold, wrist[0] - 0.1, wrist[1] + 0.06, wrist[2] - 0.04);
  b.add(new THREE.CylinderGeometry(0.02, 0.028, 0.28, 10), M.brushedAlum, wrist[0], wrist[1] - 0.14, wrist[2] - 0.08, 0.35, 0, 0); // Coring drill bit

  // 5. Rear Angled Finned MMRTG Nuclear Power Source + UHF & X-Band High-Gain Antennas
  const rtgAngle = -0.68; // Angled upward toward +Z/+Y
  b.add(new THREE.CylinderGeometry(0.16, 0.17, 0.68, 16), M.betaWhite, 0, 0.92, 1.14, rtgAngle, 0, 0);
  for (let f = 0; f < 8; f += 1) {
    const a = (f / 8) * Math.PI * 2;
    const fin = new THREE.BoxGeometry(0.02, 0.58, 0.12);
    fin.translate(0, 0, 0.19);
    fin.rotateY(a);
    b.add(fin, M.radiatorWhite, 0, 0.92, 1.14, rtgAngle, 0, 0);
  }
  // Twin gold/white rear heat-rejection plates flanking MMRTG
  for (const rx of [-0.36, 0.36]) {
    b.add(new THREE.BoxGeometry(0.04, 0.44, 0.54), M.kaptonGold, rx, 0.86, 1.04, -0.25, 0, 0);
  }
  // UHF Black Cylindrical Antenna + Steerable X-Band Hexagonal High-Gain Antenna
  b.add(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 12), M.matteBlack, 0.44, 1.16, 0.56);
  b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 6), M.kaptonGold, -0.36, 1.16, 0.52, 0.35, 0.2, 0);
  b.addStrut([-0.36, 0.98, 0.52], [-0.36, 1.15, 0.52], 0.022, M.titanium, 8);

  return b.buildGroup();
}

/* ================================================================ 4. ORION */

function buildOrion() {
  const b = new PartBuilder('Orion');

  // 1. Metallic-Silver Tiled Crew Module (CM) Frustum Cone (57.5° sidewall)
  const cmProfile = [
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(0.76, -0.42),
    new THREE.Vector2(0.84, -0.34),
    new THREE.Vector2(0.82, -0.24),
    new THREE.Vector2(0.56, 0.32),
    new THREE.Vector2(0.36, 0.66),
    new THREE.Vector2(0.32, 0.72),
    new THREE.Vector2(0.0, 0.72),
  ];
  b.add(new THREE.LatheGeometry(cmProfile, 36), M.chromeSilver);

  // Subtle thermal tile seam bands around Crew Module cone
  for (const [ry, rad] of [
    [-0.12, 0.765],
    [0.12, 0.655],
    [0.38, 0.525],
  ]) {
    b.add(new THREE.TorusGeometry(rad, 0.009, 8, 36), M.titanium, 0, ry, 0, Math.PI / 2, 0, 0);
  }

  // Forward Bay Black Thermal Ring + NASA Docking System (NDS) Tunnel & Capture Petals
  b.add(new THREE.CylinderGeometry(0.31, 0.35, 0.14, 28), M.matteBlack, 0, 0.77, 0);
  b.add(new THREE.CylinderGeometry(0.24, 0.26, 0.11, 24), M.titanium, 0, 0.87, 0);
  b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 20), M.kaptonGold, 0, 0.88, 0);
  for (let p = 0; p < 6; p += 1) {
    const a = (p / 6) * Math.PI * 2;
    b.add(
      new THREE.BoxGeometry(0.055, 0.06, 0.025),
      M.brushedAlum,
      Math.cos(a) * 0.22,
      0.94,
      Math.sin(a) * 0.22,
      0,
      -a,
      0
    );
  }

  // 4 Recessed Forward Crew Viewport Windows + Side Crew Hatch Outline
  for (const wAng of [-0.52, -0.18, 0.18, 0.52]) {
    const r = 0.62;
    const wx = Math.sin(wAng) * r;
    const wz = Math.cos(wAng) * r;
    b.add(new THREE.BoxGeometry(0.11, 0.085, 0.05), M.matteBlack, wx, 0.18, wz, -0.56, wAng, 0);
    b.add(new THREE.BoxGeometry(0.085, 0.062, 0.055), M.opticGlass, wx, 0.18, wz, -0.56, wAng, 0);
  }
  // Side crew ingress hatch frame
  b.add(new THREE.BoxGeometry(0.22, 0.24, 0.04), M.titanium, -0.64, 0.12, 0.0, 0, -Math.PI / 2, 0.56);

  // Curved Dark AVCOAT Ablative Heat Shield at base of Crew Module
  const shieldProfile = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(0.46, -0.5),
    new THREE.Vector2(0.76, -0.44),
    new THREE.Vector2(0.835, -0.37),
    new THREE.Vector2(0.835, -0.34),
    new THREE.Vector2(0.0, -0.34),
  ];
  b.add(new THREE.LatheGeometry(shieldProfile, 36), M.heatShield);

  // 2. Crew Module Adapter (CMA) + Airbus European Service Module (ESM)
  b.add(new THREE.CylinderGeometry(0.76, 0.68, 0.24, 32), M.betaWhite, 0, -0.58, 0);
  // Umbilical fairing running from ESM up onto CM
  b.add(new THREE.BoxGeometry(0.14, 0.48, 0.12), M.betaWhite, 0, -0.44, -0.74, 0.18, 0, 0);

  // Main ESM Drum + Dark Thermal Radiator Panels + Metallic Longerons
  b.add(new THREE.CylinderGeometry(0.67, 0.67, 0.96, 32), M.betaWhite, 0, -1.16, 0);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    b.add(
      new THREE.CylinderGeometry(0.682, 0.682, 0.78, 8, 1, true, a - 0.34, 0.68),
      i % 2 === 0 ? M.carbonFiber : M.hullWarmGrey,
      0,
      -1.16,
      0
    );
  }
  b.add(new THREE.CylinderGeometry(0.69, 0.69, 0.06, 32), M.brushedAlum, 0, -0.7, 0);
  b.add(new THREE.CylinderGeometry(0.69, 0.69, 0.07, 32), M.brushedAlum, 0, -1.62, 0);

  // Exposed Aft Propellant Spheres + 6 Auxiliary RCS Pods + 8 Aft Aux Thrusters
  for (let t = 0; t < 4; t += 1) {
    const a = (t / 4) * Math.PI * 2 + Math.PI / 4;
    b.add(new THREE.SphereGeometry(0.19, 14, 12), M.kaptonGold, Math.cos(a) * 0.34, -1.68, Math.sin(a) * 0.34);
  }
  for (let r = 0; r < 4; r += 1) {
    const a = (r / 4) * Math.PI * 2;
    b.add(
      new THREE.BoxGeometry(0.11, 0.18, 0.1),
      M.titanium,
      Math.cos(a) * 0.69,
      -0.84,
      Math.sin(a) * 0.69,
      0,
      -a,
      0
    );
  }
  for (let aux = 0; aux < 8; aux += 1) {
    const a = (aux / 8) * Math.PI * 2;
    b.add(
      new THREE.ConeGeometry(0.048, 0.16, 10),
      M.nozzleNiobium,
      Math.cos(a) * 0.52,
      -1.74,
      Math.sin(a) * 0.52,
      Math.PI,
      0,
      0
    );
  }

  // AJ10 Orbital Maneuvering System (OMS-E) Main Rocket Engine Bell with Cooling Ribs
  const omsProfile = [
    new THREE.Vector2(0.11, -1.62),
    new THREE.Vector2(0.18, -1.74),
    new THREE.Vector2(0.28, -1.96),
    new THREE.Vector2(0.35, -2.18),
    new THREE.Vector2(0.33, -2.18),
    new THREE.Vector2(0.1, -1.64),
  ];
  b.add(new THREE.LatheGeometry(omsProfile, 28), M.nozzleNiobium);
  b.add(new THREE.TorusGeometry(0.26, 0.012, 8, 24), M.titanium, 0, -1.92, 0, Math.PI / 2, 0, 0);
  b.add(new THREE.TorusGeometry(0.32, 0.012, 8, 24), M.titanium, 0, -2.08, 0, Math.PI / 2, 0, 0);

  // 3. 4 Swept X-Wing 3-Segment Hinged Gallium-Arsenide Solar Array Wings
  for (let w = 0; w < 4; w += 1) {
    const baseAngle = (w / 4) * Math.PI * 2 + Math.PI / 4;
    const sweepBack = 0.42; // Iconic X-wing aft/forward cant
    const yokeRoot = [Math.cos(baseAngle) * 0.68, -1.32, Math.sin(baseAngle) * 0.68];
    const wingStart = [Math.cos(baseAngle) * 0.98, -1.24, Math.sin(baseAngle) * 0.98];

    // 2-Axis gimbal shoulder & deployment yoke
    b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 12), M.titanium, yokeRoot[0], yokeRoot[1], yokeRoot[2], 0, 0, Math.PI / 2);
    b.addStrut(yokeRoot, wingStart, 0.032, M.trussMetal, 8);

    // 3 Hinged solar panel segments extending outward & swept in X-wing configuration
    const dirX = Math.cos(baseAngle);
    const dirZ = Math.sin(baseAngle);
    for (let seg = 0; seg < 3; seg += 1) {
      const dist = 1.32 + seg * 0.72;
      const py = -1.2 + (seg + 0.5) * Math.sin(sweepBack) * 0.34 * (w % 2 === 0 ? -1 : -1);
      const px = dirX * dist;
      const pz = dirZ * dist;
      const yaw = -baseAngle;

      // Silver frame + deep-blue solar cells + amber backing + inter-panel hinges
      b.add(new THREE.BoxGeometry(0.66, 0.42, 0.026), M.solarGrid, px, py, pz, 0, yaw, -0.18);
      b.add(new THREE.BoxGeometry(0.62, 0.38, 0.032), M.solarCell, px, py, pz, 0, yaw, -0.18);
      b.add(new THREE.BoxGeometry(0.02, 0.4, 0.036), M.solarGrid, px, py, pz, 0, yaw, -0.18);
    }
  }

  return b.buildGroup();
}

/* =========================================================== 5. APOLLO CSM */

function buildApolloCSM() {
  const b = new PartBuilder('ApolloCSM');

  // 1. Apollo Block II Command Module (CM) — 33° Mirror-Silver Mylar Cone
  const cmProfile = [
    new THREE.Vector2(0.0, 0.24),
    new THREE.Vector2(0.76, 0.26),
    new THREE.Vector2(0.78, 0.32),
    new THREE.Vector2(0.74, 0.42),
    new THREE.Vector2(0.42, 0.94),
    new THREE.Vector2(0.22, 1.24),
    new THREE.Vector2(0.19, 1.28),
    new THREE.Vector2(0.0, 1.28),
  ];
  b.add(new THREE.LatheGeometry(cmProfile, 36), M.chromeSilver);

  // Curved Honeycombed AVCOAT Aft Heat Shield between CM & SM
  const cmShield = [
    new THREE.Vector2(0.0, 0.16),
    new THREE.Vector2(0.52, 0.18),
    new THREE.Vector2(0.775, 0.25),
    new THREE.Vector2(0.775, 0.29),
    new THREE.Vector2(0.0, 0.29),
  ];
  b.add(new THREE.LatheGeometry(cmShield, 36), M.heatShield);

  // Extended Apollo Docking Ring, Capture Probe & 3 Pitch-Arm Struts at Apex
  b.add(new THREE.CylinderGeometry(0.21, 0.23, 0.09, 24), M.titanium, 0, 1.31, 0);
  b.add(new THREE.CylinderGeometry(0.032, 0.042, 0.36, 12), M.brushedAlum, 0, 1.52, 0);
  b.add(new THREE.ConeGeometry(0.055, 0.09, 12), M.kaptonGold, 0, 1.72, 0);
  for (let p = 0; p < 3; p += 1) {
    const a = (p / 3) * Math.PI * 2;
    b.addStrut([Math.cos(a) * 0.17, 1.34, Math.sin(a) * 0.17], [Math.cos(a) * 0.04, 1.58, Math.sin(a) * 0.04], 0.014, M.trussMetal, 6);
  }

  // Crew Windows (2 forward rendezvous + 2 side observation) & Unified Side Crew Hatch
  for (const wAng of [-0.36, 0.36]) {
    const r = 0.52;
    b.add(
      new THREE.BoxGeometry(0.09, 0.11, 0.04),
      M.opticGlass,
      Math.sin(wAng) * r,
      0.78,
      Math.cos(wAng) * r,
      -0.58,
      wAng,
      0
    );
  }
  b.add(new THREE.BoxGeometry(0.22, 0.24, 0.035), M.titanium, 0, 0.66, 0.6, -0.58, 0, 0);
  b.add(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 14), M.opticGlass, 0, 0.68, 0.61, Math.PI / 2 - 0.58, 0, 0);
  // CM-to-SM Umbilical Fairing
  b.add(new THREE.BoxGeometry(0.14, 0.34, 0.09), M.brushedAlum, 0, 0.2, -0.74);

  // 2. Service Module (SM) — 6-Sector Brushed Aluminum Hull + Alternating White Radiator Panels + SIM Bay
  b.add(new THREE.CylinderGeometry(0.75, 0.75, 1.68, 36), M.brushedAlum, 0, -0.68, 0);
  // Forward & Aft Structural Fairing Rings
  b.add(new THREE.CylinderGeometry(0.768, 0.768, 0.09, 36), M.titanium, 0, 0.12, 0);
  b.add(new THREE.CylinderGeometry(0.768, 0.768, 0.09, 36), M.titanium, 0, -1.48, 0);

  // White ECS & EPS Thermal Radiator Sectors (upper & lower bands)
  for (const secAngle of [0.3, 2.4, 4.35]) {
    b.add(new THREE.CylinderGeometry(0.76, 0.76, 0.52, 10, 1, true, secAngle, 0.85), M.radiatorWhite, 0, -0.22, 0);
    b.add(new THREE.CylinderGeometry(0.76, 0.76, 0.46, 10, 1, true, secAngle + 0.45, 0.75), M.radiatorWhite, 0, -1.14, 0);
  }

  // Scientific Instrument Module (SIM) Open Bay with Gold Foil & Mapping Cameras
  b.add(new THREE.BoxGeometry(0.32, 1.18, 0.14), M.matteBlack, -0.68, -0.68, 0.18, 0, -0.26, 0);
  b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 14), M.kaptonGold, -0.68, -0.36, 0.18, 0, 0, Math.PI / 2);
  b.add(new THREE.BoxGeometry(0.18, 0.32, 0.18), M.betaWhite, -0.67, -0.82, 0.18);
  b.add(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 12), M.chromeSilver, -0.68, -1.14, 0.18, 0, 0, Math.PI / 2);

  // Twin Scimitar VHF Antennas
  for (const sSide of [-1, 1]) {
    b.add(new THREE.BoxGeometry(0.02, 0.26, 0.14), M.chromeSilver, sSide * 0.82, -0.05, 0, 0.35, 0, 0);
  }

  // 3. 4 Detailed Quad RCS Thruster Assemblies (4 individual conical nozzles per quad = 16 nozzles!)
  for (let q = 0; q < 4; q += 1) {
    const a = (q / 4) * Math.PI * 2 + Math.PI / 4;
    const qx = Math.cos(a) * 0.77;
    const qz = Math.sin(a) * 0.77;
    const qy = -0.18;
    const yaw = -a + Math.PI / 2;

    // White thermal isolation plate + dark RCS quad housing
    b.add(new THREE.BoxGeometry(0.24, 0.34, 0.04), M.radiatorWhite, qx, qy, qz, 0, yaw, 0);
    const podX = Math.cos(a) * 0.82;
    const podZ = Math.sin(a) * 0.82;
    b.add(new THREE.BoxGeometry(0.14, 0.22, 0.1), M.titanium, podX, qy, podZ, 0, yaw, 0);

    // Up & Down pitch/roll conical nozzles
    const outX = Math.cos(a) * 0.85;
    const outZ = Math.sin(a) * 0.85;
    b.add(new THREE.ConeGeometry(0.032, 0.095, 10), M.nozzleNiobium, outX, qy + 0.15, outZ, Math.PI, 0, 0);
    b.add(new THREE.ConeGeometry(0.032, 0.095, 10), M.nozzleNiobium, outX, qy - 0.15, outZ, 0, 0, 0);

    // Left & Right yaw/roll conical nozzles tangential to hull
    const tanX = -Math.sin(a);
    const tanZ = Math.cos(a);
    b.add(
      new THREE.ConeGeometry(0.032, 0.095, 10),
      M.nozzleNiobium,
      outX + tanX * 0.11,
      qy,
      outZ + tanZ * 0.11,
      0,
      yaw,
      Math.PI / 2
    );
    b.add(
      new THREE.ConeGeometry(0.032, 0.095, 10),
      M.nozzleNiobium,
      outX - tanX * 0.11,
      qy,
      outZ - tanZ * 0.11,
      0,
      yaw,
      -Math.PI / 2
    );
  }

  // 4. Deployed 4-Dish Steerable S-Band High-Gain Antenna Boom at Aft Bulkhead
  b.addStrut([0.56, -1.48, 0.42], [0.94, -1.78, 0.68], 0.024, M.trussMetal, 8);
  for (const [dx, dz] of [
    [-0.11, -0.11],
    [0.11, -0.11],
    [-0.11, 0.11],
    [0.11, 0.11],
  ]) {
    b.add(
      new THREE.SphereGeometry(0.115, 12, 8),
      M.chromeSilver,
      0.94 + dx,
      -1.82,
      0.68 + dz,
      0.35,
      0,
      -0.3,
      1,
      0.32,
      1
    );
  }
  b.add(new THREE.BoxGeometry(0.08, 0.12, 0.08), M.kaptonGold, 0.94, -1.78, 0.68);

  // 5. Aerojet AJ10-137 Service Propulsion System (SPS) Main Rocket Engine Bell
  b.add(new THREE.CylinderGeometry(0.74, 0.68, 0.1, 32), M.heatShield, 0, -1.55, 0); // Aft thermal shield
  b.add(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 24), M.chromeSilver, 0, -1.64, 0); // Gimbal collar
  const spsProfile = [
    new THREE.Vector2(0.16, -1.68),
    new THREE.Vector2(0.28, -1.92),
    new THREE.Vector2(0.42, -2.26),
    new THREE.Vector2(0.52, -2.62),
    new THREE.Vector2(0.495, -2.62),
    new THREE.Vector2(0.14, -1.7),
  ];
  b.add(new THREE.LatheGeometry(spsProfile, 32), M.nozzleNiobium);
  for (const [ry, r] of [
    [-1.96, 0.305],
    [-2.22, 0.41],
    [-2.46, 0.485],
  ]) {
    b.add(new THREE.TorusGeometry(r, 0.012, 8, 28), M.titanium, 0, ry, 0, Math.PI / 2, 0, 0);
  }

  return b.buildGroup();
}

/* ------------------------------------------------------------ Normalising */

function normalise(group, targetSize = 4.2) {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const scale = targetSize / maxDim;
  group.scale.setScalar(scale);
  const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
  group.position.sub(center);
  group.updateMatrixWorld(true);
}

/* ------------------------------------------------------------------ Write */

// Bake local contact darkening once, without adding per-frame shadow passes.
// Use a cosine-weighted golden-angle disk around each surface normal.
function bakeOcclusion(group) {
  const combined = mergeGeometries(group.children.map(mesh => mesh.geometry));
  const tree = new MeshBVH(combined);
  const reach = combined.boundingBox.getSize(new THREE.Vector3()).length() * 0.045;
  const ray = new THREE.Ray();
  const n = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const z = new THREE.Vector3(0, 0, 1);
  const samples = Array.from({ length: 32 }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / 32);
    const phi = i * 2.39996323;
    return new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - r * r));
  });
  for (const { geometry } of group.children) {
    const { position, normal } = geometry.attributes;
    const colors = new Uint8Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      n.fromBufferAttribute(normal, i).normalize();
      rotation.setFromUnitVectors(z, n);
      ray.origin.fromBufferAttribute(position, i).addScaledVector(n, reach * 0.001);
      let blocked = 0;
      for (const sample of samples) {
        ray.direction.copy(sample).applyQuaternion(rotation);
        const hit = tree.raycastFirst(ray, THREE.DoubleSide, 0, reach);
        if (hit) blocked += 1 - hit.distance / reach;
      }
      const value = Math.round(255 * (1 - 0.65 * blocked / samples.length));
      colors.set([value, value, value, 255], i * 4);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4, true));
  }
  combined.dispose();
}
const MODELS = [
  { id: 'iss', builder: buildISS, name: 'International Space Station' },
  { id: 'jwst', builder: buildJWST, name: 'James Webb Space Telescope' },
  { id: 'perseverance', builder: buildPerseverance, name: 'Perseverance Rover' },
  { id: 'orion', builder: buildOrion, name: 'Orion / Artemis Capsule' },
  { id: 'apollo-csm', builder: buildApolloCSM, name: 'Apollo Command & Service Module' },
];

const gltfExporter = new GLTFExporter();
const usdzExporter = new USDZExporter();
const manifest = [];
let totalGlb = 0;

for (const { id, builder, name } of MODELS) {
  const group = builder();
  bakeOcclusion(group);
  normalise(group);

  const glb = await gltfExporter.parseAsync(group, { binary: true });
  const glbPath = path.join(OUT_DIR, `${id}.glb`);
  fs.writeFileSync(glbPath, Buffer.from(glb));
  totalGlb += glb.byteLength;

  const usdz = await usdzExporter.parseAsync(group);
  const usdzPath = path.join(OUT_DIR, `${id}.usdz`);
  fs.writeFileSync(usdzPath, Buffer.from(usdz));

  manifest.push({ id, name, glb: `/models/${id}.glb`, usdz: `/models/${id}.usdz` });
  console.log(`✓ ${id.padEnd(14)} GLB ${glb.byteLength.toLocaleString().padStart(9)} B · USDZ ${usdz.byteLength.toLocaleString().padStart(9)} B`);
}

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\nTotal GLB payload: ${totalGlb.toLocaleString()} B across ${MODELS.length} spacecraft`);
