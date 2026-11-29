'use client';

import React, { useState, useRef, useMemo, useEffect, useCallback, memo } from 'react';
import { GlassModal } from '../ui/GlassModal';
import { 
  Sparkles, 
  Compass, 
  Crosshair, 
  Eye, 
  Layers, 
  RotateCcw, 
  Sun, 
  Moon, 
  Globe2, 
  Navigation, 
  Info, 
  Activity,
  Zap,
  Volume2,
  VolumeX,
  Target,
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  Smartphone,
  LocateFixed,
  Camera,
  Video,
  VideoOff,
  SwitchCamera,
  Flashlight,
  CameraOff,
  Download,
  Share2,
  Check,
  Maximize2,
  Radio,
  Sliders
} from 'lucide-react';
import { activateOnKey } from '../app/hooks';
import { a11yLabel } from '../lib/a11yLabels';

// Celestial bodies with real celestial coordinates (Azimuth 0-360°, Altitude 10-85°)
const CELESTIAL_BODIES = [
  {
    id: 'sun',
    type: 'star',
    category: 'Solar System',
    name: { en: 'The Sun (Sol)', si: 'සූර්යයා (සොල්)', ta: 'சூரியன் (Sol)' },
    subtitle: { en: 'G2V Main-Sequence Star • Solar Core', si: 'G2V ප්‍රධාන-අනුක්‍රමික තාරකාව', ta: 'G2V முதன்மை-வரிசை விண்மீன்' },
    azimuth: 145, // degrees from North
    altitude: 58, // degrees above horizon
    size: 32,
    glowColor: '#f59e0b',
    gradient: 'radial-gradient(circle, #fbbf24 0%, #f59e0b 60%, #b45309 100%)',
    pulseDelay: 0.1,
    details: {
      type: 'Yellow Dwarf (G2V)',
      distance: '1.00 AU (149.6M km)',
      spectralClass: 'G2V',
      apparentMagnitude: '-26.74',
      temperature: '5,778 K (surface)',
      funFact: {
        en: 'The Sun accounts for 99.86% of all mass in the Solar System.',
        si: 'සෞරග්‍රහ මණ්ඩලයේ සමස්ත ස්කන්ධයෙන් 99.86% ක්ම සූර්යයා සතු වේ.',
        ta: 'சூரிய மண்டலத்தின் மொத்த நிறையில் 99.86% சூரியனைக் கொண்டுள்ளது.'
      }
    }
  },
  {
    id: 'moon',
    type: 'moon',
    category: 'Solar System',
    name: { en: 'The Moon (Luna)', si: 'සඳ (ලූනා)', ta: 'சந்திரன் (Luna)' },
    subtitle: { en: 'Natural Satellite • Artemis Target', si: 'ස්වාභාවික උපග්‍රහයා • ආටෙමිස් ඉලක්කය', ta: 'இயற்கை துணைக்கோள் • ஆர்ட்டெமிஸ் இலக்கு' },
    azimuth: 220,
    altitude: 46,
    size: 26,
    glowColor: '#93c5fd',
    gradient: 'radial-gradient(circle, #f8fafc 0%, #cbd5e1 55%, #64748b 100%)',
    pulseDelay: 0.4,
    details: {
      type: 'Planetary-Mass Satellite',
      distance: '384,400 km (1.28 light-sec)',
      spectralClass: 'Reflected Solar',
      apparentMagnitude: '-12.74 (Full)',
      temperature: '-130°C to +120°C',
      funFact: {
        en: 'NASA Artemis III plans to land the next astronauts at the Moon’s permanently shadowed South Pole.',
        si: 'නාසා ආටෙමිස් III මඟින් ගගනගාමීන් සඳෙහි දක්ෂිණ ධ්‍රැවයට ගොඩබැස්සවීමට සැලසුම් කර ඇත.',
        ta: 'நாசா ஆர்ட்டெமிஸ் III அடுத்த விண்வெளி வீரர்களை சந்திரனின் தென் துருவத்தில் தரையிறக்க திட்டமிட்டுள்ளது.'
      }
    }
  },
  {
    id: 'mars',
    type: 'planet',
    category: 'Solar System',
    name: { en: 'Mars (The Red Planet)', si: 'අඟහරු (රතු ග්‍රහලෝකය)', ta: 'செவ்வாய் (சிவப்பு கிரகம்)' },
    subtitle: { en: 'Terrestrial Planet • Perseverance Rover', si: 'පාෂාණමය ග්‍රහලෝකය • පර්සවරන්ස් රෝවරය', ta: 'பாறை கிரகம் • பெர்செவரன்ஸ் ரோவர்' },
    azimuth: 82,
    altitude: 38,
    size: 24,
    glowColor: '#ef4444',
    gradient: 'radial-gradient(circle, #f87171 0%, #ef4444 60%, #991b1b 100%)',
    pulseDelay: 0.7,
    details: {
      type: 'Terrestrial Planet',
      distance: '1.52 AU (225M km avg)',
      spectralClass: 'Reflective Surface',
      apparentMagnitude: '-2.91 (at opposition)',
      temperature: '-63°C (average)',
      funFact: {
        en: 'Home to Olympus Mons, the largest volcano in the Solar System, three times higher than Mount Everest.',
        si: 'එවරස්ට් කන්ද මෙන් තුන් ගුණයකට වඩා උස ඔලිම්පස් මොන්ස් ගිනි කන්ද අඟහරු මත පිහිටා ඇත.',
        ta: 'எவரெஸ்ட் சிகரத்தை விட மூன்று மடங்கு உயரமான ஒலிம்பஸ் மோன்ஸ் எரிமலை செவ்வாயில் உள்ளது.'
      }
    }
  },
  {
    id: 'jupiter',
    type: 'planet',
    category: 'Solar System',
    name: { en: 'Jupiter & Europa', si: 'බ්‍රහස්පති සහ යුරෝපා', ta: 'வியாழன் மற்றும் யூரோப்பா' },
    subtitle: { en: 'Gas Giant • Europa Clipper Target', si: 'වායු යෝධයා • යුරෝපා ක්ලිපර් ඉලක්කය', ta: 'வாயு பெருங்கோள் • யூரோப்பா கிளிப்பர்' },
    azimuth: 295,
    altitude: 64,
    size: 28,
    glowColor: '#fb923c',
    gradient: 'radial-gradient(circle, #fed7aa 0%, #fb923c 60%, #c2410c 100%)',
    pulseDelay: 0.3,
    details: {
      type: 'Gas Giant Planet',
      distance: '5.20 AU (778M km)',
      spectralClass: 'Reflective Ammonia Cloudtops',
      apparentMagnitude: '-2.94',
      temperature: '-110°C (1 bar level)',
      funFact: {
        en: 'The Europa Clipper mission is on its way to investigate whether Europa harbors conditions suitable for life.',
        si: 'යුරෝපා ක්ලිපර් මෙහෙයුම එහි භූගත සාගරයේ ජීවය සඳහා හිතකර තත්ත්වයන් පවතීදැයි පරීක්ෂා කරමින් සිටී.',
        ta: 'யூரோப்பாவின் மேற்பரப்பு பெருங்கடலில் வாழ்க்கைக்கான நிலைமைகள் உள்ளதா என்பதை ஆராய யூரோப்பா கிளிப்பர் பயணிக்கிறது.'
      }
    }
  },
  {
    id: 'saturn',
    type: 'planet',
    category: 'Solar System',
    name: { en: 'Saturn (Ringed World)', si: 'සෙනසුරු', ta: 'சனி கிரகம்' },
    subtitle: { en: 'Ringed Wonder • Titan & Enceladus', si: 'වළලු සහිත අසිරිය • ටයිටන් සහ එන්සෙලඩස්', ta: 'வளையங்களின் அற்புதம் • டைட்டன்' },
    azimuth: 330,
    altitude: 28,
    size: 25,
    glowColor: '#fde047',
    gradient: 'radial-gradient(circle, #fef08a 0%, #eab308 65%, #854d0e 100%)',
    pulseDelay: 0.9,
    details: {
      type: 'Gas Giant with Planetary Rings',
      distance: '9.58 AU (1.43B km)',
      spectralClass: 'Reflective Ice/Dust Rings',
      apparentMagnitude: '+0.2',
      temperature: '-140°C',
      funFact: {
        en: 'Saturn’s rings are primarily made of chunks of water ice ranging from dust grains to house-sized boulders.',
        si: 'සෙනසුරුගේ වළලු ප්‍රධාන වශයෙන් ජල අයිස් කුට්ටි වලින් සමන්විත වේ.',
        ta: 'சனியின் வளையங்கள் முக்கியமாக நீர் பனித் துகள்களால் ஆனவை.'
      }
    }
  },
  {
    id: 'sirius',
    type: 'star',
    category: 'Deep Space',
    name: { en: 'Sirius (Alpha Canis Majoris)', si: 'සීරියස් (ලුබ්ධක)', ta: 'சிரியஸ் (வானத்து நாய் விண்மீன்)' },
    subtitle: { en: 'Brightest Star in Night Sky • Canis Major', si: 'රාත්‍රී අහසේ දීප්තිමත්ම තරුව', ta: 'இரவு வானின் மிக பிரகாசமான விண்மீன்' },
    azimuth: 175,
    altitude: 32,
    size: 22,
    glowColor: '#38bdf8',
    gradient: 'radial-gradient(circle, #e0f2fe 0%, #38bdf8 60%, #0284c7 100%)',
    pulseDelay: 0.2,
    details: {
      type: 'A-type Main-Sequence Binary Star',
      distance: '8.60 Light Years',
      spectralClass: 'A1V + DA2',
      apparentMagnitude: '-1.46',
      temperature: '9,940 K',
      funFact: {
        en: 'Sirius is a binary star system; its companion, Sirius B, was the first white dwarf star ever discovered.',
        si: 'සීරියස් යනු ද්විත්ව තාරකා පද්ධතියක් වන අතර එහි සහකරු ප්‍රථමයෙන් සොයාගත් සුදු වාමන තරුවයි.',
        ta: 'சிரியஸ் ஒரு இரட்டை விண்மீன் அமைப்பு; அதன் துணை விண்மீன் சிரியஸ் பி முதலில் கண்டுபிடிக்கப்பட்ட வெள்ளை குள்ள விண்மீனாகும்.'
      }
    }
  },
  {
    id: 'betelgeuse',
    type: 'star',
    category: 'Deep Space',
    name: { en: 'Betelgeuse (Alpha Orionis)', si: 'බීටල්ජූස් (ඔරායන්)', ta: 'பெட்டல்ஜியூஸ் (திருவாதிரை)' },
    subtitle: { en: 'Pulsating Red Supergiant • Orion', si: 'ස්පන්දනය වන රතු මහා යෝධ තාරකාව', ta: 'துடிக்கும் சிவப்பு பெரும் விண்மீன்' },
    azimuth: 110,
    altitude: 52,
    size: 27,
    glowColor: '#ea580c',
    gradient: 'radial-gradient(circle, #fdba74 0%, #ea580c 60%, #7c2d12 100%)',
    pulseDelay: 1.1,
    details: {
      type: 'Red Supergiant Semiregular Variable',
      distance: '642.5 Light Years',
      spectralClass: 'M1-2 Ia-ab',
      apparentMagnitude: '+0.50 (Variable)',
      temperature: '3,600 K',
      funFact: {
        en: 'Betelgeuse is nearing the end of its life and is expected to explode as a dramatic supernova within 100,000 years.',
        si: 'බීටල්ජූස් තාරකාව ඉදිරි වසර 100,000 තුළ සුපර්නෝවා පිපිරීමකින් විනාශ වනු ඇතැයි ගණනය කර ඇත.',
        ta: 'பெட்டல்ஜியூஸ் தனது வாழ்நாளின் இறுதியை எட்டியுள்ளது மற்றும் அடுத்த 100,000 ஆண்டுகளில் சூப்பர்நோவாவாக வெடிக்கும்.'
      }
    }
  },
  {
    id: 'polaris',
    type: 'star',
    category: 'Deep Space',
    name: { en: 'Polaris (North Star)', si: 'ධ්‍රැව තරුව (පොලාරිස්)', ta: 'துருவ விண்மீன் (Polaris)' },
    subtitle: { en: 'Celestial North Anchor • Ursa Minor', si: 'උතුරු ආකාශ නැංගුරම', ta: 'வட வான நங்கூரம்' },
    azimuth: 0,
    altitude: 72,
    size: 20,
    glowColor: '#a7f3d0',
    gradient: 'radial-gradient(circle, #f0fdf4 0%, #6ee7b7 60%, #059669 100%)',
    pulseDelay: 0.5,
    details: {
      type: 'Multiple Star System (F7Ib Supergiant)',
      distance: '433 Light Years',
      spectralClass: 'F7Ib',
      apparentMagnitude: '+1.98',
      temperature: '6,015 K',
      funFact: {
        en: 'Polaris sits almost directly above the Earth’s northern rotational axis, remaining stationary throughout the night.',
        si: 'පොලාරිස් පෘථිවියේ උතුරු භ්‍රමණ අක්ෂයට ඉහළින් පිහිටා ඇති බැවින් රාත්‍රිය පුරාම නිශ්චලව පෙනේ.',
        ta: 'துருவ விண்மீன் பூமியின் வடக்கு சுழற்சி அச்சுக்கு நேர் மேலே உள்ளது, இதனால் இரவு முழுவதும் நிலையாக காட்சியளிக்கிறது.'
      }
    }
  },
  {
    id: 'iss',
    type: 'spacecraft',
    category: 'Observatories',
    name: { en: 'ISS (Space Station)', si: 'ජාත්‍යන්තර අභ්‍යවකාශ මධ්‍යස්ථානය', ta: 'சர்வதேச விண்வெளி நிலையம்' },
    subtitle: { en: 'Crewed Microgravity Laboratory • LEO', si: 'පහළ පෘථිවි කක්ෂීය පර්යේෂණාගාරය', ta: 'நுண் ஈர்ப்பு விண்வெளி ஆய்வகம்' },
    azimuth: 195,
    altitude: 48,
    size: 26,
    glowColor: '#06b6d4',
    gradient: 'radial-gradient(circle, #67e8f9 0%, #06b6d4 60%, #0e7490 100%)',
    pulseDelay: 0.6,
    details: {
      type: 'Crewed Spacecraft Laboratory',
      distance: '418.6 km Altitude',
      spectralClass: 'Artificial Satellite (Solar Arrays)',
      apparentMagnitude: '-3.8 (Peak Pass)',
      temperature: 'Internal 24°C',
      funFact: {
        en: 'Orbiting Earth every 92 minutes at 27,600 km/h, astronauts witness 16 sunrises and sunsets daily.',
        si: 'පැයට කි.මී. 27,600ක වේගයෙන් ගමන් කරමින් දිනකට හිරු උදාවීම් සහ බැසයෑම් 16ක් දැකගත හැක.',
        ta: 'ஒவ்வொரு 92 நிமிடங்களுக்கும் பூமியைச் சுற்றி வரும் விண்வெளி வீரர்கள் தினமும் 16 சூரிய உதயங்களைக் காண்கின்றனர்.'
      }
    }
  },
  {
    id: 'jwst',
    type: 'spacecraft',
    category: 'Observatories',
    name: { en: 'James Webb Telescope (JWST)', si: 'ජේම්ස් වෙබ් අභ්‍යවකාශ දුරේක්ෂය', ta: 'ஜேம்ஸ் வெப் விண்வெளி தொலைநோக்கி' },
    subtitle: { en: 'Infrared Eye at Sun-Earth L2 Orbit', si: 'ලග්‍රාන්ජ් 2 ලක්ෂ්‍යයේ අධෝරක්ත ඇස', ta: 'L2 சுற்றுப்பாதையில் அகச்சிවப்பு கண்' },
    azimuth: 255,
    altitude: 41,
    size: 24,
    glowColor: '#eab308',
    gradient: 'radial-gradient(circle, #fef08a 0%, #ca8a04 60%, #713f12 100%)',
    pulseDelay: 0.8,
    details: {
      type: 'Cryogenic Infrared Observatory',
      distance: '1.5 Million km (Sun-Earth L2)',
      spectralClass: 'Artificial Satellite (Gold Beryllium)',
      apparentMagnitude: '+14 (Instrument Only)',
      temperature: '-233°C (Cryogenic)',
      funFact: {
        en: 'JWST’s five-layer tennis-court-sized sunshield cools instruments to 40 Kelvin (-233°C).',
        si: 'ජේම්ස් වෙබ් සතු ටෙනිස් පිටියක තරම් සූර්ය ආවරණය මඟින් උෂ්ණත්වය කෙල්වින් 40 දක්වා සිසිල් කෙරේ.',
        ta: 'ஜேம்ஸ் வெப் தொலைநோக்கியின் டென்னிஸ் மைதான அளவுள்ள சூரிய கவசம் கருவிகளை -233°C வரை குளிர்விக்கிறது.'
      }
    }
  }
];

// Major Constellations with constellation star coordinates
const CONSTELLATIONS = [
  {
    id: 'orion',
    name: { en: 'Orion (The Hunter)', si: 'ඔරායන් (දඩයක්කාරයා)', ta: 'ஓரியன் (வேடன் விண்மீன்)' },
    centerAz: 110,
    centerAlt: 50,
    stars: [
      { name: 'Betelgeuse', az: 106, alt: 54, mag: 0.5 },
      { name: 'Bellatrix', az: 115, alt: 53, mag: 1.6 },
      { name: 'Alnitak', az: 108, alt: 49, mag: 1.7 },
      { name: 'Alnilam', az: 110, alt: 49.5, mag: 1.7 },
      { name: 'Mintaka', az: 112, alt: 50, mag: 2.2 },
      { name: 'Saiph', az: 107, alt: 45, mag: 2.1 },
      { name: 'Rigel', az: 116, alt: 44, mag: 0.1 }
    ],
    lines: [
      [0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6]
    ]
  },
  {
    id: 'ursa_major',
    name: { en: 'Ursa Major (Big Dipper)', si: 'මහා වලසා (සප්තර්ෂි)', ta: 'சப்தரிஷி மண்டலம் (Ursa Major)' },
    centerAz: 350,
    centerAlt: 68,
    stars: [
      { name: 'Dubhe', az: 345, alt: 72, mag: 1.8 },
      { name: 'Merak', az: 344, alt: 67, mag: 2.4 },
      { name: 'Phecda', az: 350, alt: 65, mag: 2.4 },
      { name: 'Megrez', az: 351, alt: 70, mag: 3.3 },
      { name: 'Alioth', az: 355, alt: 71, mag: 1.8 },
      { name: 'Mizar', az: 358, alt: 70, mag: 2.2 },
      { name: 'Alkaid', az: 2, alt: 66, mag: 1.9 }
    ],
    lines: [
      [0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]
    ]
  },
  {
    id: 'cassiopeia',
    name: { en: 'Cassiopeia (The Queen)', si: 'කැසියෝපියා', ta: 'காசியோபியா' },
    centerAz: 30,
    centerAlt: 62,
    stars: [
      { name: 'Caph', az: 22, alt: 60, mag: 2.3 },
      { name: 'Schedar', az: 26, alt: 64, mag: 2.2 },
      { name: 'Navi', az: 30, alt: 63, mag: 2.1 },
      { name: 'Ruchbah', az: 34, alt: 65, mag: 2.7 },
      { name: 'Segin', az: 38, alt: 61, mag: 3.4 }
    ],
    lines: [
      [0, 1], [1, 2], [2, 3], [3, 4]
    ]
  },
  {
    id: 'southern_cross',
    name: { en: 'Southern Cross (Crux)', si: 'දකුණු කුරුසිය', ta: 'தெற்கு சிலுவை (Crux)' },
    centerAz: 185,
    centerAlt: 24,
    stars: [
      { name: 'Acrux', az: 185, alt: 21, mag: 0.8 },
      { name: 'Mimosa', az: 188, alt: 25, mag: 1.2 },
      { name: 'Gacrux', az: 185, alt: 27, mag: 1.6 },
      { name: 'Imai', az: 182, alt: 24, mag: 2.8 }
    ],
    lines: [
      [0, 2], [1, 3]
    ]
  }
];

function ARStarMap({ lang = 'en', onSelectTarget = null }) {
  // Mode: default to 'sky_dome' (360° Cosmic Sky Dome) so camera permission is
  // never requested on page load; 'real_ar' requires explicit user activation.
  const [arMode, setArMode] = useState('sky_dome');
  const [selectedBodyId, setSelectedBodyId] = useState('mars');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [showConstellations, setShowConstellations] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Orientation tracking (Heading Azimuth 0-360°, Pitch Altitude -90° to +90°)
  const [heading, setHeading] = useState(110); // Center on Orion/Mars initially
  const [pitch, setPitch] = useState(45); // Looking up ~45°
  const [isGyroActive, setIsGyroActive] = useState(false);
  const [isGyroSupported, setIsGyroSupported] = useState(false);
  const [isAligned, setIsAligned] = useState(false);
  const [targetConstellationId, setTargetConstellationId] = useState('orion');

  // Camera State — strictly opt-in via explicit user gesture
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'requesting' | 'active' | 'denied' | 'unsupported' | 'error'
  const [cameraFacing, setCameraFacing] = useState('environment'); // 'environment' (back) | 'user' (front)
  const [cameraError, setCameraError] = useState(null);
  const [isTorchSupported, setIsTorchSupported] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [showDossierModal, setShowDossierModal] = useState(false);

  // Drag interaction refs for manual panning
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, startHeading: 0, startPitch: 0 });

  // DOM & Resource Refs
  const videoRef = useRef(null);
  const viewfinderRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const isMountedRef = useRef(true);
  const prevAlignedRef = useRef(false);
  const audioCtxRef = useRef(null);

  // Field of View (horizontal ~68°, vertical ~50°)
  const FOV_H = 68;
  const FOV_V = 50;

  // Selected Celestial Body Object
  const selectedBody = useMemo(() => {
    return CELESTIAL_BODIES.find(b => b.id === selectedBodyId) || CELESTIAL_BODIES[0];
  }, [selectedBodyId]);

  // Target Constellation Object
  const targetConstellation = useMemo(() => {
    return CONSTELLATIONS.find(c => c.id === targetConstellationId) || CONSTELLATIONS[0];
  }, [targetConstellationId]);

  // Stop Camera and release all WebRTC media tracks cleanly
  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsTorchSupported(false);
    setIsTorchOn(false);
  }, []);

  // Start Real AR Camera Stream — called ONLY from explicit user interaction
  const startCamera = useCallback(async (facingMode = 'environment') => {
    setCameraError(null);

    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setIsCameraActive(false);
      setCameraStatus('unsupported');
      setCameraError('unsupported');
      return;
    }

    setCameraStatus('requesting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });

      // If the component unmounted while the permission dialog was open, stop tracks immediately.
      if (!isMountedRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        const playResult = videoRef.current.play?.();
        if (playResult && typeof playResult.catch === 'function') {
          playResult.catch(() => {});
        }
      }

      // Check for flashlight/torch capability on active video track
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const capabilities = videoTrack.getCapabilities ? videoTrack.getCapabilities() : {};
        setIsTorchSupported(Boolean(capabilities && capabilities.torch));
      }

      setIsCameraActive(true);
      setCameraStatus('active');
    } catch (err) {
      if (!isMountedRef.current) return;
      console.warn('Real AR Camera access failed or denied:', err);
      const errName = err && typeof err.name === 'string' ? err.name : '';
      const isDenied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError';
      const isUnsupported =
        errName === 'NotFoundError' ||
        errName === 'DevicesNotFoundError' ||
        errName === 'OverconstrainedError';

      setIsCameraActive(false);
      setIsTorchSupported(false);
      setIsTorchOn(false);
      setCameraStatus(isDenied ? 'denied' : isUnsupported ? 'unsupported' : 'error');
      setCameraError(isDenied ? 'denied' : isUnsupported ? 'unsupported' : (err?.message || 'error'));
    }
  }, []);

  // Explicitly enter Live AR setup view (does NOT auto-request camera permission)
  const handleEnterRealArMode = useCallback(() => {
    setArMode('real_ar');
  }, []);

  // Explicitly exit Live AR mode: stop all media tracks and return to 360° Sky Dome
  const handleExitRealArMode = useCallback(() => {
    stopCamera();
    setCameraError(null);
    setCameraStatus('idle');
    setArMode('sky_dome');
  }, [stopCamera]);

  // Toggle Torch / Flashlight
  const toggleTorch = async () => {
    if (!cameraStreamRef.current || !isTorchSupported) return;
    try {
      const track = cameraStreamRef.current.getVideoTracks()[0];
      const nextState = !isTorchOn;
      await track.applyConstraints({
        advanced: [{ torch: nextState }]
      });
      setIsTorchOn(nextState);
    } catch (e) {
      console.warn('Flashlight control error:', e);
    }
  };

  // Flip Camera Front / Rear (only switches active stream; never prompts while inactive)
  const flipCamera = () => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    if (isCameraActive) {
      startCamera(nextFacing);
    }
  };

  // Cleanup-only lifecycle: NEVER auto-start camera on mount; always release tracks on unmount.
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  // Device Orientation Listener (Gyroscope + Compass)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.DeviceOrientationEvent) {
      setIsGyroSupported(true);
    }

    if (!isGyroActive) return;

    let rafId = 0;
    let pendingHeading = null;
    let pendingPitch = null;
    let lastHeading = null;
    let lastPitch = null;

    const flushOrientation = () => {
      rafId = 0;
      if (pendingHeading !== null && pendingHeading !== lastHeading) {
        lastHeading = pendingHeading;
        setHeading(pendingHeading);
      }
      if (pendingPitch !== null && pendingPitch !== lastPitch) {
        lastPitch = pendingPitch;
        setPitch(pendingPitch);
      }
    };

    const handleOrientation = (e) => {
      // 1. Compass Azimuth / Heading (0° North, 90° East)
      let currentHeading = null;
      if (typeof e.webkitCompassHeading !== 'undefined' && e.webkitCompassHeading !== null) {
        currentHeading = e.webkitCompassHeading;
      } else if (e.alpha !== null && typeof e.alpha !== 'undefined') {
        currentHeading = (360 - e.alpha) % 360;
      }

      // 2. Pitch / Altitude (-90° to +90°)
      // e.beta represents front-to-back tilt in degrees (-180 to 180)
      let currentPitch = null;
      if (e.beta !== null && typeof e.beta !== 'undefined') {
        // When holding phone upright in portrait, beta is ~90° (horizon), tilted up towards zenith is ~45° to 0°
        currentPitch = Math.max(-10, Math.min(88, e.beta));
      }

      if (currentHeading !== null && !isNaN(currentHeading)) {
        pendingHeading = Math.round(currentHeading);
      }
      if (currentPitch !== null && !isNaN(currentPitch)) {
        pendingPitch = Math.round(currentPitch);
      }

      // Coalesce high-frequency (60-120 Hz) sensor events into one rAF update
      if (rafId === 0) {
        rafId = requestAnimationFrame(flushOrientation);
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
      if (rafId !== 0) cancelAnimationFrame(rafId);
    };
  }, [isGyroActive]);

  // Ensure lazy AudioContext is cleanly closed on unmount
  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    };
  }, []);

  // Toggle Gyroscope
  const toggleGyro = async () => {
    if (isGyroActive) {
      setIsGyroActive(false);
      return;
    }

    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission === 'granted') {
          setIsGyroActive(true);
        }
      } catch (err) {
        setIsGyroActive(true);
      }
    } else {
      setIsGyroActive(true);
    }
  };

  // Sound Synthesizer for Lock-on feedback (reuses one lazy AudioContext)
  const playTargetLockChime = useCallback(() => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      [880, 1320, 1760].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.04);
        gain.gain.setValueAtTime(0.001, now + i * 0.04);
        gain.gain.linearRampToValueAtTime(0.14, now + i * 0.04 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.04);
        osc.stop(now + i * 0.04 + 0.22);
      });
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([20, 40, 20]);
      }
    } catch {}
  }, [soundEnabled]);

  // Calculate alignment to selected target
  useEffect(() => {
    const rawDiffAz = selectedBody.azimuth - heading;
    const deltaAz = ((rawDiffAz + 540) % 360) - 180;
    const deltaAlt = selectedBody.altitude - pitch;
    const angularDistance = Math.sqrt(deltaAz * deltaAz + deltaAlt * deltaAlt);
    const locked = angularDistance <= 5.5;

    setIsAligned(locked);
    if (locked && !prevAlignedRef.current) {
      playTargetLockChime();
    }
    prevAlignedRef.current = locked;
  }, [heading, pitch, selectedBody, playTargetLockChime]);

  // Touch / Mouse Dragging for manual camera look
  const handlePointerDown = (e) => {
    if (isGyroActive) return; // Gyroscope is controlling orientation
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startHeading: heading,
      startPitch: pitch
    };
  };

  const handlePointerMove = (e) => {
    if (!isDragging || isGyroActive) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;

    // 0.25 degrees per pixel
    const newHeading = ((dragStartRef.current.startHeading - dx * 0.25) % 360 + 360) % 360;
    const newPitch = Math.max(-10, Math.min(88, dragStartRef.current.startPitch + dy * 0.25));

    setHeading(Math.round(newHeading));
    setPitch(Math.round(newPitch));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  // Snap View directly to selected target coordinates
  const handleSnapToTarget = (body) => {
    setSelectedBodyId(body.id);
    setHeading(body.azimuth);
    setPitch(body.altitude);
    if (onSelectTarget) onSelectTarget(body);
  };

  // Convert Celestial Azimuth/Altitude to Real-Time Viewfinder Screen Coordinates (X, Y)
  const calculateScreenPosition = (targetAz, targetAlt, containerWidth, containerHeight) => {
    const rawDiffAz = targetAz - heading;
    const deltaAz = ((rawDiffAz + 540) % 360) - 180; // horizontal angle offset (-180° to +180°)
    const deltaAlt = targetAlt - pitch; // vertical angle offset

    const isInsideView = Math.abs(deltaAz) <= (FOV_H / 2) && Math.abs(deltaAlt) <= (FOV_V / 2);

    // Projected normalized screen coordinates (0 to 1)
    const normX = 0.5 + (deltaAz / FOV_H);
    const normY = 0.5 - (deltaAlt / FOV_V);

    const screenX = normX * containerWidth;
    const screenY = normY * containerHeight;

    return {
      x: screenX,
      y: screenY,
      isInsideView,
      deltaAz,
      deltaAlt,
      distanceAngle: Math.round(Math.sqrt(deltaAz * deltaAz + deltaAlt * deltaAlt))
    };
  };

  // AR Snapshot / Photo Capture combining camera frame + glowing AR overlay
  const handleCaptureSnapshot = async () => {
    if (!viewfinderRef.current) return;
    setIsCapturing(true);

    try {
      const container = viewfinderRef.current;
      const canvas = document.createElement('canvas');
      const width = container.clientWidth || 800;
      const height = container.clientHeight || 500;
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);

      // 1. Draw Camera video frame if camera is running
      if (videoRef.current && isCameraActive) {
        ctx.drawImage(videoRef.current, 0, 0, width, height);
      } else {
        // Draw deep space gradient background
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, '#030712');
        bgGrad.addColorStop(1, '#0b132b');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Draw HUD Grid & Crosshairs
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(40, 40, width - 80, height - 80);

      // Center crosshair
      const cx = width / 2;
      const cy = height / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy); ctx.lineTo(cx + 20, cy);
      ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy + 20);
      ctx.stroke();

      // 3. Render visible celestial objects
      CELESTIAL_BODIES.forEach(body => {
        const pos = calculateScreenPosition(body.azimuth, body.altitude, width, height);
        if (pos.isInsideView) {
          // Outer glow circle
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, body.size * 0.7, 0, Math.PI * 2);
          ctx.fillStyle = body.glowColor;
          ctx.shadowColor = body.glowColor;
          ctx.shadowBlur = 18;
          ctx.fill();

          // Body text label
          ctx.font = 'bold 12px Orbitron, sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(body.name[lang] || body.name.en, pos.x + body.size * 0.8, pos.y - 6);
          ctx.font = '10px monospace';
          ctx.fillStyle = 'rgba(203, 213, 225, 0.9)';
          ctx.fillText(`Az: ${body.azimuth}° • Alt: ${body.altitude}°`, pos.x + body.size * 0.8, pos.y + 10);
        }
      });

      // 4. Telemetry Stamp
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#22d3ee';
      ctx.shadowBlur = 0;
      ctx.fillText(`NASA AR SKY CAM • HDG: ${heading}° • PITCH: ${pitch}°`, 50, height - 55);
      ctx.fillText(new Date().toUTCString(), 50, height - 40);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setSnapshotDataUrl(dataUrl);
    } catch (err) {
      console.warn('Snapshot error:', err);
    } finally {
      setIsCapturing(false);
    }
  };

  // Multilingual UI Texts
  const UI = {
    en: {
      heading: '360° Sky Star Map & AR Sky Camera',
      subheading: 'Drag across the sky below to look around in 360°, tap any planet or star card to jump straight to it, or turn on your phone camera for live sky AR!',
      modeRealAr: 'Live Real-AR Camera',
      modeSkyDome: '360° Cosmic Sky Dome',
      startCamera: 'Activate AR Camera',
      stopCamera: 'Disable Camera',
      exitAr: 'Exit AR Mode',
      returnSkyDome: 'Return to 360° Sky Dome',
      cameraPromptTitle: 'Camera Access for Live AR Overlay',
      cameraPromptDesc: 'COSMORA uses your device camera locally on-screen to overlay planets, stars, and satellites onto your night sky. Video stays on your device and is never uploaded.',
      cameraRequesting: 'Waiting for camera permission…',
      cameraDeniedTitle: 'Camera Permission Denied',
      cameraDeniedDesc: 'Live camera access was not granted. You can continue exploring in 360° Cosmic Sky Dome mode, or enable camera permission in your browser settings and try again.',
      cameraUnsupportedTitle: 'Camera Unavailable on This Device',
      cameraUnsupportedDesc: 'This browser or device does not expose a compatible camera stream. Use the interactive 360° Cosmic Sky Dome to inspect planets, stars, and satellites.',
      cameraErrorTitle: 'Could Not Start Camera',
      cameraErrorDesc: 'Unable to open the camera stream right now. You can return to the 360° Cosmic Sky Dome or retry manually.',
      retryCamera: 'Try Camera Again',
      cameraFlip: 'Flip Lens',
      torchOn: 'Torch On',
      torchOff: 'Torch Off',
      gyroOn: 'Sensors Active',
      gyroOff: 'Activate Gyroscope',
      targetLocked: 'TARGET LOCKED',
      snapToTarget: 'Snap View to Target',
      capturePhoto: 'Capture AR Photo',
      azimuth: 'Azimuth',
      altitude: 'Altitude',
      compassHeading: 'Heading',
      dossier: 'Scientific Dossier',
      filterAll: 'All Celestial Bodies',
      filterPlanets: 'Planets & Moon',
      filterStars: 'Stars & Constellations',
      filterCraft: 'Spacecraft & Satellites'
    },
    si: {
      heading: '360° අහසේ තරු සිතියම සහ සජීවී AR කැමරාව',
      subheading: 'පහත අහස මත අදිමින් 360° වටපිට බලන්න, ඕනෑම ග්‍රහලෝකයක් හෝ තරුවක් මත ඔබා එතැනට යොමු කරන්න, නැතහොත් දුරකථන කැමරාවෙන් සජීවී AR අහස බලන්න!',
      modeRealAr: 'සැබෑ AR කැමරාව',
      modeSkyDome: '360° අභ්‍යවකාශ ගෝලය',
      startCamera: 'AR කැමරාව අරඹන්න',
      stopCamera: 'කැමරාව නවතන්න',
      exitAr: 'AR මාදිලියෙන් ඉවත් වන්න',
      returnSkyDome: '360° අභ්‍යවකාශ ගෝලයට යන්න',
      cameraPromptTitle: 'සජීවී AR සඳහා කැමරා අවසරය',
      cameraPromptDesc: 'රාත්‍රී අහස මත ග්‍රහලෝක, තාරකා සහ චන්ද්‍රිකා පෙන්වීමට පමණක් ඔබේ උපාංගයේ කැමරාව දේශීයව භාවිතා වේ. වීඩියෝ දර්ශන උඩුගත නොකෙරේ.',
      cameraRequesting: 'කැමරා අවසරය අපේක්ෂාවෙන්…',
      cameraDeniedTitle: 'කැමරා අවසරය ප්‍රතික්ෂේප විය',
      cameraDeniedDesc: 'කැමරා ප්‍රවේශය ලබා දී නොමැත. ඔබට 360° අභ්‍යවකාශ ගෝලය මාදිලිය දිගටම භාවිතා කළ හැකිය.',
      cameraUnsupportedTitle: 'කැමරාව ලබා ගත නොහැක',
      cameraUnsupportedDesc: 'මෙම බ්‍රව්සරයේ හෝ උපාංගයේ ගැළපෙන කැමරාවක් හමු නොවීය. 360° අභ්‍යවකාශ ගෝලය භාවිතා කරන්න.',
      cameraErrorTitle: 'කැමරාව ආරම්භ කළ නොහැකි විය',
      cameraErrorDesc: 'දැනට කැමරා ප්‍රවාහය විවෘත කළ නොහැක. 360° අභ්‍යවකාශ ගෝලයට ආපසු යන්න හෝ නැවත උත්සාහ කරන්න.',
      retryCamera: 'නැවත උත්සාහ කරන්න',
      cameraFlip: 'කැමරාව මාරු කරන්න',
      torchOn: 'ෆ්ලෑෂ්ලයට් සක්‍රියයි',
      torchOff: 'ෆ්ලෑෂ්ලයට් අක්‍රියයි',
      gyroOn: 'සංවේදක සක්‍රියයි',
      gyroOff: 'ගයිරෝස්කෝප් සක්‍රිය කරන්න',
      targetLocked: 'ඉලක්කය කේන්ද්‍රගත විය',
      snapToTarget: 'ඉලක්කයට සමපාත කරන්න',
      capturePhoto: 'AR ඡායාරූපයක් ගන්න',
      azimuth: 'දිගංශය',
      altitude: 'උන්නතාංශය',
      compassHeading: 'දිශානතිය',
      dossier: 'විද්‍යාත්මක තොරතුරු',
      filterAll: 'සියලු වස්තූන්',
      filterPlanets: 'ග්‍රහලෝක සහ සඳ',
      filterStars: 'තරු සහ තාරකා රටා',
      filterCraft: 'අභ්‍යවකාශ යානා'
    },
    ta: {
      heading: '360° வான நட்சத்திர வரைபடம் & நேரலை AR கேமரா',
      subheading: 'கீழே வானை இழுத்து 360° சுற்றிப் பாருங்கள், எந்தக் கோள் அல்லது நட்சத்திரத்தையும் தட்டி நேராகச் செல்லுங்கள், அல்லது தொலைபேசி AR கேமராவை இயக்குங்கள்!',
      modeRealAr: 'நேரலை AR கேமரா',
      modeSkyDome: '360° விண்வெளி மண்டலம்',
      startCamera: 'AR கேமராவை இயக்குக',
      stopCamera: 'கேமராவை நிறுத்துக',
      exitAr: 'AR பயன்முறையிலிருந்து வெளியேறு',
      returnSkyDome: '360° விண்வெளி மண்டலத்திற்குத் திரும்பு',
      cameraPromptTitle: 'நேரலை AR காட்சிக்கான கேமரா அணுகல்',
      cameraPromptDesc: 'உங்கள் இரவு வானில் கோள்கள், விண்மீன்கள் மற்றும் செயற்கைக்கோள்களைக் காட்ட உங்கள் சாதன கேமரா உள்ளூரில் மட்டுமே பயன்படுத்தப்படும். வீடியோ பதிவேற்றப்படாது.',
      cameraRequesting: 'கேமரா அனுமதிக்காகக் காத்திருக்கிறது…',
      cameraDeniedTitle: 'கேமரா அனுமதி மறுக்கப்பட்டது',
      cameraDeniedDesc: 'கேமரா அணுகல் வழங்கப்படவில்லை. 360° விண்வெளி மண்டல பயன்முறையில் தொடர்ந்து ஆராயலாம்.',
      cameraUnsupportedTitle: 'இந்தச் சாதனத்தில் கேமரா கிடைக்கவில்லை',
      cameraUnsupportedDesc: 'இந்த உலாவி அல்லது சாதனத்தில் இணக்கமான கேமரா இல்லை. 360° விண்வெளி மண்டலத்தைப் பயன்படுத்தவும்.',
      cameraErrorTitle: 'கேமராவைத் தொடங்க முடியவில்லை',
      cameraErrorDesc: 'தற்போது கேமராவைத் திறக்க முடியவில்லை. 360° விண்வெளி மண்டலத்திற்குத் திரும்பலாம் அல்லது மீண்டும் முயற்சிக்கலாம்.',
      retryCamera: 'மீண்டும் முயற்சிக்கவும்',
      cameraFlip: 'கேமராவை மாற்றுக',
      torchOn: 'விளக்கு ஆன்',
      torchOff: 'விளக்கு ஆஃப்',
      gyroOn: 'சென்சார் செயலில்',
      gyroOff: 'கைரோஸ்கோப் இயக்குக',
      targetLocked: 'இலக்கு பூட்டப்பட்டது',
      snapToTarget: 'இலக்குக்கு சீரமைக்கவும்',
      capturePhoto: 'AR புகைப்படம் எடுக்கவும்',
      azimuth: 'திசைக் கோணம்',
      altitude: 'உயரக் கோணம்',
      compassHeading: 'திசை',
      dossier: 'அறிவியல் ஆவணம்',
      filterAll: 'அனைத்து உடல்கள்',
      filterPlanets: 'கோள்கள் & சந்திரன்',
      filterStars: 'விண்மீன்கள் & கூட்டங்கள்',
      filterCraft: 'விண்கலங்கள்'
    }
  };

  const t = UI[lang] || UI.en;

  // Filtered celestial bodies
  const filteredBodies = useMemo(() => {
    if (filterCategory === 'PLANETS') return CELESTIAL_BODIES.filter(b => b.type === 'planet' || b.type === 'moon');
    if (filterCategory === 'STARS') return CELESTIAL_BODIES.filter(b => b.type === 'star');
    if (filterCategory === 'CRAFT') return CELESTIAL_BODIES.filter(b => b.type === 'spacecraft');
    return CELESTIAL_BODIES;
  }, [filterCategory]);

  return (
    <div className="w-full space-y-5 select-none font-sans">
      
      {/* Top Banner & AR Mode Switcher */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950/80 to-slate-950 border border-line p-5 sm:p-6 shadow-2xl glass-strong">
        <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono mb-2">
              <Camera className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>{arMode === 'real_ar' ? 'REAL WEBRTC CAMERA AR' : '360° CELESTIAL DOME'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-display text-white tracking-wide">
              {t.heading}
            </h2>
            <p className="text-xs sm:text-sm text-ink-2 mt-1 max-w-2xl font-sans">
              {t.subheading}
            </p>
          </div>

          {/* AR Mode Toggle Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center p-1 rounded-[14px] bg-surface/65 border border-line shadow-inner">
              <button
                type="button"
                data-testid="ar-mode-real-btn"
                onClick={handleEnterRealArMode}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-xs font-mono font-bold transition-all cursor-pointer ${
                  arMode === 'real_ar'
                    ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg shadow-cyan-950/50'
                    : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                <Video className="w-4 h-4 text-cyan-300" />
                <span>{t.modeRealAr}</span>
              </button>

              <button
                type="button"
                data-testid="ar-mode-skydome-btn"
                onClick={handleExitRealArMode}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-xs font-mono font-bold transition-all cursor-pointer ${
                  arMode === 'sky_dome'
                    ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg shadow-cyan-950/50'
                    : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                <Compass className="w-4 h-4 text-indigo-300" />
                <span>{t.modeSkyDome}</span>
              </button>
            </div>

            {arMode === 'real_ar' && isCameraActive && (
              <button
                type="button"
                data-testid="ar-exit-active-btn"
                onClick={handleExitRealArMode}
                className="px-3.5 py-2 rounded-[14px] bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <CameraOff className="w-4 h-4" />
                <span>{t.exitAr}</span>
              </button>
            )}

            {/* Gyroscope toggle */}
            <button
              type="button"
              onClick={toggleGyro}
              className={`p-2.5 rounded-[14px] border glass shadow-xl transition-all cursor-pointer flex items-center gap-1.5 text-xs font-mono font-bold ${
                isGyroActive
                  ? 'bg-emerald-500/20 border-emerald-400 text-signal shadow-[0_0_15px_rgba(52,211,153,0.4)]'
                  : 'bg-surface/65 hover:bg-surface-2 border-line text-ink-2 hover:text-ink'
              }`}
              title={isGyroActive ? t.gyroOn : t.gyroOff}
            >
              <Smartphone className={`w-4 h-4 ${isGyroActive ? 'text-signal animate-pulse' : ''}`} />
              <span className="hidden sm:inline">{isGyroActive ? t.gyroOn : t.gyroOff}</span>
            </button>
          </div>
        </div>

        {/* Telemetry Indicator Ribbon */}
        <div className="mt-4 pt-3 border-t border-line flex items-center justify-between flex-wrap gap-2 text-xs font-mono text-ink-3">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-cyan-300 font-bold">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              HDG: {heading}° ({heading >= 315 || heading < 45 ? 'N' : heading < 135 ? 'E' : heading < 225 ? 'S' : 'W'})
            </span>
            <span className="flex items-center gap-1.5 text-indigo-300 font-bold">
              <Navigation className="w-3.5 h-3.5 text-indigo-400" />
              PITCH: {pitch}°
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAligned ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-signal font-bold animate-pulse">
                <CheckCircle2 className="w-3.5 h-3.5 text-signal" />
                {t.targetLocked}: {selectedBody.name[lang] || selectedBody.name.en}
              </span>
            ) : (
              <span className="text-ink-4 text-[11px]">
                Target: {selectedBody.name[lang] || selectedBody.name.en} (Az: {selectedBody.azimuth}°, Alt: {selectedBody.altitude}°)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main AR Viewfinder & Interactive Canvas */}
      <div 
        ref={viewfinderRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative w-full h-[520px] sm:h-[620px] rounded-3xl overflow-hidden bg-abyss border border-line/90 shadow-2xl cursor-grab active:cursor-grabbing select-none"
      >
        {/* Layer 1: Real Camera Feed Video Backdrop */}
        {arMode === 'real_ar' && (
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
              isCameraActive ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Fallback Cosmic Night Sky Panorama Backdrop (When camera is disabled or in sky_dome mode) */}
        {(!isCameraActive || arMode === 'sky_dome') && (
          <div className="absolute inset-0 bg-gradient-to-b from-[#020617] via-[#0b0f19] to-[#050a18] overflow-hidden pointer-events-none">
            {/* Ambient Cosmic Nebulae */}
            <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
            <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-cyan-600/10 rounded-full blur-3xl" />

            {/* Horizon Gradients */}
            <div className="absolute bottom-0 inset-x-0 h-40 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
            <div className="absolute bottom-20 inset-x-0 border-b border-dashed border-cyan-500/20 text-center">
              <span className="px-3 py-0.5 rounded-full bg-abyss/70 border border-line text-[10px] font-mono text-cyan-400">
                ASTRONOMICAL HORIZON • 0° ALTITUDE
              </span>
            </div>
          </div>
        )}

        {/* Layer 2: AR Holographic HUD Grid & Overlays */}
        {showGrid && (
          <div className="absolute inset-0 pointer-events-none border border-cyan-500/20 rounded-3xl m-3">
            {/* Viewfinder Corner Framing Brackets */}
            <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-cyan-400" />
            <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-cyan-400" />
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-cyan-400" />
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-cyan-400" />

            {/* Pitch Horizon Ladder Lines */}
            <div className="absolute inset-y-0 left-8 flex flex-col justify-between py-12 text-[10px] font-mono text-cyan-400/60">
              <span>+75° ZENITH</span>
              <span>+50° SKY</span>
              <span>+25° MID</span>
              <span>0° HORIZON</span>
            </div>
          </div>
        )}

        {/* Center Reticle Lock-On Target Frame */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20">
          <div className={`relative flex items-center justify-center transition-all duration-300 ${
            isAligned ? 'scale-110' : 'scale-100'
          }`}>
            {/* Animated Concentric Rings */}
            <div className={`w-28 h-28 rounded-full border-2 transition-all duration-300 ${
              isAligned 
                ? 'border-emerald-400 bg-emerald-500/10 shadow-[0_0_30px_rgba(52,211,153,0.6)] animate-pulse' 
                : 'border-cyan-400/40 border-dashed animate-spin'
            }`} style={{ animationDuration: isAligned ? '1s' : '30s' }} />

            <div className={`absolute w-14 h-14 rounded-full border ${
              isAligned ? 'border-emerald-400' : 'border-cyan-400/70'
            }`} />

            <Crosshair className={`absolute w-6 h-6 ${
              isAligned ? 'text-signal' : 'text-cyan-400/80'
            }`} />

            {/* Alignment Tag */}
            {isAligned && (
              <div className="absolute -top-10 px-3 py-1 rounded-[10px] bg-emerald-950/90 border border-emerald-400 text-signal text-xs font-mono font-bold tracking-wider shadow-2xl whitespace-nowrap">
                TARGET ACQUIRED
              </div>
            )}
          </div>
        </div>

        {/* Layer 3: Constellation Overlay Vectors */}
        {showConstellations && viewfinderRef.current && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
            {CONSTELLATIONS.map(c => {
              const width = viewfinderRef.current?.clientWidth || 800;
              const height = viewfinderRef.current?.clientHeight || 600;

              return (
                <g key={c.id}>
                  {c.lines.map(([i1, i2], lineIdx) => {
                    const s1 = c.stars[i1];
                    const s2 = c.stars[i2];
                    const p1 = calculateScreenPosition(s1.az, s1.alt, width, height);
                    const p2 = calculateScreenPosition(s2.az, s2.alt, width, height);

                    if (p1.isInsideView || p2.isInsideView) {
                      return (
                        <line
                          key={lineIdx}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="#818cf8"
                          strokeWidth="1.5"
                          strokeDasharray="4, 4"
                          opacity="0.65"
                        />
                      );
                    }
                    return null;
                  })}

                  {/* Constellation Star dots */}
                  {c.stars.map((s, starIdx) => {
                    const p = calculateScreenPosition(s.az, s.alt, width, height);
                    if (p.isInsideView) {
                      return (
                        <g key={starIdx}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={s.mag < 1 ? 4.5 : 3}
                            fill="#ffffff"
                            filter="drop-shadow(0 0 6px #818cf8)"
                          />
                        </g>
                      );
                    }
                    return null;
                  })}
                </g>
              );
            })}
          </svg>
        )}

        {/* Layer 4: Real-Time Augmented Reality Celestial Body Overlays */}
        {viewfinderRef.current && filteredBodies.map(body => {
          const width = viewfinderRef.current?.clientWidth || 800;
          const height = viewfinderRef.current?.clientHeight || 600;
          const pos = calculateScreenPosition(body.azimuth, body.altitude, width, height);
          const isSelected = selectedBodyId === body.id;

          // Inside Viewfinder Display
          if (pos.isInsideView) {
            return (
              <div
                key={body.id}
                role="button"
                tabIndex={0}
                aria-label={body.name[lang] || body.name.en}
                onKeyDown={activateOnKey(() => {
                  setSelectedBodyId(body.id);
                  if (onSelectTarget) onSelectTarget(body);
                })}
                onClick={() => {
                  setSelectedBodyId(body.id);
                  if (onSelectTarget) onSelectTarget(body);
                }}
                style={{
                  left: `${pos.x}px`,
                  top: `${pos.y}px`,
                  transform: 'translate(-50%, -50%)'
                }}
                className="absolute z-20 cursor-pointer group"
              >
                {/* Glowing Pulsing Ring */}
                <div
                  className="relative flex items-center justify-center transition-transform group-hover:scale-125"
                  style={{ width: `${body.size}px`, height: `${body.size}px` }}
                >
                  <div
                    className="absolute inset-0 rounded-full animate-ping opacity-60"
                    style={{ backgroundColor: body.glowColor }}
                  />
                  <div
                    className="relative w-full h-full rounded-full border-2 border-white/80 shadow-2xl flex items-center justify-center"
                    style={{
                      background: body.gradient,
                      boxShadow: `0 0 25px ${body.glowColor}`
                    }}
                  />
                </div>

                {/* AR HUD Targeting Label Callout */}
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 px-2.5 py-1 rounded-[10px] bg-abyss/85 glass border border-cyan-400/60 shadow-2xl whitespace-nowrap text-center">
                  <div className="text-[11px] font-bold text-white font-display">
                    {body.name[lang] || body.name.en}
                  </div>
                  <div className="text-[9px] font-mono text-cyan-300">
                    Az {body.azimuth}° • Alt {body.altitude}° • {body.details.distance}
                  </div>
                </div>
              </div>
            );
          }

          // Out-of-View Off-Screen AR Compass Navigator Arrow
          if (isSelected) {
            // Clamp pointer to perimeter edge
            const clampedX = Math.max(30, Math.min(width - 30, (width / 2) + Math.sign(pos.deltaAz) * (width * 0.44)));
            const clampedY = Math.max(30, Math.min(height - 30, (height / 2) - Math.sign(pos.deltaAlt) * (height * 0.44)));

            return (
              <div
                key={`guide-${body.id}`}
                role="button"
                tabIndex={0}
                onKeyDown={activateOnKey(() => handleSnapToTarget(body))}
                onClick={() => handleSnapToTarget(body)}
                style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-30 cursor-pointer animate-bounce"
              >
                <div className="px-3 py-1.5 rounded-[14px] bg-gradient-to-r from-cyan-600 to-indigo-600 border border-white text-white text-xs font-mono font-bold shadow-[0_0_20px_rgba(6,182,212,0.8)] flex items-center gap-1.5 whitespace-nowrap">
                  <Navigation className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Turn {Math.round(pos.distanceAngle)}° towards {body.name[lang]?.split(' ')[0] || body.name.en.split(' ')[0]}</span>
                </div>
              </div>
            );
          }

          return null;
        })}

        {/* Explicit Camera Activation / Permission Status Overlay (when in Real-AR mode without active stream) */}
        {arMode === 'real_ar' && !isCameraActive && (
          <div
            data-testid="ar-camera-consent-panel"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-abyss/75 glass"
          >
            <div
              role="region"
              aria-live="polite"
              className="w-full max-w-md rounded-3xl bg-abyss/95 border border-line-strong p-6 text-center shadow-2xl space-y-4"
            >
              <div className="mx-auto w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
                {cameraStatus === 'denied' || cameraStatus === 'unsupported' || cameraStatus === 'error' ? (
                  <CameraOff className="w-6 h-6 text-amber-300" />
                ) : (
                  <Camera className="w-6 h-6 text-cyan-300" />
                )}
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-bold font-display text-white">
                  {cameraStatus === 'denied'
                    ? t.cameraDeniedTitle
                    : cameraStatus === 'unsupported'
                      ? t.cameraUnsupportedTitle
                      : cameraStatus === 'error'
                        ? t.cameraErrorTitle
                        : t.cameraPromptTitle}
                </h3>
                <p className="text-xs leading-relaxed text-ink-2 font-sans">
                  {cameraStatus === 'requesting'
                    ? t.cameraRequesting
                    : cameraStatus === 'denied'
                      ? t.cameraDeniedDesc
                      : cameraStatus === 'unsupported'
                        ? t.cameraUnsupportedDesc
                        : cameraStatus === 'error'
                          ? (cameraError && cameraError !== 'error' ? `${t.cameraErrorDesc} (${cameraError})` : t.cameraErrorDesc)
                          : t.cameraPromptDesc}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {cameraStatus !== 'unsupported' && (
                  <button
                    type="button"
                    data-testid="ar-activate-camera-btn"
                    disabled={cameraStatus === 'requesting'}
                    onClick={() => startCamera(cameraFacing)}
                    className="px-4 py-2.5 rounded-[12px] bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-60 text-white text-xs font-mono font-bold shadow-lg shadow-cyan-950/50 transition-all cursor-pointer inline-flex items-center gap-2"
                  >
                    <Video className="w-4 h-4" />
                    <span>
                      {cameraStatus === 'denied' || cameraStatus === 'error'
                        ? t.retryCamera
                        : t.startCamera}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="ar-exit-mode-btn"
                  onClick={handleExitRealArMode}
                  className="px-4 py-2.5 rounded-[12px] bg-surface-2/80 hover:bg-slate-700 border border-line text-ink text-xs font-mono font-bold transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <Compass className="w-4 h-4 text-indigo-300" />
                  <span>{t.returnSkyDome}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Viewfinder Controls Floating Strip (Top-Right) */}
        <div className="absolute top-4 right-4 z-30 flex flex-col gap-2">
          {/* Real Camera Toggle Button */}
          {arMode === 'real_ar' && (
            <>
              <button
                type="button"
                aria-label={isCameraActive ? t.stopCamera : t.startCamera}
                onClick={() => {
                  if (isCameraActive) {
                    stopCamera();
                    setCameraStatus('idle');
                  } else {
                    startCamera(cameraFacing);
                  }
                }}
                className={`p-2.5 rounded-[14px] border glass-strong shadow-xl transition-all cursor-pointer flex items-center justify-center ${
                  isCameraActive
                    ? 'bg-emerald-500/20 border-emerald-400 text-signal shadow-[0_0_15px_rgba(52,211,153,0.4)]'
                    : 'bg-surface/65 border-line text-ink-2 hover:text-ink'
                }`}
                title={isCameraActive ? t.stopCamera : t.startCamera}
              >
                {isCameraActive ? <Video className="w-4 h-4 text-signal" /> : <VideoOff className="w-4 h-4" />}
              </button>

              {/* Camera Flip (Rear / Front) */}
              {isCameraActive && (
                <button
                  type="button"
                  aria-label={t.cameraFlip}
                  onClick={flipCamera}
                  className="p-2.5 rounded-[14px] bg-surface/65 hover:bg-surface-2 border border-line text-ink-2 hover:text-cyan-400 shadow-xl transition-colors cursor-pointer flex items-center justify-center"
                  title={t.cameraFlip}
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>
              )}

              {/* Torch / Flashlight Toggle */}
              {isTorchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`p-2.5 rounded-[14px] border glass-strong shadow-xl transition-all cursor-pointer flex items-center justify-center ${
                    isTorchOn
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-surface/65 border-line text-ink-2 hover:text-ink'
                  }`}
                  title={isTorchOn ? t.torchOff : t.torchOn}
                >
                  <Flashlight className="w-4 h-4" />
                </button>
              )}
            </>
          )}

          {/* AR Photo Capture Button */}
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            disabled={isCapturing}
            className="p-2.5 rounded-[14px] bg-gradient-to-tr from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 border border-white/50 text-white shadow-xl shadow-cyan-950/60 transition-all cursor-pointer flex items-center justify-center"
            title={t.capturePhoto}
          >
            <Camera className="w-4 h-4" />
          </button>

          {/* Audio lock toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2.5 rounded-[14px] bg-surface/65 hover:bg-surface-2 border border-line text-ink-2 hover:text-cyan-400 shadow-xl transition-colors cursor-pointer flex items-center justify-center"
            title="Audio Feedback"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>

        {/* Bottom Floating Telemetry Overlay Card */}
        <div className="absolute bottom-4 inset-x-4 z-30 pointer-events-none">
          <div className="p-4 rounded-3xl bg-abyss/85 glass-strong border border-line/90 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 pointer-events-auto">
            <div className="flex items-center gap-3">
              <div 
                className="w-10 h-10 rounded-[14px] border flex items-center justify-center shadow-lg"
                style={{
                  background: selectedBody.gradient,
                  borderColor: selectedBody.glowColor,
                  boxShadow: `0 0 15px ${selectedBody.glowColor}`
                }}
              >
                <Target className="w-5 h-5 text-white animate-pulse" />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-bold text-white font-display">
                    {selectedBody.name[lang] || selectedBody.name.en}
                  </span>
                  <span className="px-2 py-0.5 rounded-[8px] bg-cyan-500/20 text-cyan-300 text-[10px] font-mono">
                    {selectedBody.details.type}
                  </span>
                </div>
                <div className="text-xs text-ink-3 font-sans mt-0.5">
                  {selectedBody.subtitle[lang] || selectedBody.subtitle.en}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSnapToTarget(selectedBody)}
                className="px-3.5 py-2 rounded-[10px] bg-surface-2/70 hover:bg-slate-700 border border-line text-xs font-mono font-bold text-cyan-300 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{t.snapToTarget}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDossierModal(true)}
                className="px-4 py-2 rounded-[10px] bg-gradient-to-r from-cyan-600 to-indigo-600 text-white text-xs font-mono font-bold transition-all shadow-lg shadow-cyan-950/50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Info className="w-3.5 h-3.5" />
                <span>{t.dossier}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Target Selector Carousel Bar */}
      <div className="rounded-3xl bg-surface/60 glass-strong border border-line p-5 shadow-xl space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-ink-2">
            <Target className="w-4 h-4 text-cyan-400" />
            <span>Select Target to Track in Real AR:</span>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-mono">
            {['ALL', 'PLANETS', 'STARS', 'CRAFT'].map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-2.5 py-1 rounded-[10px] transition-all cursor-pointer ${
                  filterCategory === cat
                    ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-300 font-bold'
                    : 'bg-abyss/60 border border-line text-ink-3 hover:text-ink-2'
                }`}
              >
                {cat === 'ALL' ? t.filterAll : cat === 'PLANETS' ? t.filterPlanets : cat === 'STARS' ? t.filterStars : t.filterCraft}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 pt-1">
          {filteredBodies.map(body => {
            const isSelected = selectedBodyId === body.id;
            return (
              <button
                key={body.id}
                type="button"
                onClick={() => handleSnapToTarget(body)}
                className={`p-3 rounded-[14px] border text-left transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between ${
                  isSelected
                    ? 'bg-surface/60 border-cyan-400 shadow-xl shadow-cyan-950/50'
                    : 'bg-abyss/60 hover:bg-surface/60 border-line'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div 
                    className="w-4 h-4 rounded-full shadow-md"
                    style={{ background: body.gradient, boxShadow: `0 0 10px ${body.glowColor}` }}
                  />
                  <span className="text-[10px] font-mono text-cyan-400">
                    Az {body.azimuth}°
                  </span>
                </div>

                <div className="mt-2">
                  <div className="text-xs font-bold text-white font-display truncate">
                    {body.name[lang] || body.name.en}
                  </div>
                  <div className="text-[10px] font-mono text-ink-3 mt-0.5 truncate">
                    Alt {body.altitude}° • {body.category}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Snapshot Preview & Download Dialog (migrated to centralized GlassModal) */}
      <GlassModal
        open={Boolean(snapshotDataUrl)}
        onClose={() => setSnapshotDataUrl(null)}
        size="lg"
        title="Real AR Sky Capture Completed"
        closeLabel={a11yLabel('close', lang)}
        icon={<Camera className="h-4 w-4 text-cyan-300" aria-hidden="true" />}
      >
        {snapshotDataUrl ? (
          <div className="space-y-4 overflow-y-auto p-5">
            <div className="overflow-hidden rounded-[14px] border border-line bg-surface/60">
              <img src={snapshotDataUrl} alt="AR Sky Capture" className="h-auto w-full object-cover" />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSnapshotDataUrl(null)}
                className="lg-btn min-h-10 rounded-[10px] px-4 font-mono text-xs text-ink-2"
              >
                Close
              </button>
              <a
                href={snapshotDataUrl}
                download={`NASA_AR_SKY_${Date.now()}.jpg`}
                className="lg-btn lg-btn--primary flex min-h-10 items-center gap-1.5 rounded-[10px] px-5 font-mono text-xs font-bold"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save AR Photo</span>
              </a>
            </div>
          </div>
        ) : null}
      </GlassModal>

      {/* Deep Scientific Dossier Modal (migrated to centralized GlassModal) */}
      <GlassModal
        open={showDossierModal}
        onClose={() => setShowDossierModal(false)}
        size="md"
        title={selectedBody.name[lang] || selectedBody.name.en}
        description={selectedBody.details.type}
        closeLabel={a11yLabel('close', lang)}
        icon={
          <div
            className="flex h-8 w-8 items-center justify-center rounded-[10px]"
            style={{ background: selectedBody.gradient }}
            aria-hidden="true"
          />
        }
      >
        <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* Metric Grid */}
          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="rounded-[10px] border border-line bg-surface/60 p-3">
              <span className="block text-[10px] text-ink-3">COORDINATES</span>
              <span className="font-bold text-white">Az: {selectedBody.azimuth}° • Alt: {selectedBody.altitude}°</span>
            </div>
            <div className="rounded-[10px] border border-line bg-surface/60 p-3">
              <span className="block text-[10px] text-ink-3">DISTANCE</span>
              <span className="font-bold text-white">{selectedBody.details.distance}</span>
            </div>
            <div className="rounded-[10px] border border-line bg-surface/60 p-3">
              <span className="block text-[10px] text-ink-3">TEMPERATURE</span>
              <span className="font-bold text-white">{selectedBody.details.temperature}</span>
            </div>
            <div className="rounded-[10px] border border-line bg-surface/60 p-3">
              <span className="block text-[10px] text-ink-3">APPARENT MAGNITUDE</span>
              <span className="font-bold text-white">{selectedBody.details.apparentMagnitude}</span>
            </div>
          </div>

          <div className="space-y-1 rounded-[14px] border border-cyan-500/30 bg-cyan-950/30 p-4 text-xs text-ink-2">
            <div className="font-mono font-bold text-cyan-300">NASA Science Insight:</div>
            <p className="font-sans leading-relaxed">
              {selectedBody.details.funFact[lang] || selectedBody.details.funFact.en}
            </p>
          </div>

          <div className="flex items-center justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowDossierModal(false)}
              className="lg-btn lg-btn--primary min-h-10 rounded-[10px] px-5 font-mono text-xs font-bold"
            >
              Dismiss
            </button>
          </div>
        </div>
      </GlassModal>
    </div>
  );
}

export default memo(ARStarMap);
