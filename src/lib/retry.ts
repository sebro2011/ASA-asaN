/**
 * Bounded retry for one-shot network reads.
 *
 * The app talks to NASA, YouTube and Vercel from a browser, over mobile links and
 * cold serverless instances. A single failed request used to be permanent: the
 * tile said UNAVAILABLE, or the gallery said "check your connection", until the
 * viewer pressed Retry themselves. One silent second attempt turns almost all of
 * those transient failures back into data, and it is bounded so a genuinely down
 * service still ends in an honest error quickly.
 *
 * Rules kept here so they cannot drift per call site:
 * - the caller's abort is never retried (the page moved on; a retry would race it)
 * - deterministic 4xx client errors (except 408/429) and offline errors are never retried
 * - attempts are counted, not timed, so the worst case is predictable
 * - waiting between attempts wakes immediately on AbortSignal cancellation
 */

export interface RetryPolicy {
  /** Total attempts, including the first one. */
  attempts: number;
  /** Wait before each retry; index 0 follows the first failure. */
  delaysMs: number[];
}

/** One extra attempt after ~0.9 s: enough for a cold start or a dropped packet. */
export const TRANSIENT_RETRY: RetryPolicy = { attempts: 2, delaysMs: [900] };

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

/**
 * Determine whether an error represents a transient condition worth retrying.
 * Caller aborts, offline states, and deterministic 4xx responses (400/401/403/404/422)
 * are never retried; 408/429, 5xx, timeouts, and transport failures remain retryable.
 */
export function isRetryable(error: unknown): boolean {
  const err = (error ?? {}) as { name?: unknown; code?: unknown; status?: unknown };
  if (err.name === 'AbortError') return false;
  if (err.code === 'offline') return false;
  if (typeof err.status === 'number') {
    if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
      return false;
    }
  }
  return true;
}

/** Bounded exponential backoff helper (1-indexed retry number). */
export function backoffDelayMs(baseMs: number, retryAttempt: number, maxMs = 10_000): number {
  const safeBase = Math.max(0, baseMs);
  const safeAttempt = Math.max(1, Math.floor(retryAttempt));
  return Math.min(maxMs, safeBase * 2 ** (safeAttempt - 1));
}

export const sleep = (ms: number, signal?: AbortSignal): Promise<void> => {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
};

export async function withRetry<T>(
  run: (attempt: number) => Promise<T>,
  policy: RetryPolicy = TRANSIENT_RETRY,
  options: { signal?: AbortSignal; wait?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const attempts = Math.max(1, Math.floor(policy.attempts));
  const wait = options.wait ?? ((ms: number) => sleep(ms, options.signal));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (options.signal?.aborted) throw abortError();
    try {
      return await run(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || options.signal?.aborted || !isRetryable(error)) throw error;
      const delay = policy.delaysMs[attempt - 1] ?? policy.delaysMs[policy.delaysMs.length - 1] ?? 0;
      if (delay > 0) await wait(delay);
    }
  }
  throw lastError;
}
