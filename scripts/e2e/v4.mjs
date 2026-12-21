/** Local production QA. Optional packages installed outside the app lockfile. */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
const require = createRequire(path.resolve(process.env.QA_MODULES || '.', 'package.json'));
const { chromium } = require('playwright-core');
const axe = require('axe-core');
const origin = 'http://127.0.0.1:' + Number(process.env.PORT || 4173);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const errors = [],
  access = [];
const pages = [
  'universe',
  'black-hole',
  'telescope',
  'nova',
  'mars',
  'time',
  'galaxy',
  'planet',
  'impact',
  'mission',
  'weather',
  'training',
  'waves',
  'sound',
  'community',
];
const failures = [];
try {
  const ctx = await browser.newContext({
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    viewport: { width: 1366, height: 900 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(e.message));
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const lab = (id) => p.getByLabel('All science labs').selectOption(id);
  const wait = async (id) => {
    await p.waitForFunction(
      (slug) =>
        location.hash === '#' + slug &&
        document.querySelector('.labs h3') &&
        !document.querySelector('.labs>p[role=status]'),
      id,
    );
    await p.waitForTimeout(140);
  };
  await p.goto(origin + '/explore/labs#universe');
  await btn('Play timeline').waitFor();
  await p.evaluate(axe.source);
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 900 });
    for (const id of pages) {
      await lab(id);
      await wait(id);
      const metrics = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      if (metrics[0] > metrics[1] + 1) failures.push([width, id, ...metrics]);
      if (width === 1366) {
        const v = await p.evaluate(async () =>
          (
            await window.axe.run('.labs', {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            })
          ).violations.map((x) => [x.id, x.nodes.map((n) => n.target).slice(0, 4)]),
        );
        if (v.length) access.push([id, ...v]);
      }
    }
    console.log('Reflow', width, pages.length, JSON.stringify(failures), 'axe', JSON.stringify(access));
  }
  await p.setViewportSize({ width: 1280, height: 860 });
  await lab('universe');
  await btn('Play timeline').waitFor();
  await btn('Play timeline').click();
  await btn('Pause timeline').click();
  await btn('Pin current run').click();
  await btn('Stellar collision').click();
  await btn('Run experiment').click();
  await p.getByText(/Contact · body1/).waitFor();
  assert.ok(await p.getByText(/Dashed reference/).isVisible());
  const [dl] = await Promise.all([p.waitForEvent('download'), btn('Passport JSON').click()]);
  assert.equal(dl.suggestedFilename(), 'universe-x.json');
  await p
    .locator('.labs input[type=file]')
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await p
    .getByRole('alert')
    .filter({ hasText: /passport/ })
    .waitFor();
  await p.locator('.labs input[type=file]').setInputFiles(await dl.path());
  await p.locator('.labs [role=alert]').waitFor({ state: 'detached' });
  for (const label of ['CSV', 'Report']) await Promise.all([p.waitForEvent('download'), btn(label).click()]);
  console.log('Orbit controls, collision, comparison, exports and import OK');
  await lab('nova');
  await p.getByText(/Stopped at contact/).waitFor();
  await p.locator('.labs textarea').last().fill('1,2,3');
  await p.getByText(/x̄ = 2/).waitFor();
  await p.getByLabel('Question').fill('Why is Mars red?');
  await btn('Ask on device').click();
  await p.locator('.labs [aria-live=polite] a').first().waitFor();
  for (const [lang, topic, answer] of [
    ['සිංහල', 'ආලෝක 384400 km', 'ආලෝකය එක් දිශාවකට'],
    ['தமிழ்', 'ஒளி 384400 km', 'ஒளியின் ஒருவழிப்'],
  ]) {
    await btn(lang).click();
    await p.locator('.labs textarea').first().fill(topic);
    await p.locator('.labs .bx-primary').first().click();
    await p.locator('.labs [aria-live=polite]').getByText(answer).first().waitFor();
  }
  await btn('English').click();
  await p.getByLabel('Question').fill('Asteroid impact');
  await btn('Suggest experiment').click();
  await p.getByText(/Device rules selected a method/).waitFor();
  await Promise.all([p.waitForEvent('download'), btn('Download research report').click()]);
  console.log('NOVA handoff, analysis, local answer and language controls OK');
  await lab('black-hole');
  await btn('Schwarzschild').click();
  await p.getByText(/Schwarzschild · nonrotating/).waitFor();
  await lab('telescope');
  await p.route('**/api/observatory/**', (route) => route.fulfill({ status: 502, body: '{}' }));
  await btn('Query Gaia DR3').click();
  await p.getByText(/Service unavailable/).waitFor();
  await p.route('https://aladin.cds.unistra.fr/**', (route) => route.abort());
  await p.route('https://alasky.cds.unistra.fr/**', (route) => route.abort());
  await btn('Near IR').click();
  await p.getByText(/Survey unavailable/).waitFor();
  await btn('Interactive Aladin Lite').click();
  assert.match(await p.locator('.labs iframe').getAttribute('src'), /2MASS/);
  await btn('Finder chart').click();
  await p.getByText('Export schedule').waitFor();
  await lab('mars');
  await p.locator('.bx-build').filter({ hasText: 'Extractor' }).click();
  await btn('Advance one sol').click();
  await p.getByText('Ares station · Sol 1').waitFor();
  if (await btn('Enable 3D').count()) await btn('Enable 3D').click();
  if (await btn('Use 2D plan').count()) {
    await p.locator('.bx-scene canvas').waitFor();
    await p.waitForTimeout(1100);
    console.log('3D canvas mounted', await p.locator('.bx-scene canvas').count());
    await btn('Use 2D plan').click();
  }
  await lab('training');
  for (const [count, name] of [
    [5, 'Coast'],
    [8, 'Brake'],
    [3, 'Coast'],
  ])
    for (let i = 0; i < count; i++) await btn(name).click();
  await p.getByText('Soft dock achieved').waitFor();
  await lab('sound');
  await btn('Play tone').click();
  await btn('Stop audio').click();
  await btn('Switch to light mode').click();
  await btn('Switch to dark mode').waitFor();
  await btn('Eco').click();
  assert.equal(await btn('Eco').getAttribute('aria-pressed'), 'true');
  console.log('Clock, survey outage, Mars, docking, audio, modes OK');
  await ctx.close();
  const offline = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await offline.newPage();
  await page.goto(origin + '/explore/labs#universe');
  // Prompt-mode service workers take control on the next navigation.
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active, null, {
    timeout: 45000,
  });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await offline.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Play timeline' }).waitFor();
  console.log('Offline PWA reload with worker integration OK');
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
  assert.deepEqual(access, []);
} finally {
  console.log('Uncaught page errors', errors);
  await browser.close();
}

const low = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--disable-webgl', '--disable-dev-shm-usage'],
});
try {
  const p = await low.newPage({
    serviceWorkers: 'block',
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    viewport: { width: 360, height: 800 },
  });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(origin + '/explore/labs#mars');
  const sites = p.getByRole('group', { name: 'Construction sites' });
  await sites.waitFor();
  assert.equal(await sites.getByRole('button').count(), 25);
  assert.equal(await p.locator('.bx-scene canvas').count(), 0);
  assert.equal(await p.getByRole('button', { name: 'Enable 3D' }).count(), 0);
  await p.getByRole('button', { name: 'Site 8 empty', exact: true }).tap();
  await p.locator('.bx-build').filter({ hasText: 'Extractor' }).tap();
  await p.getByRole('button', { name: 'Advance one sol' }).tap();
  await p.getByText('Ares station · Sol 1').waitFor();
  assert.deepEqual(errors, []);
  console.log('Mars touch controls without WebGL OK');
} finally {
  await low.close();
}
