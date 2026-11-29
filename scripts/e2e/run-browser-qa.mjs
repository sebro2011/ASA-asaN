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
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const require = createRequire(import.meta.url);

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
      const candidate = playwrightModule.chromium.executablePath();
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
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for local production server')), 15_000);
    child.stdout.on('data', (chunk) => {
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

async function runSuite({ strict = false } = {}) {
  const probe = await probeBrowserCapability();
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
  const browser = await pw.chromium.launch({ headless: true });

  const results = [];
  let failures = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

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
      await page.waitForSelector('#root', { timeout: 10_000 });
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
          .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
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
  } finally {
    await browser.close();
    server.kill('SIGTERM');
    await new Promise((resolve) => server.on('exit', resolve));
  }

  const report = {
    status: failures === 0 ? 'PASS' : 'FAIL',
    testedRoutes: results.length,
    failures,
    axeExecuted: Boolean(AxeBuilder),
    results,
  };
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
    await runSuite({ strict: args.has('--strict') });
  }
}
