import { Router } from 'express';
import { createTtlCache } from './ttlCache.ts';

export async function boundedJson(url: URL, request: typeof fetch = fetch) {
  const response = await request(url, {
    signal: AbortSignal.timeout(9000),
    redirect: 'error',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok || !response.body) throw Error('Upstream unavailable');
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 256 * 1024) throw Error('Response exceeds budget');
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function angle(x: unknown, min: number, max: number) {
  return typeof x === 'string' && /^-?\d{1,3}(?:\.\d{1,12})?$/.test(x) && +x >= min && +x <= max
    ? Number(x).toFixed(7)
    : null;
}

export function catalogUrl(query: Record<string, unknown>) {
  const gaia = query.source === 'gaia',
    name = query.name;
  const ra = angle(query.ra, 0, 360),
    dec = angle(query.dec, -90, 90);
  if (
    gaia
      ? !ra || !dec
      : query.source !== 'mast' ||
        typeof name !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9 +.\-]{0,63}$/.test(name)
  )
    return null;
  if (!gaia) {
    const url = new URL('https://mast.stsci.edu/api/v0/invoke');
    url.searchParams.set(
      'request',
      JSON.stringify({
        service: 'Mast.Name.Lookup',
        params: { input: name, format: 'json' },
        format: 'json',
      }),
    );
    return url;
  }
  const url = new URL('https://gea.esac.esa.int/tap-server/tap/sync');
  const adql =
    "SELECT TOP 30 designation,ra,dec,phot_g_mean_mag FROM gaiadr3.gaia_source WHERE 1=CONTAINS(POINT('ICRS',ra,dec),CIRCLE('ICRS'," +
    ra +
    ',' +
    dec +
    ',0.1)) ORDER BY phot_g_mean_mag ASC';
  url.search = new URLSearchParams({
    REQUEST: 'doQuery',
    LANG: 'ADQL',
    FORMAT: 'json',
    QUERY: adql,
  }).toString();
  return url;
}

export function catalogRows(value: unknown, gaia: boolean) {
  if (
    !gaia &&
    value &&
    typeof value === 'object' &&
    'resolvedCoordinate' in value &&
    Array.isArray(value.resolvedCoordinate)
  ) {
    value = {
      data: value.resolvedCoordinate.slice(0, 1).map((t) => [t.canonicalName, t.ra, t.decl, t.objectType]),
    };
  }
  if (!value || typeof value !== 'object' || !('data' in value) || !Array.isArray(value.data))
    throw Error('Invalid catalog');
  const rows = value.data.slice(0, 30).map((row: unknown) => {
    if (!Array.isArray(row)) throw Error('Invalid row');
    const [name, ra, dec, attr] = row as unknown[];
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 100 ||
      typeof ra !== 'number' ||
      typeof dec !== 'number' ||
      !(ra >= 0 && ra <= 360 && dec >= -90 && dec <= 90)
    )
      throw Error('Invalid coordinates');
    return {
      name,
      ra,
      dec,
      magnitude: gaia && typeof attr === 'number' && Number.isFinite(attr) ? attr : null,
      type: !gaia && typeof attr === 'string' ? attr.slice(0, 30) : null,
    };
  });
  return { rows, fetchedAt: new Date().toISOString() };
}

export function observatory(request: typeof fetch = fetch) {
  const router = Router();
  const cache = createTtlCache<ReturnType<typeof catalogRows>>({ ttlMs: 3600000, maxEntries: 96 });
  router.get('/catalog', async (req, res) => {
    const url = catalogUrl(req.query);
    if (!url) return res.status(400).json({ error: 'Use a catalog name or valid sky coordinates.' });
    try {
      const previous = cache.get(url.href);
      if (previous) return res.json(previous.value);
      const data = catalogRows(await boundedJson(url, request), req.query.source === 'gaia');
      cache.set(url.href, data);
      return res.json(data);
    } catch {
      return res.status(502).json({ error: 'Catalog unavailable. Try again later.' });
    }
  });
  const records = createTtlCache<{ doi: string; title: string }>({ ttlMs: 86400000, maxEntries: 96 });
  router.get('/doi', async (req, res) => {
    const doi = req.query.id;
    if (typeof doi !== 'string' || !/^10\.\d{4,9}\/[a-zA-Z0-9][a-zA-Z0-9._()/:;-]{0,149}$/.test(doi))
      return res.status(400).json({ error: 'Invalid DOI' });
    const key = doi.toLowerCase();
    const hit = records.get(key);
    if (hit) return res.json(hit.value);
    try {
      const raw = await boundedJson(
        new URL('https://api.crossref.org/works/' + encodeURIComponent(key)),
        request,
      );
      const record = (raw as { message?: { DOI?: string; title?: string[] } })?.message;
      const title = record?.title?.[0];
      if (
        record?.DOI?.toLowerCase() !== key ||
        !Array.isArray(record.title) ||
        typeof title !== 'string' ||
        !title.trim()
      )
        throw Error();
      const entry = { doi: key, title: title.slice(0, 400) };
      records.set(key, entry);
      return res.json(entry);
    } catch {
      return res.status(502).json({ error: 'Metadata unavailable' });
    }
  });
  return router;
}
