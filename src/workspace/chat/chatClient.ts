/**
 * Chat transport for the workspace (Phase 3D-1).
 *
 * The server contract is frozen — this is a thin, typed client of
 * `POST /api/nova/chat`. It forwards bounded chat data and the current
 * Supabase session's bearer token; the server verifies that token before any
 * provider or local-model work is allowed.
 */

export type ChatProvider = 'auto' | 'arena' | 'openrouter' | 'gemini' | 'local';

/**
 * Reasoning ladder, ordered fastest → deepest. The server maps each level onto
 * OpenRouter's `reasoning.effort` plus a token budget; see `thinking.ts`.
 */
export type ChatThinking = 'auto' | 'flash' | 'flash-thinking' | 'thinking' | 'deep-thinking';

export interface ChatTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/** One provider or local-runtime attempt that failed before the fallback answer. */
export interface ChatFallbackHop {
  provider: string;
  code: string;
  status: number;
}

export interface ChatCitation {
  id: string;
  source: 'device-library' | 'private-library' | 'nasa-reference' | 'nasa-live' | 'nasa-science-live' | 'research-live';
  title: string;
  url?: string;
  reviewedAt?: string;
  createdAt?: string | null;
  retrievedAt?: string;
  stale?: boolean;
}

export interface ChatReply {
  text: string;
  provider: string;
  model: string;
  /** The level the server actually used (echoed, never guessed). */
  thinking: ChatThinking;
  suggestions: string[];
  fallback: boolean;
  /** Empty unless `fallback` — then it says which provider/runtime hops failed. */
  fallbackChain: ChatFallbackHop[];
  /** Citations are derived from the bounded evidence sent with this request. */
  sources: ChatCitation[];
  nasaSearch?: { status: 'fresh' | 'cached' | 'stale' | 'empty' | 'unavailable'; retrievedAt?: string; science?: { status: 'fresh' | 'cached' | 'stale' | 'empty' | 'unavailable'; retrievedAt?: string } };
  research?: { status: 'fresh' | 'cached' | 'empty' | 'unavailable'; retrievedAt?: string; sources: string[]; newsCount: number; papersCount: number };
}

export type ChatErrorCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'UPSTREAM_RATE_LIMITED'
  | 'UPSTREAM_NETWORK_ERROR'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_AUTH_ERROR'
  | 'AI_TIMEOUT'
  | 'HISTORY_TOO_LONG'
  | 'MESSAGE_TOO_LARGE'
  | 'REQUEST_TOO_LARGE'
  | 'AUTH_REQUIRED'
  | 'AUTH_UNAVAILABLE'
  | 'INVALID_REQUEST'
  | 'INVALID_THINKING'
  | 'EMPTY_PROVIDER_RESPONSE'
  | 'RATE_LIMITED'
  | 'MODEL_UNAVAILABLE'
  | 'PROVIDER_MODEL_NOT_FOUND'
  | 'INTERNAL_ERROR'
  | 'NETWORK'
  /** The reader pressed Stop; nothing failed, so no error bubble is shown. */
  | 'ABORTED'
  | 'UNKNOWN';

export type ChatResult =
  | { ok: true; reply: ChatReply }
  | {
      ok: false;
      code: ChatErrorCode;
      /** Which online provider refused, and the status it returned. Never a key. */
      provider?: string;
      upstreamStatus?: number;
    };

/** Server codes map to one localised sentence each; unknown codes stay generic. */
const KNOWN_CODES = new Set<string>([
  'PROVIDER_NOT_CONFIGURED',
  'UPSTREAM_RATE_LIMITED',
  'UPSTREAM_NETWORK_ERROR',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_AUTH_ERROR',
  'AI_TIMEOUT',
  'HISTORY_TOO_LONG',
  'MESSAGE_TOO_LARGE',
  'REQUEST_TOO_LARGE',
  'AUTH_REQUIRED',
  'AUTH_UNAVAILABLE',
  'INVALID_REQUEST',
  'INVALID_MESSAGES',
  'INVALID_CONTENT',
  'INVALID_ROLE',
  'INVALID_PROVIDER',
  'INVALID_LANGUAGE',
  'INVALID_THINKING',
  'INVALID_NASA_QUERY',
  'EMPTY_PROVIDER_RESPONSE',
  'INVALID_PROVIDER_RESPONSE',
  'PROVIDER_ERROR',
  'RATE_LIMITED',
  // The server answers 429 with a lowercase 'rate-limit' from the Express
  // middleware, and with 'RATE_LIMITED' from the chat handler. Same thing.
  'rate-limit',
  'MODEL_UNAVAILABLE',
  'FREE_MODEL_UNAVAILABLE',
  'PROVIDER_MODEL_NOT_FOUND',
  'INTERNAL_ERROR',
]);

export function normaliseErrorCode(code: unknown, status?: number): ChatErrorCode {
  if (typeof code === 'string' && KNOWN_CODES.has(code)) {
    if (code === 'INVALID_MESSAGES' || code === 'INVALID_CONTENT' || code === 'INVALID_ROLE'
      || code === 'INVALID_PROVIDER' || code === 'INVALID_LANGUAGE' || code === 'INVALID_NASA_QUERY') {
      return 'INVALID_REQUEST';
    }
    if (code === 'INVALID_THINKING') return 'INVALID_THINKING';
    if (code === 'INVALID_PROVIDER_RESPONSE' || code === 'PROVIDER_ERROR') {
      return 'PROVIDER_UNAVAILABLE';
    }
    if (code === 'rate-limit') {
      return 'RATE_LIMITED';
    }
    if (code === 'FREE_MODEL_UNAVAILABLE' || code === 'MODEL_UNAVAILABLE') {
      return 'MODEL_UNAVAILABLE';
    }
    return code as ChatErrorCode;
  }
  // A 429 without a code came from our own limiter, not from a provider.
  if (status === 429) return 'RATE_LIMITED';
  if (status === 413) return 'MESSAGE_TOO_LARGE';
  if (status === 504) return 'AI_TIMEOUT';
  return 'UNKNOWN';
}

/** i18n key for an error code (every language defines all of them). */
export function chatErrorKey(code: ChatErrorCode): string {
  switch (code) {
    case 'PROVIDER_NOT_CONFIGURED':
      return 'wsChatErrProviderOff';
    case 'UPSTREAM_RATE_LIMITED':
      return 'wsChatErrRateLimited';
    case 'UPSTREAM_NETWORK_ERROR':
    case 'NETWORK':
      return 'wsChatErrNetwork';
    case 'PROVIDER_UNAVAILABLE':
    case 'EMPTY_PROVIDER_RESPONSE':
    case 'AUTH_UNAVAILABLE':
      return 'wsChatErrUnavailable';
    case 'AUTH_REQUIRED':
      return 'wsAuthErrSession';
    case 'RATE_LIMITED':
      return 'wsChatErrRateLimited';
    case 'PROVIDER_MODEL_NOT_FOUND':
      return 'wsChatErrModelRetired';
    case 'MODEL_UNAVAILABLE':
      return 'wsChatErrModel';
    case 'PROVIDER_AUTH_ERROR':
      return 'wsChatErrAuth';
    case 'AI_TIMEOUT':
      return 'wsChatErrTimeout';
    case 'HISTORY_TOO_LONG':
      return 'wsChatErrHistoryLong';
    case 'MESSAGE_TOO_LARGE':
    case 'REQUEST_TOO_LARGE':
      return 'wsChatErrTooLarge';
    case 'INVALID_REQUEST':
      return 'wsChatErrInvalid';
    case 'INVALID_THINKING':
      return 'wsChatErrThinking';
    default:
      return 'wsChatErrUnknown';
  }
}

export interface ChatEvidenceInput {
  id: string;
  source: 'device-library' | 'private-library';
  title: string;
  content: string;
}

export interface SendChatOptions {
  messages: ChatTurn[];
  lang: string;
  /** Read from the active Supabase session and sent only in the Authorization header. */
  accessToken?: string;
  evidence?: ChatEvidenceInput[];
  provider?: ChatProvider;
  /** Reasoning depth. `auto` keeps the deployment's default behaviour. */
  thinking?: ChatThinking;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
  nasaQuery?: string;
  researchQuery?: string;
}

function isSafeBearerToken(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 20 || value.length > 8_192) return false;
  const match = /^([A-Za-z0-9._~+\/-]+={0,})$/.exec(value);
  return Boolean(match && match[0] === value);
}

export async function sendChat({
  messages,
  lang,
  accessToken,
  evidence = [],
  provider = 'auto',
  thinking = 'auto',
  signal,
  onDelta,
  nasaQuery = '',
  researchQuery = '',
}: SendChatOptions): Promise<ChatResult> {
  let response: Response;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: provider === 'local' && onDelta ? 'text/event-stream' : 'application/json',
    };
    if (isSafeBearerToken(accessToken)) headers.Authorization = `Bearer ${accessToken}`;

    response = await fetch('/api/nova/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({ messages, lang, provider, thinking, ...(evidence.length ? { evidence } : {}), ...(nasaQuery.trim() ? { nasaQuery: nasaQuery.trim() } : {}), ...(researchQuery.trim() ? { researchQuery: researchQuery.trim().slice(0, 120) } : {}) }),
      signal,
    });
  } catch {
    // An aborted request is a user action, not a failure — keep the two apart.
    return { ok: false, code: signal?.aborted ? 'ABORTED' : 'NETWORK' };
  }

  let body: Record<string, unknown> = {};
  let status = response.status;
  try {
    if (response.headers?.get('content-type')?.includes('text/event-stream') && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;
      let receivedBytes = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          receivedBytes += chunk.value.byteLength;
          if (receivedBytes > 250_000) throw new Error('stream exceeded limit');
          buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r\n/g, '\n');
          if (buffer.length > 100_000) throw new Error('stream frame too large');
          let end: number;
          while ((end = buffer.indexOf('\n\n')) !== -1) {
            const frame = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const event = frame.match(/^event: ([^\n]+)$/m)?.[1];
            const json = frame.match(/^data: (.+)$/m)?.[1];
            if (!json) continue;
            const data = JSON.parse(json) as Record<string, unknown>;
            if (event === 'delta' && typeof data.delta === 'string') onDelta?.(data.delta);
            if (event === 'result' && typeof data.status === 'number' && data.body && typeof data.body === 'object') {
              status = data.status;
              body = data.body as Record<string, unknown>;
              completed = true;
            }
          }
        }
        if (!completed) throw new Error('stream ended without a result');
      } catch (error) {
        await reader.cancel().catch(() => {});
        throw error;
      } finally {
        reader.releaseLock();
      }
    } else {
      body = (await response.json()) as Record<string, unknown>;
    }
  } catch {
    return { ok: false, code: signal?.aborted ? 'ABORTED' : 'NETWORK' };
  }

  if (status < 200 || status >= 300 || typeof body.text !== 'string') {
    const upstreamStatus = Number(body.upstreamStatus);
    return {
      ok: false,
      code: normaliseErrorCode(body.code, status),
      ...(typeof body.provider === 'string' && body.provider.trim() ? { provider: body.provider.trim() } : {}),
      ...(Number.isFinite(upstreamStatus) && upstreamStatus > 0 ? { upstreamStatus } : {}),
    };
  }

  return {
    ok: true,
    reply: {
      text: body.text,
      provider: typeof body.provider === 'string' ? body.provider : 'NOVA',
      model: typeof body.model === 'string' ? body.model : '',
      thinking: normaliseThinking(body.thinking),
      suggestions: Array.isArray(body.suggestions)
        ? body.suggestions.filter((item): item is string => typeof item === 'string').slice(0, 4)
        : [],
      fallback: body.fallback === true,
      fallbackChain: normaliseFallbackChain(body.fallbackChain),
      sources: normaliseCitations(body.sources),
      ...(normaliseNasaSearch(body.nasaSearch) ? { nasaSearch: normaliseNasaSearch(body.nasaSearch) } : {}),
      ...(normaliseResearch(body.research) ? { research: normaliseResearch(body.research) } : {}),
    },
  };
}

function validNasaTimestamp(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
}

function normaliseNasaSearch(value: unknown): ChatReply['nasaSearch'] | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const item = value as Record<string, unknown>;
  if (item.status !== 'fresh' && item.status !== 'cached' && item.status !== 'stale' && item.status !== 'empty' && item.status !== 'unavailable') return undefined;
  const science = item.science && typeof item.science === 'object' ? normaliseNasaSearch({ ...(item.science as Record<string, unknown>), science: undefined }) : undefined;
  return { status: item.status, ...(typeof item.retrievedAt === 'string' && validNasaTimestamp(item.retrievedAt) ? { retrievedAt: item.retrievedAt } : {}), ...(science ? { science } : {}) };
}

function normaliseResearch(value: unknown): ChatReply['research'] | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const item = value as Record<string, unknown>;
  if (item.status !== 'fresh' && item.status !== 'cached' && item.status !== 'empty' && item.status !== 'unavailable') return undefined;
  return {
    status: item.status,
    ...(typeof item.retrievedAt === 'string' && validNasaTimestamp(item.retrievedAt) ? { retrievedAt: item.retrievedAt } : {}),
    sources: Array.isArray(item.sources) ? item.sources.filter((source): source is string => typeof source === 'string' && /^[a-z-]{1,40}$/.test(source)).slice(0, 4) : [],
    newsCount: Number.isSafeInteger(item.newsCount) ? Math.max(0, Math.min(3, Number(item.newsCount))) : 0,
    papersCount: Number.isSafeInteger(item.papersCount) ? Math.max(0, Math.min(2, Number(item.papersCount))) : 0,
  };
}

function normaliseCitations(value: unknown): ChatCitation[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .flatMap((item): ChatCitation[] => {
      if (typeof item.id !== 'string' || typeof item.title !== 'string') return [];
      if (item.source !== 'device-library' && item.source !== 'private-library' && item.source !== 'nasa-reference' && item.source !== 'nasa-live' && item.source !== 'nasa-science-live' && item.source !== 'research-live') return [];
      if (item.source === 'research-live') {
        let url: URL;
        try { url = new URL(String(item.url || '')); } catch { return []; }
        if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 500
          || typeof item.retrievedAt !== 'string' || !validNasaTimestamp(item.retrievedAt)) return [];
        return [{ id: item.id.slice(0, 128), source: 'research-live', title: item.title.slice(0, 160), url: url.href, retrievedAt: item.retrievedAt, createdAt: typeof item.createdAt === 'string' && validNasaTimestamp(item.createdAt) ? item.createdAt : null }];
      }
      if (item.source === 'nasa-live' || item.source === 'nasa-science-live') {
        const validUrl = typeof item.url === 'string' && (item.source === 'nasa-live' ? /^https:\/\/images\.nasa\.gov\/details\/[A-Za-z0-9._-]{1,120}$/.test(item.url) : /^https:\/\/science\.nasa\.gov\/[A-Za-z0-9/_%-]+$/.test(item.url));
        if (typeof item.url !== 'string' || !validUrl
          || typeof item.retrievedAt !== 'string' || !validNasaTimestamp(item.retrievedAt)
          || (item.createdAt !== null && item.createdAt !== undefined && (typeof item.createdAt !== 'string' || !validNasaTimestamp(item.createdAt)))) return [];
        return [{ id: item.id.slice(0, 128), source: item.source, title: item.title.slice(0, 160), url: item.url, retrievedAt: item.retrievedAt, createdAt: typeof item.createdAt === 'string' ? item.createdAt : null, stale: item.stale === true }];
      }
      if (item.source === 'nasa-reference') {
        if (typeof item.url !== 'string' || !/^https:\/\/science\.nasa\.gov\/[a-z0-9/-]+$/.test(item.url)
          || (item.reviewedAt !== undefined && (typeof item.reviewedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.reviewedAt)))) return [];
        return [{ id: item.id.slice(0, 128), source: item.source, title: item.title.slice(0, 160), url: item.url, ...(typeof item.reviewedAt === 'string' ? { reviewedAt: item.reviewedAt } : {}) }];
      }
      return [{ id: item.id.slice(0, 128), source: item.source, title: item.title.slice(0, 160) }];
    })
    .slice(0, 5);
}

function normaliseFallbackChain(value: unknown): ChatFallbackHop[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((hop): hop is Record<string, unknown> => Boolean(hop) && typeof hop === 'object')
    .map((hop) => ({
      provider: typeof hop.provider === 'string' ? hop.provider.slice(0, 60) : '',
      code: typeof hop.code === 'string' ? hop.code.slice(0, 60) : '',
      status: Number(hop.status) > 0 ? Number(hop.status) : 0,
    }))
    .filter((hop) => Boolean(hop.provider || hop.code))
    .slice(0, 4);
}

/** `Google Gemini · PROVIDER_AUTH_ERROR · HTTP 401` — safe to show and to copy. */
export function describeChatFailure(failure: {
  code: string;
  provider?: string;
  upstreamStatus?: number;
}): string {
  return [
    failure.provider,
    failure.code,
    failure.upstreamStatus && failure.upstreamStatus > 0 ? `HTTP ${failure.upstreamStatus}` : '',
  ].filter(Boolean).join(' · ');
}

/** The same line for every failed hop behind an offline answer. */
export function describeFallbackChain(chain: ChatFallbackHop[]): string {
  return chain
    .map((hop) => [hop.provider, hop.code, hop.status > 0 ? `HTTP ${hop.status}` : ''].filter(Boolean).join(' · '))
    .filter(Boolean)
    .join(' | ');
}

/** Match the server's message-count and bounded text limits, including the new turn. */
export const HISTORY_WINDOW = 12;

export interface HistoryWindowLimits {
  maxTextBytes?: number;
  maxSerializedBytes?: number;
}

export function historyWindow(
  messages: ChatTurn[],
  { maxTextBytes = 20 * 1024, maxSerializedBytes = 23 * 1024 }: HistoryWindowLimits = {},
): ChatTurn[] {
  const usable = messages.filter((message) =>
    (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string' && message.content.trim(),
  );
  if (!usable.length) return [];
  // Never silently truncate the user's latest turn: the server will report a
  // useful error if it exceeds the per-message or request size limit.
  const result = [usable[usable.length - 1]];
  const encoder = new TextEncoder();
  let textBytes = encoder.encode(result[0].content).length;
  for (let index = usable.length - 2; index >= 0 && result.length < HISTORY_WINDOW; index -= 1) {
    const message = usable[index];
    const bytes = encoder.encode(message.content).length;
    if (message.content.length > 4_000 || textBytes + bytes > maxTextBytes) break;
    // JSON escaping may add many bytes (e.g. quotes or newlines); callers that
    // attach evidence reserve more of the request's 24 KiB ceiling for it.
    if (encoder.encode(JSON.stringify([message, ...result])).length > maxSerializedBytes) break;
    result.unshift(message);
    textBytes += bytes;
  }
  return result;
}

export interface CompactedHistoryResult {
  messages: ChatTurn[];
  compacted: boolean;
  omittedTurns: number;
}

/**
 * Deterministic conversation compaction for long threads (Phase 8E).
 *
 * Preserves the newest turns inside `HISTORY_WINDOW` and byte budgets (never
 * truncating the latest user turn). When earlier turns had to be dropped,
 * prepends a strictly bounded, verbatim topic summary extracted from dropped
 * user prompts so context continuity survives without any fabricated claims.
 */
export function compactHistoryWindow(
  messages: ChatTurn[],
  { maxTextBytes = 20 * 1024, maxSerializedBytes = 23 * 1024 }: HistoryWindowLimits = {},
): CompactedHistoryResult {
  const usable = messages.filter((message) =>
    (message.role === 'user' || message.role === 'assistant') &&
    typeof message.content === 'string' &&
    message.content.trim(),
  );
  if (!usable.length) return { messages: [], compacted: false, omittedTurns: 0 };

  const recent = historyWindow(usable, { maxTextBytes, maxSerializedBytes });
  const omittedCount = Math.max(0, usable.length - recent.length);
  if (omittedCount === 0 || recent.length >= HISTORY_WINDOW) {
    // If all 12 slots are filled and earlier turns exist, try reserving 1 slot
    // for a deterministic summary of dropped user topics when byte budget allows.
    if (omittedCount === 0) {
      return { messages: recent, compacted: false, omittedTurns: 0 };
    }
  }

  const encoder = new TextEncoder();
  const dropped = usable.slice(0, omittedCount);
  const userTopics = dropped
    .filter((turn) => turn.role === 'user')
    .map((turn) => turn.content.replace(/\s+/g, ' ').trim().slice(0, 96))
    .filter(Boolean)
    .slice(-4);

  if (userTopics.length === 0) {
    return { messages: recent, compacted: false, omittedTurns: omittedCount };
  }

  const summaryTurn: ChatTurn = {
    role: 'assistant',
    content: `[Earlier conversation topics (${omittedCount} turns compacted): ${userTopics.join(' | ')}]`,
  };

  // Reserve space cleanly while never dropping the newest user turn.
  const candidate = recent.length >= HISTORY_WINDOW ? [summaryTurn, ...recent.slice(1)] : [summaryTurn, ...recent];
  const candidateTextBytes = candidate.reduce((sum, turn) => sum + encoder.encode(turn.content).length, 0);
  const candidateSerializedBytes = encoder.encode(JSON.stringify(candidate)).length;

  if (candidateTextBytes <= maxTextBytes && candidateSerializedBytes <= maxSerializedBytes) {
    return { messages: candidate, compacted: true, omittedTurns: omittedCount };
  }

  return { messages: recent, compacted: false, omittedTurns: omittedCount };
}

export type ProviderChipKind = 'live-cloud' | 'local-loopback' | 'offline-bundled' | 'fallback';

/**
 * Classify a reply's provider string into an honest UI status badge kind
 * for trilingual display (en/si/ta).
 */
export function classifyProviderStatus(
  provider: string | null | undefined,
  fallback = false,
): ProviderChipKind {
  const lower = (provider || '').trim().toLowerCase();
  if (fallback || lower.includes('fallback')) return 'fallback';
  if (
    lower.includes('ollama') ||
    lower.includes('llama') ||
    lower.includes('loopback') ||
    lower.includes('openai-compatible')
  ) {
    return 'local-loopback';
  }
  if (lower === 'local' || lower.includes('offline') || lower.includes('knowledge engine') || lower.includes('nova local space engine')) {
    return 'offline-bundled';
  }
  return 'live-cloud';
}

/** Only the five known levels are accepted; anything else becomes `auto`. */
function normaliseThinking(value: unknown): ChatThinking {
  switch (value) {
    case 'flash':
    case 'flash-thinking':
    case 'thinking':
    case 'deep-thinking':
      return value;
    default:
      return 'auto';
  }
}
