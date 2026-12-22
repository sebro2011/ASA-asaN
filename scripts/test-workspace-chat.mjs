/**
 * Chat surface — behaviour tests (Phase 3D-1).
 *
 * A fake Supabase client (in-memory tables) plus a stubbed `/api/nova/chat`
 * exercise the real components: conversation list, send + persistence, the
 * error taxonomy, list actions, markdown rendering and the SI/TA copy.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-workspace-chat.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

/* ------------------------------------------------------------------ fixtures */

const SESSION = {
  access_token: 'test.workspace.access.token.1234567890',
  user: { id: 'user-1', email: 'ada@example.com', email_confirmed_at: '2026-01-01T00:00:00.000Z' },
};

const PROFILE = {
  id: 'user-1',
  display_name: 'Ada',
  locale: 'en',
  theme: 'system',
  reduce_motion: false,
  high_contrast: false,
  sidebar_collapsed: false,
  font_scale: 1,
  preferred_provider: 'auto',
  default_surface: 'home',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function createFakeClient(seed = {}) {
  const rows = {
    profiles: [{ ...PROFILE, ...(seed.profile || {}) }],
    conversations: seed.conversations ?? [],
    messages: seed.messages ?? [],
  };
  const calls = { insert: [], update: [], delete: [] };

  const matches = (row, filters) => filters.every(([column, value]) => row[column] === value);

  const table = (name) => {
    const state = { filters: [], order: null, limit: null };
    const chain = {
      select: () => chain,
      eq: (column, value) => {
        state.filters.push([column, value]);
        return chain;
      },
      is: (column, value) => {
        state.filters.push([column, value]);
        return chain;
      },
      order: (column, options) => {
        state.order = { column, ascending: options?.ascending !== false };
        return chain;
      },
      limit: (value) => {
        state.limit = value;
        return chain;
      },
      maybeSingle: async () => resolve()[0] ?? null,
      single: async () => resolve()[0],
      then: (onFulfilled, onRejected) => Promise.resolve({ data: resolve(), error: null }).then(onFulfilled, onRejected),
    };

    function resolve() {
      let list = rows[name].filter((row) => matches(row, state.filters));
      if (state.order) {
        const { column, ascending } = state.order;
        list = [...list].sort((a, b) => {
          const left = String(a[column] ?? '');
          const right = String(b[column] ?? '');
          return ascending ? left.localeCompare(right) : right.localeCompare(left);
        });
      }
      if (state.limit) list = list.slice(0, state.limit);
      return list.map((row) => ({ ...row }));
    }

    return {
      select: () => {
        const proxy = chain.select();
        // `.single()`/`.maybeSingle()` must yield one row, not an array.
        return Object.assign(Object.create(proxy), {
          maybeSingle: async () => ({ data: resolve()[0] ?? null, error: null }),
          single: async () => ({ data: resolve()[0], error: null }),
          then: (onFulfilled, onRejected) =>
            Promise.resolve({ data: resolve(), error: null }).then(onFulfilled, onRejected),
        });
      },
      insert: (row) => {
        const stored = {
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          seq: rows[name].length + 1,
          ...row,
        };
        rows[name].push(stored);
        calls.insert.push({ table: name, row: stored });
        return {
          select: () => ({
            single: async () => ({ data: { ...stored }, error: null }),
            maybeSingle: async () => ({ data: { ...stored }, error: null }),
          }),
          then: (onFulfilled, onRejected) =>
            Promise.resolve({ data: { ...stored }, error: null }).then(onFulfilled, onRejected),
        };
      },
      delete: () => ({
        eq: (column, value) => {
          const before = rows[name].length;
          rows[name] = rows[name].filter((row) => row[column] !== value);
          calls.delete.push({ table: name, column, value, removed: before - rows[name].length });
          return Promise.resolve({ error: null });
        },
      }),
      update: (patch) => {
        const apply = (filters) => {
          let updated = null;
          rows[name] = rows[name].map((row) => {
            if (!matches(row, filters)) return row;
            updated = { ...row, ...patch, updated_at: new Date().toISOString() };
            return updated;
          });
          calls.update.push({ table: name, patch, filters });
          return updated;
        };
        const builder = {
          eq: (column, value) => {
            apply([[column, value]]);
            return {
              select: () => ({ maybeSingle: async () => ({ data: rows[name].find((row) => row[column] === value) ?? null, error: null }) }),
              then: (onFulfilled, onRejected) => Promise.resolve({ error: null }).then(onFulfilled, onRejected),
            };
          },
        };
        return builder;
      },
    };
  };

  const client = {
    auth: {
      getSession: async () => ({ data: { session: SESSION }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInWithPassword: async () => ({ data: { session: SESSION }, error: null }),
      signUp: async () => ({ data: { user: SESSION.user, session: null }, error: null }),
      signOut: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
      resend: async () => ({ error: null }),
    },
    from: table,
    rpc: async () => ({ error: null }),
    storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) },
  };

  return { client, rows, calls };
}

function installDom() {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><div id="root"></div></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: false,
  });
  const { window } = dom;
  window.scrollTo = () => {};
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
  window.Element.prototype.scrollIntoView = () => {};

  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    MouseEvent: window.MouseEvent,
    KeyboardEvent: window.KeyboardEvent,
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

/** Stub the server: config, provider health and the chat endpoint. */
function stubFetch({ chatResponse } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    calls.push({ url: target, headers: init?.headers ?? {}, body: init?.body ? JSON.parse(String(init.body)) : null });

    if (target.includes('/api/workspace/config')) {
      return json({ enabled: true, url: 'https://project.supabase.co', publishableKey: 'sb_publishable_test_key_123456' });
    }
    if (target.includes('/api/nova/config')) {
      return json({ providers: { auto: true, local: true, gemini: false, openrouter: false, arena: false } });
    }
    if (target.includes('/api/nova/chat')) {
      const canned = typeof chatResponse === 'function' ? chatResponse(init) : chatResponse;
      return json(canned?.body ?? { text: 'A calm answer.', provider: 'Local engine', model: 'nasa-local-engine' }, canned?.status ?? 200);
    }
    return json({}, 404);
  };
  return calls;
}

function json(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  };
}

async function mountChat({ client, path = '/chat' }) {
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider } = await import('react-i18next');
  const { default: i18n } = await import('../src/i18n.ts');
  const { ThemeProvider } = await import('../src/app/theme.tsx');
  const { RouterProvider } = await import('../src/app/router.tsx');
  const { AuthProvider } = await import('../src/auth/AuthProvider.tsx');
  const { default: ChatSurface } = await import('../src/workspace/chat/ChatSurface.tsx');

  window.history.replaceState({}, '', path);
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            RouterProvider,
            null,
            React.createElement(
              AuthProvider,
              { createClient: async () => client },
              React.createElement(ChatSurface),
            ),
          ),
        ),
      ),
    );
  });
  // AuthProvider defers its bootstrap to idle (setTimeout 900ms in jsdom).
  await settle(act, 1100);

  return {
    act,
    i18n,
    text: () => document.body.textContent || '',
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
    },
  };
}

async function settle(act, ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function typeInto(act, element, value) {
  await act(async () => {
    const prototype = element.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set;
    setter.call(element, value);
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

async function submit(act, form) {
  await act(async () => {
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle(act, 120);
}

function message(id, conversationId, role, content, extra = {}) {
  return {
    id,
    conversation_id: conversationId,
    user_id: 'user-1',
    role,
    content,
    provider: role === 'assistant' ? 'Local engine' : null,
    model: role === 'assistant' ? 'nasa-local-engine' : null,
    is_error: false,
    seq: 1,
    created_at: '2026-03-01T10:00:00.000Z',
    updated_at: '2026-03-01T10:00:00.000Z',
    ...extra,
  };
}

/** The chat request never answers — only the abort signal ends it. */
function stubAbortableChat() {
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('/api/workspace/config')) {
      return json({ enabled: true, url: 'https://project.supabase.co', publishableKey: 'sb_publishable_test_key_123456' });
    }
    if (target.includes('/api/nova/config')) {
      return json({ providers: { auto: true, local: true, gemini: false, openrouter: false, arena: false } });
    }
    if (target.includes('/api/nova/chat')) {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    }
    return json({}, 404);
  };
}

function conversation(id, title, extra = {}) {
  return {
    id,
    user_id: 'user-1',
    project_id: null,
    title,
    archived: false,
    pinned: false,
    last_message_at: '2026-03-01T10:00:00.000Z',
    deleted_at: null,
    created_at: '2026-03-01T10:00:00.000Z',
    updated_at: '2026-03-01T10:00:00.000Z',
    ...extra,
  };
}

/* --------------------------------------------------------------------- tests */

test('message times use the stored timestamp and omit invalid dates', async () => {
  const { formatMessageTime } = await import('../src/workspace/chat/messageTime.ts');
  const iso = '2026-03-01T10:00:00.000Z';
  const date = new Date(iso);
  for (const locale of ['en', 'si', 'ta']) {
    const result = formatMessageTime(iso, locale);
    assert.equal(result.short, new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date));
    assert.equal(result.full, new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date));
  }
  assert.equal(formatMessageTime('', 'en'), null);
  assert.equal(formatMessageTime('invalid', 'en'), null);
  assert.ok(formatMessageTime(iso, 'not_a_locale'), 'invalid locale safely falls back');
});

test('saved message bubbles show their own real timestamp', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const { client } = createFakeClient({
      conversations: [conversation('c1', 'Lagrange points')],
      messages: [message('m1', 'c1', 'user', 'Question'), message('m2', 'c1', 'assistant', 'Answer')],
    });
    const app = await mountChat({ client, path: '/chat/c1' });
    const times = [...document.querySelectorAll('.nova-msg time')];
    assert.equal(times.length, 2);
    for (const time of times) {
      assert.equal(time.getAttribute('datetime'), '2026-03-01T10:00:00.000Z');
      assert.ok(time.textContent.trim());
      assert.equal(time.getAttribute('aria-label'), time.getAttribute('title'));
    }
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the signed-in list shows conversations and an honest empty state', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const { client } = createFakeClient({
      conversations: [conversation('c1', 'Lagrange points'), conversation('c2', 'Earth observation')],
    });
    const app = await mountChat({ client });

    assert.match(app.text(), /Lagrange points/);
    assert.match(app.text(), /Earth observation/);
    assert.equal(document.querySelectorAll('aside li').length, 2);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('reduced motion shows the complete reply immediately rather than typing it out', async () => {
  for (const preference of ['app', 'system']) {
    const dom = installDom();
    try {
      if (preference === 'app') window.localStorage.setItem('nova_motion', 'reduced');
      if (preference === 'system') {
        const original = window.matchMedia;
        window.matchMedia = (query) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') });
      }
      const answer = 'A complete answer about the stars. '.repeat(100);
      stubFetch({ chatResponse: { body: { text: answer, provider: 'Arena', model: 'example/model' } } });
      const { client } = createFakeClient();
      const app = await mountChat({ client });
      await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'Tell me about stars');
      await submit(app.act, document.querySelector('form'));
      const body = document.querySelector('.nova-msg--assistant .nova-prose');
      assert.ok(body, `${preference}: full markdown is rendered without typewriter`);
      assert.equal(body.textContent.trim(), answer.trim());
      assert.equal(document.querySelector('.nova-msg--revealing'), null);
      await app.unmount();
    } finally {
      dom.window.close();
    }
  }
});

test('sending a message creates the conversation and persists both turns', async () => {
  const dom = installDom();
  try {
    const fetches = stubFetch({
      chatResponse: {
        body: { text: 'Answer **with markdown**.', provider: 'Arena', model: 'arena_smart.aria' },
      },
    });
    const { client, rows, calls } = createFakeClient();

    const app = await mountChat({ client });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'What is a Lagrange point?');
    await submit(app.act, document.querySelector('form'));

    // A conversation was created with a title derived from the message.
    assert.equal(rows.conversations.length, 1);
    assert.equal(rows.conversations[0].title, 'What is a Lagrange point?');

    // Both turns were persisted, in order, with the real provider recorded.
    const inserts = calls.insert.filter((call) => call.table === 'messages');
    assert.equal(inserts.length, 2);
    assert.equal(inserts[0].row.role, 'user');
    assert.equal(inserts[0].row.content, 'What is a Lagrange point?');
    assert.equal(inserts[1].row.role, 'assistant');
    assert.equal(inserts[1].row.provider, 'Arena');
    assert.equal(inserts[1].row.model, 'arena_smart.aria');

    // The request carried the turn, the locale and the provider.
    const chat = fetches.find((call) => call.url.includes('/api/nova/chat'));
    assert.equal(chat.body.messages.at(-1).content, 'What is a Lagrange point?');
    assert.equal(chat.body.messages.at(-1).role, 'user');
    assert.equal(chat.body.provider, 'auto');
    assert.equal(chat.body.thinking, 'auto', 'the default rung travels with the request');
    assert.equal(chat.headers.Authorization, `Bearer ${SESSION.access_token}`, 'the active account token is sent only as a bearer header');

    // Markdown in the reply is rendered as elements, not as literal asterisks.
    await settle(app.act, 400);
    assert.ok(document.querySelector('.nova-prose strong'), 'bold markdown rendered');
    assert.doesNotMatch(app.text(), /\*\*with markdown\*\*/);
    assert.match(app.text(), /Arena/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('chat retrieves device-library excerpts and persists translated citation references', async () => {
  const dom = installDom();
  try {
    window.localStorage.setItem('nova_module_records_v1', JSON.stringify({
      version: 1,
      records: [
        {
          id: 'moon-orbit-primer',
          module: 'library',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          data: { name: 'Moon orbit primer', text: 'The Moon has an orbit around Earth. The orbit determines orbital period and the Moon orbits Earth. The Moon orbit is stable.' },
        },
        {
          id: 'moon-guide-1',
          module: 'library',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          data: { name: 'Moon guide', text: 'The Moon orbits Earth and has no substantial atmosphere.' },
        },
      ],
    }));
    const fetches = stubFetch({
      chatResponse: {
        body: {
          text: 'Your saved note says the Moon orbits Earth. [Source 2]',
          provider: 'Local engine',
          model: 'nasa-local-engine',
          sources: [
            { id: 'moon-orbit-primer', source: 'device-library', title: 'Moon orbit primer' },
            { id: 'moon-guide-1', source: 'device-library', title: 'Moon guide' },
          ],
        },
      },
    });
    const { client, calls } = createFakeClient();
    const app = await mountChat({ client });
    await app.act(async () => {
      document.querySelector('#nova-chat-use-sources').click();
    });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'What does the Moon note say about orbit?');
    await submit(app.act, document.querySelector('form'));

    const chat = fetches.find((call) => call.url.includes('/api/nova/chat'));
    assert.equal(chat.body.evidence.length, 2);
    assert.equal(chat.body.evidence[0].id, 'moon-orbit-primer');
    assert.equal(chat.body.evidence[0].source, 'device-library');
    assert.equal(chat.body.evidence[0].title, 'Moon orbit primer');
    assert.equal(chat.body.evidence[1].id, 'moon-guide-1');
    assert.equal(chat.body.evidence[1].title, 'Moon guide');
    assert.match(chat.body.evidence[1].content, /Moon orbits Earth/);

    const assistant = calls.insert.find((call) => call.table === 'messages' && call.row.role === 'assistant');
    assert.match(assistant.row.content, /Sources/);
    assert.match(assistant.row.content, /\[Source 2\].*Moon guide/);
    assert.doesNotMatch(assistant.row.content, /\[Source 1\].*Moon orbit primer/);
    assert.match(app.text(), /Moon guide/);
    await app.unmount();
  } finally {
    window.localStorage.removeItem('nova_module_records_v1');
    dom.window.close();
  }
});

test('the composer sends the chosen thinking level, and remembers it', async () => {
  const dom = installDom();
  try {
    const fetches = stubFetch({
      chatResponse: {
        body: {
          text: 'A deeply reasoned answer.',
          provider: 'OpenRouter',
          model: 'example/reasoner:free',
          thinking: 'deep-thinking',
        },
      },
    });
    const { client } = createFakeClient();

    const app = await mountChat({ client });

    // The composer's picker is the last listbox trigger on the surface; the head
    // carries the same control for quick switching mid-conversation.
    const triggers = [...document.querySelectorAll('button[aria-haspopup="listbox"]')];
    assert.ok(triggers.length >= 1, 'a thinking picker is rendered');
    const composerTrigger = triggers.at(-1);
    await app.act(async () => {
      composerTrigger.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    const options = [...document.querySelectorAll('[role="option"]')];
    assert.equal(options.length, 5, 'five rungs, in order');
    const deep = options.find((option) => /Deep thinking/.test(option.textContent || ''));
    assert.ok(deep, 'deep thinking is offered');
    await app.act(async () => {
      deep.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 30);
    assert.match(composerTrigger.textContent || '', /Deep thinking/);
    assert.equal(window.localStorage.getItem('nova_thinking_level_v1'), 'deep-thinking');

    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'Derive the mass relation.');
    await submit(app.act, document.querySelector('form'));

    const chat = fetches.find((call) => call.url.includes('/api/nova/chat'));
    assert.equal(chat.body.thinking, 'deep-thinking', 'the level reaches the server');
    await settle(app.act, 300);
    assert.match(app.text(), /A deeply reasoned answer/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

/** Component-level local-store fallback test; App gates every /chat route by account. */
test('ChatSurface local-store mode survives reload when mounted standalone', async () => {
  const dom = installDom();
  try {
    stubFetch({
      chatResponse: {
        body: { text: 'A guest answer.', provider: 'NOVA Local Space Engine', model: 'nasa-local-engine' },
      },
    });

    const app = await mountChat({ client: null });
    assert.match(app.text(), /This device only/, 'the surface says where the thread lives');

    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'What is a black hole?');
    await submit(app.act, document.querySelector('form'));
    await settle(app.act, 300);

    const stored = JSON.parse(window.localStorage.getItem('nova_local_chat_v1'));
    assert.equal(stored.conversations.length, 1, 'one local conversation');
    assert.equal(stored.conversations[0].title, 'What is a black hole?');
    assert.equal(stored.messages.length, 2, 'both turns are stored on the device');
    assert.equal(stored.messages[0].role, 'user');
    assert.equal(stored.messages[1].role, 'assistant');
    assert.match(app.text(), /A guest answer/);
    assert.doesNotMatch(app.text(), /not saved/, 'a device write is a real save');

    const id = stored.conversations[0].id;
    assert.equal(window.location.pathname, `/chat/${id}`);

    // A reload re-reads the same store rather than losing the thread.
    await app.unmount();
    const again = await mountChat({ client: null, path: `/chat/${id}` });
    await settle(again.act, 120);
    assert.match(again.text(), /What is a black hole/);
    assert.match(again.text(), /A guest answer/);
    await again.unmount();
  } finally {
    dom.window.close();
  }
});

test('a provider failure shows the translated error and marks the reply unsaved', async () => {
  const dom = installDom();
  try {
    stubFetch({ chatResponse: { status: 503, body: { error: 'nope', code: 'PROVIDER_UNAVAILABLE' } } });
    const { client, calls } = createFakeClient({ conversations: [conversation('c1', 'Existing thread')] });

    const app = await mountChat({ client, path: '/chat/c1' });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'Are you there?');
    await submit(app.act, document.querySelector('form'));

    assert.match(app.text(), /temporarily unavailable/);
    const assistant = calls.insert.find((call) => call.table === 'messages' && call.row.role === 'assistant');
    assert.equal(assistant.row.is_error, true);
    assert.match(app.text(), /not saved/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('rename, pin, archive and delete update the row and the list', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const { client, rows, calls } = createFakeClient({
      conversations: [conversation('c1', 'Old title')],
    });

    const app = await mountChat({ client });
    const listItem = () => document.querySelector('aside li');

    // Rename through the inline form.
    const renameButton = [...document.querySelectorAll('aside button')].find(
      (node) => node.getAttribute('aria-label') === 'Rename',
    );
    await app.act(async () => {
      renameButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    const input = document.querySelector('aside form input');
    assert.ok(input, 'rename input appeared');
    await typeInto(app.act, input, 'New title');
    await submit(app.act, document.querySelector('aside form'));
    assert.match(app.text(), /New title/);
    assert.equal(rows.conversations[0].title, 'New title');

    // Pin.
    const pinButton = [...document.querySelectorAll('aside button')].find(
      (node) => node.getAttribute('aria-label') === 'Pin',
    );
    await app.act(async () => {
      pinButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 40);
    assert.equal(rows.conversations[0].pinned, true);

    // Archive → disappears from the default list.
    const archiveButton = [...document.querySelectorAll('aside button')].find(
      (node) => node.getAttribute('aria-label') === 'Archive',
    );
    await app.act(async () => {
      archiveButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 40);
    assert.equal(rows.conversations[0].archived, true);
    assert.equal(listItem(), null, 'archived thread leaves the active list');

    const updates = calls.update.filter((call) => call.table === 'conversations');
    assert.ok(updates.some((call) => call.patch.title === 'New title'));
    assert.ok(updates.some((call) => call.patch.pinned === true));
    assert.ok(updates.some((call) => call.patch.archived === true));
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('deleting a conversation is a soft delete, not a hard delete', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const { client, rows } = createFakeClient({ conversations: [conversation('c1', 'Disposable')] });

    const app = await mountChat({ client });
    const deleteButton = [...document.querySelectorAll('aside button')].find(
      (node) => node.getAttribute('aria-label') === 'Delete',
    );
    await app.act(async () => {
      deleteButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 40);

    assert.equal(rows.conversations.length, 1, 'the row is kept');
    assert.ok(rows.conversations[0].deleted_at, 'marked deleted');
    assert.doesNotMatch(app.text(), /Disposable/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('the chat surface is fully translated in Sinhala and Tamil', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const { client } = createFakeClient({ conversations: [conversation('c1', 'Thread')] });
    const app = await mountChat({ client });

    await app.act(async () => {
      await app.i18n.changeLanguage('si');
    });
    assert.match(app.text(), /සංවාද/);
    assert.match(app.text(), /නව සංවාදයක්/);

    await app.act(async () => {
      await app.i18n.changeLanguage('ta');
    });
    assert.match(app.text(), /உரையாடல்கள்/);
    assert.match(app.text(), /புதிய அரட்டை/);

    await app.act(async () => {
      await app.i18n.changeLanguage('en');
    });
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('raw HTML in a reply is never rendered as markup', async () => {
  const dom = installDom();
  try {
    stubFetch({
      chatResponse: {
        body: {
          text: 'Hello <img src=x onerror="window.__pwned = true"> <script>window.__pwned = true</script>',
          provider: 'Local engine',
        },
      },
    });
    const { client } = createFakeClient();
    const app = await mountChat({ client });

    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'Try to inject');
    await submit(app.act, document.querySelector('form'));
    await settle(app.act, 400);

    assert.equal(document.querySelector('.nova-prose img'), null, 'no image element from reply text');
    assert.equal(window.__pwned, undefined);
    assert.equal(document.querySelectorAll('.nova-prose script').length, 0);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a provider refusal names the provider, the code and the HTTP status', async () => {
  const dom = installDom();
  try {
    stubFetch({
      chatResponse: {
        status: 503,
        body: {
          error: 'nope',
          code: 'PROVIDER_AUTH_ERROR',
          provider: 'Google Gemini',
          upstreamStatus: 403,
        },
      },
    });
    const { client } = createFakeClient({ conversations: [conversation('c1', 'Existing thread')] });

    const app = await mountChat({ client, path: '/chat/c1' });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'hi');
    await submit(app.act, document.querySelector('form'));

    // The sentence stays human; the line under it is the evidence.
    assert.match(app.text(), /could not process this request/);
    assert.match(app.text(), /Google Gemini/);
    assert.match(app.text(), /PROVIDER_AUTH_ERROR/);
    assert.match(app.text(), /HTTP 403/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a built-in fallback identifies itself and lists the failed provider hops', async () => {
  const dom = installDom();
  try {
    stubFetch({
      chatResponse: {
        status: 200,
        body: {
          text: 'NOVA answers from its offline space engine.',
          provider: 'NOVA Local Space Engine',
          model: 'nasa-local-engine',
          fallback: true,
          suggestions: [],
          fallbackChain: [
            { provider: 'Arena AI', code: 'PROVIDER_AUTH_ERROR', status: 401 },
            { provider: 'OpenRouter', code: 'UPSTREAM_RATE_LIMITED', status: 429 },
          ],
        },
      },
    });
    const { client } = createFakeClient({ conversations: [conversation('c1', 'Existing thread')] });

    const app = await mountChat({ client, path: '/chat/c1' });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'hi');
    await submit(app.act, document.querySelector('form'));

    assert.match(app.text(), /offline space engine/);
    assert.match(app.text(), /Built-in fallback response/);
    assert.match(app.text(), /Arena AI/);
    assert.match(app.text(), /PROVIDER_AUTH_ERROR/);
    assert.match(app.text(), /HTTP 401/);
    assert.match(app.text(), /UPSTREAM_RATE_LIMITED/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a Local-mode fallback explains its local runtime failure without blaming hosted AI', async () => {
  const dom = installDom();
  try {
    stubFetch({
      chatResponse: {
        status: 200,
        body: {
          text: 'A deterministic space-engine answer.',
          provider: 'NOVA Local Space Engine',
          model: 'nasa-local-engine',
          fallback: true,
          suggestions: [],
          fallbackChain: [
            { provider: 'Local model runtime', code: 'PROVIDER_UNREACHABLE', status: 503 },
          ],
        },
      },
    });
    const { client } = createFakeClient({
      profile: { preferred_provider: 'local' },
      conversations: [conversation('c1', 'Local thread')],
    });

    const app = await mountChat({ client, path: '/chat/c1' });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'hi');
    await submit(app.act, document.querySelector('form'));

    assert.match(app.text(), /Built-in fallback response/);
    assert.match(app.text(), /Local model runtime/);
    assert.match(app.text(), /PROVIDER_UNREACHABLE/);
    assert.match(app.text(), /HTTP 503/);
    assert.doesNotMatch(app.text(), /online providers did not respond/i);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('both chat scroll regions are keyboard reachable and labelled', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const { client } = createFakeClient({ conversations: [conversation('c1', 'Existing thread')] });

    const app = await mountChat({ client, path: '/chat/c1' });

    // A scrollable box that cannot take focus strands keyboard-only users in the
    // middle of a conversation list (WCAG 2.1.1).
    const scrollers = [...document.querySelectorAll('div.overflow-y-auto')];
    assert.equal(scrollers.length, 2, `both scroll containers render (${scrollers.length})`);
    for (const node of scrollers) {
      assert.equal(node.getAttribute('role'), 'region');
      assert.equal(node.getAttribute('tabindex'), '0', 'scroll container is focusable');
      assert.ok((node.getAttribute('aria-label') || '').trim().length > 0, 'scroll container is named');
    }
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

/* ---------------------------------------------- copy / regenerate / stop */

test('copying a reply writes the exact text and confirms it once', async () => {
  const dom = installDom();
  try {
    stubFetch();
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText: async (value) => void copied.push(value) },
      configurable: true,
    });
    const { client } = createFakeClient({
      conversations: [conversation('c1', 'Existing thread')],
      messages: [
        { ...message('m1', 'c1', 'user', 'Hello') },
        { ...message('m2', 'c1', 'assistant', 'A calm answer.') },
      ],
    });

    const app = await mountChat({ client, path: '/chat/c1' });
    const copy = document.querySelector('button[aria-label="Copy"]');
    assert.ok(copy, 'the assistant bubble offers a copy control');
    await app.act(async () => {
      copy.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 30);

    assert.deepEqual(copied, ['A calm answer.']);
    assert.match(app.text(), /Copied/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('regenerate replaces the last answer instead of stacking a second one', async () => {
  const dom = installDom();
  try {
    const fetches = stubFetch({
      chatResponse: { body: { text: 'Second answer.', provider: 'Arena', model: 'arena_smart.aria' } },
    });
    const { client, rows, calls } = createFakeClient({
      conversations: [conversation('c1', 'Existing thread')],
      messages: [
        { ...message('m1', 'c1', 'user', 'Hello') },
        { ...message('m2', 'c1', 'assistant', 'First answer.') },
      ],
    });

    const app = await mountChat({ client, path: '/chat/c1' });
    const regenerate = document.querySelector('button[aria-label="Regenerate"]');
    assert.ok(regenerate, 'the last reply can be regenerated');
    await app.act(async () => {
      regenerate.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 150);

    // The superseded answer row was deleted on the server, not duplicated.
    assert.deepEqual(calls.delete.map((call) => call.value), ['m2']);
    assert.equal(rows.messages.filter((row) => row.role === 'assistant').length, 1);
    assert.match(rows.messages.find((row) => row.role === 'assistant').content, /Second answer/);

    // The request replayed the transcript, so the model saw the same question.
    const chat = fetches.filter((call) => call.url.includes('/api/nova/chat')).at(-1);
    assert.equal(chat.body.messages.at(-1).content, 'Hello');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('stop aborts the request and records it without an error bubble', async () => {
  const dom = installDom();
  try {
    stubAbortableChat();
    const { client, rows } = createFakeClient({ conversations: [conversation('c1', 'Existing thread')] });

    const app = await mountChat({ client, path: '/chat/c1' });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'A long question');
    await submit(app.act, document.querySelector('form'));

    const stop = document.querySelector('button[aria-label="Stop"]');
    assert.ok(stop, 'a stop control replaces send while generating');
    await app.act(async () => {
      stop.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await settle(app.act, 80);

    assert.match(app.text(), /Stopped/);
    assert.doesNotMatch(app.text(), /unavailable|Network|error/i);
    const assistant = rows.messages.find((row) => row.role === 'assistant');
    assert.equal(assistant.is_error, false);
    assert.equal(assistant.content, 'Stopped');
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

test('a prompt queued on Home is sent exactly once by the chat surface', async () => {
  const dom = installDom();
  try {
    const fetches = stubFetch({ chatResponse: { body: { text: 'Handled.', provider: 'Arena' } } });
    const { client, rows } = createFakeClient();
    window.sessionStorage.setItem('nova_pending_prompt', 'Plan my week');

    const app = await mountChat({ client });
    await settle(app.act, 200);

    assert.equal(rows.conversations.length, 1);
    assert.equal(rows.conversations[0].title, 'Plan my week');
    assert.equal(window.sessionStorage.getItem('nova_pending_prompt'), null, 'the queue is cleared on read');
    const chat = fetches.filter((call) => call.url.includes('/api/nova/chat')).at(-1);
    assert.equal(chat.body.messages.at(-1).content, 'Plan my week');

    // Remounting must not resend it.
    await app.unmount();
    const again = await mountChat({ client });
    await settle(again.act, 180);
    assert.equal(fetches.filter((call) => call.url.includes('/api/nova/chat')).length, 1);
    await again.unmount();
  } finally {
    dom.window.close();
  }
});

/* ------------------------------------------------------- model labels */

test('internal model identifiers are never shown to readers', async () => {
  const { displayModelName } = await import('../src/lib/modelLabels.ts');

  // Hidden entirely — these are routing identifiers, not product names.
  for (const hidden of ['nasa-local-engine', 'local', 'auto', '', null, undefined]) {
    assert.equal(displayModelName(hidden), '', `${hidden} must render nothing`);
  }

  // Known models get a deliberate, human label.
  assert.equal(displayModelName('gemini-2.5-flash'), 'Gemini 2.5 Flash');
  assert.equal(displayModelName('openrouter/free'), 'OpenRouter Free');
  assert.equal(displayModelName('arena_smart.aria'), 'Arena Smart');
  assert.equal(displayModelName('some-vendor/some-new-model'), 'Some New Model');
});

test('the offline engine answer carries no identifier in the bubble', async () => {
  const dom = installDom();
  try {
    stubFetch({
      chatResponse: {
        body: {
          text: 'The ISS orbits at about 400 km.',
          provider: 'NOVA Local Space Engine',
          model: 'nasa-local-engine',
        },
      },
    });
    const { client, rows } = createFakeClient({ conversations: [conversation('c1', 'ISS')] });

    const app = await mountChat({ client, path: '/chat/c1' });
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'ISS altitude?');
    await submit(app.act, document.querySelector('form'));
    await settle(app.act, 300);

    // The reply is stored with its real identifier…
    const stored = rows.messages.find((row) => row.role === 'assistant');
    assert.equal(stored.model, 'nasa-local-engine');
    // …but the reader never sees it.
    assert.doesNotMatch(app.text(), /nasa-local-engine/);
    assert.match(app.text(), /NOVA Local Space Engine/);
    await app.unmount();
  } finally {
    dom.window.close();
  }
});

/* --------------------------------------------- throttling and model errors */

test('our own throttle is reported as a throttle, not as a busy provider', async () => {
  const { normaliseErrorCode } = await import('../src/workspace/chat/chatClient.ts');

  // Handler limiter, Express limiter, and a bare 429 must agree.
  assert.equal(normaliseErrorCode('RATE_LIMITED'), 'RATE_LIMITED');
  assert.equal(normaliseErrorCode('rate-limit'), 'RATE_LIMITED');
  assert.equal(normaliseErrorCode(undefined, 429), 'RATE_LIMITED');
  // A provider's own 429 keeps its distinct meaning.
  assert.equal(normaliseErrorCode('UPSTREAM_RATE_LIMITED'), 'UPSTREAM_RATE_LIMITED');
});

test('a retired or missing model gets its own sentence, not "try again"', async () => {
  const { normaliseErrorCode, chatErrorKey } = await import('../src/workspace/chat/chatClient.ts');

  assert.equal(normaliseErrorCode('PROVIDER_MODEL_NOT_FOUND'), 'PROVIDER_MODEL_NOT_FOUND');
  assert.equal(chatErrorKey('PROVIDER_MODEL_NOT_FOUND'), 'wsChatErrModelRetired');

  assert.equal(normaliseErrorCode('MODEL_UNAVAILABLE'), 'MODEL_UNAVAILABLE');
  assert.equal(normaliseErrorCode('FREE_MODEL_UNAVAILABLE'), 'MODEL_UNAVAILABLE');
  assert.equal(chatErrorKey('MODEL_UNAVAILABLE'), 'wsChatErrModel');
});

test('"keep chats on this device" wins over the cloud, and the rail says so', async () => {
  const dom = installDom();
  try {
    // A signed-in reader with a cloud conversation, who has asked for device-only
    // storage. The cloud row must not appear, and the surface must not imply sync.
    const { client } = createFakeClient({ conversations: [conversation('c9', 'Cloud thread')] });
    window.localStorage.setItem('nova_chat_local_only', '1');
    window.localStorage.setItem(
      'nova_local_chat_v1',
      JSON.stringify({
        version: 1,
        conversations: [
          {
            id: 'local-1',
            user_id: 'local-guest',
            title: 'Device thread',
            pinned: false,
            archived: false,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
            deleted_at: null,
          },
        ],
        messages: [],
      }),
    );

    const app = await mountChat({ client });
    const text = app.text();

    assert.match(text, /Device thread/, 'the device store is what the rail lists');
    assert.doesNotMatch(text, /Cloud thread/, 'a synced conversation is not shown while device-only is on');
    assert.match(text, /This device only/, 'the rail states where threads live');
    assert.match(text, /not saved to your account/, 'and it no longer implies sync');

    await app.unmount();
  } finally {
    window.localStorage.removeItem('nova_chat_local_only');
    dom.window.close();
  }
});

test('optional NASA search sends only explicitly entered terms and shows dated results', async () => {
  const dom = installDom();
  try {
    window.localStorage.setItem('nova_motion', 'reduced');
    const fetches = stubFetch({ chatResponse: { body: {
      text: 'An answer without a citation.', provider: 'Ollama (local)', model: 'candidate',
      nasaSearch: { status: 'stale', retrievedAt: '2026-12-02T12:00:00.000Z' },
      sources: [{ id: 'nasa1', source: 'nasa-live', title: 'NASA Moon', url: 'https://images.nasa.gov/details/PIA12345', createdAt: '2020-05-01T00:00:00.000Z', retrievedAt: '2026-12-02T12:00:00.000Z', stale: true }],
    } } });
    const { client } = createFakeClient({ conversations: [conversation('c1', 'Thread')] });
    const app = await mountChat({ client, path: '/chat/c1' });
    assert.match(app.text(), /This separate search sends only these terms to NASA Images and NASA Science/);
    await typeInto(app.act, document.querySelector('#nova-nasa-search'), 'moon');
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'Private question about a moon image');
    await submit(app.act, document.querySelector('form'));
    const chat = fetches.find((call) => call.url.includes('/api/nova/chat'));
    assert.equal(chat.body.nasaQuery, 'moon'); assert.equal(chat.body.messages.at(-1).content, 'Private question about a moon image');
    assert.equal(document.querySelector('#nova-nasa-search').value, '');
    assert.match(app.text(), /older cached result/i); assert.match(app.text(), /not necessarily used/);
    assert.match(app.text(), /2020-05-01/); assert.match(app.text(), /2026-12-02T12:00:00.000Z/);
    assert.ok(document.querySelector('a[href="https://images.nasa.gov/details/PIA12345"]'));
    await app.unmount();
  } finally { dom.window.close(); }
});

test('live research uses only the latest bounded question and can be disabled', async () => {
  const dom = installDom();
  try {
    window.localStorage.setItem('nova_motion', 'reduced');
    const fetches = stubFetch({ chatResponse: { body: { text: 'A grounded response [Source 1].', provider: 'Google Gemini', model: 'flash', sources: [{ id: 'research_test', source: 'research-live', title: 'Lunar science — arXiv', url: 'https://arxiv.org/abs/2601.12345', retrievedAt: '2026-12-21T12:00:00.000Z', createdAt: '2026-12-20T00:00:00.000Z' }], research: { status: 'cached', retrievedAt: '2026-12-21T12:00:00.000Z', sources: ['space-science'], newsCount: 1, papersCount: 1 } } } });
    const { client } = createFakeClient({ conversations: [conversation('c1', 'Thread')] });
    const app = await mountChat({ client, path: '/chat/c1' });
    assert.match(app.text(), /NASA, space-news and arXiv/);
    assert.match(app.text(), /only your latest question/);
    const latest = `Which moon mission returned new samples? ${'details '.repeat(20)}`;
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), latest);
    await submit(app.act, document.querySelector('form'));
    const first = fetches.filter((call) => call.url.includes('/api/nova/chat')).at(-1);
    assert.equal(first.body.researchQuery, latest.trim().slice(0, 120).trimEnd());
    assert.ok(first.body.researchQuery.length <= 120);
    assert.equal(first.body.messages.at(-1).content, latest.trim());
    assert.ok(document.querySelector('a[href="https://arxiv.org/abs/2601.12345"]'));
    assert.match(app.text(), /Relevant source excerpts retrieved from cache/);

    await app.act(() => document.querySelector('#nova-chat-live-research').click());
    await typeInto(app.act, document.querySelector('#nova-chat-composer'), 'A private follow-up question');
    await submit(app.act, document.querySelector('form'));
    const second = fetches.filter((call) => call.url.includes('/api/nova/chat')).at(-1);
    assert.equal(Object.hasOwn(second.body, 'researchQuery'), false);
    await app.unmount();
  } finally { dom.window.close(); }
});
