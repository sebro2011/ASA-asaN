/**
 * COSMORA — Authoritative PWA Update Lifecycle, Draft Protection & Offline Monitor (Phase 8B)
 *
 * Design invariants:
 *  1. NEVER calls `navigator.serviceWorker.register('/sw.js')` — VitePWA's external
 *     `/registerSW.js` is the single authoritative Service Worker registrar.
 *  2. NEVER forces a silent `window.location.reload()` mid-session. Waiting workers
 *     are surfaced through a localized, user-controlled update notification.
 *  3. Tracks active unsaved drafts across NOVA Chat, Hypothesis Forge, Earth Lab,
 *     and Workspace so users are explicitly warned before choosing to reload.
 *  4. Tracks online/offline transitions cleanly for offline/recovery UX.
 */

export interface PwaLifecycleState {
  updateAvailable: boolean;
  updateDismissed: boolean;
  isOffline: boolean;
  justReconnected: boolean;
  unsavedDraftKeys: string[];
  applyingUpdate: boolean;
}

type Listener = (state: PwaLifecycleState) => void;

const listeners = new Set<Listener>();
const activeDrafts = new Set<string>();

let waitingWorker: ServiceWorker | null = null;
let reloadApproved = false;
let attached = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

let state: PwaLifecycleState = {
  updateAvailable: false,
  updateDismissed: false,
  isOffline: typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? !navigator.onLine : false,
  justReconnected: false,
  unsavedDraftKeys: [],
  applyingUpdate: false,
};

function emit(): void {
  const snapshot: PwaLifecycleState = {
    ...state,
    unsavedDraftKeys: [...activeDrafts],
  };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // Isolate listener errors
    }
  }
}

export function getPwaLifecycleState(): PwaLifecycleState {
  return {
    ...state,
    unsavedDraftKeys: [...activeDrafts],
  };
}

export function subscribePwaLifecycle(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Mark an unsaved draft active (e.g. 'nova-chat', 'hypothesis-forge', 'earth-lab', 'workspace').
 */
export function registerUnsavedDraft(key: string): void {
  if (!key || activeDrafts.has(key)) return;
  activeDrafts.add(key);
  emit();
}

export function clearUnsavedDraft(key: string): void {
  if (!key || !activeDrafts.has(key)) return;
  activeDrafts.delete(key);
  emit();
}

export function hasUnsavedDrafts(): boolean {
  return activeDrafts.size > 0;
}

export function isUpdateReloadApproved(): boolean {
  return reloadApproved;
}

/**
 * Called when an installed waiting service worker is detected.
 * Never triggers an automatic reload or auto SKIP_WAITING.
 */
export function notifyWaitingWorker(worker: ServiceWorker | null): void {
  if (!worker) return;
  waitingWorker = worker;
  state = {
    ...state,
    updateAvailable: true,
    updateDismissed: false,
  };
  emit();
}

export function dismissPwaUpdateBanner(): void {
  if (!state.updateAvailable) return;
  state = { ...state, updateDismissed: true };
  emit();
}

export function dismissReconnectNotice(): void {
  if (!state.justReconnected) return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  state = { ...state, justReconnected: false };
  emit();
}

/**
 * Explicitly invoked ONLY when the user clicks "Reload to update".
 */
export function applyPendingPwaUpdate(): boolean {
  if (!waitingWorker) return false;
  reloadApproved = true;
  state = { ...state, applyingUpdate: true };
  emit();
  try {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    return true;
  } catch {
    reloadApproved = false;
    state = { ...state, applyingUpdate: false };
    emit();
    return false;
  }
}

/**
 * Non-interactive counterpart to applyPendingPwaUpdate, used when a lazy chunk
 * fails to load because this tab is running a stale shell after a deployment.
 * A broken destination cannot be recovered in place, so activating the waiting
 * worker is the correct recovery — and it is strictly better than guessing with
 * reload-into-the-same-old-shell. When no worker is waiting (or detection has
 * not completed yet), it looks up the registration directly instead of relying
 * on the update banner's cached reference.
 */
export async function activateWaitingWorkerForChunkFailure(): Promise<boolean> {
  if (waitingWorker) {
    return applyPendingPwaUpdate();
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const sw = navigator.serviceWorker;
    const reg = await sw.getRegistration();
    if (!reg?.waiting) return false;
    waitingWorker = reg.waiting;
    return applyPendingPwaUpdate();
  } catch {
    return false;
  }
}

export function setNetworkStatus(online: boolean): void {
  const wasOffline = state.isOffline;
  const nextOffline = !online;
  if (wasOffline === nextOffline && !state.justReconnected) return;

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const reconnected = wasOffline && online;
  state = {
    ...state,
    isOffline: nextOffline,
    justReconnected: reconnected,
  };
  emit();

  if (reconnected) {
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      state = { ...state, justReconnected: false };
      emit();
    }, 6000);
  }
}

function observeRegistration(reg: ServiceWorkerRegistration, sw: ServiceWorkerContainer): void {
  if (reg.waiting && sw.controller) {
    notifyWaitingWorker(reg.waiting);
  }
  const watchInstalling = (worker: ServiceWorker | null) => {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && sw.controller) {
        notifyWaitingWorker(worker);
      }
    });
  };
  if (reg.installing) {
    watchInstalling(reg.installing);
  }
  reg.addEventListener('updatefound', () => {
    watchInstalling(reg.installing);
  });
}

/**
 * Passively attaches to the Service Worker registered by `/registerSW.js`
 * and listens for online/offline browser events. Safe to call once on startup.
 */
export function attachPwaLifecycle(): void {
  if (attached || typeof window === 'undefined') return;
  attached = true;

  window.addEventListener('offline', () => setNetworkStatus(false));
  window.addEventListener('online', () => setNetworkStatus(true));

  if ('serviceWorker' in navigator && navigator.serviceWorker) {
    const sw = navigator.serviceWorker;
    const inspect = () => {
      sw.getRegistration()
        .then((reg) => {
          if (reg) observeRegistration(reg, sw);
        })
        .catch(() => {
          // Non-fatal in restricted or private contexts
        });
    };

    if (document.readyState === 'complete') {
      inspect();
    } else {
      window.addEventListener('load', () => {
        // Yield a tick so `/registerSW.js`'s load handler registers `/sw.js` first.
        setTimeout(inspect, 0);
      });
    }

    if (sw.ready) {
      sw.ready
        .then((reg) => {
          observeRegistration(reg, sw);
        })
        .catch(() => {
          // Non-fatal
        });
    }
  }
}

/** Test-only reset hook for deterministic unit/DOM tests. */
export function resetPwaLifecycleForTests(): void {
  activeDrafts.clear();
  waitingWorker = null;
  reloadApproved = false;
  attached = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  state = {
    updateAvailable: false,
    updateDismissed: false,
    isOffline: false,
    justReconnected: false,
    unsavedDraftKeys: [],
    applyingUpdate: false,
  };
  emit();
}
