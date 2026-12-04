/**
 * COSMORA — Authoritative PWA Update Lifecycle, Draft Protection & Offline Monitor (Phase 8B)
 *
 * Design invariants:
 *  1. NEVER calls `navigator.serviceWorker.register('/sw.js')` — VitePWA's external
 *     `/registerSW.js` is the single authoritative Service Worker registrar.
 *  2. Waiting workers are surfaced through a localized, user-controlled update
 *     notification when unsaved drafts exist. With no drafts open, updates go
 *     live automatically (see `maybeAutoApplyPwaUpdate`): the reader asked for a
 *     hands-off build, and a reload without unsaved state loses nothing. A
 *     `nova_auto_update=off` device preference disables the automatic path.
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
let observedRegistration: ServiceWorkerRegistration | null = null;
let updateCheckTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Auto-update preference. ON by default: a new deploy should reach readers
 * without a trip to Settings. The hard rule from Phase 8B is kept — an
 * automatic activation NEVER happens while unsaved drafts exist. "Later" on
 * the banner silences the nudge only; turning this preference off is what
 * disables automatic activation entirely.
 */
export const AUTO_UPDATE_STORAGE_KEY = 'nova_auto_update';

export function isAutoUpdateEnabled(): boolean {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) return true;
    return globalThis.localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== 'off';
  } catch {
    // Storage blocked (private mode, quota): default to the hands-off behaviour.
    return true;
  }
}

export function setAutoUpdateEnabled(next: boolean): boolean {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      if (next) globalThis.localStorage.removeItem(AUTO_UPDATE_STORAGE_KEY);
      else globalThis.localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, 'off');
    }
  } catch {
    // Storage unavailable: the in-memory state still reflects this session.
  }
  if (next) {
    // Explicitly re-enabling is consent enough; apply right away if a pending
    // update meets the preconditions (no drafts, not already in flight).
    return maybeAutoApplyPwaUpdate();
  }
  return false;
}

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
  // The last draft just went away: an update detected earlier can now go live.
  if (activeDrafts.size === 0) maybeAutoApplyPwaUpdate();
}

export function hasUnsavedDrafts(): boolean {
  return activeDrafts.size > 0;
}

export function isUpdateReloadApproved(): boolean {
  return reloadApproved;
}

/**
 * Called when an installed waiting service worker is detected. With no unsaved
 * drafts open and the auto-update preference on, this activates the update
 * immediately; otherwise it only surfaces the banner.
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
  // Hands-off updates: activate right away when nothing unsaved is open.
  maybeAutoApplyPwaUpdate();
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
 * Activate the waiting worker. Callers: the manual "Reload to update" button,
 * and `maybeAutoApplyPwaUpdate` when the auto-update preconditions hold.
 */
export function applyPendingPwaUpdate(): boolean {
  if (!waitingWorker) return false;
  if (reloadApproved || state.applyingUpdate) return false; // one SKIP_WAITING per waiting worker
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
 * Activate a waiting update automatically — but only when it is boring to do:
 * the reader opted in (default), no unsaved drafts exist, and activation is
 * not already in flight. `updateDismissed` ("Later") silences the banner UI
 * only; it does not block the automatic path, otherwise one long-lived tab
 * could stay on a stale build forever. Opting out of auto-updates is what the
 * Settings toggle (`nova_auto_update=off`) is for.
 * With drafts open, nothing happens here; the banner stays tap-to-reload.
 */
export function maybeAutoApplyPwaUpdate(): boolean {
  if (!isAutoUpdateEnabled()) return false;
  if (!state.updateAvailable || state.applyingUpdate) return false;
  if (activeDrafts.size > 0) return false;
  return applyPendingPwaUpdate();
}

/**
 * Ask the browser to check for a new service worker now. Cheap no-op when the
 * app is running without an active registration.
 */
export function requestPwaUpdateCheck(): void {
  try {
    observedRegistration?.update().catch(() => {
      // A failed check is expected on flaky networks; the interval retries.
    });
  } catch {
    // Registration API unavailable: nothing to do.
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

/** Check at most every five minutes; cheap enough to catch a deploy quickly. */
const UPDATE_CHECK_INTERVAL_MS = 5 * 60_000;

function observeRegistration(reg: ServiceWorkerRegistration, sw: ServiceWorkerContainer): void {
  observedRegistration = reg;
  if (!updateCheckTimer && typeof window !== 'undefined') {
    updateCheckTimer = setInterval(() => {
      requestPwaUpdateCheck();
      // A waiting worker may have appeared without an event we observed.
      maybeAutoApplyPwaUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);
  }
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
  window.addEventListener('online', () => {
    setNetworkStatus(true);
    // A reconnect is the best moment to pick up a deploy that happened while
    // the network was down.
    requestPwaUpdateCheck();
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') requestPwaUpdateCheck();
    });
  }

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
  observedRegistration = null;
  if (updateCheckTimer) {
    clearInterval(updateCheckTimer);
    updateCheckTimer = null;
  }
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
