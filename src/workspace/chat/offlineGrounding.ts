/**
 * Phase 8E — Cached-NASA Offline Grounding with UTC Citations.
 *
 * Scans ONLY genuinely cached NASA data already stored on this device (for
 * example `earth_intel_cache_v1:*` POWER climate or GIBS metadata envelopes and
 * cached APOD/NeoWs/DONKI/ISS snapshots). Never fabricates readings, never
 * claims live telemetry, and always cites each snapshot's exact UTC retrieval
 * timestamp.
 */
import type { ChatEvidenceInput } from './chatClient';

export interface StorageReader {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
}

export interface CachedNasaRecord {
  readonly id: string;
  readonly dataset: string;
  readonly title: string;
  readonly retrievedAtUtc: string;
  readonly summary: string;
}

const EARTH_CACHE_PREFIX = 'earth_intel_cache_v1:';
const NASA_CACHE_PREFIXES = [
  EARTH_CACHE_PREFIX,
  'cosmora.nasa.cache.',
  'nasa_cache_',
];

const TOPIC_TOKENS = /[\p{L}\p{M}\p{N}]{2,}/gu;
const STOPWORDS = new Set([
  'about', 'after', 'also', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'cached',
  'can', 'data', 'do', 'for', 'from', 'have', 'how', 'in', 'into', 'is', 'it',
  'live', 'nasa', 'not', 'of', 'on', 'or', 'snapshot', 'telemetry', 'that',
  'the', 'this', 'to', 'utc', 'what', 'when', 'where', 'which', 'with', 'your',
]);

const MULTILINGUAL_BRIDGES: readonly (readonly string[])[] = [
  ['earth', 'climate', 'temperature', 'rain', 'rainfall', 'power', 'gibs', 'colombo', 'sri', 'lanka', 'පෘථිවිය', 'උෂ්ණත්වය', 'වර්ෂාපතනය', 'பூமி', 'வெப்பநிலை', 'மழை'],
  ['sun', 'solar', 'flare', 'cme', 'storm', 'geomagnetic', 'donki', 'සූර්ය', 'சூரிய'],
  ['asteroid', 'neo', 'neows', 'comet', 'impact', 'ග්‍රහක', 'சிறுகோள்'],
  ['iss', 'station', 'orbit', 'altitude', 'කක්ෂය', 'சுற்றுப்பாதை'],
  ['apod', 'astronomy', 'picture', 'nebula', 'galaxy', 'මන්දාකිණිය', 'விண்மீன்'],
  ['mars', 'rover', 'perseverance', 'curiosity', 'අඟහරු', 'செவ்வாய்'],
];

function defaultStorage(): StorageReader | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function normaliseUtcIso(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return null;
}

function sanitiseId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 96);
  return cleaned ? `nasa_${cleaned}` : 'nasa_cached';
}

function detectDatasetLabel(key: string, payload: Record<string, unknown>): string {
  const lower = key.toLowerCase();
  if (lower.includes('power') || payload.source === 'NASA POWER') return 'NASA POWER';
  if (lower.includes('gibs') || lower.includes('imagery')) return 'NASA GIBS';
  if (lower.includes('apod')) return 'NASA APOD';
  if (lower.includes('neows') || lower.includes('asteroid')) return 'NASA NeoWs';
  if (lower.includes('donki') || lower.includes('solar')) return 'NASA DONKI';
  if (lower.includes('iss')) return 'ISS Telemetry';
  if (lower.includes('mars')) return 'NASA Mars';
  return 'NASA Cached Data';
}

function extractFactSummary(dataset: string, payload: Record<string, unknown>): string | null {
  const parts: string[] = [];

  if (typeof payload.title === 'string' && payload.title.trim()) {
    parts.push(`Title: ${payload.title.trim().slice(0, 140)}`);
  }
  if (typeof payload.locationName === 'string' && payload.locationName.trim()) {
    parts.push(`Location: ${payload.locationName.trim().slice(0, 80)}`);
  } else if (typeof payload.location === 'string' && payload.location.trim()) {
    parts.push(`Location: ${payload.location.trim().slice(0, 80)}`);
  }
  if (typeof payload.date === 'string' && payload.date.trim()) {
    parts.push(`Date: ${payload.date.trim().slice(0, 32)}`);
  }
  if (typeof payload.explanation === 'string' && payload.explanation.trim()) {
    parts.push(payload.explanation.trim().slice(0, 340));
  }
  if (typeof payload.summary === 'string' && payload.summary.trim()) {
    parts.push(payload.summary.trim().slice(0, 340));
  }
  if (typeof payload.latitude === 'number' && typeof payload.longitude === 'number') {
    parts.push(`Coords: ${payload.latitude.toFixed(2)}, ${payload.longitude.toFixed(2)}`);
  }
  if (typeof payload.altitudeKm === 'number' && Number.isFinite(payload.altitudeKm)) {
    parts.push(`Altitude: ${payload.altitudeKm.toFixed(1)} km`);
  }
  if (typeof payload.velocityKmh === 'number' && Number.isFinite(payload.velocityKmh)) {
    parts.push(`Velocity: ${Math.round(payload.velocityKmh)} km/h`);
  }
  if (typeof payload.meanTempC === 'number' && Number.isFinite(payload.meanTempC)) {
    parts.push(`Mean temperature: ${payload.meanTempC.toFixed(2)} °C`);
  }
  if (typeof payload.count === 'number' && Number.isFinite(payload.count)) {
    parts.push(`Observed items: ${payload.count}`);
  }
  if (Array.isArray(payload.years) && payload.years.length > 0) {
    const first = payload.years[0];
    const last = payload.years[payload.years.length - 1];
    parts.push(`Years covered: ${String(first)}–${String(last)} (${payload.years.length} years)`);
  }

  if (parts.length === 0) return null;
  return `${dataset} cached snapshot — ${parts.join(' | ')}`.slice(0, 900);
}

/**
 * Inspect browser storage for genuine, non-expired cached NASA snapshots.
 * Ignores malformed entries, credentials, and expired cache envelopes.
 */
export function collectCachedNasaSnapshots(
  storage: StorageReader | null = defaultStorage(),
  nowMs: number = Date.now(),
): CachedNasaRecord[] {
  if (!storage) return [];
  const results: CachedNasaRecord[] = [];

  for (let i = 0; i < storage.length && results.length < 40; i += 1) {
    const key = storage.key(i);
    if (!key) continue;
    if (!NASA_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;

    let parsed: unknown;
    try {
      const raw = storage.getItem(key);
      if (!raw || raw.length > 250_000) continue;
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }

    if (!parsed || typeof parsed !== 'object') continue;
    const envelope = parsed as Record<string, unknown>;

    // Honour TTL when stored in cache envelope format.
    if (
      typeof envelope.storedAt === 'number' &&
      typeof envelope.ttlMs === 'number' &&
      nowMs - envelope.storedAt > envelope.ttlMs
    ) {
      continue;
    }

    const inner =
      envelope.value && typeof envelope.value === 'object'
        ? (envelope.value as Record<string, unknown>)
        : envelope;

    const retrievedAtUtc =
      normaliseUtcIso(inner.retrievedAt) ??
      normaliseUtcIso(inner.fetchedAt) ??
      normaliseUtcIso(envelope.storedAt) ??
      normaliseUtcIso(envelope.retrievedAt);

    if (!retrievedAtUtc) continue;

    const dataset = detectDatasetLabel(key, inner);
    const summary = extractFactSummary(dataset, inner);
    if (!summary) continue;

    const rawTitle =
      (typeof inner.title === 'string' && inner.title.trim()) ||
      (typeof inner.locationName === 'string' && `${dataset} — ${inner.locationName.trim()}`) ||
      dataset;

    results.push({
      id: sanitiseId(key),
      dataset,
      title: `${rawTitle.slice(0, 95)} (UTC ${retrievedAtUtc})`,
      retrievedAtUtc,
      summary: `${summary} [Cached UTC: ${retrievedAtUtc}; not live telemetry]`,
    });
  }

  return results.sort((a, b) => Date.parse(b.retrievedAtUtc) - Date.parse(a.retrievedAtUtc));
}

function expandTokens(text: string): Set<string> {
  const base = new Set(
    (text.normalize('NFC').toLocaleLowerCase().match(TOPIC_TOKENS) ?? []).filter(
      (word) => !STOPWORDS.has(word),
    ),
  );
  for (const bridge of MULTILINGUAL_BRIDGES) {
    if (bridge.some((term) => base.has(term))) {
      for (const term of bridge) base.add(term);
    }
  }
  return base;
}

/**
 * Retrieve cached NASA snapshots relevant to a user prompt as bounded evidence
 * with explicit UTC citation timestamps (zero fabrication).
 */
export function groundQueryWithCachedNasa(
  query: string,
  storage: StorageReader | null = defaultStorage(),
  limit = 2,
  nowMs: number = Date.now(),
): { evidence: ChatEvidenceInput[]; records: CachedNasaRecord[] } {
  const queryTerms = expandTokens(query);
  if (queryTerms.size === 0) return { evidence: [], records: [] };

  const snapshots = collectCachedNasaSnapshots(storage, nowMs);
  if (snapshots.length === 0) return { evidence: [], records: [] };

  const scored = snapshots
    .map((record) => {
      const hay = expandTokens(`${record.dataset} ${record.title} ${record.summary}`);
      let hits = 0;
      for (const token of queryTerms) {
        if (hay.has(token)) hits += 1;
      }
      return { record, score: hits };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.record.retrievedAtUtc) - Date.parse(a.record.retrievedAtUtc))
    .slice(0, Math.max(0, Math.min(limit, 3)));

  const records = scored.map((entry) => entry.record);
  const evidence: ChatEvidenceInput[] = records.map((record) => ({
    id: record.id,
    source: 'device-library',
    title: record.title.slice(0, 160),
    content: record.summary.slice(0, 1_200),
  }));

  return { evidence, records };
}

/**
 * Format explicit UTC citations for offline-grounded NASA cache snapshots.
 * Returns an empty string when no cached snapshots matched (never invents data).
 */
export function formatCachedNasaCitationBlock(
  records: readonly CachedNasaRecord[],
  heading: string,
): string {
  if (!records.length) return '';
  const lines = records.map(
    (record) => `- [${record.dataset} · cached ${record.retrievedAtUtc}] ${record.summary}`,
  );
  return `${heading}\n${lines.join('\n')}`;
}
