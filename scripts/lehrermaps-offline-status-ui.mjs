#!/usr/bin/env node
// Isolated component proof: no live API, credentials, or deployment assets.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const clientRequire = createRequire(new URL('../client/package.json', import.meta.url));
const { build } = clientRequire('esbuild');
const { chromium } = clientRequire('playwright');
const clientRoot = path.dirname(clientRequire.resolve('./package.json'));
const bundle = await build({
  stdin: {
    contents: `import React from 'react';
      import { createRoot } from 'react-dom/client';
      import OfflineStatusBar from './src/components/OfflineStatusBar.jsx';
      createRoot(document.getElementById('root')).render(React.createElement(OfflineStatusBar));`,
    resolveDir: clientRoot,
  },
  bundle: true,
  write: false,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{
    name: 'isolated-offline-status',
    setup(builder) {
      builder.onResolve({ filter: /(?:contexts\/LangContext|lib\/(?:api|offlineSnapshot))$/ }, (args) => ({ path: args.path, namespace: 'offline-test' }));
      builder.onLoad({ filter: /.*/, namespace: 'offline-test' }, ({ path: modulePath }) => ({
        contents: modulePath.endsWith('LangContext')
          ? `const t = key => key; export const useLang = () => ({ t });`
          : modulePath.endsWith('/api')
            ? `export async function syncOfflineSnapshot() {
                window.proof.syncs++;
                if (window.proof.fail) throw new Error('Synthetic network failure');
                window.dispatchEvent(new Event('lm-offline-snapshot-synced'));
              }`
            : `export const hasOfflineFallback = () => false;
               export const getOfflineSnapshot = async () => ({ fetchedAt: '2026-10-12T10:00:00Z' });
               export async function clearOfflineSnapshot() {
                 window.dispatchEvent(new Event('lm-offline-snapshot-cleared'));
               }`,
      }));
    },
  }],
});

const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
try {
  const page = await browser.newPage();
  await page.route('http://offline-status.test/', (route) => route.fulfill({ contentType: 'text/html', body: '<header class="lm-tabbar"></header><div id="root"></div>' }));
  await page.goto('http://offline-status.test/');
  await page.evaluate(() => {
    window.proof = { syncs: 0, fail: false, online: true, intervals: [] };
    Object.defineProperty(navigator, 'onLine', { get: () => window.proof.online });
    localStorage.setItem('lm-offline-snapshot-enabled', '1');
    const nativeTimeout = window.setTimeout.bind(window);
    window.setTimeout = (callback, delay, ...args) => {
      if (delay === 6000) { window.proof.dismissToast = callback; return 999; }
      return nativeTimeout(callback, delay, ...args);
    };
    window.setInterval = (callback, delay) => { window.proof.intervals.push({ callback, delay }); return window.proof.intervals.length; };
    window.clearInterval = () => {};
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const toast = page.locator('[role="status"]');
  const panel = page.locator('.lm-offline-panel');
  const waitHidden = () => toast.waitFor({ state: 'detached' });
  const dismissToast = async () => {
    await page.evaluate(() => window.proof.dismissToast?.());
    await waitHidden();
  };
  await page.getByRole('button', { name: 'offline.manage' }).click();
  await panel.waitFor();
  const dispatch = (name) => page.evaluate((event) => window.dispatchEvent(new Event(event)), name);
  await page.waitForFunction(() => window.proof.syncs === 1);
  await waitHidden();
  assert.equal(await page.evaluate(() => window.proof.intervals[0].delay), 600000);
  await page.evaluate(() => window.proof.intervals.at(-1).callback());
  await page.waitForFunction(() => window.proof.syncs === 2);
  await waitHidden();

  await page.evaluate(() => { window.proof.online = false; window.dispatchEvent(new Event('offline')); });
  await toast.waitFor();
  assert.equal(await toast.textContent(), 'offline.offline');
  assert.equal(await panel.locator('strong').textContent(), 'offline.offline');
  assert.equal(await page.getByRole('button', { name: 'offline.sync_now' }).isDisabled(), true);
  await dismissToast();
  await page.evaluate(() => { window.proof.online = true; window.dispatchEvent(new Event('online')); });
  await page.waitForFunction(() => window.proof.syncs === 3);
  await dismissToast();

  await dispatch('lm-offline-fallback-used');
  await toast.waitFor();
  assert.equal(await panel.locator('strong').textContent(), 'offline.stale');
  await dismissToast();
  await page.getByRole('button', { name: 'offline.sync_now' }).click();
  await dismissToast();

  await page.evaluate(() => { window.proof.fail = true; window.proof.intervals.at(-1).callback(); });
  await page.getByText('offline.sync_error', { exact: true }).waitFor();
  await page.evaluate(() => { window.proof.fail = false; });
  await page.getByRole('button', { name: 'offline.sync_now' }).click();
  await dismissToast();

  await dispatch('lm-offline-write-blocked');
  await page.getByText('offline.network_required', { exact: true }).waitFor();
  await dismissToast();
  await dispatch('lm-offline-snapshot-synced');

  await dispatch('lm-offline-fallback-used');
  await toast.waitFor();
  await page.getByRole('button', { name: 'offline.clear' }).click();
  await dismissToast();
  assert.equal(await page.evaluate(() => localStorage.getItem('lm-offline-snapshot-enabled')), null);
  console.log('Offline status UI passed: connectivity notices are transient; offline-copy controls and action-specific errors remain available; background sync preserved.');
} finally {
  await browser.close();
}
