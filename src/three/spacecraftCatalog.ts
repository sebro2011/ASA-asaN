/**
 * Shared NASA Spacecraft Catalog, Tier-Adaptive Viewer Config & Safe Model URL Guard.
 *
 * Single source of truth shared between `SpacecraftViewer` (R3F GLB studio)
 * and `ArModelViewer` (`@google/model-viewer` WebXR / Quick Look AR).
 */

import type { QualityProfile } from './quality';

export interface TrilingualCopy {
  readonly en: string;
  readonly si: string;
  readonly ta: string;
}

export interface SpacecraftSpec {
  readonly orbit: string;
  readonly launchYear: string;
  readonly dimensions: string;
  readonly mass: string;
}

export interface SpacecraftCatalogEntry {
  readonly id: string;
  readonly glb: string;
  readonly usdz: string;
  readonly category: string;
  readonly categoryLabel: TrilingualCopy;
  readonly cameraOrbit: string;
  readonly cameraPosition: readonly [number, number, number];
  readonly alt: string;
  readonly name: TrilingualCopy;
  readonly detail: TrilingualCopy;
  readonly purpose: TrilingualCopy;
  readonly funComparison: TrilingualCopy;
  readonly partsToSpot: readonly TrilingualCopy[];
  readonly specs: SpacecraftSpec;
}

export const SPACECRAFT_CATALOG: readonly SpacecraftCatalogEntry[] = [
  {
    id: 'iss',
    glb: '/models/iss.glb',
    usdz: '/models/iss.usdz',
    category: 'Orbital Outpost',
    categoryLabel: {
      en: 'Space Station (Crewed Lab)',
      si: 'අභ්‍යවකාශ මධ්‍යස්ථානය',
      ta: 'விண்வெளி நிலையம்',
    },
    cameraOrbit: '25deg 72deg 108%',
    cameraPosition: [4.6, 1.8, 5.4],
    alt: 'International Space Station with truss, solar arrays and docked capsule in 3D AR',
    name: {
      en: 'International Space Station (ISS)',
      si: 'ජාත්‍යන්තර අභ්‍යවකාශ මධ්‍යස්ථානය (ISS)',
      ta: 'சர்வதேச விண்வெளி நிலையம் (ISS)',
    },
    detail: {
      en: 'Orbiting home & science lab for astronauts · 8 giant solar wings, central backbone truss, and docked crew capsule.',
      si: 'ගගනගාමීන් ජීවත් වී පරීක්ෂණ කරන කක්ෂීය විද්‍යාගාරය · දැවැන්ත සූර්ය පුවරු 8ක්, ප්‍රධාන ආධාරක රාමුව සහ කැප්සියුලය.',
      ta: 'விண்வெளி வீரர்கள் தங்கி ஆராய்ச்சி செய்யும் நிலையம் · 8 பெரிய சூரிய இறக்கைகள், மையச் சட்டம் மற்றும் காப்சூல்.',
    },
    purpose: {
      en: 'Astronauts from around the world live here 408 km above Earth, circling the entire globe once every 90 minutes (16 sunrises every day!).',
      si: 'පෘථිවියේ සිට කි.මී. 408ක් ඉහළින් පිහිටි මෙහි ගගනගාමීන් ජීවත් වන අතර, සෑම මිනිත්තු 90කට වරක්ම මුළු ලෝකය වටාම ගමන් කරයි!',
      ta: 'பூமியிலிருந்து 408 கி.மீ உயரத்தில் விண்வெளி வீரர்கள் வாழும் இந்நிலையம், 90 நிமிடங்களுக்கு ஒருமுறை உலகைச் சுற்றி வருகிறது!',
    },
    funComparison: {
      en: 'Real size: 109 m wide — as big as a full football field!',
      si: 'සැබෑ ප්‍රමාණය: මීටර් 109ක් පළලයි — පාපන්දු පිටියක් තරම් විශාලයි!',
      ta: 'உண்மையான அளவு: 109 மீ அகலம் — ஒரு கால்பந்து மைதானம் அளவு பெரியது!',
    },
    partsToSpot: [
      {
        en: '8 Copper-Gold Solar Wings (generate electricity from sunlight)',
        si: 'තඹ-රන්වන් සූර්ය පුවරු 8 (සූර්යාලෝකයෙන් විදුලිය නිපදවයි)',
        ta: '8 சூரிய இறக்கைகள் (சூரிய ஒளியிலிருந்து மின்சாரம் தயாரிக்கும்)',
      },
      {
        en: 'Long Central Truss Beam (holds solar panels & radiators)',
        si: 'දිගු මැද ආධාරක රාමුව (සියලු කොටස් සම්බන්ධ කරයි)',
        ta: 'நீண்ட மையச் சட்டம் (அனைத்து பகுதிகளையும் தாங்குகிறது)',
      },
      {
        en: 'Pressurized Cylinder Modules (where astronauts sleep & work)',
        si: 'සිලින්ඩරාකාර කුටි (ගගනගාමීන් සිටින වායුසමීකරණය කළ කොටස්)',
        ta: 'உருளை அறைகள் (வீரர்கள் தங்கி பணியாற்றும் பகுதிகள்)',
      },
    ],
    specs: {
      orbit: '408 km above Earth',
      launchYear: '1998',
      dimensions: '109 m wide',
      mass: '~420,000 kg',
    },
  },
  {
    id: 'jwst',
    glb: '/models/jwst.glb',
    usdz: '/models/jwst.usdz',
    category: 'Deep Space Observatory',
    categoryLabel: {
      en: 'Space Telescope',
      si: 'අභ්‍යවකාශ දුරේක්ෂය',
      ta: 'விண்வெளி தொலைநோக்கி',
    },
    cameraOrbit: '-28deg 74deg 105%',
    cameraPosition: [4.0, 1.6, 4.9],
    alt: 'James Webb Space Telescope with 18 gold hex mirror segments and diamond sunshield in 3D AR',
    name: {
      en: 'James Webb Space Telescope',
      si: 'ජේම්ස් වෙබ් අභ්‍යවකාශ දුරේක්ෂය',
      ta: 'ஜேம்ஸ் வெப் விண்வெளி தொலைநோக்கி',
    },
    detail: {
      en: '18 gold-coated hexagonal mirror panels, tripod secondary mirror, and a 5-layer silver sunshield.',
      si: 'රන් ආලේපිත ෂඩාස්‍රාකාර දර්පණ 18ක්, ඉදිරිපස උප දර්පණය සහ ස්ථර 5ක රිදී සූර්ය ආවරණය.',
      ta: '18 தங்க அறுகோண கண்ணாடிகள், முன்பக்க துணைக் கண்ணாடி மற்றும் 5 அடுக்கு சூரியக் கவசம்.',
    },
    purpose: {
      en: 'Humanity’s most powerful space telescope! It looks at faint infrared heat-light to photograph the earliest galaxies and peer inside dusty star nurseries.',
      si: 'මිනිසා නිපදවූ බලවත්ම අභ්‍යවකාශ දුරේක්ෂයයි! විශ්වයේ මුලින්ම බිහිවූ මන්දාකිණි සහ අලුත් තරු උපදින වලාකුළු ඇතුළත මෙයින් ඡායාරූප ගත කරයි.',
      ta: 'மனிதகுலத்தின் மிக சக்திவாய்ந்த தொலைநோக்கி! பிரபஞ்சத்தின் முதல் விண்மீன் திரள்கள் மற்றும் புதிய நட்சத்திரங்களை இது படம் பிடிக்கிறது.',
    },
    funComparison: {
      en: 'Sunshield is the size of a tennis court (21 m), orbiting 4× farther than the Moon!',
      si: 'සූර්ය ආවරණය ටෙනිස් පිටියක් තරම් විශාලයි (21 m); සඳට වඩා 4 ගුණයක් ඈතින් පිහිටයි!',
      ta: 'சூரியக் கவசம் டென்னிஸ் மைதானம் அளவு பெரியது (21 மீ); நிலவை விட 4 மடங்கு தொலைவில் உள்ளது!',
    },
    partsToSpot: [
      {
        en: '18 Gold Honeycomb Mirrors (catch faint light from deep space)',
        si: 'රන්වන් ෂඩාස්‍ර දර්පණ 18 (ගැඹුරු විශ්වයේ ආලෝකය එකතු කරයි)',
        ta: '18 தங்க அறுகோண கண்ணாடிகள் (ஆழ விண்வெளி ஒளியை ஈர்க்கும்)',
      },
      {
        en: '3 Front Arms & Small Mirror (bounces light into the cameras)',
        si: 'ඉදිරිපස ආධාරක අත් 3 (ආලෝකය කැමරා වෙත යොමු කරයි)',
        ta: '3 முன்பக்கத் தூண்கள் (ஒளியை கேமராவுக்கு அனுப்பும்)',
      },
      {
        en: '5-Layer Diamond Sunshield (blocks heat from the Sun & Earth)',
        si: 'ස්ථර 5ක දියමන්ති හැඩැති සූර්ය පලිහ (රස්නයෙන් දුරේක්ෂය ආරක්ෂා කරයි)',
        ta: '5 அடுக்கு சூரியக் கவசம் (வெப்பத்திலிருந்து பாதுகாக்கிறது)',
      },
    ],
    specs: {
      orbit: '1.5M km from Earth (L2)',
      launchYear: '2021',
      dimensions: '6.5 m mirror · 21 m shield',
      mass: '6,500 kg',
    },
  },
  {
    id: 'perseverance',
    glb: '/models/perseverance.glb',
    usdz: '/models/perseverance.usdz',
    category: 'Planetary Rover',
    categoryLabel: {
      en: 'Mars Robot Rover',
      si: 'අඟහරු රොබෝ රෝවරය',
      ta: 'செவ்வாய் ரோபோ ரோவர்',
    },
    cameraOrbit: '32deg 74deg 105%',
    cameraPosition: [4.0, 1.8, 4.8],
    alt: 'Perseverance rover with six wheels, instrument mast and robotic arm in 3D AR',
    name: {
      en: 'Perseverance Mars Rover',
      si: 'පර්සවරන්ස් අඟහරු රෝවරය',
      ta: 'பெர்சவரன்ஸ் செவ்வாய் ரோவர்',
    },
    detail: {
      en: '6-wheel Mars science robot with a tall camera "head" mast, rock-drilling robotic arm, and nuclear battery at the back.',
      si: 'රෝද 6කින් යුත් අඟහරු ගවේෂණ රොබෝ යානය · උස කැමරා කුළුණ, පාෂාණ විදින රොබෝ අත සහ පසුපස බලශක්ති ඒකකය.',
      ta: '6 சக்கர செவ்வாய் ஆராய்ச்சி ரோபோ · உயரமான கேமரா கோபுரம், பாறை துளையிடும் ரோபோ கை மற்றும் பின்பக்க மின் கலன்.',
    },
    purpose: {
      en: 'Driving across an ancient dried-up lake (Jezero Crater) on Mars right now, drilling rock samples to check if microscopic life ever lived on Mars!',
      si: 'අඟහරු ග්‍රහයා මත පැරණි වියළී ගිය විලක් (Jezero Crater) හරහා ගමන් කරමින්, අතීතයේ එහි ජීවය පැවතියේදැයි සෙවීමට පාෂාණ සාම්පල එකතු කරයි!',
      ta: 'செவ்வாயில் வறண்ட பழங்கால ஏரியில் (Jezero Crater) பயணித்து, பழங்கால உயிரினத் தடயங்களைத் தேடி பாறை மாதிரிகளை சேகரிக்கிறது!',
    },
    funComparison: {
      en: 'Real size: 3 m long — about the size of a compact SUV car!',
      si: 'සැබෑ ප්‍රමාණය: මීටර් 3ක් දිගයි — කුඩා මෝටර් රථයක් (SUV) තරම් විශාලයි!',
      ta: 'உண்மையான அளவு: 3 மீ நீளம் — ஒரு சிறிய கார் அளவு பெரியது!',
    },
    partsToSpot: [
      {
        en: '6 Cleated Metal Wheels (climb over sharp Martian rocks)',
        si: 'ලෝහ රෝද 6 (රළු අඟහරු ගල් මතින් ගමන් කිරීමට)',
        ta: '6 உலோகச் சக்கரங்கள் (பாறைகளில் ஏறிச் செல்ல)',
      },
      {
        en: 'Tall Camera Mast "Head" (shoots 3D color photos & laser zaps)',
        si: 'උස කැමරා "හිස" කොටස (ඡායාරූප ගැනීමට සහ ලේසර් පරීක්ෂණවලට)',
        ta: 'உயரமான கேமரா தலைப்பகுதி (3D புகைப்படம் & லேசர் ஆய்வுக்கு)',
      },
      {
        en: 'Front Robotic Arm (drills & seals Martian rock tubes)',
        si: 'ඉදිරිපස රොබෝ අත (පාෂාණ විද සාම්පල ලබාගැනීමට)',
        ta: 'முன்பக்க ரோபோ கை (பாறை மாதிரிகளைத் துளையிட)',
      },
    ],
    specs: {
      orbit: 'On Mars · Jezero Crater',
      launchYear: '2020',
      dimensions: '3.0 m × 2.7 m × 2.2 m',
      mass: '1,025 kg',
    },
  },
  {
    id: 'orion',
    glb: '/models/orion.glb',
    usdz: '/models/orion.usdz',
    category: 'Crewed Spaceflight',
    categoryLabel: {
      en: 'Moon Crew Capsule',
      si: 'සඳ ගමන් කැප්සියුලය',
      ta: 'நிலவுப் பயண காப்சூல்',
    },
    cameraOrbit: '20deg 75deg 105%',
    cameraPosition: [4.2, 1.5, 5.0],
    alt: 'Orion crew capsule with service module and four solar wings in 3D AR',
    name: {
      en: 'Orion (Artemis Moon Spacecraft)',
      si: 'ඔරියන් (ආටෙමිස් චන්ද්‍ර යානය)',
      ta: 'ஓரியன் (ஆர்ட்டெமிஸ் நிலவு விண்கலம்)',
    },
    detail: {
      en: 'Cone-shaped astronaut capsule with a protective heat shield, cylindrical service module, and 4 X-shaped solar wings.',
      si: 'ගගනගාමීන් ගමන් කරන කේතු හැඩැති කැප්සියුලය, තාප පලිහ, සේවා මොඩියුලය සහ X-හැඩැති සූර්ය පුවරු 4.',
      ta: 'விண்வெளி வீரர்களுக்கான கூம்பு வடிவ காப்சூல், வெப்பக் கவசம், சேவைப் பகுதி மற்றும் 4 சூரிய இறக்கைகள்.',
    },
    purpose: {
      en: 'Built for NASA’s Artemis program to carry 4 astronauts back to the Moon and safely bring them home through fiery atmospheric re-entry!',
      si: 'නාසා ආටෙමිස් වැඩසටහන යටතේ ගගනගාමීන් සිව්දෙනෙකු නැවත සඳ වෙත රැගෙන ගොස් ආරක්ෂිතව පෘථිවියට ගෙන්වා ගන්නා නවතම යානයයි!',
      ta: 'நாசாவின் ஆர்ட்டெமிஸ் திட்டத்தின் கீழ் 4 விண்வெளி வீரர்களை மீண்டும் நிலவுக்கு அழைத்துச் சென்று பாதுகாப்பாக பூமிக்குத் திரும்பக் கொண்டுவரும் விண்கலம்!',
    },
    funComparison: {
      en: 'Hits Earth’s atmosphere at 40,000 km/h on the way back from the Moon!',
      si: 'සඳේ සිට ආපසු එන විට පැයට කි.මී. 40,000ක වේගයෙන් වායුගෝලයට ඇතුළු වේ!',
      ta: 'நிலவிலிருந்து திரும்பும்போது மணிக்கு 40,000 கி.மீ வேகத்தில் வளிமண்டலத்தில் நுழையும்!',
    },
    partsToSpot: [
      {
        en: 'White Crew Cone (where up to 4 astronauts sit)',
        si: 'සුදු පැහැති කේතු කොටස (ගගනගාමීන් 4 දෙනා ගමන් කරන කුටිය)',
        ta: 'வெள்ளைக் கூம்பு அறை (4 வீரர்கள் அமரும் பகுதி)',
      },
      {
        en: 'Rear Service Cylinder (holds air, water, fuel & main engine)',
        si: 'පසුපස සිලින්ඩර කොටස (වාතය, ජලය, ඉන්ධන සහ එන්ජිම අඩංගු වේ)',
        ta: 'பின்பக்க உருளைப் பகுதி (காற்று, நீர், எரிபொருள் & என்ஜின்)',
      },
      {
        en: '4 Angled Solar Wings (spread out like an X for power)',
        si: 'X හැඩයට විහිදුණු සූර්ය පුවරු 4 (විදුලි බලය සපයයි)',
        ta: 'X வடிவ 4 சூரிய இறக்கைகள் (மின்சாரம் வழங்கும்)',
      },
    ],
    specs: {
      orbit: 'Earth–Moon Space (Artemis)',
      launchYear: '2022',
      dimensions: '5.0 m wide · 19 m wings',
      mass: '26,520 kg',
    },
  },
  {
    id: 'apollo-csm',
    glb: '/models/apollo-csm.glb',
    usdz: '/models/apollo-csm.usdz',
    category: 'Historic Spacecraft',
    categoryLabel: {
      en: 'Historic Moon Spacecraft',
      si: 'ඓතිහාසික චන්ද්‍ර යානය',
      ta: 'வரலாற்று நிலவு விண்கலம்',
    },
    cameraOrbit: '22deg 76deg 105%',
    cameraPosition: [4.2, 1.5, 5.0],
    alt: 'Apollo Command and Service Module with engine bell and RCS thrusters in 3D AR',
    name: {
      en: 'Apollo Command & Service Module',
      si: 'ඇපලෝ අණදෙන හා සේවා යානය',
      ta: 'அப்பல்லோ கட்டளை & சேவை விண்கலம்',
    },
    detail: {
      en: 'Historic 1960s Moon mothership · silver command cone, cylindrical equipment bay, steering thrusters, and large rear rocket bell.',
      si: 'මිනිසා මුලින්ම සඳ වෙත ගෙන ගිය ඓතිහාසික මව් යානය · අණදෙන කේතුව, සේවා සිලින්ඩරය සහ පසුපස විශාල රොකට් එන්ජිම.',
      ta: 'மனிதர்களை முதன்முதலில் நிலவுக்கு அழைத்துச் சென்ற தாய் விண்கலம் · கூம்பு அறை, சேவைப் பகுதி மற்றும் பெரிய ராக்கெட் என்ஜின்.',
    },
    purpose: {
      en: 'The legendary mothership that carried Apollo 11 astronauts Neil Armstrong, Buzz Aldrin, and Michael Collins to the Moon in 1969!',
      si: '1969 දී නීල් ආම්ස්ට්‍රෝන් ඇතුළු ඇපලෝ 11 ගගනගාමීන් තිදෙනා සඳ වෙත රැගෙන ගොස් නිරුපද්‍රිතව ආපසු ගෙන ආ ඓතිහාසික මව් යානයයි!',
      ta: '1969-இல் நீல் ஆம்ஸ்ட்ராங் உள்ளிட்ட அப்பல்லோ 11 விண்வெளி வீரர்களை நிலவுக்கு அழைத்துச் சென்ற வரலாற்றுச் சிறப்புமிக்க தாய் விண்கலம்!',
    },
    funComparison: {
      en: 'Its 1969 onboard computer had ~100,000× less memory than a modern smartphone!',
      si: '1969 මෙහි තිබූ පරිගණකයේ මතකය අද ජංගම දුරකථනයකට වඩා 100,000 ගුණයකින් කුඩාය!',
      ta: 'இதன் 1969 கணினியின் நினைவகம் இன்றைய ஸ்மார்ட்போனை விட 1,00,000 மடங்கு சிறியது!',
    },
    partsToSpot: [
      {
        en: 'Command Cone at the Tip (the only part that splashed down on Earth)',
        si: 'ඉදිරිපස කේතු කොටස (පෘථිවි සාගරයට ආපසු පැමිණි එකම කොටස)',
        ta: 'முன்பக்கக் கூம்பு அறை (பூமிக்குத் திரும்பிய ஒரே பகுதி)',
      },
      {
        en: 'Small Side Steering Nozzles (turn the spacecraft in space)',
        si: 'පැතිවල ඇති කුඩා තෙරපුම් නල (අභ්‍යවකාශයේදී යානය හැරවීමට)',
        ta: 'பக்கவாட்டு சிறிய குழாய்கள் (விண்வெளியில் திசை திருப்ப)',
      },
      {
        en: 'Large Rear Engine Bell (fired to enter & leave Moon orbit)',
        si: 'පසුපස විශාල එන්ජින් බෙලය (සඳ කක්ෂයට ඇතුළු වීමට සහ පිටවීමට)',
        ta: 'பின்பக்க பெரிய என்ஜின் பெல் (நிலவு சுற்றுப்பாதையில் நுழைய)',
      },
    ],
    specs: {
      orbit: 'Moon Orbit (1968–1972)',
      launchYear: '1968',
      dimensions: '11.0 m long × 3.9 m wide',
      mass: '28,800 kg',
    },
  },
];

export interface SpacecraftViewerConfig {
  readonly enableWebGL: boolean;
  readonly dpr: [number, number];
  readonly environmentResolution: number;
  readonly starCount: number;
  readonly enableContactShadows: boolean;
  readonly enablePostprocessing: boolean;
  readonly bloomIntensity: number;
  readonly enableShadows: boolean;
}

export function getSpacecraftViewerConfig(profile: QualityProfile): SpacecraftViewerConfig {
  if (!profile.enableWebGL) {
    return {
      enableWebGL: false,
      dpr: [1, 1],
      environmentResolution: 0,
      starCount: 0,
      enableContactShadows: false,
      enablePostprocessing: false,
      bloomIntensity: 0,
      enableShadows: false,
    };
  }

  switch (profile.tier) {
    case 'tier-1':
      return {
        enableWebGL: true,
        dpr: [profile.dpr[0], profile.dpr[1]],
        environmentResolution: 64,
        starCount: 350,
        enableContactShadows: false,
        enablePostprocessing: false,
        bloomIntensity: 0,
        enableShadows: false,
      };
    case 'tier-2':
      return {
        enableWebGL: true,
        dpr: [profile.dpr[0], profile.dpr[1]],
        environmentResolution: 128,
        starCount: 800,
        enableContactShadows: true,
        enablePostprocessing: true,
        bloomIntensity: 0.55,
        enableShadows: false,
      };
    case 'tier-3':
    default:
      return {
        enableWebGL: true,
        dpr: [profile.dpr[0], profile.dpr[1]],
        environmentResolution: 256,
        starCount: 1400,
        enableContactShadows: true,
        enablePostprocessing: true,
        bloomIntensity: 0.72,
        enableShadows: true,
      };
  }
}

/**
 * Validates custom GLB/GLTF URLs supplied to `ArModelViewer`.
 * Allows relative `/models/...` paths or explicit `https://` URLs ending in
 * `.glb` or `.gltf` (query params allowed); rejects `javascript:`, `data:`,
 * `file:`, and insecure `http:` URLs.
 */
export function isSafeModelUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return false;
    const cleanPath = trimmed.split(/[?#]/)[0].toLowerCase();
    return cleanPath.endsWith('.glb') || cleanPath.endsWith('.gltf');
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const cleanPath = parsed.pathname.toLowerCase();
    return cleanPath.endsWith('.glb') || cleanPath.endsWith('.gltf');
  } catch {
    return false;
  }
}
