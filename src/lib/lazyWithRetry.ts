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

/**
 * Props of a component type. T itself is unconstrained: a `ComponentType<any>`
 * bound would need an explicit `any`, and a `ComponentType<never>` bound makes
 * `.then((m) => ({ default: m.X }))` infer a union at every call site.
 */
type PropsOf<T> = T extends React.JSXElementConstructor<infer P> ? P : never;

export type LazyWithRetryComponent<T> = React.ExoticComponent<PropsOf<T>> & { readonly _result: T };

/** Module shape `React.lazy` receives. Internal only; the real component type is `T`. */
type LazyModule = { default: React.FC };

export function lazyWithRetry<T>(
  factory: () => Promise<{ default: T }>,
  opts: LazyWithRetryOptions = {},
): LazyWithRetryComponent<T> {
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

  // The lazy component is created once per call site, not once per Wrapper
  // instance. A Wrapper that suspends on its first mount is discarded by React
  // before it commits, so per-instance state would create a new React.lazy (and
  // a new import) on every retry, and the surface would never render.
  // `status` records the outcome of the latest import. A retry swaps the component
  // only when that import failed, so surfaces that already loaded are not remounted
  // (which would discard their state) when an unrelated error triggers a retry.
  let status: 'idle' | 'loaded' | 'failed' = 'idle';
  const createLazy = () =>
    React.lazy(() =>
      importWithRetry(0).then(
        (mod) => {
          status = 'loaded';
          return mod as unknown as LazyModule;
        },
        (err: unknown) => {
          status = 'failed';
          throw err;
        },
      ),
    );
  let current = createLazy();
  const subscribers = new Set<() => void>();

  const retry = () => {
    if (status !== 'failed') return;
    status = 'idle';
    current = createLazy();
    subscribers.forEach((notify) => notify());
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(RETRY_EVENT, retry);
    window.addEventListener('vite:preloadError', retry as EventListener);
  }

  // Wrapper renders whichever lazy component is current. It re-renders only
  // when a retry swaps the component.
  const Wrapper = (props: Record<string, unknown>) => {
    const [, forceRender] = React.useReducer((n: number) => n + 1, 0);
    React.useEffect(() => {
      subscribers.add(forceRender);
      return () => {
        subscribers.delete(forceRender);
      };
    }, []);
    return React.createElement(current as unknown as React.ComponentType<Record<string, unknown>>, props);
  };

  // Preserve displayName for debugging
  Wrapper.displayName = 'LazyWithRetryWrapper';

  // Cast to LazyExoticComponent so call sites can keep `const X = lazyWithRetry(...)`
  // and still satisfy existing type annotations. The wrapper itself suspends via
  // its inner lazy, so Suspense boundaries work identically.
  return Wrapper as unknown as LazyWithRetryComponent<T>;
}

export const LAZY_RETRY_EVENT = RETRY_EVENT;

/**
 * Dispatches the global retry event. Called by ErrorBoundary.handleRetry().
 */
export function dispatchLazyRetry(): void {
  if (typeof window === 'undefined') return;
  try {
    const CE: typeof CustomEvent = window.CustomEvent || CustomEvent;
    window.dispatchEvent(new CE(RETRY_EVENT));
  } catch {
    // JSDOM vs Node CustomEvent mismatch or restricted context — non-fatal
    try {
      const evt = document.createEvent?.('CustomEvent') as CustomEvent | undefined;
      if (evt) {
        evt.initCustomEvent(RETRY_EVENT, false, false, null);
        window.dispatchEvent(evt);
      }
    } catch {
      // Final fallback: ignore
    }
  }
}
