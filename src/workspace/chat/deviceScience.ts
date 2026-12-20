/**
 * NOVA's on-device science guide. Uses only bundled facts, the existing
 * astronomy calculators and excerpts the reader explicitly selected.
 */
import { scienceAnswer } from './scienceClassifier';
import { generateLocalSpaceResponse } from '../../utils/spaceLocalAiEngine.js';
import { moonPhase, toDateInputValue, lightTimeSeconds } from '../modules/astronomy.ts';
import type { ChatEvidenceInput, ChatResult, ChatTurn } from './chatClient';

type Lang = 'en' | 'si' | 'ta';
type Copy = [string, string, string];
type World = {
  id: string; name: Copy; pattern: RegExp;
  diameter: number; gravity: number; period: number; fact: Copy;
};

// Rounded mean diameters (km), reference gravity (m/s²), sidereal periods
// (Earth days). The Moon's period is around Earth. Gas giants use 1 bar.
export const WORLDS: World[] = [
  { id: 'mercury', name: ['Mercury', 'බුධ', 'புதன்'], pattern: /\bmercury\b|බුධ|புதன்/u, diameter: 4879, gravity: 3.7, period: 87.97,
    fact: ['Mercury is closest to the Sun. Its thin exosphere barely traps heat, so nights are bitterly cold.', 'සූර්යයාට සමීපතම බුධ ග්‍රහයාගේ ඉතා තුනී වායු වැස්ම තාපය රඳවාගන්නේ නැති තරම්. එනිසා රාත්‍රිය අතිශයින් සීතලයි.', 'சூரியனுக்கு மிக அருகில் இருப்பது புதன். அதன் மெல்லிய வளிமண்டலம் வெப்பத்தைத் தக்கவைக்க முடியாததால் இரவுகள் மிகக் குளிரானவை.'] },
  { id: 'venus', name: ['Venus', 'සිකුරු', 'வெள்ளி'], pattern: /\bvenus\b|සිකුරු|வெள்ளி/u, diameter: 12104, gravity: 8.87, period: 224.7,
    fact: ['Venus is hotter than Mercury. Its thick carbon dioxide atmosphere traps heat through the greenhouse effect.', 'ඝන කාබන් ඩයොක්සයිඩ් වායුගෝලය තාපය රඳවාගන්නා නිසා සිකුරු ග්‍රහයා බුධටත් වඩා උණුසුම්.', 'அடர்ந்த கார்பன் டை ஆக்சைடு வளிமண்டலம் வெப்பத்தைப் பிடித்து வைப்பதால் வெள்ளி புதனை விடச் சூடானது.'] },
  { id: 'earth', name: ['Earth', 'පෘථිවිය', 'பூமி'], pattern: /\b(earth|pruthuwiya|pruthuviya|polowa|earths)\b|පෘථිවි|පෘථිවී|பூமி/u, diameter: 12742, gravity: 9.81, period: 365.26,
    fact: ['Earth looks blue because oceans cover about 71% of its surface. Water absorbs red light more strongly than blue. Scattering in the atmosphere adds a thin blue rim.', 'පෘථිවි මතුපිටින් 71%ක් පමණ සාගරවලින් වැසී තිබෙනවා. ජලය නිල් ආලෝකයට වඩා රතු ආලෝකය උරාගන්නවා. වායුගෝලයේ ආලෝකය විසිරීමත් නිසා පෘථිවිය නිල් පාටට පෙනෙනවා.', 'பூமியின் மேற்பரப்பில் சுமார் 71% கடல். நீர் நீலத்தைவிடச் சிவப்பு ஒளியை அதிகம் உறிஞ்சுகிறது. வளிமண்டலத்தில் ஒளி சிதறுவதும் நீல நிறத்துக்குக் காரணம்.'] },
  { id: 'moon', name: ['Moon', 'සඳ', 'நிலவு'], pattern: /\b(moon|lunar|sanda|handa|chandraya|nilavu)\b|සඳ|හඳ|චන්ද්‍රයා|நிலவ|நிலா|சந்திரன/u, diameter: 3475, gravity: 1.62, period: 27.32,
    fact: ['The Sun always lights half of the Moon outside eclipses. As the Moon orbits Earth, we see a changing fraction of that sunlit half. The phase cycle lasts about 29.53 days.', 'ග්‍රහණයක් නැති විට සූර්යයා සඳෙන් අඩක් ආලෝකවත් කරනවා. සඳ පෘථිවිය වටා යද්දී එම ආලෝකවත් කොටසින් අපට පෙනෙන ප්‍රමාණය වෙනස් වෙනවා. එකම චන්ද්‍ර කලාව නැවත පෙනෙන්න දින 29.53ක් පමණ යනවා.', 'கிரகணம் தவிர மற்ற நேரங்களில் சூரியன் நிலவின் ஒரு பாதியை ஒளிரச் செய்கிறது. நிலவு பூமியைச் சுற்றும்போது அந்தப் பாதியில் நமக்குத் தெரியும் பகுதி மாறுகிறது. ஒரு பிறைச் சுழற்சி சுமார் 29.53 நாட்கள்.'] },
  { id: 'mars', name: ['Mars', 'අඟහරු', 'செவ்வாய்'], pattern: /\b(mars|martian|angaharu|agaharu|red planet)\b|අඟහරු|අගහරු|செவ்வா/u, diameter: 6779, gravity: 3.71, period: 686.98,
    fact: ['Mars looks red because iron in its rocks and dust has oxidized. Winds lift this rusty dust into the thin atmosphere, giving even the sky a reddish tint.', 'අඟහරු රතු පාටට පෙනෙන්නේ පාෂාණවල සහ දූවිලිවල යකඩ ඔක්සිකරණය වී ඇති නිසයි. සුළඟට මේ මලකඩ පැහැ දූවිලි ඉහළට නැඟෙන නිසා අහසත් රතු පැහැයට හුරුයි.', 'செவ்வாயின் பாறைகளிலும் தூசியிலும் உள்ள இரும்பு ஆக்சிஜனுடன் வினைபுரிந்து இரும்பு ஆக்சைடாக மாறுவதால் அது சிவப்பாகத் தெரிகிறது. காற்றில் பறக்கும் தூசி வானத்திற்கும் சிவப்பு நிறம் தருகிறது.'] },
  { id: 'jupiter', name: ['Jupiter', 'බ්‍රහස්පති', 'வியாழன்'], pattern: /\b(jupiter|brahaspathi)\b|බ්‍රහස්පති|வியாழ/u, diameter: 139820, gravity: 24.79, period: 4332.59,
    fact: ['Jupiter is the largest planet. Its Great Red Spot is an enormous rotating storm in the cloud deck.', 'විශාලතම ග්‍රහලෝකය බ්‍රහස්පති. එහි මහා රතු ලපය වලාකුළු අතර කැරකෙන දැවැන්ත කුණාටුවක්.', 'மிகப் பெரிய கோள் வியாழன். அதன் பெரும் சிவப்புப் புள்ளி மேகங்களில் சுழலும் மிகப் பெரிய புயல்.'] },
  { id: 'saturn', name: ['Saturn', 'සෙනසුරු', 'சனி'], pattern: /\b(saturn|senasuru)\b|සෙනසුරු|சனி/u, diameter: 116460, gravity: 10.44, period: 10759.22,
    fact: ['Saturn’s rings consist mostly of water ice. Each fragment follows its own orbit, with inner particles moving faster than outer ones.', 'සෙනසුරුගේ වළලු බොහෝ දුරට අයිස් අංශුවලින් සෑදී තිබෙනවා. ඇතුළත අංශු පිටත අංශුවලට වඩා වේගයෙන් කක්ෂගත වෙනවා.', 'சனியின் வளையங்கள் பெரும்பாலும் நீர்ப்பனித் துகள்களால் ஆனவை. உட்புறத் துகள்கள் வெளிப்புறத் துகள்களைவிட வேகமாகச் சுற்றுகின்றன.'] },
  { id: 'uranus', name: ['Uranus', 'යුරේනස්', 'யுரேனஸ்'], pattern: /\buranus\b|යුරේනස්|யுரேனஸ்/u, diameter: 50724, gravity: 8.69, period: 30688.5,
    fact: ['Uranus spins almost on its side. Its tilt of about 98° gives each pole years of continuous sunlight and darkness.', 'යුරේනස්ගේ අක්ෂය අංශක 98ක් පමණ ඇල වී ඇති නිසා ධ්‍රැවවලට වසර ගණනක් එක දිගට එළිය හෝ අඳුර ලැබෙනවා.', 'யுரேனஸின் அச்சு சுமார் 98° சாய்ந்துள்ளது. இதனால் துருவங்களில் பல ஆண்டுகள் தொடர்ந்து பகல் அல்லது இரவு நீடிக்கும்.'] },
  { id: 'neptune', name: ['Neptune', 'නෙප්චූන්', 'நெப்டியூன்'], pattern: /\bneptune\b|නෙප්චූන්|நெப்டியூன்/u, diameter: 49244, gravity: 11.15, period: 60182,
    fact: ['Neptune is the farthest of the eight planets from the Sun. A single orbit takes about 165 Earth years.', 'සූර්යයාට දුරින්ම පිහිටි ග්‍රහලෝකය නෙප්චූන්. සූර්යයා වටා වටයක් යන්න පෘථිවි වසර 165ක් පමණ ගත වෙනවා.', 'எட்டு கோள்களில் சூரியனிடமிருந்து மிகத் தொலைவில் உள்ளது நெப்டியூன். ஒரு சுற்றுக்கு சுமார் 165 பூமி ஆண்டுகள் ஆகும்.'] },
];

function matchWorlds(input: string) {
  return WORLDS.filter(w => w.pattern.test(input)).sort((a, b) => input.search(a.pattern) - input.search(b.pattern));
}
export function guideLanguage(prompt: string, lang: string): Lang {
  const query = prompt.normalize('NFC').toLowerCase();
  if (/[\u0D80-\u0DFF]|\b(ayi|mokakda|mokadda|kohomada|kiyanna|monawada|rathu|wage|sanda|hada|angaharu)\b/u.test(query)) return 'si';
  if (/[\u0B80-\u0BFF]|\b(enna|nilavu|eppadi)\b/u.test(query)) return 'ta';
  return lang === 'si' || lang === 'ta' ? lang : 'en';
}
function guide(messages: ChatTurn[], locale: string, translate: (key: string, lang: Lang) => string, now: Date) {
  const turns = messages.filter(m => m.role === 'user').map(m => m.content.normalize('NFC').toLowerCase().trim());
  const q = turns.at(-1) || '';
  const lang = guideLanguage(q, locale);
  const index = { en: 0, si: 1, ta: 2 }[lang];
  const say = (...copy: Copy) => copy[index];
  const sources = (path: string) => '\n\n[NASA Science](https://science.nasa.gov/' + path + '/)';
  const worldLink = (w: World) => '[' + w.name[index] + '](https://science.nasa.gov/' + w.id + '/facts/)';
  const fields = ['orb_diameter', 'orb_gravity', 'orb_around'].map(k => translate(k, lang));
  const day = translate('orb_days', lang);
  const dateString = q.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const sky = /tonight|night.s sky|අද රාත්‍රි|අද රෑ|இன்றிரவு|ada ra/u.test(q);
  let worlds = matchWorlds(q);
  const previous = matchWorlds(turns.at(-2) ?? '');
  if (q.length < 100 && /\b(it|its|that|this|compare|gravity|diameter|how big|how large|how long|what about|eka|ehi)\b|එය|ඒක|එහි|සසඳ|அதன்|ஒப்பிட/u.test(q) && previous.length === 1) {
    if (!worlds.length || (worlds.length === 1 && worlds[0] !== previous[0] && /compare|සසඳ|ஒப்பிட/u.test(q))) worlds = [previous[0], ...worlds];
  }

  if ((sky && !/aurora|meteor|eclipse|northern lights/.test(q)) || (worlds[0]?.id === 'moon' && (dateString || /phase|illuminat|today|tomorrow|කලාව|අද|හෙට|பிறை|நாளை/u.test(q)))) {
    const date = dateString ? new Date(dateString + 'T20:00:00') : new Date(now);
    if (dateString && (!Number.isFinite(date.getTime()) || toDateInputValue(date) !== dateString))
      return say('Use a valid calendar date in YYYY-MM-DD format.', 'නිවැරදි දිනය YYYY-MM-DD ලෙස ඇතුළත් කරන්න.', 'சரியான தேதியை YYYY-MM-DD வடிவில் எழுதுங்கள்.');
    if (!dateString && /tomorrow|හෙට|நாளை/u.test(q)) date.setDate(date.getDate() + 1);
    date.setHours(20, 0, 0, 0);
    const phase = moonPhase(date)!;
    const illuminated = translate('wsMoonIllumination', lang).replace('{{percent}}', String(Math.round(phase.illumination * 100)));
    const tip = phase.illumination > .65
      ? say('Bright moonlight can hide faint stars. Look for bright planets or study the lunar surface with binoculars.', 'සඳ එළියෙන් අඳුරු තරු සැඟවෙන්න පුළුවන්. දීප්තිමත් ග්‍රහලෝක හෝ දුරදක්නයකින් සඳේ මතුපිට බලන්න.', 'நிலவொளி மங்கிய நட்சத்திரங்களை மறைக்கலாம். பிரகாசமான கோள்களையோ இருவிழித் தொலைநோக்கியில் நிலவையோ பாருங்கள்.')
      : say('Away from streetlights, give your eyes about 20 minutes to adapt before looking for faint stars.', 'වීදි ලාම්පුවලින් ඈත් වී, අඳුරු තරු සොයන්න කලින් ඇස් අඳුරට හුරු වීමට විනාඩි 20ක් පමණ දෙන්න.', 'தெருவிளக்குகளிலிருந்து விலகி உங்கள் கண்கள் இருளுக்குப் பழக சுமார் 20 நிமிடங்கள் கொடுங்கள்.');
    return '**' + toDateInputValue(date) + ' · ' + translate(phase.phaseKey, lang) + '**\n\n' + illuminated + ' · ' + translate('orb_estimate', lang) + '.\n\n' + tip + '\n\n' +
      say('Visibility depends on your location and weather.', 'දෘශ්‍යතාව ඔබේ ස්ථානය හා කාලගුණය අනුව වෙනස් වෙනවා.', 'தெரிவுநிலை உங்கள் இருப்பிடத்தையும் வானிலையையும் பொறுத்தது.') + sources('moon/moon-phases');
  }

  const distance = q.match(/(?:^|\s)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:km\b|kilomet|කිලෝමීට|கி\.மீ)/u);
  if (distance && /light|ආලෝක|ஒளி/u.test(q)) {
    const km = Number(distance[1].replaceAll(',', ''));
    const seconds = lightTimeSeconds(km);
    if (seconds) return '**' + say('One-way light time', 'ආලෝකය එක් දිශාවකට ගමන් කරන කාලය', 'ஒளியின் ஒருவழிப் பயண நேரம்') + '**\n\n' + km + ' km ÷ 299,792.458 km/s ≈ **' + Number(seconds.toPrecision(5)) + ' s**';
  }

  // Weight is a force. Display the same mass at both reference gravities.
  const mass = q.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:kg\b|kilograms?\b|කිලෝ|கிலோ)/u);
  if (mass && worlds.length && /weigh|gravity|mass|බර|ගුරුත්ව|எடை|ஈர்ப்ப/u.test(q)) {
    const kg = Number(mass[1]);
    if (kg > 0 && kg <= 1e9) {
      const targets = worlds.slice(0, 2);
      if (targets.length === 1 && targets[0].id !== 'earth') targets.push(WORLDS.find(w => w.id === 'earth')!);
      const rows = targets.map(w => '- ' + worldLink(w) + ' · ' + kg + ' kg × ' + w.gravity + ' m/s² ≈ **' + Number((kg * w.gravity).toPrecision(4)) + ' N**');
      return say('Your mass stays the same. Your weight depends on local gravity.', 'ඔබේ ස්කන්ධය වෙනස් වෙන්නේ නැහැ. බර එතැන ගුරුත්වය අනුව වෙනස් වෙනවා.', 'உங்கள் நிறை மாறாது. எடை அங்குள்ள ஈர்ப்பைப் பொறுத்தது.') + '\n\n' + rows.join('\n');
    }
  }

  const directComparison = worlds.length >= 2 && /compare|versus|vs\b|සසඳ|ஒப்பிட/u.test(q);
  if (!directComparison) {
    const answer = scienceAnswer(q, turns.at(-2) || '', index);
    if (answer) return answer;
  }
  if (/power\b|\bgibs\b|ndvi/u.test(q)) return say(
    'NASA POWER provides weather and solar energy data. GIBS serves imagery from many instruments. To compare vegetation, match the sensor, season and area, then check cloud cover. One low vegetation index value alone cannot establish a drought.',
    'NASA POWER වෙතින් කාලගුණ හා සූර්ය ශක්ති දත්ත ලැබෙනවා. GIBS විවිධ උපකරණවල රූප පෙන්වනවා. වෘක්ෂලතා සසඳද්දී එකම සංවේදකය, ඍතුව හා ප්‍රදේශය තෝරා වලාකුළු තිබේද බලන්න. එක් අඩු දර්ශක අගයකින් පමණක් නියඟයක් තහවුරු කළ නොහැකියි.',
    'NASA POWER வானிலை மற்றும் சூரிய ஆற்றல் தரவை வழங்குகிறது. GIBS பல கருவிகளின் படங்களைத் தருகிறது. தாவர வளர்ச்சியை ஒப்பிட ஒரே கருவி, பருவம், பகுதியைத் தேர்ந்தெடுத்து மேகங்களையும் சரிபார்க்கவும். ஒரே குறைந்த மதிப்பு வறட்சியை உறுதி செய்யாது.'
  ) + '\n\n[NASA POWER](https://power.larc.nasa.gov/) · [GIBS](https://www.earthdata.nasa.gov/gibs)';
  if (/torino|near.earth|neows|asteroid|සමීප වස්තු|குறுங்கோள்|பொருட்களின் அபாய/u.test(q)) return say(
    'A close approach measures separation. Impact risk also depends on how precisely we know the orbit and the energy of a possible collision. The Torino scale runs from 0 to 10. For example, passing at 2 lunar distances means about 768,800 km between centres. That distance alone gives no impact probability.',
    'සමීප ගමනක දුරෙන් පමණක් ගැටීමක සම්භාවිතාව කියන්න බැහැ. කක්ෂයේ අවිනිශ්චිතතාව හා ගැටීමේ ශක්තියත් බලපානවා. Torino පරිමාණය 0 සිට 10 දක්වා යනවා. උදාහරණයක් ලෙස චන්ද්‍ර දුර දෙකක් කියන්නේ මධ්‍යස්ථාන අතර කි.මී. 768,800ක් පමණ.',
    'அருகில் கடக்கும் தொலைவு மட்டும் மோதல் வாய்ப்பைக் காட்டாது. சுற்றுப்பாதையின் நிச்சயமின்மையும் மோதல் ஆற்றலும் முக்கியம். டொரினோ அளவுகோல் 0 முதல் 10 வரை செல்கிறது. இரண்டு நிலவுத் தொலைவு என்பது சுமார் 768,800 கி.மீ.'
  ) + '\n\n[NASA JPL · Torino](https://cneos.jpl.nasa.gov/sentry/torino_scale.html)';
  if (/artemis|apollo|ආටෙමිස්|ඇපලෝ|ஆர்ட்டெமிஸ்|அப்பல்லோ/u.test(q)) return say(
    'Apollo landed crews on the Moon six times between 1969 and 1972 using Saturn V rockets and lunar modules. Artemis aims for repeated visits, including the south polar region, using SLS, Orion and separate landers. Check NASA for changing mission dates.',
    '1969 සිට 1972 දක්වා ඇපලෝ මෙහෙයුම්වලදී Saturn V රොකට් සහ චන්ද්‍ර යානා භාවිතයෙන් හය වරක් සඳට මිනිසුන් ගොඩබැස්සුවා. ආටෙමිස් වැඩසටහනේ ඉලක්කය SLS, Orion සහ වෙනම ගොඩබැසීමේ යානා සමඟ සඳේ දක්ෂිණ ධ්‍රැව කලාපයටත් නැවත නැවත ගමන් කිරීමයි. නවතම දින සඳහා NASA බලන්න.',
    '1969 முதல் 1972 வரை அப்பல்லோ ஆறு முறை மனிதர்களை நிலவில் இறக்கியது. சாட்டர்ன் V மற்றும் நிலவு இறங்குகலங்கள் பயன்பட்டன. ஆர்ட்டெமிஸ் SLS, ஓரியன் மற்றும் தனி இறங்குகலங்கள் மூலம் தென் துருவம் உட்பட நிலவுக்குத் தொடர்ந்து செல்லத் திட்டமிடுகிறது. தேதிகளுக்கு NASAவைப் பாருங்கள்.'
  ) + '\n\n[NASA · Artemis](https://www.nasa.gov/humans-in-space/artemis/)';
  if (/black hole|කළු කුහර|කලු කුහර|kalu kuhara|கருந்துளை/u.test(q)) return say(
    'Inside a black hole’s event horizon, even light cannot escape. To estimate its mass, measure a nearby star’s orbital period P and true semimajor axis a. Kepler’s law gives **M ≈ 4π²a³ / (G P²)** when the central mass dominates. Projection, other stars and relativistic effects can bias the result.',
    'කළු කුහරයක සිද්ධි ක්ෂිතිජය ඇතුළෙන් ආලෝකයටවත් පිටවෙන්න බැහැ. ස්කන්ධය තක්සේරු කරන්න ඒ වටා යන තරුවක කක්ෂ කාලය P හා අර්ධ මහා අක්ෂය a මනින්න. මධ්‍යයේ ස්කන්ධය ප්‍රමුඛ නම් කෙප්ලර් නියමයෙන් **M ≈ 4π²a³ / (G P²)**. කක්ෂයේ ඇලය සහ සාපේක්ෂතාව නිසා නිවැරදි කිරීම් අවශ්‍ය විය හැකියි.',
    'கருந்துளையின் நிகழ்வு எல்லைக்குள் இருந்து ஒளியும் வெளியேற முடியாது. சுற்றும் நட்சத்திரத்தின் சுற்றுக்காலம் P மற்றும் நீள்வட்டத்தின் அரைப் பேரச்சு a ஆகியவற்றை அளவிடுங்கள். மைய நிறை ஆதிக்கம் செலுத்தினால் கெப்ளர் விதிப்படி **M ≈ 4π²a³ / (G P²)**. சாய்வும் சார்பியல் விளைவுகளும் கணிப்பைப் பாதிக்கலாம்.'
  ) + sources('universe/black-holes');
  if (/\biss\b|space station|අභ්‍යවකාශ මධ්‍යස්ථාන|விண்வெளி நிலைய/u.test(q)) return say(
    'The ISS orbits roughly 400 km above Earth, completing a circuit about every 90 minutes. Its latitude and longitude describe the point directly below it. Look for a steady moving light near dawn or dusk when the station is still sunlit. For the latest position, open Orbital Tracking.',
    'ISS යානය පෘථිවියට කි.මී. 400ක් පමණ ඉහළින් විනාඩි 90කට පමණ වරක් වටයක් යනවා. අක්ෂාංශ සහ දේශාංශ දක්වන්නේ යානයට කෙළින්ම පහළ ස්ථානයයි. උදෑසන හෝ සවස ස්ථාවර ආලෝකයක් අහස හරහා ගමන් කරන අයුරු බලන්න. අලුත්ම පිහිටීම සඳහා කක්ෂීය ගමන් විස්තර බලන්න.',
    'ISS பூமியிலிருந்து சுமார் 400 கி.மீ உயரத்தில் 90 நிமிடங்களுக்கு ஒரு முறை சுற்றுகிறது. அட்சரேகையும் தீர்க்கரேகையும் அதற்குக் கீழுள்ள புள்ளியைக் காட்டுகின்றன. விடியல் அல்லது அந்தியில் நகரும் ஒளியைக் காணலாம். தற்போதைய இடத்தை அறிய சுற்றுப்பாதைக் கண்காணிப்பைப் பாருங்கள்.'
  ) + '\n\n[NASA · Spot the Station](https://spotthestation.nasa.gov/)';
  if (worlds.length >= 2) {
    const [a,b] = worlds;
    const row = (label: string, left: number, right: number, unit: string) => '| ' + label + ' | ' + left + ' ' + unit + ' | ' + right + ' ' + unit + ' |';
    return ['| | ' + worldLink(a) + ' | ' + worldLink(b) + ' |','|---|---:|---:|',
      row(fields[0],a.diameter,b.diameter,'km'), row(fields[1],a.gravity,b.gravity,'m/s²'), row(fields[2],a.period,b.period,day),
      '', say('Gravity ratio', 'ගුරුත්ව අනුපාතය', 'ஈர்ப்பு விகிதம்') + ' (' + a.name[index] + ' / ' + b.name[index] + ') ≈ **' + (a.gravity / b.gravity).toFixed(2) + '**'].join('\n');
  }
  if (worlds.length && !/rover|perseverance|curiosity|රෝවර|ரோவர்|webb|jwst|apod|astronomy picture/u.test(q)) {
    const w = worlds[0];
    return '**' + w.name[index] + '**\n\n' + w.fact[index] + '\n\n- ' + fields[0] + '  **' + w.diameter + ' km**\n- ' + fields[1] + '  **' + w.gravity + ' m/s²**\n- ' + fields[2] + '  **' + w.period + ' ' + day + '**\n\nNASA · ' + worldLink(w);
  }
  if (/\b(solar system|planets)\b|සෞරග්‍රහ|ග්‍රහලෝක|சூரியக் குடும்ப/u.test(q)) return say('Eight planets in order from the Sun', 'සූර්යයාගේ සිට පිළිවෙළින් ග්‍රහලෝක අට', 'சூரியனிலிருந்து வரிசையாக எட்டு கோள்கள்') + '\n\n' + WORLDS.filter(w=>w.id !== 'moon').map(w=>w.name[index]).join(' → ') + sources('solar-system/planets');
  const response = generateLocalSpaceResponse(q, lang);
  if (response.intent === 'fallback' || response.intent === 'greetings') return say(
    'I can compare planets, estimate a Moon phase or calculate light travel time. Try “Compare Jupiter and Earth” or “How long does light take to travel 384,400 km?”',
    'ග්‍රහලෝක සසඳන්න, සඳේ කලාව සොයන්න හෝ ආලෝකය ගමන් කරන කාලය ගණනය කරන්න මට පුළුවන්. “බ්‍රහස්පති සහ පෘථිවිය සසඳන්න” කියලා අහන්න.',
    'கோள்களை ஒப்பிடவும் நிலவின் பிறையையும் ஒளியின் பயண நேரத்தையும் கணக்கிடவும் முடியும். “வியாழனையும் பூமியையும் ஒப்பிடு” என்று கேளுங்கள்.'
  );
  return response.text;
}

export function deviceScienceReply(
  history: ChatTurn[], lang: string, translate: (key: string, lang: Lang) => string,
  notes: ChatEvidenceInput[] = [], now = new Date(),
): ChatResult {
  const text = guide(history, lang, translate, now);
  const sources = notes.slice(0, 3);
  // Excerpts are inert text, not executable Markdown or model instructions.
  const excerpts = sources.map((note, i) => '> ' + note.content.slice(0, 360).replace(/\s+/g, ' ').replace(/[\\`*_{}[\]()<>~|#]/g, '\\$&') + ' [Source ' + (i + 1) + ']');
  return { ok: true, reply: {
    text: [text, ...excerpts].join('\n\n'), provider: 'local', model: 'nasa-local-engine',
    thinking: 'auto', suggestions: [], fallback: false, fallbackChain: [], sources,
  } };
}
