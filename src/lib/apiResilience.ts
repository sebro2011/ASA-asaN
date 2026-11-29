/**
 * Shared client API resilience helpers:
 * - Safe in-flight request deduplication with per-caller AbortSignal isolation.
 * - Explicit freshness classification so cached data is never presented as live.
 */

export type FreshnessStatus = 'live' | 'fresh' | 'stale' | 'offline' | 'unknown';

export interface FreshnessInfo {
  status: FreshnessStatus;
  ageMs: number | null;
  isStale: boolean;
}

const inflightRequests = new Map<string, Promise<unknown>>();

function makeAbortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

/**
 * Deduplicate concurrent identical requests by key.
 *
 * If caller A aborts while caller B is still awaiting the same shared key,
 * caller A rejects immediately with `AbortError` while caller B continues
 * receiving the resolved payload cleanly.
 */
export function dedupeInFlight<T>(
  key: string,
  loader: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) return Promise.reject(makeAbortError());

  let shared = inflightRequests.get(key) as Promise<T> | undefined;
  if (!shared) {
    let pending: Promise<T>;
    try {
      pending = Promise.resolve(loader());
    } catch (syncError) {
      pending = Promise.reject(syncError);
    }
    shared = pending.finally(() => {
      if (inflightRequests.get(key) === shared) {
        inflightRequests.delete(key);
      }
    });
    inflightRequests.set(key, shared);
  }

  if (!signal) return shared;

  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(makeAbortError());
      return;
    }
    const onAbort = () => reject(makeAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    shared.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/** Inspect current number of active deduplicated keys (for diagnostics/tests). */
export function activeInFlightCount(): number {
  return inflightRequests.size;
}

/**
 * Honest freshness classification for API payloads.
 *
 * Cached data is NEVER reported as `live`: if `isCached` is true, it is
 * classified as `fresh` (within `maxFreshMs`) or `stale` (older than `maxFreshMs`).
 */
export function classifyFreshness(
  retrievedAt: string | null | undefined,
  maxFreshMs: number,
  options: { isCached?: boolean; isOffline?: boolean; now?: number } = {},
): FreshnessInfo {
  const { isCached = false, isOffline = false, now = Date.now() } = options;
  const parsed = retrievedAt ? Date.parse(retrievedAt) : Number.NaN;
  const ageMs = Number.isFinite(parsed) ? Math.max(0, now - parsed) : null;

  if (ageMs === null) {
    return {
      status: isOffline ? 'offline' : 'unknown',
      ageMs: null,
      isStale: isCached || isOffline,
    };
  }

  const isStale = ageMs > Math.max(0, maxFreshMs);
  if (isOffline) {
    return { status: isStale ? 'stale' : 'offline', ageMs, isStale };
  }
  if (isCached) {
    return { status: isStale ? 'stale' : 'fresh', ageMs, isStale };
  }
  return { status: isStale ? 'stale' : 'live', ageMs, isStale };
}
