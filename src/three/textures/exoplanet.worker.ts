import { exoplanetPixels } from './exoplanetPixels';

self.onmessage = ({ data }) => {
  const maps = exoplanetPixels(data.name, data.archetype);
  self.postMessage(maps, { transfer: [maps.pixels.data.buffer, maps.relief.data.buffer] });
};
