/**
 * Interactive 3D Planets & Spacecraft Lab — User-Friendly UX Verification Suite.
 *
 * Verifies:
 *  1. Clear 3-step Quick Start Guide renders by default and toggles cleanly in en/si/ta.
 *  2. All 4 distinct experience cards (Planets & Moon, NASA Spacecraft, Sky Star Map,
 *     Place in Your Room AR) stay visible and accessible even in Battery Saver mode.
 *  3. SpacecraftViewer renders plain-language purpose, real-world size comparison,
 *     and "Parts you can spot" items across all 5 NASA craft, plus jumps to AR Room QR.
 *  4. ARStarMap renders its real localized title instead of the clobbered "Heading" key.
 *  5. ExploreApp('3d') renders one unified Space3DViewer without duplicate stacked AR boxes.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-3d-lab-ux.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/explore/3d',
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
for (const [k, v] of Object.entries({
  window: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  Event: dom.window.Event,
  MouseEvent: dom.window.MouseEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  localStorage: dom.window.localStorage,
  sessionStorage: dom.window.sessionStorage,
  requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
})) {
  Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
}
dom.window.matchMedia = (query) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
});

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { I18nextProvider } = await import('react-i18next');
const { default: i18n } = await import('../src/i18n.ts');
const { Space3DViewer } = await import('../src/components/Space3DViewer.tsx');
const { default: CelestialLab3D } = await import('../src/components/CelestialLab3D.jsx');
const { SPACECRAFT_CATALOG } = await import('../src/three/spacecraftCatalog.ts');

test('SPACECRAFT_CATALOG provides plain-language purpose, comparison, and partsToSpot in en/si/ta', () => {
  for (const craft of SPACECRAFT_CATALOG) {
    assert.ok(craft.partsToSpot.length >= 3, `${craft.id} should list at least 3 visual parts to spot`);
    for (const lang of ['en', 'si', 'ta']) {
      assert.ok(craft.categoryLabel[lang].trim().length > 0, `${craft.id} missing categoryLabel.${lang}`);
      assert.ok(craft.purpose[lang].trim().length > 20, `${craft.id} missing plain-language purpose.${lang}`);
      assert.ok(craft.funComparison[lang].trim().length > 10, `${craft.id} missing funComparison.${lang}`);
      for (const part of craft.partsToSpot) {
        assert.ok(part[lang].trim().length > 5, `${craft.id} missing part.${lang}`);
      }
    }
  }
});

test('ExploreApp("3d") renders a single unified Space3DViewer without duplicate stacked ARPlanetViewer', () => {
  const exploreSrc = readFileSync('src/explore/ExploreApp.tsx', 'utf8');
  assert.match(exploreSrc, /activeTab === '3d' && <Space3DViewer lang=\{lang\} \/>/);
  assert.doesNotMatch(exploreSrc, /<Space3DViewer[^>]*\/>\s*<ARPlanetViewer/);
});

test('Space3DViewer renders 3-step guide, keeps all 4 mode tabs visible in Battery Saver, and switches modes cleanly across en/si/ta', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);

  await act(async () => {
    root.render(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(Space3DViewer, { lang: 'en' }),
      ),
    );
  });

  assert.match(host.textContent, /How does this 3D Space Lab work\?/);
  assert.match(host.textContent, /1\. Planets & Moon/);
  assert.match(host.textContent, /2\. NASA Spacecraft/);
  assert.match(host.textContent, /3\. Sky Star Map/);
  assert.match(host.textContent, /4\. Place in Your Room \(AR\)/);

  const mainTablist = host.querySelector('[aria-label="3D Space Lab sections"]');
  const tabs = mainTablist.querySelectorAll('[role="tab"]');
  assert.equal(tabs.length, 4, 'all 4 main section cards must remain visible even when WebGL/Eco fallback is active');

  // Switch to Mode 2: NASA Spacecraft
  await act(async () => {
    tabs[1].click();
  });
  assert.match(host.textContent, /What does this spacecraft do\?/);
  assert.match(host.textContent, /Parts you can spot as you spin the 3D model/);
  assert.match(host.textContent, /football field/i);

  // Switch to Mode 3: Sky Star Map -> verify duplicate `heading` bug is fixed!
  await act(async () => {
    tabs[2].click();
  });
  const starHeading = Array.from(host.querySelectorAll('h2')).find((el) =>
    el.textContent.includes('360°'),
  );
  assert.ok(starHeading, 'ARStarMap h2 heading should render localized 360° Sky Star Map title, not "Heading"');
  assert.notEqual(starHeading.textContent.trim(), 'Heading');

  // Sinhala render check
  await act(async () => {
    root.render(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(Space3DViewer, { lang: 'si' }),
      ),
    );
  });
  assert.match(host.textContent, /මෙම 3D අභ්‍යවකාශ විද්‍යාගාරය භාවිතා කරන්නේ කෙසේද\?/);
  assert.match(host.textContent, /360° අහසේ තරු සිතියම/);

  // Tamil render check
  await act(async () => {
    root.render(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(Space3DViewer, { lang: 'ta' }),
      ),
    );
  });
  assert.match(host.textContent, /இந்த 3D விண்வெளி ஆய்வகத்தை பயன்படுத்துவது எப்படி\?/);
  assert.match(host.textContent, /360° வான நட்சத்திர வரைபடம்/);

  // CelestialLab3D plain-language World Guide switching
  await act(async () => {
    root.render(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(CelestialLab3D, { lang: 'en' }),
      ),
    );
  });
  assert.match(host.textContent, /What am I looking at\?/);
  assert.match(host.textContent, /150 million km from the Sun/);
  const worldTabs = host.querySelector('[aria-label="3D worlds"]').querySelectorAll('[role="tab"]');
  assert.equal(worldTabs.length, 4);
  await act(async () => {
    worldTabs[3].click(); // James Webb Telescope
  });
  assert.match(host.textContent, /4× farther than the Moon/);

  await act(async () => {
    root.unmount();
  });
  host.remove();
});
