import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

test('welcome dialog has one clear entry action, keyboard dismissal, language selection and direct destinations', async () => {
  const dom = new JSDOM('<!doctype html><html><body><button id="previous">Previous</button><div id="root"></div></body></html>', { url: 'http://localhost/' });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'localStorage', 'getComputedStyle']) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  // Let React bind the standard animationend event in jsdom, as in Chromium.
  window.AnimationEvent ??= window.Event;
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
    const enter = document.getElementById('welcome-begin');
    return enter;
  };
  const unmount = async () => { await act(async () => root.render(null)); };
  const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 100)); }); };
  try {
    let enter = await mount();
    assert.equal(document.body.style.overflow, 'hidden');
    assert.equal(document.activeElement.id, enter.id);
    assert.equal(!!document.querySelector('.welcome-intro'), false, 'reduced motion skips the opening flight');
    assert.equal(enter.tagName, 'BUTTON');
    assert.equal(document.querySelectorAll('.welcome-screen__actions button').length, 1);
    assert.equal(document.querySelector('[role="slider"]'), null);
    assert.equal(document.querySelector('.welcome-screen__art').getAttribute('aria-hidden'), 'true');
    assert.equal(document.querySelector('.welcome-screen__skip'), null);
    assert.equal(document.querySelector('input[type=checkbox]').checked, false);

    await act(async () => document.querySelector('input[type=checkbox]').click());
    await act(async () => enter.click());
    await settle();
    assert.deepEqual(dismissals, [true]);
    await unmount();
    assert.equal(document.body.style.overflow, '');
    assert.equal(document.activeElement.id, 'previous');

    enter = await mount();
    await act(async () => {
      enter.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      // jsdom does not synthesize a native button activation for keyboard input.
      enter.click();
    });
    await settle();
    assert.deepEqual(dismissals, [true, false]);
    await unmount();

    await mount();
    await act(async () => document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await settle();
    assert.deepEqual(dismissals, [true, false, false]);
    await unmount();

    // Both the tap and keyboard shortcuts finish only the intro, without navigating.
    for (const skip of ['tap', 'Enter', 'Tab']) {
      enter = await mount(false);
      const intro = document.querySelector('.welcome-intro');
      assert.equal(intro.getAttribute('aria-hidden'), 'true');
      assert.equal(document.activeElement.className, 'welcome-screen is-introducing');
      assert.equal(document.querySelector('.welcome-screen__shell').hasAttribute('inert'), true);
      await act(async () => {
        if (skip === 'tap') intro.click();
        else document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: skip, bubbles: true }));
      });
      assert.equal(!!document.querySelector('.welcome-intro'), false);
      assert.equal(document.querySelector('.welcome-screen__shell').hasAttribute('inert'), false);
      assert.equal(document.activeElement.id, enter.id);
      assert.deepEqual(dismissals, [true, false, false]);
      await unmount();
    }

    // Only the planet's landing should transfer focus to the welcome action.
    enter = await mount(false);
    const planet = document.querySelector('.welcome-intro__planet');
    const finish = name => act(async () => {
      const event = new dom.window.Event('animationend', { bubbles: true });
      Object.defineProperty(event, 'animationName', { value: name });
      planet.dispatchEvent(event);
    });
    await finish('welcome-dissolve');
    assert.ok(document.querySelector('.welcome-intro'));
    await finish('welcome-flight');
    assert.equal(!!document.querySelector('.welcome-intro'), false);
    assert.equal(document.activeElement.id, enter.id);

    // With motion enabled, reveal the page only after the departure animation.
    await act(async () => enter.click());
    assert.deepEqual(dismissals, [true, false, false]);
    assert.ok(document.querySelector('.welcome-screen.is-departing'));
    await act(async () => { await new Promise(r => setTimeout(r, 1100)); });
    assert.deepEqual(dismissals, [true, false, false, false]);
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
    assert.equal(dismissals.length, 4 + topics.length);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
  }
});
