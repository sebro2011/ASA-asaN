#!/usr/bin/env node
/**
 * COSMORA — Optional Real-Browser E2E, Reflow & Accessibility QA Runner (Phase 8A)
 *
 * Uses Playwright + optional @axe-core/playwright when installed on a QA
 * workstation or browser-enabled CI runner. Never auto-downloads large browser
 * binaries, and never fabricates PASS results when no browser runtime exists.
 *
 * Usage:
 *   npm run test:e2e               # Run real-browser suite (or emit NOT MEASURED if unavailable)
 *   npm run test:e2e -- --probe    # Inspect Playwright/browser availability as JSON only
 *   npm run test:e2e -- --strict   # Exit non-zero if browser runtime is missing
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const require = createRequire(import.meta.url);
const ARTIFACTS = process.env.E2E_ARTIFACT_DIR || path.join(ROOT, 'test-results/browser');

export const E2E_ROUTES = [
  { id: 'home', path: '/' },
  { id: 'explore', path: '/explore' },
  { id: 'earth', path: '/explore/earth' },
  { id: 'ar', path: '/explore/ar' },
  { id: 'workspace', path: '/workspace' },
  { id: 'chat', path: '/chat' },
  { id: 'forge', path: '/forge' },
  { id: 'cosmovision', path: '/cosmovision' },
  { id: 'settings', path: '/settings' },
];

export const REFLOW_VIEWPORTS = [
  { label: 'desktop-100pct', width: 1280, height: 800 },
  { label: 'zoom-200pct-equiv', width: 640, height: 720 },
  { label: 'zoom-300pct-equiv', width: 427, height: 720 },
  { label: 'zoom-400pct-equiv', width: 320, height: 568 },
];

export async function probeBrowserCapability() {
  let playwrightModule = null;
  let playwrightPackage = null;
  for (const pkg of ['playwright', 'playwright-core']) {
    try {
      playwrightModule = await import(pkg);
      playwrightPackage = pkg;
      break;
    } catch {
      // Optional dependency not installed
    }
  }

  let axeAvailable = false;
  try {
    require.resolve('@axe-core/playwright');
    axeAvailable = true;
  } catch {
    axeAvailable = false;
  }

  let executablePath = null;
  if (playwrightModule?.chromium?.executablePath) {
    try {
      const candidate = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || playwrightModule.chromium.executablePath();
      if (candidate && existsSync(candidate)) {
        executablePath = candidate;
      }
    } catch {
      executablePath = null;
    }
  }

  return {
    playwrightInstalled: Boolean(playwrightModule),
    playwrightPackage,
    browserBinaryAvailable: Boolean(executablePath),
    executablePath,
    axeCoreInstalled: axeAvailable,
    distBuilt: existsSync(path.join(ROOT, 'dist', 'index.html')),
    status: playwrightModule && executablePath ? 'READY' : 'NOT MEASURED',
  };
}

async function startLocalProductionServer(port) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill('SIGTERM'); reject(new Error('Timed out waiting for local production server')); }, 15_000);
    const log = chunk => {
      mkdirSync(ARTIFACTS, { recursive: true });
      writeFileSync(path.join(ARTIFACTS, 'server.log'), chunk, { flag: 'a' });
    };
    child.stderr.on('data', log);
    child.stdout.on('data', (chunk) => {
      log(chunk);
      if (chunk.toString().includes(String(port))) {
        clearTimeout(timeout);
        resolve();
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Local production server exited prematurely with code ${code}`));
    });
  });

  return child;
}

// Use actual pointer hit-testing here: jsdom cannot detect a backdrop covering a
// dialog. Exercise both phone and tablet widths where the drawer is available.
async function checkWorkspaceOverlays(page, port, width) {
  await page.setViewportSize({ width, height: 720 });
  await page.goto(`http://127.0.0.1:${port}/workspace`, { waitUntil: 'domcontentloaded' });
  const menuButton = page.locator('.nova-topbar > button').first();
  const drawer = page.locator('[role="dialog"][aria-modal="true"]').first();
  await menuButton.click();
  await drawer.waitFor({ state: 'visible' });
  await drawer.locator('a[href="/chat"]').first().click();
  await page.waitForURL('**/chat');
  await drawer.waitFor({ state: 'hidden' });

  await menuButton.click();
  await drawer.waitFor({ state: 'visible' });
  await drawer.locator('button').first().click();
  await drawer.waitFor({ state: 'hidden' });

  await menuButton.click();
  await drawer.waitFor({ state: 'visible' });
  // The drawer is at most 320px wide, so this click is outside it.
  await page.mouse.click(width - 10, 360);
  await drawer.waitFor({ state: 'hidden' });

  await page.keyboard.press('Control+k');
  const palette = page.locator('[role="dialog"][aria-modal="true"]').first();
  await palette.waitFor({ state: 'visible' });
  const input = palette.locator('input[role="combobox"]');
  await input.click();
  await input.fill('settings');
  if (await input.inputValue() !== 'settings') throw new Error('Search input did not accept text');
  await page.keyboard.press('Escape');
  await palette.waitFor({ state: 'hidden' });
}

async function checkWelcome(page, port, width) {
  await page.setViewportSize({ width, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    await page.goto(`http://127.0.0.1:${port}/explore`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.removeItem('nasa_welcome_preference_v1');
      localStorage.setItem('i18nextLng', 'en');
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const dialog = page.locator('.welcome-screen[role="dialog"]');
    await dialog.waitFor({ state: 'visible' });
    const begin = dialog.locator('#welcome-begin');
    await begin.waitFor({ state: 'visible' });
    const layout = await dialog.evaluate((element) => ({
      overflow: element.scrollWidth - element.clientWidth,
      background: getComputedStyle(element.querySelector('.welcome-screen__art')).backgroundImage,
    }));
    if (layout.overflow > 1 || !layout.background.includes('welcome-cosmos.webp')) throw new Error(`Welcome artwork or reflow failed: ${JSON.stringify(layout)}`);
    if (await dialog.locator('.welcome-screen__skip').count()) throw new Error('Skip button must not be shown');
    await dialog.locator('input[type="checkbox"]').check();
    await begin.scrollIntoViewIfNeeded();
    const rect = await begin.boundingBox();
    if (!rect) throw new Error('Swipe control is not visible');
    const start = { x: rect.x + 32, y: rect.y + rect.height / 2 };
    // A mouse drag covers desktop; CDP touch events cover actual mobile pointer
    // capture and touch-action rather than dispatching synthetic DOM events.
    if (width === 320) {
      const cdp = await page.context().newCDPSession(page);
      try {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: rect.x + rect.width - 32, y: start.y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally { await cdp.detach(); }
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(rect.x + rect.width - 32, start.y, { steps: 12 });
      await page.mouse.up();
    }
    await dialog.waitFor({ state: 'hidden' });
    if (!(await page.evaluate(() => JSON.parse(localStorage.getItem('nasa_welcome_preference_v1') || '{}').showOnStartup))) throw new Error('Welcome opt-in was not saved');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await dialog.waitFor({ state: 'visible' });
    await dialog.locator('input[type="checkbox"]').uncheck();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    if (await page.evaluate(() => JSON.parse(localStorage.getItem('nasa_welcome_preference_v1') || '{}').showOnStartup !== false)) throw new Error('Escape did not save welcome opt-out');
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
}

// Exercise the archive against a deterministic image record, not a live NASA
// response. Hit-test the overlap: DOM-only tests cannot catch stacking bugs.
async function checkApodArchive(parentPage, port, width) {
  // Service-worker fetch interception bypasses Playwright fixtures. Isolate
  // this deterministic interaction test; the route sweep still exercises PWA.
  const context = await parentPage.context().browser().newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('nasa_welcome_preference_v1', JSON.stringify({ showOnStartup: false, dismissedAt: new Date().toISOString() }));
    localStorage.setItem('i18nextLng', 'en');
  });
  const page = await context.newPage();
  await page.setViewportSize({ width, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const apiPattern = '**/api/apod**';
  const imagePattern = '**/apod-test-image.svg';
  await page.route(apiPattern, async (route) => {
    const date = new URL(route.request().url()).searchParams.get('date') || new Date().toISOString().slice(0, 10);
    await route.fulfill({ json: { date, title: 'Test APOD', url: 'https://apod.nasa.gov/apod-test-image.svg', media_type: 'image', explanation: 'Test record' } });
  });
  await page.route(imagePattern, (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="navy"/></svg>' }));
  try {
    await page.goto(`http://127.0.0.1:${port}/explore/apod`, { waitUntil: 'domcontentloaded' });
    const image = page.locator('[data-testid="apod-image"]');
    await image.waitFor({ state: 'visible' });
    const trigger = page.getByRole('button', { name: 'Select NASA APOD date' });
    await trigger.click();
    const archive = page.getByRole('region', { name: 'NASA APOD Archive' });
    await archive.waitFor({ state: 'visible' });
    await archive.scrollIntoViewIfNeeded();
    const layout = await page.evaluate(() => {
      const popover = document.querySelector('[role="region"][aria-label="NASA APOD Archive"]');
      const imagePanel = document.querySelector('[data-testid="apod-image"]').closest('section');
      const p = popover.getBoundingClientRect();
      const i = imagePanel.getBoundingClientRect();
      const left = Math.max(p.left, i.left, 0), right = Math.min(p.right, i.right, innerWidth);
      const top = Math.max(p.top, i.top, 0), bottom = Math.min(p.bottom, i.bottom, innerHeight);
      const overlap = left < right && top < bottom;
      const hit = overlap && popover.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
      return { left: p.left, right: p.right, overflow: document.documentElement.scrollWidth - innerWidth, overlap, hit };
    });
    if (layout.left < -1 || layout.right > width + 1 || layout.overflow > 1) throw new Error(`Archive overflows viewport: ${JSON.stringify(layout)}`);
    if (width === 1280 && (!layout.overlap || !layout.hit)) throw new Error(`Archive is not on top of the image card: ${JSON.stringify(layout)}`);
    const selectors = archive.locator('select');
    await selectors.nth(1).selectOption('2024');
    await selectors.nth(0).selectOption('0');
    await archive.getByRole('button', { name: '9', exact: true }).click();
    if (await trigger.getAttribute('aria-expanded') !== 'false' || !(await trigger.textContent()).includes('2024-01-09')) throw new Error('Selecting a date did not update and close the archive');
    await trigger.click();
    await page.keyboard.press('Escape');
    if (await trigger.getAttribute('aria-expanded') !== 'false' || !(await trigger.evaluate((el) => document.activeElement === el))) throw new Error('Escape did not close the archive and restore focus');
  } finally {
    await page.screenshot({ path: path.join(ARTIFACTS, `apod-archive-${width}.png`), fullPage: true }).catch(() => {});
    await page.unroute(apiPattern);
    await page.unroute(imagePattern);
    await context.close();
  }
}

async function checkWorkspaceHome(page, port, width) {
  await page.setViewportSize({ width, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    await page.goto(`http://127.0.0.1:${port}/workspace`, { waitUntil: 'domcontentloaded' });
    const composer = page.locator('#nova-home-prompt');
    await composer.click();
    await composer.fill('Explore the night sky');
    if (await composer.inputValue() !== 'Explore the night sky') throw new Error('Home composer is not interactive');
    const state = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      videoPlaying: Boolean(document.querySelector('.nova-ambient video')),
      posterVisible: Boolean(document.querySelector('.nova-ambient img')),
    }));
    if (state.overflow > 1) throw new Error(`Home overflows by ${state.overflow}px`);
    if (state.videoPlaying || !state.posterVisible) throw new Error('Reduced motion must show the still poster instead of video');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => localStorage.setItem('nova_motion', 'full'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    const video = page.locator('.nova-ambient video');
    const control = page.locator('.nova-ambient__control');
    await video.waitFor({ state: 'attached' });
    // Establish playback before testing Pause; autoplay may race the first
    // click, especially while the mobile viewport is loading the MP4.
    await video.evaluate(element => element.play());
    await control.click();
    await page.waitForFunction(() => document.querySelector('.nova-ambient video')?.paused === true);
    await control.click();
    await page.waitForFunction(() => document.querySelector('.nova-ambient video')?.paused === false);
    await page.locator('#nova-home-prompt').click();
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
}

async function runSuite({ strict = false } = {}) {
  mkdirSync(ARTIFACTS, { recursive: true });
  const probe = await probeBrowserCapability();
  if (strict && !probe.axeCoreInstalled) throw new Error('Strict browser QA requires @axe-core/playwright.');
  if (probe.status !== 'READY') {
    const summary = {
      status: 'NOT MEASURED',
      reason: !probe.playwrightInstalled
        ? 'Playwright is not installed in this environment.'
        : 'No Chromium browser binary is installed for Playwright.',
      probe,
      installInstructions: [
        'npm install -D playwright @axe-core/playwright',
        'npx playwright install chromium',
        'npm run build && npm run test:e2e -- --strict',
      ],
    };
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = strict ? 2 : 0;
    return summary;
  }

  if (!probe.distBuilt) {
    throw new Error('dist/index.html missing — run `npm run build` before `npm run test:e2e`.');
  }

  const pw = await import(probe.playwrightPackage);
  let AxeBuilder = null;
  if (probe.axeCoreInstalled) {
    const axeMod = await import('@axe-core/playwright');
    AxeBuilder = axeMod.default || axeMod.AxeBuilder;
  }

  const port = 41700 + Math.floor(Math.random() * 1000);
  const server = await startLocalProductionServer(port);
  let browser;
  try { browser = await pw.chromium.launch({ headless: true, executablePath: probe.executablePath }); }
  catch (error) { server.kill('SIGTERM'); throw error; }

  const results = [];
  const overlayChecks = [];
  const homeChecks = [];
  const apodArchiveChecks = [];
  const welcomeChecks = [];
  let failures = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.tracing.start({ screenshots: true, snapshots: true });
    const page = await context.newPage();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Test actual pages in the route sweep; the welcome flow has its own checks.
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.setItem('nasa_welcome_preference_v1', JSON.stringify({ showOnStartup: false, dismissedAt: new Date().toISOString() })));

    for (const route of E2E_ROUTES) {
      const consoleErrors = [];
      const pageErrors = [];
      const cspViolations = [];

      const onConsole = (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          consoleErrors.push(text);
          if (/content security policy/i.test(text)) cspViolations.push(text);
        }
      };
      const onPageError = (err) => pageErrors.push(String(err));
      page.on('console', onConsole);
      page.on('pageerror', onPageError);

      await page.setViewportSize({ width: 1280, height: 800 });
      const response = await page.goto(`http://127.0.0.1:${port}${route.path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#root > *', { timeout: 10_000 });
      const title = await page.title();

      const reflowChecks = [];
      for (const vp of REFLOW_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        reflowChecks.push({
          ...vp,
          overflowPx: Math.max(0, overflow.scrollWidth - overflow.innerWidth),
        });
      }

      let axeViolations = null;
      if (AxeBuilder) {
        await page.setViewportSize({ width: 1280, height: 800 });
        const axeResult = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        axeViolations = axeResult.violations
          .filter((v) => v.impact === 'critical' || v.impact === 'serious')
          .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, html: n.html, failureSummary: n.failureSummary })) }));
      }

      page.off('console', onConsole);
      page.off('pageerror', onPageError);

      const routePassed =
        Boolean(response && response.status() === 200) &&
        pageErrors.length === 0 &&
        cspViolations.length === 0 &&
        reflowChecks.every((r) => r.overflowPx <= 1) &&
        (!axeViolations || axeViolations.length === 0);

      if (!routePassed) failures += 1;
      await page.screenshot({ path: path.join(ARTIFACTS, `${route.id}.png`), fullPage: true });
      results.push({
        route: route.path,
        status: routePassed ? 'PASS' : 'FAIL',
        httpStatus: response?.status() ?? null,
        title,
        consoleErrorCount: consoleErrors.length,
        pageErrors,
        cspViolations,
        reflowChecks,
        axeCriticalOrSerious: axeViolations,
      });
    }

    for (const width of [390, 800]) {
      try {
        await checkWorkspaceOverlays(page, port, width);
        overlayChecks.push({ width, status: 'PASS' });
      } catch (error) {
        failures += 1;
        overlayChecks.push({ width, status: 'FAIL', error: String(error) });
      }
    }
    for (const width of [320, 390, 1280]) {
      try {
        await checkWelcome(page, port, width);
        welcomeChecks.push({ width, status: 'PASS' });
      } catch (error) {
        failures += 1;
        welcomeChecks.push({ width, status: 'FAIL', error: String(error) });
      }
    }
    for (const width of [320, 1280]) {
      try {
        await checkApodArchive(page, port, width);
        apodArchiveChecks.push({ width, status: 'PASS' });
      } catch (error) {
        failures += 1;
        apodArchiveChecks.push({ width, status: 'FAIL', error: String(error) });
      }
    }
    for (const width of [320, 1280]) {
      try {
        await checkWorkspaceHome(page, port, width);
        homeChecks.push({ width, status: 'PASS' });
      } catch (error) {
        failures += 1;
        homeChecks.push({ width, status: 'FAIL', error: String(error) });
      }
    }
  } finally {
    for (const context of browser.contexts()) {
      await context.tracing.stop({ path: path.join(ARTIFACTS, 'trace.zip') }).catch(() => {});
    }
    await browser.close();
    server.kill('SIGTERM');
    await new Promise((resolve) => server.on('exit', resolve));
  }

  const report = {
    status: failures === 0 ? 'PASS' : 'FAIL',
    testedRoutes: results.length,
    failures,
    axeExecuted: Boolean(AxeBuilder),
    overlayChecks,
    homeChecks,
    apodArchiveChecks,
    welcomeChecks,
    results,
  };
  writeFileSync(path.join(ARTIFACTS, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (failures > 0) process.exitCode = 1;
  return report;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = new Set(process.argv.slice(2));
  if (args.has('--probe')) {
    const probe = await probeBrowserCapability();
    console.log(JSON.stringify(probe, null, 2));
  } else {
    try { await runSuite({ strict: args.has('--strict') }); }
    catch (error) {
      mkdirSync(ARTIFACTS, { recursive: true });
      writeFileSync(path.join(ARTIFACTS, 'failure.json'), JSON.stringify({ status: 'FAIL', error: String(error) }, null, 2));
      console.error(error);
      process.exitCode = 1;
    }
  }
}
