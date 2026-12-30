#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const { createServer } = await import('../client/node_modules/vite/dist/node/index.js');
// Isolated in-memory API: this audit must not modify the teacher's saved data.
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import App from '/src/pages/App.jsx'; import {LangProvider} from '/src/contexts/LangContext.jsx'; import {ThemeProvider} from '/src/contexts/ThemeContext.jsx'; import '/src/index.css'; createRoot(document.getElementById('root')).render(<LangProvider><ThemeProvider><App userKey="navigation-audit" initialSubjectId="informatik" onLogout={()=>{}} /></ThemeProvider></LangProvider>);`;
const scratch = mkdtempSync(path.join(tmpdir(), 'website-navigation-e2e-'));
const server = await createServer({ cacheDir: path.join(scratch, 'vite'), root: fileURLToPath(new URL('../client/', import.meta.url)), configFile: false, server: { host: '127.0.0.1', port: 0 }, esbuild: { jsx: 'automatic' }, plugins: [{
  name: 'website-navigation-audit',
  configureServer(vite) { vite.middlewares.use(async (req, res, next) => {
    if (req.url.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); res.end('[]'); }
    else if (req.url === '/__navigation.jsx') { const result = await vite.transformRequest('/__virtual-navigation.jsx'); res.setHeader('Content-Type', 'application/javascript'); res.end(result.code); }
    else if (req.url === '/__navigation') { res.setHeader('Content-Type', 'text/html'); res.end('<html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><div id="lm-workspace-portals"></div><script type="module" src="/__navigation.jsx"></script></html>'); }
    else next();
  }); },
  resolveId(id) { if (id === '/__virtual-navigation.jsx') return id; },
  load(id) { if (id === '/__virtual-navigation.jsx') return entry; },
}] });
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.fulfill({ contentType: 'text/html', body: '<h1>Embedded resource</h1>' }));
    await page.goto(`${origin}/__navigation`);
    if (width === 390) {
      // The phone rail starts hidden; reveal it through the supported menu first.
      await page.getByRole('button', { name: 'Mehr', exact: true }).click();
      await page.getByRole('button', { name: 'App-Leiste einblenden', exact: true }).click();
      await page.getByRole('button', { name: 'Informatik Apps öffnen', exact: true }).click();
    }
    const rail = page.locator(width === 390 ? '.lm-drawer .lm-focus-cards' : '.lm-focus-desktop');
    const launcher = rail.getByRole('link', { name: 'Excalidraw öffnen (öffnet in LehrerMaps)', exact: true });
    await launcher.click();
    const viewer = page.locator('.lm-website-viewer');
    await viewer.waitFor();
    assert.equal(await viewer.locator('iframe').getAttribute('src'), 'https://excalidraw.com/');
    const sandbox = (await viewer.locator('iframe').getAttribute('sandbox')).split(' ');
    assert.ok(sandbox.includes('allow-scripts') && !sandbox.some(flag => flag.startsWith('allow-top-navigation')), 'embedded pages must not navigate LehrerMaps away');
    assert.equal(context.pages().length, 1, 'internal launch must not create a tab');
    if (width === 390) {
      assert.equal(await page.evaluate(() => document.getElementById('root').inert), true, 'background must be inert');
      assert.equal(await viewer.getByRole('button', { name: 'Webansicht schließen' }).evaluate(el => el === document.activeElement), true);
    } else {
      const [railBox, viewerBox] = [await page.locator('.lm-focus-rail').boundingBox(), await viewer.boundingBox()];
      assert.ok(Math.abs(viewerBox.x - railBox.x - railBox.width) <= 1, 'docked viewer starts beside the rail');
      assert.ok(await viewer.evaluate(el => { const r = el.getBoundingClientRect(); return [[r.left + 20, r.top + 20], [r.right - 20, r.bottom - 20]].every(([x, y]) => el.contains(document.elementFromPoint(x, y))); }), 'docked viewer covers the workspace');
      assert.equal(await launcher.getAttribute('aria-current'), 'page');
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      // Switch to another app without closing, then leave through the main navigation.
      const other = page.locator('.lm-workspace-primary-nav').getByRole('link', { name: 'WebUntis öffnen' });
      await other.click();
      await page.waitForFunction(() => document.querySelector('.lm-website-viewer iframe')?.src.includes('webuntis'));
      assert.equal(await page.locator('.lm-website-viewer').count(), 1);
      await page.locator('.lm-workspace-primary-nav').getByRole('button', { name: 'Stundenplan' }).click();
      await viewer.waitFor({ state: 'hidden' });
      await launcher.click(); await viewer.waitFor();
    }
    assert.ok(await viewer.evaluate(el => el.getBoundingClientRect().right <= innerWidth), 'phone viewer fits viewport');
    const popupPromise = page.waitForEvent('popup');
    await viewer.getByRole('link', { name: 'Extern öffnen' }).click();
    const popup = await popupPromise; await popup.close();
    assert.equal(await viewer.count(), 1, 'external fallback does not lose workspace');
    await page.keyboard.press('Escape'); await viewer.waitFor({ state: 'hidden' });
    assert.equal(await launcher.evaluate(el => el === document.activeElement), true, 'restore launch focus');
    assert.equal(await page.evaluate(() => document.getElementById('root').inert), false);
    const blocked = rail.getByRole('link', { name: 'click & teach 5/6 öffnen (öffnet extern)', exact: true });
    const blockedPopup = page.waitForEvent('popup'); await blocked.click(); await (await blockedPopup).close();
    assert.equal(await viewer.count(), 0, 'known blocked provider opens externally');
    if (width === 390) await page.keyboard.press('Escape');
    // Existing HTML notes and resource links use the shared delegated listener.
    await page.evaluate(() => { const a = document.createElement('a'); a.href = 'https://example.org/lesson'; a.target = '_blank'; a.textContent = 'Stored resource'; a.id = 'stored-resource'; a.style.cssText = 'position:fixed;left:80px;top:200px;z-index:11000;padding:12px;background:white'; document.getElementById('lm-workspace-portals').append(a); });
    await page.locator('#stored-resource').click(); await viewer.waitFor();
    assert.equal(await viewer.locator('iframe').getAttribute('src'), 'https://example.org/lesson');
    assert.equal(await viewer.locator('iframe').getAttribute('title'), 'Stored resource');
    assert.ok(await viewer.evaluate(el => el.contains(document.elementFromPoint(90, 210))), 'viewer layers above its launching portal');
    await viewer.getByRole('link', { name: 'Extern öffnen' }).focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await viewer.locator('iframe').evaluate(el => el === document.activeElement), true, 'reverse Tab wraps inside viewer');
    await page.keyboard.press('Tab');
    assert.equal(await viewer.evaluate(el => el.contains(document.activeElement)), true, 'Tab stays inside viewer, including frame content');
    // Exercise traversal out of the cross-origin document: its key events do not bubble to the app.
    await viewer.locator('iframe').evaluate(el => el.blur());
    await viewer.frameLocator('iframe').locator('body').click();
    await page.keyboard.press('Tab');
    assert.equal(await viewer.getByRole('link', { name: 'Extern öffnen' }).evaluate(el => el === document.activeElement), true, 'Tab leaving frame wraps to fallback');
    await viewer.getByRole('button', { name: 'Webansicht schließen' }).click();
    assert.equal(await page.locator('#stored-resource').evaluate(el => el === document.activeElement), true);
    await page.evaluate(() => { for (const url of ['javascript:alert(1)', 'https://user:pass@example.org', '/api/files/1/view']) window.dispatchEvent(new CustomEvent('lm:open-website', { detail: { url, name: 'Unsafe' } })); });
    assert.equal(await viewer.count(), 0, 'direct requests cannot embed unsafe or same-origin URLs');
    assert.equal(await page.locator('a[href^="onenote:"]').first().getAttribute('target'), null, 'native OneNote remains native');
    assert.deepEqual(errors, [], 'no app runtime errors');
    console.log(`PASS ${width}px: internal launcher/resource, external exception/fallback, portal, sandbox, focus/Escape, native scheme`);
    await context.close();
  }
} finally { await browser?.close(); await server.close(); rmSync(scratch, { recursive: true, force: true }); }
