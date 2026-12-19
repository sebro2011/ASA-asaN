import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { MathUtils } from 'three';
import type { ExoplanetVisualClass } from '../exoplanetConfig';

function hashSeed(label: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < label.length; i += 1) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}

export function exoplanetPixels(planetName: string, archetype: ExoplanetVisualClass) {
  const width = 1024;
  const height = 512;
  // Sample in 3D on the unit sphere so both the seam and poles meet.
  // All relief comes from the same field as the pigment, never from clouds.
  const noise = new ImprovedNoise();
  const seed = hashSeed(`${planetName}:${archetype}`) / 0x100000000 * 256;
  const pixels = new ImageData(width, height);
  const relief = new ImageData(width / 2, height / 2);
  const gas = archetype === 'hot-jupiter';
  const locked = archetype === 'tidally-locked';
  const ocean = archetype === 'hycean';
  const smooth = MathUtils.smoothstep;
  const mix = MathUtils.lerp;
  const longitude = Array.from({ length: width }, (_, i) => (2 * Math.PI * i) / (width - 1));
  const cos = longitude.map(Math.cos);
  const sin = longitude.map(Math.sin);
  for (let j = 0; j < height; j++) {
    const latitude = Math.PI * (j / (height - 1) - 0.5);
    const y = Math.sin(latitude);
    const radius = Math.cos(latitude);
    for (let i = 0; i < width; i++) {
      const x = cos[i] * radius;
      const z = sin[i] * radius;
      const warp = noise.noise(seed + x * 3, y * 3, z * 3);
      const v = y + warp * (gas ? 0.04 : 0.14);
      let field = 0;
      for (let f = 2, gain = 1; f <= 128; f *= 2, gain *= 0.58) {
        field += gain * noise.noise(seed + x * f, v * f * (gas ? 3 : 1), z * f + 37);
      }
      let r, g, b, h;
      if (gas) {
        const belts = Math.sin(v * 30 + field) + 0.42 * Math.sin(v * 92 + field * 2);
        const cream = smooth(belts + field * 1.4, -1.8, 1.8);
        r = 136 + 114 * cream;
        g = 67 + 157 * cream;
        b = 39 + 149 * cream;
        h = 112 + 24 * cream;
      } else if (locked) {
        const heat = smooth(x + field * 0.32, -0.4, 1.1);
        const ridge = Math.abs(field);
        const lava = heat * (1 - smooth(ridge, 0.01, 0.085));
        r = 36 + heat * 141 + lava * 100 + ridge * 32;
        g = 29 + heat * 41 + lava * 94 + ridge * 22;
        b = 40 + ridge * 19;
        h = 76 + ridge * 106;
      } else {
        const land = ocean ? 0 : smooth(field, 0.1, 0.14);
        const snow = smooth(Math.abs(y) + 0.13 * field, 0.87, 1);
        const dry = smooth(field - Math.abs(y) * 0.3, 0.18, 0.8);
        const cloud = smooth(noise.noise(x * 7 + seed, v * 12, z * 7) + warp * 0.6, 0.14, 0.82);
        const white = Math.max(snow, cloud * 0.86);
        r = mix(mix(8, 45 + dry * 137, land), 232, white);
        g = mix(mix(55 + field * 24, 94 + dry * 44, land), 239, white);
        b = mix(mix(ocean ? 115 : 91, 58 + dry * 33, land), 247, white);
        h = 90 + land * field * 115;
      }
      const index = (j * width + i) * 4;
      pixels.data[index] = r;
      pixels.data[index + 1] = g;
      pixels.data[index + 2] = b;
      pixels.data[index + 3] = 255;
      if (!(i % 2 || j % 2)) {
        const offset = ((j / 2) * relief.width + i / 2) * 4;
        relief.data.fill(h, offset, offset + 3);
        relief.data[offset + 3] = 255;
      }
    }
  }
  return { pixels, relief };
}
