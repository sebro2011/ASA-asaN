'use client';

import React, { useState, useRef, useEffect, memo } from 'react';
import { motion } from 'framer-motion';
import { activateOnKey } from '../app/hooks';
import { SupportedLanguage } from '../i18n/translations';
import { 
  Zap, 
  Orbit, 
  RotateCw, 
  Compass, 
  ShieldCheck, 
  Globe2, 
  Cpu, 
  Layers, 
  Sparkles, 
  Eye, 
  ChevronRight,
  Info,
  Radio
} from 'lucide-react';

interface LightweightEarthFallbackProps {
  lang: SupportedLanguage;
  hardwareReason?: string;
  cores?: number;
  memoryGB?: number | null;
  onLaunchFull3D?: () => void;
}

type CelestialTargetKey = 'earth' | 'moon' | 'mars' | 'jwst';

interface CelestialTargetInfo {
  id: CelestialTargetKey;
  name: { en: string; si: string; ta: string };
  type: { en: string; si: string; ta: string };
  /** Bundled local NASA texture under `/public/textures`, or null for offline procedural/SVG views. */
  image: string | null;
  cloudOverlay?: string;
  surfaceKind: 'texture' | 'lunar' | 'jwst';
  haloColor: string;
  glowColor: string;
  telemetry: {
    velocity: string;
    distance: string;
    altitude: string;
    period: string;
    temperature: string;
  };
  description: {
    en: string;
    si: string;
    ta: string;
  };
}

const CELESTIAL_TARGETS: Record<CelestialTargetKey, CelestialTargetInfo> = {
  earth: {
    id: 'earth',
    name: {
      en: 'Planet Earth (Terra)',
      si: 'පෘථිවි ග්‍රහලෝකය',
      ta: 'பூமி கிரகம் (டெர்ரா)'
    },
    type: {
      en: 'Home Planet • Habitable World',
      si: 'වාසයට සුදුසු ලෝකය',
      ta: 'வாழ்விட உலகம்'
    },
    // Bundled local NASA Blue Marble + cloud cover textures (zero external CDN dependency)
    image: '/textures/earth/earth-day-1024.webp',
    cloudOverlay: '/textures/earth/earth-clouds.webp',
    surfaceKind: 'texture',
    haloColor: 'rgba(56, 189, 248, 0.4)',
    glowColor: 'rgba(6, 182, 212, 0.35)',
    telemetry: {
      velocity: '29.78 km/s (107,200 km/h)',
      distance: '149.6 Million km (1.00 AU)',
      altitude: '12,742 km Diameter',
      period: '365.25 Days',
      temperature: '+15°C Average'
    },
    description: {
      en: 'Third planet from the Sun and the only known astronomical object known to harbor life. Rich nitrogen-oxygen atmosphere with dynamic liquid oceans and active magnetosphere.',
      si: 'සූර්යයාගේ සිට තුන්වන ග්‍රහලෝකය වන අතර ජීවය පවතින බවට තහවුරු වූ එකම ලෝකයයි. ද්‍රව ජලය සහ ආරක්ෂිත චුම්භක ක්ෂේත්‍රයකින් සමන්විතය.',
      ta: 'சூரியனில் இருந்து மூன்றாவது கிரகம் மற்றும் உயிரினங்களைக் கொண்ட ஒரே அறியப்பட்ட பிரபஞ்ச உலகம். நீர் மற்றும் காந்தப்புலம் கொண்டது.'
    }
  },
  moon: {
    id: 'moon',
    name: {
      en: 'The Moon (Luna)',
      si: 'චන්ද්‍රයා (හඳ)',
      ta: 'நிலவு (லூனா)'
    },
    type: {
      en: 'Earth Natural Satellite • Artemis Base',
      si: 'පෘථිවියේ ස්වාභාවික චන්ද්‍රයා',
      ta: 'பூமியின் இயற்கை துணைக்கோள்'
    },
    image: '/textures/moon.jpg',
    surfaceKind: 'texture',
    haloColor: 'rgba(203, 213, 225, 0.35)',
    glowColor: 'rgba(148, 163, 184, 0.25)',
    telemetry: {
      velocity: '1.02 km/s (3,683 km/h)',
      distance: '384,400 km from Earth',
      altitude: '3,474 km Diameter',
      period: '27.3 Days (Tidally Locked)',
      temperature: '-130°C to +120°C'
    },
    description: {
      en: 'Earth\'s only permanent natural satellite. Destination for NASA\'s landmark Apollo landings and the upcoming Artemis deep space program for sustainable lunar exploration.',
      si: 'පෘථිවියේ එකම ස්වභාවික චන්ද්‍රයා. ඇපලෝ මෙහෙයුම් සහ නාසා ආටෙමිස් වැඩසටහනේ මූලික ඉලක්කයයි.',
      ta: 'பூமியின் ஒரே நிரந்தர இயற்கை துணைக்கோள். அப்பல்லோ மற்றும் ஆர்ட்டெமிஸ் திட்டத்தின் முக்கிய இலக்கு.'
    }
  },
  mars: {
    id: 'mars',
    name: {
      en: 'Planet Mars (The Red Planet)',
      si: 'අඟහරු ග්‍රහලෝකය',
      ta: 'செவ்வாய் கிரகம்'
    },
    type: {
      en: 'Fourth Planet • Jezero Crater',
      si: 'සිව්වන ග්‍රහලෝකය • පර්සවරන්ස්',
      ta: 'நான்காவது கிரகம்'
    },
    // Bundled local NASA Mars surface map
    image: '/textures/mars.jpg',
    surfaceKind: 'texture',
    haloColor: 'rgba(244, 63, 94, 0.4)',
    glowColor: 'rgba(239, 68, 68, 0.3)',
    telemetry: {
      velocity: '24.07 km/s (86,677 km/h)',
      distance: '225 Million km (Avg)',
      altitude: '6,779 km Diameter',
      period: '687 Earth Days',
      temperature: '-62°C Average'
    },
    description: {
      en: 'The dusty, cold, desert world with a very thin carbon dioxide atmosphere. Host to NASA\'s active Perseverance and Curiosity rovers seeking traces of ancient microbial life.',
      si: 'සිහින් කාබන් ඩයොක්සයිඩ් වායුගෝලයකින් යුතු රතු ග්‍රහලෝකය. පර්සවරන්ස් සහ කියුරියෝසිටි රෝවර මෙහි ක්‍රියාත්මක වේ.',
      ta: 'மெல்லிய வளிமண்டலம் கொண்ட சிவப்பு கிரகம். நாசாவின் பெர்செவரன்ஸ் ரோவர் செயல்படும் தளம்.'
    }
  },
  jwst: {
    id: 'jwst',
    name: {
      en: 'James Webb Space Telescope (JWST)',
      si: 'ජේම්ස් වෙබ් අභ්‍යවකාශ දුරේක්ෂය',
      ta: 'ஜேம்ஸ் வெப் விண்வெளி தொலைநோக்கி'
    },
    type: {
      en: 'Infrared Space Observatory • Sun-Earth L2',
      si: 'අධෝරක්ත අභ්‍යවකාශ නිරීක්ෂණාගාරය',
      ta: 'அகச்சிவப்பு விண்வெளி ஆய்வகம்'
    },
    image: null,
    surfaceKind: 'jwst',
    haloColor: 'rgba(245, 158, 11, 0.45)',
    glowColor: 'rgba(217, 119, 6, 0.35)',
    telemetry: {
      velocity: '0.20 km/s (L2 Orbit)',
      distance: '1.5 Million km from Earth',
      altitude: 'Sun-Earth L2 Lagrange',
      period: 'Halo Orbit ~6 Months',
      temperature: '-233°C (Cryogenic)'
    },
    description: {
      en: 'NASA\'s premier infrared astrophysics observatory. Positioned at the Sun-Earth L2 point, gazing into deep space to unveil the earliest galaxies formed after the Big Bang.',
      si: 'නාසා ආයතනයේ ප්‍රමුඛ අධෝරක්ත දුරේක්ෂය. මහා පිපිරුමෙන් පසු බිහි වූ මුල්ම තාරකා සහ මන්දාකිණි නිරීක්ෂණය කරයි.',
      ta: 'நாசாவின் முதன்மை அகச்சிவப்பு தொலைநோக்கி. பிக் பேங் நிகழ்வுக்குப் பின் உருவான விண்மீன்களை ஆராய்கிறது.'
    }
  }
};

export const LightweightEarthFallback: React.FC<LightweightEarthFallbackProps> = memo(({
  lang = 'en',
  hardwareReason = 'Mobile / Multi-core optimization',
  cores = 4,
  memoryGB = null,
  onLaunchFull3D
}) => {
  const [selectedTarget, setSelectedTarget] = useState<CelestialTargetKey>('earth');
  const [isRotating, setIsRotating] = useState(true);

  // Parallax tilt state for interactive CSS motion
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const target = CELESTIAL_TARGETS[selectedTarget];

  // Mouse / Touch Parallax Handler
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1 to 1
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1 to 1
    setTilt({ x: x * 12, y: -y * 12 });
  };

  const handlePointerLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  return (
    <div className="w-full space-y-6 select-none font-sans">
      {/* 1. Friendly Battery Saver / Lite Mode Banner */}
      <div className="p-4 rounded-[14px] bg-abyss/70 glass-strong border border-cyan-500/30 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Zap className="w-4 h-4 text-cyan-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-xs sm:text-sm font-bold text-white tracking-wide">
                {lang === 'si' && 'බැටරි ඉතිරි කිරීමේ සැහැල්ලු ප්‍රකාරය (Battery Saver View)'}
                {lang === 'ta' && 'பேட்டரி சேமிப்பு எளிய காட்சி (Battery Saver View)'}
                {lang === 'en' && 'Battery Saver View is Active'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-signal font-mono text-[10px] font-bold border border-emerald-500/30">
                {lang === 'si' ? 'සැහැල්ලු හා වේගවත්' : lang === 'ta' ? 'வேகமான காட்சி' : 'Fast & Low Battery'}
              </span>
            </div>
            <p className="text-xs text-ink-3 mt-0.5">
              {lang === 'si'
                ? 'දැනට බැටරිය ඉතිරි කරන සැහැල්ලු දසුන ක්‍රියාත්මකයි. 360° නිදහසේ කරකවා බැලීමට දකුණු පස බොත්තම ඔබන්න!'
                : lang === 'ta'
                ? 'தற்போது பேட்டரி சேமிப்பு காட்சி இயங்குகிறது. 360° சுழற்றிப் பார்க்க வலதுபுற பொத்தானை அழுத்தவும்!'
                : `Using lightweight view (${hardwareReason || `${cores} CPU cores`}${memoryGB ? ` · ${memoryGB}GB RAM` : ''}). Want to freely spin & zoom in full 3D?`}
            </p>
          </div>
        </div>

        {onLaunchFull3D && (
          <button
            type="button"
            onClick={onLaunchFull3D}
            className="w-full sm:w-auto px-4 py-2.5 rounded-[10px] bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-mono text-xs font-bold shadow-lg shadow-cyan-950/50 border border-cyan-400/40 flex items-center justify-center gap-2 transition hover:scale-102 active:scale-98 cursor-pointer shrink-0"
          >
            <Orbit className="w-3.5 h-3.5 text-cyan-200" />
            <span>
              {lang === 'si'
                ? 'සම්පූර්ණ 3D ක්‍රියාත්මක කරන්න'
                : lang === 'ta'
                ? 'முழு 3D-ஐ இயக்குக'
                : 'Switch to Interactive 3D'}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-cyan-200" />
          </button>
        )}
      </div>

      {/* 2. Target Switcher Carousel */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {(Object.keys(CELESTIAL_TARGETS) as CelestialTargetKey[]).map((key) => {
          const item = CELESTIAL_TARGETS[key];
          const isSelected = selectedTarget === key;
          return (
            <button
              key={key}
              onClick={() => setSelectedTarget(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-[10px] text-xs font-semibold font-display transition-all border whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border-cyan-400 shadow-md shadow-cyan-600/30'
                  : 'bg-abyss/70 text-ink-3 hover:text-ink border-line'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: isSelected ? '#ffffff' : item.haloColor }} />
              <span>{item.name[lang] || item.name.en}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Main Interactive Planetary Parallax Display */}
      <div 
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative w-full min-h-[460px] sm:min-h-[520px] rounded-3xl bg-gradient-to-b from-[#020617] via-[#010409] to-[#020617] border border-line p-6 sm:p-10 flex flex-col lg:flex-row items-center justify-between gap-8 overflow-hidden shadow-2xl transition-all"
        style={{ perspective: '1200px' }}
      >
        {/* Atmospheric Background Starscape Gradients */}
        <div 
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 50%, ${target.glowColor} 0%, transparent 70%)`
          }}
        />

        {/* Left: 3D-Look Tilt Globe Sphere Container with Pure CSS Parallax */}
        <div className="relative flex-1 flex items-center justify-center w-full max-w-md py-4">
          
          {/* Orbital Satellite Trajectory Ring */}
          <div 
            className="absolute w-[320px] h-[320px] sm:w-[400px] sm:h-[400px] rounded-full border border-dashed border-cyan-500/25 pointer-events-none"
            style={{
              transform: `rotateX(68deg) rotateY(${tilt.x * 0.4}deg)`,
              transition: 'transform 0.15s ease-out'
            }}
          >
            {/* Orbiting Marker */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-abyss/85 border border-cyan-400/60 text-cyan-300 font-mono text-[9px] shadow-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>
                {selectedTarget === 'earth'
                  ? 'EARTH ORBIT · ISS'
                  : selectedTarget === 'moon'
                  ? 'LUNAR ORBIT · ARTEMIS'
                  : selectedTarget === 'mars'
                  ? 'MARS ORBIT · PERSEVERANCE'
                  : 'SUN–EARTH L2 ORBIT'}
              </span>
            </div>
          </div>

          {/* Planetary Globe Sphere with Parallax Tilt & Rotational Animation */}
          <div
            className="relative w-56 h-56 sm:w-72 sm:h-72 rounded-full overflow-hidden shadow-2xl cursor-grab active:cursor-grabbing transition-transform duration-150 ease-out"
            style={{
              transform: `rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)`,
              boxShadow: `0 0 50px ${target.haloColor}, inset -24px -24px 60px rgba(0,0,0,0.9), inset 12px 12px 30px rgba(255,255,255,0.2)`
            }}
            onClick={() => setIsRotating(!isRotating)}
            onKeyDown={activateOnKey(() => setIsRotating((rotating) => !rotating))}
            role="button"
            tabIndex={0}
            aria-pressed={isRotating}
            aria-label="Toggle planetary rotation"
            title="Click to toggle planetary rotation"
          >
            {/* Offline Celestial Surface Layer (bundled local NASA textures or crisp offline visuals) */}
            {target.surfaceKind === 'texture' && target.image ? (
              <>
                <div
                  className={`w-full h-full rounded-full bg-cover bg-center ${isRotating ? 'animate-spin' : ''}`}
                  style={{
                    backgroundImage: `url(${target.image})`,
                    animationDuration: '60s',
                    animationTimingFunction: 'linear'
                  }}
                />
                {target.cloudOverlay ? (
                  <div
                    className={`absolute inset-0 rounded-full bg-cover bg-center opacity-45 mix-blend-screen pointer-events-none ${isRotating ? 'animate-spin' : ''}`}
                    style={{
                      backgroundImage: `url(${target.cloudOverlay})`,
                      animationDuration: '46s',
                      animationTimingFunction: 'linear'
                    }}
                  />
                ) : null}
              </>
            ) : target.surfaceKind === 'lunar' ? (
              <div
                className={`w-full h-full rounded-full ${isRotating ? 'animate-spin' : ''}`}
                style={{
                  backgroundImage: [
                    'radial-gradient(circle at 32% 38%, rgba(45,55,72,0.72) 0%, rgba(45,55,72,0.22) 22%, transparent 32%)',
                    'radial-gradient(circle at 64% 58%, rgba(51,65,85,0.68) 0%, rgba(51,65,85,0.2) 18%, transparent 28%)',
                    'radial-gradient(circle at 48% 24%, rgba(226,232,240,0.45) 0%, transparent 14%)',
                    'radial-gradient(circle at 72% 30%, rgba(30,41,59,0.55) 0%, transparent 15%)',
                    'radial-gradient(circle at 26% 68%, rgba(203,213,225,0.32) 0%, transparent 12%)',
                    'radial-gradient(circle at 40% 35%, #cbd5e1 0%, #94a3b8 42%, #475569 78%, #1e293b 100%)'
                  ].join(', '),
                  animationDuration: '75s',
                  animationTimingFunction: 'linear'
                }}
              />
            ) : (
              <div className="w-full h-full rounded-full bg-[radial-gradient(circle_at_35%_30%,#172554_0%,#050b16_65%,#03060e_100%)] flex items-center justify-center p-6">
                <svg
                  viewBox="0 0 200 200"
                  className="w-full h-full drop-shadow-[0_0_24px_rgba(245,158,11,0.45)]"
                  aria-hidden="true"
                >
                  {/* Five-layer diamond sunshield silhouette */}
                  <polygon
                    points="100,130 184,158 100,186 16,158"
                    fill="rgba(192,139,184,0.28)"
                    stroke="rgba(226,232,240,0.45)"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="100,122 178,150 100,176 22,150"
                    fill="rgba(148,163,184,0.22)"
                    stroke="rgba(148,163,184,0.4)"
                    strokeWidth="1"
                  />
                  {/* Gold hexagonal primary mirror cluster */}
                  {[
                    [100, 56], [80, 68], [120, 68],
                    [60, 80], [100, 80], [140, 80],
                    [80, 92], [120, 92], [100, 104],
                    [60, 104], [140, 104], [80, 116], [120, 116]
                  ].map(([cx, cy], idx) => (
                    <polygon
                      key={idx}
                      points={`${cx},${cy - 10} ${cx + 9},${cy - 5} ${cx + 9},${cy + 5} ${cx},${cy + 10} ${cx - 9},${cy + 5} ${cx - 9},${cy - 5}`}
                      fill={idx === 4 ? '#0a1322' : 'url(#jwstGoldHex)'}
                      stroke="#fef08a"
                      strokeWidth="0.9"
                    />
                  ))}
                  {/* Secondary mirror tripod */}
                  <line x1="100" y1="30" x2="100" y2="80" stroke="#e2e8f0" strokeWidth="1.4" opacity="0.8" />
                  <line x1="100" y1="30" x2="62" y2="112" stroke="#cbd5e1" strokeWidth="1.1" opacity="0.65" />
                  <line x1="100" y1="30" x2="138" y2="112" stroke="#cbd5e1" strokeWidth="1.1" opacity="0.65" />
                  <circle cx="100" cy="30" r="5" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.2" />
                  <defs>
                    <linearGradient id="jwstGoldHex" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#fde68a" />
                      <stop offset="55%" stopColor="#d97706" />
                      <stop offset="100%" stopColor="#92400e" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            )}

            {/* Atmosphere Rayleigh Scattering Cyan Rim Glow Filter */}
            <div 
              className="absolute inset-0 rounded-full pointer-events-none"
              style={{
                background: `radial-gradient(circle at 35% 35%, rgba(255,255,255,0.15) 0%, transparent 50%), radial-gradient(circle at 75% 75%, rgba(0,0,0,0.85) 0%, transparent 60%)`,
                boxShadow: `inset 0 0 25px ${target.haloColor}`
              }}
            />
          </div>

          {/* Interactive Hint Indicator */}
          <div className="absolute bottom-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-abyss/70 border border-line text-[10px] font-mono text-ink-3">
            <RotateCw className="w-3 h-3 text-cyan-400" />
            <span>Interactive CSS Parallax • Tilt device or hover mouse</span>
          </div>
        </div>

        {/* Right: Live Telemetry Readout & Celestial Facts */}
        <div className="relative z-10 flex-1 max-w-lg space-y-5">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[10px] uppercase font-bold tracking-wider">
              {target.type[lang] || target.type.en}
            </div>

            <h3 className="text-2xl sm:text-3xl font-black font-display text-white tracking-wide mt-2">
              {target.name[lang] || target.name.en}
            </h3>

            <p className="text-xs sm:text-sm text-ink-2 font-sans leading-relaxed mt-2">
              {target.description[lang] || target.description.en}
            </p>
          </div>

          {/* Telemetry Metric Cards Grid */}
          <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
            <div className="p-3 rounded-[10px] bg-abyss/70 border border-line">
              <span className="text-[10px] text-ink-4 uppercase">
                {lang === 'si' ? 'කක්ෂීය ප්‍රවේගය' : lang === 'ta' ? 'சுற்றுப்பாதை வேகம்' : 'Orbital Velocity'}
              </span>
              <div className="text-cyan-300 font-bold text-xs sm:text-sm mt-0.5">
                {target.telemetry.velocity}
              </div>
            </div>

            <div className="p-3 rounded-[10px] bg-abyss/70 border border-line">
              <span className="text-[10px] text-ink-4 uppercase">
                {lang === 'si' ? 'දුරස්ථභාවය' : lang === 'ta' ? 'தொலைவு' : 'Distance / Semimajor'}
              </span>
              <div className="text-sky-300 font-bold text-xs sm:text-sm mt-0.5">
                {target.telemetry.distance}
              </div>
            </div>

            <div className="p-3 rounded-[10px] bg-abyss/70 border border-line">
              <span className="text-[10px] text-ink-4 uppercase">
                {lang === 'si' ? 'ප්‍රමාණය' : lang === 'ta' ? 'அளவு' : 'Diameter / Dimensions'}
              </span>
              <div className="text-signal font-bold text-xs sm:text-sm mt-0.5">
                {target.telemetry.altitude}
              </div>
            </div>

            <div className="p-3 rounded-[10px] bg-abyss/70 border border-line">
              <span className="text-[10px] text-ink-4 uppercase">
                {lang === 'si' ? 'කාලාවර්තය' : lang === 'ta' ? 'கால அளவு' : 'Period / Cycle'}
              </span>
              <div className="text-amber-300 font-bold text-xs sm:text-sm mt-0.5">
                {target.telemetry.period}
              </div>
            </div>
          </div>

          {/* Surface Temperature & State */}
          <div className="p-3 rounded-[10px] bg-abyss/60 border border-line flex items-center justify-between text-xs font-mono">
            <span className="text-ink-3">
              {lang === 'si' ? 'මතුපිට උෂ්ණත්වය:' : lang === 'ta' ? 'மேற்பரப்பு வெப்பநிலை:' : 'Surface Temp:'}
            </span>
            <span className="text-white font-bold">{target.telemetry.temperature}</span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default LightweightEarthFallback;
