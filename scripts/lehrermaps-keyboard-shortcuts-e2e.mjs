#!/usr/bin/env node
// Local-only fixture. API requests never reach a backend; Vite and browser stop in finally.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const scratch = await mkdtemp(join(tmpdir(), 'lm-shortcut-studio-'));
console.log(`Session scratch: ${scratch}`);
const viteCode = `
  const vite = await import(${JSON.stringify(require.resolve('vite'))});
  const { createServer } = vite.default || vite;
  const { default: react } = await import(${JSON.stringify(require.resolve('@vitejs/plugin-react'))});
  const server = await createServer({ configFile: false, root: ${JSON.stringify(new URL('../client', import.meta.url).pathname)},
    plugins: [react()], cacheDir: ${JSON.stringify(join(scratch, 'vite-cache'))},
    server: { host: '127.0.0.1', port: 0, proxy: {} } });
  await server.listen(); console.log('FIXTURE_URL=' + server.resolvedUrls.local[0]);
  process.on('SIGTERM', async () => { await server.close(); process.exit(0); });
`;
const server = spawn(process.execPath, ['--input-type=module', '-e', viteCode], { cwd: new URL('../client', import.meta.url), stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Vite did not start in 30s')), 30000);
    server.on('exit', (code) => { clearTimeout(timeout); reject(new Error(`Vite exited ${code}`)); });
    server.stdout.on('data', (chunk) => {
      const match = chunk.toString().match(/FIXTURE_URL=(\S+)/);
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
  });
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const body = path.includes('today-dashboard') ? { tasks: [], schedule: [], appointments: [], exams: [], nextLesson: null }
          : path.endsWith('/randomizer') ? { rosters: [] } : path.endsWith('/app-rail') ? { order: [] }
          : path.includes('ai/status') ? { available: false } : path.includes('reflection-board') ? { items: [], question: '' } : [];
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.addInitScript(({ theme }) => {
        localStorage.setItem('lm_token', `e30.${btoa(JSON.stringify({ role: 'lehrer', sub: 'shortcut-fixture' }))}.fixture`);
        if (!sessionStorage.getItem('seeded')) {
          localStorage.setItem('lm_theme', theme);
          localStorage.setItem('lm_presentify_v1:shortcut-fixture', JSON.stringify({ colors: ['#112233', '#223344', '#334455', '#445566', '#556677'], width: 7, grid: true }));
          sessionStorage.setItem('seeded', 'yes');
        }
      }, { theme });
      await page.goto(`${base}#schedule`);
      await page.locator('.lm-presentify-header-launch').waitFor({ state: 'attached' });
      if (viewport.width === 1280 && theme === 'light') {
        const studio = page.getByRole('dialog', { name: 'Tastenkürzel', exact: true });
        const entry = (id) => studio.locator(`[data-shortcut-id="${id}"]`);
        const stores = () => page.evaluate(() => [localStorage.getItem('lm_shortcuts_v1:shortcut-fixture'), localStorage.getItem('lm_presentify_v1:shortcut-fixture')]);
        const edit = async (id, keys) => {
          await entry(id).getByRole('button', { name: 'Bearbeiten', exact: true }).click();
          await page.keyboard.press(keys);
          await entry(id).getByRole('button', { name: 'Speichern', exact: true }).click();
        };
        await page.keyboard.press('Meta+k'); await studio.waitFor();
        await edit('app:sidebar', 'Meta+Shift+u');
        await page.keyboard.press('Escape'); await studio.waitFor({ state: 'detached' });
        // Real App listeners, with fixture fields outside all presentation/dialog controls.
        await page.evaluate(() => {
          const host = document.createElement('section'); host.id = 'shortcut-editable-fixture';
          host.innerHTML = '<input value="unchanged"><textarea>unchanged</textarea><select><option>unchanged</option></select><div contenteditable="true">unchanged</div><div role="textbox" tabindex="0">unchanged</div>';
          document.getElementById('lm-workspace-capture').append(host);
          window.__shortcutEffects = 0;
          window.addEventListener('lm-presentify-open', () => window.__shortcutEffects++);
          window.addEventListener('lm-shortcuts-changed', () => window.__shortcutEffects++);
        });
        const layout = () => page.evaluate(() => ({
          expanded: [...document.querySelectorAll('[aria-expanded]')].map((node) => [node.getAttribute('aria-label'), node.getAttribute('aria-expanded')]),
          effects: window.__shortcutEffects,
          fields: document.getElementById('shortcut-editable-fixture').innerHTML,
          rail: [...document.querySelectorAll('aside')].map((node) => [node.className, node.getBoundingClientRect().toJSON()]),
        }));
        for (const field of await page.locator('#shortcut-editable-fixture > *').all()) {
          await field.focus();
          const beforeLayout = await layout(), beforeStores = await stores();
          const prevented = await field.evaluate((node) => {
            const event = new KeyboardEvent('keydown', { key: 'U', code: 'KeyU', metaKey: true, shiftKey: true, bubbles: true, cancelable: true });
            node.dispatchEvent(event); return event.defaultPrevented;
          });
          assert.equal(prevented, false, 'custom sidebar never consumes typing');
          assert.deepEqual(await layout(), beforeLayout, 'typing leaves fields, counters and sidebar layout unchanged');
          assert.deepEqual(await stores(), beforeStores);
        }
        await page.evaluate(() => document.activeElement?.blur());
        for (const flags of [{ isComposing: true }, { repeat: true }, { prevented: true }]) {
          const beforeLayout = await layout();
          const result = await page.evaluate((flags) => {
            const event = new KeyboardEvent('keydown', { key: 'U', code: 'KeyU', metaKey: true, shiftKey: true, bubbles: true, cancelable: true, ...flags });
            if (flags.prevented) event.preventDefault();
            document.body.dispatchEvent(event); return event.defaultPrevented;
          }, flags);
          assert.equal(result, Boolean(flags.prevented));
          assert.deepEqual(await layout(), beforeLayout);
        }
        await page.keyboard.press('Control+Shift+u');
        assert.equal(await page.locator('[aria-expanded="true"]').count() >= 4, true, 'custom Ctrl binding still dispatches');
        await page.keyboard.press('Meta+k'); await studio.waitFor();
        await entry('app:sidebar').getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
        await entry('app:terminal').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
        const beforeAlias = await stores();
        await studio.getByRole('textbox', { name: 'Neue Tastenkombination' }).evaluate((node) => node.dispatchEvent(new KeyboardEvent('keydown', { key: '†', code: 'KeyT', altKey: true, metaKey: true, bubbles: true, cancelable: true })));
        await studio.getByRole('alert').filter({ hasText: 'Seitenleisten' }).waitFor();
        await entry('app:terminal').getByRole('button', { name: 'Speichern', exact: true }).click();
        assert.deepEqual(await stores(), beforeAlias, 'physical Option-T capture cannot save a duplicate');
        await entry('app:terminal').getByRole('button', { name: 'Abbrechen', exact: true }).click();
        await page.keyboard.press('Escape'); await studio.waitFor({ state: 'detached' });
        for (const flags of [{ isComposing: true }, { repeat: true }, { prevented: true }, { editing: true }]) {
          const beforeLayout = await layout();
          const result = await page.evaluate((flags) => {
            const target = flags.editing ? document.querySelector('#shortcut-editable-fixture input') : document.body;
            target.focus();
            const event = new KeyboardEvent('keydown', { key: '†', code: 'KeyT', altKey: true, metaKey: true, bubbles: true, cancelable: true, ...flags });
            if (flags.prevented) event.preventDefault();
            target.dispatchEvent(event); document.activeElement?.blur(); return event.defaultPrevented;
          }, flags);
          assert.equal(result, Boolean(flags.prevented));
          assert.deepEqual(await layout(), beforeLayout, 'default sidebar guards remain intact');
        }
        const defaultBefore = await layout();
        const consumed = await page.evaluate(() => {
          document.activeElement?.blur();
          const event = new KeyboardEvent('keydown', { key: '†', code: 'KeyT', altKey: true, metaKey: true, bubbles: true, cancelable: true });
          document.body.dispatchEvent(event); return event.defaultPrevented;
        });
        assert.equal(consumed, true, 'default physical Option-T still dispatches');
        assert.notDeepEqual((await layout()).expanded, defaultBefore.expanded);
        await page.keyboard.press('Meta+k'); await studio.waitFor();
        await edit('presentify:bare', 'Control+Alt+y');
        await edit('app:terminal', 'Control+Alt+a');
        await page.keyboard.press('Escape'); await studio.waitFor({ state: 'detached' });
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press('Meta+p');
        const toolbar = page.getByRole('region', { name: 'Presentify Werkzeugleiste' });
        await toolbar.getByRole('button', { name: 'Einstellungen', exact: true }).click();
        const legacy = page.getByRole('dialog', { name: 'Presentify Einstellungen' });
        const beforeReset = await stores();
        const overlayBefore = await page.locator('#lm-presentify-overlay').getAttribute('data-drawing');
        await legacy.getByRole('button', { name: 'Original-Shortcuts wiederherstellen' }).click();
        await page.getByRole('status').filter({ hasText: 'Terminal' }).waitFor();
        assert.deepEqual(await stores(), beforeReset, 'legacy reset rejects atomically');
        assert.equal(await page.locator('#lm-presentify-overlay').getAttribute('data-drawing'), overlayBefore, 'reset does not dispatch shortcuts');
        await legacy.getByRole('button', { name: 'Panel schließen' }).click();
        await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
        await page.keyboard.press('Meta+k'); await studio.waitFor();
        await entry('app:terminal').getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
        await page.keyboard.press('Escape'); await studio.waitFor({ state: 'detached' });
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press('Meta+p');
        await toolbar.getByRole('button', { name: 'Einstellungen', exact: true }).click();
        const settingsBefore = JSON.parse((await stores())[1]);
        const appBefore = (await stores())[0];
        await legacy.getByRole('button', { name: 'Original-Shortcuts wiederherstellen' }).click();
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('lm_presentify_v1:shortcut-fixture')).shortcuts.bare === 'Ctrl+Alt+a');
        const { DEFAULT_SHORTCUTS } = await import('../client/src/lib/presentify.js');
        assert.deepEqual(JSON.parse((await stores())[1]), { ...settingsBefore, shortcuts: { ...DEFAULT_SHORTCUTS } });
        assert.equal((await stores())[0], appBefore);
        await legacy.getByRole('button', { name: 'Panel schließen' }).click();
        await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
        await page.evaluate(() => document.getElementById('shortcut-editable-fixture').remove());
        console.log('PASS B1/B2/B3: editable sidebar guards, physical Option capture/dispatch, atomic legacy reset');
      }
      const opener = page.getByRole('button', { name: 'Presentify öffnen', exact: true });
      await opener.focus();
      const overflowBefore = await page.evaluate(() => document.body.style.overflow);
      await page.keyboard.press('Meta+k');
      const dialog = page.getByRole('dialog', { name: 'Tastenkürzel', exact: true });
      await dialog.waitFor();
      const box = await dialog.boundingBox();
      assert.deepEqual(box, { x: 0, y: 0, ...viewport }, 'studio fills the viewport');
      assert.equal(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth), true, 'no horizontal overflow');
      assert.equal(await dialog.locator('kbd').first().evaluate((node) => parseFloat(getComputedStyle(node).fontSize) >= 20), true, 'large tactile keycaps');
      assert.equal(await dialog.evaluate((node) => getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)'), true, 'opaque studio');
      assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      await page.screenshot({ path: join(scratch, `studio-${viewport.width}-${theme}.png`) });
      const search = dialog.getByRole('searchbox', { name: 'Tastenkürzel durchsuchen' });
      assert.equal(await search.evaluate((node) => node === document.activeElement), true);
      for (const group of ['App & Navigation', 'Dateien & Vorschau', 'Presentify']) assert.equal(await dialog.getByRole('region', { name: group, exact: true }).count(), 1);
      await search.fill('Gruppieren');
      assert.equal(await dialog.getByText('⌘/Ctrl+G', { exact: true }).count(), 1);
      await search.fill('no such shortcut');
      await dialog.getByRole('status').filter({ hasText: 'Keine passenden Tastenkürzel gefunden' }).waitFor();
      await search.fill('');
      await dialog.getByRole('button', { name: 'Dateien & Vorschau', exact: true }).click();
      assert.equal(await dialog.getByRole('region', { name: 'App & Navigation', exact: true }).count(), 0);
      await dialog.getByRole('button', { name: 'Alle', exact: true }).click();
      // The trap wraps both directions, including the close button before search.
      const focusables = dialog.locator('button:not(:disabled), input, select, [tabindex="0"]');
      await focusables.last().focus(); await page.keyboard.press('Tab');
      assert.equal(await focusables.first().evaluate((node) => node === document.activeElement), true);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await focusables.last().evaluate((node) => node === document.activeElement), true);
      const card = (id) => dialog.locator(`[data-shortcut-id="${id}"]`);
      const themeCard = card('app:theme');
      await themeCard.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      const recorder = dialog.getByRole('textbox', { name: 'Neue Tastenkombination' });
      assert.equal(await recorder.getAttribute('readonly'), '');
      await page.keyboard.press('Control+Shift+y');
      assert.equal(await recorder.inputValue(), '⌘/Ctrl+⇧+Y');
      const stores = () => page.evaluate(() => [localStorage.getItem('lm_shortcuts_v1:shortcut-fixture'), localStorage.getItem('lm_presentify_v1:shortcut-fixture')]);
      const before = await stores();
      await page.evaluate(() => {
        window.__fixtureSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key.startsWith('lm_shortcuts_v1:')) throw new DOMException('Fixture quota', 'QuotaExceededError');
          return window.__fixtureSetItem.call(this, key, value);
        };
      });
      await themeCard.getByRole('button', { name: 'Speichern', exact: true }).click();
      await dialog.getByRole('alert').filter({ hasText: 'nicht lokal gespeichert' }).waitFor();
      assert.deepEqual(await stores(), before, 'failed save leaves both stores unchanged');
      assert.equal(await recorder.isVisible(), true, 'failed save keeps recorder open');
      await page.evaluate(() => { Storage.prototype.setItem = window.__fixtureSetItem; });
      await recorder.focus();
      await page.keyboard.press('Meta+p');
      await dialog.getByRole('alert').filter({ hasText: 'Presentify öffnen' }).waitFor();
      await themeCard.getByRole('button', { name: 'Speichern', exact: true }).click();
      assert.deepEqual(await stores(), before, 'duplicate leaves both stores unchanged');
      assert.equal(await recorder.isVisible(), true);
      await recorder.focus(); await page.keyboard.press('Meta+w');
      await dialog.getByRole('alert').filter({ hasText: 'Browser oder Betriebssystem' }).waitFor();
      await themeCard.getByRole('button', { name: 'Speichern', exact: true }).click();
      assert.deepEqual(await stores(), before, 'browser reservation leaves both stores unchanged');
      await recorder.focus(); await page.keyboard.press('Meta+Shift+y');
      // Composing, repeated and modifier-only keys cannot replace a captured chord.
      await recorder.evaluate((node) => {
        for (const init of [{ key: 'Shift' }, { key: 'x', isComposing: true }, { key: 'x', repeat: true }]) node.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true }));
      });
      assert.equal(await recorder.inputValue(), '⌘/Ctrl+⇧+Y');
      await themeCard.getByRole('button', { name: 'Abbrechen', exact: true }).click();
      assert.deepEqual(await stores(), before);
      await themeCard.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await page.keyboard.press('Meta+Shift+y');
      await themeCard.getByRole('button', { name: 'Speichern', exact: true }).click();
      assert.equal(JSON.parse((await stores())[0]).theme, 'Mod+Shift+y', 'save captured chord');
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
      assert.equal(await opener.evaluate((node) => node === document.activeElement), true, 'restore previous focus');
      assert.equal(await page.evaluate(() => document.body.style.overflow), overflowBefore);
      const currentTheme = () => page.locator('html').getAttribute('data-theme');
      const originalTheme = await currentTheme();
      // The restored Presentify launcher intentionally owns toolbar keyboard input.
      // Exercise workspace dispatch from the workspace, not from an overlay control.
      await opener.evaluate((node) => node.blur());
      await page.keyboard.press('Meta+Shift+l'); assert.equal(await currentTheme(), originalTheme, 'old global no longer dispatches');
      await page.keyboard.press('Control+Shift+y');
      await page.waitForFunction((old) => document.documentElement.dataset.theme !== old, originalTheme).catch(async (error) => {
        throw new Error(`${error.message}; dispatch context ${JSON.stringify(await page.evaluate(async () => {
          const { readAppBindings, appShortcutAction } = await import('/src/lib/keyboardShortcuts.js');
          const bindings = readAppBindings(localStorage, 'shortcut-fixture');
          return { bindings, action: appShortcutAction(new KeyboardEvent('keydown', { key: 'Y', ctrlKey: true, shiftKey: true }), bindings), focus: document.activeElement.outerHTML, theme: document.documentElement.dataset.theme };
        }))}`);
      });
      await page.keyboard.press('Meta+p');
      const toolbar = page.getByRole('region', { name: 'Presentify Werkzeugleiste' });
      await toolbar.waitFor();
      await page.keyboard.press('Meta+k'); await dialog.waitFor();
      await card('presentify:pen').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await page.keyboard.press('r');
      assert.equal(await toolbar.getByRole('button', { name: 'Freihand', exact: true }).getAttribute('aria-pressed'), 'true', 'recording R does not activate rectangle');
      await page.keyboard.press('b');
      assert.equal(await toolbar.getByRole('button', { name: 'Freihand', exact: true }).getAttribute('aria-pressed'), 'true', 'recording does not dispatch tools');
      await card('presentify:pen').getByRole('button', { name: 'Speichern', exact: true }).click();
      const settings = JSON.parse((await stores())[1]);
      assert.equal(settings.width, 7); assert.equal(settings.grid, true); assert.equal(settings.colors[0], '#112233');
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
      await toolbar.getByRole('button', { name: 'Rechteck', exact: true }).click();
      await page.keyboard.press('f'); assert.equal(await toolbar.getByRole('button', { name: 'Rechteck', exact: true }).getAttribute('aria-pressed'), 'true');
      await page.keyboard.press('b'); assert.equal(await toolbar.getByRole('button', { name: 'Freihand', exact: true }).getAttribute('aria-pressed'), 'true');
      await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
      await page.goto(`${base}#schedule`); await page.reload(); await page.locator('.lm-presentify-header-launch').waitFor({ state: 'attached' });
      await page.keyboard.press('Meta+k'); await dialog.waitFor();
      assert.equal(await themeCard.getByText('⌘/Ctrl+⇧+Y', { exact: true }).count(), 1, 'global persisted');
      assert.equal(await card('presentify:pen').getByText('B', { exact: true }).count(), 1, 'Presentify persisted');
      await card('presentify:pen').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await page.keyboard.press('Escape'); assert.equal(await recorder.count(), 0, 'Escape cancels edit first');
      assert.equal(await dialog.isVisible(), true);
      await card('presentify:text').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await page.keyboard.press('f'); await card('presentify:text').getByRole('button', { name: 'Speichern', exact: true }).click();
      const beforeReset = await stores();
      await card('presentify:pen').getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
      await dialog.getByRole('alert').filter({ hasText: 'Text' }).waitFor();
      assert.deepEqual(await stores(), beforeReset, 'reset never overwrites a conflict');
      await card('presentify:pen').getByRole('button', { name: 'Abbrechen', exact: true }).click();
      await card('presentify:text').getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
      await card('presentify:pen').getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
      assert.equal(await card('presentify:pen').getByText('F', { exact: true }).count(), 1);
      await card('presentify:pen').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await card('presentify:pen').getByRole('button', { name: 'Belegung entfernen', exact: true }).click();
      assert.equal(await card('presentify:pen').getByText('Nicht belegt', { exact: true }).count(), 1);
      await themeCard.getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
      assert.equal(await themeCard.getByText('⌘/Ctrl+⇧+L', { exact: true }).count(), 1);
      await search.fill('Presentify öffnen');
      await page.screenshot({ path: join(scratch, `studio-search-${viewport.width}-${theme}.png`) });
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
      if (viewport.width === 1280 && theme === 'light') {
        // Isolate the catalog from unrelated account/theme storage consumers.
        // The getter itself throws, unlike the quota-only setItem test above.
        await page.evaluate(async () => {
          const resources = performance.getEntriesByType('resource').map((entry) => entry.name);
          const [{ default: React }, ReactDOM, { default: KeyboardHelp }] = await Promise.all([
            import(resources.find((url) => url.includes('/react.js?'))), import(resources.find((url) => url.includes('/react-dom_client.js?'))), import('/src/components/KeyboardHelp.jsx'),
          ]);
          const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
          const mount = document.body.appendChild(document.createElement('div'));
          const root = (ReactDOM.createRoot || ReactDOM.default.createRoot)(mount);
          Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Fixture storage blocked', 'SecurityError'); } });
          window.__restoreDeniedStorage = () => { Object.defineProperty(window, 'localStorage', descriptor); root.unmount(); mount.remove(); };
          root.render(React.createElement(KeyboardHelp, { userKey: 'storage-denied-fixture', onClose: window.__restoreDeniedStorage }));
        });
        await dialog.waitFor();
        assert.equal(await card('app:help').getByText('⌘/Ctrl+K', { exact: true }).count(), 1, 'blocked storage still displays defaults');
        await search.fill('Presentify öffnen');
        await card('app:presentify').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
        await page.keyboard.press('Meta+Shift+y');
        await card('app:presentify').getByRole('button', { name: 'Speichern', exact: true }).click();
        await dialog.getByRole('alert').filter({ hasText: 'nicht lokal gespeichert' }).waitFor();
        assert.equal(await recorder.isVisible(), true, 'blocked storage keeps unsaved edit open');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
      }
      assert.deepEqual(errors, [], 'no uncaught UI errors');
      console.log(`PASS shortcut studio ${viewport.width}×${viewport.height} ${theme}: fullscreen, filtering, capture, conflicts, live dispatch, persistence, reset, unassign, focus and Escape`);
      await context.close();
    }
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) { const stopped = once(server, 'exit'); server.kill('SIGTERM'); await stopped; }
}
