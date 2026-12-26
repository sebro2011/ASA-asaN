import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Body, Observer } from 'astronomy-engine';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight, BookmarkPlus, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  Compass, EyeOff, MapPin, Pause, Play, RotateCcw,
} from 'lucide-react';
import { Link } from '../../app/router';
import { useRecords } from '../../workspace/modules/useRecords';
import { localEvents, lunarEvents, lunarShadow, observingWindow, type LunarEvent } from './eclipse';
import { compassPoint, skyCities, skyPosition, sriLankaDate } from './tonight';
import { useSkyCity } from './useSkyCity';
import './eclipse.css';

const timeZone = 'Asia/Colombo';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const rounded = (time: number) => Math.round(time / 60_000) * 60_000;
const hour = (time: number) => clock.format(rounded(time));

function dateLabel(locale: string, withYear = false) {
  // Some browsers omit Sinhala from their ICU data and silently use English.
  if (locale === 'si' && !Intl.DateTimeFormat.supportedLocalesOf(locale).length) {
    const months = ['ජන', 'පෙබ', 'මාර්', 'අප්‍රේල්', 'මැයි', 'ජූනි', 'ජූලි', 'අගෝ', 'සැප්', 'ඔක්', 'නොවැ', 'දෙසැ'];
    return (time: number) => {
      const [year, month, day] = sriLankaDate(rounded(time)).split('-').map(Number);
      return (withYear ? year + ' ' : '') + months[month - 1] + ' ' + day;
    };
  }
  const formatter = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    timeZone, day: 'numeric', month: 'short', year: withYear ? 'numeric' : undefined,
  });
  return (time: number) => formatter.format(rounded(time));
}

function ShadowMoon({ shadow }: { shadow: ReturnType<typeof lunarShadow> }) {
  const id = useId();
  const { x, y, umbra, penumbra } = shadow;
  const edge = umbra / penumbra;
  return (
    <svg viewBox="-1 -1 2 2" className="eclipse-moon" aria-hidden="true">
      <defs>
        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={x} cy={y} r={penumbra}>
          <stop stopColor="#481720" />
          <stop offset={edge * .58} stopColor="#b84223" />
          <stop offset={edge * .93} stopColor="#ff9659" />
          <stop offset={edge} stopColor="#d87d57" />
          <stop offset={edge + .045} stopColor="#a5a1ad" />
          <stop offset=".83" stopColor="#ece8e5" />
          <stop offset="1" stopColor="white" />
        </radialGradient>
      </defs>
      <image href="/images/orb-luna.webp" x="-1" y="-1" width="2" height="2" />
      <circle r="1" fill={`url(#${id})`} style={{ mixBlendMode: 'multiply' }} />
    </svg>
  );
}

function usePlayback(event: LunarEvent) {
  const [cursor, setCursor] = useState<number>();
  const [playing, play] = useState(false);
  const { start, end, peak } = event;
  const time = cursor ?? peak;
  function seek(value: number) {
    play(false);
    setCursor(value);
  }
  function toggle() {
    // Open at maximum for inspection, then play the entire eclipse on first play.
    if (cursor === undefined || cursor === end) setCursor(start);
    play(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    const step = (end - start) / 400;
    const timer = window.setInterval(() => {
      setCursor(previous => Math.min((previous ?? start) + step, end));
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, start, end]);
  useEffect(() => { if (time === end) play(false); }, [time, end]);
  return { time, playing, seek, toggle };
}

export default function EclipseLab() {
  const { t, i18n } = useTranslation();
  const [city, chooseCity] = useSkyCity();
  const observer = useMemo(() => new Observer(city.latitude, city.longitude, 0), [city]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const year = new Date(now).getUTCFullYear();
  const events = useMemo(() => lunarEvents(year), [year]);
  const groups = useMemo(() => localEvents(events, observer, now), [events, observer, now]);
  const [selected, select] = useState(groups.preferred.peak);
  const event = events.find(item => item.peak === selected) ?? groups.preferred;
  const index = events.indexOf(event);
  const date = dateLabel(i18n.language, true);
  const title = (item: LunarEvent) => date(item.peak) + ' · ' + t('eclipse_' + item.kind);
  const option = (item: LunarEvent) => <option key={item.peak} value={item.peak}>{title(item)}</option>;

  return (
    <section className="eclipse" aria-label={t('lunarEclipses')}>
      <div className="eclipse-toolbar">
        <div className="eclipse-field">
          <CalendarDays size={17} aria-hidden="true" />
          <select aria-label={t('eclipseChoose')} value={event.peak} onChange={e => select(Number(e.target.value))}>
            <optgroup label={t('eclipseFuture')}>{groups.visible.map(option)}</optgroup>
            <optgroup label={t('eclipseUnavailable')}>{groups.hidden.map(option)}</optgroup>
            <optgroup label={t('eclipsePast')}>{groups.past.map(option)}</optgroup>
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </div>
        <button type="button" disabled={!index} aria-label={t('eclipsePrev')} onClick={() => select(events[index - 1].peak)}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <button type="button" disabled={index === events.length - 1} aria-label={t('eclipseNext')} onClick={() => select(events[index + 1].peak)}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <div className="eclipse-field">
          <MapPin size={17} aria-hidden="true" />
          <select aria-label={t('skyCity')} value={city.name} onChange={e => chooseCity(e.target.value)}>
            {skyCities.map(item => <option key={item.name} value={item.name}>{t('sky' + item.name)}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </div>
      </div>
      <Simulation key={event.peak} event={event} observer={observer} city={city.name} now={now} />
      <div className="eclipse-notes">
        <p>{t('eclipse_tell_' + event.kind)}</p>
        <small>{t('eclipseMethod')} <a href="https://science.nasa.gov/moon/eclipses/" target="_blank" rel="noopener noreferrer">
          NASA <ArrowUpRight size={13} aria-hidden="true" />
        </a></small>
      </div>
    </section>
  );
}

interface SimulationProps {
  event: LunarEvent;
  observer: Observer;
  city: string;
  now: number;
}

function Simulation({ event, observer, city, now }: SimulationProps) {
  const { t, i18n } = useTranslation();
  const { time, playing, seek, toggle } = usePlayback(event);
  const lens = useRef<HTMLDivElement>(null);
  const { start, end, contacts } = event;
  const day = useMemo(() => dateLabel(i18n.language), [i18n.language]);
  const stamp = (ms: number) => day(ms) + ' · ' + hour(ms);
  const shadow = lunarShadow(time);
  const coverage = Math.round(shadow.fraction * 100) + '%';
  const { altitude, azimuth } = skyPosition(Body.Moon, observer, time);
  const stages = useMemo(() => contacts.map(contact => ({
    ...contact, altitude: skyPosition(Body.Moon, observer, contact.time).altitude,
    moon: <ShadowMoon shadow={lunarShadow(contact.time)} />,
  })), [contacts, observer]);
  const phase = stages.find(stage => stage.time === time)?.name
    ?? event.phases.findLast(item => time >= item.start && time <= item.end)?.name;
  const firstDay = sriLankaDate(rounded(start));
  const spansMidnight = firstDay !== sriLankaDate(rounded(end));
  const position = altitude < 0 ? t('eclipseBelow')
    : t('skyDir' + compassPoint(azimuth)) + ' · ' + t('skyAltitude') + ' ' + Math.round(altitude) + '°';
  const playLabel = t(playing ? 'eclipsePause' : 'eclipsePlay');
  return (
    <div className="eclipse-layout">
      <div className="eclipse-view">
        <div className="eclipse-coverage">{t('eclipseUmbra')} <b>{coverage}</b></div>
        <div className="eclipse-lens" ref={lens}>
          <ShadowMoon shadow={shadow} />
        </div>
        <div className="eclipse-readings">
          <div>
            <span>{day(time)} · SLST</span>
            <time dateTime={new Date(time).toISOString()}>{hour(time)}</time>
          </div>
          <div>
            <strong>{t('eclipse_' + phase)}</strong>
            <span>
              {altitude < 0 ? <EyeOff size={15} aria-hidden="true" /> : <Compass size={15} aria-hidden="true" />}
              {position}
            </span>
          </div>
        </div>
        <div className="eclipse-player">
          <button type="button" className="bx-primary" aria-label={playLabel} title={playLabel} onClick={toggle}>
            {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
          </button>
          <div className="eclipse-track">
            <div className="eclipse-line" aria-hidden="true">
              {event.phases.map(segment => (
                <i key={segment.name} data-phase={segment.name} style={{ insetInline: (segment.start - start) / (end - start) * 100 + '%' }} />
              ))}
            </div>
            <input type="range" aria-label={t('eclipseTime')}
              aria-valuetext={[stamp(time) + ' SLST', t('eclipse_' + phase), t('eclipseUmbra') + ' ' + coverage, position].join(' · ')}
              min={start} max={end} step="any" value={time} onChange={e => seek(Number(e.target.value))} />
            <div aria-hidden="true"><span>{hour(start)}</span><span>{hour(event.peak)}</span><span>{hour(end)}</span></div>
          </div>
          <button type="button" aria-label={t('eclipseRewind')} title={t('eclipseRewind')} onClick={() => seek(start)}>
            <RotateCcw size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <section className="eclipse-stages">
        <header>
          <h2>{t('eclipseStages')}</h2>
          <small>{spansMidnight && day(start) + ' · '}{t('skyTimeZone')}</small>
        </header>
        {stages.map(stage => (
          <button key={stage.name} type="button" aria-current={stage.time === time ? 'step' : undefined}
            onClick={e => {
              seek(stage.time);
              // A tap near the bottom of a phone can leave the Moon off screen.
              // Keep keyboard focus in the stage list when navigating with Tab.
              if (e.detail && lens.current && lens.current.getBoundingClientRect().top < 80) {
                lens.current.scrollIntoView({ block: 'center', behavior: 'instant' });
              }
            }}>
            {stage.moon}
            <span>{t('eclipse_' + stage.name)}</span>
            <time dateTime={new Date(stage.time).toISOString()} title={stamp(stage.time)}>
              {hour(stage.time)}{sriLankaDate(rounded(stage.time)) !== firstDay && <sup>+1</sup>}
            </time>
            {stage.altitude < 0
              ? <span title={t('eclipseBelow')}><EyeOff size={16} aria-hidden="true" /><span className="sr-only">{t('eclipseBelow')}</span></span>
              : <span><span className="sr-only">{t('skyAltitude')} </span>{Math.round(stage.altitude)}°</span>}
          </button>
        ))}
        <ObservingPlan event={event} observer={observer} city={city} now={now} />
      </section>
    </div>
  );
}

const ObservingPlan = memo(function ObservingPlan({ event, observer, city, now }: SimulationProps) {
  const { t, i18n } = useTranslation();
  const { records, saved, save } = useRecords('plan');
  const visible = useMemo(() => observingWindow(event, observer), [event, observer]);
  const site = t('sky' + city);
  if (!visible) return <p className="eclipse-plan">{t('eclipseHidden', { city: site })}</p>;

  const { start, end } = visible;
  const day = dateLabel(i18n.language);
  const range = day(start) + ' ' + hour(start) + ' – ' +
    (day(start) === day(end) ? '' : day(end) + ' ') + hour(end);
  const id = 'eclipse-' + sriLankaDate(event.peak) + '-' + city;
  const planned = records.some(record => record.id === id);
  function add() {
    save({
      title: t('lunarEclipses') + ' · ' + t('eclipse_' + event.kind),
      date: sriLankaDate(rounded(start)), site,
      targets: t('eclipseWindow') + ' · ' + range + ' SLST',
      status: 'planned', priority: 'medium',
    }, id);
  }
  return (
    <div className="eclipse-plan">
      <small>{t('eclipseWindow')}</small>
      <strong>{range}</strong>
      {planned ? (
        <Link to="/tasks"><Check size={16} aria-hidden="true" />{t('wsMenuTasks')}<ArrowUpRight size={15} aria-hidden="true" /></Link>
      ) : end > now && (
        <button type="button" className="bx-primary" onClick={add}><BookmarkPlus size={16} aria-hidden="true" />{t('skySave')}</button>
      )}
      {!saved && <p role="alert">{t('wsModUnsaved')}</p>}
    </div>
  );
});
