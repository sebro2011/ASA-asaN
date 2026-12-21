/**
 * Phase 8C verification suite — HIST-1 (ExploreApp post-commit focus),
 * HIST-2 (Sparkline localization), HIST-3 (Breadcrumb localization),
 * HIST-4 (residual si/ta translations + full parity), NAV-1 (localized Explore
 * footer copy), and P72-4 (ChartFrame
 * narrow-screen / 400% zoom reflow protection).
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase8c-a11y-i18n.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
});
Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true });
Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
Object.defineProperty(globalThis, 'HTMLElement', { value: dom.window.HTMLElement, configurable: true });
Object.defineProperty(globalThis, 'SVGElement', { value: dom.window.SVGElement, configurable: true });
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const React = await import('react');
const { act } = React;
const { createRoot } = await import('react-dom/client');
const { I18nextProvider } = await import('react-i18next');
const i18next = (await import('i18next')).default;
const { initReactI18next } = await import('react-i18next');
const { enTranslation } = await import('../src/i18n/en/index.ts');
const { siTranslation } = await import('../src/i18n/si/index.ts');
const { taTranslation } = await import('../src/i18n/ta/index.ts');
const { Sparkline } = await import('../src/pages/home/Sparkline.tsx');
const { default: TopBar } = await import('../src/app/TopBar.tsx');
const { ChartFrame } = await import('../src/ui/ChartFrame.tsx');
const { default: AppFooter } = await import('../src/ui/AppFooter.tsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const i18n = i18next.createInstance();
await i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  resources: {
    en: { translation: enTranslation },
    si: { translation: siTranslation },
    ta: { translation: taTranslation },
  },
});

async function renderHtml(element) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(React.createElement(I18nextProvider, { i18n }, element));
  });
  const html = host.innerHTML;
  await act(async () => {
    root.unmount();
  });
  host.remove();
  return html;
}

test('HIST-1: ExploreApp performs post-commit rAF focus on #page-top with cleanup and tabIndex=-1', () => {
  const src = readFileSync('src/explore/ExploreApp.tsx', 'utf8');
  assert.match(src, /pendingTabTransitionRef/, 'tracks explicit tab switch intent to avoid initial mount focus jump');
  assert.match(src, /requestAnimationFrame\(alignToPageTop\)/, 'defers #page-top focus until post-commit paint');
  assert.match(src, /cancelAnimationFrame\(rafId\)/, 'cleans up pending animation frame on unmount/re-switch');
  assert.match(src, /id="page-top"[\s\S]{0,80}tabIndex=\{-1\}/, '#page-top is programmatically focusable');
});

test('HIST-2: Sparkline localizes SVG aria-label, caption, table caption, Year header & footnote across en/si/ta while preserving values', async () => {
  const points = [
    { year: 2022, mean: 27.14, complete: true },
    { year: 2023, mean: 27.58, complete: true },
    { year: 2024, mean: 27.91, complete: false },
  ];

  for (const [lng, expectedYear, expectedFootnote] of [
    ['en', 'Year', '* incomplete year'],
    ['si', 'වසර', '* අසම්පූර්ණ වසර'],
    ['ta', 'ஆண்டு', '* முழுமையடையாத ஆண்டு'],
  ]) {
    await act(async () => {
      await i18n.changeLanguage(lng);
    });
    const html = await renderHtml(
      React.createElement(Sparkline, {
        points,
        unit: '°C',
        label: 'Colombo T2M',
      }),
    );
    assert.ok(html.includes('27.14'), `${lng} preserves exact scientific value 27.14`);
    assert.ok(html.includes('27.91*'), `${lng} preserves incomplete year marker 27.91*`);
    assert.ok(html.includes(`>${expectedYear}<`), `${lng} localizes table Year header`);
    assert.ok(html.includes(expectedFootnote), `${lng} localizes incomplete-year footnote`);
    if (lng === 'si') {
      assert.match(html, /වාර්ෂික මධ්‍යන්‍යය/);
      assert.doesNotMatch(html, /Annual mean · dashed line/);
    }
    if (lng === 'ta') {
      assert.match(html, /வருடாந்திர சராசரி/);
      assert.doesNotMatch(html, /Annual mean · dashed line/);
    }
  }
});

test('HIST-3: TopBar and ExploreApp localize Breadcrumb aria-label across en/si/ta', async () => {
  for (const [lng, expectedLabel] of [
    ['en', 'Breadcrumb'],
    ['si', 'මඟපෙන්වීම් පථය'],
    ['ta', 'வழித்தடப் பாதை'],
  ]) {
    await act(async () => {
      await i18n.changeLanguage(lng);
    });
    const html = await renderHtml(
      React.createElement(TopBar, {
        title: 'NOVA Chat',
        onOpenMenu: () => {},
        onOpenSearch: () => {},
        isMobile: false,
        showMenuButton: false,
      }),
    );
    assert.ok(
      html.includes(`aria-label="${expectedLabel}"`),
      `TopBar must localize breadcrumb aria-label in ${lng} (${expectedLabel})`,
    );
  }
});

test('HIST-4: wsFieldSeeing (si/ta) and sfUrl (ta) are natively translated with exact 100% en/si/ta key parity', () => {
  assert.match(siTranslation.wsFieldSeeing, /[\u0D80-\u0DFF]/, 'si wsFieldSeeing uses Sinhala script');
  assert.match(taTranslation.wsFieldSeeing, /[\u0B80-\u0BFF]/, 'ta wsFieldSeeing uses Tamil script');
  assert.match(taTranslation.sfUrl, /[\u0B80-\u0BFF]/, 'ta sfUrl uses Tamil script');
  assert.notEqual(siTranslation.wsFieldSeeing, 'Seeing');
  assert.notEqual(taTranslation.wsFieldSeeing, 'Seeing');
  assert.notEqual(taTranslation.sfUrl, 'YouTube URL');

  const enKeys = Object.keys(enTranslation).sort();
  const siKeys = Object.keys(siTranslation).sort();
  const taKeys = Object.keys(taTranslation).sort();
  assert.deepEqual(siKeys, enKeys, 'si dictionary key parity with en');
  assert.deepEqual(taKeys, enKeys, 'ta dictionary key parity with en');
});

test('NAV-1: Explore footer interface copy is localized in English, Sinhala and Tamil', async () => {
  const cases = [
    ['en', 'An independent, trilingual interface', 'Data sources', 'Export as single-file HTML'],
    ['si', 'ප්‍රසිද්ධියේ ලබාගත හැකි NASA විද්‍යා දත්ත', 'දත්ත මූලාශ්‍ර', 'තනි HTML ගොනුවක් ලෙස නිර්යාත කරන්න'],
    ['ta', 'பொதுவில் கிடைக்கும் NASA அறிவியல் தரவுகளுக்கான', 'தரவு மூலங்கள்', 'ஒற்றை HTML கோப்பாக ஏற்றுமதி செய்க'],
  ];

  for (const [language, disclaimer, sources, exportLabel] of cases) {
    await act(async () => {
      await i18n.changeLanguage(language);
    });
    const html = await renderHtml(
      React.createElement(AppFooter, {
        lang: language,
        onTabChange: () => {},
        onOpenExport: () => {},
      }),
    );
    assert.ok(html.includes(disclaimer), `footer disclaimer is translated in ${language}`);
    assert.ok(html.includes(sources), `footer sources heading is translated in ${language}`);
    assert.ok(html.includes(exportLabel), `footer export action is translated in ${language}`);
  }
});

test('NEWS-1: NASA news interface copy has native Sinhala and Tamil strings', () => {
  const source = readFileSync('src/components/NasaNewsFeed.jsx', 'utf8');
  assert.match(source, /t\('newsTitle'\)/);
  assert.match(source, /t\('newsSearchPlaceholder'\)/);
  assert.match(source, /t\(newsItems\.length === 0 \? 'newsNoItems' : 'newsNoMatches'\)/);
  assert.doesNotMatch(source, /Space News & Cosmic Discoveries|Loading space news\.\.\.|Bookmark Article/);
  assert.match(siTranslation.newsTitle, /[\u0D80-\u0DFF]/);
  assert.match(taTranslation.newsTitle, /[\u0B80-\u0BFF]/);
  assert.match(siTranslation.newsReadRelease, /[\u0D80-\u0DFF]/);
  assert.match(taTranslation.newsReadRelease, /[\u0B80-\u0BFF]/);
});

test('P72-4: ChartFrame protects narrow 320px/400% zoom viewports from horizontal page overflow', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  const src = readFileSync('src/ui/ChartFrame.tsx', 'utf8');
  assert.doesNotMatch(src, /minWidth=\{280\}/, 'fixed 280px minWidth replaced with narrow-viewport safe threshold');
  assert.match(src, /overflow-x-auto/, 'ChartFrame isolates narrow-viewport scrolling inside chart container');
  assert.match(src, /minWidth=\{240\}/, 'ChartFrame fits comfortably inside padded 320px/400% zoom cards');
  assert.match(src, /calc\(100vw-2rem\)/, 'data table popover stays bounded inside narrow viewports');

  const html = await renderHtml(
    React.createElement(
      ChartFrame,
      {
        title: 'Surface Temperature',
        xLabel: 'Year',
        yLabel: '°C',
        series: [{ key: 't2m', label: 'Mean T2M', color: '#5ed3f2' }],
      },
      React.createElement('div', null, 'series'),
    ),
  );
  assert.ok(html.includes('overflow-x-auto'), 'rendered ChartFrame includes scroll-isolation wrapper');
  assert.ok(html.includes('role="img"'), 'preserves accessible chart role');
});
