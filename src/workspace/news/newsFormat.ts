/**
 * Small formatting helpers shared by the news hub's collections.
 *
 * Both were inline in `NewsSurface.tsx` until the video collection needed them
 * too. Keeping one copy here avoids a lazy component importing the surface that
 * lazily imports it back.
 */

/** Fills `{{name}}` placeholders; anything not supplied is left visible. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match,
  );
}

/** Localised story date, empty when the source gave nothing parseable. */
export function formatDate(value: string | null | undefined, language: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleDateString(language, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
