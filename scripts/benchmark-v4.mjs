// Compare underlying synchronous kernel costs independently of browser worker startup.
import { performance } from 'node:perf_hooks';
import { integrate, DEFAULT_SIMULATION } from '../src/lib/realityFork/nbody.ts';
import { solar, simulate } from '../src/features/beyond/universe.ts';
import { DAY_S } from '../src/lib/realityFork/units.ts';
const input = solar();
const options = {
  ...DEFAULT_SIMULATION,
  timeStep_s: 3600 * input.hours,
  duration_s: DAY_S * input.days,
  sampleCount: 501,
};
const legacy = () => integrate(input.bodies, options);
const experiment = () => simulate(input).run;
const benchmarks = [legacy, experiment].map((fn) => ({ fn, times: [] }));
for (let step = 0; step < 36; step++) {
  for (const { fn, times } of benchmarks) {
    const start = performance.now();
    const run = fn();
    if (step >= 5) times.push(performance.now() - start);
    if (step === 0)
      console.log(
        fn.name,
        run.steps,
        'steps',
        run.t_s.length,
        'samples',
        run.summary.maxEnergyRelativeDrift,
        'peak error',
      );
  }
  benchmarks.reverse();
}
for (const { fn, times } of benchmarks) {
  times.sort((a, b) => a - b);
  console.log(fn.name, 'median', times[15].toFixed(3), 'ms, p95', times[29].toFixed(3), 'ms');
}
