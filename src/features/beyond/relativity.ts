// Boyer–Lindquist coordinates. Dimensionless lengths are multiples of GM/c².
export function kerr(solarMass: number, a: number, r: number) {
  if (!(solarMass >= 1 && solarMass <= 1e11 && a >= 0 && a <= 0.998 && r > 2 && r <= 1e4))
    throw RangeError('Outside clock domain');
  const rg = (solarMass * 1.3271244e20) / 299792458 ** 2 / 1000;
  const outer = 1 + Math.sqrt(1 - a * a);
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  const isco = 3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
  // Locally nonrotating observer at the equator. Not a freely orbiting clock.
  return { rg, outer, isco, lapse: Math.sqrt((r * r - 2 * r + a * a) / (r * r + a * a + (2 * a * a) / r)) };
}

// Null geodesic, Q=0, E=1. Mino time with u=1/r avoids a sign flip at periapsis.
// Integrate through turning points and stop short of the coordinate singularity.
export function photon(a: number, b: number) {
  if (!(a >= 0 && a <= 0.998 && Math.abs(b) <= 15)) throw RangeError('Outside ray domain');
  const edge = kerr(1, a, 6).outer;
  let u = 1 / 50,
    v = Math.sqrt(1 + (a * a - b * b) * u * u + 2 * (b - a) ** 2 * u ** 3);
  let phi = 0;
  const points: number[][] = [];
  const acc = (x: number) => (a * a - b * b) * x + 3 * (b - a) ** 2 * x * x;
  const angular = (x: number) => (b + 2 * (a - b) * x) / (1 - 2 * x + a * a * x * x);
  let outcome = 'Unresolved';
  for (let i = 0; i < 16000; i++) {
    if (u <= 0 || 1 / u > 51) {
      outcome = 'Escaped';
      break;
    }
    if (1 / u <= edge + 0.005) {
      outcome = 'Captured';
      break;
    }
    if (i % 3 === 0) points.push([Math.cos(phi) / u, Math.sin(phi) / u]);
    const h = Math.min(0.001, 0.04 / Math.max(1, Math.abs(angular(u))));
    v += 0.5 * h * acc(u);
    phi += h * angular(u + 0.5 * h * v);
    u += h * v;
    v += 0.5 * h * acc(u);
  }
  return { points, outcome };
}

// Schwarzschild optical transfer table u'' + u = 3u². Indexed by screen
// impact parameter and polar angle in the ray's plane from the line of sight.
export function lensTable() {
  const table = new Float32Array(801 * 480),
    h = Math.PI / 160;
  for (let i = 1; i <= 800; i++) {
    let u = 0,
      v = 40 / i;
    for (let j = 1; j < 480; j++) {
      v += 0.5 * h * (3 * u * u - u);
      u += h * v;
      v += 0.5 * h * (3 * u * u - u);
      if (u >= 0.5 || u <= 0) break;
      table[i * 480 + j] = 1 / u;
    }
  }
  return table;
}
