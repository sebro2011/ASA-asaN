import { simulate } from './universe';
self.onmessage = ({ data }: MessageEvent<unknown>) => {
  try {
    self.postMessage({ result: simulate(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Integration failed.' });
  }
};
