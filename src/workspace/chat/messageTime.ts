/** Format a recorded message timestamp in the reader's local time and language.
 * Missing or invalid dates are omitted instead of inventing a time. */
const formatters = new Map<string, { short: Intl.DateTimeFormat; full: Intl.DateTimeFormat }>();

export function formatMessageTime(iso: string | null | undefined, locale: string) {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;

  const format = (language: string) => {
    let pair = formatters.get(language);
    if (!pair) {
      pair = {
        short: new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' }),
        full: new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }),
      };
      formatters.set(language, pair);
    }
    return { short: pair.short.format(date), full: pair.full.format(date) };
  };
  try {
    return format(locale);
  } catch {
    return format('en');
  }
}
