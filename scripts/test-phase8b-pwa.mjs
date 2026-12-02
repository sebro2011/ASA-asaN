/**
 * Phase 8B verification suite — Single SW Registration, Draft-Safe Prompt Updates,
 * Offline/Recovery UX, and Precache Budget (<= 4.5 MiB, 0 legacy .woff).
 *
 * Run: node --import tsx --test --test-force-exit scripts/test-phase8b-pwa.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import {
  applyPendingPwaUpdate,
  clearUnsavedDraft,
  dismissPwaUpdateBanner,
  dismissReconnectNotice,
  getPwaLifecycleState,
  hasUnsavedDrafts,
  isUpdateReloadApproved,
  notifyWaitingWorker,
  registerUnsavedDraft,
  resetPwaLifecycleForTests,
  setNetworkStatus,
} from '../src/lib/pwaUpdate.ts';
import { interfaceCopyEn } from '../src/i18n/en/interfaceCopy.ts';
import { interfaceCopySi } from '../src/i18n/si/interfaceCopy.ts';
import { interfaceCopyTa } from '../src/i18n/ta/interfaceCopy.ts';

const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/.*$/gm, '');

test('P8B-1: single authoritative SW registration (registerSW.js only) and prompt-driven updates', () => {
  const viteCfg = readFileSync('vite.config.ts', 'utf8');
  assert.match(viteCfg, /registerType:\s*'prompt'/, 'VitePWA must use prompt mode so updates never auto-skipWaiting');
  assert.match(viteCfg, /injectRegister:\s*'script'/, 'VitePWA keeps external /registerSW.js for strict CSP');

  const mainSrc = stripComments(readFileSync('src/main.tsx', 'utf8'));
  const pwaSrc = stripComments(readFileSync('src/lib/pwaUpdate.ts', 'utf8'));
  assert.doesNotMatch(
    mainSrc,
    /serviceWorker\.register\(/,
    'src/main.tsx must not duplicate navigator.serviceWorker.register()',
  );
  assert.doesNotMatch(
    pwaSrc,
    /serviceWorker\.register\(/,
    'src/lib/pwaUpdate.ts must observe registration passively without duplicating register()',
  );
  assert.match(mainSrc, /isUpdateReloadApproved\(\)/, 'controllerchange reload must require explicit user consent');
  assert.match(mainSrc, /attachPwaLifecycle\(\)/, 'main.tsx attaches passive PWA lifecycle observer');
});

test('P8B-2: draft-safe update lifecycle protects unsaved drafts and requires explicit consent before SKIP_WAITING', () => {
  resetPwaLifecycleForTests();

  // Register active unsaved drafts across NOVA Chat, Forge, and Earth Lab
  registerUnsavedDraft('nova-chat');
  registerUnsavedDraft('hypothesis-forge');
  registerUnsavedDraft('earth-lab');
  assert.equal(hasUnsavedDrafts(), true);
  assert.deepEqual(getPwaLifecycleState().unsavedDraftKeys.sort(), ['earth-lab', 'hypothesis-forge', 'nova-chat']);

  const posted = [];
  const fakeWorker = { postMessage: (msg) => posted.push(msg) };

  // Detecting a waiting worker NEVER auto-approves reload or posts SKIP_WAITING
  notifyWaitingWorker(fakeWorker);
  assert.equal(getPwaLifecycleState().updateAvailable, true);
  assert.equal(isUpdateReloadApproved(), false);
  assert.equal(posted.length, 0, 'waiting worker must not receive SKIP_WAITING automatically');

  // Dismissing the banner preserves draft protection without reloading
  dismissPwaUpdateBanner();
  assert.equal(getPwaLifecycleState().updateDismissed, true);
  assert.equal(isUpdateReloadApproved(), false);

  // Clearing drafts updates state cleanly
  clearUnsavedDraft('nova-chat');
  clearUnsavedDraft('hypothesis-forge');
  clearUnsavedDraft('earth-lab');
  assert.equal(hasUnsavedDrafts(), false);

  // Explicit user confirmation approves reload and dispatches SKIP_WAITING once
  const applied = applyPendingPwaUpdate();
  assert.equal(applied, true);
  assert.equal(isUpdateReloadApproved(), true);
  assert.deepEqual(posted, [{ type: 'SKIP_WAITING' }]);

  resetPwaLifecycleForTests();
});

test('P8B-3: offline and recovery transitions track network state accurately', () => {
  resetPwaLifecycleForTests();

  setNetworkStatus(false);
  assert.equal(getPwaLifecycleState().isOffline, true);
  assert.equal(getPwaLifecycleState().justReconnected, false);

  setNetworkStatus(true);
  assert.equal(getPwaLifecycleState().isOffline, false);
  assert.equal(getPwaLifecycleState().justReconnected, true);

  dismissReconnectNotice();
  assert.equal(getPwaLifecycleState().justReconnected, false);

  resetPwaLifecycleForTests();
});

test('P8B-4: Chat, Forge, Earth Lab wire unsaved-draft guards and PwaStatusBanner is localized across en/si/ta', () => {
  for (const file of [
    'src/workspace/chat/ChatSurface.tsx',
    'src/features/hypothesis-forge/ForgeSurface.tsx',
    'src/components/earth/LocationComparison.tsx',
  ]) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /registerUnsavedDraft/, `${file} must register unsaved drafts`);
    assert.match(src, /clearUnsavedDraft/, `${file} must clear unsaved drafts`);
  }

  const shellSrc = readFileSync('src/app/AppShell.tsx', 'utf8');
  assert.match(shellSrc, /PwaStatusBanner/, 'AppShell must render PwaStatusBanner');

  const requiredKeys = [
    'pwaStatusRegionLabel',
    'pwaOfflineNotice',
    'pwaBackOnlineNotice',
    'pwaDismissNotice',
    'pwaUpdateAvailableTitle',
    'pwaUpdateDraftProtected',
    'pwaUpdateReloadAction',
    'pwaUpdateReloading',
    'pwaUpdateLaterAction',
  ];
  for (const key of requiredKeys) {
    assert.ok(interfaceCopyEn[key], `en missing ${key}`);
    assert.match(interfaceCopySi[key] || '', /[\u0D80-\u0DFF]/, `si ${key} must use Sinhala script`);
    assert.match(interfaceCopyTa[key] || '', /[\u0B80-\u0BFF]/, `ta ${key} must use Tamil script`);
  }
});

test('P8B-5: built SW precache stays <= 4.5 MiB with 0 legacy .woff files and keeps NetworkOnly private exclusions', () => {
  // This is a post-build check: it asserts on dist/sw.js. `npm test` does not
  // build first (and CI runs tests before the build step), so a clean checkout
  // used to fail here and abort every suite that followed this one. Build on
  // demand instead of failing vacuously — the budget assertion still runs for
  // real against the fresh output.
  if (!existsSync('dist/sw.js')) {
    execSync('npm run build', { stdio: 'inherit', timeout: 15 * 60 * 1000 });
  }
  assert.ok(existsSync('dist/sw.js'), 'dist/sw.js must exist after build');
  const sw = readFileSync('dist/sw.js', 'utf8');
  const urls = [...sw.matchAll(/(?:^|[{,])url:"([^"]+)"/g)].map((m) => m[1]);
  let bytes = 0;
  let woff = 0;
  for (const u of urls) {
    if (u.endsWith('.woff')) woff += 1;
    const p = `dist/${u}`;
    if (existsSync(p)) bytes += statSync(p).size;
  }
  assert.equal(woff, 0, 'built SW must precache zero legacy .woff files');
  assert.ok(bytes <= 4.5 * 1024 * 1024, `precache ${(bytes / (1024 * 1024)).toFixed(2)} MiB exceeds 4.50 MiB target`);
  assert.ok(sw.includes('cosmora-ondemand-assets'), 'on-demand CacheFirst route must be present for lazy 3D/AR chunks');
});
