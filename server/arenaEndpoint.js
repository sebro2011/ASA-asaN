/** Accept an HTTPS origin, a /v1 API base, or the full completions endpoint. */
export function resolveArenaEndpoint(raw) {
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : 'https://api.arena.ai';
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('ARENA_BASE_URL must be an HTTPS URL without credentials, query, or fragment.');
  }
  const path = url.pathname.replace(/\/+$/, '');
  url.pathname = path.endsWith('/chat/completions') ? path
    : path.endsWith('/v1') ? `${path}/chat/completions`
    : `${path}/v1/chat/completions`;
  return url.toString();
}
