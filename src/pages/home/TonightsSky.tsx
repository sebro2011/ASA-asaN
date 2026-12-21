import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, BookmarkPlus, Check, ChevronDown, ChevronRight, MapPin, MoonStar, Telescope } from 'lucide-react';
import { Link } from '../../app/router';
import { compassPoint, skyCities, sriLankaDate, telescopeHref, tonight, type SkyTarget } from '../../features/beyond/tonight';
import { useRecords } from '../../workspace/modules/useRecords';
import './tonightsSky.css';

const cityKey = 'cosmora_sky_city';
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function initialCity() {
  try {
    const name = localStorage.getItem(cityKey);
    return skyCities.find(city => city.name === name) ?? skyCities[0];
  } catch {
    return skyCities[0];
  }
}

function AltitudeChart({ target }: { target: SkyTarget }) {
  const { t } = useTranslation();
  const gradient = useId();
  const clip = useId();
  const { samples, best } = target;
  const start = samples[0].time;
  const end = samples[samples.length - 1].time;
  const x = (time: number) => 36 + 426 * (time - start) / (end - start);
  const y = (degrees: number) => 145 - degrees * 1.4;
  const points = samples.map(sample => x(sample.time) + ',' + y(sample.altitude)).join(' ');
  const hour = 3600000;
  const midnight = Date.parse(sriLankaDate(end) + 'T00:00:00+05:30');

  return (
    <svg viewBox="0 0 476 176" className="tonight-chart" role="img"
      aria-label={t('skyChart', {
        name: t('wsBody' + target.body), time: clock.format(best.time), altitude: Math.round(best.altitude),
      })}>
      <defs>
        <linearGradient id={gradient} x2="0" y2="1">
          <stop stopColor="#76ceff" stopOpacity=".42" />
          <stop offset="1" stopColor="#649bff" stopOpacity=".04" />
        </linearGradient>
        <clipPath id={clip}><rect x="36" y="10" width="426" height="135" /></clipPath>
      </defs>
      {[0, 30, 60, 90].map(degrees => (
        <g key={degrees}>
          <text x="27" y={y(degrees) + 4} textAnchor="end">{degrees}°</text>
          <path d={'M36 ' + y(degrees) + 'h426'} stroke="#bfd4ff40" strokeDasharray={degrees ? '3 5' : undefined} />
        </g>
      ))}
      {[-4, -2, 0, 2, 4].map(offset => {
        const time = midnight + offset * hour;
        return <text key={offset} x={x(time)} y="167" textAnchor="middle">{clock.format(time)}</text>;
      })}
      <g clipPath={'url(#' + clip + ')'}>
        <polygon points={'36,145 ' + points + ' 462,145'} fill={'url(#' + gradient + ')'} />
        <polyline points={points} fill="none" stroke="#87d9ff" strokeWidth="2.5" />
      </g>
      <line x1={x(best.time)} x2={x(best.time)} y1={y(best.altitude)} y2="145" stroke="#daeeff" strokeDasharray="3 4" />
      <circle cx={x(best.time)} cy={y(best.altitude)} r="10" fill="#86d6ff40" />
      <circle cx={x(best.time)} cy={y(best.altitude)} r="4.5" fill="white" stroke="#89dbff" strokeWidth="2" />
    </svg>
  );
}

export default function TonightsSky() {
  const { t, i18n } = useTranslation();
  const [city, setCity] = useState(initialCity);
  const [now, setNow] = useState(Date.now);
  const [selected, setSelected] = useState<SkyTarget['body']>();
  const { records, save, saved } = useRecords('plan');
  const sky = useMemo(() => tonight(city, now), [city, now]);
  const day = new Intl.DateTimeFormat(i18n.language, { timeZone: 'Asia/Colombo', day: 'numeric', month: 'short' });

  useEffect(() => {
    if (window.location.hash === '#tonights-sky') document.getElementById('tonights-sky')?.scrollIntoView();
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  if (!sky) return <p role="status">{t('skyTonight')} · {t('stateUnavailable')}</p>;
  const target = sky.targets.find(item => item.body === selected) ?? sky.targets[0];
  const recordId = target && ['sky', sriLankaDate(sky.start), city.name, target.body].join('-');
  const planned = records.some(record => record.id === recordId);
  const direction = (item: SkyTarget) => t('skyDir' + compassPoint(item.best.azimuth));
  const bodyName = (item: SkyTarget) => t('wsBody' + item.body);
  const cityName = t('sky' + city.name);

  function addToPlan() {
    const time = clock.format(target.best.time) + ' SLST';
    save({
      title: bodyName(target) + ' · ' + time,
      date: sriLankaDate(target.best.time),
      site: cityName,
      targets: [bodyName(target), time, direction(target), t('skyAltitude') + ' ' + Math.round(target.best.altitude) + '°'].join(' · '),
      status: 'planned',
      priority: 'medium',
    }, recordId);
  }

  return (
    <section className="tonight lg-surface" aria-labelledby="tonight-title" data-no-swipe="">
      <div className="tonight-head">
        <div className="tonight-title">
          <h2 id="tonight-title"><MoonStar size={25} aria-hidden="true" />{t('skyTonight')}</h2>
          <p>{day.format(sky.start)} – {day.format(sky.end)} · {t('skyTimeZone')}</p>
        </div>
        <dl className="tonight-moon">
          {([['skyRise', sky.moonrise], ['skySet', sky.moonset]] as const).map(([label, date]) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>{date ? <>{clock.format(date)} <small>{day.format(date)}</small></> : '—'}</dd>
            </div>
          ))}
        </dl>
        <label className="tonight-city">
          <MapPin size={16} aria-hidden="true" />
          <select aria-label={t('skyCity')} value={city.name} onChange={event => {
            const next = skyCities.find(item => item.name === event.target.value);
            if (!next) return;
            setCity(next);
            try { localStorage.setItem(cityKey, next.name); } catch { /* Keep the in-memory selection. */ }
          }}>
            {skyCities.map(item => <option key={item.name} value={item.name}>{t('sky' + item.name)}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
      </div>

      {target ? (
        <div className="tonight-body">
          <div className="tonight-options">
            <h3>{t('skyBestTimes')}</h3>
            {sky.targets.map(item => (
              <button key={item.body} type="button" aria-pressed={item === target} onClick={() => setSelected(item.body)}>
                <span aria-hidden="true" className="tonight-orb" data-body={item.body} />
                <strong>{bodyName(item)}</strong>
                <span>{direction(item)}</span>
                <time dateTime={new Date(item.best.time).toISOString()}>{clock.format(item.best.time)}</time>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="tonight-detail">
            <div aria-live="polite" aria-atomic="true">
              <h3>{bodyName(target)} · {day.format(target.best.time)} · {clock.format(target.best.time)}</h3>
              <p>{direction(target)} ({Math.round(target.best.azimuth) % 360}°) · {t('skyAltitude')} {Math.round(target.best.altitude)}°</p>
            </div>
            <AltitudeChart target={target} />
            <div className="tonight-actions">
              {planned ? (
                <Link to="/tasks" className="lg-btn lg-btn--primary cosmora-primary">
                  <Check size={16} aria-hidden="true" />{t('wsMenuTasks')}<ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              ) : (
                <button type="button" className="lg-btn lg-btn--primary cosmora-primary" onClick={addToPlan}>
                  <BookmarkPlus size={16} aria-hidden="true" />{t('skySave')}
                </button>
              )}
              <a href={telescopeHref(city, target)} className="lg-btn lg-surface">
                <Telescope size={16} aria-hidden="true" />{t('skyTelescope')}<ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
            <span className="sr-only" role="status">{planned ? t('wsModDeviceNote') : ''}</span>
            {!saved && <p role="alert">{t('wsModUnsaved')}</p>}
          </div>
        </div>
      ) : <p role="status">{t('skyEmpty')}</p>}
      <p className="tonight-note">{t('skyMethod')}</p>
    </section>
  );
}
