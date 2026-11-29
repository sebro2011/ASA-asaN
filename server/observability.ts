import crypto from 'node:crypto';

/**
 * Lightweight, privacy-safe server observability utilities.
 *
 * Guarantees:
 * - Zero external paid services or telemetry SDKs.
 * - Automatic redaction of API keys, JWTs, bearer/basic tokens, credentials,
 *   private user content, and email addresses before anything reaches stdout/stderr.
 * - Safe request correlation IDs (`X-Request-Id`) accepted only when strictly
 *   alphanumeric (`^[A-Za-z0-9._-]{8,64}$`), preventing log/header injection.
 * - Environment-aware log levels (`LOG_LEVEL`, defaulting to `warn` in
 *   production and `info` in development).
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

export type ServerErrorCode =
  | 'INVALID_JSON'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'UPSTREAM_RATE_LIMITED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_UNAVAILABLE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
};

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

const SENSITIVE_KEY_RE =
  /(?:secret|token|password|passwd|apikey|api_key|authorization|cookie|credential|private_key|service_role|prompt|user_content|email|phone|ssn)/i;

const SECRET_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/=]{6,}/gi, replacement: '$1 [REDACTED]' },
  { pattern: /\bAIza[0-9A-Za-z\-_]{16,}\b/g, replacement: '[REDACTED_KEY]' },
  { pattern: /\barena-sk-[A-Za-z0-9_-]{6,}\b/gi, replacement: '[REDACTED_KEY]' },
  { pattern: /\bsk-(?:or-v1-|proj-|live-|test-)?[A-Za-z0-9_-]{12,}\b/g, replacement: '[REDACTED_KEY]' },
  { pattern: /\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}\b/g, replacement: '[REDACTED_KEY]' },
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

export function resolveRequestId(headerValue?: string | string[] | undefined): string {
  const candidate = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (SAFE_REQUEST_ID_RE.test(trimmed)) {
      return trimmed;
    }
  }
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(4).toString('hex');
  return `cos-${ts}-${rand}`;
}

export function redactLogText(input: unknown, maxLen = 300): string {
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

function sanitizeValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value) || typeof value === 'boolean' ? value : String(value);
  }
  if (typeof value === 'string') return redactLogText(value);
  if (value instanceof Error) {
    return {
      name: redactLogText(value.name, 64),
      message: redactLogText(value.message, 200),
    };
  }
  if (typeof value !== 'object') return redactLogText(value, 120);
  if (depth >= 4) return '[TRUNCATED]';
  if (seen.has(value)) return '[CIRCULAR]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = sanitizeValue(entry, seen, depth + 1);
    }
  }
  return out;
}

export function redactLogMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  return sanitizeValue(meta, new WeakSet<object>(), 0) as Record<string, unknown>;
}

export function resolveLogLevel(env: NodeJS.ProcessEnv = process.env): LogLevel {
  const explicit = String(env.LOG_LEVEL || '').trim().toLowerCase();
  if (
    explicit === 'debug' ||
    explicit === 'info' ||
    explicit === 'warn' ||
    explicit === 'error' ||
    explicit === 'silent'
  ) {
    return explicit;
  }
  return env.NODE_ENV === 'production' ? 'warn' : 'info';
}

export interface ClassifiedServerError {
  status: number;
  code: ServerErrorCode;
  message: string;
}

export function classifyServerError(error: unknown): ClassifiedServerError {
  const failure = (error ?? {}) as {
    status?: unknown;
    statusCode?: unknown;
    name?: unknown;
    code?: unknown;
  };
  const explicitStatus = Number(failure.status || failure.statusCode);
  const name = typeof failure.name === 'string' ? failure.name : '';
  const errCode = typeof failure.code === 'string' ? failure.code : '';

  if (explicitStatus === 413) {
    return {
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The request body is too large.',
    };
  }
  if (explicitStatus === 400) {
    return {
      status: 400,
      code: 'INVALID_JSON',
      message: 'The request body is not valid JSON.',
    };
  }
  if (explicitStatus === 401) {
    return {
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Authentication is required for this request.',
    };
  }
  if (explicitStatus === 403) {
    return {
      status: 403,
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action.',
    };
  }
  if (explicitStatus === 404) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      message: 'Not found',
    };
  }
  if (explicitStatus === 429) {
    return {
      status: 429,
      code: 'UPSTREAM_RATE_LIMITED',
      message: 'Upstream service is rate-limited. Please retry shortly.',
    };
  }
  if (explicitStatus === 504 || name === 'TimeoutError' || errCode === 'ETIMEDOUT') {
    return {
      status: 504,
      code: 'UPSTREAM_TIMEOUT',
      message: 'The upstream data provider took too long to respond. Please retry.',
    };
  }
  if (explicitStatus === 502 || explicitStatus === 503) {
    return {
      status: explicitStatus,
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'An upstream data provider is temporarily unavailable. Please retry.',
    };
  }

  const status = Number.isInteger(explicitStatus) && explicitStatus >= 400 && explicitStatus <= 599
    ? explicitStatus
    : 500;
  return {
    status,
    code: 'INTERNAL_ERROR',
    message: 'NOVA could not process this request. Please retry.',
  };
}

export interface StructuredLogger {
  debug: (event: string, meta?: Record<string, unknown>) => void;
  info: (event: string, meta?: Record<string, unknown>) => void;
  warn: (event: string, meta?: Record<string, unknown>) => void;
  error: (event: string, meta?: Record<string, unknown>) => void;
}

export function createLogger(
  scope: string,
  options: {
    level?: LogLevel;
    sink?: (line: string, level: Exclude<LogLevel, 'silent'>) => void;
  } = {},
): StructuredLogger {
  const minWeight = LEVEL_WEIGHT[options.level ?? resolveLogLevel()];
  const sink =
    options.sink ??
    ((line: string, level: Exclude<LogLevel, 'silent'>) => {
      if (level === 'error') console.error(line);
      else if (level === 'warn') console.warn(line);
      else console.log(line);
    });

  const emit = (level: Exclude<LogLevel, 'silent'>, event: string, meta?: Record<string, unknown>) => {
    if (LEVEL_WEIGHT[level] < minWeight) return;
    const record: Record<string, unknown> = {
      ts: new Date().toISOString(),
      level,
      scope: redactLogText(scope, 48),
      event: redactLogText(event, 80),
      ...redactLogMeta(meta),
    };
    sink(JSON.stringify(record), level);
  };

  return {
    debug: (event, meta) => emit('debug', event, meta),
    info: (event, meta) => emit('info', event, meta),
    warn: (event, meta) => emit('warn', event, meta),
    error: (event, meta) => emit('error', event, meta),
  };
}
