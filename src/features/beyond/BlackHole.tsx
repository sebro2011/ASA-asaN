import { useEffect, useMemo, useRef, useState } from 'react';
import { Field, fmt, Panel, Range, Stat } from './controls';
import { kerr, lensTable, photon } from './relativity';

function Disk({ angle, isco, lite }: { angle: number; isco: number; lite: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const table = useMemo(lensTable, []);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const w = (canvas.width = lite ? 460 : 1000),
      h = (canvas.height = w * 0.6);
    const img = ctx.createImageData(w, h);
    const angleRad = (angle * Math.PI) / 180;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const X = ((x - w / 2) * 38) / w,
          Y = ((y - h / 2) * 38) / w;
        const b = Math.hypot(X, Y),
          bi = Math.floor(40 * b),
          db = b * 40 - bi;
        const start = (Math.atan2(Math.cos(angleRad) * b, Math.sin(angleRad) * Y) * 160) / Math.PI;
        const idx = 4 * (y * w + x);
        let flux = 0;
        for (let j = start; j < 479; j += 160) {
          const index = bi * 480 + Math.floor(j),
            dt = j % 1;
          if (!table[index] || !table[index + 1] || !table[index + 480] || !table[index + 481]) continue;
          const r =
            (1 - db) * (table[index] * (1 - dt) + table[index + 1] * dt) +
            db * (table[index + 480] * (1 - dt) + table[index + 481] * dt);
          if (r < isco || r > 24) continue;
          const structure =
            1 +
            0.17 * Math.sin(r * 16 + Math.sin(12 * r)) +
            0.1 * Math.sin(49 * r + X) +
            0.06 * Math.cos(77 * r + Y);
          flux =
            structure *
            Math.pow(isco / r, 1.9) *
            Math.min(1, (r - isco) * 1.7) *
            (1 - (0.55 * X) / r) *
            Math.min(1, (24 - r) / 6);
          break;
        }
        const ring = Math.exp(-Math.abs(b - Math.sqrt(27)) * 12);
        const f = flux * 1.75 + ring * 0.92;
        img.data[idx] = 255 * (1 - Math.exp(-3 * f));
        img.data[idx + 1] = 245 * (1 - Math.exp(-1.4 * f));
        img.data[idx + 2] = 228 * (1 - Math.exp(-0.78 * f));
        img.data[idx + 3] = b < Math.sqrt(27) ? 255 : Math.min(255, f * 750);
      }
    ctx.putImageData(img, 0, 0);
  }, [angle, isco, lite, table]);
  return (
    <canvas
      className="bx-space"
      aria-label="Lensed illustration of a thin accretion disk and its higher images"
      role="img"
      ref={ref}
    />
  );
}

export default function BlackHole({ lite }: { lite: boolean }) {
  const [mass, m] = useState(10),
    [spin, a] = useState(0.65),
    [radius, r] = useState(6),
    [angle, i] = useState(78),
    [impact, b] = useState(5.5);
  const { rg, outer, isco, lapse } = kerr(mass, spin, radius);
  const ray = useMemo(() => photon(spin, impact), [spin, impact]);
  return (
    <div className="bx-split">
      <div className="bx-stack">
        <Panel title={spin ? 'Kerr · rotating' : 'Schwarzschild · nonrotating'}>
          <Disk angle={angle} isco={isco} lite={lite} />
          <div className="bx-stats">
            <Stat name="Horizon radius">{fmt(outer * rg)} km</Stat>
            <Stat name="Prograde ISCO">{fmt(isco)} rɡ</Stat>
            <Stat name="Local hour">{fmt(1 / lapse)} h afar</Stat>
          </div>
          <p>
            The luminous arc shows the far side of the disk bent into view. The central shadow appears larger
            than the event horizon. This illustration uses Schwarzschild bending for all spins, an inner edge
            at the prograde ISCO and artistic brightness.
          </p>
        </Panel>
        <Panel title={'Equatorial photon · ' + ray.outcome}>
          <svg
            className="bx-space"
            role="img"
            aria-label={'Horizon and photon trajectory. ' + ray.outcome}
            viewBox="-20 -10 40 20"
          >
            {[5, 10, 15].map((d) => (
              <circle key={d} r={d} fill="none" stroke="#ffffff33" strokeWidth=".04" />
            ))}
            <circle r="2" stroke="#f99557" strokeDasharray=".3 .2" fill="#fa80331f" strokeWidth=".08" />
            <circle r={outer} fill="black" stroke="#ffca8e" strokeWidth=".1" />
            <polyline
              points={ray.points.map(([x, y]) => [-x, y].join(',')).join(' ')}
              fill="none"
              stroke="#6ae6ff"
              strokeWidth=".1"
            />
          </svg>
          <Range
            label="Signed impact parameter"
            min={-9}
            max={9}
            step={0.01}
            value={impact}
            set={b}
            unit="rɡ"
          />
          <p>
            Incoming from the left at 50 rɡ. The gold circle marks the horizon, the dashed circle the
            equatorial static limit. Rings are 5 rɡ apart. Try zero spin and sweep across 3√3 rɡ to see
            capture switch to escape.
          </p>
        </Panel>
      </div>
      <div className="bx-stack">
        <Panel title="Spacetime">
          <div className="bx-actions">
            <button onClick={() => a(0)} aria-pressed={!spin}>
              Schwarzschild
            </button>
            <button aria-pressed={!!spin} onClick={() => a(0.9)}>
              Kerr
            </button>
          </div>
          <Field label="Mass · solar masses" min={1} max={1e11} value={mass} set={m} />
          <Range label="Spin a*" min={0} max={0.998} step={0.001} value={spin} set={a} />
          <Range label="Disk inclination" min={0} max={88} value={angle} set={i} unit="°" />
          <p>
            One gravitational radius rɡ = GM/c² = {fmt(rg)} km. Increasing mass scales all lengths together.
            Spin moves the horizon inward in these coordinates.
          </p>
        </Panel>
        <Panel title="Time dilation">
          <Range label="Clock radius" min={2.01} max={40} step={0.01} value={radius} set={r} unit="rɡ" />
          <Stat name="Local seconds per distant second">{fmt(lapse)}</Stat>
          <p>
            A supported, locally nonrotating clock on the equator at {fmt(radius * rg)} km. Frame dragging
            carries it around the hole.
          </p>
          <details>
            <summary>How does the clock work?</summary>
            <p>
              In units of rɡ, the lapse is √[(r² − 2r + a²) / (r² + a² + 2a²/r)]. At zero spin this reduces to
              √(1 − 2/r). The calculation compares proper time to coordinate time at infinity.
            </p>
          </details>
        </Panel>
      </div>
    </div>
  );
}
