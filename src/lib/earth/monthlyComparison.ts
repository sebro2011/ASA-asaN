import { boundingBoxAround, validateCoordinates } from './geo';
import type { PowerMonthlyRow } from './types';

/** Compare each monthly estimate only to the same month in earlier years. */
export function monthlyComparison(rows: PowerMonthlyRow[], code: string, year: number) {
  const months = Array.from({ length: 12 }, () => new Map<number, number>());
  for (const row of rows) {
    const value = row.values[code];
    if (value == null || !Number.isFinite(value) || value <= -900 || row.year > year || !months[row.month - 1]) continue;
    months[row.month - 1].set(row.year, value);
  }
  return months.map((values, i) => {
    const value = values.get(year) ?? null;
    values.delete(year);
    const count = values.size;
    const baseline = count ? [...values.values()].reduce((a,b) => a+b, 0) / count : null;
    const delta = value === null || baseline === null ? null : value - baseline;
    return { month: i + 1, value, baseline, count, delta };
  });
}

export function parsePoint(text: string) {
  const match = text.trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))$/);
  if (!match) return null;
  const latitude = Number(match[1]), longitude = Number(match[2]);
  if (!validateCoordinates(latitude, longitude)) return 'invalid';
  return { latitude, longitude, bounds: boundingBoxAround(latitude, longitude), label: latitude.toFixed(4) + '°, ' + longitude.toFixed(4) + '°', source: 'custom' };
}
