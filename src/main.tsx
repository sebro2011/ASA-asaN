/**
 * Application entry point.
 *
 * Deliberately free of console/fetch monkey-patching: a host that suppresses
 * console output and rejected promises also suppresses the evidence needed to
 * diagnose a failing API. Failures are surfaced in the UI instead (see
 * `src/hooks/useApiResource.ts` and the components that consume it).
 */
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import i18n, { ensureInitialLanguage } from './i18n.ts';
import { I18nextProvider } from 'react-i18next';
import { TrilingualProvider } from './context/TrilingualProvider.jsx';
import { ThemeProvider } from './app/theme.tsx';
import { RouterProvider } from './app/router.tsx';
import { AuthProvider } from './auth/AuthProvider.tsx';
import App from './App.tsx';
import { registerDevDiagnosticsHook } from './lib/diagnostics.ts';
import { attachPwaLifecycle, isUpdateReloadApproved, activateWaitingWorkerForChunkFailure } from './lib/pwaUpdate.ts';
import './index.css';

/* ------------------------------------------------------------------ *
 * Deployment self-healing.
 *
 * Hashed JS chunks are replaced on every deployment. A tab kept open across
 * a deploy (or a service worker holding an old precache) will request a chunk
 * that no longer exists; the static host's SPA fallback answers with
 * index.html (200 + HTML), so the dynamic import rejects and a lazy
 * destination dies behind the error boundary. Two guards make this recover
 * without the user touching DevTools:
 *
 *  1. `vite:preloadError` — Vite fires it when a lazy chunk import fails;
 *     reload so the new index.html references the current hashes. If a
 *     replacement service worker is installed and waiting, it is activated
 *     first (`activateWaitingWorkerForChunkFailure`) so the reload boots the
 *     NEW shell — activating nothing would re-serve the OLD cached
 *     index.html from the still-controlling worker and the missing chunk
 *     would fail again. A session flag bounds plain reloads to one per session.
 *  2. service-worker `controllerchange` — when a freshly installed worker
 *     takes control (skipWaiting + clientsClaim), reload so the new precache
 *     manifest and the page agree on asset hashes. A worker can now take
 *     control without a user gesture: `src/lib/pwaUpdate.ts` auto-activates a
 *     waiting worker when the reader opted in (default) and has no unsaved
 *     drafts open; `isUpdateReloadApproved()` is set by that path too.
 * ------------------------------------------------------------------ */
const PRELOAD_RELOAD_FLAG = 'asa.preload-reloaded';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    // A chunk that no longer exists means this tab is running a stale shell.
    // If the freshly installed worker is waiting, activate it now: the
    // `controllerchange` listener below then reloads into the new shell with
    // current chunk hashes. Without this, the reload kept being answered by
    // the old cached index.html and the missing chunk failed again.
    const reloadOnceBounded = () => {
      try {
        if (sessionStorage.getItem(PRELOAD_RELOAD_FLAG)) return;
        sessionStorage.setItem(PRELOAD_RELOAD_FLAG, '1');
      } catch {
        // Storage unavailable (private mode): reload anyway.
      }
      window.location.reload();
    };
    activateWaitingWorkerForChunkFailure()
      .then((recoveryStarted) => {
        if (!recoveryStarted) {
          reloadOnceBounded();
          return;
        }
        // If activation never completes (worker never takes control within
        // 10 s), fall back to one bounded plain reload.
        window.setTimeout(reloadOnceBounded, 10_000);
      })
      .catch(reloadOnceBounded);
  });

  // A fully successful load means the current chunks work; clear the guard so
  // a genuinely later deployment can still trigger one recovery reload.
  window.addEventListener('load', () => {
    setTimeout(() => {
      try {
        sessionStorage.removeItem(PRELOAD_RELOAD_FLAG);
      } catch {
        // Ignore storage failures.
      }
    }, 4000);
  });

  // Dev-mode self-heal: prior previews may have installed Workbox `/dev-sw.js`
  // (when `devOptions.enabled: true`). That SW precaches a stale index.html
  // and survives Vite restarts, reproducing `504 Outdated Optimize Dep` or
  // serving old hashed chunks. In DEV, proactively unregister it and clear its
  // workbox-precache storage so the browser self-heals without manual cache
  // clearing. Production (`import.meta.env.DEV === false`) is untouched — its
  // `/sw.js` is the real offline worker.
  try {
    // @ts-ignore — Vite injects `import.meta.env.DEV` at build time
    if (import.meta.env.DEV && 'serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations?.()
        .then((regs) => {
          for (const reg of regs) {
            const url =
              (reg.active && reg.active.scriptURL) ||
              (reg.installing && reg.installing.scriptURL) ||
              (reg.waiting && reg.waiting.scriptURL) ||
              '';
            if (url.includes('dev-sw')) {
              reg.unregister().catch(() => {});
            }
          }
        })
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => {
            for (const key of keys) {
              if (key.startsWith('workbox-precache')) {
                caches.delete(key).catch(() => {});
              }
            }
          })
          .catch(() => {});
      }
    }
  } catch {
    // Non-fatal in restricted contexts
  }

  registerDevDiagnosticsHook();
  attachPwaLifecycle();

  if ('serviceWorker' in navigator) {
    // Only reload when a new worker replaces an *already controlling* worker
    // AND the user has explicitly consented via the draft-safe update banner
    // (Phase 8B). `/registerSW.js` is the single authoritative registrar for
    // `/sw.js`, so `main.tsx` never duplicates `serviceWorker.register()`.
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swRefreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swRefreshing) return;
      if (!isUpdateReloadApproved()) return;
      swRefreshing = true;
      window.location.reload();
    });
  }
}

const rootElement = document.getElementById('root')!;

function render() {
  createRoot(rootElement).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <RouterProvider>
            <AuthProvider deviceOnly>
              <TrilingualProvider>
                <App />
              </TrilingualProvider>
            </AuthProvider>
          </RouterProvider>
        </ThemeProvider>
      </I18nextProvider>
    </StrictMode>,
  );
}

// Render immediately so first paint is never blocked on a 200KB locale chunk.
// Returning si/ta readers get English for one frame then switch without flash
// (the header updates via i18next); first-time en visitors had no wait before
// and still don't. This cuts ~400-800ms off cold open on slow networks.
render();
void ensureInitialLanguage().catch(() => undefined);
