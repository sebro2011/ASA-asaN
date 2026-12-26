import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ChevronLeft, ChevronRight, Eclipse, MoonStar, Orbit, Pause, Sparkles } from 'lucide-react';
import type { TabId } from '../../ui/navigation';
import { Link, navigate } from '../../app/router';
import { queuePrompt } from '../../workspace/chat/pendingPrompt';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { spaceSoundscape } from '../../utils/spaceSoundscape';
import { useDevicePerformance } from '../../hooks/useDevicePerformance';
import { getHeroEarthConfig } from '../../three/earthConfig';
import ErrorBoundary from '../../ui/ErrorBoundary';
import MoonCalendar from './MoonCalendar';

const OrbitalEarth = lazyWithRetry(() => import('../../components/hero/OrbitalEarth'));
const worlds = [
  { id: 'earth', name: 'wsBodyEarth', title: 'heroTitleA', accent: 'heroTitleB', body: 'heroDescription', cta: 'heroCtaPrimary', destination: 'earth', diameter: '12,742', gravity: '9.81', period: '365.26' },
  { id: 'moon', name: 'wsBodyMoon', title: 'orb_moonTitle', accent: 'orb_moonAccent', body: 'orb_moonBody', cta: 'orb_moonCta', destination: 'missions', diameter: '3,475', gravity: '1.62', period: '27.32' },
  { id: 'mars', name: 'wsBodyMars', title: 'orb_marsTitle', accent: 'orb_marsAccent', body: 'orb_marsBody', cta: 'orb_marsCta', destination: '3d', diameter: '6,779', gravity: '3.71', period: '686.98' },
] as const;

export default function HomeHero({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0);
  const [rotate, setRotate] = useState(false);
  const { supportsWebGL, isOptimizedModeActive, qualityProfile } = useDevicePerformance();
  const canRotate = supportsWebGL && !isOptimizedModeActive && getHeroEarthConfig(qualityProfile).enableWebGL;
  const world = worlds[index];
  function go(next: number) {
    setRotate(false);
    setIndex((next + worlds.length) % worlds.length);
    spaceSoundscape.cue('move');
  }
  function ask(question: string) {
    queuePrompt(question);
    navigate('/chat');
  }
  // The initial globe is a lit orthographic render of the bundled maps. Load
  // the animated scene only on request. OrbitalEarth retains its PosterEarth fallback.
  const poster = <img key={world.id} className="world-view__globe" src={`/images/orb-${world.id}.webp`} alt="" fetchPriority="high" />;
  return (
    <section className="cosmora-hero worlds" data-world={world.id} aria-labelledby="hero-title">
      <div className="worlds__stage">
        <div className="world-copy">
          <div className="world-copy__kicker"><i />COSMORA V4 · Beyond Exploration</div>
          <div aria-live="polite">
            <h1 id="hero-title">{t(world.title)}{' '}<span className="cosmora-horizon">{t(world.accent)}</span></h1>
            <p>{t(world.body)}</p>
          </div>
          <div className="world-copy__actions">
            <button type="button" className="lg-btn lg-btn--primary cosmora-primary" onClick={() => onNavigate('labs')}>
              <Orbit size={18}/>{i18n.language === 'si' ? 'විද්‍යාගාර' : i18n.language === 'ta' ? 'ஆய்வகங்கள்' : 'Science Labs'}
            </button>
            <button type="button" className="lg-btn lg-surface" onClick={() => onNavigate(world.destination)}>
              {t(world.cta)} <ArrowUpRight size={17} />
            </button>
            <button type="button" className="lg-btn lg-surface" onClick={() => ask(t(`orb_${world.id}Prompt`))}>
              <Sparkles size={16} />{t('navAskNova')}
            </button>
          </div>
          <dl className="world-stats">
            <div><dt>{t('orb_diameter')}</dt><dd>{world.diameter} <small>km</small></dd></div>
            <div><dt>{t('orb_gravity')}</dt><dd>{world.gravity} <small>m/s²</small></dd></div>
            <div><dt>{t('orb_around')}</dt><dd>{world.period} <small>{t('orb_days')}</small></dd></div>
          </dl>
        </div>
        <div className="world-view">
          <div className="world-view__orbit" aria-hidden="true">
            {rotate && canRotate ? (
              <ErrorBoundary fallback={poster}>
                <Suspense fallback={poster}><OrbitalEarth className="world-view__scene" /></Suspense>
              </ErrorBoundary>
            ) : poster}
          </div>
          <div className="world-picker">
            <button type="button" aria-label={t('orb_prev')} onClick={() => go(index - 1)}><ChevronLeft size={19} /></button>
            <span aria-live="polite">{t(world.name)}</span>
            <button type="button" aria-label={t('orb_next')} onClick={() => go(index + 1)}><ChevronRight size={19} /></button>
            {world.id === 'earth' && canRotate && (
              <button type="button" className="world-picker__rotate" onClick={() => setRotate(!rotate)} aria-pressed={rotate}
                aria-label={t(rotate ? 'orb_static' : 'orb_3d')} title={t(rotate ? 'orb_static' : 'orb_3d')}>
                {rotate ? <Pause size={16} /> : <Orbit size={18} />}
              </button>
            )}
          </div>
        </div>
      </div>
      <MoonCalendar ask={ask} />
      <nav className="world-links" aria-label={t('welcomeTopicsLabel')}>
        <a href="#tonights-sky"><MoonStar size={16} aria-hidden="true" />{t('skyTonight')}</a>
        <Link to="/explore/labs#eclipses"><Eclipse size={16} aria-hidden="true" />{t('lunarEclipses')}</Link>
        <a href="#mission-overview">{t('heroCtaSecondary')} <ArrowUpRight size={14}/></a>
        <button type="button" onClick={() => onNavigate('apod')}>{t('heroCtaTertiary')} <ArrowUpRight size={14}/></button>
        {world.id === 'earth' && <small>{t('heroImageCredit')}</small>}
      </nav>
    </section>
  );
}
