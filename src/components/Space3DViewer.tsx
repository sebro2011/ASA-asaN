import React, { Suspense, useState } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import ErrorBoundary from '../ui/ErrorBoundary';
import { SupportedLanguage } from '../i18n/translations';
import CelestialLab3D from './CelestialLab3D.jsx';
import ARStarMap from './ARStarMap.jsx';
import LightweightEarthFallback from './LightweightEarthFallback';
import SpacecraftViewer from './spacecraft/SpacecraftViewer';
import { useDevicePerformance } from '../hooks/useDevicePerformance';
import {
  Compass,
  Globe2,
  HelpCircle,
  Hand,
  Lightbulb,
  MousePointerClick,
  Orbit,
  Satellite,
  Smartphone,
  Zap,
} from 'lucide-react';

const ARPlanetViewer = lazyWithRetry(() =>
  import('./ARPlanetViewer.jsx').then((m) => ({ default: m.ARPlanetViewer }))
);

interface Space3DViewerProps {
  lang: SupportedLanguage;
}

type LabMode = 'planets' | 'spacecraft' | 'starmap' | 'ar';

const LAB_COPY = {
  guideBadge: {
    en: 'Quick Start Guide',
    si: 'සරල මාර්ගෝපදේශය',
    ta: 'எளிய வழிகாட்டி',
  },
  guideTitle: {
    en: 'How does this 3D Space Lab work?',
    si: 'මෙම 3D අභ්‍යවකාශ විද්‍යාගාරය භාවිතා කරන්නේ කෙසේද?',
    ta: 'இந்த 3D விண்வெளி ஆய்வகத்தை பயன்படுத்துவது எப்படி?',
  },
  hideGuide: {
    en: 'Hide Guide',
    si: 'මඟපෙන්වීම සඟවන්න',
    ta: 'வழிகாட்டியை மறை',
  },
  showGuide: {
    en: 'How to Use',
    si: 'භාවිතා කරන ආකාරය',
    ta: 'பயன்படுத்தும் முறை',
  },
  steps: [
    {
      icon: MousePointerClick,
      title: {
        en: '1. Pick One of the 4 Views Below',
        si: '1. පහත ප්‍රධාන කොටස් 4න් එකක් තෝරන්න',
        ta: '1. கீழே உள்ள 4 பிரிவுகளில் ஒன்றைத் தேர்ந்தெடுக்கவும்',
      },
      body: {
        en: 'Explore 3D Planets, inspect real NASA Spacecraft, look around a 360° Sky Star Map, or project spacecraft into your room with AR.',
        si: 'ග්‍රහලෝක 3D ලෙස බැලීමට, නාසා යානා පරීක්ෂා කිරීමට, අහසේ තරු සිතියම බැලීමට හෝ AR කැමරාවෙන් ඔබේ කාමරයේ තබා බැලීමට කැමති කොටස තෝරන්න.',
        ta: '3D கோள்கள், நாசா விண்கலங்கள், 360° நட்சத்திர வரைபடம் அல்லது உங்கள் அறையில் AR மூலம் காண்பதற்கு விருப்பமானதைத் தேர்ந்தெடுக்கவும்.',
      },
    },
    {
      icon: Hand,
      title: {
        en: '2. Drag to Spin · Scroll/Pinch to Zoom',
        si: '2. කරකැවීමට අදින්න · ළං කිරීමට Zoom කරන්න',
        ta: '2. இழுத்துச் சுழற்றுங்கள் · பெரிதாக்கிப் பாருங்கள்',
      },
      body: {
        en: 'Drag with your mouse or 1 finger to rotate any 3D model 360°. Use your scroll wheel or 2 fingers to zoom in close. Click "Reset View" anytime!',
        si: 'මවුසයෙන් හෝ එක් ඇඟිල්ලකින් අදිමින් 3D ආකෘතිය 360° කරකවන්න. Scroll හෝ ඇඟිලි දෙකකින් Pinch කර ළං කර බලන්න. ඕනෑම විටක "මුල් දසුන" එබිය හැක!',
        ta: 'மவுஸ் அல்லது 1 விரலால் இழுத்து 360° சுழற்றலாம். 2 விரல்களால் அல்லது ஸ்க்ரோல் மூலம் பெரிதாக்கலாம். எப்போது வேண்டுமானாலும் "மீட்டமை" அழுத்தலாம்!',
      },
    },
    {
      icon: Lightbulb,
      title: {
        en: '3. Read Simple Facts & Try Controls',
        si: '3. සරල කරුණු කියවා බොත්තම් අත්හදා බලන්න',
        ta: '3. எளிய தகவல்களைப் படித்து மாற்றிப் பாருங்கள்',
      },
      body: {
        en: 'Below every 3D scene you will find plain-language explanations, real-life size comparisons, and visual switches like Sunlight, Atmosphere & 3D Grid.',
        si: 'සෑම 3D දසුනකටම පහළින් එය පිළිබඳ සරල පැහැදිලි කිරීමක්, සැබෑ ප්‍රමාණ සංසන්දන සහ හිරු එළිය / වායුගෝලය වෙනස් කර බැලීමේ බොත්තම් ඇත.',
        ta: 'ஒவ்வொரு 3D காட்சிக்கும் கீழே எளிய விளக்கம், உண்மையான அளவு ஒப்பீடு மற்றும் சூரிய ஒளி / வளிமண்டலக் கட்டுப்பாடுகள் உள்ளன.',
      },
    },
  ],
  chooseSection: {
    en: 'Choose what you want to explore:',
    si: 'ඔබට ගවේෂණය කිරීමට අවශ්‍ය දෙය තෝරන්න:',
    ta: 'நீங்கள் ஆராய விரும்புவதைத் தேர்ந்தெடுக்கவும்:',
  },
  modes: [
    {
      id: 'planets' as LabMode,
      icon: Globe2,
      badge: {
        en: '4 Worlds',
        si: 'ලෝක 4ක්',
        ta: '4 உலகங்கள்',
      },
      title: {
        en: '1. Planets & Moon',
        si: '1. ග්‍රහලෝක සහ සඳ',
        ta: '1. கோள்கள் & நிலவு',
      },
      desc: {
        en: 'Spin Earth, Mars, the Moon & James Webb Telescope with live sunlight & atmosphere controls.',
        si: 'පෘථිවිය, අඟහරු, සඳ සහ ජේම්ස් වෙබ් දුරේක්ෂය හිරු එළිය සහ වායුගෝල පාලන සමඟ 3D ලෙස බලන්න.',
        ta: 'பூமி, செவ்வாய், நிலவு & வெப் தொலைநோக்கியை சூரிய ஒளி கட்டுப்பாடுகளுடன் 3D-இல் காண்க.',
      },
    },
    {
      id: 'spacecraft' as LabMode,
      icon: Satellite,
      badge: {
        en: '5 Spacecraft',
        si: 'යානා 5ක්',
        ta: '5 விண்கலங்கள்',
      },
      title: {
        en: '2. NASA Spacecraft',
        si: '2. නාසා අභ්‍යවකාශ යානා',
        ta: '2. நாசா விண்கலங்கள்',
      },
      desc: {
        en: 'Inspect the Space Station (ISS), Perseverance Mars Rover, Orion, Apollo & Webb up close.',
        si: 'ISS අභ්‍යවකාශ මධ්‍යස්ථානය, පර්සවරන්ස් අඟහරු රෝවරය, ඔරියන් සහ ඇපලෝ යානා ළං කර පරීක්ෂා කරන්න.',
        ta: 'விண்வெளி நிலையம் (ISS), பெர்சவரன்ஸ் ரோவர், ஓரியன் & அப்பல்லோ விண்கலங்களை அருகில் ஆராய்க.',
      },
    },
    {
      id: 'starmap' as LabMode,
      icon: Compass,
      badge: {
        en: '360° Sky',
        si: '360° අහස',
        ta: '360° வானம்',
      },
      title: {
        en: '3. Sky Star Map',
        si: '3. අහසේ තරු සිතියම',
        ta: '3. வான நட்சத்திர வரைபடம்',
      },
      desc: {
        en: 'Look around the night sky dome to find stars, constellations, planets & live camera sky AR.',
        si: 'අහසේ තරු රටා, ග්‍රහලෝක සහ චන්ද්‍රිකා පිහිටි දිශාවන් 360° තරු සිතියමෙන් හෝ කැමරාවෙන් සොයන්න.',
        ta: 'இரவு வானில் நட்சத்திரக் கூட்டங்கள், கோள்கள் உள்ள இடங்களை 360° வரைபடத்தில் கண்டறியுங்கள்.',
      },
    },
    {
      id: 'ar' as LabMode,
      icon: Smartphone,
      badge: {
        en: 'Phone AR / QR',
        si: 'දුරකථන AR',
        ta: 'தொலைபேசி AR',
      },
      title: {
        en: '4. Place in Your Room (AR)',
        si: '4. කාමරයේ තබා බලන්න (AR)',
        ta: '4. அறையில் வைத்துப் பாருங்கள் (AR)',
      },
      desc: {
        en: 'Project 3D spacecraft onto your real floor using your phone camera or scan a QR code from PC.',
        si: 'දුරකථන කැමරාවෙන් හෝ පරිගණක QR කේතය ස්කෑන් කර සැබෑ කාමරය තුළ යානා තබා බලන්න.',
        ta: 'தொலைபேசி கேமரா அல்லது QR குறியீடு மூலம் உங்கள் அறையிலேயே விண்கலங்களை நேரில் காண்க.',
      },
    },
  ],
  perfFull: {
    en: 'Full 3D Mode (Switch to Battery Saver)',
    si: 'සම්පූර්ණ 3D සක්‍රීයයි (Battery Saver වෙත මාරුවන්න)',
    ta: 'முழு 3D செயலில் (பேட்டரி சேமிப்புக்கு மாறுக)',
  },
  perfEco: {
    en: 'Battery Saver ON (Switch to Full 3D)',
    si: 'Battery Saver සක්‍රීයයි (සම්පූර්ණ 3D අරඹන්න)',
    ta: 'பேட்டரி சேமிப்பு (முழு 3D-ஐ இயக்குக)',
  },
  loadingAr: {
    en: 'Loading AR Room Projector…',
    si: 'AR කාමර දර්ශකය පූරණය වෙමින්…',
    ta: 'AR அறை காட்சி ஏற்றப்படுகிறது…',
  },
} as const;

export const Space3DViewer: React.FC<Space3DViewerProps> = React.memo(({ lang }) => {
  const directAR = typeof location !== 'undefined' && location.pathname.replace(/\/$/, '') === '/explore/ar';
  const [labMode, setLabMode] = useState<LabMode>(directAR ? 'ar' : 'planets');
  const [showGuide, setShowGuide] = useState<boolean>(!directAR);
  const changeMode = (next: LabMode, modelId?: string) => {
    setLabMode(next);
    if (typeof location === 'undefined' || !location.pathname.startsWith('/explore/')) return;
    const url = new URL(location.href);
    url.pathname = next === 'ar' ? '/explore/ar' : '/explore/3d';
    if (next !== 'ar') url.searchParams.delete('model');
    else if (modelId) url.searchParams.set('model', modelId);
    window.history.replaceState(window.history.state, '', url);
  };

  const {
    isOptimizedModeActive,
    reason,
    cores,
    memoryGB,
    setUserMode,
  } = useDevicePerformance();

  return (
    <div className="w-full space-y-6">
      {/* 1. Friendly Onboarding Guide + Clear Graphics / Battery Saver Toggle */}
      <div className="apple-liquid-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1 font-mono text-[10.5px] font-bold uppercase tracking-wider text-cyan-200">
              <HelpCircle className="h-3.5 w-3.5 text-cyan-300" />
              {LAB_COPY.guideBadge[lang]}
            </span>
            <h2 className="text-sm sm:text-base font-bold text-ink">
              {LAB_COPY.guideTitle[lang]}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Plain-language Graphics / Battery Saver Switch */}
            <button
              type="button"
              onClick={() => setUserMode(isOptimizedModeActive ? 'high' : 'optimized')}
              className={`px-3 py-1.5 rounded-[10px] text-[11px] font-mono font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                isOptimizedModeActive
                  ? 'bg-emerald-500/20 text-signal border-emerald-500/40 hover:bg-emerald-500/30'
                  : 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40 hover:bg-cyan-500/30'
              }`}
              title="Switch between Full Interactive 3D and Battery Saver Lite mode"
            >
              {isOptimizedModeActive ? (
                <>
                  <Zap className="w-3.5 h-3.5 text-signal" />
                  <span>{LAB_COPY.perfEco[lang]}</span>
                </>
              ) : (
                <>
                  <Orbit className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{LAB_COPY.perfFull[lang]}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="px-3 py-1.5 rounded-[10px] border border-line bg-surface/65 hover:border-cyan-400/40 text-xs font-semibold text-ink-2 hover:text-ink transition cursor-pointer"
            >
              {showGuide ? LAB_COPY.hideGuide[lang] : LAB_COPY.showGuide[lang]}
            </button>
          </div>
        </div>

        {showGuide && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {LAB_COPY.steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <div
                  key={index}
                  className="rounded-xl border border-line bg-abyss/60 p-3.5 flex items-start gap-3"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-bold text-white">{step.title[lang]}</p>
                    <p className="text-[11.5px] leading-relaxed text-ink-3">{step.body[lang]}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Four Clear, Visual Mode Cards (Always Visible, Zero Overlap!) */}
      <div className="space-y-2">
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-3 px-1">
          {LAB_COPY.chooseSection[lang]}
        </p>
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          role="tablist"
          aria-label="3D Space Lab sections"
        >
          {LAB_COPY.modes.map((mode) => {
            const Icon = mode.icon;
            const active = labMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeMode(mode.id)}
                className={`group flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  active
                    ? 'border-cyan-400/75 bg-gradient-to-br from-cyan-500/20 via-sky-500/10 to-blue-600/20 shadow-lg shadow-cyan-950/50'
                    : 'border-line bg-surface/55 hover:border-cyan-400/40 hover:bg-surface/80'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                      active
                        ? 'border-cyan-300/60 bg-cyan-500/25 text-cyan-200'
                        : 'border-line bg-abyss/70 text-cyan-300 group-hover:border-cyan-400/40'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                      active
                        ? 'border-cyan-300/50 bg-cyan-500/20 text-cyan-100'
                        : 'border-line bg-abyss/60 text-ink-3'
                    }`}
                  >
                    {mode.badge[lang]}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className={`text-sm font-bold ${active ? 'text-white' : 'text-ink'}`}>
                    {mode.title[lang]}
                  </p>
                  <p className="text-xs leading-relaxed text-ink-3">{mode.desc[lang]}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Active Interactive Experience (One clear viewport at a time — no duplicate stacked 3D boxes!) */}
      {labMode === 'starmap' ? (
        <ErrorBoundary
          fallback={
            <LightweightEarthFallback lang={lang} hardwareReason={reason} cores={cores} memoryGB={memoryGB} onLaunchFull3D={() => setUserMode('high')} />
          }
        >
          <ARStarMap lang={lang} />
        </ErrorBoundary>
      ) : labMode === 'ar' ? (
        <ErrorBoundary
          fallback={
            <LightweightEarthFallback lang={lang} hardwareReason={reason} cores={cores} memoryGB={memoryGB} onLaunchFull3D={() => setUserMode('high')} />
          }
        >
          <Suspense
            fallback={
              <div
                className="surface flex flex-col items-center gap-3 p-10 text-center"
                role="status"
                aria-live="polite"
              >
                <span className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-500/25 border-t-cyan-400" />
                <p className="text-xs font-mono text-ink-3">{LAB_COPY.loadingAr[lang]}</p>
              </div>
            }
          >
            <ARPlanetViewer lang={lang} />
          </Suspense>
        </ErrorBoundary>
      ) : labMode === 'spacecraft' ? (
        <ErrorBoundary
          fallback={
            <LightweightEarthFallback lang={lang} hardwareReason={reason} cores={cores} memoryGB={memoryGB} onLaunchFull3D={() => setUserMode('high')} />
          }
        >
          <SpacecraftViewer lang={lang} onOpenArRoom={modelId => changeMode('ar', modelId)} />
        </ErrorBoundary>
      ) : isOptimizedModeActive ? (
        <LightweightEarthFallback
          lang={lang}
          hardwareReason={reason}
          cores={cores}
          memoryGB={memoryGB}
          onLaunchFull3D={() => setUserMode('high')}
        />
      ) : (
        <ErrorBoundary
          fallback={
            <LightweightEarthFallback lang={lang} hardwareReason={reason} cores={cores} memoryGB={memoryGB} onLaunchFull3D={() => setUserMode('high')} />
          }
        >
          <CelestialLab3D lang={lang} />
        </ErrorBoundary>
      )}
    </div>
  );
});

export default Space3DViewer;
