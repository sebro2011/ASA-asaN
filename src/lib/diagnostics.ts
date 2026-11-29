import { APP_VERSION, RELEASE_CHANNEL, type ReleaseChannel } from './version';
import {
  getRecentClientEvents,
  redactClientMeta,
  type ClientDiagnosticEvent,
} from './observability';

/**
 * Safe, privacy-preserving application runtime diagnostics.
 *
 * Security & privacy invariants:
 * - Never exposes environment variables, API keys, auth tokens, cookies,
 *   localStorage secrets, or user content.
 * - Inspects Cache Storage only for cache names and entry counts (never bodies).
 * - Zero external telemetry or network calls unless the caller explicitly sets
 *   `probeHealth: true` (which queries only the public, secret-free `/api/health`).
 */

export interface CacheBucketSummary {
  name: string;
  entries: number;
}

export interface ServiceWorkerDiagnostics {
  supported: boolean;
  controllerActive: boolean;
  registered: boolean;
  updateWaiting: boolean;
}

export interface WebGLDiagnosticsSummary {
  supported: boolean;
  version: 'webgl2' | 'webgl1' | 'none';
  maxTextureSize: number | null;
}

export interface HealthProbeResult {
  reachable: boolean;
  status: number | null;
  requestId: string | null;
  version: string | null;
  elapsedMs: number;
}

export interface ClientDiagnosticsSnapshot {
  capturedAt: string;
  appVersion: string;
  releaseChannel: ReleaseChannel;
  environmentMode: string;
  online: boolean | null;
  serviceWorker: ServiceWorkerDiagnostics;
  caches: CacheBucketSummary[];
  webgl: WebGLDiagnosticsSummary;
  recentEvents: ReadonlyArray<ClientDiagnosticEvent>;
  health?: HealthProbeResult;
}

function detectEnvironmentMode(): string {
  try {
    const metaEnv = (import.meta as ImportMeta & { env?: { MODE?: string; DEV?: boolean } }).env;
    if (metaEnv?.MODE) return metaEnv.MODE === 'production' ? 'production' : 'development';
    if (typeof metaEnv?.DEV === 'boolean') return metaEnv.DEV ? 'development' : 'production';
  } catch {
    // Fallback outside Vite runtime
  }
  return 'production';
}

function probeWebGLSummary(): WebGLDiagnosticsSummary {
  if (typeof document === 'undefined') {
    return { supported: false, version: 'none', maxTextureSize: null };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    if (gl2) {
      const maxTex = typeof gl2.getParameter === 'function' ? Number(gl2.getParameter(gl2.MAX_TEXTURE_SIZE)) : NaN;
      gl2.getExtension('WEBGL_lose_context')?.loseContext();
      return {
        supported: true,
        version: 'webgl2',
        maxTextureSize: Number.isFinite(maxTex) ? maxTex : null,
      };
    }
    const gl1 = canvas.getContext('webgl');
    if (gl1) {
      const maxTex = typeof gl1.getParameter === 'function' ? Number(gl1.getParameter(gl1.MAX_TEXTURE_SIZE)) : NaN;
      gl1.getExtension('WEBGL_lose_context')?.loseContext();
      return {
        supported: true,
        version: 'webgl1',
        maxTextureSize: Number.isFinite(maxTex) ? maxTex : null,
      };
    }
  } catch {
    // Headless / JSDOM / disabled GPU
  }
  return { supported: false, version: 'none', maxTextureSize: null };
}

async function inspectServiceWorker(): Promise<ServiceWorkerDiagnostics> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {
      supported: false,
      controllerActive: false,
      registered: false,
      updateWaiting: false,
    };
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    return {
      supported: true,
      controllerActive: Boolean(navigator.serviceWorker.controller),
      registered: Boolean(registration),
      updateWaiting: Boolean(registration?.waiting),
    };
  } catch {
    return {
      supported: true,
      controllerActive: Boolean(navigator.serviceWorker.controller),
      registered: false,
      updateWaiting: false,
    };
  }
}

async function inspectCacheBuckets(): Promise<CacheBucketSummary[]> {
  if (typeof caches === 'undefined' || typeof caches.keys !== 'function') return [];
  try {
    const names = await caches.keys();
    const summaries: CacheBucketSummary[] = [];
    for (const name of names.slice(0, 20)) {
      try {
        const bucket = await caches.open(name);
        const keys = await bucket.keys();
        summaries.push({ name, entries: keys.length });
      } catch {
        summaries.push({ name, entries: 0 });
      }
    }
    return summaries;
  } catch {
    return [];
  }
}

async function probePublicHealth(signal?: AbortSignal): Promise<HealthProbeResult> {
  const started = Date.now();
  if (typeof fetch !== 'function') {
    return { reachable: false, status: null, requestId: null, version: null, elapsedMs: 0 };
  }
  try {
    const response = await fetch('/api/health', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const requestId = response.headers.get('x-request-id');
    let version: string | null = null;
    try {
      const payload = (await response.json()) as { version?: unknown };
      if (typeof payload?.version === 'string') version = payload.version;
    } catch {
      // Ignore malformed JSON body
    }
    return {
      reachable: response.ok,
      status: response.status,
      requestId,
      version,
      elapsedMs: Date.now() - started,
    };
  } catch {
    return {
      reachable: false,
      status: null,
      requestId: null,
      version: null,
      elapsedMs: Date.now() - started,
    };
  }
}

export function sanitizeDiagnosticSnapshot<T extends Record<string, unknown>>(snapshot: T): T {
  return redactClientMeta(snapshot) as T;
}

export async function collectClientDiagnostics(
  options: { probeHealth?: boolean; signal?: AbortSignal } = {},
): Promise<ClientDiagnosticsSnapshot> {
  const [serviceWorker, cacheSummary, health] = await Promise.all([
    inspectServiceWorker(),
    inspectCacheBuckets(),
    options.probeHealth ? probePublicHealth(options.signal) : Promise.resolve(undefined),
  ]);

  const snapshot: ClientDiagnosticsSnapshot = {
    capturedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    releaseChannel: RELEASE_CHANNEL,
    environmentMode: detectEnvironmentMode(),
    online: typeof navigator !== 'undefined' ? navigator.onLine : null,
    serviceWorker,
    caches: cacheSummary,
    webgl: probeWebGLSummary(),
    recentEvents: getRecentClientEvents(20),
    ...(health ? { health } : {}),
  };

  return sanitizeDiagnosticSnapshot(snapshot as unknown as Record<string, unknown>) as unknown as ClientDiagnosticsSnapshot;
}

declare global {
  interface Window {
    __COSMORA_DIAGNOSTICS__?: (options?: { probeHealth?: boolean }) => Promise<ClientDiagnosticsSnapshot>;
  }
}

/**
 * Expose a read-only diagnostic collector on `window` in development builds so
 * engineers can inspect runtime state locally without any remote telemetry.
 */
export function registerDevDiagnosticsHook(): void {
  if (typeof window === 'undefined') return;
  if (detectEnvironmentMode() === 'production') return;
  window.__COSMORA_DIAGNOSTICS__ = (options) => collectClientDiagnostics(options);
}
