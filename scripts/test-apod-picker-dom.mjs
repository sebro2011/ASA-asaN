import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// jsdom cannot test painting order, so the real-browser suite separately checks
// pointer hit-testing against the image card. This verifies the DOM contract,
// viewport positioning calculation and the picker interactions.
test('APOD archive picker is elevated, positioned in the viewport and remains interactive', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div><button id="outside">Outside</button></body></html>', { url: 'http://localhost/' });
  dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'localStorage', 'sessionStorage', 'getComputedStyle']) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  globalThis.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 320, configurable: true });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return this.getAttribute('role') === 'region' ? 296 : 0; } });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ date: '2024-01-10', title: 'Test APOD', url: 'https://apod.nasa.gov/test.jpg', media_type: 'image', explanation: 'Test' }), { headers: { 'Content-Type': 'application/json' } });
  try {
    const React = (await import('react')).default;
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { I18nextProvider } = await import('react-i18next');
    const i18n = (await import('../src/i18n.ts')).default;
    await i18n.changeLanguage('en');
    const { ApodViewer } = await import('../src/components/ApodViewer.tsx');
    const root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(ApodViewer, { lang: 'en', initialDate: '2024-01-10', onOpenExportModal() {} }))); await new Promise(r => setTimeout(r, 50)); });
    const trigger = document.querySelector('[aria-label="Select NASA APOD date"]');
    assert.ok(trigger);
    const controls = trigger.closest('section');
    assert.ok(controls.classList.contains('z-10'), 'glass controls panel must be above the later image panel');
    assert.ok(!controls.classList.contains('overflow-hidden'));
    trigger.parentElement.getBoundingClientRect = () => ({ left: 65 });
    await act(async () => trigger.click());
    const popover = document.querySelector('[role="region"][aria-label="NASA APOD Archive"]');
    assert.ok(popover);
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(trigger.getAttribute('aria-controls'), popover.id);
    assert.equal(popover.style.left, '-53px'); // left edge ends at 12px on a 320px viewport
    assert.ok(popover.classList.contains('overflow-y-auto'));
    await act(async () => document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(document.activeElement, trigger);
    await act(async () => trigger.click());
    const archive = document.querySelector('[role="region"][aria-label="NASA APOD Archive"]');
    const day = [...archive.querySelectorAll('button')].find(button => button.textContent.trim() === '9');
    assert.ok(day && !day.disabled);
    await act(async () => day.click());
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.match(trigger.textContent, /2024-01-09/);
    await act(async () => trigger.click());
    await act(async () => document.getElementById('outside').dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true })));
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    await act(async () => root.unmount());
  } finally {
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});
