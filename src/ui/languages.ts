import type { SupportedLanguage } from '../i18n/translations';
import type { i18n as I18n } from 'i18next';

export const LANGUAGES: Array<{ code: SupportedLanguage; native: string; english: string; script: string }> = [
  { code: 'en', native: 'English', english: 'English', script: 'EN' },
  { code: 'si', native: 'සිංහල', english: 'Sinhala', script: 'සිං' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', script: 'தமி' }
];

export function selectLanguage(i18n: I18n, code: SupportedLanguage) {
  void i18n.changeLanguage(code);
  try {
    localStorage.setItem('i18nextLng', code);
  } catch {
    // Storage can be blocked. The session still uses the selected language.
  }
}
