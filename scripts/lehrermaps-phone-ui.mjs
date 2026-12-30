#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

// Isolated UI fixture: no real passwords, backend, storage or production writes.
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const { createServer } = await import('../client/node_modules/vite/dist/node/index.js');
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import App from '/src/pages/App.jsx'; import WorkspaceSurfaceProvider from '/src/components/presentify/WorkspaceSurfaceProvider.jsx'; import {LangProvider} from '/src/contexts/LangContext.jsx'; import {ThemeProvider} from '/src/contexts/ThemeContext.jsx'; import '/src/index.css'; createRoot(document.getElementById('root')).render(<LangProvider><ThemeProvider><WorkspaceSurfaceProvider userKey="phone-fixture"><App userKey="phone-fixture" onLogout={()=>{}} /></WorkspaceSurfaceProvider></ThemeProvider></LangProvider>);`;
const server = await createServer({ root: fileURLToPath(new URL('../client/', import.meta.url)), configFile: false, server: { host: '127.0.0.1', port: 0 }, esbuild: { jsx: 'automatic' }, plugins: [{
  name: 'phone-ui-fixture',
  configureServer(vite) {
    vite.middlewares.use(async (req, res, next) => {
      if (req.url === '/__phone.jsx') { const result = await vite.transformRequest('/__virtual-phone.jsx'); res.setHeader('Content-Type', 'application/javascript'); res.end(result.code); }
      else if (req.url === '/__phone') { res.setHeader('Content-Type', 'text/html'); res.end('<html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><div id="root"></div><script type="module" src="/__phone.jsx"></script></html>'); }
      else next();
    });
  },
  resolveId(id) { if (id === '/__virtual-phone.jsx') return id; },
  load(id) { if (id === '/__virtual-phone.jsx') return entry; },
}] });
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ headless: true });
  mkdirSync('/tmp/lehrermaps-phone-ui', { recursive: true });
  for (const width of [375, 390, 430, 768, 1440]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 1000, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      await page.route('**/api/**', route => route.fulfill({ json: route.request().url().includes('today') ? { tasks: [] } : [] }));
      await page.addInitScript(theme => { localStorage.setItem('lm_theme', theme); localStorage.setItem('lm_smartboard_mode', 'off'); }, theme);
      await page.goto(`${origin}/__phone`);
      const header = page.locator('.lm-tabbar');
      await header.waitFor({ timeout: 12000 });
      if (width <= 600) {
        const menu = page.getByRole('button', { name: 'Menü öffnen', exact: true });
        const rail = page.locator('.lm-focus-rail');
        assert.equal(await rail.count(), 0, 'phone rail starts hidden');
        assert.equal(await header.locator('button:visible').count(), 2, 'brand and one menu action only');
        assert.equal(await header.locator('.lm-mobile-header-context').isVisible(), true);
        await page.screenshot({ path: `/tmp/lehrermaps-phone-ui/${width}-${theme}.png` });
        await menu.click();
        const sheet = page.getByRole('dialog', { name: 'Menü', exact: true });
        await sheet.waitFor();
        await page.screenshot({ path: `/tmp/lehrermaps-phone-ui/${width}-${theme}-menu.png` });
        assert.equal(await sheet.getByRole('button', { name: /Schnellzugriff/ }).count(), 0, 'removed module is absent from the phone menu');
        assert.equal(await sheet.getByRole('button', { name: 'Kontakte', exact: true }).isVisible(), true);
        assert.equal(await sheet.getByRole('button', { name: 'Logineo-Schulportal', exact: true }).count(), 1);
        await sheet.getByRole('button', { name: 'Menü schließen', exact: true }).focus();
        await page.keyboard.press('Shift+Tab');
        assert.equal(await sheet.evaluate(el => el.contains(document.activeElement)), true, 'focus remains in sheet');
        await page.keyboard.press('Escape');
        assert.equal(await menu.evaluate(el => el === document.activeElement), true, 'focus returns to menu');
        await menu.click();
        await sheet.getByRole('button', { name: 'App-Leiste einblenden', exact: true }).click();
        await rail.waitFor();
        await menu.click();
        await sheet.getByRole('button', { name: 'App-Leiste ausblenden', exact: true }).click();
        assert.equal(await rail.count(), 0);
        await menu.click();
        await sheet.getByRole('button', { name: 'Materialien und Fächer öffnen', exact: true }).click();
        await page.locator('.lm-drawer').waitFor();
        await page.keyboard.press('Escape');
        await menu.click();
        await sheet.getByRole('button', { name: 'Kopfzeile ausblenden', exact: true }).click();
        assert.equal(await header.isVisible(), false);
        await page.getByRole('button', { name: 'Kopfzeile einblenden', exact: true }).click();
        await menu.waitFor();
        await page.setViewportSize({ width: 768, height: 1024 });
        await rail.waitFor();
        await page.setViewportSize({ width, height: 844 });
        assert.equal(await rail.count(), 0, 'phone preference is independent of tablet rail');
        await page.keyboard.press('Control+s');
        assert.equal(await header.isVisible(), false);
        assert.equal(await rail.count(), 0);
        await page.keyboard.press('Control+s');
        await rail.waitFor();
        await menu.waitFor();
        await menu.click();
        await sheet.getByRole('button', { name: 'App-Leiste ausblenden', exact: true }).click();
        await menu.click();
        await page.mouse.click(width / 2, 12);
        await sheet.waitFor({ state: 'hidden' });
        const targets = await header.locator('button:visible').evaluateAll(elements => elements.map(el => ({ width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height })));
        assert.ok(targets.every(target => target.width >= 44 && target.height >= 44));
      } else {
        assert.equal(await page.locator('.lm-desktop-primary-nav').isVisible(), true);
        assert.equal(await header.getByRole('button', { name: 'Schnellzugriff', exact: true }).count(), 0);
        assert.equal(await header.getByRole('button', { name: 'Heute', exact: true }).count(), 1);
        assert.equal(await page.locator('.lm-focus-rail').isVisible(), true);
        assert.equal(await page.getByRole('button', { name: 'Menü öffnen', exact: true }).count(), 0);
        // A hidden phone header can coexist with the independent desktop rail.
        // Desktop shortcuts must invert each state, not synchronize the rail.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole('button', { name: 'Menü öffnen', exact: true }).waitFor();
        await page.keyboard.press('Control+s');
        await page.setViewportSize({ width, height: 844 });
        const rail = page.locator('.lm-focus-rail');
        await rail.waitFor();
        assert.equal(await header.isVisible(), false);
        await page.keyboard.press('Control+s');
        await header.waitFor();
        assert.equal(await rail.count(), 0, 'desktop rail independently inverts its prior visible state');
      }
      // Old bookmarks and hash changes must never reopen the removed module.
      await page.goto(`${origin}/__phone#quick-access`);
      await page.locator('.lm-today-view').waitFor({ timeout: 12000 });
      assert.equal(await page.locator('.lm-quick-access-view').count(), 0);
      await page.evaluate(() => { window.location.hash = '#schedule'; });
      await page.locator('.lm-schedule-view').waitFor();
      await page.evaluate(() => { window.location.hash = '#quick-access'; });
      await page.locator('.lm-today-view').waitFor();
      assert.equal(await page.locator('.lm-quick-access-view').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
      assert.deepEqual(errors, [], 'no runtime errors');
      console.log(`PASS ${width}px ${theme}`);
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
