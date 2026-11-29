'use client';

/**
 * useApiResource — a tiny request state machine used by the redesigned pages.
 *
 * Every data surface in the product needs the same four states and the same
 * honesty rules: `loading`, `ready`, `error`, and explicit freshness/offline
 * state for whether the payload is live, fresh, stale or offline. The hook also
 * guarantees cancellation on unmount and on re-fetch so a slow response can
 * never overwrite a newer one, with optional in-flight deduplication.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TRANSIENT_RETRY, withRetry } from '../lib/retry';
import { classifyFreshness, dedupeInFlight, type FreshnessStatus } from '../lib/apiResilience';

export type ResourcePhase = 'idle' | 'loading' | 'ready' | 'error';

export interface ResourceState<T> {
  data: T | null;
  phase: ResourcePhase;
  /** One readable sentence for the reader (what the tile prints). */
  error: string | null;
  /**
   * The mechanical detail behind `error` — error name, elapsed time, whether a
   * service worker handled the request. Shown as a tooltip, because a reader
   * wants "offline" while a bug report needs `TypeError: Failed to fetch`.
   */
  errorDetail: string | null;
  /** ISO timestamp of the last successful load. */
  loadedAt: string | null;
}

export interface UseApiResourceResult<T> extends ResourceState<T> {
  reload: () => void;
  setData: (value: T | null) => void;
  /** Explicit freshness status derived from `loadedAt`, `staleAfterMs`, and online status. */
  freshness: FreshnessStatus;
  /** True when the browser currently reports no network connectivity. */
  isOffline: boolean;
}

export interface UseApiResourceOptions {
  enabled?: boolean;
  /** Skip the initial automatic request. */
  manual?: boolean;
  /**
   * Extra automatic attempts after a failure (0 keeps the old one-shot behaviour).
   * Opt-in, because a resource whose failure is itself the answer — an unavailable
   * APOD day, for example — should not be requested twice.
   */
  retries?: number;
  /** Optional key to deduplicate concurrent in-flight requests across components. */
  dedupeKey?: string;
  /** Duration (ms) after which a loaded payload is classified as `stale` (default 15 min). */
  staleAfterMs?: number;
}

const DEFAULT_STALE_AFTER_MS = 15 * 60 * 1000;

function readOfflineState(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function useApiResource<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  deps: unknown[],
  options: UseApiResourceOptions = {},
): UseApiResourceResult<T> {
  const {
    enabled = true,
    manual = false,
    retries = 0,
    dedupeKey,
    staleAfterMs = DEFAULT_STALE_AFTER_MS,
  } = options;
  const [state, setState] = useState<ResourceState<T>>({
    data: null,
    phase: manual ? 'idle' : 'loading',
    error: null,
    errorDetail: null,
    loadedAt: null,
  });
  const [nonce, setNonce] = useState(0);
  const [isOffline, setIsOffline] = useState<boolean>(readOfflineState);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!enabled || manual) return undefined;
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({
      ...previous,
      phase: previous.data ? previous.phase : 'loading',
      error: null,
      errorDetail: null,
    }));

    const invoke = () => {
      if (dedupeKey) {
        const sharedController = new AbortController();
        return dedupeInFlight(dedupeKey, () => loaderRef.current(sharedController.signal), controller.signal);
      }
      return loaderRef.current(controller.signal);
    };

    const request = () =>
      retries > 0
        ? withRetry(invoke, { ...TRANSIENT_RETRY, attempts: retries + 1 }, { signal: controller.signal })
        : invoke();

    request()
      .then((value) => {
        if (!active || controller.signal.aborted) return;
        setState({
          data: value,
          phase: 'ready',
          error: null,
          errorDetail: null,
          loadedAt: new Date().toISOString(),
        });
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted || (error as Error)?.name === 'AbortError') return;
        setState((previous) => ({
          data: previous.data,
          phase: 'error',
          error: (error as Error)?.message || 'Request failed',
          errorDetail: (error as { diagnostics?: string })?.diagnostics ?? null,
          loadedAt: previous.loadedAt,
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, manual, nonce, dedupeKey, ...deps]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  const setData = useCallback((value: T | null) => {
    setState((previous) => ({
      ...previous,
      data: value,
      phase: value ? 'ready' : previous.phase,
      loadedAt: value ? new Date().toISOString() : previous.loadedAt,
    }));
  }, []);

  const freshness = useMemo<FreshnessStatus>(() => {
    if (!state.loadedAt) return isOffline ? 'offline' : 'unknown';
    const isCached = (state.data as { state?: unknown } | null)?.state === 'cached';
    return classifyFreshness(state.loadedAt, staleAfterMs, { isCached, isOffline }).status;
  }, [state.loadedAt, state.data, staleAfterMs, isOffline]);

  return { ...state, reload, setData, freshness, isOffline };
}

export default useApiResource;
