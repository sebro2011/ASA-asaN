import { DATASETS } from './vocab';
export function sourceUrl(raw?: string | null): string | undefined {
  if (!raw) return;
  try {
    const u = new URL(raw);
    if (
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      u.port ||
      !DATASETS.some((d) =>
        [d.documentationUrl, d.endpoint].some((link) => new URL(link).hostname === u.hostname),
      )
    )
      return;
    for (const k of [...u.searchParams.keys()]) if (/key|token|secret|auth/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch {
    return;
  }
}
