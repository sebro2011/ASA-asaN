/**
 * Post-build check of the production output.
 *
 * Two risks this guards, both discovered the hard way:
 *
 * 1. `package.json` overrides force `glob`/`minimatch` past the ranges
 *    workbox-build declares, to clear two moderate advisories. If a future bump
 *    makes workbox's file matching silently return nothing, the service worker
 *    would still build — with an **empty precache** — and the app would look fine
 *    online while being broken offline. The entry count is the signal.
 * 2. The CSP now says `script-src 'self'`. That is only true while every
 *    `<script>` in the built HTML has a `src`. A new inline script would break the
 *    app at runtime, in production only, with no error in the build log.
 *
 * Run after `vite build` (it is wired into `npm run build`):
 *   node scripts/check-pwa-output.mjs
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const problems = [];
const expected = (condition, message) => {
  if (!condition) problems.push(message);
};

const dist = 'dist';
if (!existsSync(dist)) {
  console.error('check:pwa — dist/ is missing; run `npm run build` first.');
  process.exit(1);
}

/* ------------------------------------------------------------- service worker */

const swPath = join(dist, 'sw.js');
expected(existsSync(swPath), 'dist/sw.js is missing — the PWA was not generated');

let precacheEntries = 0;
let precacheBytes = 0;
let precacheWoffCount = 0;
if (existsSync(swPath)) {
  const sw = readFileSync(swPath, 'utf8');
  expected(sw.length > 5_000, `dist/sw.js is only ${sw.length} bytes — workbox probably failed`);
  // workbox emits the manifest with unquoted keys: `{url:"assets/…",revision:null}`.
  const precacheUrls = [...sw.matchAll(/(?:^|[{,])url:"([^"]+)"/g)].map((m) => m[1]);
  precacheEntries = precacheUrls.length;
  // An installed shell must be able to open Explore and local chat without
  // having visited those routes or switched languages under an active worker.
  for (const chunk of ['ExploreAppRoute', 'ChatSurface', 'vendor-motion', 'vendor-markdown', 'vendor-highlight', 'si', 'ta']) {
    expected(precacheUrls.some(url => url.startsWith('assets/' + chunk + '-')), 'Missing offline chunk ' + chunk);
  }
  for (const globe of ['earth', 'moon', 'mars', 'luna']) {
    expected(precacheUrls.includes('images/orb-' + globe + '.webp'), 'Missing globe ' + globe);
  }
  for (const relUrl of precacheUrls) {
    if (relUrl.endsWith('.woff')) precacheWoffCount += 1;
    const target = join(dist, relUrl);
    if (existsSync(target)) precacheBytes += statSync(target).size;
  }
  // Low floor catches "precache became empty" without pinning exact count.
  expected(precacheEntries >= 90, `dist/sw.js precaches only ${precacheEntries} entries — the glob override may have broken workbox`);
  expected(precacheWoffCount === 0, `dist/sw.js precaches ${precacheWoffCount} legacy .woff file(s) — only .woff2 should be precached`);
  // English, Sinhala and Tamil are the only languages this app renders (Sinhala and
  // Tamil use Noto), so Inter's Cyrillic/Greek/Vietnamese subsets are dead weight in
  // the install budget. vite.config.ts excludes them; assert it stayed excluded.
  const deadSubsets = precacheUrls.filter((url) => /inter-(cyrillic|greek|vietnamese)/.test(url));
  expected(deadSubsets.length === 0, `dist/sw.js precaches ${deadSubsets.length} Inter subset(s) the UI cannot render: ${deadSubsets.join(', ')}`);
  // Installation artwork comes from the manifest at install time; precaching it
  // buys nothing offline and crowds out shell chunks.
  const iconPrecache = precacheUrls.filter((url) => /(^|\/)(brand\/icon-512|pwa-maskable-512x512)\.png$/.test(url));
  expected(iconPrecache.length === 0, `dist/sw.js precaches installation artwork: ${iconPrecache.join(', ')}`);
  expected(precacheBytes <= 4.5 * 1024 * 1024, `dist/sw.js precache is ${(precacheBytes / (1024 * 1024)).toFixed(2)} MiB (budget <= 4.50 MiB)`);
  // The denylist itself is asserted from vite.config.ts by
  // scripts/test-security-performance.mjs; here we only care that a real
  // Workbox worker was produced with automatic cache cleanup.
  expected(sw.includes('precacheAndRoute'), 'dist/sw.js does not register a precache route');
  expected(sw.includes('cleanupOutdatedCaches'), 'dist/sw.js does not enable cleanupOutdatedCaches');
}

/* -------------------------------------------------------------- registration */

const registerPath = join(dist, 'registerSW.js');
expected(existsSync(registerPath), 'dist/registerSW.js is missing — the PWA would never register');

/* ------------------------------------------------------------------- the HTML */

const htmlPath = join(dist, 'index.html');
let inlineScripts = 0;
if (existsSync(htmlPath)) {
  const html = readFileSync(htmlPath, 'utf8');
  const tags = [...html.matchAll(/<script\b[^>]*>/g)].map((match) => match[0]);
  expected(tags.length >= 2, `only ${tags.length} script tags in the built HTML`);
  inlineScripts = tags.filter((tag) => !/\bsrc=/.test(tag)).length;
  expected(inlineScripts === 0, `${inlineScripts} inline <script> tag(s) — production CSP is 'self' only, so they will not run`);
  expected(/src="\/theme-boot\.js"/.test(html), 'dist/index.html does not load /theme-boot.js');
  expected(/<script[^>]*src="\/registerSW\.js"/.test(html), 'dist/index.html does not load /registerSW.js');
}

/* -------------------------------------------------------------- static assets */

for (const asset of ['theme-boot.js', 'manifest.json', 'sw.js']) {
  expected(existsSync(join(dist, asset)), `dist/${asset} is missing`);
}

const manifestPath = join(dist, 'manifest.json');
if (existsSync(manifestPath)) {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expected(Boolean(manifest.name && manifest.short_name), 'dist/manifest.json missing name or short_name');
    expected(manifest.start_url === '/', 'dist/manifest.json start_url must be "/"');
    expected(manifest.display === 'standalone', 'dist/manifest.json display should be "standalone"');
    const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
    expected(icons.length >= 2, 'dist/manifest.json must declare at least 192px and 512px icons');
    for (const icon of icons) {
      const rel = String(icon.src || '').replace(/^\/+/, '');
      expected(Boolean(rel) && existsSync(join(dist, rel)), `manifest icon missing in dist/: ${icon.src}`);
    }
  } catch (err) {
    expected(false, `dist/manifest.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
}

const themeBoot = join(dist, 'theme-boot.js');
if (existsSync(themeBoot)) {
  const boot = readFileSync(themeBoot, 'utf8');
  expected(boot.includes('data-nova-theme'), 'theme-boot.js no longer resolves the palette');
}

/* ------------------------------------------------------------------- the report */

if (problems.length) {
  console.error('check:pwa — the production build is not shippable:\n');
  for (const problem of problems) console.error(`  • ${problem}`);
  process.exit(1);
}

const size = existsSync(swPath) ? (statSync(swPath).size / 1024).toFixed(1) : '?';
const precacheMiB = (precacheBytes / (1024 * 1024)).toFixed(2);
console.log(
  `check:pwa — ok: ${precacheEntries} precached entries (${precacheMiB} MiB, 0 .woff), no inline scripts, service worker ${size} kB.`,
);
