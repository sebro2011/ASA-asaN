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

test('release notes are ordered by posting date and retire after 10 days', async () => {
  const {
    RELEASE_NOTE_TTL_DAYS,
    RELEASE_NOTE_TTL_MS,
    isReleaseNoteVisible,
    msUntilNextExpiry,
    recentReleaseNotes,
    releaseNotes,
    sortByPostedAt,
  } = await import('../src/lib/releaseNotes.ts');

  assert.equal(RELEASE_NOTE_TTL_DAYS, 10);
  assert.equal(RELEASE_NOTE_TTL_MS, 10 * 86_400_000);

  // Every shipped note is a real calendar day with stable, unique ids and
  // complete trilingual copy — nothing here may silently render blank.
  const ids = new Set();
  for (const note of releaseNotes) {
    assert.match(note.postedAt, /^\d{4}-\d{2}-\d{2}$/, `${note.id} needs a YYYY-MM-DD posting date`);
    assert.ok(Number.isFinite(Date.parse(`${note.postedAt}T00:00:00Z`)), `${note.id} has an unparseable date`);
    assert.ok(!ids.has(note.id), `duplicate release note id: ${note.id}`);
    ids.add(note.id);
    assert.ok(note.kind === 'fix' || note.kind === 'feature');
    for (const lang of ['en', 'si', 'ta']) {
      assert.ok(note.title[lang]?.trim(), `${note.id} is missing a ${lang} title`);
      assert.ok(note.description[lang]?.trim(), `${note.id} is missing a ${lang} description`);
    }
    if (note.kind === 'fix') assert.equal(note.href, undefined, 'a fix note does not link anywhere');
  }

  // Order comes from the date, not from the order of the array…
  const unsorted = [
    { id: 'old', postedAt: '2026-12-01' },
    { id: 'new', postedAt: '2026-12-20' },
    { id: 'mid', postedAt: '2026-12-10' },
  ];
  assert.deepEqual(sortByPostedAt(unsorted).map((note) => note.id), ['new', 'mid', 'old']);
  // …and same-day notes keep the order they were written in.
  assert.deepEqual(
    sortByPostedAt([{ id: 'b', postedAt: '2026-12-20' }, { id: 'a', postedAt: '2026-12-20' }]).map((note) => note.id),
    ['b', 'a'],
  );

  // The window is inclusive up to, but not including, the tenth day.
  const probe = { id: 'probe', postedAt: '2026-12-10' };
  const postedAt = Date.parse('2026-12-10T00:00:00Z');
  assert.equal(isReleaseNoteVisible(probe, postedAt + RELEASE_NOTE_TTL_MS - 1), true);
  assert.equal(isReleaseNoteVisible(probe, postedAt + RELEASE_NOTE_TTL_MS), false);
  // A typo in the date hides the note instead of pinning it to the panel.
  assert.equal(isReleaseNoteVisible({ id: 'typo', postedAt: '10/12/2026' }, postedAt), false);

  const now = Date.parse('2026-12-26T09:00:00Z');
  const visible = recentReleaseNotes(releaseNotes, now);
  assert.ok(visible.length > 0, 'the shipped notes should be visible on their own posting days');
  const dates = visible.map((note) => note.postedAt);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'the panel is ordered newest first');
  for (const note of visible) assert.ok(now - Date.parse(`${note.postedAt}T00:00:00Z`) < RELEASE_NOTE_TTL_MS);

  // The dialog schedules a re-render on the next retirement boundary.
  const wait = msUntilNextExpiry(releaseNotes, now);
  assert.ok(Number.isFinite(wait) && wait > 0 && wait <= RELEASE_NOTE_TTL_MS);
  assert.equal(msUntilNextExpiry(releaseNotes, now + 365 * 86_400_000), null, 'nothing is left to expire');
});

test('Update Viewer lists notes newest first with posting dates and drops them after 10 days', async () => {
  const dom = installDom();
  try {
    const React = (await import('react')).default;
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { I18nextProvider } = await import('react-i18next');
    const i18n = (await import('../src/i18n.ts')).default;
    await i18n.changeLanguage('en');
    const { default: UpdateViewer, updateDialogId } = await import('../src/ui/UpdateViewer.tsx');
    const { RELEASE_NOTE_TTL_MS, releaseNotes } = await import('../src/lib/releaseNotes.ts');
    const { resetPwaLifecycleForTests } = await import('../src/lib/pwaUpdate.ts');
    resetPwaLifecycleForTests();

    // A fixed clock (the newest note's posting day) keeps this test honest
    // forever: no wall-clock drift, no assertion that changes with the date.
    const now = Date.parse('2026-12-26T09:00:00Z');
    const expectedIds = releaseNotes
      .filter((note) => now - Date.parse(`${note.postedAt}T00:00:00Z`) < RELEASE_NOTE_TTL_MS)
      .sort((a, b) => Date.parse(`${b.postedAt}T00:00:00Z`) - Date.parse(`${a.postedAt}T00:00:00Z`))
      .map((note) => note.id);

    const root = createRoot(document.getElementById('root'));
    let closeCalls = 0;
    const render = (lang, clock = now) => React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(UpdateViewer, { lang, now: clock, close() { closeCalls += 1; } }),
    );
    await act(async () => { root.render(render('en')); });

    const dialog = document.getElementById(updateDialogId);
    assert.ok(dialog, 'the update dialog has a stable id for its trigger');
    assert.equal(dialog.getAttribute('role'), 'dialog');

    // Newest first, and every row carries the day it was posted.
    const rows = [...dialog.querySelectorAll('[data-update-note]')];
    assert.deepEqual(rows.map((node) => node.getAttribute('data-update-note')), expectedIds);
    assert.equal(rows[0].getAttribute('data-update-note'), 'cosmora-ai-v3', 'the newest note leads the list');
    for (const row of rows) {
      const note = releaseNotes.find((entry) => entry.id === row.getAttribute('data-update-note'));
      const time = row.querySelector('time');
      assert.ok(time, `${note.id} must show its posting date`);
      assert.equal(time.getAttribute('datetime'), note.postedAt);
      assert.ok(time.textContent.trim().length > 0, `${note.id} must render a readable date`);
    }
    const dates = rows.map((row) => row.querySelector('time').getAttribute('datetime'));
    assert.deepEqual(dates, [...dates].sort().reverse(), 'rows run newest to oldest');

    // Fixed notes are interleaved by date and labelled, not hidden in a section.
    const fixRow = dialog.querySelector('[data-update-note="update-checks"]');
    assert.equal(fixRow.getAttribute('data-update-kind'), 'fix');
    assert.equal(fixRow.querySelector('[data-update-badge="fix"]').textContent.trim(), 'Fix');
    assert.match(dialog.textContent, /Notes are kept for 10 days/);

    // Feature notes keep their same-tab deep links.
    const links = [...dialog.querySelectorAll('a[href]')];
    assert.equal(links.length, expectedIds.filter((id) => releaseNotes.find((note) => note.id === id).href).length);
    assert.ok(links.every((link) => !link.hasAttribute('target')), 'feature links must not force a new tab');
    assert.equal(links[1].getAttribute('href'), '/explore/labs#gravity');
    await act(async () => {
      links[1].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    assert.equal(window.location.pathname, '/explore/labs');
    assert.equal(window.location.hash, '#gravity');
    assert.equal(closeCalls, 1, 'a normal feature click closes the dialog');

    await act(async () => { root.render(render('si')); });
    assert.match(dialog.textContent, /මෑත යාවත්කාලීන/);
    assert.match(dialog.querySelector('[data-update-note="update-checks"]').textContent, /විශ්වාසනීය/);
    assert.match(dialog.querySelector('[data-update-note="deep-links"]').textContent, /සබැඳි/);
    assert.match(dialog.textContent, /දින 10ක් රඳවා/);

    await act(async () => { root.render(render('ta')); });
    assert.match(dialog.textContent, /சமீபத்திய புதுப்பிப்புகள்/);
    assert.match(dialog.querySelector('[data-update-note="update-checks"]').textContent, /நம்பகமான/);
    assert.match(dialog.querySelector('[data-update-note="deep-links"]').textContent, /இணைப்புகள்/);
    assert.match(dialog.textContent, /10 நாட்கள்/);

    // Ten days after posting, a note is gone from the panel — no stale entry
    // survives because a build shipped without anyone editing the file.
    await act(async () => { root.render(render('en', Date.parse('2026-12-29T00:00:00Z'))); });
    const afterExpiry = [...dialog.querySelectorAll('[data-update-note]')].map((node) => node.getAttribute('data-update-note'));
    assert.ok(!afterExpiry.includes('community-bookmarks'), 'a note posted on 19 Dec retires on 29 Dec');
    assert.ok(afterExpiry.includes('science-labs'), 'a note posted on 24 Dec is still inside its window');
    assert.deepEqual(afterExpiry, [...afterExpiry].slice().sort((a, b) => {
      const at = (id) => Date.parse(`${releaseNotes.find((note) => note.id === id).postedAt}T00:00:00Z`);
      return at(b) - at(a);
    }), 'the surviving rows are still newest first');

    await act(async () => { root.render(render('en', Date.parse('2027-01-06T00:00:00Z'))); });
    assert.equal(dialog.querySelectorAll('[data-update-note]').length, 0, 'every note has retired');
    const empty = dialog.querySelector('[data-update-empty]');
    assert.ok(empty, 'an empty panel explains itself');
    assert.match(empty.textContent, /No recent updates/);
    assert.match(empty.textContent, /10 days/);
    assert.equal(dialog.querySelectorAll('a[href]').length, 0, 'no feature link survives its note');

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
