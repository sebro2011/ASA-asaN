import { useEffect, useRef, useState } from 'react';
import { Observer } from 'astronomy-engine';
import { skyPosition, telescopePointing } from './tonight';
import { altitude, figures, project, targets, type Target } from './sky';
import { download, Field, Panel, Plot, Range, Stat } from './controls';

// Wait for pointing controls to settle before requesting a remote image.
// The same field works without WebGL or third-party scripts.
function Survey({ survey, url, target, fov }: { survey: string; url: string; target: Target; fov: number }) {
  const [interactive, toggle] = useState(false);
  const [ready, show] = useState(''),
    [failed, fail] = useState(false);
  useEffect(() => {
    const timeout = setTimeout(() => {
      show(url);
      fail(false);
    }, 400);
    return () => clearTimeout(timeout);
  }, [url]);
  const cutout =
    'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?' +
    new URLSearchParams({
      hips: survey,
      width: '960',
      height: '600',
      fov: String(fov),
      projection: 'TAN',
      coordsys: 'icrs',
      ra: String(target.ra),
      dec: String(target.dec),
      format: 'jpg',
    });
  return (
    <>
      <small>CDS · {survey} · survey imagery</small>
      <div className="bx-actions">
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open Aladin Lite in a new tab ↗
        </a>
        <button onClick={() => toggle(!interactive)}>
          {interactive ? 'Use survey image' : 'Interactive Aladin Lite'}
        </button>
      </div>
      {ready !== url ? (
        <p role="status">Pointing…</p>
      ) : interactive ? (
        <>
          <iframe
            title="CDS Aladin Lite sky atlas"
            className="bx-space"
            src={url}
            sandbox="allow-scripts allow-same-origin"
            referrerPolicy="no-referrer"
          />
          <small>
            Panning leaves the planner fixed. If your browser blocks embedded storage, open Aladin Lite in a
            new tab. Use the survey image without WebGL.
          </small>
        </>
      ) : failed ? (
        <p role="alert">Survey unavailable. Try the finder chart or another band.</p>
      ) : (
        <>
          <img
            className="bx-chart"
            width="960"
            height="600"
            src={cutout}
            referrerPolicy="no-referrer"
            onError={() => fail(true)}
            alt={survey + ' sky survey centered on ' + target.name}
          />
          <small>CDS HiPS2Fits · tangent projection · processed color, for visual inspection only.</small>
        </>
      )}
    </>
  );
}

function Plan({ target, pointing }: { target: Target; pointing: ReturnType<typeof telescopePointing> }) {
  const [lat, setLat] = useState(pointing?.city.latitude ?? 6.9271),
    [lon, setLon] = useState(pointing?.city.longitude ?? 79.8612);
  const [date, setDate] = useState(() => (pointing?.date ?? new Date()).toISOString().slice(0, 16));
  const time = Date.parse(date + 'Z');
  const moving = pointing?.target === target ? pointing.body : null;
  const observer = new Observer(lat, lon, 0);
  const series = Number.isFinite(time) ? Array.from({ length: 97 }, (_, i) => {
    const at = time + i * 900000;
    return moving ? skyPosition(moving, observer, at).altitude : altitude(target, lat, lon, at);
  }) : [];
  const peak = Math.max(...series),
    at = time + series.indexOf(peak) * 900000;
  return (
    <Panel title="Observation planner">
      <div className="bx-grid">
        <Field label="Latitude °" min={-90} max={90} value={lat} set={setLat} />
        <Field label="East longitude °" min={-180} max={180} value={lon} set={setLon} />
      </div>
      <label>
        Start · UTC
        <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {Number.isFinite(time) ? (
        <>
          <Plot data={series} label="Altitude ° · next 24 hours" />
          <p>
            Start {series[0].toFixed(1)}°.{' '}
            {peak <= 0
              ? 'Below horizon all day.'
              : 'Highest sample ' +
                peak.toFixed(1) +
                '° at ' +
                new Date(at).toISOString().slice(0, 16).replace('T', ' ') +
                ' UTC.'}
          </p>
          <button
            onClick={() =>
              download(
                'observing-plan.csv',
                (moving ? 'utc,body,lat_deg,east_lon_deg,alt_deg\n' : 'utc,ra_deg,dec_deg,lat_deg,east_lon_deg,alt_deg\n') +
                  series
                    .map((v, i) =>
                      [new Date(time + i * 900000).toISOString(), ...(moving ? [moving] : [target.ra, target.dec]), lat, lon, v].join(','),
                    )
                    .join('\n'),
                'text/csv',
              )
            }
          >
            Export schedule
          </button>
        </>
      ) : (
        <p>Choose a valid UTC start.</p>
      )}
      <small>
        {moving ? 'Apparent altitude of ' + moving : 'Geometric altitude'} every 15 min. Check darkness, terrain and weather separately.
        Site stays on device.
      </small>
    </Panel>
  );
}

export default function Telescope() {
  const [pointing] = useState(() => telescopePointing(window.location.search));
  const [target, point] = useState<Target>(pointing?.target ?? targets[7]),
    [fov, zoom] = useState(42),
    [lines, overlay] = useState(true);
  const [survey, layer] = useState(''),
    [query, search] = useState('');
  const [gaia, stars] = useState<Target[]>([]),
    [message, status] = useState(''),
    [images, show] = useState<{ title: string; nasaId: string }[]>([]);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function go(t: Target) {
    controller.current?.abort();
    point(t);
    stars([]);
    status('');
    show([]);
  }
  async function load(source: 'gaia' | 'mast' | 'nasa') {
    controller.current?.abort();
    const c = (controller.current = new AbortController());
    status('Searching…');
    show([]);
    stars([]);
    const clean = target.name.split(' · ')[0];
    const params: Record<string, string> =
      source === 'gaia' ? { ra: target.ra.toFixed(7), dec: target.dec.toFixed(7) } : { name: query.trim() };
    const url =
      source === 'nasa'
        ? '/api/nasa-archive?limit=5&q=' + encodeURIComponent(clean)
        : '/api/observatory/catalog?' + new URLSearchParams({ source, ...params });
    try {
      const res = await fetch(url, { signal: c.signal });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (c.signal.aborted) return;
      if (source === 'nasa') {
        show(data.articles);
        status(
          data.articles.length
            ? 'NASA Image Library · keyword matches, including illustrations'
            : 'No NASA matches.',
        );
      } else if (!data.rows.length) status('No catalog matches.');
      else if (source === 'gaia') {
        stars(data.rows);
        zoom(0.38);
        layer('');
        status('Gaia DR3 · 0.1° cone · up to 30 sources by G magnitude · ' + data.fetchedAt);
      } else {
        go(data.rows[0]);
        status('Resolved by MAST · ' + data.fetchedAt);
      }
    } catch {
      if (!c.signal.aborted) status('Service unavailable. The local chart and planner still work.');
    }
  }
  const url =
    'https://aladin.cds.unistra.fr/AladinLite/?' +
    new URLSearchParams({
      target: target.ra + ' ' + target.dec,
      fov: String(fov),
      survey: survey || 'P/DSS2/color',
    });
  const hits = targets.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="bx-split">
      <div className="bx-stack">
        <Panel title={target.name}>
          {pointing?.target === target && (
            <p>
              {pointing.city.name} · {pointing.date.toISOString().slice(0, 16).replace('T', ' ')} UTC.
              The finder marks the predicted position. Survey images show the background sky.
            </p>
          )}
          <div className="bx-actions">
            {[
              ['', 'Finder chart'],
              ['P/DSS2/color', 'Optical'],
              ['P/2MASS/color', 'Near IR'],
              ['P/AllWISE/color', 'Mid IR'],
            ].map(([id, label]) => (
              <button key={id} aria-pressed={id === survey} onClick={() => layer(id)}>
                {label}
              </button>
            ))}
          </div>
          {survey ? (
            <Survey survey={survey} target={target} fov={fov} url={url} />
          ) : (
            <svg
              viewBox="0 0 720 460"
              className="bx-chart"
              role="group"
              aria-label="ICRS finder chart. North up, east left"
            >
              <path d="M360 0V460 M0 230H720" stroke="#65daff44" strokeDasharray="3 6" />
              {[55, 110, 165, 220].map((r) => (
                <circle key={r} cx={360} cy={230} r={r} stroke="#629ad745" fill="none" />
              ))}
              {lines &&
                figures.flatMap((ids, i) =>
                  ids.slice(1).map((id, j) => {
                    const start = project(target, targets[ids[j]], fov),
                      end = project(target, targets[id], fov);
                    return start && end ? (
                      <line
                        key={i + '-' + j}
                        x1={start[0]}
                        y1={start[1]}
                        x2={end[0]}
                        y2={end[1]}
                        stroke="#6898bf"
                        strokeWidth={1.5}
                      />
                    ) : null;
                  }),
                )}
              {[...targets, ...gaia].map((t, i) => {
                const pt = project(target, t, fov);
                if (!pt || pt[0] < 0 || pt[0] > 720 || pt[1] < 0 || pt[1] > 460) return null;
                const [x, y] = pt;
                return (
                  <g
                    key={i}
                    role="button"
                    aria-label={'Center on ' + t.name}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        go(t);
                      }
                    }}
                    onClick={() => go(t)}
                    style={{ cursor: 'pointer' }}
                  >
                    <title>{t.name}</title>
                    <circle cx={x} cy={y} r={9} fill="#8ac5ff20" />
                    <circle
                      cx={x}
                      cy={y}
                      r={t.magnitude == null ? 4 : Math.max(2, 6 - t.magnitude / 4)}
                      fill="#f0fbff"
                    />
                    {i < targets.length && (
                      <text x={x + 10} y={y - 6} fill="#c2daf3" fontSize="13">
                        {t.name.split(' · ')[0]}
                      </text>
                    )}
                  </g>
                );
              })}
              <circle cx="360" cy="230" r="14" fill="none" stroke="#ffd391" strokeWidth="2" />
              <text x="24" y="34" fill="#b3eafe" fontSize="15">
                N ↑　E ←
              </text>
            </svg>
          )}
          <Range label="Field width" min={0.1} max={100} step={0.01} value={fov} set={zoom} unit="°" />
          {!survey && (
            <label className="bx-check">
              <input type="checkbox" checked={lines} onChange={() => overlay(!lines)} />
              Orion, Andromeda & Big Dipper lines
            </label>
          )}
          <p>
            Reference chart · selected ICRS positions, rounded. Select a point or use the target list. Survey
            layers send the target to CDS.
          </p>
          <div className="bx-actions">
            <button onClick={() => load('gaia')}>Query Gaia DR3</button>
            <button onClick={() => load('nasa')}>NASA images</button>
            {!survey && (
              <a href={url} target="_blank" rel="noopener noreferrer">
                Open Aladin Lite ↗
              </a>
            )}
          </div>
          <p role="status">{message}</p>
          {gaia.length > 0 && (
            <div className="bx-list">
              {gaia.map((t) => (
                <button key={t.name} onClick={() => go(t)}>
                  {t.name} · G {t.magnitude?.toFixed(2) ?? '—'}
                </button>
              ))}
            </div>
          )}
          {images.map((i) => (
            <a
              key={i.nasaId}
              href={'https://images.nasa.gov/details/' + encodeURIComponent(i.nasaId)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {i.title} ↗
            </a>
          ))}
        </Panel>
      </div>
      <div className="bx-stack">
        <Panel title="Point telescope">
          <label>
            Find a star or galaxy
            <input
              type="search"
              maxLength={64}
              placeholder="M31, Sirius, Vega…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Catalog targets"
            value=""
            onChange={(e) => {
              go(hits[+e.target.value]);
              zoom(42);
              search('');
            }}
          >
            <option value="" disabled>
              {hits.length} local targets
            </option>
            {hits.map((t, i) => (
              <option value={i} key={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            disabled={!/^[A-Za-z0-9][A-Za-z0-9 +.\-]{0,63}$/.test(query.trim())}
            onClick={() => load('mast')}
          >
            Resolve with MAST
          </button>
          <div className="bx-grid">
            <Field
              label="RA · degrees"
              min={0}
              max={360}
              value={target.ra}
              set={(ra) => go({ ra, dec: target.dec, name: 'Custom field' })}
            />
            <Field
              label="Dec · degrees"
              min={-90}
              max={90}
              value={target.dec}
              set={(dec) => go({ dec, ra: target.ra, name: 'Custom field' })}
            />
          </div>
          <Stat name="Right ascension">{(target.ra / 15).toFixed(5)} h</Stat>
        </Panel>
        <Plan target={target} pointing={pointing} />
      </div>
    </div>
  );
}
