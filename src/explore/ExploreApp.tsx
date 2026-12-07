import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import type { SupportedLanguage } from '../i18n/translations';
import AppHeader from '../ui/AppHeader';
import AppFooter from '../ui/AppFooter';
import MobileTabBar from '../ui/MobileTabBar';
import { PageHeader, DataStateBadge, Button } from '../ui/primitives';
import ErrorBoundary from '../ui/ErrorBoundary';
import type { TabId } from '../ui/navigation';
import { NAV_ENTRIES, NAV_GROUPS } from '../ui/navigation';
import HomePage from '../pages/home/HomePage';
import { ApodViewer } from '../components/ApodViewer';
import { NewsSection } from '../components/NewsSection';
import { SavedFavorites } from '../components/SavedFavorites';
import { SpaceTriviaQuiz } from '../components/SpaceTriviaQuiz';
import FloatingVoiceControl from '../components/FloatingVoiceControl.jsx';
import PWAInstallButton from '../components/PWAInstallButton';
import OfflineIndicator from '../components/OfflineIndicator';
import { ExportHtmlModal } from '../components/ExportHtmlModal';
import WelcomeScreen from '../components/WelcomeScreen';
import { persistWelcomePreference, shouldShowWelcome } from '../lib/welcome';
import { useFavorites } from '../utils/favorites';
import { useTheme } from '../app/theme';
import { useMediaQuery } from '../app/hooks';
import { ArrowLeft, Download } from 'lucide-react';

/* ------------------------------------------------------------------ chunks
 * Destinations are code-split by weight, not by accident: the shell, home and
 * APOD screens ship in the initial bundle; anything that pulls three.js,
 * Leaflet or the mission chart engine loads on entry.
 * Each destination still renders its real component — this is transport only.
 */
const SpaceShortsPage = lazyWithRetry(() => import('../features/space-shorts/SpaceShortsPage'));
const EarthIntelligenceLab = lazyWithRetry(() => import('../components/EarthIntelligenceLabRoute'));
const Space3DViewer = lazyWithRetry(() =>
  import('../components/Space3DViewer').then((m) => ({ default: m.Space3DViewer }))
);
const RocketLaunchSimulator = lazyWithRetry(() => import('../components/RocketLaunchSimulator'));
const AsteroidRadar = lazyWithRetry(() => import('../components/AsteroidRadar.jsx'));
const ISSTracker = lazyWithRetry(() => import('../components/ISSTrackerRoute'));
const ExoplanetLab = lazyWithRetry(() => import('../components/ExoplanetLab.jsx'));
const EPICViewer = lazyWithRetry(() => import('../components/EPICViewer.jsx'));
const MissionsTimeline = lazyWithRetry(() =>
  import('../components/MissionsTimeline').then((m) => ({ default: m.MissionsTimeline }))
);
const CommunityPage = lazyWithRetry(() => import('../community/CommunityPage'));
const MarsRoverPhotos = lazyWithRetry(() => import('../components/MarsRoverPhotos'));
const MarsArchiveExplorer = lazyWithRetry(() => import('../components/MarsArchiveExplorer'));
const SolarWeather = lazyWithRetry(() => import('../components/SolarWeather.jsx'));
const CosmicCalendar = lazyWithRetry(() => import('../components/CosmicCalendar.jsx'));
const SmartSpaceQuiz = lazyWithRetry(() => import('../components/SmartSpaceQuiz.jsx'));
const SpaceQuizModule = lazyWithRetry(() => import('../components/SpaceQuizModule.jsx'));
const AmbientSoundscapeControl = lazyWithRetry(() => import('../components/AmbientSoundscapeControl'));

/** Shown while a destination chunk streams in — never a blank frame. */
function DestinationSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="surface flex flex-col gap-4 p-6 sm:p-8" role="status" aria-live="polite">
      <span className="h-6 w-40 rounded-full bg-surface-2" />
      <span className="h-3 w-full max-w-xl rounded-full bg-surface-2/70" />
      <span className="h-3 w-3/4 max-w-md rounded-full bg-surface-2/50" />
      <span className="sr-only">{t('stateLoading')}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ types */

type TabKey = TabId;

interface TabMeta {
  eyebrow: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}

/* -------------------------------------------------------------- component */

export interface ExploreAppProps {
  /** Active science destination, owned by the router. */
  tab: TabId;
  /** Destination change, routed by the caller (`/explore/:tab`, `/cosmovision`). */
  onSelectTab: (tab: TabId) => void;
  /** Optional escape hatch back to the NOVA workspace shell. */
  onExitToWorkspace?: () => void;
  /** Opens the single NOVA chat surface (the legacy assistant tab is retired). */
  onOpenChat?: () => void;
}

export default function ExploreApp({ tab, onSelectTab, onExitToWorkspace, onOpenChat }: ExploreAppProps) {
  const { t, i18n } = useTranslation();
  const { reducedMotion: deviceReducedMotion } = useTheme();
  const systemReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const reducedMotion = deviceReducedMotion || systemReducedMotion;
  const lang = ((i18n.language || 'en').slice(0, 2) as SupportedLanguage) || 'en';

  // The router owns the URL; the science suite keeps its original component
  // tree and receives the active destination as a prop.
  const activeTab: TabKey = tab;

  const [targetApodDate, setTargetApodDate] = useState<string | undefined>(undefined);
  const [targetMissionId, setTargetMissionId] = useState<string | undefined>(undefined);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  // Welcome overlay: decided after mount so SSR/first paint never includes it
  // and storage-blocked sessions simply fall through to the dashboard.
  const [welcomeVisible, setWelcomeVisible] = useState<boolean>(false);
  // Bumped by the error-boundary fallback's Retry action to force a clean
  // remount of a failed lazy destination (e.g. a chunk that failed to load).
  const [destinationRetry, setDestinationRetry] = useState<number>(0);
  const { totalCount } = useFavorites();
  const mainRef = useRef<HTMLElement>(null);
  const previousTabRef = useRef<TabKey>(activeTab);

  /* Keep the document language and title in sync for the active destination. */
  useEffect(() => {
    document.documentElement.lang = lang;
    const entry = NAV_ENTRIES.find((item) => item.id === activeTab);
    const label = entry ? entry.labels[lang] || entry.labels.en : '';
    document.title =
      activeTab === 'home' || !label
        ? 'COSMORA — Earth intelligence, missions & deep space'
        : `${label} · COSMORA`;
  }, [lang, activeTab]);

  /* Move keyboard focus into the main region when switching Explore destinations. */
  useEffect(() => {
    if (previousTabRef.current === activeTab) return;
    previousTabRef.current = activeTab;
    mainRef.current?.focus({ preventScroll: true });
  }, [activeTab]);

  /* First-visit welcome screen: storage rules live in lib/welcome. */
  useEffect(() => {
    setWelcomeVisible(shouldShowWelcome());
  }, []);

  const dismissWelcome = useCallback((showOnStartup: boolean) => {
    persistWelcomePreference(showOnStartup);
    setWelcomeVisible(false);
    // Return keyboard focus to the app shell instead of closing the dialog
    // into nothing.
    const main = mainRef.current ?? document.getElementById('main-content');
    if (main) {
      main.focus({ preventScroll: true });
    }
  }, []);

  const replayWelcome = useCallback(() => setWelcomeVisible(true), []);

  const pendingTabTransitionRef = useRef<TabId | null>(null);

  const handleTabSwitch = useCallback(
    (next: TabId) => {
      pendingTabTransitionRef.current = next;
      onSelectTab(next);
    },
    [onSelectTab],
  );

  // HIST-1: perform post-commit scroll & focus management after React finishes
  // mounting the active Explore tab, preventing stale `#page-top` lookups or
  // unnecessary focus jumps on initial page load.
  useEffect(() => {
    const requested = pendingTabTransitionRef.current;
    if (!requested || requested !== activeTab) return;
    pendingTabTransitionRef.current = null;

    const scrollBehavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
    if (activeTab === 'home') {
      window.scrollTo({ top: 0, behavior: scrollBehavior });
      return;
    }

    let rafId = 0;
    const alignToPageTop = () => {
      const target = document.getElementById('page-top');
      if (!target) return;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 80);
      window.scrollTo({ top, behavior: scrollBehavior });
      target.focus({ preventScroll: true });
    };

    if (typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(alignToPageTop);
      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }
    alignToPageTop();
    return undefined;
  }, [activeTab, reducedMotion]);

  /* Voice navigation dispatcher (kept from the original build). */
  const handleVoiceNavigate = (target: string) => {
    const map: Record<string, TabKey> = {
      mars: 'missions',
      sun: 'missions',
      iss: 'iss',
      epic: 'epic',
      exoplanets: 'exoplanets',
      earth: 'earth',
      earthlab: 'earth',
      climate: 'earth',
      weather: 'earth',
      asteroids: 'asteroids',
      apod: 'apod',
      quiz: 'quiz',
      launch: 'launch',
      rocket: 'launch',
      simulator: 'launch',
      home: 'home'
    };
    if (target === 'mars') setTargetMissionId('perseverance');
    const next = map[target];
    if (next) handleTabSwitch(next);
  };

  const handleVoiceCameraAction = (action: string) => {
    window.dispatchEvent(new CustomEvent('nasa-camera-action', { detail: { action } }));
  };

  /* Horizontal touch-swipe navigation between primary destinations. */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const sequence: TabKey[] = ['home', 'earth', 'iss', 'apod', 'missions', 'asteroids', 'quiz'];
    let startX = 0;
    let startY = 0;
    let startedAt = 0;
    let ignore = false;

    const onStart = (event: TouchEvent) => {
      if (window.innerWidth >= 1024 || !event.touches || event.touches.length !== 1) return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('canvas') ||
        target?.closest('input') ||
        target?.closest('textarea') ||
        target?.closest('select') ||
        target?.closest('button') ||
        target?.closest('[data-no-swipe]') ||
        target?.closest('.no-swipe') ||
        target?.closest('[role="dialog"]')
      ) {
        ignore = true;
        return;
      }
      ignore = false;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      startedAt = Date.now();
    };

    const onEnd = (event: TouchEvent) => {
      if (ignore || window.innerWidth >= 1024) return;
      if (!event.changedTouches || event.changedTouches.length !== 1) return;
      const deltaX = event.changedTouches[0].clientX - startX;
      const deltaY = event.changedTouches[0].clientY - startY;
      if (Date.now() - startedAt < 450 && Math.abs(deltaX) > 70 && Math.abs(deltaX) > Math.abs(deltaY) * 1.6) {
        const index = sequence.indexOf(activeTab);
        if (index === -1) return;
        if (deltaX < 0 && index < sequence.length - 1) handleTabSwitch(sequence[index + 1]);
        if (deltaX > 0 && index > 0) handleTabSwitch(sequence[index - 1]);
      }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
    };
  }, [activeTab]);

  /* ------------------------------------------------------ page metadata */

  const meta: Record<TabKey, TabMeta> = {
    home: { eyebrow: '', title: '', description: '' },
    community: { eyebrow: '', title: ({ en: 'Space Community', si: 'අභ්‍යවකාශ ප්‍රජාව', ta: 'விண்வெளி சமூகம்' }[lang] || 'Space Community'), description: ({ en: 'Share discoveries and learn together.', si: 'සොයාගැනීම් බෙදාගෙන එකට ඉගෙන ගනිමු.', ta: 'கண்டுபிடிப்புகளைப் பகிர்ந்து ஒன்றாகக் கற்போம்.' }[lang] || 'Share discoveries and learn together.') },
    'space-shorts': {
      eyebrow: t('ssEyebrow'),
      title: t('ssTitle'),
      description: t('ssDescription')
    },
    apod: {
      eyebrow: t('pageApodEyebrow'),
      title: t('apodHeading'),
      description: t('apodSubheading'),
      meta: (
        <>
          <span className="font-mono">api.nasa.gov/planetary/apod</span>
          <span className="h-3 w-px bg-line-strong" />
          <span>English original · සිංහල · தமிழ்</span>
        </>
      )
    },
    '3d': {
      eyebrow: t('page3dEyebrow'),
      title: t('visualizerHeading'),
      description: t('visualizerSubheading'),
      meta: (
        <>
          <span className="font-mono">
            {lang === 'si'
              ? 'කරකැවීමට අදින්න · විශාලනයට Scroll / Pinch කරන්න'
              : lang === 'ta'
                ? 'சுழற்ற இழுக்கவும் · பெரிதாக்க Scroll / Pinch செய்க'
                : 'Drag to rotate 360° · Scroll or pinch to zoom'}
          </span>
          <span className="h-3 w-px bg-line-strong" />
          <span>
            {lang === 'si'
              ? 'පැහැදිලිව නිරීක්ෂණය සඳහා ප්‍රමාණයන් සහ ආලෝකය සකසා ඇත'
              : lang === 'ta'
                ? 'தெளிவாகக் காண அளவு மற்றும் ஒளி அமைக்கப்பட்டுள்ளது'
                : 'Sizes & lighting adjusted so surface details are easy to see'}
          </span>
        </>
      )
    },
    missions: {
      eyebrow: t('pageMissionsEyebrow'),
      title: t('missionsHeading'),
      description: t('missionsSubheading'),
      meta: (
        <>
          <span className="font-mono">Curated mission dossiers</span>
          <span className="h-3 w-px bg-line-strong" />
          <span>Historical record · not live</span>
        </>
      )
    },
    news: {
      eyebrow: t('pageNewsEyebrow'),
      title: t('newsHeading'),
      description: t('newsSubheading'),
      meta: <span className="font-mono">NASA newsroom · translation may be machine-generated</span>
    },
    quiz: {
      eyebrow: t('pageQuizEyebrow'),
      title: t('quizTitle'),
      description: t('quizDescription'),
      meta: <span className="font-mono">Local question bank · no account required</span>
    },
    earth: {
      eyebrow: t('pageEarthEyebrow'),
      title: t('earthHeading'),
      description: t('earthSubheading'),
      meta: (
        <>
          <span className="font-mono">NASA POWER · NASA GIBS</span>
          <span className="h-3 w-px bg-line-strong" />
          <span>{t('earthDisclaimer')}</span>
        </>
      )
    },
    epic: {
      eyebrow: t('pageEpicEyebrow'),
      title: t('epicTitle'),
      description: t('epicDescription'),
      meta: <span className="font-mono">DSCOVR EPIC · published with latency</span>
    },
    iss: {
      eyebrow: t('pageIssEyebrow'),
      title: t('issTitle'),
      description: t('issDescription'),
      meta: <span className="font-mono">api.wheretheiss.at · propagated fallback</span>
    },
    asteroids: {
      eyebrow: t('pageNeoEyebrow'),
      title: t('neoTitle'),
      description: t('neoDescription'),
      meta: <span className="font-mono">NASA NeoWs · JPL close-approach data</span>
    },
    exoplanets: {
      eyebrow: t('pageExoEyebrow'),
      title: t('exoTitle'),
      description: t('exoDescription'),
      meta: <span className="font-mono">NASA Exoplanet Archive</span>
    },
    launch: {
      eyebrow: t('pageLaunchEyebrow'),
      title: t('launchTitle'),
      description: t('launchDescription'),
      actions: <DataStateBadge state="static" label={t('stateSimulated')} />,
      meta: <span className="font-mono">Physics model · not flight telemetry</span>
    },
    saved: {
      eyebrow: t('pageSavedEyebrow'),
      title: t('savedTitle'),
      description: t('savedDescription'),
      meta: <span className="font-mono">{totalCount} item{totalCount === 1 ? '' : 's'} stored locally</span>
    }
  };

  /* ------------------------------------------------------------ render */

  return (
    <div className="explore-space flex min-h-screen flex-col bg-void text-ink">
      {/* Honour prefers-reduced-motion across every framer-motion surface
          (page transitions, floating widgets, modals): transform/layout
          animations become instant; page fades are disabled explicitly below
          because Framer otherwise keeps opacity animations even in reduced mode. The
          CSS media query in styles/tokens.css covers non-motion CSS. */}
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <a href="#main-content" className="skip-link">
        {t('skipToContent')}
      </a>

      <div className="fixed inset-x-0 top-0 z-40 h-px bg-gradient-to-r from-transparent via-atmo/40 to-transparent" aria-hidden="true" />

      <AppHeader
        activeTab={activeTab}
        lang={lang}
        onTabChange={handleTabSwitch}
        onExitToWorkspace={onExitToWorkspace}
        onOpenChat={onOpenChat}
        onOpenExport={() => setIsExportModalOpen(true)}
        dataStatus={
          activeTab === 'home' || activeTab === 'space-shorts' ? null : (
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/60 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-3">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" />
              {t('networkStatus')}
            </span>
          )
        }
      />

      <main id="main-content" ref={mainRef} tabIndex={-1} className="flex-1 pb-28 outline-none lg:pb-0">
        <AnimatePresence mode="wait">
          {activeTab === 'home' ? (
            <motion.div
              key="home"
              initial={reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <HomePage lang={lang} onNavigate={handleTabSwitch} />
            </motion.div>
          ) : (
            <motion.div
              key={activeTab}
              id="page-top"
              tabIndex={-1}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto max-w-[1400px] scroll-mt-24 px-4 pt-7 outline-none sm:px-6 sm:pt-9 lg:px-8"
            >
              {(() => {
                const activeEntry = NAV_ENTRIES.find((entry) => entry.id === activeTab);
                const activeGroup = activeEntry
                  ? NAV_GROUPS.find((group) => group.id === activeEntry.group)
                  : undefined;
                return (
                  <nav
                    aria-label={t('navBreadcrumb', 'Breadcrumb')}
                    className="mb-5 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-4"
                  >
                    <button
                      type="button"
                      onClick={() => handleTabSwitch('home')}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-md transition-colors hover:text-ink"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      {t('navHome')}
                    </button>
                    {activeGroup ? (
                      <>
                        <span aria-hidden="true" className="text-ink-4/60">/</span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">
                          {activeGroup.labels[lang] || activeGroup.labels.en}
                        </span>
                      </>
                    ) : null}
                    {activeEntry ? (
                      <>
                        <span aria-hidden="true" className="text-ink-4/60">/</span>
                        <span aria-current="page" className="font-medium text-ink-2">
                          {activeEntry.labels[lang] || activeEntry.labels.en}
                        </span>
                      </>
                    ) : null}
                  </nav>
                );
              })()}

              <PageHeader
                eyebrow={meta[activeTab].eyebrow}
                title={meta[activeTab].title}
                description={meta[activeTab].description}
                actions={meta[activeTab].actions}
                meta={meta[activeTab].meta}
                icon={NAV_ENTRIES.find((entry) => entry.id === activeTab)?.icon}
              />

              <div className="mt-7 sm:mt-8">
                <ErrorBoundary
                  key={`${activeTab}-${destinationRetry}`}
                  resetKey={destinationRetry}
                  fallback={
                    <div className="surface p-6 sm:p-8" role="alert">
                      <p className="text-sm font-medium text-ink">{t('destinationErrorTitle')}</p>
                      <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-ink-2">
                        {t('destinationErrorBody')}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setDestinationRetry((n) => n + 1)}
                        >
                          {t('retry')}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleTabSwitch('home')}
                        >
                          {t('navHome')}
                        </Button>
                      </div>
                    </div>
                  }
                >
                <Suspense fallback={<DestinationSkeleton />}>
                {activeTab === 'community' && <CommunityPage lang={lang} />}
                {activeTab === 'space-shorts' && <SpaceShortsPage />}

                {activeTab === 'apod' && (
                  <ApodViewer
                    lang={lang}
                    onOpenExportModal={() => setIsExportModalOpen(true)}
                    initialDate={targetApodDate}
                  />
                )}

                {activeTab === '3d' && <Space3DViewer lang={lang} />}

                {activeTab === 'asteroids' && <AsteroidRadar lang={lang} />}

                {activeTab === 'epic' && <EPICViewer lang={lang} />}

                {activeTab === 'exoplanets' && <ExoplanetLab lang={lang} />}

                {activeTab === 'earth' && (
                  <Suspense
                    fallback={
                      <div className="surface flex flex-col items-center gap-3 p-12 text-center" role="status" aria-live="polite">
                        <span className="h-8 w-8 animate-spin rounded-full border-2 border-atmo/20 border-t-atmo" />
                        <p className="text-sm text-ink-2">{t('earthLoadingSeries')}</p>
                        <p className="font-mono text-[10px] text-ink-4">NASA POWER · NASA GIBS · Leaflet</p>
                      </div>
                    }
                  >
                    <EarthIntelligenceLab lang={lang} />
                  </Suspense>
                )}

                {activeTab === 'missions' && (
                  <div className="space-y-6">
                    <div className="surface flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                      <div className="min-w-0">
                        <p className="eyebrow">Simulation</p>
                        <p className="mt-1.5 text-sm font-medium text-ink">{t('launchTitle')}</p>
                        <p className="mt-1 text-[11.5px] text-ink-3">
                          Launch Complex 39B · propellant, staging and telemetry console
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => handleTabSwitch('launch')}>
                        {lang === 'si'
                          ? 'පාලන කාමරයට ඇතුළු වන්න'
                          : lang === 'ta'
                            ? 'கட்டுப்பாட்டு அறைக்குச் செல்லுங்கள்'
                            : 'Enter control room'}
                      </Button>
                    </div>
                    <MissionsTimeline lang={lang} initialMissionId={targetMissionId} />
                    <MarsRoverPhotos lang={lang} />
                    <MarsArchiveExplorer lang={lang} />
                    <SolarWeather />
                  </div>
                )}

                {activeTab === 'launch' && <RocketLaunchSimulator />}

                {activeTab === 'news' && (
                  <div className="space-y-6">
                    <CosmicCalendar lang={lang} />
                    <NewsSection lang={lang} />
                  </div>
                )}

                {activeTab === 'saved' && (
                  <SavedFavorites
                    lang={lang}
                    onNavigateToApod={(date) => {
                      if (date) setTargetApodDate(date);
                      handleTabSwitch('apod');
                    }}
                    onNavigateToMission={(missionId) => {
                      if (missionId) setTargetMissionId(missionId);
                      handleTabSwitch('missions');
                    }}
                  />
                )}

                {activeTab === 'quiz' && (
                  <div className="space-y-6">
                    <SmartSpaceQuiz />
                    <SpaceQuizModule lang={lang} />
                    <SpaceTriviaQuiz lang={lang} />
                  </div>
                )}

                {activeTab === 'iss' && <ISSTracker />}

                </Suspense>
                </ErrorBoundary>
              </div>

            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* App-level utilities: available on every destination. */}
      <div className="mx-auto mt-4 flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-4 border-t border-line/60 px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Suspense fallback={null}>
            <AmbientSoundscapeControl lang={lang} />
          </Suspense>
          <PWAInstallButton lang={lang} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" icon={Download} onClick={() => setIsExportModalOpen(true)}>
            {t('navExportHtml')}
          </Button>
          <a
            href="https://api.nasa.gov"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] text-ink-4 transition-colors hover:text-ink"
          >
            NASA API portal ↗
          </a>
        </div>
      </div>

      <AppFooter
        onTabChange={handleTabSwitch}
        onOpenExport={() => setIsExportModalOpen(true)}
        onReplayWelcome={replayWelcome}
        lang={lang}
      />

      <MobileTabBar activeTab={activeTab} onTabChange={handleTabSwitch} lang={lang} />

      <OfflineIndicator lang={lang} />
      <FloatingVoiceControl
        onNavigate={handleVoiceNavigate}
        onCameraAction={handleVoiceCameraAction}
        lang={lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-IN' : 'en-US'}
        className="bottom-24 left-4 sm:left-6 lg:bottom-8 lg:left-6"
      />
      <ExportHtmlModal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} lang={lang} />
      <AnimatePresence>
        {welcomeVisible ? <WelcomeScreen key="welcome" lang={lang} reducedMotion={reducedMotion} onDismiss={dismissWelcome} /> : null}
      </AnimatePresence>
      </MotionConfig>
    </div>
  );
}
