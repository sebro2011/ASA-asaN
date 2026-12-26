/**
 * NOVA Intelligence surface — rendering against the real API contract.
 *
 * `fetch` is stubbed with payloads shaped exactly like the engine's responses, so
 * the test fails if the surface starts showing values the API does not return or
 * if an error code is swallowed.
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-workspace-intelligence.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

function installDom() {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><div id="root"></div></body></html>', {
    url: 'http://localhost/intelligence',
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
    HTMLSelectElement: window.HTMLSelectElement,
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

const STATUS = {
  name: 'NOVA NEXUS',
  architecture: 'NOVA L.I.F.E. — Local Intelligence, Feedback & Evolution',
  version: 1,
  schemaVersion: 1,
  storage: { engine: 'sqlite', fts: true, path: 'local file', ephemeral: true },
  mode: { localOnly: true, executionEnabled: false },
  hardware: { id: 'balanced', label: 'Balanced', contextTokens: 8192, maxConcurrentModels: 1, notes: [] },
  providers: { total: 5, localConfigured: 1, cloudConfigured: 0 },
  counts: { memories: 3, tasks: 2, skills: 1, activeSkills: 1, experiences: 2, verifications: 2, auditEvents: 4 },
  permissions: [],
  graph: { edges: 2, byRelation: {} },
  tools: [],
};

const MEMORY = {
  counts: { total: 1, byCategory: { semantic: 1 } },
  categories: ['working', 'episodic', 'semantic', 'procedural', 'personal'],
  retention: { working: 7, episodic: 180 },
  memories: [
    {
      id: 'mem-1',
      category: 'semantic',
      title: 'Moon phase geometry',
      body: 'The phase follows the Sun-Earth-Moon angle.',
      language: 'en',
      tags: [],
      version: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: null,
    },
  ],
};

const SKILLS = {
  states: ['draft', 'sandbox_testing', 'verification', 'user_approval', 'active'],
  skills: [
    {
      id: 'skill-1',
      name: 'File inventory',
      description: 'List the project files.',
      status: 'verification',
      currentVersion: 1,
      versionCount: 1,
      permissions: ['tools.read'],
    },
  ],
};

const HEALTH = {
  localOnly: true,
  localAvailable: false,
  checkedAt: '2026-01-01T00:00:00.000Z',
  providers: [
    { id: 'ollama', label: 'Ollama', kind: 'local', status: 'error', ok: false, latencyMs: 3, models: [], detail: 'ECONNREFUSED' },
    { id: 'gemini', label: 'Google Gemini', kind: 'cloud', status: 'blocked', ok: false, latencyMs: null, models: [], detail: 'LOCAL_ONLY' },
  ],
};

const BENCH = {
  runId: 'bench-1',
  measuredAt: '2026-01-01T00:00:00.000Z',
  total: 7,
  passed: 7,
  byLanguage: { en: { total: 2, passed: 2, latencyMs: 1.2 }, si: { total: 2, passed: 2, latencyMs: 0.8 } },
  results: [
    { caseId: 'lang-en', name: 'English detected', language: 'en', passed: true, latencyMs: 0.4, detail: 'detected en' },
  ],
};

/**
 * `overrides` are checked before the built-in answers, so a test can hand the
 * surface a different engine state (a paused run, a missing owner) without
 * copying the whole contract.
 */
function stubFetch({ failStatus = false, calls = [], overrides = [] } = {}) {
  window.localStorage.setItem('nova-auth', JSON.stringify({ access_token: 'test-owner-access-token' }));
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({
      url,
      method: init.method || 'GET',
      body: init.body ? JSON.parse(init.body) : null,
      authorization: init.headers?.authorization || null,
    });
    const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, headers: { get: () => 'application/json' } });

    for (const rule of overrides) {
      const answer = rule(url, init, json);
      if (answer) return answer;
    }
    if (url.endsWith('/status')) {
      return failStatus ? json({ error: 'Engine offline', code: 'LIFE_ENGINE_OFFLINE' }, 503) : json(STATUS);
    }
    if (url.includes('/memory/search')) return json({ query: 'phase', strategy: 'fts', results: [] });
    if (url.includes('/memory')) return json(MEMORY);
    if (url.endsWith('/tasks') && (init.method || 'GET') === 'GET') return json({ tasks: [] });
    if (url.endsWith('/skills')) return json(SKILLS);
    if (url.endsWith('/experiences')) return json({ experiences: [] });
    if (url.endsWith('/verifications')) return json({ verifications: [] });
    if (url.includes('/providers/health')) return json(HEALTH);
    if (url.endsWith('/config')) return json({ localOnly: true, executionEnabled: false, providers: [], hardware: {} });
    if (url.endsWith('/security/grants')) return json([{ id: 'tools.execute', granted: true }]);
    if (url.endsWith('/security')) {
      return json({
        permissions: [
          { id: 'memory.read', level: 'read', label: 'Read memories', granted: true, requiresApproval: false },
          { id: 'tools.execute', level: 'execute', label: 'Run allowlisted test commands', granted: false, requiresApproval: true },
        ],
        audit: [{ id: 'a1', kind: 'memory.created', severity: 'info', subject: 'mem-1', detail: {}, created_at: '2026-01-01T00:00:00.000Z' }],
        tools: [{ id: 'tests.run', level: 'execute', granted: false, enabled: false }],
        executionEnabled: false,
      });
    }
    if (url.endsWith('/benchmarks')) return json({ dataset: [{ id: 'lang-en', suite: 'language', name: 'English', language: 'en' }], history: [] });
    if (url.endsWith('/benchmarks/run')) return json(BENCH);
    return json({}, 404);
  };
}

async function mount() {
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { I18nextProvider } = await import('react-i18next');
  const { default: i18n } = await import('../src/i18n.ts');
  const { default: IntelligenceSurface } = await import('../src/workspace/intelligence/IntelligenceSurface.tsx');
  document.getElementById('root').innerHTML = '';
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(IntelligenceSurface)));
  });
  const settle = async (ms = 60) =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  await settle(120);
  return {
    act,
    settle,
    text: () => document.getElementById('root').textContent || '',
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
    },
  };
}

const clickTab = async (app, label) => {
  const tab = [...document.querySelectorAll('[role="tab"]')].find((node) => (node.textContent || '').trim() === label);
  assert.ok(tab, `tab ${label} exists`);
  await app.act(async () => {
    tab.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  await app.settle(100);
};

test('the overview shows the mode, hardware and counts the API returned', async () => {
  installDom();
  const calls = [];
  stubFetch({ calls });
  const app = await mount();
  try {
    assert.match(app.text(), /NOVA Intelligence/);
    assert.ok(calls.some((call) => call.url.endsWith('/status') && call.authorization === 'Bearer test-owner-access-token'));
    assert.match(app.text(), /LOCAL_ONLY/);
    assert.match(app.text(), /Balanced/);
    assert.match(app.text(), /sqlite/);
    // Counts come from status.counts, not from a hard-coded number.
    assert.match(app.text(), /Memories\s*3/);
    assert.match(app.text(), /Active skills\s*1\/1/);
    // A temp-directory database on a read-only deployment must be labelled.
    assert.match(app.text(), /Temporary storage/);
    assert.equal(document.querySelectorAll('[role="tab"]').length, 8);
  } finally {
    await app.unmount();
  }
});

test('memory and skills panels render real records and honest empty states', async () => {
  installDom();
  stubFetch();
  const app = await mount();
  try {
    await clickTab(app, 'Memory');
    assert.match(app.text(), /Moon phase geometry/);
    assert.match(app.text(), /Semantic/);

    await clickTab(app, 'Skills');
    assert.match(app.text(), /File inventory/);
    assert.match(app.text(), /Current v1/);
    assert.match(app.text(), /Request approval/);

    await clickTab(app, 'Experiences');
    assert.match(app.text(), /No experience recorded yet\./);

    await clickTab(app, 'Verification');
    assert.match(app.text(), /No verification record yet\./);
  } finally {
    await app.unmount();
  }
});

test('models and security panels expose real provider and permission state', async () => {
  installDom();
  const calls = [];
  stubFetch({ calls });
  const app = await mount();
  try {
    await clickTab(app, 'Models & runtime');
    const healthCall = calls.find((call) => call.url.includes('/providers/health'));
    assert.ok(healthCall, 'health was requested');
    assert.match(app.text(), /Ollama/);
    assert.match(app.text(), /blocked/);
    assert.match(app.text(), /Local model available: no/);

    await clickTab(app, 'Security');
    assert.match(app.text(), /tools\.execute/);
    assert.match(app.text(), /needs approval/);
    assert.match(app.text(), /memory\.created/);
    assert.match(app.text(), /disabled/);

    const grantButton = [...document.querySelectorAll('button')].find((node) => (node.textContent || '').trim() === 'Grant');
    assert.ok(grantButton, 'a grant control exists');
    await app.act(async () => {
      grantButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await app.settle(80);
    const grant = calls.find((call) => call.url.endsWith('/security/grants'));
    assert.ok(grant);
    assert.deepEqual(grant.body, { capability: 'tools.execute', granted: true });
  } finally {
    await app.unmount();
  }
});

test('benchmarks run against the API and display measured results', async () => {
  installDom();
  const calls = [];
  stubFetch({ calls });
  const app = await mount();
  try {
    await clickTab(app, 'Benchmarks');
    assert.match(app.text(), /1 reproducible case/);
    const runButton = [...document.querySelectorAll('button')].find((node) => /Run benchmarks/.test(node.textContent || ''));
    assert.ok(runButton);
    await app.act(async () => {
      runButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await app.settle(120);
    assert.ok(calls.some((call) => call.url.endsWith('/benchmarks/run') && call.method === 'POST'));
    assert.match(app.text(), /7 \/ 7 cases passed/);
    assert.match(app.text(), /English detected/);
  } finally {
    await app.unmount();
  }
});

test('a failing engine shows its code, never a fabricated value', async () => {
  installDom();
  stubFetch({ failStatus: true });
  const app = await mount();
  try {
    assert.match(app.text(), /The engine did not answer this request\./);
    assert.match(app.text(), /LIFE_ENGINE_OFFLINE/);
    assert.doesNotMatch(app.text(), /Memories/);
  } finally {
    await app.unmount();
  }
});

/* ------------------------------------------------ regression: the owner session */

test('an unconfigured owner explains itself instead of a bare error', async () => {
  installDom();
  const calls = [];
  stubFetch({
    calls,
    overrides: [
      (url, _init, json) =>
        url.endsWith('/status')
          ? json({ error: 'NOVA Intelligence owner authentication is not configured.', code: 'LIFE_AUTH_NOT_CONFIGURED' }, 503)
          : null,
    ],
  });
  const app = await mount();
  try {
    // The engine's own message stays visible, and the page adds what to configure.
    assert.match(app.text(), /LIFE_AUTH_NOT_CONFIGURED/);
    assert.match(app.text(), /NOVA_LIFE_OWNER_ID/);
    assert.match(app.text(), /docs\/NOVA_INSTALLATION_GUIDE\.md/);
    assert.match(app.text(), /Try again/);
  } finally {
    await app.unmount();
  }
});

/* ---------------------------------------------------- regression: skill approval */

test('a skill approval is recorded for the version the engine will activate', async () => {
  installDom();
  const calls = [];
  const skill = {
    id: 'skill-9',
    name: 'Tree summariser',
    description: 'Summarise the project tree.',
    status: 'user_approval',
    currentVersion: 2,
    versionCount: 2,
    permissions: ['tools.read'],
  };
  stubFetch({
    calls,
    overrides: [
      (url) => (url.endsWith('/skills') ? { ok: true, status: 200, json: async () => ({ skills: [skill], states: [] }) } : null),
      (url) =>
        url.endsWith('/skills/skill-9/approve')
          ? { ok: true, status: 200, json: async () => ({ skill: { ...skill, status: 'user_approval' }, approval: { id: 'approval-1' } }) }
          : null,
      (url) =>
        url.endsWith('/skills/skill-9/activate')
          ? { ok: true, status: 200, json: async () => ({ skill: { ...skill, status: 'active', currentVersion: 2 } }) }
          : null,
    ],
  });
  const app = await mount();
  try {
    await clickTab(app, 'Skills');
    const approve = [...document.querySelectorAll('button')].find((node) => /Approve and activate/.test(node.textContent || ''));
    assert.ok(approve, 'the approval button is offered for a skill awaiting approval');
    await app.act(async () => {
      approve.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await app.settle(120);

    const approveCall = calls.find((call) => call.url.endsWith('/skills/skill-9/approve'));
    assert.ok(approveCall, 'the skill’s own approve endpoint is used');
    assert.equal(approveCall.body.decision, 'approved');
    assert.ok(calls.some((call) => call.url.endsWith('/skills/skill-9/activate')), 'activation follows the approval');
    // The old bug: an approval decided against the bare skill id, which activate can never find.
    const decidedByHand = calls.find(
      (call) => call.url.endsWith('/security/approvals') && call.body?.subjectType === 'skill' && call.body?.subjectId === 'skill-9',
    );
    assert.equal(decidedByHand, undefined, 'the surface must not invent the approval subject');
    assert.match(app.text(), /Approval recorded/);
  } finally {
    await app.unmount();
  }
});

/* ------------------------------------------------------- task approval round trip */

test('a task that pauses on a tool approval can be approved and continued from the same card', async () => {
  installDom();
  const calls = [];
  const steps = [
    { id: 'step-1', seq: 1, title: 'Understand the objective', status: 'completed', error: null },
    { id: 'step-2', seq: 2, title: 'Use tests.run', status: 'pending', error: 'approval required: tools.execute' },
  ];
  let runs = 0;
  stubFetch({
    calls,
    overrides: [
      (url, init) =>
        url.endsWith('/tasks') && (init.method || 'GET') === 'POST'
          ? { ok: true, status: 200, json: async () => ({ id: 'task-7', objective: 'run the tests', status: 'draft', steps: [] }) }
          : null,
      (url, init) => {
        if (!url.endsWith('/tasks/task-7/run')) return null;
        const body = init.body ? JSON.parse(init.body) : {};
        if (body.toolApprovals?.['tests.run'] === 'approval-decided') {
          return {
            ok: true,
            status: 200,
            json: async () => ({ task: { id: 'task-7', objective: 'run the tests', status: 'completed', steps }, paused: false }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            task: { id: 'task-7', objective: 'run the tests', status: 'awaiting_approval', steps },
            paused: true,
            capability: 'tools.execute',
            approval: { id: 'approval-pending', note: 'tests.run', subject_type: 'task', subject_id: 'task-7' },
          }),
        };
      },
      (url, init) =>
        url.endsWith('/security/approvals') && (init.method || 'GET') === 'POST'
          ? { ok: true, status: 200, json: async () => ({ id: 'approval-decided', decision: 'approved' }) }
          : null,
    ],
  });
  const app = await mount();
  try {
    // Ask for the execute-level tool explicitly, then run.
    const allow = [...document.querySelectorAll('input[type="checkbox"]')].find((node) => true);
    assert.ok(allow, 'the tests.run opt-in exists');
    await app.act(async () => {
      allow.click();
    });
    const objective = document.querySelector('input[aria-label="Objective"]');
    assert.ok(objective, 'the objective field is labelled for assistive tech');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await app.act(async () => {
      setter.call(objective, 'run the tests');
      objective.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    const run = [...document.querySelectorAll('button')].find((node) => /Plan and run/.test(node.textContent || ''));
    await app.act(async () => {
      run.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await app.settle(120);

    const created = calls.find((call) => call.url.endsWith('/tasks') && call.method === 'POST');
    assert.deepEqual(created.body.allowedTools, ['tests.run'], 'the opt-in is what allows the tool');
    assert.match(app.text(), /Paused: tools\.execute needs your approval for tests\.run/);
    assert.match(app.text(), /Use tests\.run/, 'the plan is shown, including the step that stopped');

    const continueButton = [...document.querySelectorAll('button')].find((node) => /Approve and continue/.test(node.textContent || ''));
    assert.ok(continueButton, 'the paused card can be resolved in place');
    await app.act(async () => {
      continueButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await app.settle(150);

    const decision = calls.find((call) => call.url.endsWith('/security/approvals'));
    assert.equal(decision.body.subjectType, 'task');
    assert.equal(decision.body.subjectId, 'task-7');
    assert.equal(decision.body.note, 'tests.run');
    const resumed = calls.filter((call) => call.url.endsWith('/tasks/task-7/run')).pop();
    assert.deepEqual(resumed.body.toolApprovals, { 'tests.run': 'approval-decided' }, 'the decision is handed back to the run');
    assert.equal(document.body.textContent.includes('Paused: tools.execute'), false, 'the pause clears once the task continues');
  } finally {
    await app.unmount();
  }
});

/* --------------------------------------------------- regressions: honest values */

test('an unknown memory category is shown as the engine spelled it, not guessed', async () => {
  installDom();
  stubFetch({
    overrides: [
      (url, _init, json) =>
        url.includes('/memory') && !url.includes('/search')
          ? json({
              counts: { total: 1, byCategory: { custom: 1 } },
              categories: ['semantic'],
              retention: {},
              memories: [
                {
                  id: 'mem-x',
                  category: 'custom-embedding',
                  title: 'Imported note',
                  body: 'Kept with its own category.',
                  language: 'en',
                  tags: [],
                  version: 1,
                  createdAt: '2026-01-01T00:00:00.000Z',
                  updatedAt: '2026-01-01T00:00:00.000Z',
                  expiresAt: null,
                },
              ],
            })
          : null,
    ],
  });
  const app = await mount();
  try {
    await clickTab(app, 'Memory');
    assert.match(app.text(), /custom-embedding/);
  } finally {
    await app.unmount();
  }
});

test('a benchmark run re-reads the history so the new run is listed', async () => {
  installDom();
  const calls = [];
  stubFetch({ calls });
  const app = await mount();
  try {
    await clickTab(app, 'Benchmarks');
    const before = calls.filter((call) => call.url.endsWith('/benchmarks')).length;
    const runButton = [...document.querySelectorAll('button')].find((node) => /Run benchmarks/.test(node.textContent || ''));
    await app.act(async () => {
      runButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await app.settle(150);
    const after = calls.filter((call) => call.url.endsWith('/benchmarks')).length;
    assert.ok(after > before, 'the history endpoint is read again after a measured run');
  } finally {
    await app.unmount();
  }
});

/* ------------------------------------------------------------ tabs are real tabs */

test('the tab strip is wired: aria-controls, one tab stop, arrow keys move selection', async () => {
  installDom();
  stubFetch();
  const app = await mount();
  try {
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    assert.equal(tabs.length, 8);
    for (const tab of tabs) {
      const controls = tab.getAttribute('aria-controls');
      assert.ok(controls, 'every tab declares the panel it controls');
      assert.equal(tab.hasAttribute('id'), true);
    }
    const selected = tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true');
    assert.equal(selected.length, 1);
    assert.equal(selected[0].getAttribute('tabindex'), '0');
    assert.equal(tabs.filter((tab) => tab.getAttribute('tabindex') === '-1').length, 7);

    const panel = document.querySelector('[role="tabpanel"]');
    assert.equal(panel.id, selected[0].getAttribute('aria-controls'));
    assert.equal(panel.getAttribute('aria-labelledby'), selected[0].id);

    await app.act(async () => {
      selected[0].dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await app.settle(80);
    const next = [...document.querySelectorAll('[role="tab"]')].find((tab) => tab.getAttribute('aria-selected') === 'true');
    assert.equal(next.textContent.trim(), 'Memory', 'ArrowRight selects the next tab');
    assert.equal(document.activeElement, next, 'focus follows the selection');
  } finally {
    await app.unmount();
  }
});
