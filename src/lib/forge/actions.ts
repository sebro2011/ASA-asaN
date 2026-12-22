import type { CounterEvidenceFinding, LanguageCode } from './types';

type Kind = CounterEvidenceFinding['kind'];
type Guidance = [impact: string, action: string, change: string];
export const rules: Record<Kind, Record<LanguageCode, Guidance>> = {
  'data-gap': {
    en: [
      'Missing periods can hide extremes or bias a mean.',
      'Check the missing dates against source coverage and rerun a complete interval.',
      'The sample size and even the direction may change.',
    ],
    si: [
      'හිස් කාලවල අන්ත අගයන් සැඟවී සාමාන්‍යය වෙනස් විය හැක.',
      'හිස් දින මූලාශ්‍ර ආවරණය සමඟ සසඳා සම්පූර්ණ කාලයක යළි පරීක්ෂා කරන්න.',
      'නියැදි ගණන සහ දිශාව පවා වෙනස් විය හැක.',
    ],
    ta: [
      'விடுபட்ட காலங்கள் தீவிர மதிப்புகளை மறைத்து சராசரியை மாற்றலாம்.',
      'விடுபட்ட தேதிகளை மூல வரம்புடன் ஒப்பிட்டு முழுக் காலத்தில் மீண்டும் சோதிக்கவும்.',
      'மாதிரி எண்ணிக்கையும் திசையும் மாறலாம்.',
    ],
  },
  'temporal-mismatch': {
    en: [
      'Different sampling times can pair unrelated events.',
      'Compare matching UTC times at a common cadence.',
      'False matches may disappear and fewer pairs may remain.',
    ],
    si: [
      'වේලා වෙනස් වීමෙන් අදාළ නැති සිදුවීම් යුගල විය හැක.',
      'එකම පරතරයේ ගැළපෙන UTC වේලා සසඳන්න.',
      'වැරදි ගැළපීම් ඉවත් වී යුගල ගණන අඩු විය හැක.',
    ],
    ta: [
      'வெவ்வேறு நேரங்கள் தொடர்பற்ற நிகழ்வுகளை இணைக்கலாம்.',
      'ஒரே இடைவெளியில் பொருந்தும் UTC நேரங்களை ஒப்பிடவும்.',
      'தவறான இணைகள் நீங்கி எண்ணிக்கை குறையலாம்.',
    ],
  },
  assumption: {
    en: [
      'Dependent or nonlinear readings can exaggerate significance.',
      'Inspect the scatter and time order before accepting a linear test.',
      'A failed assumption may restrict the result to description.',
    ],
    si: [
      'පරායත්ත හෝ රේඛීය නොවන මිනුම් නිසා වැදගත්කම අධිතක්සේරු විය හැක.',
      'රේඛීය පරීක්ෂාව පිළිගැනීමට පෙර විසිරුම සහ කාල අනුපිළිවෙළ බලන්න.',
      'උපකල්පනය නොගැළපේ නම් විස්තරයක් පමණක් දිය හැක.',
    ],
    ta: [
      'சார்புள்ள அல்லது நேரியலற்ற அளவீடுகள் முக்கியத்துவத்தை மிகைப்படுத்தலாம்.',
      'நேரியல் சோதனைக்கு முன் சிதறலையும் நேர வரிசையையும் பாருங்கள்.',
      'முன்நிபந்தனை தவறினால் விவரிப்புடன் நிறுத்த வேண்டியிருக்கலாம்.',
    ],
  },
  'alternative-explanation': {
    en: [
      'Another process could produce the same pattern.',
      'Write a prediction that separates the two explanations and test it separately.',
      'The pattern may fit the alternative better.',
    ],
    si: [
      'වෙනත් ක්‍රියාවලියකින් ද එකම රටාව ලැබිය හැක.',
      'පැහැදිලි කිරීම් වෙන් කරන අනාවැකියක් ලියා වෙනම පරීක්ෂා කරන්න.',
      'රටාව විකල්පයට වඩා හොඳින් ගැළපිය හැක.',
    ],
    ta: [
      'மற்றொரு செயல்முறையும் இதே வடிவத்தை உருவாக்கலாம்.',
      'இரு விளக்கங்களையும் பிரிக்கும் கணிப்பை எழுதி தனியே சோதிக்கவும்.',
      'மாற்று விளக்கம் சிறப்பாகப் பொருந்தலாம்.',
    ],
  },
  'measurement-uncertainty': {
    en: [
      'Precision limits can mask small changes.',
      'Check published units, quality flags and measurement precision.',
      'A small difference may be indistinguishable from measurement error.',
    ],
    si: [
      'නිරවද්‍යතා සීමා නිසා සුළු වෙනස්කම් සැඟවිය හැක.',
      'ප්‍රකාශිත ඒකක, තත්ත්ව සලකුණු සහ මිනුම් නිරවද්‍යතාව බලන්න.',
      'සුළු වෙනසක් මිනුම් දෝෂයෙන් වෙන් කළ නොහැකි විය හැක.',
    ],
    ta: [
      'துல்லிய வரம்பால் சிறிய மாற்றங்கள் மறையலாம்.',
      'வெளியிடப்பட்ட அலகுகள், தரக் குறிகள், துல்லியம் ஆகியவற்றைச் சரிபார்க்கவும்.',
      'சிறிய வேறுபாட்டை அளவீட்டுப் பிழையிலிருந்து பிரிக்க முடியாமல் போகலாம்.',
    ],
  },
  'selection-bias': {
    en: [
      'One chosen window can overstate a pattern.',
      'Choose a second non-overlapping window before inspecting its values.',
      'An unstable effect may weaken or reverse.',
    ],
    si: [
      'එක් කාලයක් තෝරාගැනීමෙන් රටාව වැඩියෙන් පෙනිය හැක.',
      'අගයන් බැලීමට පෙර නොගැටෙන දෙවන කාලයක් තෝරන්න.',
      'අස්ථාවර බලපෑමක් අඩු වීමට හෝ ආපසු හැරීමට හැක.',
    ],
    ta: [
      'ஒரே காலத் தேர்வு வடிவத்தை மிகைப்படுத்தலாம்.',
      'மதிப்புகளைப் பார்க்குமுன் ஒன்றுடன் ஒன்று சேராத இரண்டாம் காலத்தைத் தேர்க.',
      'நிலையற்ற விளைவு குறையலாம் அல்லது தலைகீழாகலாம்.',
    ],
  },
  'missing-variable': {
    en: [
      'An unmeasured driver could affect both variables.',
      'Name a possible confounder and check whether the catalogue measures it.',
      'Controlling for that driver could change the association.',
    ],
    si: [
      'නොමැනූ සාධකයක් විචල්‍ය දෙකටම බලපෑ හැක.',
      'එවැනි සාධකයක් නම් කර නාමාවලියේ එය මනින්නේද බලන්න.',
      'එය පාලනය කළ විට සම්බන්ධය වෙනස් විය හැක.',
    ],
    ta: [
      'அளவிடாத காரணி இரு மாறிகளையும் பாதிக்கலாம்.',
      'அத்தகைய காரணியை அடையாளம் கண்டு பட்டியலில் அளவிடப்படுகிறதா எனப் பார்க்கவும்.',
      'அதைக் கட்டுப்படுத்தினால் தொடர்பு மாறலாம்.',
    ],
  },
  falsification: {
    en: [
      'Looking only for agreement can hide contradictions.',
      'Apply the stated rejection criterion to a fresh sample with the same threshold.',
      'Opposite results would weaken the claim.',
    ],
    si: [
      'එකඟ වන දේ පමණක් බැලුවොත් විරුද්ධ සාක්ෂි සැඟවිය හැක.',
      'එකම සීමාව යොදා නව නියැදියකට ප්‍රතික්ෂේප කිරීමේ නිර්ණායකය යොදන්න.',
      'විරුද්ධ ප්‍රතිඵල ප්‍රකාශය දුර්වල කරයි.',
    ],
    ta: [
      'ஒத்த முடிவுகளை மட்டும் தேடுவது முரண்பாடுகளை மறைக்கலாம்.',
      'அதே வரம்பில் புதிய மாதிரிக்கு மறுப்பு விதியைப் பயன்படுத்தவும்.',
      'எதிர் முடிவுகள் கூற்றை வலுவிழக்கச் செய்யும்.',
    ],
  },
};
export function guidance(kind: Kind, language: LanguageCode) {
  const [impact, action, change] = rules[kind][language];
  return { impact, action, change };
}
