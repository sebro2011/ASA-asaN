import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

test('welcome dialog supports drag, keyboard, cancellation, language selection and direct destinations', async () => {
  const dom = new JSDOM('<!doctype html><html><body><button id="previous">Previous</button><div id="root"></div></body></html>', { url: 'http://localhost/' });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'localStorage', 'getComputedStyle']) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  globalThis.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider } = await import('react-i18next');
  const i18n = (await import('../src/i18n.ts')).default;
  await i18n.changeLanguage('en');
  const { WelcomeScreen } = await import('../src/components/WelcomeScreen.tsx');
  const root = createRoot(document.getElementById('root'));
  const dismissals = [];
  const destinations = [];
  const mount = async (reducedMotion = true) => {
    document.getElementById('previous').focus();
    await act(async () => {
      root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(WelcomeScreen, {
        lang: 'en', reducedMotion,
        onDismiss: value => dismissals.push(value),
        onNavigate: tab => destinations.push(tab),
      })));
      await new Promise(r => setTimeout(r, 25));
    });
    const slider = document.getElementById('welcome-begin');
    // 40px handle, 6px inset on both sides, 300px of usable travel.
    Object.defineProperty(slider, 'clientWidth', { value: 352, configurable: true });
    Object.defineProperty(slider.querySelector('[data-swipe-handle]'), 'offsetWidth', { value: 40 });
    slider.setPointerCapture = () => {};
    return slider;
  };
  const unmount = async () => { await act(async () => root.render(null)); };
  const dispatchPointer = (target, name, x, id = 1) => {
    const event = new dom.window.MouseEvent(name, { bubbles: true, button: 0, clientX: x });
    Object.defineProperties(event, { pointerId: { value: id }, isPrimary: { value: true } });
    target.dispatchEvent(event);
  };
  const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 100)); }); };
  try {
    let slider = await mount();
    assert.equal(document.body.style.overflow, 'hidden');
    assert.equal(document.activeElement, slider);
    assert.equal(slider.getAttribute('role'), 'slider');
    assert.equal(document.querySelector('.welcome-screen__art').getAttribute('aria-hidden'), 'true');
    assert.equal(document.querySelector('.welcome-screen__skip'), null);
    assert.equal(document.querySelector('input[type=checkbox]').checked, false);
    const handle = slider.querySelector('[data-swipe-handle]');
    // Clicking or a short, cancelled drag must never start the journey.
    await act(async () => { dispatchPointer(handle, 'pointerdown', 10); dispatchPointer(slider, 'pointerup', 10); });
    assert.deepEqual(dismissals, []);
    await act(async () => { dispatchPointer(handle, 'pointerdown', 10); dispatchPointer(slider, 'pointermove', 100); });
    assert.equal(slider.getAttribute('aria-valuenow'), '30');
    await act(async () => dispatchPointer(slider, 'pointercancel', 100));
    assert.equal(slider.getAttribute('aria-valuenow'), '0');
    assert.deepEqual(dismissals, []);
    // A full swipe triggers the transition once and preserves the opt-in.
    await act(async () => document.querySelector('input[type=checkbox]').click());
    await act(async () => { dispatchPointer(handle, 'pointerdown', 10); dispatchPointer(slider, 'pointermove', 310); dispatchPointer(slider, 'pointerup', 310); });
    await settle();
    assert.deepEqual(dismissals, [true]);
    await unmount();
    assert.equal(document.body.style.overflow, '');
    assert.equal(document.activeElement.id, 'previous');

    slider = await mount();
    await act(async () => slider.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    assert.equal(slider.getAttribute('aria-valuenow'), '10');
    await act(async () => slider.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    await settle();
    assert.deepEqual(dismissals, [true, false]);
    await unmount();

    await mount();
    await act(async () => document.querySelector('.welcome-screen__alternative').click());
    await settle();
    assert.deepEqual(dismissals, [true, false, false]);
    await unmount();

    await mount();
    await act(async () => document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await settle();
    assert.deepEqual(dismissals, [true, false, false, false]);
    await unmount();

    // With motion enabled, reveal the page only after the departure animation.
    slider = await mount(false);
    await act(async () => slider.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    assert.deepEqual(dismissals, [true, false, false, false]);
    assert.ok(document.querySelector('.welcome-screen.is-departing'));
    await act(async () => { await new Promise(r => setTimeout(r, 1100)); });
    assert.deepEqual(dismissals, [true, false, false, false, false]);
    await unmount();
    assert.deepEqual(destinations, []);

    await mount();
    const language = document.querySelector('.welcome-screen select');
    assert.deepEqual(Array.from(language.options, option => option.value), ['en', 'si', 'ta']);
    await act(async () => {
      language.value = 'si';
      language.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    });
    await settle();
    assert.equal(localStorage.getItem('i18nextLng'), 'si');
    assert.equal(document.documentElement.lang, 'si');
    assert.equal(document.getElementById('welcome-title').textContent, i18n.t('welcomeTitle'));
    await unmount();
    await i18n.changeLanguage('en');

    const topics = ['earth', 'missions', 'exoplanets'];
    for (const [index, tab] of topics.entries()) {
      await mount();
      const buttons = document.querySelectorAll('.welcome-screen__topics button');
      await act(async () => {
        buttons[index].click();
        buttons[(index + 1) % topics.length].click();
      });
      await settle();
      assert.equal(destinations[index], tab);
      await unmount();
    }
    assert.deepEqual(destinations, topics);
    assert.equal(dismissals.length, 5 + topics.length);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
  }
});
