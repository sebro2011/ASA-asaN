/** NASA and NOAA publish UTC, sometimes omitting the zone suffix. Preserve
 * explicit offsets and never let the server's local timezone shift a fix. */
export function utcFeedTime(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const value = raw.trim().replace(' ', 'T');
  const noZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/i;
  const parsed = new Date(noZone.test(value) ? value + 'Z' : value);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}
