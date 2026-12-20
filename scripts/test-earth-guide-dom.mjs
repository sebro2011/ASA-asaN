import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

test('Earth guide navigation, imagery categories and location-specific loading', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'localStorage', 'getComputedStyle']) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  window.requestAnimationFrame = cb => setTimeout(cb, 0);
  window.cancelAnimationFrame = id => clearTimeout(id);
  globalThis.requestAnimationFrame = window.requestAnimationFrame;
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  dom.window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} });
  const powerRequests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (url) => {
    if (String(url).includes('/api/earth/power?')) return new Promise(resolve => powerRequests.push({ url: String(url), resolve }));
    return Promise.resolve({ ok: false, status: 503, text: async () => '', json: async () => ({}) });
  };
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider } = await import('react-i18next');
  const i18n = (await import('../src/i18n.ts')).default;
  const { default: Lab } = await import('../src/components/EarthIntelligenceLab.jsx');
  await i18n.changeLanguage('en');
  const root = createRoot(document.getElementById('root'));
  const tick = () => new Promise(resolve => setTimeout(resolve, 40));
  const btn = (text) => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === text);
  const respond = (request, temperature) => request.resolve({ ok: true, json: async () => ({ ok: true, payload: { properties: { parameter: { T2M: { '202001': temperature }, PRECTOTCORR: { '202001': 4 } } } }, usedParameters: ['T2M', 'PRECTOTCORR'] }) });
  try {
    await act(async () => { root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(Lab, { lang: 'en' }))); await tick(); });
    assert.match(document.querySelector('.earth-guide-data-state').textContent, /Loading/);
    assert.ok(powerRequests.length);
    await act(async () => { respond(powerRequests[0], 27); await tick(); });
    assert.match(document.querySelector('.earth-guide-stats').textContent, /27\.0 °C/);
    await act(async () => { btn('Sri Lanka (Colombo)').click(); await tick(); });
    assert.match(document.querySelector('.earth-guide-data-state').textContent, /Loading/);
    assert.doesNotMatch(document.querySelector('.earth-guide-stats').textContent, /27\.0 °C/);
    assert.match(document.querySelector('.earth-guide-place').textContent, /Colombo/);
    await act(async () => { respond(powerRequests[1], 19); await tick(); });
    assert.match(document.querySelector('.earth-guide-stats').textContent, /19\.0 °C/);
    assert.equal(document.querySelector('.clim select').value, '2020');
    assert.equal(document.querySelectorAll('.clim-grid button').length, 12);
    assert.match(document.querySelector('.clim dl').textContent, /19 °C/);
    assert.equal(document.querySelector('.clim a').download, 'NASA-POWER-T2M-2020.csv');
    const select = document.getElementById('earth-gibs-layer');
    const before = select.value;
    const { GIBS_LAYERS } = await import('../src/lib/earth/gibsCatalog.ts');
    const initial = GIBS_LAYERS.find(x => x.id === before);
    const next = GIBS_LAYERS.find(x => x.category !== initial.category);
    const categoryText = i18n.t({ vegetation:'earthCategoryVegetation', land:'earthCategoryLand', ocean:'earthCategoryOcean', atmosphere:'earthCategoryAtmosphere', fire:'earthCategoryFire', night:'earthCategoryNight', 'true-color':'earthCategoryTrueColor' }[next.category]);
    await act(async () => { btn(categoryText).click(); await tick(); });
    assert.notEqual(select.value, before);
    assert.equal(GIBS_LAYERS.find(x => x.id === select.value)?.category, next.category);
    await act(async () => { document.querySelectorAll('.earth-guide-option')[1].click(); await tick(); });
    assert.equal(document.activeElement.id, 'earth-place-section');
    assert.equal(btn('Climate history').getAttribute('aria-pressed'), 'true');
    assert.match(document.querySelector('.earth-guide-active').textContent, /automatically/);
    const numberInputs = [...document.querySelectorAll('input[type=number]')];
    const change = (input, value) => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    };
    await act(async () => { change(numberInputs[0], '10'); change(numberInputs[1], '20'); });
    await act(async () => { btn('Use coordinates').click(); await tick(); });
    assert.match(document.querySelector('.earth-guide-place').textContent, /10\.00°, 20\.00°/);
    await act(async () => { btn('More data sources').click(); await tick(); });
    assert.match(document.body.textContent, /approximate box around the point/);
    await act(async () => { btn('Image enhancer').click(); await tick(); });
    assert.match(document.querySelector('.earth-guide-active').textContent, /own location and date/);
    assert.match(document.getElementById('earth-place-section').textContent, /own location controls/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});
