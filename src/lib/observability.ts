/**
 * Lightweight, privacy-safe client observability utilities.
 *
 * Guarantees:
 * - Zero external telemetry, zero third-party SDKs, zero network side effects.
 * - Strict secret, JWT, credential, and email redaction before storing or
 *   printing any diagnostic record.
 * - Bounded in-memory ring buffer (`MAX_DIAGNOSTIC_EVENTS = 50`) for safe
 *   internal/developer diagnostics without unbounded memory growth.
 */

export type ClientLogLevel = 'info' | 'warn' | 'error';

export type ClientErrorCode =
  | 'RENDER_ERROR'
  | 'CHUNK_LOAD_FAILED'
  | 'WEBGL_CONTEXT_LOST'
  | 'NETWORK_OFFLINE'
  | 'API_TIMEOUT'
  | 'API_RATE_LIMITED'
  | 'API_UNAVAILABLE'
  | 'AUTH_REQUIRED'
  | 'UNKNOWN_ERROR';

export interface ClientDiagnosticEvent {
  id: string;
  ts: string;
  level: ClientLogLevel;
  scope: string;
  code: ClientErrorCode | string;
  message: string;
  meta: Record<string, unknown>;
}

const MAX_DIAGNOSTIC_EVENTS = 50;

const SENSITIVE_KEY_RE =
  /(?:secret|token|password|passwd|apikey|api_key|authorization|cookie|credential|private_key|service[_-]?r[o]le|prompt|user_content|email|phone|ssn)/i;

const SECRET_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/=]{6,}/gi, replacement: '$1 [REDACTED]' },
  { pattern: /\bAIza[0-9A-Za-z\-_]{16,}\b/g, replacement: '[REDACTED_KEY]' },
  { pattern: /\barena-sk-[A-Za-z0-9_-]{6,}\b/gi, replacement: '[REDACTED_KEY]' },
  { pattern: /\bsk-(?:or-v1-|proj-|live-|test-)?[A-Za-z0-9_-]{12,}\b/g, replacement: '[REDACTED_KEY]' },
  { pattern: /\bsb_(?:sec|pub)[a-z]*_[A-Za-z0-9_-]{8,}\b/g, replacement: '[REDACTED_KEY]' },
  { pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replacement: '[REDACTED_JWT]' },
  {
    pattern: /([?&](?:api_?key|key|token|access_token|refresh_token|secret|password|auth)=)[^&\s#]+/gi,
    replacement: '$1[REDACTED]',
  },
  {
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
];

const eventRing: ClientDiagnosticEvent[] = [];
let eventCounter = 0;

export function generateErrorId(): string {
  eventCounter = (eventCounter + 1) % 1_000_000;
  const ts = Date.now().toString(36);
  const seq = eventCounter.toString(36).padStart(2, '0');
  const rand = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  return `err-${ts}-${seq}${rand}`;
}

export function redactClientText(input: unknown, maxLen = 200): string {
  const raw = typeof input === 'string' ? input : String(input ?? '');
  let clean = raw.replace(/[\r\n\t]+/g, ' ').trim();
  for (const { pattern, replacement } of SECRET_PATTERNS) {
    clean = clean.replace(pattern, replacement);
  }
  if (clean.length > maxLen) {
    return `${clean.slice(0, maxLen - 1)}…`;
  }
  return clean;
}

function sanitizeClientValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value) || typeof value === 'boolean' ? value : String(value);
  }
  if (typeof value === 'string') return redactClientText(value);
  if (value instanceof Error) {
    return {
      name: redactClientText(value.name, 64),
      message: redactClientText(value.message, 180),
    };
  }
  if (typeof value !== 'object') return redactClientText(value, 100);
  if (depth >= 3) return '[TRUNCATED]';
  if (seen.has(value)) return '[CIRCULAR]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 12).map((item) => sanitizeClientValue(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = sanitizeClientValue(entry, seen, depth + 1);
    }
  }
  return out;
}

export function redactClientMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  return sanitizeClientValue(meta, new WeakSet<object>(), 0) as Record<string, unknown>;
}

export function classifyClientError(error: unknown): ClientErrorCode {
  const err = (error ?? {}) as { name?: unknown; message?: unknown; code?: unknown; status?: unknown };
  const name = typeof err.name === 'string' ? err.name : '';
  const message = typeof err.message === 'string' ? err.message : '';
  const code = typeof err.code === 'string' ? err.code : '';
  const status = typeof err.status === 'number' ? err.status : undefined;

  if (
    name === 'ChunkLoadError' ||
    /failed to fetch dynamically imported module|importing a module script failed|loading chunk/i.test(message)
  ) {
    return 'CHUNK_LOAD_FAILED';
  }
  if (/webgl|context lost|gl context/i.test(`${name} ${message}`)) {
    return 'WEBGL_CONTEXT_LOST';
  }
  if (code === 'offline' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return 'NETWORK_OFFLINE';
  }
  if (code === 'timeout' || name === 'TimeoutError' || /timed out/i.test(message)) {
    return 'API_TIMEOUT';
  }
  if (status === 429 || code === 'RATE_LIMITED' || code === 'rate-limit') {
    return 'API_RATE_LIMITED';
  }
  if (status === 401 || status === 403) {
    return 'AUTH_REQUIRED';
  }
  if (typeof status === 'number' && status >= 500) {
    return 'API_UNAVAILABLE';
  }
  if (error instanceof Error) {
    return 'RENDER_ERROR';
  }
  return 'UNKNOWN_ERROR';
}

function isDevRuntime(): boolean {
  try {
    const metaEnv = (import.meta as ImportMeta & { env?: { DEV?: boolean; MODE?: string } }).env;
    if (typeof metaEnv?.DEV === 'boolean') return metaEnv.DEV;
    if (metaEnv?.MODE) return metaEnv.MODE !== 'production';
  } catch {
    // Fallback outside Vite runtime
  }
  return false;
}

function pushEvent(record: ClientDiagnosticEvent): void {
  eventRing.push(record);
  if (eventRing.length > MAX_DIAGNOSTIC_EVENTS) {
    eventRing.splice(0, eventRing.length - MAX_DIAGNOSTIC_EVENTS);
  }
}

export function recordClientEvent(
  scope: string,
  code: string,
  message: string,
  meta?: Record<string, unknown>,
  level: ClientLogLevel = 'info',
  id?: string,
): ClientDiagnosticEvent {
  const cleanId = typeof id === 'string' && id.trim().length > 0 ? redactClientText(id, 48) : generateErrorId();
  const record: ClientDiagnosticEvent = {
    id: cleanId,
    ts: new Date().toISOString(),
    level,
    scope: redactClientText(scope, 48),
    code: redactClientText(code, 48),
    message: redactClientText(message, 200),
    meta: redactClientMeta(meta),
  };
  pushEvent(record);
  if (isDevRuntime() && level !== 'info') {
    const fn = level === 'error' ? console.error : console.warn;
    fn(`[cosmora:${record.scope}] ${record.code} (${record.id}): ${record.message}`);
  }
  return record;
}

export function recordClientError(
  scope: string,
  error: unknown,
  meta?: Record<string, unknown>,
  id?: string,
): ClientDiagnosticEvent {
  const code = classifyClientError(error);
  const rawMessage =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : 'Unexpected application error';
  return recordClientEvent(scope, code, rawMessage, meta, 'error', id);
}

export function getRecentClientEvents(limit = MAX_DIAGNOSTIC_EVENTS): ReadonlyArray<ClientDiagnosticEvent> {
  const capped = Math.max(0, Math.min(limit, MAX_DIAGNOSTIC_EVENTS));
  if (capped === 0) return [];
  return eventRing.slice(-capped);
}

export function clearClientEvents(): void {
  eventRing.length = 0;
}
