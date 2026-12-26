import { Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight,
  Orbit,
  Eclipse,
  Telescope as Scope,
  BrainCircuit,
  Blocks,
  Sun,
  Moon,
  LayoutGrid,
} from 'lucide-react';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { useDevicePerformance } from '../../hooks/useDevicePerformance';
import { useTheme, THEME_STORAGE_KEY } from '../../app/theme';
import type { AppLanguage } from '../../i18n';
import type { Result } from './universe';
import { registerUnsavedDraft, clearUnsavedDraft } from '../../lib/pwaUpdate';
import { landing } from './colony';
import './labs.css';

const Universe = lazyWithRetry(() => import('./Universe'));
const BlackHole = lazyWithRetry(() => import('./BlackHole'));
const Telescope = lazyWithRetry(() => import('./Telescope'));
const Scientist = lazyWithRetry(() => import('./Scientist'));
const Mars = lazyWithRetry(() => import('./Mars'));
const Community = lazyWithRetry(() => import('./ResearchCommunity'));
const Weather = lazyWithRetry(() => import('../../components/SolarWeather.jsx'));
const GravityLab = lazyWithRetry(() => import('./GravityLab'));
const EclipseLab = lazyWithRetry(() => import('./EclipseLab'));
const More = lazyWithRetry(() => import('./MoreLabs'));

const labs = [
  ['universe', 'Universe X', 'Universe Sandbox · N-body dynamics', Orbit],
  ['black-hole', 'Black holes', 'Black Hole Simulator · relativity', Eclipse],
  ['telescope', 'Telescope', 'Virtual Telescope · survey atlas', Scope],
  ['nova', 'NOVA Scientist', 'Local analysis & research', BrainCircuit],
  ['mars', 'Mars Colony', 'Colony builder · survival model', Blocks],
  ['eclipses', 'Lunar eclipses', 'Moon · Earth’s shadow · Sri Lanka'],
  ['gravity', 'Gravity Lab', 'Compare a jump on Earth and another world'],
  ['time', 'Cosmic Time Machine', 'Expansion history'],
  ['galaxy', 'Galaxy Explorer', 'Mass & rotation'],
  ['planet', 'Exoplanet Creator', 'Surface gravity & radiation'],
  ['impact', 'Asteroid Impact Simulator', 'Kinetic energy'],
  ['mission', 'Mission Control Center', 'Historical mission sequences'],
  ['weather', 'Space Weather Center', 'NOAA observations & scenarios'],
  ['training', 'Virtual Astronaut Training', 'Docking simulator'],
  ['waves', 'Gravitational Wave Lab', 'Binary inspiral'],
  ['sound', 'Cosmic Sound Lab', 'Orbital sonification'],
  ['community', 'Research Community', 'Research notes & science groups'],
] as const;
function current() {
  return labs.find((item) => item[0] === window.location.hash.slice(1)) ?? labs[0];
}

export default function ScienceLabs({ lang }: { lang: AppLanguage }) {
  const { t } = useTranslation();
  const [item, select] = useState(current),
    [result, save] = useState<Result>(),
    [base, update] = useState(landing);
  const [id, name, description] = item;
  const [search, setSearch] = useState('');
  const tr = (en: string, si: string, ta: string) => lang === 'si' ? si : lang === 'ta' ? ta : en;
  const labTitle = (slug: string, title: string) => {
    if (slug === 'eclipses') return t('lunarEclipses');
    return slug === 'gravity' ? tr(title, 'ගුරුත්ව පරීක්ෂණය', 'ஈர்ப்பு ஆய்வகம்') : title;
  };
  const labHint = (slug: string, hint: string) => {
    if (slug === 'eclipses') return t('lunarEclipsesHint');
    return slug === 'gravity' ? tr(hint, 'පෘථිවියේ සහ වෙනත් ලෝකයක පිම්මක් සසඳන්න', 'பூமியிலும் மற்றொரு உலகிலும் குதிப்பதை ஒப்பிடுக') : hint;
  };
  const choices = labs.filter(([slug, title, hint]) =>
    [title, hint, labTitle(slug, title), labHint(slug, hint)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const { theme: workspaceTheme, setPreference, reducedMotion } = useTheme();
  // Match the dark Explore shell on first visit. Respect explicit workspace choices.
  const [inherit, follow] = useState(() => {
    try {
      return !!localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      return false;
    }
  });
  const theme = inherit ? workspaceTheme : 'dark';
  function toggleTheme() {
    follow(true);
    setPreference(theme === 'dark' ? 'light' : 'dark');
  }
  const device = useDevicePerformance(),
    lite = device.isOptimizedModeActive || device.userMode === 'optimized';
  // Lab drafts and derived results are intentionally ephemeral. Keep an
  // automatic service worker update from reloading an active experiment.
  useEffect(() => {
    registerUnsavedDraft('science-labs');
    return () => clearUnsavedDraft('science-labs');
  }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    function change() {
      select(current());
      setSearch('');
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
    }
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, [reducedMotion]);
  return (
    <div className="labs" data-lite={lite} data-scheme={theme} data-no-swipe="">
      <header className="bx bx-top">
        <div className="bx-row">
          <span className="bx-tag">COSMORA V4 　/　 BEYOND EXPLORATION</span>
          <div className="bx-actions">
            <button
              aria-pressed={device.userMode === 'optimized'}
              onClick={() => device.setUserMode(device.userMode === 'optimized' ? 'auto' : 'optimized')}
            >
              Eco
            </button>
            <button
              aria-label={'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' mode'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
        <nav aria-label="Science labs" className="bx-tabs">
          {labs.slice(0, 5).map(
            ([slug, title, , Icon]) =>
              Icon && (
                <a key={slug} aria-current={id === slug ? 'page' : undefined} href={'#' + slug}>
                  <Icon size={18} />
                  {title}
                </a>
              ),
          )}
          <label className="bx-picker">
            <LayoutGrid size={17} />
            {tr('All labs','සියලු විද්‍යාගාර','அனைத்து ஆய்வகங்கள்')}
            <select
              aria-label="All science labs"
              value={id}
              onChange={(e) => {
                window.location.hash = e.target.value;
              }}
            >
              {labs.map(([slug, title]) => (
                <option key={slug} value={slug}>
                  {labTitle(slug, title)}
                </option>
              ))}
            </select>
          </label>
        </nav>
        <div className="bx-heading">
          <h1 tabIndex={-1} ref={heading}>
            {labTitle(id, name)}
          </h1>
          <p>{labHint(id, description)}</p>
        </div>
      </header>
      <Suspense fallback={<p role="status">{tr('Opening', 'විවෘත කරමින්', 'திறக்கிறது')} {labTitle(id, name)}…</p>}>
        <div key={id} className={id === 'community' || id === 'weather' ? '' : 'bx'}>
          {id === 'universe' ? (
            <Universe result={result} save={save} />
          ) : id === 'black-hole' ? (
            <BlackHole lite={lite} />
          ) : id === 'telescope' ? (
            <Telescope />
          ) : id === 'nova' ? (
            <Scientist result={result} language={lang} />
          ) : id === 'mars' ? (
            <Mars
              base={base}
              save={update}
              lite={lite}
              webgl={device.supportsWebGL2}
              dpr={device.qualityProfile.dpr[1]}
            />
          ) : id === 'eclipses' ? (
            <EclipseLab />
          ) : id === 'gravity' ? (
            <GravityLab lang={lang} />
          ) : id === 'community' ? (
            <Community lang={lang} result={result} />
          ) : id === 'weather' ? (
            <Weather lang={lang} />
          ) : (
            <More id={id} lang={lang} />
          )}
        </div>
      </Suspense>
      <div className="bx mt-7">
        <label>{tr('Find an experiment','පරීක්ෂණයක් සොයන්න','சோதனையைத் தேடு')}
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={tr('Search all labs','සියලු විද්‍යාගාරවල සොයන්න','ஆய்வகங்களில் தேடுக')}/>
        </label>
        {!choices.length && <p role="status">{tr('No matching labs.','ගැළපෙන විද්‍යාගාර නැහැ.','பொருந்தும் ஆய்வகங்கள் இல்லை.')}</p>}
      </div>
      <nav aria-label="Experiment directory" className="bx bx-directory">
        {choices.map(([slug, title, hint]) => (
          <a key={slug} href={'#' + slug} aria-current={id === slug ? 'page' : undefined}>
            <span>{labTitle(slug, title)}<small className="block">{labHint(slug, hint)}</small></span> <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        ))}
      </nav>
    </div>
  );
}
