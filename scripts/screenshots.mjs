#!/usr/bin/env node
/**
 * COSMORA — README screenshot capture
 * ---------------------------------------------------------------------------
 * Regenerates the images in `docs/screenshots/` from a running build, so the
 * README gallery is never hand-made or stale.
 *
 * Follows the same rules as `scripts/e2e/run-browser-qa.mjs`: browser tooling is
 * optional, nothing is downloaded automatically, and the script says plainly
 * when it cannot capture instead of writing placeholder images.
 *
 * Usage:
 *   npm run dev                        # in one terminal (Vite + API on :3000)
 *   npm run screenshots                # in another
 *   BASE_URL=https://cosmorax.vercel.app npm run screenshots   # against production
 *
 * Requirements (one of):
 *   - `playwright` or `playwright-core` with a Chromium build installed
 *   - `puppeteer-core` with CHROME_PATH / PUPPETEER_EXECUTABLE_PATH set to a
 *     Chrome/Chromium binary (or `@sparticuz/chromium` installed)
 *
 * Notes
 *   - The welcome overlay is suppressed for every destination except the first
 *     shot, and dark theme + English are forced for a consistent gallery.
 *   - Live NASA feeds are optional: when the capture machine has no egress the
 *     affected panels render their documented offline states. Those states are
 *     real UI, not an error to be hidden — retake the shot against a networked
 *     build if the published image should show live data.
 */

import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const OUT_DIR = path.resolve(ROOT, process.env.SHOT_OUT || 'docs/screenshots');

/** Destinations published in the README, in gallery order. */
export const SHOTS = [
  {
    id: 'welcome',
    route: '/',
    label: 'First visit — welcome screen',
    waitMs: 7000,
    /** No seeded storage: this shot deliberately shows the first-visit overlay. */
    firstVisit: true,
  },
  { id: 'home', route: '/', label: 'Home — Earth hero', waitMs: 12000 },
  { id: 'science-labs', route: '/explore/labs', label: 'Science Labs — Universe X sandbox', waitMs: 14000 },
  { id: 'earth-lab', route: '/explore/earth', label: 'Earth Intelligence Lab', waitMs: 12000 },
  { id: 'orbital-tracking', route: '/explore/iss', label: 'Orbital tracking — ISS ground track', waitMs: 13000 },
  {
    id: 'space-lab-3d',
    route: '/explore/3d',
    label: '3D planets & spacecraft lab',
    waitMs: 14000,
    /** Skip the guide banner so the frame lands on the rendered planet. */
    scrollY: 840,
  },
  { id: 'nova-workspace', route: '/workspace', label: 'NOVA workspace — Mission Control', waitMs: 12000 },
];

const MOBILE_SHOT = { id: 'mobile-home', route: '/', label: 'Mobile home', waitMs: 12000 };

const DESKTOP_VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 1 };
const MOBILE_VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/** Force a stable, on-brand capture state: dark theme, English, no welcome overlay. */
function seedPreferences() {
  try {
    localStorage.setItem('nasa_welcome_preference_v1', JSON.stringify({ showOnStartup: false, dismissedAt: new Date().toISOString() }));
    localStorage.setItem('nova_theme', 'dark');
    localStorage.setItem('i18nextLng', 'en');
    localStorage.setItem('nasa_preferred_lang', 'en');
  } catch {
    /* blocked storage — the shot still renders with defaults */
  }
}

function resolveChromePath() {
  const fromEnv = process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH;
  if (fromEnv && existsSync(fromEnv)) return { path: fromEnv, source: 'env' };

  try {
    // Amazon-Linux builds (Lambda container / sandbox) need their libs on the
    // loader path; @sparticuz/chromium extracts both the binary and the libs.
    const lib = '/tmp/al2023/lib';
    const extra = existsSync(lib) ? `${lib}:/tmp/al2023` : '';
    if (extra && !String(process.env.LD_LIBRARY_PATH || '').includes('/tmp/al2023')) {
      process.env.LD_LIBRARY_PATH = [extra, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
    }
  } catch {
    /* not an AL2023 host */
  }
  return null;
}

async function importOptional(pkg) {
  try {
    return await import(pkg);
  } catch {
    return null;
  }
}

/** Prefer puppeteer-core (tiny) then Playwright; both are optional dev tooling. */
async function openBrowser() {
  const puppeteerCore = await importOptional('puppeteer-core');
  if (puppeteerCore) {
    const chromium = await importOptional('@sparticuz/chromium');
    const resolved = resolveChromePath();
    let executablePath = resolved?.path ?? process.env.PUPPETEER_EXECUTABLE_PATH ?? null;
    let args = ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'];
    if (!executablePath && chromium) {
      executablePath = await chromium.default.executablePath();
      args = [...chromium.default.args, ...args];
    }
    if (!executablePath) return null;
    const browser = await puppeteerCore.default.launch({ executablePath, args, headless: true });
    return { kind: 'puppeteer', browser };
  }

  const playwright = (await importOptional('playwright')) ?? (await importOptional('playwright-core'));
  if (playwright?.chromium) {
    const browser = await playwright.chromium.launch({ args: ['--no-sandbox', '--hide-scrollbars'] });
    return { kind: 'playwright', browser };
  }

  return null;
}

/** Scroll to the framing the shot asks for (optional). */
async function scrollTo(page, shot, wait) {
  if (!shot.scrollY) return;
  await page.evaluate((y) => window.scrollTo(0, y), shot.scrollY);
  await wait(4000);
}

async function capturePuppeteer(browser, shot, viewport, isFirst) {
  // One page per destination, reusing the default browser context: the first
  // shot needs untouched storage (first-visit welcome), the rest are seeded.
  const page = await browser.newPage();
  await page.setViewport(viewport);
  await page.evaluateOnNewDocument(shot.firstVisit ? () => {
    try { localStorage.clear(); } catch { /* blocked storage */ }
  } : seedPreferences);

  await page.goto(`${BASE_URL}${shot.route}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await new Promise((resolve) => setTimeout(resolve, shot.waitMs));
  await scrollTo(page, shot, (ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  const file = path.join(OUT_DIR, `${shot.id}.webp`);
  await page.screenshot({ path: file, type: 'webp', quality: 82 });
  const title = await page.title();
  await page.close();
  return { file, title, firstVisit: isFirst };
}

async function capturePlaywright(browser, shot, viewport, isFirst) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
    isMobile: Boolean(viewport.isMobile),
    hasTouch: Boolean(viewport.hasTouch),
    colorScheme: 'dark',
  });
  const page = await context.newPage();
  if (!shot.firstVisit) await page.addInitScript(seedPreferences);

  await page.goto(`${BASE_URL}${shot.route}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(shot.waitMs);
  await scrollTo(page, shot, (ms) => page.waitForTimeout(ms));

  const file = path.join(OUT_DIR, `${shot.id}.webp`);
  await page.screenshot({ path: file, type: 'webp', quality: 82 });
  const title = await page.title();
  await context.close();
  return { file, title, firstVisit: isFirst };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const opened = await openBrowser();
  if (!opened) {
    console.error(
      [
        'NOT CAPTURED — no browser runtime available.',
        '',
        'Install one of:',
        '  npm i -D puppeteer-core            # then set CHROME_PATH=/path/to/chrome',
        '  npm i -D playwright && npx playwright install chromium',
        '',
        'Nothing was written to docs/screenshots/.',
      ].join('\n'),
    );
    process.exitCode = 1;
    return;
  }

  let reachable = true;
  try {
    const res = await fetch(`${BASE_URL}/`, { redirect: 'follow' });
    reachable = res.ok;
    if (!reachable) console.warn(`warning: ${BASE_URL}/ answered ${res.status}`);
  } catch (error) {
    reachable = false;
    console.warn(`warning: could not reach ${BASE_URL} — ${String(error).slice(0, 120)}`);
  }
  if (!reachable) {
    console.error('NOT CAPTURED — start the app first: npm run dev');
    await opened.browser.close();
    process.exitCode = 1;
    return;
  }

  const capture = opened.kind === 'puppeteer' ? capturePuppeteer : capturePlaywright;
  const results = [];

  // SHOT_ONLY=home,earth-lab retakes a subset without touching the other files.
  const only = (process.env.SHOT_ONLY || '').split(',').map((id) => id.trim()).filter(Boolean);
  const wanted = (id) => only.length === 0 || only.includes(id);

  for (const [index, shot] of SHOTS.entries()) {
    if (!wanted(shot.id)) continue;
    process.stdout.write(`• ${shot.id.padEnd(17)} ${shot.route} → ${shot.id}.webp `);
    const result = await capture(opened.browser, shot, DESKTOP_VIEWPORT, index === 0);
    results.push({ ...shot, ...result });
    console.log('ok');
  }

  if (wanted(MOBILE_SHOT.id)) {
    process.stdout.write(`• ${MOBILE_SHOT.id.padEnd(17)} ${MOBILE_SHOT.route} → ${MOBILE_SHOT.id}.webp `);
    results.push({ ...MOBILE_SHOT, ...(await capture(opened.browser, MOBILE_SHOT, MOBILE_VIEWPORT, false)) });
    console.log('ok');
  }

  await opened.browser.close();

  console.log(`\n${results.length} screenshots written to ${path.relative(ROOT, OUT_DIR)}/ (driver: ${opened.kind})`);
  for (const result of results) console.log(`  ${path.relative(ROOT, result.file)} — ${result.label}`);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  main().catch((error) => {
    console.error('Screenshot capture failed:', error);
    process.exitCode = 1;
  });
}
