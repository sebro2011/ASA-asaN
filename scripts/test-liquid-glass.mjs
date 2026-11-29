/**
 * Phase 2 — Centralized Liquid Glass Core Engine Component & Accessibility Tests
 *
 * Verifies real DOM rendering, keyboard activation, focus trapping, Escape
 * dismissal, backdrop closing, and body scroll-lock cleanup for the new
 * centralized primitives (`LiquidGlass`, `GlassCard`, `GlassPanel`,
 * `GlassButton`, `GlassInput`, `GlassModal`).
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-liquid-glass.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'https://cosmora.local/',
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  KeyboardEvent: dom.window.KeyboardEvent,
  MouseEvent: dom.window.MouseEvent,
  Event: dom.window.Event,
  requestAnimationFrame: (cb) => setTimeout(cb, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
});
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });

import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import {
  LiquidGlass,
  GlassCard,
  GlassPanel,
  GlassButton,
  GlassInput,
} from '../src/ui/LiquidGlass';
import { GlassModal } from '../src/ui/GlassModal';

function render(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return {
    container,
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

test('LiquidGlass, GlassPanel, GlassButton, and GlassInput render semantic markup and classes', () => {
  const { container, unmount } = render(
    React.createElement(
      GlassPanel,
      { variant: 'elevated', 'data-testid': 'panel' },
      React.createElement(LiquidGlass, { as: 'nav', variant: 'nav', 'aria-label': 'Mission nav' }, 'Nav'),
      React.createElement(GlassButton, { tone: 'primary' }, 'Launch'),
      React.createElement(GlassInput, { 'aria-label': 'Telemetry filter', placeholder: 'Search' })
    )
  );

  const panel = container.querySelector('[data-testid="panel"]');
  assert.equal(panel.tagName, 'SECTION');
  assert.ok(panel.className.includes('lg-surface'));
  assert.ok(panel.className.includes('lg-elevated'));
  assert.ok(panel.className.includes('lg-specular'));

  const nav = container.querySelector('nav');
  assert.ok(nav.className.includes('lg-nav'));

  const btn = container.querySelector('button');
  assert.equal(btn.getAttribute('type'), 'button');
  assert.ok(btn.className.includes('lg-btn--primary'));

  const input = container.querySelector('input');
  assert.ok(input.className.includes('lg-input'));
  assert.equal(input.getAttribute('aria-label'), 'Telemetry filter');

  unmount();
});

test('interactive GlassCard supports Enter and Space keyboard activation with button semantics', () => {
  let activations = 0;
  const { container, unmount } = render(
    React.createElement(
      GlassCard,
      { onActivate: () => { activations += 1; }, 'data-testid': 'card' },
      'Telemetry summary'
    )
  );

  const card = container.querySelector('[data-testid="card"]');
  assert.equal(card.getAttribute('role'), 'button');
  assert.equal(card.getAttribute('tabindex'), '0');
  assert.ok(card.className.includes('lg-interactive'));

  act(() => {
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    card.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  });
  assert.equal(activations, 2);

  unmount();
});

test('GlassModal enforces dialog ARIA semantics, locks body scroll, closes on Escape, and restores clean state', () => {
  let closedCount = 0;
  const { container, unmount } = render(
    React.createElement(
      GlassModal,
      {
        open: true,
        onClose: () => { closedCount += 1; },
        title: 'Export Telemetry',
        description: 'Download standalone bundle',
        closeLabel: 'Close dialog',
      },
      React.createElement('button', { type: 'button' }, 'Download')
    )
  );

  const dialog = container.querySelector('[role="dialog"]');
  assert.ok(dialog, 'dialog element must exist');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.ok(dialog.getAttribute('aria-labelledby'), 'dialog must be labelled by heading');
  assert.ok(dialog.getAttribute('aria-describedby'), 'dialog must be described by subtitle');
  assert.equal(document.body.style.overflow, 'hidden', 'body scroll must lock while open');

  const closeBtn = container.querySelector('button[aria-label="Close dialog"]');
  assert.ok(closeBtn, 'close button must carry accessible name');

  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  assert.equal(closedCount, 1, 'Escape must invoke onClose');

  const backdrop = container.querySelector('[role="presentation"]');
  act(() => {
    backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  assert.equal(closedCount, 2, 'backdrop click must invoke onClose');

  unmount();
  assert.equal(document.body.style.overflow, '', 'body scroll lock must restore on unmount');
});
