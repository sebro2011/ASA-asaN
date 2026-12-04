import type { PowerDataset } from './types';
import { boundingBoxAround, isValidBoundingBox } from './geo';

/** POWER requests use four decimal places; never relabel an old location's data. */
export function powerMatchesArea(dataset: PowerDataset | null | undefined, area: { latitude: number; longitude: number }): boolean {
  return Boolean(dataset && Number.isFinite(dataset.latitude) && Number.isFinite(dataset.longitude)
    && dataset.latitude.toFixed(4) === area.latitude.toFixed(4)
    && dataset.longitude.toFixed(4) === area.longitude.toFixed(4));
}

/** Keep the layer selector and rendered map in sync when changing categories. */
export function layerForCategory<T extends { id: string }>(currentId: string, layers: T[]): string {
  return layers.some((layer) => layer.id === currentId) ? currentId : (layers[0]?.id ?? currentId);
}

/** Use supplied [south, west, north, east] bounds or explicitly approximate a box. */
export function researchBounds(area: { latitude: number; longitude: number; bounds?: unknown }) {
  const approximate = !isValidBoundingBox(area.bounds);
  const [south, west, north, east] = approximate
    ? boundingBoxAround(area.latitude, area.longitude)
    : area.bounds as [number, number, number, number];
  return { bbox: { west, south, east, north }, approximate };
}
