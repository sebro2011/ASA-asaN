'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback, Suspense, memo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  Float,
  AdaptiveDpr,
  AdaptiveEvents,
  PerformanceMonitor,
} from '@react-three/drei';
import DynamicStarfield from './DynamicStarfield.jsx';
import { FallbackPlanet, ModelErrorBoundary } from './FallbackPlanet.jsx';
import SpaceEnvironment from '../three/lighting/SpaceEnvironment';
import CinematicPostprocessing from '../three/postprocessing/CinematicPostprocessing';
import { useDevicePerformance } from '../hooks/useDevicePerformance';
import {
  getLabSceneConfig,
  JWST_HONEYCOMB_OFFSETS,
  LAB_SUN_POSITION,
} from '../three/labConfig';
import { createCameraTweenController } from '../three/cameraTween';
import AdaptiveFpsMonitor from '../three/AdaptiveFpsMonitor';
import WebGLContextRecovery from '../three/WebGLContextRecovery';
import ErrorBoundary from '../ui/ErrorBoundary';
import LightweightEarthFallback from './LightweightEarthFallback';
import { EARTH_TEXTURES } from '../three/earthConfig';
import {
  createFallbackPlanetaryTexture,
  createLunarRegolithTextures,
} from '../three/textures/proceduralTextures';
import {
  createManagedShaderMaterial,
  createUniforms,
  EARTH_ATMOSPHERE_FRAGMENT_GLSL,
  EARTH_CLOUDS_FRAGMENT_GLSL,
  EARTH_SURFACE_FRAGMENT_GLSL,
  EARTH_VERTEX_GLSL,
  PLANET_ATMOSPHERE_FRAGMENT_GLSL,
} from '../three/shaders';
import * as THREE from 'three';
import { motion } from 'framer-motion';
import {
  RotateCcw,
  Play,
  Pause,
  Sun,
  Sparkles,
  Gauge,
  Layers,
  Globe2,
  Eye,
  Lightbulb,
  Zap,
} from 'lucide-react';

const TWO_PI = Math.PI * 2;
const LAB_SUN_DIR = new THREE.Vector3(...LAB_SUN_POSITION).normalize();

/**
 * Target Celestial Bodies & Spacecraft with Plain-Language Trilingual Guides
 */
const TARGETS = [
  {
    id: 'earth',
    type: 'planet',
    categoryLabel: {
      en: 'Our Home Planet',
      si: 'අපේ මව් ග්‍රහලෝකය',
      ta: 'நமது தாய் கோள்',
    },
    name: {
      en: 'Planet Earth',
      si: 'පෘථිවිය (Earth)',
      ta: 'பூமி (Earth)',
    },
    subtitle: {
      en: 'Blue oceans, white clouds & glowing night cities',
      si: 'නිල් සාගර, සුදු වලාකුළු සහ රාත්‍රී නගර ආලෝකය',
      ta: 'நீலக் கடல்கள், வெள்ளை மேகங்கள் & இரவு நகர விளக்குகள்',
    },
    story: {
      en: 'Earth is the third planet from the Sun and the only world known to support life. Its blanket of air (atmosphere) gives us breathable oxygen, protects us from space radiation, and keeps oceans liquid.',
      si: 'සූර්යයාගේ සිට තුන්වන ග්‍රහලෝකය වන පෘථිවිය ජීවය පවතින බවට දන්නා එකම ලෝකයයි. එහි වායුගෝලය හුස්ම ගැනීමට ඔක්සිජන් ලබා දෙන අතර සාගර ජලය ආරක්ෂා කරයි.',
      ta: 'சூரியனிலிருந்து மூன்றாவது கோளான பூமி, உயிரினங்கள் வாழும் ஒரே அறியப்பட்ட உலகமாகும். இதன் வளிமண்டலம் சுவாசிக்க ஆக்சிஜனையும் கடல்களுக்குப் பாதுகாப்பையும் தருகிறது.',
    },
    tryTip: {
      en: 'Try this: Drag Earth around to its dark night side to spot glowing city lights across continents!',
      si: 'මෙය අත්හදා බලන්න: මහාද්වීප පුරා දිලිසෙන රාත්‍රී නගර ආලෝකය බැලීමට පෘථිවියේ අඳුරු පැත්තට කරකවන්න!',
      ta: 'இதைச் செய்து பாருங்கள்: இரவு நேர நகர விளக்குகளைக் காண பூமியின் இருண்ட பகுதிக்கு இழுத்துச் சுழற்றுங்கள்!',
    },
    cameraPosition: [0, 4, 12],
    glowColor: '#38bdf8',
    facts: {
      distance: {
        en: '150 million km from the Sun',
        si: 'සූර්යයාගේ සිට කි.මී. මිලියන 150',
        ta: 'சூரியனிலிருந்து 15 கோடி கி.மீ',
      },
      speed: {
        en: '107,000 km/h around the Sun',
        si: 'පැයට කි.මී. 107,000 (සූර්යයා වටා)',
        ta: 'மணிக்கு 1,07,000 கி.மீ வேகம்',
      },
      size: {
        en: '12,742 km wide (1 year = 365 days)',
        si: 'විෂ්කම්භය කි.මී. 12,742 (වසරක් = දින 365)',
        ta: '12,742 கி.மீ அகலம் (1 வருடம் = 365 நாட்கள்)',
      },
      temperature: {
        en: '+15°C average surface',
        si: 'සාමාන්‍ය උෂ්ණත්වය +15°C',
        ta: 'சராசரி வெப்பநிலை +15°C',
      },
      air: {
        en: 'Breathable air: 78% Nitrogen, 21% Oxygen',
        si: 'හුස්ම ගත හැකි වාතය: නයිට්‍රජන් 78%, ඔක්සිජන් 21%',
        ta: 'சுவாசிக்கக்கூடிய காற்று: 78% நைட்ரஜன், 21% ஆக்சிஜன்',
      },
    },
  },
  {
    id: 'mars',
    type: 'planet',
    categoryLabel: {
      en: 'Rocky Planet',
      si: 'පාෂාණමය ග්‍රහලෝකය',
      ta: 'பாறைக் கோள்',
    },
    name: {
      en: 'Mars (Red Planet)',
      si: 'අඟහරු (රතු ග්‍රහයා)',
      ta: 'செவ்வாய் (சிவப்பு கோள்)',
    },
    subtitle: {
      en: 'Rusty desert world · Home to Perseverance & Curiosity rovers',
      si: 'රතු කාන්තාර ලෝකය · පර්සවරන්ස් රෝවරය ක්‍රියාත්මක වන ග්‍රහයා',
      ta: 'செந்நிற பாலைவன உலகம் · பெர்சவரன்ஸ் ரோவர் செயல்படும் கோள்',
    },
    story: {
      en: 'Mars looks red because its soil is rich in rusty iron minerals. Billions of years ago it had rivers and lakes — today NASA robot rovers explore its dry craters for clues of ancient life.',
      si: 'පසෙහි ඇති යකඩ මලකඩ නිසා අඟහරු රතු පැහැයෙන් දිස්වේ. වසර බිලියන ගණනකට පෙර මෙහි ගංගා සහ විල් පැවති අතර, අද නාසා රෝවර එහි පැරණි ජීවී සලකුණු සොයයි.',
      ta: 'மண்ணில் உள்ள இரும்புத் துரு காரணமாக செவ்வாய் சிவப்பாகத் தெரிகிறது. பல கோடி ஆண்டுகளுக்கு முன் இங்கு ஆறுகளும் ஏரிகளும் இருந்தன; இன்று நாசா ரோவர்கள் ஆய்வு செய்கின்றன.',
    },
    tryTip: {
      en: 'Try this: Click "Atmosphere" on and off to see Mars’s thin dusty orange sky glow!',
      si: 'මෙය අත්හදා බලන්න: අඟහරුගේ සිහින් දූවිලි වායුගෝලය බැලීමට "වායුගෝලය" බොත්තම ඔන්/ඕෆ් කර බලන්න!',
      ta: 'இதைச் செய்து பாருங்கள்: செவ்வாயின் மெல்லிய தூசி வளிமண்டலத்தைக் காண "வளிமண்டலம்" பொத்தானை மாற்றிப் பாருங்கள்!',
    },
    cameraPosition: [0, 3, 10],
    glowColor: '#ea580c',
    facts: {
      distance: {
        en: '228 million km from the Sun',
        si: 'සූර්යයාගේ සිට කි.මී. මිලියන 228',
        ta: 'சூரியனிலிருந்து 22.8 கோடி கி.மீ',
      },
      speed: {
        en: '86,700 km/h around the Sun',
        si: 'පැයට කි.මී. 86,700 (සූර්යයා වටා)',
        ta: 'மணிக்கு 86,700 கி.மீ வேகம்',
      },
      size: {
        en: '6,779 km wide (~half the width of Earth)',
        si: 'විෂ්කම්භය කි.මී. 6,779 (පෘථිවියෙන් හරි අඩක් පමණ)',
        ta: '6,779 கி.மீ அகலம் (பூமியில் பாதி அளவு)',
      },
      temperature: {
        en: '-63°C average (freezing cold!)',
        si: 'සාමාන්‍ය උෂ්ණත්වය -63°C (ඉතා සීතලයි)',
        ta: 'சராசரி வெப்பநிலை -63°C (மிகக் குளிர்)',
      },
      air: {
        en: 'Very thin Carbon Dioxide air (100× thinner than Earth)',
        si: 'ඉතා තුනී කාබන් ඩයොක්සයිඩ් වායුගෝලය (හුස්ම ගත නොහැක)',
        ta: 'மிக மெல்லிய கார்பன் டை ஆக்சைடு காற்று',
      },
    },
  },
  {
    id: 'moon',
    type: 'celestial',
    categoryLabel: {
      en: 'Natural Moon',
      si: 'ස්වාභාවික උපග්‍රහයා',
      ta: 'இயற்கை துணைக்கோள்',
    },
    name: {
      en: "Earth's Moon",
      si: 'චන්ද්‍රයා (සඳ)',
      ta: 'நிலவு (Moon)',
    },
    subtitle: {
      en: 'Cratered airless world · Apollo landings & Artemis target',
      si: 'ආවාට සහිත ලෝකය · ඇපලෝ සහ ආටෙමිස් මෙහෙයුම් ඉලක්කය',
      ta: 'பள்ளங்கள் நிறைந்த உலகம் · அப்பல்லோ & ஆர்ட்டெமிஸ் இலக்கு',
    },
    story: {
      en: 'The Moon is Earth’s closest neighbor in space and the only other world humans have walked on. Because it has no wind or rain, Apollo astronaut footprints remain untouched after 50+ years!',
      si: 'සඳ යනු අභ්‍යවකාශයේ අපට ළඟම අසල්වැසියා සහ මිනිසා පා තැබූ එකම වෙනත් ලෝකයයි. එහි සුළඟ හෝ වැස්ස නොමැති නිසා ඇපලෝ ගගනගාමීන්ගේ පා සටහන් අදටත් නොමැකී පවතී!',
      ta: 'விண்வெளியில் பூமிக்கு மிக அருகிலுள்ள உலகம் நிலவு; மனிதர்கள் காலடி வைத்த ஒரே பிற உலகமும் இதுவே. காற்று அல்லது மழை இல்லாததால் காலடித்தடங்கள் அழியாமல் உள்ளன!',
    },
    tryTip: {
      en: 'Try this: Move the "Sunlight" slider to watch sharp shadows stretch across lunar craters!',
      si: 'මෙය අත්හදා බලන්න: සඳ මත ආවාටවල සෙවනැලි වෙනස් වන හැටි බැලීමට "සූර්යාලෝකය" ස්ලයිඩරය එහා මෙහා කරන්න!',
      ta: 'இதைச் செய்து பாருங்கள்: நிலவின் பள்ளங்களில் நிழல்கள் மாறுவதைக் காண "சூரிய ஒளி" நகர்த்தியை மாற்றிப் பாருங்கள்!',
    },
    cameraPosition: [0, 2.5, 8],
    glowColor: '#94a3b8',
    facts: {
      distance: {
        en: '384,400 km from Earth (~3 days by spacecraft)',
        si: 'පෘථිවියේ සිට කි.මී. 384,400 (යානයකින් දින 3ක ගමනක්)',
        ta: 'பூமியிலிருந்து 3,84,400 கி.மீ (~3 நாள் பயணம்)',
      },
      speed: {
        en: '3,680 km/h orbiting Earth',
        si: 'පැයට කි.මී. 3,680 (පෘථිවිය වටා)',
        ta: 'மணிக்கு 3,680 கி.மீ வேகம்',
      },
      size: {
        en: '3,474 km wide (~1/4 the width of Earth)',
        si: 'විෂ්කම්භය කි.මී. 3,474 (පෘථිවියෙන් 1/4ක් පමණ)',
        ta: '3,474 கி.மீ அகலம் (பூமியில் கால் பங்கு)',
      },
      temperature: {
        en: '+120°C in sunlight · -130°C at night',
        si: 'දහවල +120°C · රාත්‍රියේ -130°C',
        ta: 'பகலில் +120°C · இரவில் -130°C',
      },
      air: {
        en: 'No air (hard vacuum — sky looks pitch black even in daytime)',
        si: 'වාතය නොමැත (රික්තයක් — දහවල් කාලයේත් අහස කළු පැහැතිය)',
        ta: 'காற்று இல்லை (வெற்றிடம் — பகலிலும் வானம் கருப்பாகத் தெரியும்)',
      },
    },
  },
  {
    id: 'jwst',
    type: 'spacecraft',
    categoryLabel: {
      en: 'Space Telescope',
      si: 'අභ්‍යවකාශ දුරේක්ෂය',
      ta: 'விண்வெளி தொலைநோக்கி',
    },
    name: {
      en: 'James Webb Telescope',
      si: 'ජේම්ස් වෙබ් දුරේක්ෂය',
      ta: 'ஜேம்ஸ் வெப் தொலைநோக்கி',
    },
    subtitle: {
      en: '18 gold mirrors & 5-layer sunshield peering into deep time',
      si: 'රන් දර්පණ 18ක් සහ ස්ථර 5ක සූර්ය ආවරණය සහිත දුරේක්ෂය',
      ta: '18 தங்க கண்ணாடிகள் & 5 அடுக்கு சூரியக் கவசம் கொண்ட தொலைநோக்கி',
    },
    story: {
      en: 'Webb is the largest telescope ever sent into space! Its 18 gold-coated hexagonal mirrors capture faint infrared heat-light from galaxies formed over 13 billion years ago.',
      si: 'ජේම්ස් වෙබ් යනු මෙතෙක් අභ්‍යවකාශයට යැවූ විශාලතම දුරේක්ෂයයි! එහි රන් ආලේපිත දර්පණ 18 මඟින් වසර බිලියන 13කට පෙර බිහිවූ ඈතම මන්දාකිණි නිරීක්ෂණය කරයි.',
      ta: 'விண்வெளிக்கு அனுப்பப்பட்ட மிகப்பெரிய தொலைநோக்கி வெப்! இதன் 18 தங்கக் கண்ணாடிகள் 1300 கோடி ஆண்டுகளுக்கு முன் உருவான விண்மீன் திரள்களைப் படம் பிடிக்கின்றன.',
    },
    tryTip: {
      en: 'Try this: Spin underneath Webb to see the 5 silver sunshield layers that block the Sun’s heat!',
      si: 'මෙය අත්හදා බලන්න: හිරු රශ්මිය ආවරණය කරන රිදී ස්ථර 5 බැලීමට දුරේක්ෂය යටි පැත්තට කරකවා බලන්න!',
      ta: 'இதைச் செய்து பாருங்கள்: சூரிய வெப்பத்தைத் தடுக்கும் 5 வெள்ளி அடுக்குகளைக் காண தொலைநோக்கியைச் சுழற்றிப் பாருங்கள்!',
    },
    cameraPosition: [6, 4, 9],
    glowColor: '#fbbf24',
    facts: {
      distance: {
        en: '1.5 million km from Earth (4× farther than the Moon!)',
        si: 'පෘථිවියේ සිට කි.මී. මිලියන 1.5 (සඳට වඩා 4 ගුණයක් ඈතින්!)',
        ta: 'பூமியிலிருந்து 15 லட்சம் கி.மீ (நிலவை விட 4 மடங்கு தொலைவு!)',
      },
      speed: {
        en: 'Orbiting the Sun together with Earth at L2',
        si: 'L2 ලක්ෂ්‍යයේ සිට පෘථිවිය සමඟම සූර්යයා වටා ගමන් කරයි',
        ta: 'L2 புள்ளியில் பூமியுடன் இணைந்து சூரியனைச் சுற்றுகிறது',
      },
      size: {
        en: '6.5 m gold mirror · 21 m tennis-court sunshield',
        si: 'මීටර් 6.5 රන් දර්පණය · ටෙනිස් පිටියක් තරම් ආවරණය (21 m)',
        ta: '6.5 மீ தங்கக் கண்ணாடி · 21 மீ டென்னிஸ் மைதான அளவு கவசம்',
      },
      temperature: {
        en: '-233°C on mirror side so sensors stay ultra-cool',
        si: 'දර්පණ පැත්ත -233°C (ඉතා සිසිල්ව තබාගනී)',
        ta: 'கண்ணாடிப் பக்கம் -233°C கடும் குளிர் நிலை',
      },
      air: {
        en: 'Operates in the airless, silent vacuum of deep space',
        si: 'ගැඹුරු අභ්‍යවකාශයේ වාතය රහිත රික්තයේ ක්‍රියාත්මක වේ',
        ta: 'ஆழ விண்வெளியின் காற்றில்லாத வெற்றிடத்தில் இயங்குகிறது',
      },
    },
  },
];

// ----------------------------------------------------
// 1. Hook-Safe Local Texture Loaders with GPU Disposal
// ----------------------------------------------------

function useSafeTexture(url, fallbackTexture, anisotropy = 4) {
  const { gl } = useThree();
  const [loadedTex, setLoadedTex] = useState(null);

  useEffect(() => {
    if (!url) return undefined;
    let isMounted = true;
    let ownedTex = null;
    const loader = new THREE.TextureLoader();

    loader.load(
      url,
      (tex) => {
        if (!isMounted) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(anisotropy, gl.capabilities.getMaxAnisotropy());
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        ownedTex = tex;
        setLoadedTex(tex);
      },
      undefined,
      () => {
        // Retain deterministic procedural fallback texture
      }
    );

    return () => {
      isMounted = false;
      if (ownedTex) ownedTex.dispose();
    };
  }, [url, anisotropy, gl]);

  return loadedTex || fallbackTexture;
}

function useSafeEarthTextures(dayUrl, fallbackEarthTex, anisotropy = 4) {
  const { gl } = useThree();
  const emptyBlackTex = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    tex.needsUpdate = true;
    return tex;
  }, []);

  const flatNormalTex = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex;
  }, []);

  const [textures, setTextures] = useState(() => ({
    day: fallbackEarthTex,
    night: emptyBlackTex,
    clouds: emptyBlackTex,
    normal: flatNormalTex,
    specular: emptyBlackTex,
    hasNormal: false,
    hasSpecular: false,
  }));

  useEffect(() => {
    let isMounted = true;
    const owned = [];
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(anisotropy, gl.capabilities.getMaxAnisotropy());

    const entries = [
      ['day', dayUrl, true],
      ['night', EARTH_TEXTURES.night, true],
      ['clouds', EARTH_TEXTURES.clouds, true],
      ['normal', EARTH_TEXTURES.normal, false],
      ['specular', EARTH_TEXTURES.specular, false],
    ];

    entries.forEach(([key, url, isSrgb]) => {
      if (!url) return;
      loader.load(
        url,
        (tex) => {
          if (!isMounted) {
            tex.dispose();
            return;
          }
          tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.anisotropy = maxAniso;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          if (key === 'clouds') tex.premultiplyAlpha = false;
          tex.needsUpdate = true;
          owned.push(tex);
          setTextures((prev) => ({
            ...prev,
            [key]: tex,
            ...(key === 'normal' ? { hasNormal: true } : {}),
            ...(key === 'specular' ? { hasSpecular: true } : {}),
          }));
        },
        undefined,
        () => {
          // Gracefully keep fallback
        }
      );
    });

    return () => {
      isMounted = false;
      owned.forEach((tex) => tex.dispose());
    };
  }, [dayUrl, anisotropy, gl]);

  useEffect(() => {
    return () => {
      emptyBlackTex.dispose();
      flatNormalTex.dispose();
    };
  }, [emptyBlackTex, flatNormalTex]);

  return textures;
}

/** Smooth curved diamond membrane geometry for JWST's 5-layer Kapton sunshield. */
function buildCurvedSunshieldGeometry(halfWidth = 3.25, fwdLen = 4.85, aftLen = 4.35, sag = 0.16) {
  const segU = 12;
  const segV = 12;
  const cols = segU + 1;
  const positions = [];
  const indices = [];

  for (let j = 0; j <= segV; j += 1) {
    const t = -1 + (2 * j) / segV;
    const spanScale = 1 - Math.abs(t) * 0.94;
    for (let i = 0; i <= segU; i += 1) {
      const s = -1 + (2 * i) / segU;
      const u = s * spanScale;
      const x = u * halfWidth;
      const z = t >= 0 ? t * fwdLen : t * aftLen;
      const r2 = u * u + t * t;
      const y = sag * (r2 * 0.82 - 0.32 * Math.cos(u * Math.PI * 0.5));
      positions.push(x, y, z);
    }
  }
  for (let j = 0; j < segV; j += 1) {
    for (let i = 0; i < segU; i += 1) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = a + cols;
      indices.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Oriented cylinder mesh helper between two 3D coordinates. */
function StrutBetween({ from, to, radius = 0.035, material, castShadow = false }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize()
    );
    return { position: [mid.x, mid.y, mid.z], quaternion: quat, length: len };
  }, [from, to]);

  return (
    <mesh position={position} quaternion={quaternion} material={material} castShadow={castShadow}>
      <cylinderGeometry args={[radius, radius, length, 10]} />
    </mesh>
  );
}

// ----------------------------------------------------
// 2. Realistic Celestial & Spacecraft Models
// ----------------------------------------------------

/**
 * UltraEarth — 4K NASA Blue Marble & 4K Black Marble city lights, 2K mountain
 * topographic normal relief, 2K ocean/river specular mask, cloud shadows,
 * twilight scatter, and 23.44° axial obliquity.
 */
const UltraEarth = memo(function UltraEarth({
  autoRotate,
  atmosphereGlow,
  wireframe,
  labConfig,
  sunIntensity,
  reducedMotion,
}) {
  const planetRef = useRef(null);
  const cloudsRef = useRef(null);

  const fallbackEarthTex = useMemo(() => createFallbackPlanetaryTexture('earth'), []);
  const textures = useSafeEarthTextures(
    labConfig.earthDayTexture,
    fallbackEarthTex,
    labConfig.anisotropy
  );

  const surfaceMaterial = useMemo(
    () =>
      createManagedShaderMaterial({
        vertexShader: EARTH_VERTEX_GLSL,
        fragmentShader: EARTH_SURFACE_FRAGMENT_GLSL,
        uniforms: createUniforms({
          uDay: textures.day,
          uNight: textures.night,
          uClouds: textures.clouds,
          uNormalMap: textures.normal,
          uSpecularMap: textures.specular,
          uSunDirection: LAB_SUN_DIR,
          uCloudOffsetU: 0,
          uCloudShadowStrength: labConfig.earthCloudShadowStrength,
          uReliefStrength: labConfig.earthReliefStrength,
          uOceanSpecularStrength: 0.68,
          uHasNormalMap: 0,
          uHasSpecularMap: 0,
        }),
      }),
    // Created once per mount; texture & tier uniform updates happen in place below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const cloudMaterial = useMemo(
    () =>
      createManagedShaderMaterial({
        vertexShader: EARTH_VERTEX_GLSL,
        fragmentShader: EARTH_CLOUDS_FRAGMENT_GLSL,
        uniforms: createUniforms({
          uClouds: textures.clouds,
          uSunDirection: LAB_SUN_DIR,
          uOpacity: 0.62,
        }),
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  const atmosphereMaterial = useMemo(
    () =>
      createManagedShaderMaterial({
        vertexShader: EARTH_VERTEX_GLSL,
        fragmentShader: EARTH_ATMOSPHERE_FRAGMENT_GLSL,
        uniforms: createUniforms({
          uSunDirection: LAB_SUN_DIR,
          uIntensity: 1.08,
        }),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      }),
    []
  );

  useEffect(() => {
    surfaceMaterial.uniforms.uDay.value = textures.day;
    surfaceMaterial.uniforms.uNight.value = textures.night;
    surfaceMaterial.uniforms.uClouds.value = textures.clouds;
    surfaceMaterial.uniforms.uNormalMap.value = textures.normal;
    surfaceMaterial.uniforms.uSpecularMap.value = textures.specular;
    surfaceMaterial.uniforms.uHasNormalMap.value = textures.hasNormal ? 1.0 : 0.0;
    surfaceMaterial.uniforms.uHasSpecularMap.value = textures.hasSpecular ? 1.0 : 0.0;
    cloudMaterial.uniforms.uClouds.value = textures.clouds;
  }, [surfaceMaterial, cloudMaterial, textures]);

  useEffect(() => {
    surfaceMaterial.uniforms.uCloudShadowStrength.value = labConfig.earthCloudShadowStrength;
    surfaceMaterial.uniforms.uReliefStrength.value = Math.max(0.18, labConfig.earthReliefStrength);
  }, [surfaceMaterial, labConfig.earthCloudShadowStrength, labConfig.earthReliefStrength]);

  useEffect(() => {
    // Rotate solar direction subtly with Sunlight slider & scale glint/atmosphere
    const sunAngle = (sunIntensity - 2.2) * 0.28;
    const dynamicSun = LAB_SUN_DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sunAngle).normalize();
    surfaceMaterial.uniforms.uSunDirection.value = dynamicSun;
    cloudMaterial.uniforms.uSunDirection.value = dynamicSun;
    atmosphereMaterial.uniforms.uSunDirection.value = dynamicSun;
    atmosphereMaterial.uniforms.uIntensity.value = Math.min(1.5, 0.52 + sunIntensity * 0.24);
    surfaceMaterial.uniforms.uOceanSpecularStrength.value = Math.min(1.05, 0.28 + sunIntensity * 0.18);
  }, [atmosphereMaterial, cloudMaterial, surfaceMaterial, sunIntensity]);

  useEffect(() => {
    return () => {
      if (fallbackEarthTex) fallbackEarthTex.dispose();
    };
  }, [fallbackEarthTex]);

  useEffect(() => {
    return () => {
      surfaceMaterial.dispose();
      cloudMaterial.dispose();
      atmosphereMaterial.dispose();
    };
  }, [surfaceMaterial, cloudMaterial, atmosphereMaterial]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !autoRotate) return;
    const delta = Math.min(rawDelta, 0.1);
    if (planetRef.current) planetRef.current.rotation.y += delta * 0.1;
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.038;
      surfaceMaterial.uniforms.uCloudOffsetU.value =
        ((-cloudsRef.current.rotation.y / TWO_PI) % 1 + 1) % 1;
    }
  });

  return (
    <group rotation={[0.08, 0, 0.409]}>
      <group ref={planetRef} rotation={[0, -1.25, 0]}>
        {wireframe ? (
          <mesh>
            <sphereGeometry args={[3, labConfig.sphereSegments, labConfig.sphereSegments]} />
            <meshStandardMaterial map={textures.day} color="#38bdf8" wireframe />
          </mesh>
        ) : (
          <>
            <mesh material={surfaceMaterial}>
              <sphereGeometry args={[3, labConfig.sphereSegments, labConfig.sphereSegments]} />
            </mesh>

            <mesh ref={cloudsRef} material={cloudMaterial}>
              <sphereGeometry args={[3.02, labConfig.sphereSegments, labConfig.sphereSegments]} />
            </mesh>

            {atmosphereGlow && (
              <mesh scale={1.105} material={atmosphereMaterial}>
                <sphereGeometry args={[3, labConfig.atmosphereSegments, labConfig.atmosphereSegments]} />
              </mesh>
            )}
          </>
        )}
      </group>
    </group>
  );
});

/**
 * UltraMars — True 2:1 NASA Mars Reconnaissance global mosaic with Valles Marineris
 * & Olympus Mons bump relief, 25.19° axial tilt, and butterscotch CO2 dust limb.
 */
const UltraMars = memo(function UltraMars({
  autoRotate,
  atmosphereGlow,
  wireframe,
  labConfig,
  sunIntensity,
  reducedMotion,
}) {
  const marsRef = useRef(null);
  const fallbackMarsTex = useMemo(() => createFallbackPlanetaryTexture('mars'), []);
  const marsMap = useSafeTexture('/textures/mars.jpg', fallbackMarsTex, labConfig.anisotropy);

  const atmosphereMaterial = useMemo(
    () =>
      createManagedShaderMaterial({
        vertexShader: EARTH_VERTEX_GLSL,
        fragmentShader: PLANET_ATMOSPHERE_FRAGMENT_GLSL,
        uniforms: createUniforms({
          uSunDirection: LAB_SUN_DIR,
          uDayColor: new THREE.Color('#e2703a'),
          uHorizonColor: new THREE.Color('#ffbe8f'),
          uNightColor: new THREE.Color('#220e08'),
          uIntensity: 0.9,
          uFalloff: 2.45,
        }),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      }),
    []
  );

  useEffect(() => {
    atmosphereMaterial.uniforms.uIntensity.value = Math.min(1.4, 0.46 + sunIntensity * 0.18);
  }, [atmosphereMaterial, sunIntensity]);

  useEffect(() => {
    return () => {
      if (fallbackMarsTex) fallbackMarsTex.dispose();
      atmosphereMaterial.dispose();
    };
  }, [fallbackMarsTex, atmosphereMaterial]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !autoRotate || !marsRef.current) return;
    marsRef.current.rotation.y += Math.min(rawDelta, 0.1) * 0.095;
  });

  return (
    <group rotation={[0.06, 0, 0.439]}>
      <group ref={marsRef}>
        <mesh castShadow={labConfig.enableShadows} receiveShadow={labConfig.enableShadows}>
          <sphereGeometry args={[2.55, labConfig.sphereSegments, labConfig.sphereSegments]} />
          <meshStandardMaterial
            map={marsMap}
            bumpMap={marsMap}
            bumpScale={0.022}
            roughness={0.83}
            metalness={0}
            wireframe={wireframe}
          />
        </mesh>

        {atmosphereGlow && !wireframe && (
          <mesh scale={1.088} material={atmosphereMaterial}>
            <sphereGeometry args={[2.55, labConfig.atmosphereSegments, labConfig.atmosphereSegments]} />
          </mesh>
        )}
      </group>
    </group>
  );
});

/**
 * UltraMoon — Real NASA/USGS Clementine & LRO global lunar equirectangular map
 * paired with procedural regolith fallback, crisp crater relief, and 6.68° tilt.
 */
const UltraMoon = memo(function UltraMoon({
  autoRotate,
  wireframe,
  labConfig,
  reducedMotion,
}) {
  const { gl } = useThree();
  const moonRef = useRef(null);
  const lunarTextures = useMemo(() => createLunarRegolithTextures(), []);
  const moonMap = useSafeTexture('/textures/moon.jpg', lunarTextures.albedoMap, labConfig.anisotropy);

  useEffect(() => {
    const maxAniso = Math.min(labConfig.anisotropy, gl.capabilities.getMaxAnisotropy());
    if (lunarTextures.albedoMap) lunarTextures.albedoMap.anisotropy = maxAniso;
    if (lunarTextures.bumpMap) lunarTextures.bumpMap.anisotropy = maxAniso;
  }, [lunarTextures, labConfig.anisotropy, gl]);

  useEffect(() => {
    return () => {
      lunarTextures.dispose();
    };
  }, [lunarTextures]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !autoRotate || !moonRef.current) return;
    moonRef.current.rotation.y += Math.min(rawDelta, 0.1) * 0.075;
  });

  return (
    <group rotation={[0.04, 0, 0.116]}>
      <group ref={moonRef} rotation={[0, -1.5, 0]}>
        <mesh castShadow={labConfig.enableShadows} receiveShadow={labConfig.enableShadows}>
          <sphereGeometry args={[2.25, labConfig.sphereSegments, labConfig.sphereSegments]} />
          <meshStandardMaterial
            map={moonMap}
            bumpMap={moonMap === lunarTextures.albedoMap ? lunarTextures.bumpMap : moonMap}
            color="#f4f6fa"
            roughness={0.94}
            metalness={0}
            bumpScale={0.032}
            wireframe={wireframe}
          />
        </mesh>
      </group>
    </group>
  );
});

/**
 * UltraJWST — Aerospace-accurate James Webb Space Telescope:
 *  - 18 beveled 24k gold-beryllium hex segments on graphite cells + backplane truss
 *  - Central Aft Optical Subsystem tapered black baffle snout & glass aperture
 *  - Precision 4-strut carbon tripod + Secondary Mirror Drum
 *  - 5-layer catenary-curved diamond Kapton sunshield + 6 tensioning spreader booms
 *  - ISIM cryogenic enclosure, radiator louvers, deployable tower, spacecraft bus,
 *    aft momentum trim flap, deployed solar array tail & Ka-band dish antenna
 */
const UltraJWST = memo(function UltraJWST({
  autoRotate,
  wireframe,
  labConfig,
  reducedMotion,
}) {
  const jwstRef = useRef(null);

  const shared = useMemo(() => {
    const hexCellGeo = new THREE.CylinderGeometry(0.435, 0.445, 0.07, 6);
    const hexRimGeo = new THREE.CylinderGeometry(0.415, 0.428, 0.036, 6);
    const hexFaceGeo = new THREE.CylinderGeometry(0.398, 0.412, 0.022, 6);
    const shieldGeo = buildCurvedSunshieldGeometry(3.25, 4.85, 4.35, 0.15);

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#ffd78a',
      metalness: 0.98,
      roughness: 0.07,
      clearcoat: 0.95,
      reflectivity: 1.0,
      wireframe,
    });
    const kaptonGoldMat = new THREE.MeshStandardMaterial({
      color: '#d89228',
      metalness: 0.9,
      roughness: 0.26,
      wireframe,
    });
    const kaptonTopMat = new THREE.MeshPhysicalMaterial({
      color: '#e2eaf4',
      metalness: 0.93,
      roughness: 0.15,
      clearcoat: 0.55,
      side: THREE.DoubleSide,
      wireframe,
    });
    const kaptonMidMat = new THREE.MeshPhysicalMaterial({
      color: '#d6cde0',
      metalness: 0.89,
      roughness: 0.19,
      clearcoat: 0.45,
      side: THREE.DoubleSide,
      wireframe,
    });
    const kaptonLowerMat = new THREE.MeshPhysicalMaterial({
      color: '#c58ad2',
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 0.45,
      side: THREE.DoubleSide,
      wireframe,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#1e242d',
      metalness: 0.65,
      roughness: 0.34,
      wireframe,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#7c8796',
      metalness: 0.84,
      roughness: 0.3,
      wireframe,
    });
    const baffleMat = new THREE.MeshStandardMaterial({
      color: '#0b0e14',
      metalness: 0.25,
      roughness: 0.72,
      wireframe,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: '#102a6b',
      metalness: 0.78,
      roughness: 0.18,
      wireframe,
    });
    const radiatorMat = new THREE.MeshStandardMaterial({
      color: '#f4f7fb',
      metalness: 0.22,
      roughness: 0.3,
      wireframe,
    });

    return {
      hexCellGeo,
      hexRimGeo,
      hexFaceGeo,
      shieldGeo,
      goldMat,
      kaptonGoldMat,
      kaptonTopMat,
      kaptonMidMat,
      kaptonLowerMat,
      carbonMat,
      titaniumMat,
      baffleMat,
      solarMat,
      radiatorMat,
    };
  }, [wireframe]);

  useEffect(() => {
    return () => {
      shared.hexCellGeo.dispose();
      shared.hexRimGeo.dispose();
      shared.hexFaceGeo.dispose();
      shared.shieldGeo.dispose();
      shared.goldMat.dispose();
      shared.kaptonGoldMat.dispose();
      shared.kaptonTopMat.dispose();
      shared.kaptonMidMat.dispose();
      shared.kaptonLowerMat.dispose();
      shared.carbonMat.dispose();
      shared.titaniumMat.dispose();
      shared.baffleMat.dispose();
      shared.solarMat.dispose();
      shared.radiatorMat.dispose();
    };
  }, [shared]);

  useFrame((_, rawDelta) => {
    if (reducedMotion || !autoRotate || !jwstRef.current) return;
    jwstRef.current.rotation.y += Math.min(rawDelta, 0.1) * 0.16;
  });

  const shieldLayers = [
    { y: -0.34, scale: 1.0, mat: shared.kaptonLowerMat },
    { y: -0.17, scale: 0.975, mat: shared.kaptonLowerMat },
    { y: 0.0, scale: 0.95, mat: shared.kaptonMidMat },
    { y: 0.17, scale: 0.925, mat: shared.kaptonTopMat },
    { y: 0.34, scale: 0.9, mat: shared.kaptonTopMat },
  ];

  return (
    <group ref={jwstRef} scale={0.86}>
      {/* 1. 5-Layer Catenary-Curved Diamond Kapton Sunshield + 6 Spreader Booms */}
      <group position={[0, -1.42, 0.1]}>
        {shieldLayers.map((layer, idx) => (
          <mesh
            key={idx}
            position={[0, layer.y, 0]}
            scale={[layer.scale, 1, layer.scale]}
            geometry={shared.shieldGeo}
            material={layer.mat}
            castShadow={labConfig.enableShadows}
          />
        ))}
        {/* Port, starboard, bow & stern tensioning booms + vertical spreader masts */}
        {[-1, 1].map((side) => (
          <React.Fragment key={side}>
            <StrutBetween
              from={[side * 0.35, -0.05, 0]}
              to={[side * 3.22, 0.05, 0]}
              radius={0.045}
              material={shared.titaniumMat}
            />
            <mesh position={[side * 3.18, 0.06, 0]} material={shared.titaniumMat}>
              <boxGeometry args={[0.09, 0.84, 0.22]} />
            </mesh>
          </React.Fragment>
        ))}
        <StrutBetween from={[0, -0.08, 0]} to={[0, 0.06, 4.68]} radius={0.048} material={shared.titaniumMat} />
        <mesh position={[0, 0.06, 4.65]} material={shared.titaniumMat}>
          <boxGeometry args={[0.42, 0.82, 0.11]} />
        </mesh>
        <StrutBetween from={[0, -0.08, 0]} to={[0, 0.06, -4.22]} radius={0.048} material={shared.titaniumMat} />
        <mesh position={[0, 0.06, -4.18]} material={shared.titaniumMat}>
          <boxGeometry args={[0.52, 0.82, 0.11]} />
        </mesh>
        {/* Aft Momentum Trim Flap */}
        <mesh position={[0, -0.36, -4.62]} rotation={[-0.38, 0, 0]} material={shared.kaptonGoldMat}>
          <boxGeometry args={[1.55, 0.035, 0.85]} />
        </mesh>
      </group>

      {/* 2. 18 Beveled 24k Gold-Beryllium Hexagonal Mirrors + Backplane + AOS Baffle */}
      <group position={[0, 0.82, 0.42]}>
        {JWST_HONEYCOMB_OFFSETS.map(([mx, my], index) => {
          const px = mx * 0.79;
          const py = my * 0.79;
          return (
            <group key={index} position={[px, py, 0]}>
              <mesh position={[0, 0, -0.045]} rotation={[Math.PI / 2, 0, Math.PI / 6]} geometry={shared.hexCellGeo} material={shared.carbonMat} />
              <mesh position={[0, 0, 0.008]} rotation={[Math.PI / 2, 0, Math.PI / 6]} geometry={shared.hexRimGeo} material={shared.kaptonGoldMat} />
              <mesh
                position={[0, 0, 0.032]}
                rotation={[Math.PI / 2, 0, Math.PI / 6]}
                geometry={shared.hexFaceGeo}
                material={shared.goldMat}
                castShadow={labConfig.enableShadows}
              />
            </group>
          );
        })}

        {/* Primary Mirror Backplane Truss & Wing Hinges */}
        <mesh position={[0, 0, -0.14]} rotation={[Math.PI / 2, 0, Math.PI / 6]} material={shared.carbonMat}>
          <cylinderGeometry args={[1.92, 1.92, 0.14, 6]} />
        </mesh>
        {[-1.12, 1.12].map((hx) => (
          <mesh key={hx} position={[hx, 0, -0.18]} material={shared.titaniumMat}>
            <boxGeometry args={[0.14, 2.25, 0.22]} />
          </mesh>
        ))}

        {/* Central Aft Optical Subsystem (AOS) tapered black baffle snout */}
        <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, Math.PI / 6]} material={shared.baffleMat}>
          <cylinderGeometry args={[0.24, 0.37, 0.62, 6]} />
        </mesh>

        {/* Precision 4-Strut Carbon Tripod & Secondary Mirror Drum */}
        <group position={[0, 0, 2.25]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={shared.carbonMat}>
            <cylinderGeometry args={[0.36, 0.39, 0.22, 24]} />
          </mesh>
          <mesh position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]} material={shared.goldMat}>
            <cylinderGeometry args={[0.31, 0.31, 0.06, 24]} />
          </mesh>
          <mesh position={[0, 0, 0.14]} scale={[1, 1, 0.42]} material={shared.kaptonGoldMat}>
            <sphereGeometry args={[0.33, 18, 12]} />
          </mesh>
        </group>

        <StrutBetween from={[-1.06, 1.36, -0.02]} to={[-0.09, 0.22, 2.24]} radius={0.036} material={shared.carbonMat} castShadow={labConfig.enableShadows} />
        <StrutBetween from={[1.06, 1.36, -0.02]} to={[0.09, 0.22, 2.24]} radius={0.036} material={shared.carbonMat} castShadow={labConfig.enableShadows} />
        <StrutBetween from={[-0.22, -1.46, -0.02]} to={[0, -0.25, 2.24]} radius={0.04} material={shared.carbonMat} castShadow={labConfig.enableShadows} />
        <StrutBetween from={[0.22, -1.46, -0.02]} to={[0, -0.25, 2.24]} radius={0.04} material={shared.carbonMat} castShadow={labConfig.enableShadows} />
      </group>

      {/* 3. ISIM Cryogenic Instrument Enclosure, Radiator Louvers & Deployable Tower */}
      <mesh position={[0, 0.78, -0.62]} material={shared.carbonMat} castShadow={labConfig.enableShadows}>
        <boxGeometry args={[1.85, 1.75, 1.18]} />
      </mesh>
      <mesh position={[0, 1.25, -1.28]} material={shared.radiatorMat}>
        <boxGeometry args={[1.34, 0.82, 0.18]} />
      </mesh>
      <mesh position={[0, -0.38, 0.12]} material={shared.titaniumMat}>
        <cylinderGeometry args={[0.28, 0.34, 1.25, 16]} />
      </mesh>

      {/* 4. Spacecraft Bus, Deployed Solar Array Tail & Steerable Ka-Band Dish Antenna */}
      <mesh position={[0, -2.08, -0.18]} material={shared.kaptonGoldMat}>
        <boxGeometry args={[1.48, 0.72, 1.56]} />
      </mesh>
      <mesh position={[0, -2.18, -2.35]} rotation={[-0.08, 0, 0]} material={shared.solarMat}>
        <boxGeometry args={[0.62, 0.04, 2.75]} />
      </mesh>
      <mesh position={[0.58, -2.52, -0.55]} rotation={[-0.5, 0, 0]} scale={[1, 0.35, 1]} material={shared.radiatorMat}>
        <sphereGeometry args={[0.32, 16, 12]} />
      </mesh>
    </group>
  );
});

/** Triggers R3F frame invalidation whenever controls change while spin is paused (`demand` mode). */
function DemandInvalidator({ deps }) {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return null;
}

// ----------------------------------------------------
// 3. Camera GSAP Controller with Owned Tween Lifecycle
// ----------------------------------------------------
function CameraGSAPController({ target, controlsRef, reducedMotion, resetHandlerRef }) {
  const { camera, invalidate } = useThree();
  const controllerRef = useRef(null);

  useEffect(() => {
    const controller = createCameraTweenController(invalidate);
    controllerRef.current = controller;
    return () => {
      controller.killOwned();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [invalidate]);

  // Expose demand-safe camera reset without triggering React re-renders
  useEffect(() => {
    if (!resetHandlerRef) return undefined;
    resetHandlerRef.current = () => {
      if (!target || !controllerRef.current) return;
      controllerRef.current.animateTo(camera.position, controlsRef.current, target.cameraPosition, {
        duration: reducedMotion ? 0.01 : 1.15,
        ease: 'power2.out',
        onUpdate: () => invalidate(),
      });
    };
    return () => {
      resetHandlerRef.current = null;
    };
  }, [target, camera, controlsRef, reducedMotion, resetHandlerRef, invalidate]);

  useEffect(() => {
    if (!target || !controllerRef.current) return undefined;
    controllerRef.current.animateTo(camera.position, controlsRef.current, target.cameraPosition, {
      duration: reducedMotion ? 0.01 : 1.45,
      ease: 'power3.inOut',
      onUpdate: () => invalidate(),
    });
    return () => {
      controllerRef.current?.killOwned();
    };
  }, [target, camera, controlsRef, reducedMotion, invalidate]);

  return null;
}

// ----------------------------------------------------
// 4. Main CelestialLab3D Component
// ----------------------------------------------------
function CelestialLab3D({ lang = 'en' }) {
  const { supportsWebGL, qualityProfile, gpuTier, setUserMode } = useDevicePerformance();
  const labConfig = useMemo(() => getLabSceneConfig(qualityProfile), [qualityProfile]);

  const [selectedTargetId, setSelectedTargetId] = useState('earth');
  const [autoRotate, setAutoRotate] = useState(true);
  const [atmosphereGlow, setAtmosphereGlow] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [sunIntensity, setSunIntensity] = useState(2.2);
  const [postProcessingEnabled, setPostProcessingEnabled] = useState(
    () => labConfig.enablePostprocessingByDefault
  );
  const [postUserOverridden, setPostUserOverridden] = useState(false);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [activeDpr, setActiveDpr] = useState(labConfig.maxDpr);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  const controlsRef = useRef(null);
  const containerRef = useRef(null);
  const cleanupCanvasRef = useRef(null);
  const resetCameraHandlerRef = useRef(null);
  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    setActiveDpr(labConfig.maxDpr);
    if (!postUserOverridden) {
      setPostProcessingEnabled(labConfig.enablePostprocessingByDefault);
    }
  }, [labConfig, postUserOverridden]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Pause 3D animation loop when tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Pause 3D animation loop when scrolled out of viewport
  useEffect(() => {
    if (!containerRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      cleanupCanvasRef.current?.();
      cleanupCanvasRef.current = null;
    };
  }, []);

  const currentTarget =
    TARGETS.find((t) => t.id === selectedTargetId) || TARGETS[0];

  const handleResetCamera = useCallback(() => {
    resetCameraHandlerRef.current?.();
  }, []);

  const handleTogglePost = useCallback(() => {
    setPostUserOverridden(true);
    setPostProcessingEnabled((prev) => !prev);
  }, []);

  const canMeasureCanvas = typeof ResizeObserver !== 'undefined';

  return (
    <div
      ref={containerRef}
      className="w-full rounded-3xl overflow-hidden cosmora-viewer border border-cyan-500/30 bg-abyss shadow-2xl selection:bg-cyan-500/30"
    >
      {/* 1. Top Header & Clear World / Telescope Picker */}
      <div className="flex flex-col gap-3.5 border-b border-white/10 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors"
              style={{
                backgroundColor: `${currentTarget.glowColor}25`,
                borderColor: `${currentTarget.glowColor}55`,
              }}
            >
              <Globe2 className="h-4.5 w-4.5 text-cyan-300" />
            </div>
            <div>
              <p className="font-display text-sm sm:text-base font-bold text-white">
                {currentTarget.name[lang] || currentTarget.name.en}
              </p>
              <p className="text-[11.5px] text-ink-3">
                {currentTarget.subtitle[lang] || currentTarget.subtitle.en}
              </p>
            </div>
          </div>

          <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-[10.5px] font-semibold text-cyan-200">
            {currentTarget.categoryLabel[lang] || currentTarget.categoryLabel.en}
          </span>
        </div>

        <div className="space-y-1.5">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
            {lang === 'si'
              ? 'ගවේෂණය කිරීමට ලෝකයක් හෝ දුරේක්ෂයක් තෝරන්න:'
              : lang === 'ta'
              ? 'ஆராய ஒரு உலகம் அல்லது தொலைநோக்கியைத் தேர்ந்தெடுக்கவும்:'
              : 'Pick a world or space telescope to explore:'}
          </p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="tablist" aria-label="3D worlds">
            {TARGETS.map((target) => {
              const isSelected = selectedTargetId === target.id;
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  key={target.id}
                  onClick={() => setSelectedTargetId(target.id)}
                  className={`relative flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors select-none cursor-pointer z-10 ${
                    isSelected
                      ? 'border-cyan-400/70 text-white font-bold'
                      : 'border-white/10 bg-white/[0.03] text-ink-2 hover:border-cyan-400/35 hover:text-ink'
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="ultra-target-pill"
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-cyan-600/35 via-sky-600/30 to-blue-600/35 border border-cyan-400/60 -z-10"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    />
                  )}
                  <span className="font-mono text-[9.5px] uppercase tracking-wider text-cyan-300/90">
                    {target.categoryLabel[lang] || target.categoryLabel.en}
                  </span>
                  <span className="text-xs font-bold leading-snug">
                    {target.name[lang] || target.name.en}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Unobstructed 3D Stage */}
      <div className="relative w-full h-[440px] sm:h-[540px]">
        {/* 3D WebGL Canvas with Tier-Adaptive Post-Processing */}
        <div className="absolute inset-0 z-0">
          {!canMeasureCanvas || contextLost || !supportsWebGL ? (
            <WebGLContextRecovery
              reason={contextLost ? 'context-lost' : 'unavailable'}
              onRestore={contextLost ? () => setContextLost(false) : undefined}
              onEnableEco={() => setUserMode('optimized')}
            />
          ) : (
            <ErrorBoundary
              fallback={
                <div className="absolute inset-0 flex items-center justify-center bg-abyss p-6">
                  <LightweightEarthFallback lang={lang} hardwareReason="3d-error" cores={0} memoryGB={0} onLaunchFull3D={() => setUserMode('optimized')} />
                </div>
              }
            >
              <Canvas
              frameloop={!isInView || !tabVisible ? 'never' : autoRotate && !reducedMotion ? 'always' : 'demand'}
              dpr={[1, activeDpr]}
              shadows={labConfig.enableShadows}
              camera={{ position: [0, 4, 12], fov: 45 }}
              gl={{
                powerPreference: 'high-performance',
                antialias: labConfig.antialias,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.14,
              }}
              onCreated={({ gl }) => {
                cleanupCanvasRef.current?.();
                const dom = gl.domElement;
                const onLost = (e) => {
                  e.preventDefault();
                  setContextLost(true);
                };
                const onRestored = () => setContextLost(false);
                dom.addEventListener('webglcontextlost', onLost, false);
                dom.addEventListener('webglcontextrestored', onRestored, false);
                cleanupCanvasRef.current = () => {
                  dom.removeEventListener('webglcontextlost', onLost, false);
                  dom.removeEventListener('webglcontextrestored', onRestored, false);
                };
              }}
            >
              <PerformanceMonitor
                onIncline={() => setActiveDpr(labConfig.maxDpr)}
                onDecline={() => {
                  setActiveDpr(1.0);
                  setPostProcessingEnabled(false);
                }}
              />
              <AdaptiveFpsMonitor
                initialTier={gpuTier}
                enabled={isInView && tabVisible && autoRotate && !reducedMotion}
                onAdjust={(snap) => {
                  setActiveDpr(snap.budget.maxDpr);
                  if (!snap.budget.allowPostprocessing) {
                    setPostProcessingEnabled(false);
                  }
                }}
              />

              <AdaptiveDpr pixelated />
              <AdaptiveEvents />

              <DemandInvalidator
                deps={[selectedTargetId, atmosphereGlow, wireframe, sunIntensity, postProcessingEnabled]}
              />

              <CameraGSAPController
                target={currentTarget}
                controlsRef={controlsRef}
                reducedMotion={reducedMotion}
                resetHandlerRef={resetCameraHandlerRef}
              />

              {/* Calibrated Orbital Space Lighting */}
              <ambientLight
                intensity={
                  selectedTargetId === 'moon'
                    ? 0.035
                    : selectedTargetId === 'mars'
                      ? 0.08
                      : 0.16
                }
              />

              <directionalLight
                position={LAB_SUN_POSITION}
                intensity={sunIntensity}
                color="#fffaf0"
                castShadow={labConfig.enableShadows}
                shadow-mapSize-width={labConfig.shadowMapSize || 1024}
                shadow-mapSize-height={labConfig.shadowMapSize || 1024}
                shadow-camera-near={0.5}
                shadow-camera-far={60}
              />

              <pointLight
                position={[-14, -10, -12]}
                intensity={selectedTargetId === 'moon' ? 0.14 : 0.28}
                color="#38bdf8"
              />
              <pointLight
                position={[10, -12, -8]}
                intensity={selectedTargetId === 'moon' ? 0.06 : 0.16}
                color="#818cf8"
              />

              {/* Local procedural IBL lighting (powers realistic JWST gold & subtle planetary Earthshine) */}
              <SpaceEnvironment
                intensity={
                  selectedTargetId === 'jwst'
                    ? 0.92
                    : selectedTargetId === 'moon'
                      ? 0.06
                      : 0.16
                }
                resolution={labConfig.environmentResolution}
              />

              {/* Tier-Adaptive Twinkling Starfield */}
              <DynamicStarfield
                count={labConfig.starCount}
                minRadius={85}
                maxRadius={380}
                driftSpeed={0.006}
                reducedMotion={reducedMotion}
              />

              {/* Active Target Render with 3D Fallback Planet Error Boundary */}
              <ModelErrorBoundary
                resetKey={selectedTargetId}
                fallback={<FallbackPlanet radius={2.5} color="#38bdf8" wireframe={true} reducedMotion={reducedMotion} />}
              >
                <Suspense fallback={<FallbackPlanet radius={2.5} color="#38bdf8" wireframe={true} reducedMotion={reducedMotion} />}>
                  <Float
                    speed={reducedMotion ? 0 : currentTarget.type === 'spacecraft' ? 1.3 : 0.25}
                    rotationIntensity={reducedMotion ? 0 : 0.12}
                    floatIntensity={reducedMotion ? 0 : 0.18}
                  >
                    {selectedTargetId === 'earth' ? (
                      <UltraEarth
                        autoRotate={autoRotate}
                        atmosphereGlow={atmosphereGlow}
                        wireframe={wireframe}
                        labConfig={labConfig}
                        sunIntensity={sunIntensity}
                        reducedMotion={reducedMotion}
                      />
                    ) : selectedTargetId === 'mars' ? (
                      <UltraMars
                        autoRotate={autoRotate}
                        atmosphereGlow={atmosphereGlow}
                        wireframe={wireframe}
                        labConfig={labConfig}
                        sunIntensity={sunIntensity}
                        reducedMotion={reducedMotion}
                      />
                    ) : selectedTargetId === 'moon' ? (
                      <UltraMoon
                        autoRotate={autoRotate}
                        wireframe={wireframe}
                        labConfig={labConfig}
                        reducedMotion={reducedMotion}
                      />
                    ) : (
                      <UltraJWST
                        autoRotate={autoRotate}
                        wireframe={wireframe}
                        labConfig={labConfig}
                        reducedMotion={reducedMotion}
                      />
                    )}
                  </Float>
                </Suspense>
              </ModelErrorBoundary>

              <OrbitControls
                ref={controlsRef}
                enableDamping
                dampingFactor={0.05}
                minDistance={4}
                maxDistance={32}
              />

              {/* Tier-Adaptive Cinematic Post-Processing (multisampling=0 across all GPUs) */}
              <CinematicPostprocessing
                enabled={postProcessingEnabled}
                bloomIntensity={labConfig.bloomIntensity}
                luminanceThreshold={labConfig.bloomLuminanceThreshold}
                vignetteDarkness={0.55}
              />
              </Canvas>
            </ErrorBoundary>
          )}
        </div>

        {/* Top-Left Gesture Hint Pill */}
        <div className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-[10px] border border-white/15 bg-abyss/80 glass px-3 py-1.5 font-mono text-[10.5px] text-ink-2">
          <Eye className="h-3.5 w-3.5 text-cyan-300" />
          <span>
            {lang === 'si'
              ? 'කරකැවීමට අදින්න · ළං කිරීමට Zoom කරන්න'
              : lang === 'ta'
              ? 'சுழற்ற இழுக்கவும் · பெரிதாக்க Zoom செய்க'
              : 'Drag to spin 360° · Scroll or pinch to zoom'}
          </span>
        </div>

        {/* Bottom Visual Controls Bar with Plain-Language Labels */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 p-2 rounded-[14px] bg-surface/85 glass-strong border border-cyan-500/30 shadow-2xl">
            <button
              type="button"
              onClick={() => setAutoRotate(!autoRotate)}
              className={`px-2.5 py-2 rounded-[10px] text-[11.5px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                autoRotate
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                  : 'bg-surface-2/70 text-ink-2 hover:text-ink'
              }`}
              title="Start or pause automatic spinning"
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>
                {autoRotate
                  ? lang === 'si'
                    ? 'කැරකීම නවතන්න'
                    : lang === 'ta'
                    ? 'சுழற்சி நிறுத்து'
                    : 'Pause Spin'
                  : lang === 'si'
                  ? 'ස්වයං කැරකීම'
                  : lang === 'ta'
                  ? 'தானியங்கு சுழற்சி'
                  : 'Auto-Spin'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetCamera}
              className="px-2.5 py-2 rounded-[10px] bg-surface-2/70 hover:bg-slate-700/80 text-ink-2 hover:text-ink text-[11.5px] font-semibold flex items-center gap-1.5 transition cursor-pointer"
              title="Move camera back to starting angle"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                {lang === 'si' ? 'මුල් දසුන' : lang === 'ta' ? 'மீட்டமை' : 'Reset View'}
              </span>
            </button>

            {currentTarget.type === 'planet' && (
              <button
                type="button"
                onClick={() => setAtmosphereGlow(!atmosphereGlow)}
                className={`px-2.5 py-2 rounded-[10px] text-[11.5px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  atmosphereGlow ? 'bg-sky-600/85 text-white' : 'bg-surface-2/70 text-ink-2 hover:text-ink'
                }`}
                title="Show or hide the planet's atmosphere layer"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-200" />
                <span>
                  {lang === 'si' ? 'වායුගෝලය' : lang === 'ta' ? 'வளிமண்டலம்' : 'Atmosphere'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setWireframe(!wireframe)}
              className={`px-2.5 py-2 rounded-[10px] text-[11.5px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                wireframe ? 'bg-indigo-600 text-white' : 'bg-surface-2/70 text-ink-2 hover:text-ink'
              }`}
              title="Show the 3D wireframe structure underneath the surface"
            >
              <Layers className="w-3.5 h-3.5 text-indigo-300" />
              <span>
                {lang === 'si' ? '3D දැල' : lang === 'ta' ? '3D வலை' : '3D Grid'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleTogglePost}
              className={`px-2.5 py-2 rounded-[10px] text-[11.5px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                postProcessingEnabled ? 'bg-amber-600/85 text-white' : 'bg-surface-2/70 text-ink-2 hover:text-ink'
              }`}
              title="Toggle sunlight reflection glow"
            >
              <Zap className="w-3.5 h-3.5 text-amber-200" />
              <span>
                {lang === 'si' ? 'ආලෝක දීප්තිය' : lang === 'ta' ? 'ஒளிர்வு' : 'Light Glow'}
              </span>
            </button>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-abyss/80 border border-line">
              <Sun className="w-3.5 h-3.5 text-caution shrink-0" />
              <span className="text-[11px] font-medium text-ink-2">
                {lang === 'si' ? 'හිරු එළිය' : lang === 'ta' ? 'சூரிய ஒளி' : 'Sunlight'}
              </span>
              <input
                type="range"
                min="0.5"
                max="4.0"
                step="0.2"
                value={sunIntensity}
                onChange={(e) => setSunIntensity(parseFloat(e.target.value))}
                aria-label="Sunlight intensity"
                className="w-16 sm:w-20 accent-cyan-400 h-1 cursor-pointer"
                title={`Sunlight Brightness: ${sunIntensity}x`}
              />
              <span className="font-mono text-[10.5px] text-cyan-300">{sunIntensity.toFixed(1)}×</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Plain-Language World Guide & Easy-to-Read Facts (Never covers the 3D view!) */}
      <div className="border-t border-white/10 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-cyan-400" />
            <span className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              {lang === 'si'
                ? 'සරල හැඳින්වීම සහ ප්‍රධාන කරුණු'
                : lang === 'ta'
                ? 'எளிய விளக்கம் & முக்கியத் தகவல்கள்'
                : 'Plain-Language Guide & Key Facts'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHudExpanded(!hudExpanded)}
            className="text-xs text-cyan-300 hover:text-cyan-200 font-mono font-semibold cursor-pointer"
          >
            {hudExpanded
              ? lang === 'si'
                ? 'සඟවන්න'
                : lang === 'ta'
                ? 'மறை'
                : 'Hide Details'
              : lang === 'si'
              ? 'විස්තර පෙන්වන්න'
              : lang === 'ta'
              ? 'விவரம் காண்க'
              : 'Show Details'}
          </button>
        </div>

        {hudExpanded && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Plain-Language Story + Interactive Tip */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="space-y-2">
                <p className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-cyan-300">
                  {lang === 'si'
                    ? 'මෙය කුමක්ද?'
                    : lang === 'ta'
                    ? 'இது என்ன?'
                    : 'What am I looking at?'}
                </p>
                <p className="text-xs sm:text-[13px] leading-relaxed text-ink-2">
                  {currentTarget.story[lang] || currentTarget.story.en}
                </p>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span className="leading-relaxed">
                  {currentTarget.tryTip[lang] || currentTarget.tryTip.en}
                </span>
              </div>
            </div>

            {/* Right: 4 Relatable Key Facts + Air/Environment */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-surface/60 border border-line">
                <span className="font-mono text-[10.5px] text-ink-3 block mb-1">
                  {lang === 'si' ? 'දුර ප්‍රමාණය' : lang === 'ta' ? 'தொலைவு' : 'Distance in Space'}
                </span>
                <span className="text-cyan-200 font-semibold">
                  {currentTarget.facts.distance[lang] || currentTarget.facts.distance.en}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface/60 border border-line">
                <span className="font-mono text-[10.5px] text-ink-3 block mb-1">
                  {lang === 'si' ? 'ගමන් වේගය' : lang === 'ta' ? 'பயண வேகம்' : 'Travel Speed'}
                </span>
                <span className="text-cyan-200 font-semibold">
                  {currentTarget.facts.speed[lang] || currentTarget.facts.speed.en}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface/60 border border-line">
                <span className="font-mono text-[10.5px] text-ink-3 block mb-1">
                  {lang === 'si' ? 'සැබෑ ප්‍රමාණය' : lang === 'ta' ? 'உண்மையான அளவு' : 'Real Size'}
                </span>
                <span className="text-signal font-semibold">
                  {currentTarget.facts.size[lang] || currentTarget.facts.size.en}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface/60 border border-line">
                <span className="font-mono text-[10.5px] text-ink-3 block mb-1">
                  {lang === 'si' ? 'උෂ්ණත්වය' : lang === 'ta' ? 'வெப்பநிலை' : 'Temperature'}
                </span>
                <span className="text-amber-300 font-semibold">
                  {currentTarget.facts.temperature[lang] || currentTarget.facts.temperature.en}
                </span>
              </div>

              <div className="sm:col-span-2 p-3 rounded-xl bg-surface/60 border border-line">
                <span className="font-mono text-[10.5px] text-ink-3 block mb-1">
                  {lang === 'si' ? 'වාතය සහ පරිසරය' : lang === 'ta' ? 'காற்று & சூழல்' : 'Air & Environment'}
                </span>
                <span className="text-sky-200 font-medium">
                  {currentTarget.facts.air[lang] || currentTarget.facts.air.en}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(CelestialLab3D);
