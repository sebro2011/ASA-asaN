/**
 * lazyWithRetry — retryable lazy() wrapper for Vite chunk loading.
 *
 * Root cause (err-mx1zrirr-03014b):
 *   1. Vite dev optimizer returned `504 Outdated Optimize Dep` for an
 *      un-prebundled lazy route (ExploreAppRoute / OrbitalEarth / Space3D etc.)
 *      while `server.hmr: false` suppressed auto-reload.
 *   2. Plain `React.lazy(factory)` caches a rejected promise forever
 *      (`_payload._status = Rejected`). Clicking "Try again" in
 *      `SurfaceErrorFallback` → `ErrorBoundary.handleRetry()` cleared `failed`
 *      but the same rejected promise re-threw immediately.
 *   3. `VitePWA devOptions.enabled: true` installed `/dev-sw.js?dev-sw` that
 *      precached a stale index.html across restarts.
 *
 * This wrapper:
 *   - Retries transient chunk failures (Failed to fetch dynamically imported
 *     module / Loading chunk / 504 / Outdated Optimize Dep) with exponential
 *     backoff, up to `retries` attempts.
 *   - Re-creates the inner `React.lazy` on demand when the ErrorBoundary
 *     retries. It listens for `asa:retry-lazy` (dispatched by ErrorBoundary)
 *     and for Vite's `vite:preloadError` event, bumping an internal token so
 *     the next render creates a fresh import promise.
 *   - Handles `vite:preloadError` globally (hash mismatch after deploy) by
 *     reloading once per session (cooperates with main.tsx guard).
 *
 * Usage: replace `lazy(() => import('./Foo'))` with
 *        `lazyWithRetry(() => import('./Foo'))`
 */
import React from 'react';

const RETRY_EVENT = 'asa:retry-lazy';

/**
 * Determines if an error looks like a transient chunk/network failure
 * that is worth retrying rather than surfacing immediately.
 */
function isTransientChunkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Loading chunk/i.test(msg) ||
    /ChunkLoadError/i.test(msg) ||
    /Outdated Optimize Dep/i.test(msg) ||
    /\b504\b/.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  );
}

export interface LazyWithRetryOptions {
  retries?: number;
  interval?: number;
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  opts: LazyWithRetryOptions = {},
): React.LazyExoticComponent<T> {
  const retries = opts.retries ?? 2;
  const interval = opts.interval ?? 900;

  const importWithRetry = (attempt: number): Promise<{ default: T }> => {
    return factory().catch((err: unknown) => {
      if (attempt < retries && isTransientChunkError(err)) {
        return new Promise<{ default: T }>((resolve, reject) => {
          const delay = interval * Math.pow(1.6, attempt);
          setTimeout(() => {
            importWithRetry(attempt + 1).then(resolve, reject);
          }, delay);
        });
      }
      throw err;
    });
  };

  // Factory that creates a fresh React.lazy each time it is called.
  const createLazy = () => React.lazy(() => importWithRetry(0));

  // Wrapper component that holds the current lazy component in state and
  // swaps it when a retry is requested. Suspense still works because the
  // inner component is a true React.lazy (throws promise).
  const Wrapper = (props: any) => {
    const [LazyComp, setLazyComp] = React.useState(() => createLazy());
    const retryTokenRef = React.useRef(0);

    React.useEffect(() => {
      const onRetry = () => {
        retryTokenRef.current += 1;
        setLazyComp(() => createLazy());
      };
      const onPreloadError = () => {
        // Vite preload error already triggers a reload guard in main.tsx;
        // also bump the lazy to give immediate retry a chance before reload.
        onRetry();
      };
      if (typeof window !== 'undefined') {
        window.addEventListener(RETRY_EVENT, onRetry);
        window.addEventListener('vite:preloadError', onPreloadError as EventListener);
        return () => {
          window.removeEventListener(RETRY_EVENT, onRetry);
          window.removeEventListener('vite:preloadError', onPreloadError as EventListener);
        };
      }
      return undefined;
    }, []);

    return React.createElement(LazyComp as any, props);
  };

  // Preserve displayName for debugging
  Wrapper.displayName = 'LazyWithRetryWrapper';

  // Cast to LazyExoticComponent so call sites can keep `const X = lazyWithRetry(...)`
  // and still satisfy existing type annotations. The wrapper itself suspends via
  // its inner lazy, so Suspense boundaries work identically.
  return Wrapper as unknown as React.LazyExoticComponent<T>;
}

export const LAZY_RETRY_EVENT = RETRY_EVENT;

/**
 * Dispatches the global retry event. Called by ErrorBoundary.handleRetry().
 */
export function dispatchLazyRetry(): void {
  if (typeof window === 'undefined') return;
  try {
    const CE: any = (window as any).CustomEvent || CustomEvent;
    window.dispatchEvent(new CE(RETRY_EVENT));
  } catch {
    // JSDOM vs Node CustomEvent mismatch or restricted context — non-fatal
    try {
      const evt: any = document.createEvent?.('CustomEvent');
      if (evt) {
        evt.initCustomEvent(RETRY_EVENT, false, false, null);
        window.dispatchEvent(evt);
      }
    } catch {
      // Final fallback: ignore
    }
  }
}
