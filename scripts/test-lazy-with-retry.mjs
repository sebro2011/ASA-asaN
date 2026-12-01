/**
 * lazyWithRetry: retry behaviour (remediation 11.11).
 * A retry must replace only a component whose last import failed. A component that
 * already loaded must keep its loaded type, so healthy surfaces are not remounted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

const listeners = new Map();
globalThis.window = {
  addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
  removeEventListener: () => {},
  dispatchEvent: (evt) => {
    for (const fn of listeners.get(evt.type) ?? []) fn(evt);
    return true;
  },
};
globalThis.CustomEvent = class { constructor(type) { this.type = type; } };

const { lazyWithRetry, dispatchLazyRetry } = await import('../src/lib/lazyWithRetry.ts');
const tick = () => new Promise((r) => setTimeout(r, 20));

function renderUntilSettled(Component) {
  // First call suspends or throws; after a tick the lazy has settled.
  try { renderToString(React.createElement(React.Suspense, { fallback: 'loading' }, React.createElement(Component))); } catch { /* error boundary not needed here */ }
  return tick();
}

test('R1 a component that loaded is not swapped when a retry event fires', async () => {
  let calls = 0;
  const Comp = lazyWithRetry(async () => { calls += 1; return { default: () => React.createElement('p', null, 'ok') }; }, { retries: 0 });
  await renderUntilSettled(Comp);
  assert.equal(calls, 1);
  dispatchLazyRetry();
  await renderUntilSettled(Comp);
  assert.equal(calls, 1, 'a loaded component must not be re-imported on retry');
  assert.match(renderToString(React.createElement(React.Suspense, { fallback: 'loading' }, React.createElement(Comp))), /ok/);
});

test('R2 a component whose import failed is re-imported on retry and then renders', async () => {
  let calls = 0;
  const Comp = lazyWithRetry(async () => {
    calls += 1;
    if (calls === 1) throw new Error('Failed to fetch dynamically imported module: /x.js');
    return { default: () => React.createElement('p', null, 'recovered') };
  }, { retries: 0 });
  await renderUntilSettled(Comp);
  assert.equal(calls, 1);
  dispatchLazyRetry();
  await renderUntilSettled(Comp);
  assert.equal(calls, 2, 'a failed import must be retried');
  assert.match(renderToString(React.createElement(React.Suspense, { fallback: 'loading' }, React.createElement(Comp))), /recovered/);
});
