/**
 * Localized voice & microphone fallback messaging (en / si / ta).
 *
 * COSMORA deliberately enforces a restrictive `microphone=()` Permissions-Policy
 * across the application. When a user invokes voice search or voice navigation
 * without browser support, without an audio device, or under a denied policy,
 * this helper returns a clear, non-technical localized explanation and prompts
 * keyboard/text fallback rather than surfacing raw English SpeechRecognition codes.
 */

export type VoiceLang = 'en' | 'si' | 'ta';

export type VoiceErrorKind =
  | 'permission-denied'
  | 'device-unavailable'
  | 'network'
  | 'unsupported'
  | 'aborted'
  | 'unknown';

export function normalizeVoiceLang(lang?: string): VoiceLang {
  const lower = String(lang || 'en').trim().toLowerCase();
  if (lower.startsWith('si')) return 'si';
  if (lower.startsWith('ta')) return 'ta';
  return 'en';
}

export function classifyVoiceError(code?: string): VoiceErrorKind {
  const normalized = String(code || '').trim().toLowerCase();
  if (normalized === 'not-allowed' || normalized === 'service-not-allowed' || normalized === 'securityerror') {
    return 'permission-denied';
  }
  if (normalized === 'audio-capture' || normalized === 'not-found' || normalized === 'notfounderror') {
    return 'device-unavailable';
  }
  if (normalized === 'network') return 'network';
  if (normalized === 'unsupported' || normalized === 'not-supported') return 'unsupported';
  if (normalized === 'aborted') return 'aborted';
  return 'unknown';
}

const MESSAGES: Record<VoiceLang, Record<VoiceErrorKind, string>> = {
  en: {
    'permission-denied': 'Microphone access is disabled or denied on this page. Please use keyboard search instead.',
    'device-unavailable': 'No working microphone was detected on this device. Please type your query instead.',
    network: 'Voice recognition could not reach the browser speech service. Please type your query instead.',
    unsupported: 'Voice input is not supported in this browser. Please use keyboard search instead.',
    aborted: 'Voice input stopped before completion. You can try again or type your query.',
    unknown: 'Voice input is temporarily unavailable. Please use keyboard search instead.',
  },
  si: {
    'permission-denied': 'මෙම පිටුවේ මයික්‍රෆෝන අවසරය අක්‍රිය හෝ ප්‍රතික්ෂේප කර ඇත. කරුණාකර යතුරුපුවරුවෙන් සොයන්න.',
    'device-unavailable': 'මෙම උපාංගයේ ක්‍රියාකාරී මයික්‍රෆෝනයක් හඳුනාගත නොහැකි විය. කරුණාකර පෙළ ටයිප් කරන්න.',
    network: 'හඬ හඳුනාගැනීමේ ජාල සේවාවට සම්බන්ධ විය නොහැකි විය. කරුණාකර පෙළ ටයිප් කරන්න.',
    unsupported: 'මෙම බ්‍රවුසරය හඬ ආදානය සඳහා සහාය නොදක්වයි. කරුණාකර යතුරුපුවරුව භාවිත කරන්න.',
    aborted: 'හඬ ආදානය සම්පූර්ණ වීමට පෙර නැවතිණි. නැවත උත්සාහ කරන්න හෝ පෙළ ටයිප් කරන්න.',
    unknown: 'හඬ ආදානය තාවකාලිකව ලබාගත නොහැක. කරුණාකර යතුරුපුවරුවෙන් සොයන්න.',
  },
  ta: {
    'permission-denied': 'இந்தப் பக்கத்தில் மைக்ரோஃபோன் அனுமதி முடக்கப்பட்டுள்ளது அல்லது மறுக்கப்பட்டது. விசைப்பலகை மூலம் தேடவும்.',
    'device-unavailable': 'இந்தச் சாதனத்தில் செயல்படும் மைக்ரோஃபோன் கண்டறியப்படவில்லை. உங்கள் தேடலைத் தட்டச்சு செய்யவும்.',
    network: 'குரல் அறிதல் பிணைய சேவையை அடைய முடியவில்லை. உங்கள் தேடலைத் தட்டச்சு செய்யவும்.',
    unsupported: 'இந்த உலாவியில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை. விசைப்பலகை தேடலைப் பயன்படுத்தவும்.',
    aborted: 'குரல் உள்ளீடு முடிவதற்குள் நிறுத்தப்பட்டது. மீண்டும் முயற்சிக்கவும் அல்லது தட்டச்சு செய்யவும்.',
    unknown: 'குரல் உள்ளீடு தற்காலிகமாகக் கிடைக்கவில்லை. விசைப்பலகை மூலம் தேடவும்.',
  },
};

export function getVoiceFallbackMessage(code: string | undefined, lang?: string): string {
  const voiceLang = normalizeVoiceLang(lang);
  const kind = classifyVoiceError(code);
  return MESSAGES[voiceLang][kind];
}
