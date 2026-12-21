/**
 * Security headers, in one place and testable.
 *
 * The Content-Security-Policy used to be a string literal inside `server.ts`,
 * which meant no test could assert what production actually sent. It is built
 * here so `scripts/test-security-headers.mjs` can hold the two claims that
 * matter:
 *
 *   1. production ships no `'unsafe-inline'` in `script-src`;
 *   2. every origin the app actually talks to is allowed, and nothing else is.
 *
 * `'unsafe-inline'` was there for two reasons, and both are gone: React does not
 * use inline event attributes (it attaches listeners through the DOM), and the
 * two inline `<script>` blocks — the theme boot and the service-worker
 * registration — are now `public/theme-boot.js` and vite-plugin-pwa's external
 * `/registerSW.js`.
 */

export interface SecurityHeaderOptions {
  /** Production (`NODE_ENV === 'production'`) — the only mode that drops unsafe-inline. */
  isSecure: boolean;
  /** Optional request pathname for route-scoped Permissions-Policy (defaults to strict deny). */
  pathname?: string;
}

const AR_CAMERA_ROUTE_PATTERN = /^\/(?:explore(?:\/(?:home|3d|ar))?)?\/?$/i;

/**
 * Returns true only for top-level document paths that legitimately host or
 * enter COSMORA's user-activated AR Star Map (`/`, `/explore`, `/explore/3d`,
 * `/explore/ar`).
 *
 * All API routes (`/api/*`), workspace views (`/workspace`, `/chat`, `/settings`,
 * `/profile`, `/search`, `/news`, `/cosmovision`), and non-AR Explore tabs
 * remain strictly `camera=()`.
 */
export function isArCameraRoute(pathname?: string): boolean {
  if (!pathname) return false;
  const cleanPath = pathname.split('?')[0].split('#')[0];
  return AR_CAMERA_ROUTE_PATTERN.test(cleanPath);
}

/**
 * Least-privilege Permissions-Policy header.
 *
 * Grants same-origin `camera=(self)` only on AR-capable Explore entry routes;
 * keeps camera disabled (`camera=()`) everywhere else, and always denies
 * microphone, geolocation, payment, and USB across the entire application.
 */
export function buildPermissionsPolicy(pathname?: string): string {
  const cameraPolicy = isArCameraRoute(pathname) ? 'camera=(self)' : 'camera=()';
  return `${cameraPolicy}, microphone=(), geolocation=(), payment=(), usb=()`;
}

export function buildCsp({ isSecure }: SecurityHeaderOptions): string {
  // CosmoVision loads YouTube's IFrame API only when a viewer starts a video.
  // Its loader injects a versioned widget script (currently /s/player/, and
  // historically s.ytimg.com/yts/jsbin/). Allow those paths rather than entire
  // domains. Vercel Live is used by the preview feedback toolbar.
  const youtubeScripts = 'https://www.youtube.com/iframe_api https://www.youtube.com/s/player/ https://s.ytimg.com/yts/jsbin/';
  const scriptSrc = isSecure
    ? `script-src 'self' https://vercel.live ${youtubeScripts}`
    : `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://vercel.live ${youtubeScripts}`;
  return [
    "default-src 'self'",
    scriptSrc,
    // Tailwind compiles to a stylesheet, but hundreds of components set inline
    // `style` attributes (Framer Motion, SVG geometry). Style values cannot
    // execute, so this stays — it is the one 'unsafe-inline' with no script path.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:", // NASA / YouTube thumbnails, GIBS tiles
    "connect-src 'self' https: https://vercel.live wss://vercel.live", // API calls + Vercel Live
    "font-src 'self' data:",
    "media-src 'self' blob: https:",
    // APOD video entries are YouTube watch URLs, rewritten to /embed/. Both hosts
    // stay explicit — never `frame-src https:`.
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://aladin.cds.unistra.fr https://vercel.live",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export function securityHeaders({ isSecure, pathname }: SecurityHeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Permissions-Policy': buildPermissionsPolicy(pathname),
    'Content-Security-Policy': buildCsp({ isSecure }),
  };
  if (isSecure) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
}
