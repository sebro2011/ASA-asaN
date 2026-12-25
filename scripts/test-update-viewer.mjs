import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

function installDom(url = 'http://localhost/') {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url });
  dom.window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  for (const key of [
    'window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event',
    'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'localStorage', 'sessionStorage',
    'getComputedStyle',
  ]) {
    Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  }
  for (const dimension of ['offsetWidth', 'offsetHeight']) {
    Object.defineProperty(dom.window.HTMLElement.prototype, dimension, {
      configurable: true,
      get() { return this.style.display === 'none' || this.hasAttribute('hidden') ? 0 : 10; },
    });
  }
  globalThis.requestAnimationFrame = (callback) => setTimeout(() => callback(Date.now()), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  return dom;
}

test('navigation keeps query strings and fragment anchors without duplicate history entries', async () => {
  const dom = installDom('http://localhost/explore/labs#universe');
  try {
    const { normaliseDestination, navigate, parseRoute } = await import('../src/app/router.tsx');
    assert.equal(normaliseDestination('explore/earth#cosmora-v3'), '/explore/earth#cosmora-v3');
    assert.equal(normaliseDestination('/explore/labs?view=all#gravity'), '/explore/labs?view=all#gravity');

    let hashEvents = 0;
    window.addEventListener('hashchange', () => { hashEvents += 1; });
    const initialLength = window.history.length;
    navigate('/explore/labs#gravity');
    assert.equal(window.location.pathname, '/explore/labs');
    assert.equal(window.location.hash, '#gravity');
    assert.equal(hashEvents, 1, 'same-path fragment changes must notify the lab');
    assert.equal(parseRoute(window.location.pathname).tab, 'labs');
    assert.equal(window.history.length, initialLength + 1);

    navigate('/explore/labs#gravity');
    assert.equal(window.history.length, initialLength + 1, 'an identical destination must not push again');
    assert.equal(hashEvents, 1);

    navigate('/explore/labs?view=all#gravity');
    assert.equal(window.location.search, '?view=all');
    assert.equal(window.location.hash, '#gravity');
    assert.equal(hashEvents, 1, 'a query-only change must not emit a second hashchange');
  } finally {
    dom.window.close();
  }
});

test('Update Viewer shows this release fixes in en/si/ta and uses same-tab feature links', async () => {
  const dom = installDom();
  try {
    const React = (await import('react')).default;
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { I18nextProvider } = await import('react-i18next');
    const i18n = (await import('../src/i18n.ts')).default;
    await i18n.changeLanguage('en');
    const { default: UpdateViewer, updateDialogId } = await import('../src/ui/UpdateViewer.tsx');
    const { resetPwaLifecycleForTests } = await import('../src/lib/pwaUpdate.ts');
    resetPwaLifecycleForTests();

    const root = createRoot(document.getElementById('root'));
    let closeCalls = 0;
    const render = (lang) => React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(UpdateViewer, { lang, close() { closeCalls += 1; } }),
    );
    await act(async () => { root.render(render('en')); });

    const dialog = document.getElementById(updateDialogId);
    assert.ok(dialog, 'the update dialog has a stable id for its trigger');
    assert.equal(dialog.getAttribute('role'), 'dialog');
    assert.match(dialog.textContent, /Fixed in this update/);
    assert.deepEqual(
      [...dialog.querySelectorAll('[data-update-fix]')].map((node) => node.getAttribute('data-update-fix')),
      ['update-checks', 'deep-links', 'dialog-controls'],
    );
    const links = [...dialog.querySelectorAll('a[href]')];
    assert.equal(links.length, 5);
    assert.ok(links.every((link) => !link.hasAttribute('target')), 'feature links must not force a new tab');
    assert.equal(links[1].getAttribute('href'), '/explore/labs#gravity');
    await act(async () => {
      links[1].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    assert.equal(window.location.pathname, '/explore/labs');
    assert.equal(window.location.hash, '#gravity');
    assert.equal(closeCalls, 1, 'a normal feature click closes the dialog');

    await act(async () => { root.render(render('si')); });
    assert.match(dialog.textContent, /මෙම යාවත්කාලීනයේ නිවැරදි කිරීම්/);
    assert.match(dialog.querySelector('[data-update-fix="update-checks"]').textContent, /විශ්වාසනීය/);
    assert.match(dialog.querySelector('[data-update-fix="deep-links"]').textContent, /සබැඳි/);

    await act(async () => { root.render(render('ta')); });
    assert.match(dialog.textContent, /இந்தப் புதுப்பிப்பின் திருத்தங்கள்/);
    assert.match(dialog.querySelector('[data-update-fix="update-checks"]').textContent, /நம்பகமான/);
    assert.match(dialog.querySelector('[data-update-fix="deep-links"]').textContent, /இணைப்புகள்/);

    await act(async () => { root.unmount(); });
  } finally {
    dom.window.close();
  }
});

test('Update Viewer surfaces an existing waiting worker without a failing network check', async () => {
  const dom = installDom();
  try {
    let updateCalls = 0;
    const waitingWorker = { postMessage() {} };
    const registration = {
      active: {},
      installing: null,
      waiting: waitingWorker,
      async update() {
        updateCalls += 1;
        throw new Error('offline');
      },
    };
    Object.defineProperty(dom.window.navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: async () => registration },
    });

    const React = (await import('react')).default;
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { I18nextProvider } = await import('react-i18next');
    const i18n = (await import('../src/i18n.ts')).default;
    await i18n.changeLanguage('en');
    const { default: UpdateViewer } = await import('../src/ui/UpdateViewer.tsx');
    const {
      getPwaLifecycleState,
      registerUnsavedDraft,
      resetPwaLifecycleForTests,
    } = await import('../src/lib/pwaUpdate.ts');
    resetPwaLifecycleForTests();
    // Keep the test from auto-activating the fake worker; the contract under
    // test is detection, not the separate auto-update preference.
    registerUnsavedDraft('update-viewer-test');

    const root = createRoot(document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(UpdateViewer, { lang: 'en', close() {} }),
      ));
    });
    const checkButton = [...document.querySelectorAll('button')].find((button) => /Check for updates/.test(button.textContent || ''));
    assert.ok(checkButton);
    await act(async () => {
      checkButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    assert.equal(updateCalls, 0, 'an already waiting update must not require reg.update()');
    assert.equal(getPwaLifecycleState().updateAvailable, true);
    assert.match(document.body.textContent, /A new version of COSMORA is ready/);

    await act(async () => { root.unmount(); });
    resetPwaLifecycleForTests();
  } finally {
    dom.window.close();
  }
});
