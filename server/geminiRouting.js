/** Gemini routing policy. Only clear, explicitly deep requests use paid Gemini 4. */
export const GEMINI_FLASH_MODEL = 'gemini-3.8-flash';
export const GEMINI_FLASH_FALLBACKS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];
export const GEMINI_DEEP_MODEL = 'gemini-4-neon';
export const GEMINI_RIGOROUS_MODEL = 'gemini-4-carbon';

// This is intentionally conservative, not a claim that task difficulty can be
// measured reliably. Explicit non-deep choices always win over auto detection.
export function classifyGeminiRequest(messages, thinking = 'auto') {
  const message = [...(Array.isArray(messages) ? messages : [])].reverse().find((item) => item?.role === 'user');
  const text = typeof message?.content === 'string' ? message.content.toLowerCase().normalize('NFC') : '';
  const rigorous = /\b(prove or disprove|derive from first principles)\b|\b(?:give|provide|write|construct|develop|present)\b.{0,60}\b(?:rigorous|formal|mathematical) proof\b|\bprove\b.{0,120}\b(theorem|lemma|conjecture|identity|equation|mathematically)\b|ගණිතමය\s*සාධන|විධිමත්\s*සාධන|සාධනය\s*කර|கணித\s*நிரூபணம்|முறையான\s*நிரூபணம்|நிரூபிக்க/u.test(text);
  const deep = rigorous || /\b(in[ -]depth analysis|deep analysis|deeply analy[sz]e|detailed multi[ -]step|comprehensive multi[ -]step|complex multi[ -]step|deep research|step[ -]by[ -]step derivation|rigorous derivation)\b|ගැඹුරින්\s*(විශ්ලේෂ|පරීක්ෂ)|ගැඹුරු\s*(විශ්ලේෂ|පර්යේෂ)|සංකීර්ණ\s*ගැටලුව.*විශ්ලේෂ|ஆழமான\s*(ஆய்வு|பகுப்பாய்வு)|ஆழமாக\s*(ஆராய|பகுப்பாய்வு)|சிக்கலான\s*பிரச்சினை.*பகுப்பாய்வு|\b(?:gaburu|gamburu)\b.{0,80}\b(?:vishleshan|vishleshana|analysis|prashna)\w*/u.test(text);
  const useDeep = thinking === 'deep-thinking' || (thinking === 'auto' && deep);
  return { tier: useDeep ? 'deep' : 'flash', rigorous: useDeep && rigorous };
}

/** Do not silently send ordinary requests to expensive/deprecated configured ids. */
export function geminiFlashModel(configured) {
  const model = typeof configured === 'string' ? configured.trim() : '';
  if (![GEMINI_FLASH_MODEL, ...GEMINI_FLASH_FALLBACKS].includes(model)) return GEMINI_FLASH_MODEL;
  return model;
}

export function selectGeminiModel(configured, route) {
  if (route.tier !== 'deep') return geminiFlashModel(configured);
  return route.rigorous ? GEMINI_RIGOROUS_MODEL : GEMINI_DEEP_MODEL;
}
