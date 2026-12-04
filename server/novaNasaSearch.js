/** Optional NASA media archive and NASA Science searches for NOVA chat.
 * The query is an explicitly supplied public search term, never extracted from
 * the conversation. No credentials, chat history, or cookies are sent to NASA.
 */
import { createHash } from 'node:crypto';
import { sanitizeUntrusted } from './life/security.js';

const NASA_SEARCH_URL = 'https://images-api.nasa.gov/search';
const FRESH_MS = 5 * 60_000;
const STALE_MS = 24 * 60 * 60_000;
const MAX_CACHE = 100;
const MAX_RESPONSE_BYTES = 512 * 1024;

function cleanText(value, length) {
  if (typeof value !== 'string') return '';
  const plain = value.replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const result = sanitizeUntrusted(plain, { maxChars: length });
  return result.suspicious ? '' : result.text.replace(/\[\s*source\s*\d+\s*\]/gi, '(source marker removed)').trim();
}

function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function normalise(payload, retrievedAt) {
  const items = payload?.collection?.items;
  if (!Array.isArray(items) || items.length > 25) throw new Error('INVALID_SHAPE');
  const rows = [];
  const seen = new Set();
  for (const item of items) {
    const entry = Array.isArray(item?.data) ? item.data[0] : null;
    const id = typeof entry?.nasa_id === 'string' ? entry.nasa_id.trim() : '';
    const title = cleanText(entry?.title, 160);
    const description = cleanText(entry?.description, 900);
    const mediaType = ['image', 'video', 'audio'].includes(entry?.media_type) ? entry.media_type : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(id) || !title || !description || !mediaType || seen.has(id)) continue;
    seen.add(id);
    const createdAt = isoDate(entry?.date_created);
    rows.push({
      id: `nasa_media_${createHash('sha256').update(id).digest('hex').slice(0, 24)}`,
      source: 'nasa-live',
      title,
      content: `NASA ${mediaType} archive record. ${description}${createdAt ? ` Media created ${createdAt}.` : ''} Retrieved from NASA ${retrievedAt}. This is archive metadata, not live telemetry.`,
      url: `https://images.nasa.gov/details/${encodeURIComponent(id)}`,
      createdAt,
      retrievedAt,
      stale: false,
    });
    if (rows.length >= 3) break;
  }
  return rows;
}

async function readJsonBounded(response) {
  if (!response.body?.getReader) throw new Error('NO_BODY');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) throw new Error('TOO_LARGE');
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
}

const SCIENCE_TYPES = { post: 'posts', page: 'pages', topic: 'topic', mission: 'mission', resource: 'resource', feature: 'feature' };

function scienceUrl(value) {
  if (typeof value !== 'string' || value.length > 500 || /[\s()<>\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.origin !== 'https://science.nasa.gov' || url.username || url.password || url.search || url.hash || !/^\/[A-Za-z0-9/_%-]+\/?$/.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}

async function searchScience(q, fetchJson, retrievedAt) {
  const search = new URL('https://science.nasa.gov/wp-json/wp/v2/search');
  search.searchParams.set('search', q);
  search.searchParams.set('per_page', '5');
  const matches = await fetchJson(search.toString());
  if (!Array.isArray(matches) || matches.length > 10) throw new Error('INVALID_SCIENCE_SHAPE');
  const eligible = matches.filter((item) => Number.isSafeInteger(item?.id) && item.id > 0 && Object.hasOwn(SCIENCE_TYPES, item.subtype) && scienceUrl(item.url)).slice(0, 3);
  if (matches.length && !eligible.length) throw new Error('NO_VALID_SCIENCE_RECORDS');
  const details = await Promise.allSettled(eligible.map((item) => {
    // Build the endpoint ourselves; never follow _links supplied by the search.
    const endpoint = new URL(`https://science.nasa.gov/wp-json/wp/v2/${SCIENCE_TYPES[item.subtype]}/${item.id}`);
    endpoint.searchParams.set('_fields', 'title,date_gmt,link,excerpt');
    return fetchJson(endpoint.toString());
  }));
  const rows = details.flatMap((result, index) => {
    if (result.status !== 'fulfilled') return [];
    const item = result.value;
    const url = scienceUrl(item?.link);
    const title = cleanText(item?.title?.rendered, 160);
    const description = cleanText(item?.excerpt?.rendered, 900);
    const date = typeof item?.date_gmt === 'string' ? isoDate(/Z$/.test(item.date_gmt) ? item.date_gmt : `${item.date_gmt}Z`) : null;
    if (!url || url !== scienceUrl(eligible[index].url) || !title || !description) return [];
    return [{ id: `nasa_science_${eligible[index].id}`, source: 'nasa-science-live', title, url, createdAt: date, retrievedAt, stale: false,
      content: `NASA Science article excerpt. ${description}${date ? ` Published ${date}.` : ''} Retrieved from NASA ${retrievedAt}. Search results may be old and are not live telemetry.` }];
  });
  if (eligible.length && !rows.length) throw new Error('NO_SCIENCE_DETAILS');
  return rows.slice(0, 2);
}

function createSearch({ fetchImpl, now, timeoutMs, kind }) {
  // Cache keys are hashes; the explicit query and chat are not stored.
  const cache = new Map();
  return async function search(query, signal = null) {
    const q = typeof query === 'string' ? query.trim() : '';
    if (!q || q.length > 120 || /[\u0000-\u001f\u007f]/.test(q)) return { status: 'unavailable', evidence: [] };
    const key = createHash('sha256').update(q.toLowerCase()).digest('hex');
    const hit = cache.get(key);
    const age = hit ? now() - Date.parse(hit.retrievedAt) : Infinity;
    if (hit && age >= 0 && age < FRESH_MS) return { status: hit.evidence.length ? 'cached' : 'empty', retrievedAt: hit.retrievedAt, evidence: hit.evidence };
    const controller = new AbortController();
    let rejectAbort;
    const cancelled = new Promise((_, reject) => { rejectAbort = reject; });
    const abort = () => { controller.abort(); rejectAbort(new Error('ABORTED')); };
    if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
    let timer;
    try {
      if (controller.signal.aborted) { await cancelled; }
      const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('TIMEOUT')); }, Math.max(1, timeoutMs)); });
      const fetchJson = async (url) => {
        const response = await fetchImpl(url, { method: 'GET', redirect: 'manual', headers: { accept: 'application/json' }, signal: controller.signal });
        if (!response.ok) throw new Error('UPSTREAM_ERROR');
        return readJsonBounded(response);
      };
      const work = (async () => {
        if (kind === 'science') {
          const rows = await searchScience(q, fetchJson, new Date(now()).toISOString());
          return rows;
        }
        const url = new URL(NASA_SEARCH_URL);
        url.searchParams.set('q', q);
        url.searchParams.set('page_size', '8');
        const payload = await fetchJson(url.toString());
        const rows = normalise(payload, new Date(now()).toISOString());
        if (!rows.length && payload.collection.items.length) throw new Error('NO_VALID_RECORDS');
        return rows;
      })();
      const rows = await Promise.race([work, deadline, cancelled]);
      const retrievedAt = new Date(now()).toISOString();
      const evidence = rows.map((item) => ({ ...item, retrievedAt, content: item.content.replace(/Retrieved from NASA [^ ]+\./, `Retrieved from NASA ${retrievedAt}.`) }));
      if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
      cache.set(key, { retrievedAt, evidence });
      return { status: evidence.length ? 'fresh' : 'empty', retrievedAt, evidence };
    } catch {
      if (signal?.aborted) return { status: 'cancelled', evidence: [] };
      if (hit && hit.evidence.length && age >= 0 && age < STALE_MS) {
        return { status: 'stale', retrievedAt: hit.retrievedAt, evidence: hit.evidence.map((item) => ({ ...item, stale: true, content: `${item.content} Cached reference may be out of date; the latest search failed.` })) };
      }
      return { status: 'unavailable', evidence: [] };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  };
}

export function createNasaSearch({ fetchImpl = (...args) => globalThis.fetch(...args), now = Date.now, timeoutMs = 2500 } = {}) {
  const media = createSearch({ fetchImpl, now, timeoutMs, kind: 'media' });
  const science = createSearch({ fetchImpl, now, timeoutMs, kind: 'science' });
  return async (query, signal = null) => {
    const [archive, articles] = await Promise.all([media(query, signal), science(query, signal)]);
    if (signal?.aborted) return { status: 'cancelled', evidence: [] };
    return { ...archive, science: { status: articles.status, ...(articles.retrievedAt ? { retrievedAt: articles.retrievedAt } : {}) },
      evidence: [...articles.evidence.slice(0, 2), ...archive.evidence.slice(0, 3 - Math.min(2, articles.evidence.length))] };
  };
}
