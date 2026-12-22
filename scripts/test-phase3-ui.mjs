/**
 * Phase 3 UI contract & DOM behaviour tests:
 *  1. Navigation rendering, active route indicators, breadcrumbs & mobile nav ergonomics
 *  2. Hero & shell consolidation (Liquid Glass classes, no inline rogue backdropFilter)
 *  3. Modal keyboard navigation, focus trap, focus restoration, Escape & scroll-lock cleanup
 *  4. All 7 Phase 3 overlay decisions (5 migrated to GlassModal, 2 full-viewport hardened)
 *  5. Mobile touch-target regression guards (MobileTabBar, ChatSurface, ImageryMap, AppHeader)
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase3-ui.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'https://cosmora.local/',
  });
  const keys = [
    'window',
    'document',
    'HTMLElement',
    'SVGElement',
    'Element',
    'Node',
    'Event',
    'KeyboardEvent',
    'MouseEvent',
    'CustomEvent',
    'MutationObserver',
    'getComputedStyle',
  ];
  const prev = {};
  for (const k of keys) {
    prev[k] = globalThis[k];
    globalThis[k] = dom.window[k];
  }
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });

  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  dom.window.requestAnimationFrame = globalThis.requestAnimationFrame;
  dom.window.cancelAnimationFrame = globalThis.cancelAnimationFrame;

  dom.window.matchMedia = () => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });

  // JSDOM doesn't lay out boxes, so give interactive nodes non-zero dimensions for useFocusTrap.
  Object.defineProperty(dom.window.HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get() {
      return 100;
    },
  });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      return 40;
    },
  });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value() {
      return { width: 100, height: 40, top: 0, left: 0, right: 100, bottom: 40 };
    },
  });

  return {
    dom,
    cleanup() {
      for (const k of keys) {
        if (prev[k] === undefined) delete globalThis[k];
        else globalThis[k] = prev[k];
      }
      if (prevNavigator) Object.defineProperty(globalThis, 'navigator', prevNavigator);
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.cancelAnimationFrame = prevCancelRaf;
      dom.window.close();
    },
  };
}

test('Navigation & shell source invariants: no duplicate scroll lock, no rogue inline backdropFilter, breadcrumbs present', () => {
  const appHeader = read('src/ui/AppHeader.tsx');
  assert.ok(!appHeader.includes('document.body.style.overflow'), 'AppHeader must delegate scroll lock solely to useBodyScrollLock');
  assert.ok(appHeader.includes('useBodyScrollLock(mobileOpen)'), 'AppHeader keeps ref-counted useBodyScrollLock');
  assert.ok(appHeader.includes('lg-nav'), 'AppHeader uses centralized lg-nav Liquid Glass class');
  assert.ok(appHeader.includes('aria-current={active ? \'page\' : undefined}'), 'AppHeader exposes aria-current on active navigation items');

  const commandPalette = read('src/app/CommandPalette.tsx');
  assert.ok(!commandPalette.includes('backdropFilter'), 'CommandPalette must not bypass Liquid Glass with inline backdropFilter');
  assert.ok(commandPalette.includes('lg-modal'), 'CommandPalette uses centralized lg-modal surface');
  assert.ok(commandPalette.includes('lg-backdrop'), 'CommandPalette uses centralized lg-backdrop scrim');

  const topBar = read('src/app/TopBar.tsx');
  assert.ok(
    topBar.includes("aria-label={t('navBreadcrumb', 'Breadcrumb')}"),
    'TopBar renders localized semantic Breadcrumb navigation',
  );
  assert.ok(topBar.includes('aria-current="page"'), 'TopBar marks active route with aria-current="page"');

  const exploreApp = read('src/explore/ExploreApp.tsx');
  assert.ok(
    exploreApp.includes("aria-label={t('navBreadcrumb', 'Breadcrumb')}"),
    'ExploreApp renders localized semantic Breadcrumb navigation on sub-pages',
  );
  assert.ok(exploreApp.includes('aria-current="page"'), 'ExploreApp marks current destination in breadcrumb');

  const mobileDrawer = read('src/app/MobileDrawer.tsx');
  assert.ok(mobileDrawer.includes('lg-backdrop') && mobileDrawer.includes('lg-elevated'), 'MobileDrawer uses Liquid Glass classes');
});

test('workspace overlay backdrops are explicitly layered below their interactive panels', () => {
  for (const [file, panelClass] of [
    ['src/app/MobileDrawer.tsx', 'lg-elevated'],
    ['src/app/CommandPalette.tsx', 'lg-modal'],
  ]) {
    const source = read(file);
    assert.match(source, /className="lg-backdrop[^"\n]*\bz-0\b/, `${file}: backdrop is at local z-index 0`);
    assert.match(source, new RegExp(`className="[^"\\n]*\\b${panelClass}\\b[^"\\n]*\\bz-10\\b`), `${file}: panel is above backdrop`);
  }
});

test('workspace navigation refresh preserves active states and respects reduced motion', () => {
  const css = read('src/styles/workspace.css');
  const drawer = read('src/app/MobileDrawer.tsx');
  const mobileBar = read('src/app/MobileBar.tsx');
  assert.ok(drawer.includes('nova-drawer') && !drawer.includes("animation: 'nova-drawer-in"));
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*?:root:not\(\[data-nova-motion='reduced'\]\) \[data-state='open'\] > \.nova-drawer/);
  assert.match(css, /\[data-state='closing'\] > \.nova-drawer/);
  assert.ok(drawer.includes('inert={!open}'), 'closing animation is not interactive');
  assert.match(css, /\.nova-mobile-bar__item\[aria-current='page'\]/);
  assert.ok(mobileBar.includes('aria-expanded={menuOpen}'));
});

test('Hero consolidation preserves scientific honesty while applying Liquid Glass surfaces', () => {
  const hero = read('src/pages/home/Hero.tsx');
  assert.ok(hero.includes('lg-surface') && hero.includes('lg-btn'), 'HomeHero uses centralized Liquid Glass surfaces');
  assert.ok(hero.includes('PosterEarth') && hero.includes('OrbitalEarth'), 'HomeHero preserves lazy OrbitalEarth + PosterEarth fallback');

  const signalStrip = read('src/pages/home/SignalStrip.tsx');
  assert.ok(signalStrip.includes('lg-panel') && signalStrip.includes('lg-specular'), 'SignalStrip uses Liquid Glass panel + specular rim');

  const homeSurface = read('src/workspace/home/HomeSurface.tsx');
  assert.ok(homeSurface.includes('lg-panel') && homeSurface.includes('lg-specular'), 'NOVA HomeSurface hero uses adaptive Liquid Glass panel');
  assert.ok(homeSurface.includes('aria-labelledby="nova-home-greeting"'), 'NOVA HomeSurface hero has explicit accessible landmark heading');
});

test('home ambient video retains its poster, controls and reduced-motion preferences', () => {
  const home = read('src/workspace/home/HomeSurface.tsx');
  const video = read('src/workspace/home/NovaAmbientVideo.tsx');
  const css = read('src/styles/workspace.css');
  assert.match(home, /<NovaAmbientVideo/);
  assert.match(home, /id="nova-home-greeting"/);
  assert.match(home, /<HomeComposer/);
  assert.match(video, /!reducedMotion && !systemReducedMotion/);
  assert.match(video, /poster="\/media\/nova-ai-poster\.jpg"/);
  assert.match(video, /autoPlay[\s\S]*?muted[\s\S]*?loop[\s\S]*?playsInline/);
  assert.match(video, /wsHomePauseVideo/);
  assert.match(css, /\.nova-ambient__media\s*\{[^}]*pointer-events:\s*none/s);
});

test('All 7 Phase 3 overlays match migration & preservation decisions without breaking AR/WebXR/PWA', () => {
  // 5 components (6 dialogs) migrated to GlassModal
  const migrated = [
    ['src/components/AsteroidRadar.jsx', 'bg-surface/60/40'],
    ['src/components/ArModelViewer.jsx', null],
    ['src/components/ARStarMap.jsx', null],
    ['src/components/NASANewsExplorer.jsx', null],
    ['src/components/PWAInstallButton.tsx', null],
  ];
  for (const [file, forbidden] of migrated) {
    const src = read(file);
    assert.ok(src.includes("from '../ui/GlassModal'"), `${file} imports centralized GlassModal`);
    assert.ok(src.includes('<GlassModal'), `${file} renders <GlassModal>`);
    if (forbidden) {
      assert.ok(!src.includes(forbidden), `${file} removed broken utility token "${forbidden}"`);
    }
  }

  // Verify specialized AR/WebXR/PWA mechanics remain completely intact
  const arModel = read('src/components/ArModelViewer.jsx');
  assert.ok(arModel.includes('<model-viewer'), 'ArModelViewer preserves native <model-viewer> WebXR/AR element');
  const pwa = read('src/components/PWAInstallButton.tsx');
  assert.ok(pwa.includes('usePWAInstall'), 'PWAInstallButton preserves beforeinstallprompt hook');
  const arStarMap = read('src/components/ARStarMap.jsx');
  const glassModalCount = (arStarMap.match(/<GlassModal\b/g) || []).length;
  assert.equal(glassModalCount, 2, 'ARStarMap migrates both Snapshot Preview and Scientific Dossier modals to GlassModal');

  // 2 specialized full-viewport overlays preserved & hardened
  const welcome = read('src/components/WelcomeScreen.tsx');
  assert.ok(welcome.includes('useBodyScrollLock(true)') && welcome.includes('useFocusTrap(true'), 'WelcomeScreen uses ref-counted scroll lock + focus trap');
  assert.ok(!welcome.includes('document.body.style.overflow'), 'WelcomeScreen removed raw body.style.overflow mutation');
  const welcomeCss = read('src/styles/welcome.css');
  assert.match(welcome, /welcome-screen__art[^>]*aria-hidden="true"/, 'WelcomeScreen artwork remains decorative');
  assert.match(welcomeCss, /\.welcome-screen\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0/s, 'WelcomeScreen remains a full-viewport overlay');
  assert.match(welcomeCss, /welcome-cosmos\.webp/, 'WelcomeScreen uses a static local illustration');

  const apod = read('src/components/ApodViewer.tsx');
  assert.ok(apod.includes('useBodyScrollLock(hdOpen)') && apod.includes('useFocusTrap(hdOpen'), 'ApodViewer lightbox adds ref-counted scroll lock + focus trap');
  assert.ok(apod.includes('data-testid="apod-lightbox-image"'), 'ApodViewer preserves full-resolution lightbox media contract');
});

test('Mobile ergonomics: legible labels & enlarged touch targets across mobile nav, chat rename, and Earth Lab HUD', () => {
  const mobileTabBar = read('src/ui/MobileTabBar.tsx');
  assert.ok(!mobileTabBar.includes('text-[8px]'), 'MobileTabBar removed illegible 8px font size');
  assert.ok(mobileTabBar.includes('min-h-[48px]'), 'MobileTabBar enforces >=48px touch target height');
  assert.ok(mobileTabBar.includes('h-10 w-10'), 'MobileTabBar sheet close button is >=40x40px');
  assert.ok(mobileTabBar.includes('lg-nav'), 'MobileTabBar uses Liquid Glass nav surface');

  const mobileBar = read('src/app/MobileBar.tsx');
  assert.ok(mobileBar.includes('min-h-[48px]') && mobileBar.includes('lg-nav'), 'Workspace MobileBar enforces >=48px touch targets and lg-nav');

  const chatSurface = read('src/workspace/chat/ChatSurface.tsx');
  assert.ok(!chatSurface.includes('nova-icon-btn h-6 w-6'), 'ChatSurface upgraded 24x24px rename buttons');
  assert.ok(chatSurface.includes('h-9 w-9 shrink-0 sm:h-7 sm:w-7'), 'ChatSurface rename controls use responsive 36px mobile targets');

  const imageryMap = read('src/components/earth/ImageryMap.tsx');
  assert.ok(!imageryMap.includes('earth-map-hud-btn p-1.5'), 'ImageryMap upgraded 28x28px HUD buttons');
  assert.ok(imageryMap.includes('earth-map-hud-btn grid h-10 w-10'), 'ImageryMap HUD buttons use 40x40px mobile touch targets');
});

test('DOM: GlassModal traps Tab/Shift+Tab, locks body scroll, dismisses on Escape, cleans up lock, and restores focus to trigger', async () => {
  const { dom, cleanup } = setupDom();
  try {
    const { GlassModal } = await import('../src/ui/GlassModal.tsx');

    function Harness() {
      const [open, setOpen] = useState(false);
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          { type: 'button', id: 'open-trigger', onClick: () => setOpen(true) },
          'Open Dossier',
        ),
        React.createElement(
          GlassModal,
          { open, onClose: () => setOpen(false), title: 'NEO Dossier', closeLabel: 'Close dossier' },
          React.createElement(
            'div',
            null,
            React.createElement('button', { type: 'button', id: 'inside-first' }, 'Action 1'),
            React.createElement('button', { type: 'button', id: 'inside-last' }, 'Action 2'),
          ),
        ),
      );
    }

    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(Harness));
    });

    const trigger = dom.window.document.getElementById('open-trigger');
    trigger.focus();
    assert.equal(dom.window.document.activeElement, trigger);

    // Open modal
    await act(async () => {
      trigger.click();
      await new Promise((r) => setTimeout(r, 20));
    });

    const dialog = dom.window.document.querySelector('[role="dialog"]');
    assert.ok(dialog, 'GlassModal mounts role="dialog"');
    assert.equal(dialog.getAttribute('aria-modal'), 'true');
    assert.equal(dom.window.document.body.style.overflow, 'hidden', 'body scroll is locked while open');
    assert.ok(dialog.contains(dom.window.document.activeElement), 'focus moved inside dialog on open');

    // Tab forward from last focusable wraps to first focusable inside dialog
    const lastBtn = dom.window.document.getElementById('inside-last');
    const closeBtn = dialog.querySelector('button[aria-label="Close dossier"]');
    lastBtn.focus();
    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    });
    assert.equal(dom.window.document.activeElement, closeBtn, 'Tab wraps from last focusable to first focusable inside modal');

    // Shift+Tab from first focusable wraps to last focusable inside dialog
    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    });
    assert.equal(dom.window.document.activeElement, lastBtn, 'Shift+Tab wraps from first focusable to last focusable inside modal');

    // Escape closes modal, unlocks body scroll, and restores focus to original trigger
    await act(async () => {
      dom.window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
    });

    assert.equal(dom.window.document.querySelector('[role="dialog"]'), null, 'Escape closes modal');
    assert.equal(dom.window.document.body.style.overflow, '', 'body scroll lock cleanly released on close');
    assert.equal(dom.window.document.activeElement, trigger, 'focus cleanly restored to invoking trigger button');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('DOM: TopBar breadcrumb, MobileTabBar active indicators, and AppHeader dropdowns render accurately', async () => {
  const { dom, cleanup } = setupDom();
  try {
    const i18nMod = await import('../src/i18n.ts');
    const i18n = i18nMod.default;
    const { default: TopBar } = await import('../src/app/TopBar.tsx');
    const { default: MobileTabBar } = await import('../src/ui/MobileTabBar.tsx');
    const { default: AppHeader } = await import('../src/ui/AppHeader.tsx');

    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);

    // 1. TopBar breadcrumb + active title
    await act(async () => {
      root.render(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(TopBar, {
            route: { name: 'chat' },
            isMobile: false,
            showMenuButton: false,
            onOpenMenu: () => {},
            onOpenCommand: () => {},
          }),
        ),
      );
    });
    const breadcrumb = dom.window.document.querySelector('nav[aria-label="Breadcrumb"]');
    assert.ok(breadcrumb, 'TopBar renders Breadcrumb nav');
    assert.ok(breadcrumb.querySelector('[aria-current="page"]'), 'TopBar marks current page in breadcrumb');

    // 2. MobileTabBar active tab + aria-current
    await act(async () => {
      root.render(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(MobileTabBar, {
            activeTab: 'space-shorts',
            lang: 'en',
            onTabChange: () => {},
          }),
        ),
      );
    });
    const mobileLabel = i18n.t('navPrimaryMobile');
    assert.equal(mobileLabel, 'Primary mobile navigation');
    const activeMobileTab = dom.window.document.querySelector(`nav[aria-label="${mobileLabel}"] button[aria-current="page"]`);
    assert.ok(activeMobileTab, 'MobileTabBar sets aria-current="page" on active destination');
    assert.equal(activeMobileTab.getAttribute('aria-label'), 'CosmoVision');

    // 3. AppHeader active group + dropdown aria-current="page"
    await act(async () => {
      root.render(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(AppHeader, {
            activeTab: 'apod',
            lang: 'en',
            onTabChange: () => {},
          }),
        ),
      );
    });
    const header = dom.window.document.querySelector('header');
    assert.ok(header && header.className.includes('lg-nav'), 'AppHeader renders with lg-nav class');

    const groupBtn = Array.from(header.querySelectorAll('nav button[aria-haspopup="menu"]'))[0];
    assert.ok(groupBtn, 'AppHeader renders grouped dropdown trigger');
    await act(async () => {
      groupBtn.click();
    });
    const activeMenuItem = header.querySelector('[role="menuitem"][aria-current="page"]');
    assert.ok(activeMenuItem, 'AppHeader dropdown marks active route item with aria-current="page"');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});
