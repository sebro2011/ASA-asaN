import { Suspense, useState, useEffect } from 'react';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import ErrorBoundary from '../../ui/ErrorBoundary';
import { modules, build, advance, forecast, landing, objectives, type Module, type Base } from './colony';
import { Panel, Stat, fmt } from './controls';
const Scene = lazyWithRetry(() => import('./ColonyScene'));
export default function Mars({
  base: s,
  save,
  lite,
  webgl,
  dpr,
}: {
  base: Base;
  save: (b: Base) => void;
  lite: boolean;
  webgl: boolean;
  dpr: number;
}) {
  const [site, select] = useState(7),
    [enabled, enable] = useState(!lite && webgl);
  useEffect(() => {
    if (lite) enable(false);
  }, [lite]);
  const f = forecast(s),
    goals = objectives(s);
  const score = Math.round(s.health + 10 * s.sol + 25 * goals.filter((g) => g[1]).length);
  return (
    <div className="bx-split">
      <div className="bx-stack">
        <Panel title={'Ares station · Sol ' + s.sol}>
          <div className="bx-row">
            <small>Hypothetical · four crew</small>
            {webgl && (
              <button onClick={() => enable(!enabled)}>{enabled ? 'Use 2D plan' : 'Enable 3D'}</button>
            )}
          </div>
          {enabled && webgl && (
            <ErrorBoundary fallback={<p>3D unavailable. Use the site plan below.</p>}>
              <Suspense fallback={<p>Assembling terrain…</p>}>
                <Scene sites={s.sites} selected={site} select={select} lost={() => enable(false)} dpr={dpr} />
              </Suspense>
            </ErrorBoundary>
          )}
          <small>Use the site grid to select a plot. Drag the 3D view to orbit when enabled.</small>
          <div className="bx-sites" role="group" aria-label="Construction sites">
            {s.sites.map((m, i) => (
              <button
                key={i}
                aria-label={'Site ' + (i + 1) + ' ' + (m ?? 'empty')}
                aria-pressed={i === site}
                onClick={() => select(i)}
              >
                {m ?? i + 1}
              </button>
            ))}
          </div>
          <div className="bx-stats" aria-live="polite">
            <Stat name="Health">{fmt(s.health)}%</Stat>
            <Stat name="Survival score">{score}</Stat>
            <Stat name="Cumulative dose">{fmt(s.dose)} mSv</Stat>
            {(['energy', 'water', 'oxygen', 'food'] as const).map((k, i) => (
              <Stat key={k} name={k + ' · ' + ['kWh', 'kg', 'kg', 'units'][i]}>
                {fmt(s[k])} → {fmt(f[k])}
              </Stat>
            ))}
          </div>
          {s.health > 0 ? (
            <>
              <p>
                Forecast · {f.storm ? 'Dust storm, 25% solar yield' : f.flare ? 'Radiation event' : 'Clear'} ·{' '}
                {fmt(f.available)} kWh available for {f.demand} kWh demand. Negative balances damage health.
              </p>
              <button className="bx-primary" onClick={() => save(advance(s))}>
                Advance one sol
              </button>
            </>
          ) : (
            <p role="status">Mission ended. Rebuild and try another power budget.</p>
          )}
          <button
            onClick={() => {
              save(landing());
              select(7);
            }}
          >
            Restart mission
          </button>
        </Panel>
      </div>
      <div className="bx-stack">
        <Panel title={'Site ' + (site + 1) + ' · ' + (s.sites[site] ?? 'Open')}>
          <p>Choose a numbered site. {s.parts} parts available. Salvage adds one per sol.</p>
          {(Object.keys(modules) as Module[]).map((name) => (
            <button
              key={name}
              className="bx-build"
              disabled={!s.health || !!s.sites[site] || s.parts < modules[name].cost}
              onClick={() => {
                const next = build(s, site, name);
                save(next);
                select(Math.max(0, next.sites.indexOf(null)));
              }}
            >
              <b>
                {name} · {modules[name].cost} parts
              </b>
              <small>
                {modules[name].effect} · {modules[name].power} kWh demand
              </small>
            </button>
          ))}
        </Panel>
        <Panel title="Objectives">
          {goals.map(([label, met]) => (
            <p key={label}>
              {met ? '✓ Achieved · ' : '○ '}
              {label}
            </p>
          ))}
          <small>
            Daily demand is 8 kg water, 3.36 kg oxygen and 4 food units. Generation scales down with power.
            Storms hit sols 8 and 9 of each nine-sol cycle. Flares recur every 12 sols. Teaching assumptions
            only.
          </small>
        </Panel>
      </div>
    </div>
  );
}
