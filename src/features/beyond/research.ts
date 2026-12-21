import { describe } from '../../lib/forge/science/stats';
import type { AppLanguage } from '../../i18n';
import type { Result } from './universe';

export const copy = (lang: AppLanguage) => (en: string, si: string, ta: string) => ({ en, si, ta })[lang];

export function seriesStats(text: string) {
  if (!text.trim() || text.length > 20000) return null;
  const tokens = text.trim().split(/\s*,\s*|\s+/);
  if (
    tokens.length < 2 ||
    tokens.length > 1000 ||
    tokens.some((t) => !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(t) || Math.abs(Number(t)) > 1e20)
  )
    return null;
  const values = tokens.map(Number);
  return { values, ...describe(values, 'input units').value };
}

export function interpret(result: Result, lang: AppLanguage) {
  const t = copy(lang),
    r = result.run,
    drift = r.summary.maxEnergyRelativeDrift;
  return [
    t('Simulation only', 'අනුකරණයක් පමණි', 'உருவகப்படுத்தல் மட்டும்') +
      ' · ' +
      result.input.gravity +
      ' G · t = ' +
      r.t_s.at(-1) +
      ' s · ' +
      t('Nominal step', 'නාමික කාල පියවර', 'பெயரளவு நேரப் படி') +
      ' ' +
      r.effectiveTimeStep_s +
      ' s',
    'max |E − E₀|/|E₀| = ' + drift.toExponential(4),
    drift > 1e-4
      ? t(
          'Drift exceeds 0.01%. Reduce the step.',
          'දෝෂය 0.01% ඉක්මවයි. කාල පියවර අඩු කරන්න.',
          'பிழை 0.01% ஐ மீறுகிறது. நேரப் படியைக் குறைக்கவும்.',
        )
      : t(
          'Within the 0.01% energy tolerance. This does not establish trajectory accuracy.',
          'ශක්ති දෝෂය 0.01% සීමාව තුළයි. එය පථයේ නිරවද්‍යතාව තහවුරු නොකරයි.',
          'ஆற்றல் பிழை 0.01% வரம்பிற்குள் உள்ளது. இது பாதையின் துல்லியத்தை உறுதி செய்யாது.',
        ),
    r.collisions.length
      ? t(
          'Stopped at contact. Compare contact times.',
          'ස්පර්ශයේදී නතර විය. ස්පර්ශ වේලාවන් සසඳන්න.',
          'தொடும்போது நிறுத்தப்பட்டது. தொடும் நேரங்களை ஒப்பிடவும்.',
        )
      : t(
          'Halve the step and compare final positions.',
          'කාල පියවර අඩක් කර අවසාන ස්ථාන සසඳන්න.',
          'நேரப் படியைப் பாதியாக்கி இறுதி நிலைகளை ஒப்பிடவும்.',
        ),
  ].join('\n');
}

export function prediction(mode: number, factor: number, lang: AppLanguage) {
  const t = copy(lang);
  const law = [
    t(
      'Circular two-body orbit at fixed radius. Change G and retune the circular speed. Measure one period.',
      'අරය නියතව තබා G වෙනස් කර වෘත්තාකාර වේගය සකසන්න. ආවර්ත කාලය මනින්න.',
      'ஆரத்தை மாற்றாமல் G ஐ மாற்றி வட்ட வேகத்தைச் சரிசெய்யவும். சுற்றுக் காலத்தை அளக்கவும்.',
    ),
    t(
      'At fixed density and speed, vary the impactor diameter. Compare kinetic energies.',
      'ඝනත්වය හා වේගය නියතව තබා විෂ්කම්භය වෙනස් කර චාලක ශක්ති සසඳන්න.',
      'அடர்த்தி மற்றும் வேகம் மாறாமல் விட்டத்தை மாற்றி இயக்க ஆற்றல்களை ஒப்பிடவும்.',
    ),
    t(
      'At fixed spin, change black hole mass. Compare the horizon radii in km.',
      'භ්‍රමණය නියතව තබා කළු කුහරයේ ස්කන්ධය වෙනස් කර ක්ෂිතිජ අරයන් සසඳන්න.',
      'சுழற்சியை மாற்றாமல் கருந்துளையின் நிறையை மாற்றி எல்லை ஆரங்களை ஒப்பிடவும்.',
    ),
  ][mode];
  return (
    law +
    '\n' +
    ['G′/G', 'D′/D', 'M′/M'][mode] +
    ' = ' +
    factor +
    ' → ' +
    ['T′/T = (G′/G)⁻¹ᐟ²', 'E′/E = (D′/D)³', 'r₊′/r₊ = M′/M'][mode] +
    ' ≈ ' +
    (factor ** [-0.5, 3, 1][mode]).toPrecision(5)
  );
}
