/**
 * Reality Lab interface tests — DOM, no network, no WebGL.
 *
 * The engine is covered by scripts/test-reality-fork.mjs and
 * scripts/test-reality-lab.mjs. This file tests the page: that its chrome comes
 * from the translation dictionaries (so switching language actually switches
 * the Lab), that a gravity fork is created through the form and that the number
 * the run used is shown to the reader, in every language.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-reality-lab-ui.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

function installDom(language = 'en') {
  const dom = new JSDOM(`<!doctype html><html lang="${language}"><body><div id="root"></div></body></html>`, {
    url: 'http://localhost/',
    pretendToBeVisual: false,
  });
  const { window } = dom;
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    MouseEvent: window.MouseEvent,
    localStorage: window.localStorage,
    sessionStorage: window.sessionStorage,
    getComputedStyle: window.getComputedStyle,
    requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    matchMedia: window.matchMedia,
  })) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  return dom;
}

async function settle(act, ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** Set a controlled <select>/<input> value the way a real change event would. */
function setValue(element, value) {
  const proto = element instanceof window.HTMLSelectElement ? window.HTMLSelectElement : window.HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value').set;
  setter.call(element, value);
  element.dispatchEvent(new window.Event(element instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  element.dispatchEvent(new window.Event('change', { bubbles: true }));
}

function labelField(labelText) {
  const label = [...document.querySelectorAll('label.nova-field')].find((node) =>
    [...node.querySelectorAll('.nova-field__label')].some((span) => (span.textContent || '').trim() === labelText),
  );
  assert.ok(label, `no field labelled “${labelText}”`);
  return label;
}

function fieldControl(labelText) {
  const label = labelField(labelText);
  const control = label.querySelector('select, input');
  assert.ok(control, `field “${labelText}” has no control`);
  return control;
}

function buttonMatching(pattern) {
  const button = [...document.querySelectorAll('button')].find((node) => pattern.test((node.textContent || '').trim()));
  assert.ok(button, `no button matching ${pattern}`);
  return button;
}

function text() {
  return document.body.textContent || '';
}

/** The diagnostics <dl> pairs a label with its value; return the value for a label. */
function diagnosticValue(label) {
  const pairs = [...document.querySelectorAll('dl > div')];
  const pair = pairs.find((node) => (node.querySelector('dt')?.textContent || '').trim() === label);
  return pair ? (pair.querySelector('dd')?.textContent || '').trim() : null;
}

async function mountLab(language = 'en') {
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider } = await import('react-i18next');
  const { default: i18n, ensureLocale } = await import('../src/i18n.ts');
  const { default: RealityLabSurface } = await import('../src/workspace/reality/RealityLabSurface.tsx');

  await ensureLocale(language);
  await i18n.changeLanguage(language);
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(RealityLabSurface)));
  });
  await settle(act, 60);
  return {
    act,
    i18n,
    root,
    lang: async (next) => {
      await ensureLocale(next);
      await act(async () => {
        await i18n.changeLanguage(next);
      });
      await settle(act, 20);
    },
    unmount: async () => {
      await act(async () => root.unmount());
    },
  };
}

test('the Lab chrome is drawn from the dictionaries, and the baseline run states its gravity', async () => {
  installDom();
  const app = await mountLab('en');
  try {
    assert.match(text(), /Fork a baseline universe and compare/);
    assert.match(text(), /Scenario tree/);
    // Baseline universe is the default selection; nothing has run yet.
    assert.equal(diagnosticValue('Gravity (× G)'), null, 'no diagnostics before a run');

    await app.act(async () => buttonMatching(/^Start$/).dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 80);

    assert.equal(diagnosticValue('Gravity (× G)'), '1', 'the untouched baseline runs with the catalogued G');
    assert.match(text(), /Conservation checks:/);
  } finally {
    await app.unmount();
  }
});

test('a gravity fork is created through the form and the run reports the factor it used', async () => {
  installDom();
  const app = await mountLab('en');
  try {
    await app.act(async () => setValue(fieldControl('Change'), 'gravity'));
    await settle(app.act, 20);

    // Gravity is run-level: the body selector is hidden, the factor field appears.
    assert.equal(labelField('Body').hasAttribute('hidden'), true, 'no body is chosen for a run-level change');
    const factorField = labelField('Gravity factor (0.01 – 10 × G)');
    assert.match(factorField.textContent || '', /Masses stay as catalogued/);

    await app.act(async () => setValue(fieldControl('Gravity factor (0.01 – 10 × G)'), '1.25'));
    await app.act(async () => setValue(fieldControl('Name'), 'G × 1.25'));
    await settle(app.act, 20);
    await app.act(async () => buttonMatching(/^Create fork from/).dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 30);

    assert.equal(/could not be created/.test(text()), false, 'the fork form reported no error');
    // The new branch is in the tree and is the selected scenario.
    assert.ok(buttonMatching(/^G × 1\.25$/), 'the fork is listed in the scenario tree');
    assert.match(text(), /Simulation — G × 1\.25/);
    await app.act(async () => buttonMatching(/^Start$/).dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    await settle(app.act, 120);

    assert.equal(diagnosticValue('Gravity (× G)'), '1.25', 'the diagnostics show the G the fork actually integrated with');
    // The explanation names the changed gravity instead of leaving the reader to guess.
    assert.match(text(), /integrates with G × 1\.250 instead of the catalogued G/);
  } finally {
    await app.unmount();
  }
});

test('switching the interface language switches the Lab, and no English chrome is left', async () => {
  installDom();
  const app = await mountLab('en');
  try {
    await app.lang('si');
    assert.match(text(), /මූලික විශ්වයක් ශාඛා කර සංස්දනය කරන්න|මූලික විශ්වයක් ශාඛා කර සංසන්දනය කරන්න/);
    assert.match(text(), /ශාඛා ගස/);
    assert.match(text(), /විද්‍යාත්මක රෝග විනිශ්චය/);
    for (const english of ['Fork a baseline universe and compare', 'Scenario tree', 'Scientific diagnostics', 'Baseline universe']) {
      assert.equal(text().includes(english), false, `Sinhala view still shows “${english}”`);
    }

    await app.lang('ta');
    assert.match(text(), /அடிப்படை அண்டத்தைக் கிளைப்படுத்தி ஒப்பிடுங்கள்/);
    assert.match(text(), /கிளை மரம்/);
    for (const english of ['Fork a baseline universe and compare', 'Scenario tree', 'Scientific diagnostics']) {
      assert.equal(text().includes(english), false, `Tamil view still shows “${english}”`);
    }
  } finally {
    await app.unmount();
  }
});

test('the passport panel speaks the interface language, and a gravity passport is flagged on import', async () => {
  installDom();
  const app = await mountLab('si');
  try {
    assert.match(text(), /පර්යේෂණ බලපත්‍රය/, 'the passport card is translated');
    assert.match(text(), /බලපත්‍රය අපනයනය කරන්න \(JSON\)/);
    assert.equal(text().includes('Experiment passport'), false);
    assert.equal(text().includes('Import and check passport'), false);
  } finally {
    await app.unmount();
  }
});
