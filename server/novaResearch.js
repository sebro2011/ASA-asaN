import { createHash } from 'node:crypto';
import { createNasaSearch } from './novaNasaSearch.js';
import { sanitizeUntrusted } from './life/security.js';

const MAX_QUERY_LENGTH = 120;
const MAX_EVIDENCE = 5;
const MAX_ITEM_TEXT = 900;

function normaliseQuery(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH);
}

function safeText(value, max = MAX_ITEM_TEXT) {
  if (typeof value !== 'string') return '';
  const clean = sanitizeUntrusted(value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), { maxChars: max });
  if (clean.suspicious) return '';
  return clean.text.replace(/\[\s*source\s*\d+\s*\]/gi, '(source marker removed)').trim();
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 500) return '';
    return url.href;
  } catch {
    return '';
  }
}

function evidenceId(source, url) {
  return `research_${source}_${createHash('sha256').update(url).digest('hex').slice(0, 24)}`;
}

function mapResource(item, retrievedAt, kind) {
  const url = safeUrl(item?.url);
  const title = safeText(item?.title, 180);
  const summary = safeText(item?.summary, MAX_ITEM_TEXT);
  if (!url || !title || !summary) return null;
  const label = safeText(item?.sourceLabel || (kind === 'paper' ? 'arXiv' : 'Science news'), 80);
  const publishedAt = typeof item?.publishedAt === 'string' && Number.isFinite(Date.parse(item.publishedAt))
    ? new Date(item.publishedAt).toISOString()
    : null;
  return {
    id: evidenceId(kind === 'paper' ? 'paper' : 'news', url),
    source: 'research-live',
    title: `${title} — ${label || (kind === 'paper' ? 'arXiv' : 'Science news')}`,
    content: `${summary}${publishedAt ? ` Published ${publishedAt}.` : ''} Retrieved ${retrievedAt}. This is a source excerpt, not a comprehensive survey or live telemetry.`,
    url,
    retrievedAt,
    ...(publishedAt ? { createdAt: publishedAt } : {}),
  };
}

function selectDiverse(items, limit = MAX_EVIDENCE) {
  const unique = [];
  const seen = new Set();
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push(item);
  }
  const firstBySource = new Map();
  const rest = [];
  for (const item of unique) {
    const key = item.source === 'nasa-live' || item.source === 'nasa-science-live' ? 'nasa' : item.source;
    if (!firstBySource.has(key)) firstBySource.set(key, item);
    else rest.push(item);
  }
  return [...firstBySource.values(), ...rest].slice(0, limit);
}

/**
 * Retrieve public, query-relevant astronomy sources. Only the bounded latest
 * question is searched; conversation history and credentials are never sent to
 * source providers. Provider API keys are read by their existing server-side
 * adapters and are not included in the evidence passed to any model.
 */
export function createNovaResearch({ nasaSearch = null, resourceSearch = null } = {}) {
  const searchNasa = nasaSearch || createNasaSearch();
  const searchResources = resourceSearch || (async (query) => {
    // Lazy import keeps the chat module usable in unit tests and non-research
    // deployments without eagerly loading the Express news router.
    const { searchNovaEvidence } = await import('./spaceNews.ts');
    return searchNovaEvidence(query, 3);
  });

  return async function research(query, signal = null) {
    const q = normaliseQuery(query);
    if (!q) return { status: 'empty', evidence: [], sources: [] };
    if (signal?.aborted) return { status: 'cancelled', evidence: [], sources: [] };

    const [nasaResult, resourceResult] = await Promise.allSettled([
      searchNasa(q, signal),
      searchResources(q, signal),
    ]);
    if (signal?.aborted) return { status: 'cancelled', evidence: [], sources: [] };

    const nasa = nasaResult.status === 'fulfilled' ? nasaResult.value : { status: 'unavailable', evidence: [] };
    const resources = resourceResult.status === 'fulfilled' ? resourceResult.value : { items: [], papers: [] };
    const retrievedAt = typeof resources?.retrievedAt === 'string' && Number.isFinite(Date.parse(resources.retrievedAt))
      ? new Date(resources.retrievedAt).toISOString()
      : new Date().toISOString();
    const mapped = [
      ...(Array.isArray(nasa?.evidence) ? nasa.evidence.slice(0, 3) : []),
      ...(Array.isArray(resources?.items) ? resources.items.slice(0, 3).map((item) => mapResource(item, retrievedAt, 'news')).filter(Boolean) : []),
      ...(Array.isArray(resources?.papers) ? resources.papers.slice(0, 2).map((item) => mapResource(item, retrievedAt, 'paper')).filter(Boolean) : []),
    ];
    const evidence = selectDiverse(mapped);
    const sources = [...new Set(evidence.map((item) => item.source === 'research-live' ? 'space-science' : item.source))];
    return {
      status: evidence.length ? (resources?.cached === true ? 'cached' : 'fresh') : (nasa?.status === 'empty' ? 'empty' : 'unavailable'),
      retrievedAt,
      evidence,
      sources,
      nasaStatus: typeof nasa?.status === 'string' ? nasa.status : 'unavailable',
      newsCount: Array.isArray(resources?.items) ? resources.items.length : 0,
      papersCount: Array.isArray(resources?.papers) ? resources.papers.length : 0,
    };
  };
}

export const normaliseNovaResearchQuery = normaliseQuery;
