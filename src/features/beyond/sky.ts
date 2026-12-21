export type Target = {
  name: string;
  ra: number;
  dec: number;
  magnitude?: number | null;
  type?: string | null;
};
// Rounded ICRS positions (degrees), bright-star / Messier finder chart.
// Cross-identifications and full precision available via CDS SIMBAD.
const entries: [string, number, number][] = [
  ['Betelgeuse', 88.7929, 7.4071],
  ['Bellatrix', 81.2828, 6.3497],
  ['Mintaka', 83.0017, -0.2991],
  ['Alnilam', 84.0534, -1.2019],
  ['Alnitak', 85.1897, -1.9426],
  ['Rigel', 78.6345, -8.2016],
  ['Saiph', 86.9391, -9.6696],
  ['M42 · Orion Nebula', 83.8221, -5.3911],
  ['Sirius', 101.2872, -16.7161],
  ['Aldebaran', 68.98, 16.5093],
  ['Alpheratz', 2.0969, 29.0904],
  ['Mirach', 17.433, 35.6206],
  ['Almach', 30.9748, 42.3297],
  ['μ And', 14.1884, 38.4993],
  ['ν And', 12.4535, 41.0789],
  ['M31 · Andromeda Galaxy', 10.6847, 41.2688],
  ['M33 · Triangulum Galaxy', 23.4621, 30.6602],
  ['M51 · Whirlpool Galaxy', 202.4696, 47.1952],
  ['M87 · Virgo A', 187.7059, 12.3911],
  ['M81 · Bode’s Galaxy', 148.8882, 69.0653],
  ['Vega', 279.2347, 38.7837],
  ['Polaris', 37.9546, 89.2641],
  ['Dubhe', 165.932, 61.751],
  ['Merak', 165.4603, 56.3824],
  ['Phecda', 178.4577, 53.6948],
  ['Megrez', 183.8565, 57.0326],
  ['Alioth', 193.5073, 55.9598],
  ['Mizar', 200.9814, 54.9254],
  ['Alkaid', 206.8852, 49.3133],
];
export const targets: Target[] = entries.map(([name, ra, dec]) => ({ name, ra, dec }));
export const figures = [
  [0, 1, 2, 5, 6, 4, 3, 2],
  [4, 0],
  [10, 11, 12],
  [11, 13, 14],
  [22, 23, 24, 25, 22],
  [25, 26, 27, 28],
];
const rad = Math.PI / 180;
export function project(center: Target, t: Target, width: number) {
  const d = t.dec * rad,
    c = center.dec * rad,
    h = (t.ra - center.ra) * rad;
  const k = Math.sin(c) * Math.sin(d) + Math.cos(c) * Math.cos(d) * Math.cos(h);
  if (k <= 0) return null;
  const scale = 360 / (k * Math.tan((width * rad) / 2));
  return [
    360 - scale * Math.cos(d) * Math.sin(h),
    230 - scale * (Math.cos(c) * Math.sin(d) - Math.sin(c) * Math.cos(d) * Math.cos(h)),
  ];
}
export function altitude(t: Target, lat: number, lon: number, ms: number) {
  const days = ms / 86400000 - 10957.5; // J2000 noon
  const H = (280.46061837 + 360.98564736629 * days + lon - t.ra) * rad;
  const s =
    Math.sin(lat * rad) * Math.sin(t.dec * rad) + Math.cos(lat * rad) * Math.cos(t.dec * rad) * Math.cos(H);
  return Math.asin(Math.min(1, Math.max(-1, s))) / rad;
}
