import { useEffect, useRef, useState } from 'react';
import { Panel, Plot, Stat, Range, fmt } from './controls';
import { age, approach, binary, circularSpeed, dock, impactEnergy, planet } from './physics';
import { SPACE_MISSIONS } from '../../data/missions';
import { BODY_CATALOG } from '../../lib/realityFork/baseline';
import type { AppLanguage } from '../../i18n';

export function TimeMachine() {
  const [z, Z] = useState(2),
    [h, H] = useState(67.4),
    [m, M] = useState(0.315);
  const then = age(z, h, m),
    now = age(0, h, m);
  return (
    <Panel title="Cosmic Time Machine">
      <div className="bx-stats">
        <Stat name="Cosmic age">{fmt(then)} Gyr</Stat>
        <Stat name="Lookback">{fmt(now - then)} Gyr</Stat>
        <Stat name="Scale a">{fmt(1 / (1 + z))}</Stat>
      </div>
      <Plot
        label="Age in Gyr · redshift 0 → 20"
        data={Array.from({ length: 201 }, (_, i) => age(i / 10, h, m))}
        cursor={z * 10}
      />
      <Range label="Redshift z" min={0} max={20} step={0.1} value={z} set={Z} />
      <div className="bx-grid">
        <Range label="H₀ · km/s/Mpc" min={50} max={90} step={0.1} value={h} set={H} />
        <Range label="Matter fraction Ωₘ" min={0.1} max={0.6} step={0.005} value={m} set={M} />
      </div>
      <p>
        Flat matter + Λ model. Radiation and curvature omitted. Light emitted at {fmt(then)} billion years
        reaches us stretched by {fmt(1 + z)}× today.
      </p>
    </Panel>
  );
}

export function Galaxy() {
  const [mass, set] = useState(100),
    [radius, r] = useState(8),
    [core, c] = useState(3);
  const v = circularSpeed(radius, mass, core);
  return (
    <Panel title="Galaxy Explorer">
      <div className="bx-stats">
        <Stat name="Circular speed">{fmt(v)} km/s</Stat>
        <Stat name="Orbit period">{fmt((6143.65 * radius) / v)} Myr</Stat>
      </div>
      <Plot
        label="Circular speed · 0 to 50 kpc"
        data={Array.from({ length: 501 }, (_, i) => circularSpeed(i / 10, mass, core))}
        cursor={radius * 10}
      />
      <Range label="Stellar orbit" min={0.1} max={50} step={0.1} unit="kpc" value={radius} set={r} />
      <Range label="Total mass" min={1} max={1000} unit="billion M☉" value={mass} set={set} />
      <Range label="Plummer scale" min={0.1} max={10} step={0.1} unit="kpc" value={core} set={c} />
      <p>
        Spherical Plummer mass model, v² = GMr²/(r² + b²)³ᐟ². The outer speed falls as r⁻¹ᐟ². Explore actual
        imaging of M31, M33, M51, M81 or M87 with the telescope.
      </p>
      <a href="#telescope">View survey imagery ↗</a>
    </Panel>
  );
}

export function Creator() {
  const [mass, m] = useState(1),
    [radius, r] = useState(1),
    [au, d] = useState(1),
    [albedo, a] = useState(0.3),
    [luminosity, l] = useState(1);
  const p = planet(mass, radius, au, albedo, luminosity);
  return (
    <div className="bx-split">
      <Panel title="Hypothetical exoplanet">
        <div className="bx-planet bx-space">
          <div
            style={{
              width: 20 + radius * 4 + '%',
              backgroundColor:
                'hsl(' + Math.max(5, 235 - p.temperature * 0.42) + ' 52% ' + (albedo * 42 + 28) + '%)',
            }}
          />
        </div>
        <div className="bx-stats">
          <Stat name="Equilibrium">{fmt(p.temperature)} K</Stat>
          <Stat name="Gravity">{fmt(p.g)} m/s²</Stat>
          <Stat name="Irradiance">{fmt(p.flux)} W/m²</Stat>
        </div>
        <p>
          Uniform reradiation with unit emissivity. Color is illustrative. No greenhouse effect or
          habitability prediction.
        </p>
        <a href="/explore/exoplanets">Compare NASA archive planets ↗</a>
      </Panel>
      <Panel title="World parameters">
        <Range label="Mass · Earths" min={0.1} max={50} step={0.1} value={mass} set={m} />
        <Range label="Radius · Earths" min={0.3} max={12} step={0.1} value={radius} set={r} />
        <Range label="Orbit" min={0.05} max={10} step={0.05} unit="AU" value={au} set={d} />
        <Range label="Bond albedo" min={0} max={0.95} step={0.01} value={albedo} set={a} />
        <Range label="Star luminosity" min={0.05} max={10} step={0.05} unit="L☉" value={luminosity} set={l} />
      </Panel>
    </div>
  );
}

export function Impact() {
  const [diameter, d] = useState(50),
    [speed, v] = useState(18),
    [density, p] = useState(3000);
  const result = impactEnergy(diameter, density, speed);
  return (
    <Panel title="Asteroid impact energy">
      <div className="bx-stats">
        <Stat name="Mass">{fmt(result.mass)} kg</Stat>
        <Stat name="Kinetic energy">{fmt(result.joules)} J</Stat>
        <Stat name="TNT equivalent">{fmt(result.mt)} Mt</Stat>
      </div>
      <Plot
        label="Energy (Mt) vs diameter · 0 to twice current"
        data={Array.from({ length: 101 }, (_, i) => impactEnergy((i * diameter) / 50, density, speed).mt)}
        cursor={50}
      />
      <Range label="Diameter" min={1} max={2000} unit="m" value={diameter} set={d} />
      <Range label="Speed" min={11} max={72} step={0.5} unit="km/s" value={speed} set={v} />
      <Range label="Density" min={500} max={8000} step={50} unit="kg/m³" value={density} set={p} />
      <p>Spherical impactor · E = πρD³v²/12. No atmospheric losses, damage model or forecast.</p>
      <a href="/explore/asteroids">View observed close approaches ↗</a>
    </Panel>
  );
}

export function Mission({ lang }: { lang: AppLanguage }) {
  const [id, select] = useState(0),
    [index, step] = useState(0);
  const mission = SPACE_MISSIONS[id],
    phase = mission.steps[index];
  return (
    <Panel title="Mission Control Center">
      <select
        aria-label="Mission"
        value={id}
        onChange={(e) => {
          select(+e.target.value);
          step(0);
        }}
      >
        {SPACE_MISSIONS.map((m, i) => (
          <option value={i} key={m.id}>
            {m.name[lang]} · {m.year}
          </option>
        ))}
      </select>
      <p>{mission.summary[lang]}</p>
      {phase && (
        <>
          <h3>{phase.title[lang]}</h3>
          <p>{phase.description[lang]}</p>
          <Range
            label="Mission phase"
            min={1}
            max={mission.steps.length}
            value={index + 1}
            set={(i) => step(i - 1)}
          />
        </>
      )}
      <small>Curated mission sequence · plans may change. No live spacecraft commands.</small>
      <div className="bx-actions">
        <a href="/explore/iss">Orbital tracker ↗</a>
        <a href="/explore/launch">Launch simulator ↗</a>
        <a href="#weather">Space weather ↗</a>
        <a href="#training">Docking drill ↗</a>
      </div>
    </Panel>
  );
}

export function Training() {
  const [s, set] = useState(approach);
  const done = s.range <= 0 || s.time >= 60;
  return (
    <Panel title="Astronaut training · docking">
      <svg className="bx-space" viewBox="0 0 680 175" role="img" aria-label={'Range ' + s.range + ' meters'}>
        <path d="M50 88H610" stroke="#70dbf6" strokeDasharray="4 5" />
        <g transform="translate(610 88)">
          <path fill="#3972b7" d="M-22-74h44v148h-44z" />
          <path fill="#dfecfe" d="M-30-18h75v36h-75z M-28-48h56v6h-56z M-28 42h56v6h-56z" />
        </g>
        <g transform={'translate(' + (580 - Math.min(20, s.range) * 25) + ' 88)'}>
          <path d="M-45-18h25L0-6V6l-20 12h-25z" fill="#f5eee0" />
          <path fill="#e39259" d="M-50-14h8v28h-8z" />
          <circle cx="-26" r="6" fill="#32445b" />
        </g>
      </svg>
      <div className="bx-stats">
        <Stat name="Distance">{s.range} m</Stat>
        <Stat name="Closing speed">{s.speed} m/s</Stat>
        <Stat name="Pulses left">{s.fuel}</Stat>
        <Stat name="Time">{s.time} s</Stat>
      </div>
      <p role="status">
        {done
          ? s.range
            ? 'Timeout'
            : s.speed <= 0.2
              ? 'Soft dock achieved'
              : 'Hard contact. Brake earlier.'
          : 'Reach the station within 60 s at ≤ 0.2 m/s. Each pulse changes closing speed by 0.1 m/s before two seconds of drift. One-dimensional training model.'}
      </p>
      <div className="bx-actions">
        {[-1, 0, 1].map((n) => (
          <button disabled={done || Math.abs(n) > s.fuel} key={n} onClick={() => set(dock(s, n))}>
            {['Brake', 'Coast', 'Thrust'][n + 1]}
          </button>
        ))}
        <button onClick={() => set(approach)}>Reset drill</button>
      </div>
      <a href="/explore/quiz">Space trivia ↗</a>
    </Panel>
  );
}

export function Waves({ sound = false }: { sound?: boolean }) {
  const [m1, a] = useState(30),
    [m2, b] = useState(20),
    [dist, d] = useState(400),
    [frequency, f] = useState(35);
  const [body, set] = useState(2),
    [error, fail] = useState('');
  const audio = useRef<AudioContext | null>(null);
  function stop() {
    const c = audio.current;
    audio.current = null;
    if (c && c.state !== 'closed') void c.close();
  }
  useEffect(() => stop, []);
  const binaryState = binary(m1, m2, frequency, dist);
  const { strain, seconds, chirp, cutoff } = binaryState;
  const world = BODY_CATALOG[body + 1];
  const tone = (220 * Math.sqrt(1.3271244e20 / world.meanSemiMajorAxis_m! ** 3)) / 1.991e-7;
  const valid = sound || frequency < cutoff;
  async function listen() {
    stop();
    fail('');
    try {
      const c = (audio.current = new AudioContext());
      await c.resume();
      if (c !== audio.current) return;
      const osc = c.createOscillator(),
        gain = c.createGain(),
        t = c.currentTime;
      osc.frequency.value = sound ? tone : frequency;
      if (!sound) osc.frequency.exponentialRampToValueAtTime(cutoff, t + 2);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.08);
      gain.gain.linearRampToValueAtTime(0, t + 2);
      osc.connect(gain).connect(c.destination);
      osc.onended = () => {
        if (c === audio.current) stop();
      };
      osc.start();
      osc.stop(t + 2);
    } catch {
      fail('Audio unavailable. The waveform remains usable.');
      stop();
    }
  }
  return (
    <Panel title={sound ? 'Cosmic Sound Lab' : 'Gravitational Wave Lab'}>
      {sound ? (
        <>
          <select aria-label="Orbit" value={body} onChange={(e) => set(+e.target.value)}>
            {BODY_CATALOG.slice(1).map((v, i) => (
              <option key={v.id} value={i}>
                {v.name}
              </option>
            ))}
          </select>
          <Stat name="Mapped orbital frequency">{fmt(tone)} Hz</Stat>
          <p>
            Keplerian frequencies shifted into hearing range, Earth ≈ 220 Hz. Synthetic tones, no space
            recordings.
          </p>
        </>
      ) : (
        <>
          <div className="bx-grid">
            <Range label="Mass A" min={1} max={60} unit="M☉" value={m1} set={a} />
            <Range label="Mass B" min={1} max={60} unit="M☉" value={m2} set={b} />
            <Range label="Wave frequency" min={10} max={150} unit="Hz" value={frequency} set={f} />
            <Range label="Distance" min={10} max={1000} unit="Mpc" value={dist} set={d} />
          </div>
          <div className="bx-stats">
            <Stat name="Chirp mass">{fmt(chirp)} M☉</Stat>
            <Stat name="Optimal strain">{valid ? fmt(strain) : '—'}</Stat>
            <Stat name="Formal time to merger">{valid ? fmt(seconds) + ' s' : '—'}</Stat>
          </div>
          <p>
            {valid
              ? 'Leading-order circular inspiral. Tone sweeps exponentially to the approximate cutoff over 2 seconds.'
              : 'Lower the frequency below the approximate ISCO cutoff.'}{' '}
            Cutoff {fmt(cutoff)} Hz. No spin or redshift.
          </p>
        </>
      )}
      {valid && (
        <Plot
          label={sound ? 'Tone · first 10 ms' : 'Instantaneous strain · 100 ms'}
          data={Array.from(
            { length: 501 },
            (_, i) =>
              Math.sin(((2 * Math.PI * i) / 500) * (sound ? 0.01 * tone : 0.1 * frequency)) *
              (sound ? 1 : strain),
          )}
        />
      )}
      <div className="bx-actions">
        <button className="bx-primary" disabled={!valid} onClick={listen}>
          Play tone
        </button>
        <button onClick={stop}>Stop audio</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}
