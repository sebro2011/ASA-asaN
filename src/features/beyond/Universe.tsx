import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Plus, Trash2 } from 'lucide-react';
import { AU_M, DAY_S, G_SI } from '../../lib/realityFork/units';
import { distance3, norm3, type Vec3 } from '../../lib/realityFork/baseline';
import {
  classification,
  csv,
  impact,
  newBody,
  report,
  solar,
  validate,
  type Body,
  type Experiment,
  type Kind,
  type Result,
} from './universe';
import { download, Field, fmt, Panel, Plot, Range, Stat } from './controls';

const colors = ['#ffbc64', '#f5a682', '#6ae1ff', '#ff7753', '#a69aff', '#8bfbc3'];
function OrbitMap({ result, index, focus }: { result: Result; index: number; focus: number }) {
  const { run, input } = result;
  const [tilt, setTilt] = useState(34),
    [zoom, setZoom] = useState(1);
  const cos = Math.cos((tilt * Math.PI) / 180),
    sin = Math.sin((tilt * Math.PI) / 180);
  const scale = useMemo(() => 205 / Math.max(1, ...run.positions_m[0].map(norm3)), [run]) * zoom;
  const xy = ([x, y, z]: Vec3) => [380 + x * scale, 245 - (y * cos + z * sin) * scale];
  const paths = useMemo(
    () => run.bodyIds.map((_, j) => run.positions_m.map((row) => xy(row[j]).join(',')).join(' ')),
    [run, scale, tilt],
  );
  return (
    <>
      <div className="bx-space">
        <svg
          viewBox="0 0 760 490"
          role="img"
          aria-label="Projected simulated orbits. Marker sizes exaggerated."
        >
          <defs>
            <radialGradient id="stellar">
              <stop stopColor="#fff" />
              <stop offset=".51" stopColor="#fff6bc" />
              <stop offset=".76" stopColor="#ffb447" />
              <stop offset="1" stopColor="#ff7821" />
            </radialGradient>
            <radialGradient id="glare">
              <stop stopColor="#ffa332" stopOpacity=".72" />
              <stop offset="1" stopColor="#f26018" stopOpacity="0" />
            </radialGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1, 1.25].map((r) => (
            <ellipse
              key={r}
              cx="380"
              cy="245"
              rx={r * 205}
              ry={r * 205 * cos}
              fill="none"
              stroke="#c6dcff20"
              strokeDasharray="3 7"
            />
          ))}
          <path d="M55 245H705 M380 32V458" stroke="#c6dcff24" strokeDasharray="3 7" />
          {paths.map((path, j) => (
            <polyline
              key={j}
              points={path}
              fill="none"
              strokeWidth={j === focus ? 2 : 1.35}
              stroke={colors[j % 6]}
              opacity={j === focus ? 0.88 : 0.5}
            />
          ))}
          {run.positions_m[index].map((pos, j) => {
            const [x, y] = xy(pos),
              b = input.bodies[j],
              star = b.kind === 'star',
              bh = b.kind === 'black hole',
              color = colors[j % 6];
            return (
              <g key={j} transform={'translate(' + x + ',' + y + ')'}>
                {star && <circle r="85" fill="url(#glare)" />}
                <circle
                  r={star ? 18 : bh ? 12 : 7}
                  fill={star ? 'url(#stellar)' : bh ? '#000' : color}
                  stroke={bh ? '#ffb558' : '#ffffffa1'}
                  strokeWidth={bh ? 3 : 1}
                />
                {j === focus && <circle r="24" fill="none" stroke={color} strokeDasharray="4 4" />}
                <text y="-25" textAnchor="middle" fontSize="16" fontWeight="500" fill="#f0f7ff">
                  {b.name}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="bx-readout">T + {fmt(run.t_s[index] / DAY_S)} d</div>
      </div>
      <div className="bx-grid">
        <Range label="Tilt" min={0} max={90} unit="°" value={tilt} set={setTilt} />
        <Range label="Zoom" min={0.1} max={5} step={0.1} unit="×" value={zoom} set={setZoom} />
      </div>
    </>
  );
}

function Editor({ draft, edit }: { draft: Experiment; edit: (x: Experiment) => void }) {
  const [id, select] = useState('earth');
  const b = draft.bodies.find((b) => b.id === id) ?? draft.bodies[0];
  function patch(change: Partial<Body>) {
    edit({ ...draft, bodies: draft.bodies.map((v) => (v === b ? { ...v, ...change } : v)) });
  }
  function add(kind: Kind) {
    let n = draft.bodies.length + 1;
    while (draft.bodies.some((v) => v.id === 'body' + n)) n++;
    const body = newBody(kind, n);
    edit({ ...draft, bodies: [...draft.bodies, body] });
    select(body.id);
  }
  return (
    <Panel title="Initial conditions">
      <div className="bx-actions">
        <button onClick={() => edit(solar())}>Inner planets</button>
        <button onClick={() => edit(impact())}>Stellar collision</button>
      </div>
      <div className="bx-grid">
        <Field
          label="Duration · days"
          min={0.01}
          max={36525}
          value={draft.days}
          set={(days) => edit({ ...draft, days })}
        />
        <Field
          label="Step · hours"
          min={0.001}
          max={720}
          value={draft.hours}
          set={(hours) => edit({ ...draft, hours })}
        />
      </div>
      <Range
        label="Gravity"
        min={0.01}
        max={10}
        step={0.01}
        value={draft.gravity}
        unit="× G"
        set={(gravity) => edit({ ...draft, gravity })}
      />
      <small>G = {G_SI} m³ kg⁻¹ s⁻². Changing G is hypothetical.</small>
      <div className="bx-actions">
        {(['planet', 'star', 'black hole'] as const).map((k) => (
          <button key={k} disabled={draft.bodies.length >= 12} onClick={() => add(k)}>
            <Plus size={14} />
            {k}
          </button>
        ))}
      </div>
      <div className="bx-row">
        <select aria-label="Edit body" value={b.id} onChange={(e) => select(e.target.value)}>
          {draft.bodies.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} · {v.kind}
            </option>
          ))}
        </select>
        <button
          disabled={draft.bodies.length === 2}
          aria-label="Remove body"
          onClick={() => edit({ ...draft, bodies: draft.bodies.filter((v) => v !== b) })}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <label>
        Name
        <input maxLength={32} value={b.name} onChange={(e) => patch({ name: e.target.value })} />
      </label>
      <Field
        label="Mass · kg"
        value={b.mass_kg}
        min={b.kind === 'black hole' ? 1e29 : 1e12}
        max={1e38}
        set={(mass_kg) => patch({ mass_kg })}
      />
      {b.kind !== 'black hole' && (
        <Field
          label="Radius · km"
          min={0.001}
          max={1e10}
          value={b.radius_m / 1e3}
          set={(r) => patch({ radius_m: r * 1e3 })}
        />
      )}
      {(['position_m', 'velocity_mps'] as const).map((key, i) => {
        const unit = i ? 1000 : AU_M;
        return (
          <details key={b.id + key}>
            <summary>{i ? 'Velocity · km/s' : 'Position · AU'}</summary>
            {b[key].map((v, k) => (
              <Field
                key={k}
                label={(i ? 'V' : '') + 'XYZ'[k]}
                min={-(i ? 10000 : 66000)}
                max={i ? 10000 : 66000}
                value={v / unit}
                set={(n) => {
                  const a: Vec3 = [...b[key]];
                  a[k] = n * unit;
                  patch({ [key]: a });
                }}
              />
            ))}
          </details>
        );
      })}
    </Panel>
  );
}

export default function Universe({ result, save }: { result?: Result; save: (r: Result) => void }) {
  const [draft, edit] = useState(result?.input ?? solar),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const [playing, play] = useState(false),
    [index, seek] = useState(0),
    [focus, track] = useState(0);
  const [pin, setPin] = useState<Result>(),
    [speed, setSpeed] = useState(2);
  const worker = useRef<Worker | null>(null);
  function start(data: unknown) {
    try {
      const input = validate(data);
      worker.current?.terminate();
      const w = new Worker(new URL('./orbit.worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      wait(true);
      fail('');
      play(false);
      const finish = () => {
        w.terminate();
        wait(false);
      };
      w.onerror = () => {
        finish();
        fail('Worker unavailable. Reload or check offline assets.');
      };
      w.onmessage = ({ data }: { data: { result?: Result; error?: string } }) => {
        finish();
        if (data.result) {
          save(data.result);
          edit(data.result.input);
          track(Math.min(2, input.bodies.length - 1));
          seek(0);
        } else fail(data.error ?? 'Run failed.');
      };
      w.postMessage(input);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Invalid experiment.');
    }
  }
  useEffect(() => {
    if (!result) start(draft);
    return () => worker.current?.terminate();
  }, []);
  const run = result?.run,
    last = (run?.t_s.length ?? 1) - 1;
  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      play(false);
      return;
    }
    const timer = setTimeout(() => seek((i) => Math.min(last, i + speed)), 50);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed]);
  const dirty = draft !== result?.input;
  const comparison = pin?.run;
  return (
    <div className="bx-split">
      <div className="bx-stack">
        {error && <p role="alert">{error}</p>}
        {busy && <p role="status">Integrating trajectories…</p>}
        {result && run && (
          <>
            <section className="bx-panel">
              <div className="bx-row">
                <h3>{classification(result.input)}</h3>
                <small>
                  {run.steps.toLocaleString()} steps · {result.input.gravity} × G
                </small>
              </div>
              {dirty && <p role="status">Draft changed. Run to update the plot and exports.</p>}
              <small>
                {result.input.gravity === 1 ? 'Standard inverse-square law' : 'Modified inverse-square law'} ·
                synthetic initial states ·{' '}
                {run.summary.maxEnergyRelativeDrift <= 1e-4
                  ? 'within 0.01% sampled energy tolerance'
                  : 'energy tolerance exceeded'}
              </small>
              <OrbitMap result={result} index={index} focus={focus} />
              <div className="bx-row">
                <button
                  className="bx-primary"
                  aria-label={playing ? 'Pause timeline' : 'Play timeline'}
                  onClick={() => {
                    if (index === last) seek(0);
                    play(!playing);
                  }}
                >
                  {playing ? <Pause size={17} /> : <Play size={17} />}
                </button>
                <button
                  aria-label="Reset timeline"
                  onClick={() => {
                    play(false);
                    seek(0);
                  }}
                >
                  <RotateCcw size={17} />
                </button>
                <input
                  type="range"
                  aria-label="Timeline"
                  min={0}
                  max={last}
                  value={index}
                  onChange={(e) => {
                    play(false);
                    seek(+e.target.value);
                  }}
                />
                <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                  {[1, 2, 5, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
              </div>
              <div className="bx-row">
                <small>Projected tracks · sizes enlarged</small>
                <select aria-label="Tracked body" value={focus} onChange={(e) => track(+e.target.value)}>
                  {result.input.bodies.map((b, i) => (
                    <option key={b.id} value={i}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="bx-stats">
                <Stat name="Speed">{fmt(norm3(run.velocities_mps[index][focus]) / 1000)} km/s</Stat>
                <Stat name={'To ' + result.input.bodies[focus ? 0 : 1].name}>
                  {fmt(
                    distance3(run.positions_m[index][focus], run.positions_m[index][focus ? 0 : 1]) / AU_M,
                  )}{' '}
                  AU
                </Stat>
                <Stat name="Max |ΔE/E₀|">{fmt(run.summary.maxEnergyRelativeDrift)}</Stat>
              </div>
              {run.collisions.map((c) => (
                <p role="status" key={c.a}>
                  Contact · {c.a} + {c.b} at {fmt(c.firstTime_s)} s
                </p>
              ))}
              {run.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </section>
            <Panel title="Compare experiments">
              <Plot
                label={
                  'Energy error |ΔE/E₀| · 0–' +
                  fmt(Math.max(run.t_s[last], comparison?.t_s.at(-1) ?? 0) / DAY_S) +
                  ' d'
                }
                data={run.diagnostics.energyRelativeDrift}
                cursor={index}
                times={run.t_s}
                compare={comparison?.diagnostics.energyRelativeDrift}
                otherTimes={comparison?.t_s}
              />
              <Plot
                label="Tracked speed · km/s vs elapsed days"
                data={run.velocities_mps.map((row) => norm3(row[focus]) / 1000)}
                cursor={index}
                times={run.t_s}
              />
              {pin && (
                <p>
                  Dashed reference · {pin.input.gravity} × G · {pin.input.hours} h requested step · peak error{' '}
                  {fmt(pin.run.summary.maxEnergyRelativeDrift)} · closest pair{' '}
                  {fmt(pin.run.summary.minPairSeparation_m / 1000)} km. Current minimum{' '}
                  {fmt(run.summary.minPairSeparation_m / 1000)} km.
                </p>
              )}
              <div className="bx-actions">
                <button onClick={() => setPin(result)}>Pin current run</button>
                {pin && <button onClick={() => setPin(undefined)}>Clear reference</button>}
                <button
                  disabled={busy}
                  onClick={() => start({ ...result.input, hours: result.input.hours / 2 })}
                >
                  Repeat at half step
                </button>
              </div>
              <p>
                Velocity Verlet · synthetic initial states. Check convergence before drawing conclusions.
                Markers stop at first estimated surface contact.
              </p>
              <div className="bx-actions">
                <button
                  onClick={() =>
                    download('universe-x.json', JSON.stringify(result, null, 2), 'application/json')
                  }
                >
                  Passport JSON
                </button>
                <button onClick={() => download('trajectories.csv', csv(result), 'text/csv')}>CSV</button>
                <button onClick={() => download('experiment.txt', report(result))}>Report</button>
                <a href="#nova">Interpret with NOVA ↗</a>
              </div>
            </Panel>
          </>
        )}
      </div>
      <div className="bx-stack">
        <button className="bx-primary" disabled={busy} onClick={() => start(draft)}>
          Run experiment <Play size={16} />
        </button>
        <fieldset disabled={busy} className="min-w-0">
          <Editor draft={draft} edit={edit} />
        </fieldset>
        <button disabled={busy} onClick={() => start(draft)}>
          Apply & run
        </button>
        <label>
          Replay a passport · JSON up to 4 MiB
          <input
            type="file"
            accept=".json"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (f.size > 4194304) return fail('File exceeds 4 MiB.');
              try {
                start(JSON.parse(await f.text())?.input);
              } catch {
                fail('Cannot read passport JSON.');
              }
            }}
          />
        </label>
      </div>
    </div>
  );
}
