/**
 * COSMORA — Phase 7.1 Targeted Remediation Regression Suite
 *
 * Covers every confirmed Phase 7 Independent QA finding (QA7-1 through QA7-6)
 * and both advisory evaluations (QA7-P1, QA7-P2):
 *  - QA7-1: NOVA Chat historical vs. in-session live announcements (no premature
 *           or historical alert/status announcements on open or thread switch)
 *  - QA7-2: LocationComparison localized coordinate validation (en/si/ta),
 *           aria-invalid/aria-describedby, unique IDs, and blank-input rejection
 *  - QA7-3: ForgeSurface sessionStorage draft clamping to 1200 UTF-16 code units,
 *           surrogate-pair boundary safety, SecurityError & XSS resilience
 *  - QA7-4: /forge return-route preservation (/chat/:id -> /forge -> /chat/:id),
 *           /workspace & direct /forge handling, refresh, back/forward, untrusted URL rejection
 *  - QA7-5: AppShell trilingual document.title across routes + no redundant writes
 *  - QA7-6: ChartFrame localized fallback & all 6 Earth Lab call sites (en/si/ta)
 *  - QA7-P1: WAI-ARIA 1.2 implicit live-region semantics in ChatSurface & ForgeSurface
 *  - QA7-P2: Server /api/gemini-live-token Cache-Control: no-store + Workbox alignment
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase7-1-remediation.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

// Install a persistent JSDOM global environment BEFORE importing react-dom/client
// so React 19 registers its DOM event delegation cleanly on the active window.
const dom = new JSDOM('<!doctype html><html><head><title></title></head><body><div id="root"></div></body></html>', {
  url: 'https://cosmora.local/',
});
const { window } = dom;
window.matchMedia = () => ({
  matches: true,
  media: '',
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
});
window.scrollTo = () => {};
window.Element.prototype.scrollIntoView = () => {};

for (const [key, value] of Object.entries({
  window,
  document: window.document,
  localStorage: window.localStorage,
  sessionStorage: window.sessionStorage,
  HTMLElement: window.HTMLElement,
  HTMLInputElement: window.HTMLInputElement,
  HTMLTextAreaElement: window.HTMLTextAreaElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  MouseEvent: window.MouseEvent,
  CustomEvent: window.CustomEvent,
  PopStateEvent: window.PopStateEvent,
  KeyboardEvent: window.KeyboardEvent,
  MutationObserver: window.MutationObserver,
})) {
  globalThis[key] = value;
}
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { renderToStaticMarkup } = await import('react-dom/server');
const { I18nextProvider } = await import('react-i18next');

const { default: i18n, loadAllLocales } = await import('../src/i18n.ts');
const { interfaceCopyEn } = await import('../src/i18n/en/interfaceCopy.ts');
const { interfaceCopySi } = await import('../src/i18n/si/interfaceCopy.ts');
const { interfaceCopyTa } = await import('../src/i18n/ta/interfaceCopy.ts');
const {
  RouterProvider,
  navigate,
  parseRoute,
  readForgeReturnPath,
  resolveForgeReturnPath,
} = await import('../src/app/router.tsx');
const { default: AppShell } = await import('../src/app/AppShell.tsx');
const { AuthProvider } = await import('../src/auth/AuthProvider.tsx');
const { default: ChatSurface } = await import('../src/workspace/chat/ChatSurface.tsx');
const { default: LocationComparison, validateCustomCoordinates } = await import(
  '../src/components/earth/LocationComparison.tsx'
);
const {
  default: ForgeSurface,
  FORGE_DRAFT_KEY,
  FORGE_DRAFT_MAX_LENGTH,
  clampForgeDraft,
} = await import('../src/features/hypothesis-forge/ForgeSurface.tsx');
const { ChartFrame } = await import('../src/ui/ChartFrame.tsx');
const { app } = await import('../server.ts');

await loadAllLocales();

const read = (path) => readFileSync(path, 'utf8');
const originalFetch = globalThis.fetch;

/** Mounts a fresh React root inside a fresh container on the shared JSDOM window. */
function mountContainer(pathname = '/', state = null) {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(state, '', pathname);
  const container = window.document.createElement('div');
  window.document.body.appendChild(container);
  const root = createRoot(container);

  async function unmount() {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.fetch = originalFetch;
  }

  return { container, root, unmount };
}

async function typeInto(element, value) {
  await act(async () => {
    const proto = element.tagName === 'TEXTAREA'
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    setter?.call(element, value);
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

async function settle(ms = 35) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

function seedGuestChat() {
  const now = '2026-11-26T10:00:00.000Z';
  window.localStorage.setItem(
    'nova_local_chat_v1',
    JSON.stringify({
      version: 1,
      conversations: [
        {
          id: 'conv-hist-reply',
          user_id: 'local-guest',
          title: 'Prior local reply thread',
          pinned: false,
          archived: false,
          created_at: now,
          updated_at: now,
          last_message_at: now,
        },
        {
          id: 'conv-hist-error',
          user_id: 'local-guest',
          title: 'Prior historical error thread',
          pinned: false,
          archived: false,
          created_at: now,
          updated_at: now,
          last_message_at: now,
        },
      ],
      messages: [
        {
          id: 'm-u1',
          conversation_id: 'conv-hist-reply',
          role: 'user',
          content: 'How far is Mars?',
          provider: null,
          model: null,
          is_error: false,
          created_at: now,
        },
        {
          id: 'm-a1',
          conversation_id: 'conv-hist-reply',
          role: 'assistant',
          content: 'Mars orbits at roughly 1.52 AU on average.',
          provider: 'local',
          model: 'local-science',
          is_error: false,
          created_at: now,
        },
        {
          id: 'm-u2',
          conversation_id: 'conv-hist-error',
          role: 'user',
          content: 'Check live telemetry',
          provider: null,
          model: null,
          is_error: false,
          created_at: now,
        },
        {
          id: 'm-e2',
          conversation_id: 'conv-hist-error',
          role: 'assistant',
          content: 'Historical error message from earlier session',
          provider: null,
          model: null,
          is_error: true,
          created_at: now,
        },
      ],
    }),
  );
}

/** Extracts the full opening tag prop text for every `<ChartFrame ...>` in JSX source. */
function extractChartFrameOpeningTags(source) {
  const tags = [];
  const token = '<ChartFrame';
  let idx = 0;
  while ((idx = source.indexOf(token, idx)) !== -1) {
    let i = idx + token.length;
    let braceDepth = 0;
    let inSingle = false;
    let inDouble = false;
    let inBacktick = false;
    while (i < source.length) {
      const ch = source[i];
      const prev = source[i - 1];
      if (!inDouble && !inBacktick && ch === "'" && prev !== '\\') inSingle = !inSingle;
      else if (!inSingle && !inBacktick && ch === '"' && prev !== '\\') inDouble = !inDouble;
      else if (!inSingle && !inDouble && ch === '`' && prev !== '\\') inBacktick = !inBacktick;
      else if (!inSingle && !inDouble && !inBacktick) {
        if (ch === '{') braceDepth += 1;
        else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
        else if (ch === '>' && braceDepth === 0) {
          tags.push(source.slice(idx + token.length, i));
          break;
        }
      }
      i += 1;
    }
    idx = i + 1;
  }
  return tags;
}

/* ============================================================================
 * QA7-1 — NOVA Chat historical vs. in-session live announcements
 * ========================================================================== */

test('QA7-1: opening saved threads does not announce historical replies or errors; new in-session replies/errors announce once', async () => {
  await i18n.changeLanguage('en');
  const mounted = mountContainer('/chat/conv-hist-reply');
  let nextChatResponse = () => ({
    ok: true,
    status: 200,
    json: async () => ({
      text: 'Model response about Europa.',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      fallback: false,
    }),
  });

  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes('/api/nova/config')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          providers: { arena: false, openrouter: false, gemini: true, local: true },
          thinking: { levels: [] },
        }),
      };
    }
    if (target.includes('/api/nova/chat')) {
      return nextChatResponse();
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  seedGuestChat();

  try {
    const renderApp = () =>
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          AuthProvider,
          null,
          React.createElement(RouterProvider, null, React.createElement(ChatSurface)),
        ),
      );

    await act(async () => {
      mounted.root.render(renderApp());
    });
    // AuthProvider defers its bootstrap to idle (setTimeout 900ms in jsdom); wait for it.
    await settle(1100);

    const getSrStatus = () =>
      (mounted.container.querySelector('.sr-only[role="status"]')?.textContent || '').trim();
    const getSrAlert = () =>
      (mounted.container.querySelector('.sr-only[role="alert"]')?.textContent || '').trim();
    const getVisibleAlerts = () =>
      [...mounted.container.querySelectorAll('[role="alert"]')].filter((el) => !el.classList.contains('sr-only'));

    // 1. Opening a saved thread ending in a historical assistant reply
    assert.ok(
      mounted.container.textContent.includes('Mars orbits at roughly 1.52 AU'),
      'Historical assistant reply remains visible in the transcript',
    );
    assert.equal(getSrStatus(), '', 'Historical assistant reply is NOT announced on mount');
    assert.equal(getSrAlert(), '', 'No alert is announced on mount');

    // 2. Switching to a saved thread containing a historical error message
    await act(async () => {
      navigate('/chat/conv-hist-error');
    });
    await settle(40);
    assert.ok(
      mounted.container.textContent.includes('Historical error message from earlier session'),
      'Historical error bubble remains visible',
    );
    assert.equal(getVisibleAlerts().length, 0, 'Historical error bubble does NOT mount with role="alert"');
    assert.equal(getSrAlert(), '', 'Historical error is NOT announced in live alert region');
    assert.equal(getSrStatus(), '', 'Status region stays empty when switching threads');

    // 3. Sending a new user message + receiving a new model reply
    const composer = mounted.container.querySelector('#nova-chat-composer');
    assert.ok(composer, 'Composer textarea exists');
    const form = composer.closest('form');
    assert.ok(form, 'Composer form exists');

    await typeInto(composer, 'Describe Europa subsurface ocean');
    await act(async () => {
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle(60);

    assert.equal(getSrStatus(), 'NOVA replied.', 'New model reply announces polite model status');
    assert.equal(getSrAlert(), '', 'Alert region stays empty on successful model reply');

    // 4. Re-rendering without sending must NOT generate duplicate mutations on the live status node
    let srMutations = 0;
    const srStatusNode = mounted.container.querySelector('.sr-only[role="status"]');
    const observer = new window.MutationObserver(() => {
      srMutations += 1;
    });
    observer.observe(srStatusNode, { childList: true, characterData: true, subtree: true });
    await act(async () => {
      mounted.root.render(renderApp());
    });
    observer.disconnect();
    assert.equal(srMutations, 0, 'Re-rendering causes 0 duplicate mutations to the live status node');

    // 5. Sending a new message + receiving a local fallback reply
    nextChatResponse = () => ({
      ok: true,
      status: 200,
      json: async () => ({
        text: 'Local astronomy reference response.',
        provider: 'local',
        model: 'local-knowledge',
        fallback: true,
      }),
    });
    await typeInto(composer, 'Explain Kepler third law');
    await act(async () => {
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle(60);
    assert.equal(
      getSrStatus(),
      'NOVA replied using the local space knowledge engine.',
      'Local fallback reply announces honest local-engine status',
    );
    assert.equal(getSrAlert(), '', 'Alert region stays empty on local fallback reply');

    // 6. Sending a new message + receiving a new error
    nextChatResponse = () => ({
      ok: false,
      status: 502,
      json: async () => ({
        error: 'Upstream temporarily unavailable',
        code: 'UPSTREAM_ERROR',
      }),
    });
    await typeInto(composer, 'Trigger simulated upstream failure');
    await act(async () => {
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle(60);
    assert.equal(getSrStatus(), '', 'Status region clears when request fails');
    assert.ok(getSrAlert().length > 0, 'New in-session error is announced in live alert region');
    assert.equal(getVisibleAlerts().length, 0, 'Transcript bubbles do not duplicate role="alert"');

    // 7. Switching back to conv-hist-reply resets active session live announcements
    await act(async () => {
      navigate('/chat/conv-hist-reply');
    });
    await settle(40);
    assert.equal(getSrStatus(), '', 'Switching threads clears prior status announcement');
    assert.equal(getSrAlert(), '', 'Switching threads clears prior error announcement');
  } finally {
    await mounted.unmount();
  }
});

/* ============================================================================
 * QA7-2 — LocationComparison validation & ARIA associations
 * ========================================================================== */

test('QA7-2: validateCustomCoordinates enforces valid, boundary, invalid, and blank (HIST-5) coordinate rules', () => {
  assert.equal(validateCustomCoordinates('6.9271', '79.8612').valid, true);
  assert.equal(validateCustomCoordinates('-90', '-180').valid, true);
  assert.equal(validateCustomCoordinates('90', '180').valid, true);
  assert.equal(validateCustomCoordinates('0', '0').valid, true);

  const highLat = validateCustomCoordinates('90.01', '0');
  assert.deepEqual({ valid: highLat.valid, latInvalid: highLat.latInvalid, lonInvalid: highLat.lonInvalid }, {
    valid: false,
    latInvalid: true,
    lonInvalid: false,
  });
  const lowLat = validateCustomCoordinates('-90.01', '0');
  assert.deepEqual({ valid: lowLat.valid, latInvalid: lowLat.latInvalid, lonInvalid: lowLat.lonInvalid }, {
    valid: false,
    latInvalid: true,
    lonInvalid: false,
  });
  const highLon = validateCustomCoordinates('0', '180.01');
  assert.deepEqual({ valid: highLon.valid, latInvalid: highLon.latInvalid, lonInvalid: highLon.lonInvalid }, {
    valid: false,
    latInvalid: false,
    lonInvalid: true,
  });
  const lowLon = validateCustomCoordinates('0', '-180.01');
  assert.deepEqual({ valid: lowLon.valid, latInvalid: lowLon.latInvalid, lonInvalid: lowLon.lonInvalid }, {
    valid: false,
    latInvalid: false,
    lonInvalid: true,
  });

  // Pre-existing HIST-5: blank / whitespace inputs must NOT coerce via Number("") === 0
  const blankBoth = validateCustomCoordinates('', '');
  assert.deepEqual({ valid: blankBoth.valid, latInvalid: blankBoth.latInvalid, lonInvalid: blankBoth.lonInvalid }, {
    valid: false,
    latInvalid: true,
    lonInvalid: true,
  });
  const blankLat = validateCustomCoordinates('   ', '79.86');
  assert.deepEqual({ valid: blankLat.valid, latInvalid: blankLat.latInvalid, lonInvalid: blankLat.lonInvalid }, {
    valid: false,
    latInvalid: true,
    lonInvalid: false,
  });
  assert.equal(validateCustomCoordinates('abc', '10').valid, false);
});

test('QA7-2: LocationComparison localizes coordinate errors across en/si/ta, wires aria-invalid & aria-describedby, and avoids duplicate IDs', async () => {
  const mounted = mountContainer('/explore/earth');
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });

  const primaryArea = { label: 'Colombo', latitude: 6.9271, longitude: 79.8612 };
  const expectedByLocale = {
    en: interfaceCopyEn.earthInvalidCoordsError,
    si: interfaceCopySi.earthInvalidCoordsError,
    ta: interfaceCopyTa.earthInvalidCoordsError,
  };

  try {
    for (const lang of ['en', 'si', 'ta']) {
      await i18n.changeLanguage(lang);
      await act(async () => {
        mounted.root.render(
          React.createElement(
            I18nextProvider,
            { i18n },
            React.createElement(LocationComparison, { key: lang, primaryArea, reducedMotion: true }),
          ),
        );
      });
      await settle(20);

      const latInput = mounted.container.querySelector(`input[aria-label="${i18n.t('earthCustomLatAria')}"]`);
      const lonInput = mounted.container.querySelector(`input[aria-label="${i18n.t('earthCustomLonAria')}"]`);
      const addBtn = mounted.container.querySelector(`button[aria-label="${i18n.t('earthAddCustomCoords')}"]`);
      assert.ok(latInput && lonInput && addBtn, `Coordinate inputs and button exist for ${lang}`);

      // Submit blank coordinates -> rejected with localized error and aria-invalid="true" on both
      await act(async () => {
        addBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      });
      const alertEl = mounted.container.querySelector('p[role="alert"]');
      assert.ok(alertEl, `Alert rendered on blank coordinate submission in ${lang}`);
      assert.equal(alertEl.textContent, expectedByLocale[lang], `Error message localized for ${lang}`);
      assert.ok(alertEl.id && alertEl.id.length > 0, `Alert element carries unique id in ${lang}`);
      assert.equal(latInput.getAttribute('aria-invalid'), 'true');
      assert.equal(lonInput.getAttribute('aria-invalid'), 'true');
      assert.equal(latInput.getAttribute('aria-describedby'), alertEl.id);
      assert.equal(lonInput.getAttribute('aria-describedby'), alertEl.id);

      // Submit invalid lat + valid lon -> only lat marked aria-invalid="true"
      await typeInto(latInput, '95');
      await typeInto(lonInput, '80.5');
      await act(async () => {
        addBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      });
      assert.equal(latInput.getAttribute('aria-invalid'), 'true');
      assert.equal(lonInput.getAttribute('aria-invalid'), 'false');

      // Submit valid boundary coordinates -> clears error and adds custom target
      await typeInto(latInput, '-90');
      await typeInto(lonInput, '180');
      await act(async () => {
        addBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      });
      await settle(20);
      assert.equal(mounted.container.querySelector('p[role="alert"]'), null, `Alert cleared on valid submit in ${lang}`);
      assert.equal(latInput.getAttribute('aria-invalid'), 'false');
      assert.equal(lonInput.getAttribute('aria-invalid'), 'false');
      assert.equal(latInput.getAttribute('aria-describedby'), null);
      assert.equal(lonInput.getAttribute('aria-describedby'), null);
      assert.ok(mounted.container.textContent.includes('-90.00°, 180.00°'), `Valid custom coordinates added in ${lang}`);
    }

    // Two mounted instances produce distinct error IDs (no duplicate IDs)
    await i18n.changeLanguage('en');
    await act(async () => {
      mounted.root.render(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(
            'div',
            null,
            React.createElement(LocationComparison, { primaryArea, reducedMotion: true }),
            React.createElement(LocationComparison, { primaryArea, reducedMotion: true }),
          ),
        ),
      );
    });
    await settle(20);
    const buttons = [...mounted.container.querySelectorAll(`button[aria-label="${i18n.t('earthAddCustomCoords')}"]`)];
    assert.equal(buttons.length, 2);
    await act(async () => {
      buttons[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      buttons[1].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    const alerts = [...mounted.container.querySelectorAll('p[role="alert"]')];
    assert.equal(alerts.length, 2);
    assert.notEqual(alerts[0].id, alerts[1].id, 'Multiple instances use unique error IDs');
  } finally {
    await i18n.changeLanguage('en');
    await mounted.unmount();
  }
});

/* ============================================================================
 * QA7-3 — ForgeSurface session draft length enforcement
 * ========================================================================== */

test('QA7-3: clampForgeDraft enforces 1200-code-unit limit, handles surrogate pairs, CRLF, NUL, and malformed inputs', () => {
  assert.equal(clampForgeDraft(''), '');
  assert.equal(clampForgeDraft(null), '');
  assert.equal(clampForgeDraft(undefined), '');
  assert.equal(clampForgeDraft({ bad: true }), '');
  assert.equal(clampForgeDraft('Solar flares and CMEs'), 'Solar flares and CMEs');
  assert.equal(clampForgeDraft('a'.repeat(1200)).length, 1200);
  assert.equal(clampForgeDraft('a'.repeat(1205)).length, 1200);
  assert.equal(clampForgeDraft('a'.repeat(50000)).length, 1200);
  assert.equal(clampForgeDraft('line1\r\nline2\u0000end'), 'line1\nline2end');

  // Surrogate pair straddling index 1199/1200 must not leave a lone high surrogate
  const boundaryStr = `${'x'.repeat(1199)}🚀tail`;
  const clamped = clampForgeDraft(boundaryStr);
  assert.equal(clamped.length, 1199);
  const lastCode = clamped.charCodeAt(clamped.length - 1);
  assert.ok(lastCode < 0xd800 || lastCode > 0xdbff, 'No unpaired high surrogate at boundary');
});

test('QA7-3: ForgeSurface enforces 1200-char limit across storage states, SecurityError, XSS payloads, and remount', async () => {
  await i18n.changeLanguage('en');
  const mounted = mountContainer('/forge');
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ datasets: [] }) });

  let mountSeq = 0;
  const mountForge = async () => {
    mountSeq += 1;
    await act(async () => {
      mounted.root.render(
        React.createElement(I18nextProvider, { i18n }, React.createElement(ForgeSurface, { key: mountSeq })),
      );
    });
    await settle(15);
    return mounted.container.querySelector('#forge-question');
  };

  try {
    // 1. Empty draft
    window.sessionStorage.clear();
    let area = await mountForge();
    assert.equal(area.value, '');
    assert.equal(area.maxLength, FORGE_DRAFT_MAX_LENGTH);

    // 2. Normal draft + remount restoration + zero localStorage writes
    await typeInto(area, 'Compare Kp index against G2 geomagnetic storms');
    assert.equal(
      window.sessionStorage.getItem(FORGE_DRAFT_KEY),
      'Compare Kp index against G2 geomagnetic storms',
    );
    assert.equal(window.localStorage.getItem(FORGE_DRAFT_KEY), null, 'Never writes draft to localStorage');

    area = await mountForge();
    assert.equal(area.value, 'Compare Kp index against G2 geomagnetic storms', 'Restores draft after remount');

    // 3. Exact 1200 chars
    window.sessionStorage.setItem(FORGE_DRAFT_KEY, 'B'.repeat(1200));
    area = await mountForge();
    assert.equal(area.value.length, 1200);

    // 4. More than 1200 chars (1500)
    window.sessionStorage.setItem(FORGE_DRAFT_KEY, 'C'.repeat(1500));
    area = await mountForge();
    assert.equal(area.value.length, 1200);
    assert.equal(window.sessionStorage.getItem(FORGE_DRAFT_KEY).length, 1200);

    // 5. 50,000-character payload
    window.sessionStorage.setItem(FORGE_DRAFT_KEY, 'D'.repeat(50000));
    area = await mountForge();
    assert.equal(area.value.length, 1200, '50,000-char payload clamped to 1200 in textarea');
    assert.equal(
      window.sessionStorage.getItem(FORGE_DRAFT_KEY).length,
      1200,
      '50,000-char payload healed to 1200 in sessionStorage',
    );

    // 6. Oversized user edit clamped on update
    await typeInto(area, 'E'.repeat(2500));
    assert.equal(area.value.length, 1200, 'Live edits clamped to 1200');
    assert.equal(window.sessionStorage.getItem(FORGE_DRAFT_KEY).length, 1200);

    // 7. Malformed / XSS-like stored payload stays inert text
    const xssPayload = '<img src=x onerror=alert(1)><script>evil()</script> {"unterminated":';
    window.sessionStorage.setItem(FORGE_DRAFT_KEY, xssPayload);
    area = await mountForge();
    assert.equal(area.value, xssPayload);
    assert.equal(mounted.container.querySelectorAll('img, script').length, 0, 'Zero injected DOM nodes');

    // 8. sessionStorage throws SecurityError -> degrades safely without crashing
    const prevDesc = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        const err = new Error('Storage access blocked');
        err.name = 'SecurityError';
        throw err;
      },
    });
    try {
      area = await mountForge();
      assert.equal(area.value, '', 'Degrades cleanly to empty draft on SecurityError');
      await typeInto(area, 'In-memory fallback draft');
      assert.equal(area.value, 'In-memory fallback draft', 'In-memory editing works when sessionStorage throws');
    } finally {
      if (prevDesc) Object.defineProperty(window, 'sessionStorage', prevDesc);
    }
  } finally {
    await mounted.unmount();
  }
});

/* ============================================================================
 * QA7-4 — Forge exit route restoration & validation
 * ========================================================================== */

test('QA7-4: resolveForgeReturnPath validates only canonical internal chat routes and rejects untrusted URLs', () => {
  assert.equal(resolveForgeReturnPath('/chat/conv-123'), '/chat/conv-123');
  assert.equal(resolveForgeReturnPath('/chat/thread%201'), '/chat/thread%201');
  assert.equal(resolveForgeReturnPath('/chat'), '/chat');
  assert.equal(resolveForgeReturnPath('/chat/'), '/chat');

  for (const bad of [
    null,
    undefined,
    123,
    '',
    '/forge',
    '/workspace',
    '/settings',
    '/chat/a/b',
    'https://evil.example/chat/1',
    '//evil.example/chat/1',
    'javascript:alert(1)',
    '/chat/id\r\nInjected: 1',
  ]) {
    assert.equal(resolveForgeReturnPath(bad), '/chat', `Rejected invalid return route: ${String(bad)}`);
  }
});

test('QA7-4: /chat/:id -> /forge -> original /chat/:id, /workspace, direct /forge, refresh, back/forward, and repeat toggles', async () => {
  await i18n.changeLanguage('en');
  const mounted = mountContainer('/chat/conv-hist-reply');
  globalThis.fetch = async (url) => {
    if (String(url).includes('/api/nova/config')) {
      return { ok: true, status: 200, json: async () => ({ providers: { local: true }, thinking: { levels: [] } }) };
    }
    return { ok: true, status: 200, json: async () => ({ datasets: [] }) };
  };
  seedGuestChat();

  const renderChat = (key = 1) =>
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        AuthProvider,
        null,
        React.createElement(RouterProvider, { key }, React.createElement(ChatSurface)),
      ),
    );

  try {
    await act(async () => {
      mounted.root.render(renderChat(1));
    });
    // AuthProvider defers its bootstrap to idle (setTimeout 900ms in jsdom); wait for it.
    await settle(1100);

    // 1. /chat/:id -> /forge -> Back to Chat restores /chat/:id
    const openBtn = mounted.container.querySelector('.nova-chat-mode');
    assert.ok(openBtn, 'Hypothesis Forge button exists in chat header');
    await act(async () => {
      openBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(20);
    assert.equal(window.location.pathname, '/forge');
    assert.equal(readForgeReturnPath(), '/chat/conv-hist-reply');

    // Duplicate navigate('/forge') must not stack duplicate history entries
    const lenBeforeDup = window.history.length;
    await act(async () => {
      navigate('/forge');
    });
    assert.equal(window.history.length, lenBeforeDup, 'No duplicate history entry on repeated /forge');

    // Browser refresh simulation on /forge (remount keeping history.state)
    await act(async () => {
      mounted.root.render(renderChat(2));
    });
    await settle(25);
    assert.equal(window.location.pathname, '/forge');
    assert.ok(mounted.container.querySelector('.forge'), 'Refresh on /forge stays in Forge mode');
    assert.equal(readForgeReturnPath(), '/chat/conv-hist-reply', 'Return path survives refresh via history.state');

    // Exit Forge restores /chat/conv-hist-reply
    let exitBtn = mounted.container.querySelector('.forge-linkbtn');
    assert.ok(exitBtn, 'Exit to Chat button exists in Forge');
    await act(async () => {
      exitBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(20);
    assert.equal(window.location.pathname, '/chat/conv-hist-reply', 'Exiting Forge restores original /chat/:id');

    // 2. Repeated Forge entry & exit
    for (let i = 0; i < 2; i += 1) {
      await act(async () => {
        mounted.container.querySelector('.nova-chat-mode').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      });
      await settle(15);
      assert.equal(window.location.pathname, '/forge');
      await act(async () => {
        mounted.container.querySelector('.forge-linkbtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      });
      await settle(15);
      assert.equal(window.location.pathname, '/chat/conv-hist-reply');
    }

    // 3. /chat (without id) -> /forge -> /chat
    await act(async () => {
      navigate('/chat');
    });
    await act(async () => {
      mounted.container.querySelector('.nova-chat-mode').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.equal(window.location.pathname, '/forge');
    assert.equal(readForgeReturnPath(), '/chat');
    await act(async () => {
      mounted.container.querySelector('.forge-linkbtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.equal(window.location.pathname, '/chat');

    // 4. /workspace -> /forge does NOT invent a conversation ID
    await act(async () => {
      navigate('/workspace');
    });
    await act(async () => {
      navigate('/forge');
    });
    assert.equal(window.location.pathname, '/forge');
    assert.equal(readForgeReturnPath(), '/chat');
    assert.equal(window.history.state?.forgeReturnTo, undefined);

    // 5. Invalid return route tampered in history.state falls back safely to /chat
    window.history.replaceState({ forgeReturnTo: 'https://evil.example/hijack' }, '', '/forge');
    assert.equal(readForgeReturnPath(), '/chat');
    exitBtn = mounted.container.querySelector('.forge-linkbtn');
    await act(async () => {
      exitBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.equal(window.location.pathname, '/chat');

    // 6. Browser back / forward popstate transitions
    await act(async () => {
      navigate('/chat/conv-hist-reply');
      navigate('/forge');
    });
    assert.equal(window.location.pathname, '/forge');
    await act(async () => {
      window.history.replaceState({ novaRoute: '/chat/conv-hist-reply' }, '', '/chat/conv-hist-reply');
      window.dispatchEvent(new window.PopStateEvent('popstate'));
    });
    assert.ok(mounted.container.querySelector('.nova-chat-composer'), 'Popstate back to /chat/:id exits Forge cleanly');
    await act(async () => {
      window.history.replaceState({ forgeReturnTo: '/chat/conv-hist-reply', novaRoute: '/forge' }, '', '/forge');
      window.dispatchEvent(new window.PopStateEvent('popstate'));
    });
    assert.ok(mounted.container.querySelector('.forge'), 'Popstate forward to /forge re-enters Forge cleanly');
    assert.equal(readForgeReturnPath(), '/chat/conv-hist-reply');

    // 7. Direct /forge load with no prior state
    window.history.replaceState(null, '', '/forge');
    assert.equal(readForgeReturnPath(), '/chat');
    await act(async () => {
      mounted.root.render(renderChat(3));
    });
    await settle(25);
    assert.ok(mounted.container.querySelector('.forge'), 'Direct /forge renders Forge immediately');
    await act(async () => {
      mounted.container.querySelector('.forge-linkbtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.equal(window.location.pathname, '/chat');
  } finally {
    await mounted.unmount();
  }
});

/* ============================================================================
 * QA7-5 — Localized AppShell document.title across en/si/ta & routes
 * ========================================================================== */

test('QA7-5: AppShell localizes document.title across en/si/ta and routes without unnecessary title updates', async () => {
  const mounted = mountContainer('/workspace');
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

  let titleWrites = 0;
  let currentTitle = '';
  const prevTitleDesc = Object.getOwnPropertyDescriptor(window.document, 'title');
  Object.defineProperty(window.document, 'title', {
    configurable: true,
    get() {
      return currentTitle;
    },
    set(val) {
      titleWrites += 1;
      currentTitle = String(val);
    },
  });

  const renderShell = (pathname) =>
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          AppShell,
          { route: parseRoute(pathname) },
          React.createElement('div', null, 'content'),
        ),
      ),
    );

  try {
    const expectedWorkspaceTitle = {
      en: 'COSMORA — Astronomy workspace',
      si: 'COSMORA — තාරකා විද්‍යා වැඩ අවකාශය',
      ta: 'COSMORA — வானியல் பணியிடம்',
    };

    for (const lang of ['en', 'si', 'ta']) {
      await act(async () => {
        await i18n.changeLanguage(lang);
      });
      await act(async () => {
        mounted.root.render(renderShell('/workspace'));
      });
      assert.equal(currentTitle, expectedWorkspaceTitle[lang], `/workspace title localized for ${lang}`);

      // Re-rendering same route + locale must not perform redundant document.title writes
      const writesBefore = titleWrites;
      await act(async () => {
        mounted.root.render(renderShell('/workspace'));
      });
      assert.equal(titleWrites, writesBefore, `No redundant document.title update on unchanged /workspace (${lang})`);

      // Switching to /forge updates title in active locale
      await act(async () => {
        mounted.root.render(renderShell('/forge'));
      });
      assert.equal(currentTitle, `${i18n.t('hfTitle')} · COSMORA`, `/forge title localized for ${lang}`);

      // Switching to /explore/earth updates title in active locale
      await act(async () => {
        mounted.root.render(renderShell('/explore/earth'));
      });
      assert.ok(currentTitle.endsWith(' · COSMORA') && !currentTitle.includes('AI workspace'), `/explore/earth title localized for ${lang}`);
    }
  } finally {
    if (prevTitleDesc) {
      Object.defineProperty(window.document, 'title', prevTitleDesc);
    } else {
      delete window.document.title;
    }
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await mounted.unmount();
  }
});

/* ============================================================================
 * QA7-6 — ChartFrame localized fallback & all 6 Earth Lab call sites
 * ========================================================================== */

test('QA7-6: ChartFrame uses localized fallback across en/si/ta, honors ariaLabel without duplicate headings, and all 6 Earth Lab call sites pass localized labels', async () => {
  const expectedFallback = {
    en: interfaceCopyEn.chartFallbackTitle,
    si: interfaceCopySi.chartFallbackTitle,
    ta: interfaceCopyTa.chartFallbackTitle,
  };

  try {
    for (const lang of ['en', 'si', 'ta']) {
      await i18n.changeLanguage(lang);

      // 1. Fallback when ariaLabel, title, eyebrow are all omitted
      const fallbackHtml = renderToStaticMarkup(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(
            ChartFrame,
            {
              xLabel: 'Year',
              yLabel: '°C',
              series: [{ key: 'v', label: 'T2M', color: '#5ed3f2' }],
            },
            React.createElement('div', null, 'plot'),
          ),
        ),
      );
      assert.ok(
        fallbackHtml.includes(`aria-label="${expectedFallback[lang]} — °C (Year): T2M"`),
        `ChartFrame fallback localized in ${lang}`,
      );
      if (lang !== 'en') {
        assert.ok(!fallbackHtml.includes('aria-label="Chart —'), `No English "Chart —" fallback in ${lang}`);
      }

      // 2. Explicit ariaLabel sets role="img" label without rendering a duplicate visible <h4>
      const labeledHtml = renderToStaticMarkup(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(
            ChartFrame,
            {
              ariaLabel: `${i18n.t('earthSpi12ChartLabel')} · Colombo`,
              xLabel: 'Month',
              yLabel: 'SPI-12',
              series: [{ key: 'spi12', label: 'SPI-12', color: '#38bdf8' }],
            },
            React.createElement('div', null, 'plot'),
          ),
        ),
      );
      assert.ok(
        labeledHtml.includes(`aria-label="${i18n.t('earthSpi12ChartLabel')} · Colombo — SPI-12 (Month): SPI-12"`),
        `ChartFrame uses explicit localized ariaLabel in ${lang}`,
      );
      assert.ok(!labeledHtml.includes('<h4'), 'ariaLabel does not inject a duplicate visible heading');

      // 3. All 6 Earth Lab label keys resolve to native non-English text in si/ta
      const sixKeys = [
        'earthMultiParamChart',
        'earthMonthlyChart',
        'earthAnomalyChartTitle',
        'earthClimatologyTitle',
        'earthSpi12ChartLabel',
        'earthExternalSeriesChartLabel',
      ];
      for (const key of sixKeys) {
        const val = i18n.t(key);
        assert.ok(val && val !== key, `${key} resolves in ${lang}`);
        if (lang === 'si') assert.match(val, /[\u0D80-\u0DFF]/, `${key} uses Sinhala script`);
        if (lang === 'ta') assert.match(val, /[\u0B80-\u0BFF]/, `${key} uses Tamil script`);
      }
    }
  } finally {
    await i18n.changeLanguage('en');
  }

  // Verify all 6 previously unlabeled Earth Lab call sites carry explicit localized labels
  const trendSrc = read('src/components/earth/TrendDetective.tsx');
  const multiSrc = read('src/components/earth/MultiSourceResearchHub.tsx');
  assert.ok(trendSrc.includes("ariaLabel={`${t('earthMultiParamChart')} · ${dataset.placeLabel}`}"), 'TrendDetective dual-axis chart labeled');
  assert.ok(trendSrc.includes("ariaLabel={`${compareMode && activeParams.length > 1 ? t('earthMultiParamChart') : t('earthMonthlyChart')} · ${dataset.placeLabel}`}"), 'TrendDetective single-axis chart labeled');
  assert.ok(trendSrc.includes("ariaLabel={`${t('earthAnomalyChartTitle')} · ${meta?.label || anom.code}`}"), 'TrendDetective anomaly chart labeled');
  assert.ok(trendSrc.includes("ariaLabel={`${t('earthClimatologyTitle')} · ${parameterMeta(primaryCode)?.label || primaryCode}`}"), 'TrendDetective climatology chart labeled');
  assert.ok(trendSrc.includes("ariaLabel={`${t('earthSpi12ChartLabel', 'SPI-12 standardized precipitation index')} · ${dataset.placeLabel}`}"), 'TrendDetective SPI-12 chart labeled');
  assert.ok(multiSrc.includes("t('earthExternalSeriesChartLabel', 'External archive time series')"), 'MultiSourceResearchHub chart labeled');

  // Verify EVERY <ChartFrame> across the entire repository (14/14 call sites) supplies title, eyebrow, or ariaLabel
  let totalCallSites = 0;
  for (const file of [
    'src/components/earth/TrendDetective.tsx',
    'src/components/earth/MultiSourceResearchHub.tsx',
    'src/components/earth/LocationComparison.tsx',
    'src/features/hypothesis-forge/ForgeCharts.tsx',
  ]) {
    const tags = extractChartFrameOpeningTags(read(file));
    assert.ok(tags.length > 0, `Found ChartFrame call sites in ${file}`);
    totalCallSites += tags.length;
    for (const props of tags) {
      assert.ok(
        /\b(title|eyebrow|ariaLabel)=/.test(props),
        `Every <ChartFrame> in ${file} supplies title, eyebrow, or ariaLabel`,
      );
    }
  }
  assert.equal(totalCallSites, 14, 'All 14 ChartFrame call sites across src/ verified');
});

/* ============================================================================
 * QA7-P1 — ARIA live-region implicit semantics (no redundant aria-live)
 * ========================================================================== */

test('QA7-P1: ForgeSurface and ChatSurface rely on implicit WAI-ARIA 1.2 live semantics without redundant aria-live', () => {
  const forgeSrc = read('src/features/hypothesis-forge/ForgeSurface.tsx');
  const chatSrc = read('src/workspace/chat/ChatSurface.tsx');

  assert.doesNotMatch(forgeSrc, /role="alert"\s+aria-live="assertive"/, 'ForgeSurface omits redundant aria-live="assertive" on role="alert"');
  assert.doesNotMatch(forgeSrc, /role="status"\s+aria-live="polite"/, 'ForgeSurface omits redundant aria-live="polite" on role="status"');
  assert.doesNotMatch(chatSrc, /role="alert"\s+aria-live="assertive"/, 'ChatSurface omits redundant aria-live="assertive" on role="alert"');
  assert.doesNotMatch(chatSrc, /role="status"\s+aria-live="polite"/, 'ChatSurface omits redundant aria-live="polite" on role="status"');
});

/* ============================================================================
 * QA7-P2 — Server /api/gemini-live-token Cache-Control: no-store + Workbox alignment
 * ========================================================================== */

test('QA7-P2: server enforces Cache-Control: no-store on /api/gemini-live-token aligned with Workbox NetworkOnly', async () => {
  const serverSrc = read('server.ts');
  const cacheableMatch = /const CACHEABLE_GET = new Set\(\[([\s\S]*?)\]\);/.exec(serverSrc);
  assert.ok(cacheableMatch, 'CACHEABLE_GET declared in server.ts');
  assert.ok(!cacheableMatch[1].includes('/api/gemini-live-token'), '/api/gemini-live-token removed from CACHEABLE_GET');

  const viteSrc = read('vite.config.ts');
  assert.ok(viteSrc.includes("'/api/gemini-live-token'"), 'Workbox NetworkOnly continues to exclude /api/gemini-live-token');

  const srv = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = srv.address();
  const get = (path) =>
    new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path, method: 'GET' }, (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }));
      });
      req.on('error', reject);
      req.end();
    });

  try {
    const tokenRes = await get('/api/gemini-live-token');
    assert.equal(tokenRes.statusCode, 404, 'Unimplemented token route still returns 404 (not implemented)');
    const cc = String(tokenRes.headers['cache-control'] || '');
    assert.ok(cc.includes('no-store'), `Expected Cache-Control: no-store on /api/gemini-live-token, got "${cc}"`);
    assert.ok(!cc.includes('public') && !cc.includes('max-age'), 'Token route never sets public or max-age cache headers');

    const healthRes = await get('/api/health');
    assert.equal(healthRes.statusCode, 200);
    assert.ok(String(healthRes.headers['cache-control']).includes('max-age=60'), '/api/health remains cacheable');
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

/* ============================================================================
 * Phase 7.1 trilingual key parity check
 * ========================================================================== */

test('Phase 7.1 i18n parity: all 4 new keys exist across en/si/ta with native Sinhala & Tamil scripts', () => {
  const keys = [
    'earthInvalidCoordsError',
    'chartFallbackTitle',
    'earthSpi12ChartLabel',
    'earthExternalSeriesChartLabel',
  ];

  const enKeys = Object.keys(interfaceCopyEn).sort();
  assert.deepEqual(Object.keys(interfaceCopySi).sort(), enKeys);
  assert.deepEqual(Object.keys(interfaceCopyTa).sort(), enKeys);

  for (const key of keys) {
    assert.ok(interfaceCopyEn[key]?.trim(), `en.${key} present`);
    assert.match(interfaceCopySi[key], /[\u0D80-\u0DFF]/, `si.${key} uses Sinhala script`);
    assert.match(interfaceCopyTa[key], /[\u0B80-\u0BFF]/, `ta.${key} uses Tamil script`);
  }
});
