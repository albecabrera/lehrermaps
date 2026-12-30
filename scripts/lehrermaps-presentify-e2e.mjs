#!/usr/bin/env node
// Deterministic UI fixture: all API requests are intercepted, no teacher account
// or real lesson data is accessed. Run against a local Vite server.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const base = process.env.LEHRERMAPS_URL || 'http://localhost:5173';
try {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, reducedMotion: 'reduce' });
    const page = await context.newPage(); const errors = []; const credentialRequests = []; page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/login' || path === '/api/auth/password') credentialRequests.push(path);
      const body = path.includes('today-dashboard') ? { tasks: [], schedule: [], appointments: [], exams: [], nextLesson: null } : path.endsWith('/randomizer') ? { rosters: [] } : path.endsWith('/app-rail') ? { order: [] } : path.includes('ai/status') ? { available: false } : path.includes('reflection-board') ? { items: [], question: '' } : [];
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await page.addInitScript(() => {
      localStorage.setItem('lm_token', `e30.${btoa(JSON.stringify({ role: 'lehrer', sub: 'presentify-fixture' }))}.fixture`);
      localStorage.setItem('lm_presentify_v1:presentify-fixture', JSON.stringify({ shortcuts: { text: 'x' } }));
      if (navigator.mediaDevices) navigator.mediaDevices.setCaptureHandleConfig = (config) => { window.__fixtureCaptureConfig = config; };
    });
    await page.goto(base);
    await page.locator('#lm-workspace-capture').waitFor();
    await page.locator('.lm-presentify-header-launch').waitFor({ state: 'attached' });
    await page.keyboard.press('Meta+k');
    const shortcutDialog = page.getByRole('dialog', { name: 'Tastenkürzel', exact: true });
    await shortcutDialog.waitFor();
    for (const group of ['App & Navigation', 'Dateien & Vorschau', 'Presentify']) assert.equal(await shortcutDialog.getByRole('region', { name: group, exact: true }).isVisible(), true, `${group} shortcuts are listed`);
    const shortcutSearch = page.getByRole('searchbox', { name: 'Tastenkürzel durchsuchen' });
    await shortcutSearch.fill('Gruppieren');
    assert.equal(await shortcutDialog.getByText('Gruppieren', { exact: true }).count(), 1, 'shortcut dialog searches Presentify bindings');
    assert.equal(await shortcutDialog.getByText('⌘/Ctrl+G', { exact: true }).count(), 1, 'fixed grouping shortcut is listed');
    await shortcutSearch.fill('Freihand');
    assert.equal(await shortcutDialog.getByText('F', { exact: true }).count(), 1, 'Presentify tool keys appear in the catalog');
    await shortcutSearch.fill('Text');
    assert.equal(await shortcutDialog.getByText('X', { exact: true }).count(), 1, 'catalog displays this user’s customized Presentify key');
    await shortcutSearch.fill('no such shortcut');
    await shortcutDialog.getByRole('status').filter({ hasText: 'Keine passenden Tastenkürzel gefunden' }).waitFor();
    await page.keyboard.press('Escape');
    await shortcutDialog.waitFor({ state: 'detached' });
    await page.keyboard.press('Meta+p');
    const toolbar = page.getByRole('region', { name: 'Presentify Werkzeugleiste' });
    await toolbar.waitFor();
    await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
    if (viewport.width < 600) await page.getByRole('button', { name: 'Mehr', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).first().click();
    const toolsMenu = page.getByRole('menu', { name: 'Tools', exact: true });
    assert.equal(await toolsMenu.getByRole('menuitem').first().getAttribute('aria-label'), 'Presentify');
    const account = toolsMenu.getByRole('group', { name: 'LehrerMaps-Konto', exact: true });
    assert.equal(await account.isVisible(), true);
    assert.equal(await account.getByRole('menuitem', { name: 'LehrerMaps-Passwort ändern', exact: true }).isVisible(), true);
    const requestsBeforeActivation = credentialRequests.length;
    await toolsMenu.getByRole('menuitem', { name: 'Presentify', exact: true }).click();
    await toolbar.waitFor();
    assert.equal(await toolbar.locator('.lm-presentify-tools kbd').first().textContent(), 'F');
    const toolbarBounds = await toolbar.boundingBox();
    assert(toolbarBounds.x >= 0 && toolbarBounds.x + toolbarBounds.width <= viewport.width, 'toolbar fits viewport');
    assert.equal(await toolbar.evaluate((node) => node.scrollWidth <= node.clientWidth), true, 'toolbar has no horizontal overflow');
    await toolbar.getByRole('button', { name: 'Ansicht im Vollbild', exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.id === 'lm-workspace-shell');
    assert.equal(await toolbar.isVisible(), true);
    await toolbar.getByRole('button', { name: 'Vollbild beenden', exact: true }).click();
    await page.waitForFunction(() => !document.fullscreenElement);
    const canvas = page.getByLabel('Präsentations-Zeichenfläche');
    await canvas.waitFor();
    await page.evaluate(() => { window.__originalPresentifyView = document.querySelector('#lm-presentify-overlay').dataset.view; });
    assert.equal(await toolbar.getByRole('button', { name: 'Linie', exact: true }).count(), 1);
    assert.equal(await toolbar.getByRole('button', { name: 'Radierer', exact: true }).count(), 1);
    await page.keyboard.down('Space'); assert.equal(await page.locator('#lm-presentify-overlay').getAttribute('data-drawing'), 'false');
    await page.keyboard.up('Space'); assert.equal(await page.locator('#lm-presentify-overlay').getAttribute('data-drawing'), 'true');
    await page.keyboard.press('r');
    assert.equal(await toolbar.getByRole('button', { name: 'Rechteck', exact: true }).getAttribute('aria-pressed'), 'true');
    const drawX = viewport.width > 600 ? 900 : 100;
    await page.mouse.move(drawX, 250); await page.mouse.down(); await page.mouse.move(drawX + 80, 330, { steps: 4 }); await page.mouse.up();
    const inkPixels = () => canvas.evaluate((node) => { const a = node.getContext('2d').getImageData(0, 0, node.width, node.height).data; let count = 0; for (let i = 3; i < a.length; i += 4) if (a[i] && !(a[i - 3] === 255 && a[i - 2] === 255 && a[i - 1] === 255)) count++; return count; });
    assert((await inkPixels()) > 0, 'shape must produce actual pixels without password entry');
    assert.equal(await page.getByRole('dialog', { name: 'Passwort ändern', exact: true }).count(), 0);
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    assert.equal(credentialRequests.length, requestsBeforeActivation, 'menu activation/drawing must not call login or password APIs');
    let retainedPixels = await inkPixels();
    await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
    await page.keyboard.press('Control+a');
    await toolbar.waitFor();
    assert.equal(await inkPixels(), retainedPixels, 'Ctrl+A activates drawing directly without an unlock');
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    assert.equal(credentialRequests.length, requestsBeforeActivation, 'shortcut activation must not call login or password APIs');
    await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
    await page.getByRole('button', { name: 'Presentify öffnen', exact: true }).click();
    assert.equal(await inkPixels(), retainedPixels, 'close/reopen must repaint retained screen history');
    await page.keyboard.press('Meta+z'); assert.equal(await inkPixels(), 0, 'Cmd+Z undoes ink');
    await page.keyboard.press('Meta+Shift+z'); assert((await inkPixels()) > 0, 'Cmd+Shift+Z restores ink');
    // Marquee-select and group two different annotations, then prove that
    // clicking and moving just one member moves both as one undoable unit.
    await page.keyboard.press('c');
    await page.mouse.move(drawX + 130, 270); await page.mouse.down(); await page.mouse.move(drawX + 190, 330, { steps: 3 }); await page.mouse.up();
    await page.keyboard.press('v');
    await page.mouse.move(drawX - 20, 220); await page.mouse.down(); await page.mouse.move(drawX + 220, 360, { steps: 4 }); await page.mouse.up();
    await page.keyboard.press('Meta+g');
    await page.waitForFunction(() => document.querySelectorAll('.lm-presentify-actions button').length > 0);
    await page.evaluate(() => {
      window.__groupSelectionRects = [];
      const original = CanvasRenderingContext2D.prototype.strokeRect;
      CanvasRenderingContext2D.prototype.strokeRect = function (x, y, w, h) {
        if (this.canvas.matches('.lm-presentify-ink canvas') && this.strokeStyle === '#41b7ff') window.__groupSelectionRects.push({ x, y, w, h });
        return original.call(this, x, y, w, h);
      };
    });
    await page.mouse.click(drawX + 20, 290);
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 2);
    const groupedRects = await page.evaluate(() => window.__groupSelectionRects.slice(-2));
    assert.equal(groupedRects.length, 2, 'group selection contains both marquee-selected annotations');
    await page.mouse.move(drawX + 20, 290); await page.mouse.down(); await page.mouse.move(drawX + 60, 310, { steps: 3 }); await page.mouse.up();
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 4);
    const movedRects = await page.evaluate(() => window.__groupSelectionRects.slice(-2));
    for (let index = 0; index < 2; index++) {
      assert.equal(movedRects[index].x, groupedRects[index].x + 40, 'group member move translates every selected annotation');
      assert.equal(movedRects[index].y, groupedRects[index].y + 20, 'group member move preserves relative layout');
    }
    await page.keyboard.press('Meta+z');
    await page.mouse.click(drawX + 20, 290);
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 6);
    assert.equal(await page.evaluate(() => window.__groupSelectionRects.slice(-2).length), 2, 'undo restores positions without dissolving group');
    await page.mouse.click(600, 500);
    // Connect a text field to a shape using the dedicated connector gesture.
    // The connector stores stable item ids, so selecting either endpoint
    // selects and moves all three annotations as one connected unit.
    const linkY = viewport.width > 600 ? 470 : 320;
    const fieldX = drawX + 12;
    const shapeX = viewport.width - 100;
    await toolbar.getByRole('button', { name: 'Text', exact: true }).click();
    await page.mouse.click(fieldX, linkY);
    const linkInput = page.getByRole('textbox', { name: 'Annotationstext' });
    await linkInput.fill('Field');
    await page.getByRole('button', { name: 'Text übernehmen' }).click();
    await toolbar.getByRole('button', { name: 'Rechteck', exact: true }).click();
    await page.mouse.move(shapeX - 35, linkY - 45); await page.mouse.down(); await page.mouse.move(shapeX + 35, linkY + 5, { steps: 3 }); await page.mouse.up();
    await toolbar.getByRole('button', { name: 'Verbinden', exact: true }).click();
    await page.mouse.move(fieldX + 15, linkY - 10); await page.mouse.down(); await page.mouse.move(shapeX, linkY - 20, { steps: 5 }); await page.mouse.up();
    await page.getByRole('status').filter({ hasText: 'Verbindung erstellt' }).waitFor();
    await page.evaluate(() => { window.__groupSelectionRects = []; });
    await page.keyboard.press('v');
    await page.mouse.click(fieldX + 14, linkY - 10);
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 3);
    const linkedRects = await page.evaluate(() => window.__groupSelectionRects.slice(-3));
    assert.equal(linkedRects.length, 3, 'selecting a text endpoint selects its shape and connector');
    await page.mouse.move(fieldX + 14, linkY - 10); await page.mouse.down(); await page.mouse.move(fieldX + 44, linkY + 2, { steps: 3 }); await page.mouse.up();
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 6);
    const movedLinkedRects = await page.evaluate(() => window.__groupSelectionRects.slice(-3));
    for (let index = 0; index < 3; index++) {
      assert.equal(movedLinkedRects[index].x, linkedRects[index].x + 30, 'moving either endpoint also moves the connected arrow and other endpoint');
      assert.equal(movedLinkedRects[index].y, linkedRects[index].y + 12, 'connected unit preserves relative geometry');
    }
    await page.getByRole('button', { name: 'Verbindung lösen', exact: true }).click();
    await page.evaluate(() => { window.__groupSelectionRects = []; });
    await page.mouse.click(fieldX + 44, linkY + 2);
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 1);
    assert.equal((await page.evaluate(() => window.__groupSelectionRects.slice(-1))).length, 1, 'unlink makes the arrow independent while preserving the fields');
    await page.keyboard.press('Meta+z');
    await page.evaluate(() => { window.__groupSelectionRects = []; });
    await page.mouse.click(fieldX + 44, linkY + 2);
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 3);
    assert.equal((await page.evaluate(() => window.__groupSelectionRects.slice(-3))).length, 3, 'undo restores connector membership');
    await page.keyboard.press('Meta+Shift+z');
    await page.evaluate(() => { window.__groupSelectionRects = []; });
    await page.mouse.click(fieldX + 44, linkY + 2);
    await page.waitForFunction(() => window.__groupSelectionRects.length >= 1);
    assert.equal((await page.evaluate(() => window.__groupSelectionRects.slice(-1))).length, 1, 'redo reapplies disconnection');
    await page.mouse.click(600, 500);
    await page.waitForTimeout(50);
    retainedPixels = await inkPixels();
    // Inspect the actual rendering boundary, including the PNG export canvas.
    await page.evaluate(() => {
      window.__fixtureTextDraws = [];
      const original = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
        if (value === 'Resize') window.__fixtureTextDraws.push({ font: this.font, x: args[0], y: args[1], overlay: this.canvas.matches('.lm-presentify-ink canvas') });
        return original.call(this, value, ...args);
      };
    });
    await toolbar.getByRole('button', { name: 'Text', exact: true }).click();
    await page.mouse.click(drawX, 250);
    const textInput = page.getByRole('textbox', { name: 'Annotationstext' });
    await textInput.fill('Resize');
    await page.keyboard.press('Meta+k');
    assert.equal(await page.getByRole('dialog', { name: 'Tastenkürzel', exact: true }).count(), 0, 'editable text keeps Cmd+K from opening the catalog');
    assert.equal(await textInput.inputValue(), 'Resize', 'shortcut is not consumed as annotation content');
    const resizeHandle = page.getByRole('slider', { name: 'Textgröße ändern' });
    const fontSize = () => textInput.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const initialFont = await fontSize(), handle = await resizeHandle.boundingBox();
    if (viewport.width < 600) {
      const touch = await context.newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: handle.x + 18, y: handle.y + 18 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: handle.x + 38, y: handle.y + 78 }] });
      assert((await fontSize()) > initialFont, 'touch previews font while dragging');
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
    } else {
      await page.mouse.move(handle.x + 18, handle.y + 18); await page.mouse.down();
      await page.mouse.move(handle.x + 78, handle.y + 78, { steps: 5 });
      assert((await fontSize()) > initialFont, 'mouse previews font while dragging');
      await page.mouse.up();
    }
    const largerFont = await fontSize();
    assert(largerFont > initialFont, 'drag enlarges font, not just its field');
    const largerHandle = await resizeHandle.boundingBox();
    await page.mouse.move(largerHandle.x + 18, largerHandle.y + 18); await page.mouse.down();
    await page.mouse.move(largerHandle.x - 42, largerHandle.y - 12, { steps: 3 }); await page.mouse.up();
    const smallerFont = await fontSize();
    assert(smallerFont < largerFont, 'reverse drag shrinks font');
    await resizeHandle.focus(); await page.keyboard.press('ArrowUp');
    const chosenFont = await fontSize();
    assert.equal(chosenFont, smallerFont + 2, 'keyboard can resize without dragging');
    await page.getByRole('button', { name: 'Text übernehmen' }).click();
    await page.waitForFunction((font) => window.__fixtureTextDraws.some((call) => call.overlay && call.font === `600 ${font}px sans-serif`), chosenFont);
    const committedTextPixels = await inkPixels();
    await toolbar.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    assert((await inkPixels()) < committedTextPixels, 'resized text insertion is undoable');
    await toolbar.getByRole('button', { name: 'Wiederholen', exact: true }).click();
    assert((await inkPixels()) > retainedPixels, 'redo restores resized text');
    await page.keyboard.press('w');
    await toolbar.getByRole('button', { name: 'Text', exact: true }).click();
    await page.mouse.click(drawX, 250); await textInput.fill('Resize');
    await resizeHandle.focus(); await page.keyboard.press('End');
    assert.equal(await resizeHandle.getAttribute('aria-valuenow'), '160');
    await page.keyboard.press('Home');
    assert.equal(await resizeHandle.getAttribute('aria-valuenow'), '12');
    await page.keyboard.press('Shift+ArrowUp');
    await page.getByRole('button', { name: 'Text übernehmen' }).click();
    await toolbar.getByRole('button', { name: 'Auswahl', exact: true }).click();
    await page.mouse.click(drawX + 10, 240);
    const selectionHandle = page.getByRole('slider', { name: 'Ausgewählten Text vergrößern oder verkleinern' });
    await selectionHandle.waitFor();
    const beforeSelectionResize = +(await selectionHandle.getAttribute('aria-valuenow'));
    const selectedCorner = await selectionHandle.boundingBox();
    if (viewport.width < 600) {
      const touch = await context.newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: selectedCorner.x + 18, y: selectedCorner.y + 18 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: selectedCorner.x + 58, y: selectedCorner.y + 38 }] });
      assert(+(await selectionHandle.getAttribute('aria-valuenow')) > beforeSelectionResize, 'selected touch text resizes live');
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await touch.detach();
    } else {
      await page.mouse.move(selectedCorner.x + 18, selectedCorner.y + 18); await page.mouse.down();
      await page.mouse.move(selectedCorner.x + 58, selectedCorner.y + 38, { steps: 4 });
      assert(+(await selectionHandle.getAttribute('aria-valuenow')) > beforeSelectionResize, 'selected text resizes live');
      await page.mouse.up();
    }
    const grownSize = +(await selectionHandle.getAttribute('aria-valuenow'));
    const lastTextDraw = () => page.evaluate(() => window.__fixtureTextDraws.filter((call) => call.overlay).at(-1));
    assert.deepEqual(await lastTextDraw(), { font: `600 ${grownSize}px sans-serif`, x: drawX, y: 250, overlay: true }, 'resizing never moves the text anchor');
    const grownCorner = await selectionHandle.boundingBox();
    assert(grownCorner.x > selectedCorner.x, 'selection bounds track the enlarged font');
    await page.mouse.move(grownCorner.x + 18, grownCorner.y + 18); await page.mouse.down();
    await page.mouse.move(grownCorner.x - 2, grownCorner.y + 8, { steps: 3 }); await page.mouse.up();
    const shrunkSize = +(await selectionHandle.getAttribute('aria-valuenow'));
    assert(shrunkSize < grownSize, 'committed text can shrink too');
    await toolbar.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    assert.equal((await lastTextDraw()).font, `600 ${grownSize}px sans-serif`, 'resize drag is one undo transaction');
    await toolbar.getByRole('button', { name: 'Wiederholen', exact: true }).click();
    assert.equal((await lastTextDraw()).font, `600 ${shrunkSize}px sans-serif`, 'redo restores resized committed text');
    await page.mouse.click(drawX + 10, 240); await selectionHandle.focus(); await page.keyboard.press('ArrowUp');
    const exportedTextSize = shrunkSize + 2;
    assert.equal(+(await selectionHandle.getAttribute('aria-valuenow')), exportedTextSize, 'committed text offers keyboard resizing');
    await page.keyboard.press('End');
    const oversizedHandle = await selectionHandle.boundingBox();
    assert(oversizedHandle.x >= 0 && oversizedHandle.x + oversizedHandle.width <= viewport.width, 'oversized text keeps its resize handle reachable');
    await toolbar.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    assert.equal((await lastTextDraw()).font, `600 ${exportedTextSize}px sans-serif`, 'keyboard size change is undoable');
    await page.mouse.click(drawX + 10, 240);
    if (viewport.width < 600) {
      const cancelledCorner = await selectionHandle.boundingBox(), touch = await context.newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cancelledCorner.x + 18, y: cancelledCorner.y + 18 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cancelledCorner.x + 58, y: cancelledCorner.y + 38 }] });
      assert(+(await selectionHandle.getAttribute('aria-valuenow')) > exportedTextSize);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await touch.detach();
      assert.equal(+(await selectionHandle.getAttribute('aria-valuenow')), exportedTextSize, 'cancelled touch resize restores original size');
    }
    const textDownload = page.waitForEvent('download');
    await toolbar.getByRole('button', { name: 'Zeichnungen als PNG', exact: true }).click(); await textDownload;
    assert.equal(await page.evaluate((font) => window.__fixtureTextDraws.some((call) => !call.overlay && call.font === `600 ${font}px sans-serif`), exportedTextSize), true, 'PNG export uses resized committed text font size');
    await toolbar.getByRole('button', { name: 'Auswahl löschen', exact: true }).click();
    await page.keyboard.press('w');
    await toolbar.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    await page.keyboard.press('w'); assert.equal(await inkPixels(), 0, 'whiteboard keeps a separate history');
    const downloadPromise = page.waitForEvent('download'); await toolbar.getByRole('button', { name: 'Zeichnungen als PNG', exact: true }).click();
    const download = await downloadPromise; assert(download.suggestedFilename().endsWith('.png'));
    await page.keyboard.press('w'); assert((await inkPixels()) > 0, 'screen ink is retained');
    await toolbar.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await page.getByLabel('Whiteboard-Hintergrund').selectOption('dark');
    await page.getByLabel('Whiteboard-Raster', { exact: true }).check();
    await page.getByLabel('Lieblingsfarbe 1').fill('#112233');
    await page.getByRole('button', { name: 'Shortcut pen', exact: true }).click(); await page.keyboard.press('p');
    await page.getByRole('button', { name: 'Panel schließen' }).click(); await page.keyboard.press('p');
    assert.equal(await toolbar.getByRole('button', { name: 'Freihand', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lm_presentify_v1:presentify-fixture')).colors[0]), '#112233');
    await page.keyboard.press('Escape'); assert.equal(await toolbar.count(), 0, 'Escape closes presentation after dialogs');
    await page.getByRole('button', { name: 'Presentify öffnen', exact: true }).click();
    await toolbar.getByRole('button', { name: 'Alle Annotationen löschen', exact: true }).click();
    await page.keyboard.press('r');
    await page.mouse.move(drawX, 250); await page.mouse.down(); await page.mouse.move(drawX + 80, 330, { steps: 3 }); await page.mouse.up();
    await page.keyboard.press('e');
    await page.mouse.click(drawX, 250);
    assert.equal(await inkPixels(), 0, 'eraser removes a hit annotation');
    await toolbar.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    assert((await inkPixels()) > 0, 'erasing is undoable');
    await toolbar.getByRole('button', { name: 'Interagieren', exact: true }).click();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('lm-presentify-view', { detail: 'fixture-second-view' })));
    await page.waitForFunction(() => document.querySelector('#lm-presentify-overlay').dataset.view === 'fixture-second-view');
    await page.waitForFunction(() => { const c = document.querySelector('.lm-presentify-ink canvas'); const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return !data.some((value, index) => index % 4 === 3 && value > 0); });
    assert.equal(await inkPixels(), 0, 'navigation isolates annotation histories');
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('lm-presentify-view', { detail: window.__originalPresentifyView })));
    if (viewport.width < 600) await page.getByRole('button', { name: 'Mehr', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).first().click();
    await page.getByRole('menuitem', { name: 'Klassenzeit', exact: true }).click();
    assert.equal(await page.locator('.lm-classroom-timer').evaluate((node) => node.closest('#lm-workspace-portals') !== null), true, 'dialogs must be inside capture surface');
    await page.getByRole('button', { name: 'Timer im Vollbild öffnen' }).click();
    await page.waitForFunction(() => document.fullscreenElement?.id === 'lm-workspace-shell');
    assert.equal(await toolbar.isVisible(), true, 'overlay toolbar survives app-owned native fullscreen');
    assert.equal(await page.locator('.lm-classroom-timer').evaluate((node) => node.classList.contains('lm-workspace-fullscreen-owner')), true);
    await page.evaluate(() => document.exitFullscreen());
    await toolbar.getByRole('button', { name: 'Interagieren', exact: true }).click();
    // Mock permission denial without creating any capture stream.
    await page.evaluate(() => { navigator.mediaDevices.getDisplayMedia = async () => { throw new DOMException('Denied fixture', 'NotAllowedError'); }; });
    await page.keyboard.press('Control+z');
    await page.getByRole('status').filter({ hasText: 'Tab-Freigabe abgebrochen' }).waitFor();
    assert((await inkPixels()) > 0, 'Ctrl+Z must not undo annotations');
    // Exercise actual browser video/canvas rendering with a deterministic source.
    // This mock proves overlay behavior, not native Element Capture support.
    await page.evaluate(() => {
      window.RestrictionTarget = { fromElement: async (node) => { if (node.id !== 'lm-workspace-capture') throw new Error('Wrong restriction target'); return node; } };
      navigator.mediaDevices.getDisplayMedia = async (options) => {
        if (options.audio !== false) throw new Error('Unexpected audio capture');
        const source = document.createElement('canvas'); source.width = innerWidth; source.height = innerHeight;
        const ctx = source.getContext('2d'); let frame = 0;
        const draw = () => { ctx.fillStyle = frame++ % 2 ? '#4488cc' : '#44cc88'; ctx.fillRect(0, 0, source.width, source.height); };
        draw(); const timer = setInterval(draw, 40); const stream = source.captureStream(30); const track = stream.getVideoTracks()[0];
        track.getCaptureHandle = () => ({ handle: window.__fixtureCaptureConfig.handle, origin: location.origin });
        track.getSettings = () => ({ displaySurface: 'browser' }); track.restrictTo = async () => {};
        const stop = track.stop.bind(track); track.stop = () => { clearInterval(timer); stop(); };
        window.__fixtureTrack = track; return stream;
      };
    });
    await toolbar.getByRole('button', { name: 'Lupe', exact: true }).click();
    await page.locator('.lm-presentify-capture-label').filter({ hasText: 'LIVE' }).waitFor();
    await page.waitForFunction(() => { const canvas = document.querySelector('.lm-presentify-lens'); return canvas?.getContext('2d').getImageData(10, 10, 1, 1).data[3] > 0; });
    await page.keyboard.press('Control+/'); assert.equal(await page.locator('.lm-presentify-lens').evaluate((node) => node.classList.contains('is-full')), true);
    await toolbar.getByRole('button', { name: 'Lupe', exact: true }).click();
    assert.equal(await page.evaluate(() => window.__fixtureTrack.readyState), 'ended', 'closing live lens stops its track');
    await page.evaluate(() => { window.RestrictionTarget = undefined; });
    await toolbar.getByRole('button', { name: 'Lupe', exact: true }).click();
    await page.locator('.lm-presentify-capture-label').filter({ hasText: 'STANDBILD' }).waitFor();
    assert.equal(await page.evaluate(() => window.__fixtureTrack.readyState), 'ended', 'snapshot capture is one-shot');
    assert.equal(await page.locator('#lm-presentify-overlay').evaluate((node) => node.style.visibility), '', 'snapshot restores overlay visibility');
    await toolbar.getByRole('button', { name: 'Standbild aktualisieren', exact: true }).click();
    await page.waitForFunction(() => window.__fixtureTrack.readyState === 'ended');
    await toolbar.getByRole('button', { name: 'Lupe', exact: true }).click();
    await toolbar.getByRole('button', { name: 'Präsentationswerkzeug schließen' }).click();
    assert.equal(await canvas.count(), 0);
    assert.deepEqual(errors, [], 'no uncaught runtime errors');
    console.log(`PASS Presentify ${viewport.width}×${viewport.height}: password-free Tools/shortcut activation, separate account actions, drawing, marquee grouping, connector creation/movement/unlink/undo/redo, mouse/touch draft and committed text resizing, resize cancellation, keyboard size control, text PNG, original shortcuts, history, whiteboard PNG, settings, portal dialogs, shared fullscreen, denied/live/snapshot capture`);
    await context.close();
  }
} finally { await browser.close(); }
