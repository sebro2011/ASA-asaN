/**
 * Space news + astronomy papers.
 *
 * Four news providers (only the free one needs no key) and arXiv astro-ph are
 * aggregated into one honest feed:
 *
 *   provider     key                     what it adds
 *   spaceflight  —                       free, spaceflight/space-science news
 *   gnews        GNEWS_API_KEY           broad news search
 *   newsapi      NEWSAPI_KEY             broad news search
 *   guardian     GUARDIAN_NEWS_API_KEY   Guardian science desk
 *   arxiv        —                       new astro-ph preprints (papers route)
 *
 * Rules this module keeps:
 *   - a provider without a key is reported as `unconfigured`, never called and
 *     never faked;
 *   - a provider that fails is reported as `error` while the others still
 *     return, and if every attempted provider fails the route answers 502;
 *   - no API key ever appears in a response body, only whether one is set;
 *   - every string is trimmed, HTML-stripped and length-capped before it leaves
 *     the server, so an upstream article cannot inject markup into the UI.
 */
import { createHash } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { authorizeCron } from './guardian/security';

export type NewsTopic = 'all' | 'missions' | 'universe' | 'earth';
export type NewsSourceId = 'spaceflight' | 'gnews' | 'newsapi' | 'guardian' | 'nasa' | 'esa';

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  /**
   * The story's own video, when the source published one: a YouTube watch URL
   * (normalised) or a direct video file. `null` means "this story has no
   * video" — the hub never attaches a video a source did not send.
   */
  videoUrl: string | null;
  sourceId: NewsSourceId;
  sourceLabel: string;
  publishedAt: string | null;
  kind: 'news';
}

export interface PaperItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  authors: string[];
  publishedAt: string | null;
  categories: string[];
  kind: 'paper';
}

export type SourceState = 'ok' | 'unconfigured' | 'error';

export interface NewsSourceReport {
  id: string;
  label: string;
  kind: 'news' | 'papers';
  envVar: string | null;
  /** Deprecated names that still configure this source (canonical first, alias last). */
  envAliases?: string[];
  docs: string;
  configured: boolean;
  state: SourceState;
  count: number;
}

interface NewsSource {
  id: NewsSourceId;
  label: string;
  /** The name shown to operators: the canonical one when a source has an alias. */
  envVar: string | null;
  /** Every env var that satisfies this source, canonical first. */
  envNames?: string[];
  docs: string;
  fetch: (topic: NewsTopic, query: string, limit: number) => Promise<NewsItem[]>;
}

/**
 * The Guardian **newspaper's** Open Platform key. It reads one news feed and
 * authenticates nothing else.
 *
 * It is not the COSMORA API Guardian's credential, and it never authorises a
 * `/api/guardian/*` route — that is `GUARDIAN_ADMIN_TOKEN` only (audit m5: the
 * two names collide, the two purposes do not). `GUARDIAN_NEWS_API_KEY` is the
 * canonical name; `GUARDIAN_API_KEY` is kept as a deprecated alias because a
 * deployed project already sets it, and a rename should never force a key
 * rotation. When both are present the canonical one wins.
 */
export const GUARDIAN_NEWS_KEY_ENV = 'GUARDIAN_NEWS_API_KEY';
export const GUARDIAN_NEWS_KEY_LEGACY_ENV = 'GUARDIAN_API_KEY';

/**
 * One record per provider, listing only the fields this module reads. Every
 * field is optional and every value is re-checked (`httpUrl`, `capped`,
 * `isoDate` all take unvalidated input), so a provider changing its payload
 * degrades to a dropped article rather than a malformed one.
 */
interface SpaceflightArticleResponse {
  results?: { url?: string; title?: string; summary?: string; image_url?: string; video_url?: string; news_site?: string; published_at?: string }[];
}
interface GNewsArticleResponse {
  articles?: { url?: string; title?: string; description?: string; image?: string; publishedAt?: string; source?: { name?: string } }[];
}
interface NewsApiArticleResponse {
  articles?: { url?: string; title?: string; description?: string; urlToImage?: string; publishedAt?: string; source?: { name?: string } }[];
}
interface GuardianArticleResponse {
  response?: {
    results?: { webUrl?: string; webTitle?: string; sectionName?: string; webPublicationDate?: string; fields?: { trailText?: string; thumbnail?: string } }[];
  };
}

export const NEWS_API_VERSION = 1;

const TOPICS: Record<NewsTopic, string> = {
  all: 'astronomy telescope space science',
  missions: 'NASA mission spacecraft launch',
  universe: 'astrophysics black hole exoplanet galaxy',
  earth: 'Earth observation climate satellite NASA',
};

const MAX_LIMIT = 30;
const DEFAULT_LIMIT = 12;
const UPSTREAM_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 10 * 60_000;
const PAPERS_TTL_MS = 30 * 60_000;
const MAX_CACHE_ENTRIES = 60;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 30;

export const ARXIV_DOCS = 'https://info.arxiv.org/help/api/index.html';

function key(name: string): string {
  return (process.env[name] || '').trim();
}

function capped(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#8217': '’', '#8216': '‘',
  '#8220': '“', '#8221': '”', '#8211': '–', '#8212': '—', '#8230': '…',
};

export function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&([a-zA-Z#0-9]+);/g, (match, name: string) => ENTITIES[name] ?? match)
    .replace(/\s+/g, ' ')
    .trim();
}

function httpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function isoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function articleId(sourceId: NewsSourceId, url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i += 1) hash = (hash * 31 + url.charCodeAt(i)) >>> 0;
  return `${sourceId}-${hash.toString(36)}`;
}

async function getText(url: string, headers: Record<string, string> = {}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers: { Accept: '*/*', ...headers }, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The single boundary where upstream JSON becomes a typed shape. The cast is a
 * description of what the caller validates below, not a guarantee: a provider
 * is free to answer with anything, and `Array.isArray` plus the field helpers
 * decide what survives.
 */
async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const text = await getText(url, headers);
  return JSON.parse(text) as T;
}

/* ------------------------------------------------------------- providers */

async function fetchSpaceflight(topic: NewsTopic, query: string, limit: number): Promise<NewsItem[]> {
  const search = new URLSearchParams({ limit: String(limit), ordering: '-published_at' });
  const term = query || TOPICS[topic];
  if (term) search.set('search', term);
  const data = await getJson<SpaceflightArticleResponse>(`https://api.spaceflightnewsapi.net/v4/articles/?${search.toString()}`);
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.flatMap((entry): NewsItem[] => {
    const url = httpUrl(entry?.url);
    const title = capped(stripHtml(entry?.title ?? ''), 300);
    if (!url || !title) return [];
    return [{
      id: articleId('spaceflight', url),
      title,
      summary: capped(stripHtml(entry?.summary ?? ''), 600),
      url,
      imageUrl: httpUrl(entry?.image_url),
      videoUrl: httpUrl(entry?.video_url),
      sourceId: 'spaceflight',
      sourceLabel: capped(stripHtml(entry?.news_site ?? ''), 80) || 'Spaceflight News',
      publishedAt: isoDate(entry?.published_at),
      kind: 'news',
    }];
  });
}

async function fetchGNews(topic: NewsTopic, query: string, limit: number): Promise<NewsItem[]> {
  const token = key('GNEWS_API_KEY');
  if (!token) return [];
  const search = new URLSearchParams({
    q: query || TOPICS[topic],
    lang: 'en',
    max: String(limit),
    apikey: token,
  });
  const data = await getJson<GNewsArticleResponse>(`https://gnews.io/api/v4/search?${search.toString()}`);
  const articles = Array.isArray(data?.articles) ? data.articles : [];
  return articles.flatMap((entry): NewsItem[] => {
    const url = httpUrl(entry?.url);
    const title = capped(stripHtml(entry?.title ?? ''), 300);
    if (!url || !title) return [];
    return [{
      id: articleId('gnews', url),
      title,
      summary: capped(stripHtml(entry?.description ?? ''), 600),
      url,
      imageUrl: httpUrl(entry?.image),
      // No JSON news provider in this set publishes a per-article video, so the
      // field stays null rather than being guessed from the article page.
      videoUrl: null,
      sourceId: 'gnews',
      sourceLabel: capped(stripHtml(entry?.source?.name ?? ''), 80) || 'GNews',
      publishedAt: isoDate(entry?.publishedAt),
      kind: 'news',
    }];
  });
}

async function fetchNewsApi(topic: NewsTopic, query: string, limit: number): Promise<NewsItem[]> {
  const token = key('NEWSAPI_KEY');
  if (!token) return [];
  const search = new URLSearchParams({
    q: query || TOPICS[topic],
    language: 'en',
    sortBy: 'publishedAt',
    pageSize: String(limit),
  });
  // The key travels in a header so it cannot end up in an upstream URL log.
  const data = await getJson<NewsApiArticleResponse>(`https://newsapi.org/v2/everything?${search.toString()}`, {
    'X-Api-Key': token,
  });
  const articles = Array.isArray(data?.articles) ? data.articles : [];
  return articles.flatMap((entry): NewsItem[] => {
    const url = httpUrl(entry?.url);
    const title = capped(stripHtml(entry?.title ?? ''), 300);
    if (!url || !title) return [];
    return [{
      id: articleId('newsapi', url),
      title,
      summary: capped(stripHtml(entry?.description ?? ''), 600),
      url,
      imageUrl: httpUrl(entry?.urlToImage),
      // No JSON news provider in this set publishes a per-article video, so the
      // field stays null rather than being guessed from the article page.
      videoUrl: null,
      sourceId: 'newsapi',
      sourceLabel: capped(stripHtml(entry?.source?.name ?? ''), 80) || 'NewsAPI',
      publishedAt: isoDate(entry?.publishedAt),
      kind: 'news',
    }];
  });
}

async function fetchGuardian(topic: NewsTopic, query: string, limit: number): Promise<NewsItem[]> {
  const token = key(GUARDIAN_NEWS_KEY_ENV) || key(GUARDIAN_NEWS_KEY_LEGACY_ENV);
  if (!token) return [];
  const search = new URLSearchParams({
    q: query || TOPICS[topic],
    section: 'science',
    'show-fields': 'trailText,thumbnail',
    'page-size': String(limit),
    'order-by': 'newest',
    'api-key': token,
  });
  const data = await getJson<GuardianArticleResponse>(`https://content.guardianapis.com/search?${search.toString()}`);
  const results = Array.isArray(data?.response?.results) ? data.response.results : [];
  return results.flatMap((entry): NewsItem[] => {
    const url = httpUrl(entry?.webUrl);
    const title = capped(stripHtml(entry?.webTitle ?? ''), 300);
    if (!url || !title) return [];
    return [{
      id: articleId('guardian', url),
      title,
      summary: capped(stripHtml(entry?.fields?.trailText ?? ''), 600),
      url,
      imageUrl: httpUrl(entry?.fields?.thumbnail),
      // No JSON news provider in this set publishes a per-article video, so the
      // field stays null rather than being guessed from the article page.
      videoUrl: null,
      sourceId: 'guardian',
      sourceLabel: capped(stripHtml(entry?.sectionName ?? ''), 80) || 'The Guardian',
      publishedAt: isoDate(entry?.webPublicationDate),
      kind: 'news',
    }];
  });
}

/* Keyless RSS feeds from the agencies themselves. Read-only; no key needed. */
/*
 * Each feed lists its URLs in preference order; the first one that answers with
 * items wins. ESA's bare `Our_Activities` root stopped answering in production
 * (state `error`), so ESA now falls back to the live sub-feeds. The topic filter
 * in fetchRss still narrows what reaches the reader.
 */
const RSS_FEEDS = [
  { id: 'nasa' as const, label: 'NASA', urls: ['https://www.nasa.gov/feed/'], docs: 'https://www.nasa.gov/rss-feeds/' },
  {
    id: 'esa' as const,
    label: 'ESA',
    urls: [
      'https://www.esa.int/rssfeed/TopNews',
      'https://www.esa.int/rssfeed/Our_Activities/Space_Science',
    ],
    docs: 'https://www.esa.int/Public_Affairs/RSS_feeds',
  },
];

/** Agencies can reject the default fetch user agent; identify the reader politely. */
const RSS_HEADERS = { Accept: 'application/rss+xml, application/xml;q=0.9', 'User-Agent': 'NOVA-workspace/1.0 (astronomy reader)' };

const NEWS_SOURCES: NewsSource[] = [
  {
    id: 'spaceflight',
    label: 'Spaceflight News',
    envVar: null,
    docs: 'https://api.spaceflightnewsapi.net/v4/docs/',
    fetch: fetchSpaceflight,
  },
  {
    id: 'gnews',
    label: 'GNews',
    envVar: 'GNEWS_API_KEY',
    docs: 'https://gnews.io/docs/v4',
    fetch: fetchGNews,
  },
  {
    id: 'newsapi',
    label: 'NewsAPI',
    envVar: 'NEWSAPI_KEY',
    docs: 'https://newsapi.org/docs/endpoints/everything',
    fetch: fetchNewsApi,
  },
  {
    id: 'guardian',
    label: 'The Guardian',
    envVar: GUARDIAN_NEWS_KEY_ENV,
    envNames: [GUARDIAN_NEWS_KEY_ENV, GUARDIAN_NEWS_KEY_LEGACY_ENV],
    docs: 'https://open-platform.theguardian.com/documentation/',
    fetch: fetchGuardian,
  },
  ...RSS_FEEDS.map((feed): NewsSource => ({
    id: feed.id,
    label: feed.label,
    envVar: null,
    docs: feed.docs,
    fetch: (topic, query, limit) => fetchRss(feed.id, feed.urls, topic, query, limit),
  })),
];

/**
 * `envNames` is the alias-aware form. A source with no env var at all is always
 * "configured" — it needs no key (Spaceflight News, arXiv).
 */
export function isConfigured(envVar: string | null, envNames?: string[]): boolean {
  if (envVar === null) return true;
  return (envNames ?? [envVar]).some((name) => Boolean(key(name)));
}

/** True when this source is read with the deprecated alias rather than the canonical name. */
export function isUsingLegacyNewsKey(sourceId: NewsSourceId): boolean {
  return sourceId === 'guardian' && !key(GUARDIAN_NEWS_KEY_ENV) && Boolean(key(GUARDIAN_NEWS_KEY_LEGACY_ENV));
}

/** Public inventory: booleans and env-var names only, never a key value. */
export function newsSourceInventory() {
  return [
    ...NEWS_SOURCES.map((source) => ({
      id: source.id,
      label: source.label,
      kind: 'news' as const,
      envVar: source.envVar,
      docs: source.docs,
      configured: isConfigured(source.envVar, source.envNames),
      // Named so an operator can migrate off the alias without a surprise.
      ...(source.envNames ? { envAliases: source.envNames.slice(1) } : {}),
    })),
    {
      id: 'arxiv',
      label: 'arXiv astro-ph',
      kind: 'papers' as const,
      envVar: null,
      docs: ARXIV_DOCS,
      configured: true,
    },
  ];
}

/* ------------------------------------------------------------------ RSS */

const RSS_ITEM_LIMIT = 60;

/** Pulls a text field out of one RSS <item>, unwrapping CDATA and entities. */
function rssField(item: string, tag: string): string {
  const match = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  if (!match) return '';
  return match[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();
}

/**
 * Every `url="…"`, `href="…"` or `src="…"` inside the tags of one kind, in
 * document order. Tags are matched on their full name so `media:content` is
 * never confused with an unrelated `<content>`.
 */
function tagUrls(xml: string, tag: string): string[] {
  const urls: string[] = [];
  for (const match of xml.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'))) {
    const value = match[0].match(/\b(?:url|href|src)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (value) urls.push(value);
  }
  return urls;
}

/**
 * Media RSS tags, split by what they declare themselves to be. An unlabelled
 * `<enclosure>` might be audio, so it is only ever a last resort.
 */
function mediaTagUrls(xml: string, tag: string): { images: string[]; videos: string[]; others: string[] } {
  const images: string[] = [];
  const videos: string[] = [];
  const others: string[] = [];
  for (const match of xml.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'))) {
    const element = match[0];
    const url = element.match(/\burl\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!url) continue;
    if (/\btype\s*=\s*["']video\//i.test(element) || /\bmedium\s*=\s*["']video["']/i.test(element)) videos.push(url);
    else if (/\btype\s*=\s*["']image\//i.test(element) || /\bmedium\s*=\s*["']image["']/i.test(element)) images.push(url);
    else others.push(url);
  }
  return { images, videos, others };
}

/**
 * The picture a feed item carries, or `null`.
 *
 * Feeds describe their photo in at least four different ways and none of them
 * is mandatory, which is why agency feeds used to reach the hub with an empty
 * image slot. Tried in order, first valid http(s) URL wins:
 *
 *   1. `<media:content>` / `<enclosure>` declared as an image
 *   2. `<media:thumbnail>` — Media RSS
 *   3. the first `<img src>` inside `<content:encoded>` or `<description>`
 *      (what WordPress-based NASA feeds actually publish)
 *   4. any remaining enclosure URL, including an unlabelled one
 *
 * `httpUrl` is the filter: `data:` payloads, relative paths, `javascript:` and
 * malformed strings are dropped, so a card can never render a broken or
 * hostile source. `null` means "this story has no photo", which the UI shows
 * as a labelled placeholder rather than an invented image.
 */
export function rssItemImage(item: string): string | null {
  const media = mediaTagUrls(item, 'media:content');
  const enclosures = mediaTagUrls(item, 'enclosure');
  const candidates = [
    ...media.images,
    ...enclosures.images,
    ...tagUrls(item, 'media:thumbnail'),
    ...[...item.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]),
    ...media.others,
    ...enclosures.others,
  ];
  for (const candidate of candidates) {
    const url = httpUrl(candidate);
    if (url) return url;
  }
  return null;
}

/** A YouTube id is exactly 11 characters of the URL-safe alphabet. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Canonical YouTube watch URL for any YouTube link shape, or `null`.
 *
 * Feeds paste videos as watch links, `youtu.be` short links, `/embed/` URLs or
 * `/shorts/` links, often inside HTML. Only an 11-character id is accepted, so
 * a channel link or a malformed URL degrades to "no video" instead of an
 * iframe pointed at something else.
 */
export function youTubeWatchUrl(value: string): string | null {
  const id = value.match(
    /(?:youtube\.com\/(?:watch\?(?:[^"'\s]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[^A-Za-z0-9_-]|$)/,
  )?.[1];
  return id && YOUTUBE_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** Direct video files, the only non-YouTube media worth embedding. */
const VIDEO_FILE = /\.(?:mp4|webm|ogv|mov)(?:[?#]|$)/i;

/**
 * The video a feed item carries, or `null`.
 *
 *  1. `<media:content>` / `<enclosure>` declared as `video/*`
 *  2. a YouTube link anywhere in the item body (the usual way agency feeds
 *     publish a video: a link inside `<content:encoded>`)
 *  3. an enclosure that is plainly a video file, even if unlabelled
 *
 * YouTube links are normalised to `https://www.youtube.com/watch?v=<id>` so the
 * client has one shape to embed. Nothing is inferred: a story without a video
 * gets `null`, and the hub shows no player for it.
 */
export function rssItemVideo(item: string): string | null {
  const media = mediaTagUrls(item, 'media:content');
  const enclosures = mediaTagUrls(item, 'enclosure');
  const candidates = [
    ...media.videos,
    ...enclosures.videos,
    ...[...item.matchAll(/https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s"'<>]+/gi)].map((match) => match[0]),
    ...media.others,
    ...enclosures.others,
  ];
  for (const candidate of candidates) {
    const youtube = youTubeWatchUrl(candidate);
    if (youtube) return youtube;
    const url = httpUrl(candidate);
    if (url && VIDEO_FILE.test(url)) return url;
  }
  return null;
}

export function parseRssFeed(xml: string, sourceId: NewsSourceId, sourceLabel: string): NewsItem[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/g) || [];
  return items.slice(0, RSS_ITEM_LIMIT).flatMap((item): NewsItem[] => {
    const title = capped(stripHtml(rssField(item, 'title')), 300);
    const url = httpUrl(stripHtml(rssField(item, 'link')));
    if (!url || !title) return [];
    const summary = capped(stripHtml(rssField(item, 'description')), 600);
    const imageUrl = rssItemImage(item);
    const videoUrl = rssItemVideo(item);
    return [{
      id: articleId(sourceId, url),
      title,
      summary,
      url,
      imageUrl,
      videoUrl,
      sourceId,
      sourceLabel,
      publishedAt: isoDate(rssField(item, 'pubDate')),
      kind: 'news',
    }];
  });
}

/** Keeps items whose title or summary mentions a topic or query word. */
function rssMatches(item: NewsItem, term: string): boolean {
  const words = term.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3);
  if (words.length === 0) return true;
  const haystack = `${item.title} ${item.summary}`.toLowerCase();
  return words.some((word) => haystack.includes(word));
}

async function fetchRss(
  sourceId: NewsSourceId,
  feedUrls: string[],
  topic: NewsTopic,
  query: string,
  limit: number,
): Promise<NewsItem[]> {
  const label = RSS_FEEDS.find((feed) => feed.id === sourceId)?.label ?? sourceId;
  const term = query || TOPICS[topic];
  let lastError: unknown = new Error(`${label}: no feed URL configured`);
  for (const feedUrl of feedUrls) {
    try {
      const xml = await getText(feedUrl, RSS_HEADERS);
      const items = parseRssFeed(xml, sourceId, label);
      if (items.length === 0) {
        lastError = new Error(`${label}: feed had no items`);
        continue;
      }
      return items.filter((item) => rssMatches(item, term)).slice(0, limit);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/* ----------------------------------------------------------------- arXiv */

export function parseArxivFeed(xml: string): PaperItem[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  return entries.flatMap((entry): PaperItem[] => {
    const rawId = capped(entry.match(/<id>([\s\S]*?)<\/id>/)?.[1] ?? '', 200);
    const title = capped(stripHtml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ''), 300);
    if (!rawId || !title) return [];
    const url = httpUrl(rawId.replace(/^http:/, 'https:'));
    if (!url) return [];
    const summary = capped(stripHtml(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? ''), 700);
    const authors = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)]
      .map((match) => capped(stripHtml(match[1]), 120))
      .filter(Boolean)
      .slice(0, 6);
    const categories = [...entry.matchAll(/<category term="([^"]{1,40})"/g)].map((match) => match[1]).slice(0, 4);
    return [{
      id: `arxiv-${url.split('/abs/')[1] || url}`.slice(0, 120),
      title,
      summary,
      url,
      authors,
      publishedAt: isoDate(entry.match(/<published>([\s\S]*?)<\/published>/)?.[1]),
      categories,
      kind: 'paper',
    }];
  });
}

/** arXiv asks for a descriptive User-Agent; without one it throttles bursts. */
export const ARXIV_HEADERS = { 'User-Agent': 'NOVA-workspace/1.0 (astronomy reader)' };

async function fetchArxiv(query: string, limit: number): Promise<PaperItem[]> {
  const search = new URLSearchParams({
    search_query: query ? `all:${query}` : 'cat:astro-ph.*',
    sortBy: 'submittedDate',
    sortOrder: 'descending',
    max_results: String(limit),
  });
  const xml = await getText(`https://export.arxiv.org/api/query?${search.toString()}`, ARXIV_HEADERS);
  return parseArxivFeed(xml);
}

/* -------------------------------------------------------------- router */

interface CacheEntry {
  expires: number;
  body: unknown;
}

function rateLimit(buckets: Map<string, { count: number; resetAt: number }>, name: string, max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Express resolves the client according to the application's trust proxy setting.
    // Never trust an arbitrary forwarding header directly.
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const bucketKey = `${name}:${ip}`;
    const now = Date.now();
    const bucket = buckets.get(bucketKey);
    if (!bucket || now >= bucket.resetAt) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        ok: false,
        code: 'rate-limited',
        message: `Too many news requests. Try again in ${retryAfter} s.`,
        retryAfter,
      });
    }
    return next();
  };
}

export function parseTopic(value: unknown): NewsTopic | null {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!raw) return 'all';
  return Object.prototype.hasOwnProperty.call(TOPICS, raw) ? (raw as NewsTopic) : null;
}

export function parseLimit(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return DEFAULT_LIMIT;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > MAX_LIMIT) return null;
  return num;
}

export function parseQuery(value: unknown): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const query = value.trim();
  if (query.length > 120) return null;
  return query;
}

export function sortAndDedupe(items: NewsItem[], limit: number): NewsItem[] {
  const seen = new Set<string>();
  const unique: NewsItem[] = [];
  for (const item of items) {
    const dedupeKey = item.url.replace(/^https?:\/\//, '').replace(/\/$/, '').toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    unique.push(item);
  }
  unique.sort((a, b) => {
    const left = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const right = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return right - left;
  });
  return unique.slice(0, limit);
}

/** Queries every configured provider in parallel and merges the answers. */
async function aggregateNews(topic: NewsTopic, query: string, limit: number): Promise<{ items: NewsItem[]; sources: NewsSourceReport[] }> {
  const attempts = NEWS_SOURCES.map(async (source) => {
      if (!isConfigured(source.envVar, source.envNames)) {
        return { source, state: 'unconfigured' as SourceState, items: [] as NewsItem[] };
      }
      try {
        const items = await source.fetch(topic, query, limit);
        return { source, state: 'ok' as SourceState, items };
      } catch {
        return { source, state: 'error' as SourceState, items: [] as NewsItem[] };
      }
    });
    const results = await Promise.all(attempts);

    const items = sortAndDedupe(results.flatMap((result) => result.items), limit);
    const sources: NewsSourceReport[] = results.map((result) => ({
      id: result.source.id,
      label: result.source.label,
      kind: 'news',
      envVar: result.source.envVar,
      ...(result.source.envNames ? { envAliases: result.source.envNames.slice(1) } : {}),
      docs: result.source.docs,
      configured: isConfigured(result.source.envVar, result.source.envNames),
      state: result.state,
      count: result.items.length,
    }));
  return { items, sources };
}

/**
 * Compact, citation-ready astronomy evidence for NOVA. Reuses the same
 * configured news providers as `/api/news` and the arXiv adapter; keys remain
 * in this server module and never enter chat prompts or browser responses.
 */
const NOVA_EVIDENCE_CACHE_TTL_MS = 3 * 60_000;
const NOVA_EVIDENCE_CACHE_MAX = 100;
const novaEvidenceCache = new Map<string, { expiresAt: number; value: { items: NewsItem[]; papers: PaperItem[]; retrievedAt: string } }>();

export async function searchNovaEvidence(query: string, limit = 3) {
  const cleanQuery = parseQuery(query);
  if (cleanQuery === null || !cleanQuery) return { items: [], papers: [], retrievedAt: new Date().toISOString(), cached: false };
  const boundedLimit = Math.max(1, Math.min(3, Number.isInteger(limit) ? limit : 3));
  const cacheKey = createHash('sha256').update(`${cleanQuery.toLowerCase()}|${boundedLimit}`).digest('hex');
  const now = Date.now();
  const hit = novaEvidenceCache.get(cacheKey);
  if (hit && hit.expiresAt > now) return { ...hit.value, cached: true };
  if (hit) novaEvidenceCache.delete(cacheKey);
  const [news, papers] = await Promise.allSettled([
    aggregateNews('all', cleanQuery, boundedLimit),
    fetchArxiv(cleanQuery, Math.min(2, boundedLimit)),
  ]);
  const value = {
    items: news.status === 'fulfilled' ? news.value.items.slice(0, boundedLimit) : [],
    papers: papers.status === 'fulfilled' ? papers.value.slice(0, 2) : [],
    retrievedAt: new Date().toISOString(),
  };
  if (novaEvidenceCache.size >= NOVA_EVIDENCE_CACHE_MAX) novaEvidenceCache.delete(novaEvidenceCache.keys().next().value!);
  novaEvidenceCache.set(cacheKey, { expiresAt: now + NOVA_EVIDENCE_CACHE_TTL_MS, value });
  return { ...value, cached: false };
}

/* ------------------------------------------------------- daily snapshots */

const SNAPSHOT_LIMIT = MAX_LIMIT;
const SNAPSHOT_RETENTION_DAYS = 14;
const NEWS_TOPICS = Object.keys(TOPICS) as NewsTopic[];

function snapshotStore(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return url && key ? { url, key } : null;
}

async function storeFetch(path: string, init: RequestInit = {}): Promise<globalThis.Response> {
  const store = snapshotStore();
  if (!store) throw new Error('snapshot store is not configured');
  return fetch(`${store.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: store.key,
      Authorization: `Bearer ${store.key}`,
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
}

interface NewsSnapshot {
  items: NewsItem[];
  sources: NewsSourceReport[];
  fetchedAt: string;
}

async function readLatestSnapshot(topic: NewsTopic): Promise<NewsSnapshot | null> {
  if (!snapshotStore()) return null;
  try {
    const response = await storeFetch(
      `news_snapshots?select=items,sources,fetched_at&topic=eq.${topic}&order=fetched_at.desc&limit=1`,
    );
    if (!response.ok) return null;
    const rows = (await response.json()) as { items: NewsItem[]; sources: NewsSourceReport[]; fetched_at: string }[];
    const row = rows[0];
    if (!row || !Array.isArray(row.items)) return null;
    return { items: row.items, sources: row.sources ?? [], fetchedAt: row.fetched_at };
  } catch {
    return null;
  }
}

async function writeSnapshot(topic: NewsTopic, items: NewsItem[], sources: NewsSourceReport[]): Promise<boolean> {
  try {
    const response = await storeFetch('news_snapshots', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ topic, items, sources }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function pruneSnapshots(now: number): Promise<void> {
  const cutoff = new Date(now - SNAPSHOT_RETENTION_DAYS * 86_400_000).toISOString();
  try {
    await storeFetch(`news_snapshots?fetched_at=lt.${encodeURIComponent(cutoff)}`, { method: 'DELETE' });
  } catch {
    // Retention is best-effort; a failed prune never blocks a refresh.
  }
}

export function createSpaceNewsRouter() {
  const router = Router();
  const cache = new Map<string, CacheEntry>();
  // State is isolated per router and process, not shared across server instances.
  const buckets = new Map<string, { count: number; resetAt: number }>();

  const readCache = (cacheKey: string, now: number): unknown | null => {
    const entry = cache.get(cacheKey);
    if (!entry) return null;
    if (entry.expires <= now) {
      cache.delete(cacheKey);
      return null;
    }
    return entry.body;
  };

  const writeCache = (cacheKey: string, body: unknown, ttl: number, now: number) => {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(cacheKey, { expires: now + ttl, body });
  };

  router.get('/sources', (_req, res) => {
    res.json({ ok: true, version: NEWS_API_VERSION, sources: newsSourceInventory() });
  });

  /** Daily job (Vercel cron): fetch each topic and store a snapshot for the fallback. */
  router.get('/refresh', async (req, res) => {
    const auth = authorizeCron(req.headers, process.env);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, code: auth.code, message: auth.message });
    }
    if (!snapshotStore()) {
      return res.status(503).json({
        ok: false,
        code: 'SNAPSHOT_STORE_MISSING',
        message: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to store news snapshots.',
      });
    }
    const now = Date.now();
    const refreshed: { topic: NewsTopic; items: number; stored: boolean }[] = [];
    for (const topic of NEWS_TOPICS) {
      const { items, sources } = await aggregateNews(topic, '', SNAPSHOT_LIMIT);
      const stored = items.length > 0 && (await writeSnapshot(topic, items, sources));
      refreshed.push({ topic, items: items.length, stored });
    }
    await pruneSnapshots(now);
    const ok = refreshed.every((entry) => entry.stored);
    return res.status(ok ? 200 : 502).json({ ok, refreshed, generatedAt: new Date(now).toISOString() });
  });

  router.get('/', rateLimit(buckets, 'news', RATE_MAX, RATE_WINDOW_MS), async (req, res) => {
    const topic = parseTopic(req.query.topic);
    if (!topic) {
      return res.status(400).json({
        ok: false,
        code: 'invalid-topic',
        message: 'topic must be one of: all, missions, universe, earth.',
      });
    }
    const limit = parseLimit(req.query.limit);
    if (limit === null) {
      return res.status(400).json({
        ok: false,
        code: 'invalid-limit',
        message: `limit must be an integer between 1 and ${MAX_LIMIT}.`,
      });
    }
    const query = parseQuery(req.query.q);
    if (query === null) {
      return res.status(400).json({ ok: false, code: 'invalid-query', message: 'q must be at most 120 characters.' });
    }

    const now = Date.now();
    const cacheKey = `news:${topic}:${limit}:${query}`;
    const cached = readCache(cacheKey, now);
    if (cached) return res.json({ ...(cached as object), cached: true });

    const { items, sources } = await aggregateNews(topic, query, limit);

    const attempted = sources.filter((source) => source.configured);
    if (items.length === 0 && attempted.length > 0 && attempted.every((source) => source.state === 'error')) {
      const snapshot = query === '' ? await readLatestSnapshot(topic) : null;
      if (snapshot && snapshot.items.length > 0) {
        return res.json({
          ok: true,
          version: NEWS_API_VERSION,
          topic,
          items: snapshot.items.slice(0, limit),
          sources: snapshot.sources,
          snapshot: { fetchedAt: snapshot.fetchedAt },
          generatedAt: new Date(now).toISOString(),
          cached: false,
        });
      }
      return res.status(502).json({
        ok: false,
        code: 'upstream',
        message: 'Every configured news provider failed. Nothing is shown rather than something invented.',
        sources,
      });
    }

    const body = {
      ok: true,
      version: NEWS_API_VERSION,
      topic,
      items,
      sources,
      generatedAt: new Date(now).toISOString(),
    };
    writeCache(cacheKey, body, CACHE_TTL_MS, now);
    return res.json(body);
  });

  router.get('/papers', rateLimit(buckets, 'papers', RATE_MAX, RATE_WINDOW_MS), async (req, res) => {
    const limit = parseLimit(req.query.limit);
    if (limit === null) {
      return res.status(400).json({
        ok: false,
        code: 'invalid-limit',
        message: `limit must be an integer between 1 and ${MAX_LIMIT}.`,
      });
    }
    const query = parseQuery(req.query.q);
    if (query === null) {
      return res.status(400).json({ ok: false, code: 'invalid-query', message: 'q must be at most 120 characters.' });
    }

    const now = Date.now();
    const cacheKey = `papers:${limit}:${query}`;
    const cached = readCache(cacheKey, now);
    if (cached) return res.json({ ...(cached as object), cached: true });

    try {
      const items = (await fetchArxiv(query, limit)).slice(0, limit);
      const body = {
        ok: true,
        version: NEWS_API_VERSION,
        source: 'arxiv',
        docs: ARXIV_DOCS,
        items,
        generatedAt: new Date(now).toISOString(),
      };
      writeCache(cacheKey, body, PAPERS_TTL_MS, now);
      return res.json(body);
    } catch {
      return res.status(502).json({
        ok: false,
        code: 'upstream',
        message: 'arXiv did not answer. No papers are shown rather than something invented.',
      });
    }
  });

  return router;
}

export const spaceNewsRouter = createSpaceNewsRouter();
