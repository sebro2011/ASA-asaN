// Run after npm run build. QA_MODULES follows scripts/e2e/v4.mjs.
// Only upstream HTTP is replaced. React, API, cache, PDF and storage are real.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { createForgeRouter } from '../../server/forgeRoutes.ts';
import { local } from '../../src/i18n/forgeStudy.ts';
import { hypothesisForgeCopy } from '../../src/i18n/hypothesisForge.ts';
const require = createRequire(resolve(process.env.QA_MODULES || '.', 'package.json'));
const { chromium } = require('playwright-core'),
  axe = require('axe-core');
const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(
  '/api/forge',
  createForgeRouter({
    fetchImpl: async () => new Response(fs.readFileSync('scripts/fixtures/forge/power.json')),
    cache: new Map(),
  }),
);
app.use(express.static('dist'));
app.get('*', (req, res) => res.sendFile(resolve('dist/index.html')));
const server = app.listen(0, '127.0.0.1');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--disable-dev-shm-usage'],
});
const errors = [];
try {
  for (const [lang, width] of [
    ['en', 1280],
    ['si', 375],
    ['ta', 320],
  ]) {
    const w = local(lang),
      h = hypothesisForgeCopy[lang];
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((lang) => localStorage.setItem('i18nextLng', lang), lang);
    await page.goto('http://127.0.0.1:' + server.address().port + '/forge');
    const main = page.locator('.fg-main'),
      btn = (name) => main.getByRole('button', { name, exact: true }),
      next = async () => btn(w('next')).click();
    await main.waitFor();
    await page.addScriptTag({ content: axe.source });
    const check = async (step) => {
      const violations = await page.evaluate(async () =>
        (
          await window.axe.run('.forge', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })
        ).violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
      );
      if (violations.length) errors.push([lang, step, violations]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
      assert.equal(overflow, false, lang + ' ' + step + ' overflows');
      assert.ok((await main.boundingBox()).width >= (width > 850 ? 450 : width - 50), 'usable workflow width');
      assert.equal(await page.locator('.fg nav').isVisible(), width > 850);
      if (process.env.FORGE_PDF_QA)
        await page.screenshot({ path: process.env.FORGE_PDF_QA + '/' + lang + step + '.png' });
    };
    await check('start');
    assert.ok(await btn(w('next')).isDisabled());
    await main.locator('textarea').fill(w('question') + ' · T2M 2019-2023?');
    await main.locator('select').selectOption('earth-environment');
    await btn(w('next')).focus();
    await page.keyboard.press('Enter');
    await main.locator('input[type=number]').first().waitFor();
    assert.equal(await main.locator('h2').evaluate((node) => document.activeElement === node), true);
    await main.locator('input').first().fill('Sri Lanka');
    await main.locator('input[type=number]').first().fill('7.87');
    await main.locator('input[type=number]').last().fill('80.77');
    await main.locator('select').selectOption('month');
    await main.locator('input[type=date]').first().fill('2019-01-01');
    await main.locator('input[type=date]').last().fill('2023-12-31');
    await next();
    for (const [index, value] of ['time', 'temperature', 'positive'].entries())
      await main.locator('select').nth(index).selectOption(value);
    await next();
    for (const [index, value] of [
      'Temperature rises',
      'No trend',
      'Positive slope',
      'A measurable rise',
      'Monthly T2M',
      'Falling T2M',
    ].entries())
      await main.locator('textarea').nth(index).fill(value);
    await main.getByRole('checkbox').check();
    await check('builder');
    if (lang === 'en') {
      await btn('New hypothesis').click();
      await main.locator('textarea').first().fill('Independent alternative');
      await main.locator('summary').first().click();
      assert.equal(await main.locator('.fg-table tbody tr').first().locator('td').count(), 2);
      await main.getByRole('button', { name: /^H1/ }).click();
      assert.equal(await main.locator('textarea').first().inputValue(), 'Temperature rises');
      assert.ok((await main.locator('.fg-table').innerText()).includes('Independent alternative'));
    }
    await next();
    await main.locator('input[type=checkbox]:enabled').first().check();
    await next();
    await check('coverage');
    await next();
    await btn(h.hfRun).click();
    await main.locator('.fg-summary').waitFor();
    await check('quality');
    await next();
    await main.locator('summary').first().click();
    await main.locator('.recharts-surface').first().waitFor({ state: 'attached' });
    await check('advanced');
    await next();
    await main.locator('.fg-table').waitFor();
    await check('evidence');
    await next();
    const history = () => page.evaluate(() => localStorage.getItem('nova_forge_memory_v1'));
    const before = await history();
    await main.getByRole('checkbox').first().check();
    await main.locator('.fg-action input:not([type=checkbox])').first().fill('review only');
    assert.equal(await history(), before);
    await next();
    await check('passport');
    await page.route('**/api/forge/passport.pdf', (route) => route.fulfill({ status: 502, body: 'failed' }), {
      times: 1,
    });
    await btn(w('pdf')).click();
    await main.getByRole('alert').waitFor();
    const [file] = await Promise.all([page.waitForEvent('download'), btn(h.hfRetry + ' · PDF').click()]);
    assert.match(file.suggestedFilename(), /^NOVA-INV-.*-\d{4}-\d\d-\d\d\.pdf$/);
    assert.equal(
      fs
        .readFileSync(await file.path())
        .subarray(0, 5)
        .toString(),
      '%PDF-',
    );
    if (lang === 'en') {
      await main.locator('.fg-controls button').last().click();
      await next();
      await btn(h.hfRun).click();
      await main.locator('.fg-summary').waitFor();
      assert.equal(JSON.parse(await history()).investigations.length, 2);
      assert.deepEqual(JSON.parse(await history()).investigations[1], JSON.parse(before).investigations[0]);
      assert.ok(await main.getByText(/Version differences/).count());
    }
    await page.close();
    console.log(lang, width, 'workflow and real PDF download OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
