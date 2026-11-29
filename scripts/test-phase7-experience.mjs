/**
 * COSMORA — Phase 7 Experience Excellence Regression Suite
 *
 * Verifies QA6-1, QA6-2, and Phase 7 fixes (P7-1 through P7-8):
 *  - QA6-1: Single consistent err-* correlation ID between ErrorBoundary UI and client ring buffer
 *  - QA6-2: Explicit /api/gemini-live-token NetworkOnly rule in vite.config.ts
 *  - P7-1: Explore <main id="main-content"> tabIndex={-1}, focus restoration & reduced-motion scroll
 *  - P7-2: Trilingual lazy-route Suspense loading fallbacks + aria-live="polite"
 *  - P7-3: Localized workspace TopBar subtitle (wsHomeEyebrow) & accurate AppShell document.title / locale labels
 *  - P7-4: Shareable /forge deep-link route, ChatSurface URL sync, HomeSurface & CommandPalette launch points
 *  - P7-5: ChartFrame, Sparkline, TrendDetective & LocationComparison accessibility + trilingual i18n
 *  - P7-6: Hypothesis Forge sessionStorage draft persistence & polite/assertive live status announcements
 *  - P7-7: NOVA Chat role="alert" errors, polite thinking state & honest local-fallback live announcement
 *  - P7-8: SignalStrip failure role="alert" & MissionsAnalytics localized role="img" chart labels
 *  - Full trilingual (en / si / ta) key parity and zero English leftovers for all Phase 7 keys
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase7-experience.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { I18nextProvider } from 'react-i18next';

import i18n, { loadAllLocales } from '../src/i18n.ts';
import { interfaceCopyEn } from '../src/i18n/en/interfaceCopy.ts';
import { interfaceCopySi } from '../src/i18n/si/interfaceCopy.ts';
import { interfaceCopyTa } from '../src/i18n/ta/interfaceCopy.ts';
import { parseRoute, routeHref } from '../src/app/router.tsx';
import { clearClientEvents, getRecentClientEvents, recordClientError } from '../src/lib/observability.ts';
import ErrorBoundary from '../src/ui/ErrorBoundary.tsx';
import { ChartFrame } from '../src/ui/ChartFrame.tsx';
import { Sparkline } from '../src/pages/home/Sparkline.tsx';

await loadAllLocales();

const read = (path) => readFileSync(path, 'utf8');

test('QA6-1: ErrorBoundary displays the exact same err-* correlation ID stored in the diagnostic ring buffer', async () => {
  clearClientEvents();

  // Direct API check: custom ID is preserved verbatim
  const manual = recordClientError('ManualTest', new Error('boom'), { step: 1 }, 'err-custom-test-001');
  assert.equal(manual.id, 'err-custom-test-001');
  assert.equal(getRecentClientEvents().at(-1)?.id, 'err-custom-test-001');

  // Full React mount check in jsdom
  clearClientEvents();
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'https://cosmora.local/',
  });
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevActEnv = globalThis.IS_REACT_ACT_ENVIRONMENT;
  const prevConsoleError = console.error;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  console.error = () => {};

  let renderedErrorId = '';
  let callbackErrorId = '';

  function Boom() {
    throw new Error('Intentional QA6-1 render crash');
  }

  const container = dom.window.document.getElementById('root');
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        React.createElement(
          ErrorBoundary,
          {
            name: 'QA61Boundary',
            onError: (_err, errorId) => {
              callbackErrorId = errorId;
            },
            fallbackRender: (ctx) => {
              renderedErrorId = ctx.errorId;
              return React.createElement('div', { 'data-testid': 'err-id' }, ctx.errorId);
            },
          },
          React.createElement(Boom),
        ),
      );
    });

    const events = getRecentClientEvents();
    assert.equal(events.length, 1, 'Expected exactly one diagnostic record for the caught boundary crash');
    assert.match(renderedErrorId, /^err-[a-z0-9]+-[a-z0-9]+$/);
    assert.equal(callbackErrorId, renderedErrorId, 'onError callback ID matches fallbackRender ID');
    assert.equal(events[0].id, renderedErrorId, 'Diagnostic ring-buffer ID matches fallbackRender ID 1:1');
  } finally {
    await act(async () => {
      root.unmount();
    });
    console.error = prevConsoleError;
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    dom.window.close();
    clearClientEvents();
  }
});

test('QA6-2: vite.config.ts explicitly routes /api/gemini-live-token through top-priority NetworkOnly', () => {
  const viteCfg = read('vite.config.ts');
  const networkOnlyIdx = viteCfg.indexOf("handler: 'NetworkOnly'");
  const liveTokenIdx = viteCfg.indexOf("'/api/gemini-live-token'");
  const firstCacheNameIdx = viteCfg.indexOf('cacheName:');

  assert.ok(networkOnlyIdx > 0, 'Top-priority NetworkOnly handler exists');
  assert.ok(liveTokenIdx > 0 && liveTokenIdx < networkOnlyIdx, '/api/gemini-live-token sits inside the first NetworkOnly rule');
  assert.ok(networkOnlyIdx < firstCacheNameIdx, 'NetworkOnly rule precedes every caching route');
});

test('P7-1: ExploreApp exposes focusable <main tabIndex={-1}>, moves focus on tab change, and respects reducedMotion', () => {
  const explore = read('src/explore/ExploreApp.tsx');
  assert.ok(
    explore.includes('<main id="main-content" ref={mainRef} tabIndex={-1}'),
    'ExploreApp <main id="main-content"> has explicit tabIndex={-1} and ref',
  );
  assert.ok(
    explore.includes("const scrollBehavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth'"),
    'ExploreApp handleTabSwitch respects reducedMotion preference',
  );
  assert.ok(
    explore.includes('mainRef.current?.focus({ preventScroll: true })'),
    'ExploreApp moves focus into main region when destination changes',
  );
});

test('P7-2: App.tsx localizes all lazy route Suspense fallbacks and marks SurfaceLoading aria-live="polite"', () => {
  const appSrc = read('src/App.tsx');
  const requiredKeys = [
    'loadingExplore',
    'loadingChat',
    'loadingSearch',
    'loadingSpaceNews',
    'loadingSettings',
    'loadingProfile',
    'loadingModule',
  ];
  for (const key of requiredKeys) {
    assert.ok(appSrc.includes(`t('${key}'`), `App.tsx uses localized key ${key}`);
  }
  assert.ok(
    appSrc.includes('role="status" aria-live="polite"'),
    'SurfaceLoading exposes aria-live="polite" for assistive technology',
  );
});

test('P7-3: TopBar localizes workspace subtitle while preserving Breadcrumb landmark; AppShell fixes workspace title & locale', () => {
  const topBar = read('src/app/TopBar.tsx');
  assert.ok(
    topBar.includes("aria-label={t('navBreadcrumb', 'Breadcrumb')}"),
    'TopBar preserves semantic localized Breadcrumb landmark',
  );
  assert.ok(!topBar.includes('Astronomy workspace'), 'TopBar removed hardcoded English "Astronomy workspace"');
  assert.ok(topBar.includes("t('wsHomeEyebrow')"), 'TopBar uses trilingual wsHomeEyebrow key');

  const appShell = read('src/app/AppShell.tsx');
  assert.ok(
    appShell.includes("route.name === 'workspace'") &&
      appShell.includes("t('wsHomeEyebrow')") &&
      !appShell.includes('COSMORA — AI workspace'),
    'AppShell localizes the workspace root document title via wsHomeEyebrow',
  );
  assert.ok(
    appShell.includes("route.name === 'chat' && route.mode === 'forge'"),
    'AppShell displays Hypothesis Forge title when on /forge',
  );
  assert.ok(
    appShell.includes('entry.labels[lang] || entry.labels.en'),
    'AppShell resolves Explore labels in active language',
  );
});

test('P7-4: /forge deep-link route parses, round-trips, syncs ChatSurface, and is discoverable from HomeSurface & CommandPalette', () => {
  assert.deepEqual(parseRoute('/forge'), { name: 'chat', mode: 'forge', path: '/forge' });
  assert.deepEqual(parseRoute('/forge/'), { name: 'chat', mode: 'forge', path: '/forge' });
  assert.equal(parseRoute('/forge/extra').name, 'notFound');
  assert.equal(routeHref('chat', { mode: 'forge' }), '/forge');
  assert.deepEqual(parseRoute(routeHref('chat', { mode: 'forge' })), { name: 'chat', mode: 'forge', path: '/forge' });

  const chatSrc = read('src/workspace/chat/ChatSurface.tsx');
  assert.ok(chatSrc.includes("route.mode === 'forge' ? 'forge' : 'chat'"), 'ChatSurface syncs mode with route.mode');
  assert.ok(chatSrc.includes("navigate('/forge')"), 'ChatSurface updates URL to /forge when opening Hypothesis Forge');

  const homeSrc = read('src/workspace/home/HomeSurface.tsx');
  assert.ok(homeSrc.includes('to="/forge"'), 'HomeSurface provides direct Hypothesis Forge link');

  const paletteSrc = read('src/app/CommandPalette.tsx');
  assert.ok(paletteSrc.includes("id: 'nav:forge'") && paletteSrc.includes("navigate('/forge')"), 'CommandPalette indexes /forge');
});

test('P7-5: ChartFrame, Sparkline, TrendDetective, and LocationComparison expose accessible labels, alert roles, and localized copy', async () => {
  // Runtime render test in Sinhala for ChartFrame & Sparkline
  await i18n.changeLanguage('si');
  try {
    const chartHtml = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          ChartFrame,
          {
            title: 'Surface Temperature',
            xLabel: 'Year',
            yLabel: '°C',
            series: [{ key: 't2m', label: 'Mean T2M', color: '#5ed3f2' }],
            table: React.createElement('table', null),
          },
          React.createElement('div', null, 'plot'),
        ),
      ),
    );
    assert.ok(chartHtml.includes('role="img"'), 'ChartFrame exposes role="img" on plot container');
    assert.ok(chartHtml.includes('aria-label="Surface Temperature — °C (Year): Mean T2M"'), 'ChartFrame builds descriptive aria-label');
    assert.ok(chartHtml.includes('දත්ත වගුව'), 'ChartFrame localizes data table trigger in Sinhala');

    const emptySparkHtml = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(Sparkline, { points: [{ year: 2024, mean: 27.1 }], unit: '°C', label: 'Colombo' }),
      ),
    );
    assert.ok(
      emptySparkHtml.includes(interfaceCopySi.sparklineInsufficientYears),
      'Sparkline renders localized Sinhala insufficient-years empty state',
    );
  } finally {
    await i18n.changeLanguage('en');
  }

  const trendSrc = read('src/components/earth/TrendDetective.tsx');
  assert.ok(
    trendSrc.includes("t('earthClimateViewsLabel'"),
    'TrendDetective localizes climate analysis view group aria-label',
  );
  assert.ok(trendSrc.includes('<Icon className="h-3.5 w-3.5" aria-hidden="true" />'), 'TrendDetective hides decorative icons');

  const compareSrc = read('src/components/earth/LocationComparison.tsx');
  assert.ok(compareSrc.includes("t('earthAddCustomCoords'"), 'LocationComparison localizes custom coordinates button');
  assert.ok(compareSrc.includes("t('earthCustomLabelAria'"), 'LocationComparison localizes custom label aria');
  assert.ok(compareSrc.includes('role="alert">{inputErr}'), 'LocationComparison marks validation errors with role="alert"');
});

test('P7-6: ForgeSurface persists research question draft safely in sessionStorage and announces busy/error/notice states', () => {
  const forgeSrc = read('src/features/hypothesis-forge/ForgeSurface.tsx');
  assert.ok(forgeSrc.includes("const FORGE_DRAFT_KEY = 'cosmora.forge.draft'"), 'ForgeSurface defines sessionStorage draft key');
  assert.ok(forgeSrc.includes('window.sessionStorage.getItem(FORGE_DRAFT_KEY)'), 'ForgeSurface restores draft from sessionStorage');
  assert.ok(forgeSrc.includes('forge-alert--error" role="alert"'), 'ForgeSurface error banner exposes implicit assertive role="alert"');
  assert.ok(forgeSrc.includes('forge-alert--info" role="status"'), 'ForgeSurface notice banner exposes implicit polite role="status"');
  assert.ok(forgeSrc.includes('className="sr-only" role="status" aria-atomic="true"'), 'ForgeSurface busy status exposes persistent polite role="status"');
});

test('P7-7: ChatSurface announces session errors with role="alert", pending status with role="status", and local fallback honestly', () => {
  const chatSrc = read('src/workspace/chat/ChatSurface.tsx');
  assert.ok(chatSrc.includes('role="alert"'), 'ChatSurface exposes session error alert region');
  assert.ok(chatSrc.includes('nova-msg--pending" role="status"'), 'ChatSurface pending status exposes implicit polite role="status"');
  assert.ok(
    chatSrc.includes("result.reply.provider === 'local'") &&
      chatSrc.includes("t('novaReplyLocalFallback'") &&
      chatSrc.includes("t('novaReplyArrived'"),
    'ChatSurface politely announces in-session assistant replies and honestly distinguishes local fallback',
  );
});

test('P7-8: SignalStrip exposes role="alert" on failures and MissionsAnalytics labels all 3 Recharts containers', () => {
  const signalSrc = read('src/pages/home/SignalStrip.tsx');
  assert.ok(signalSrc.includes("role={failure ? 'alert' : undefined}"), 'SignalStrip failure reason uses role="alert"');
  assert.ok(signalSrc.includes('aria-hidden="true"'), 'SignalStrip hides decorative tile icons');

  const missionsSrc = read('src/components/MissionsAnalytics.tsx');
  const roleImgCount = (missionsSrc.match(/role="img"/g) || []).length;
  assert.ok(roleImgCount >= 3, `Expected >= 3 accessible role="img" chart containers in MissionsAnalytics, found ${roleImgCount}`);
});

test('i18n parity: all 19 Phase 7 interface keys exist in en/si/ta with genuine Sinhala & Tamil translations', () => {
  const phase7Keys = [
    'loadingExplore',
    'loadingChat',
    'loadingSearch',
    'loadingSpaceNews',
    'loadingSettings',
    'loadingProfile',
    'loadingModule',
    'sparklineInsufficientYears',
    'earthClimateViewsLabel',
    'earthAddCustomCoords',
    'earthCustomLabel',
    'earthCustomLabelAria',
    'earthCustomLat',
    'earthCustomLatAria',
    'earthCustomLon',
    'earthCustomLonAria',
    'earthAddLocationBtn',
    'novaReplyArrived',
    'novaReplyLocalFallback',
  ];

  // Overall key parity check across full interfaceCopy dictionaries
  const enKeys = Object.keys(interfaceCopyEn).sort();
  assert.deepEqual(Object.keys(interfaceCopySi).sort(), enKeys, 'interfaceCopySi keys match interfaceCopyEn');
  assert.deepEqual(Object.keys(interfaceCopyTa).sort(), enKeys, 'interfaceCopyTa keys match interfaceCopyEn');

  for (const key of phase7Keys) {
    const en = interfaceCopyEn[key];
    const si = interfaceCopySi[key];
    const ta = interfaceCopyTa[key];
    assert.ok(typeof en === 'string' && en.trim().length > 0, `en.${key} is non-empty`);
    assert.ok(typeof si === 'string' && si.trim().length > 0, `si.${key} is non-empty`);
    assert.ok(typeof ta === 'string' && ta.trim().length > 0, `ta.${key} is non-empty`);
    assert.notEqual(si, en, `si.${key} is translated (not identical to English)`);
    assert.notEqual(ta, en, `ta.${key} is translated (not identical to English)`);
  }
});
