import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const { createServer } = require('vite');
const { PDFDocument } = require('pdf-lib');
const JSZip = require('jszip');
const pdf = await PDFDocument.create(); pdf.addPage([200, 200]);
const pdfBytes = Buffer.from(await pdf.save());
const zip = new JSZip();
zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Klausurplan Vorschautest</w:t></w:r></w:p></w:body></w:document>');
const docxBytes = await zip.generateAsync({ type: 'nodebuffer' });
const root = process.env.KLAUSURPLAN_TEST_ROOT;
assert.ok(root, 'KLAUSURPLAN_TEST_ROOT must name an isolated client source tree');
const baseline = process.argv.includes('--baseline');
const cacheDir = await mkdtemp(path.join(tmpdir(), 'upload-ui-cache-'));
const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import Workspace from '/src/components/KlausurplanWorkspace.jsx';import {LangProvider} from '/src/contexts/LangContext.jsx';import '/src/index.css';createRoot(document.getElementById('root')).render(<LangProvider><Workspace/></LangProvider>);`;
const server = await createServer({ root, configFile: false, cacheDir, esbuild: { jsx: 'automatic' }, server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'isolated-upload-test', configureServer(vite) { vite.middlewares.use(async (req, res, next) => {
  if (req.url === '/__test') { res.setHeader('Content-Type', 'text/html'); return res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>*,*::before,*::after{animation:none!important;transition:none!important}</style><div id="root"></div><div id="lm-workspace-portals"></div><script type="module" src="/__entry.jsx"></script>'); }
  if (req.url === '/__entry.jsx') { res.setHeader('Content-Type', 'application/javascript'); return res.end((await vite.transformRequest('/__virtual.jsx')).code); }
  next();
}); }, resolveId(id) { if (id === '/__virtual.jsx') return id; }, load(id) { if (id === '/__virtual.jsx') return entry; } }] });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  let files = [{ id: 1, original_name: 'Klausurplan_8_9-10_2026-27 1. Quartal.docx' }];
  let uploads = 0; let failUpload = false; let failLoad = false;
  let renames = 0; let deletes = 0; let failRename = false; let failDelete = false;
  const deletedIds = [];
  await page.route('**/api/**', async route => {
    const request = route.request(); const pathname = new URL(request.url()).pathname;
    if (pathname === '/api/folders/klausurplan') return route.fulfill({ status: failLoad ? 500 : 200, json: failLoad ? { error: 'Test-Ladefehler' } : { id: 77 } });
    if (pathname === '/api/files/77' && request.method() === 'GET') return route.fulfill({ json: files });
    if (/^\/api\/files\/\d+$/.test(pathname) && request.method() === 'PUT') {
      renames++;
      if (failRename) return route.fulfill({ status: 500, json: { error: 'Test-Umbenennfehler' } });
      const file = files.find(item => item.id === Number(pathname.split('/').pop()));
      Object.assign(file, request.postDataJSON());
      return route.fulfill({ json: file });
    }
    if (/^\/api\/files\/\d+$/.test(pathname) && request.method() === 'DELETE') {
      deletes++; deletedIds.push(Number(pathname.split('/').pop()));
      if (failDelete) return route.fulfill({ status: 500, json: { error: 'Test-Löschfehler' } });
      files = files.filter(item => item.id !== Number(pathname.split('/').pop()));
      return route.fulfill({ json: { success: true } });
    }
    if (pathname.startsWith('/api/files/download/')) return route.fulfill({ contentType: 'application/octet-stream', body: pathname.endsWith('/1') ? docxBytes : pdfBytes });
    if (pathname === '/api/files/upload') {
      uploads++;
      const body = request.postDataBuffer().toString();
      assert.match(body, /name="folder_id"\r\n\r\n77/);
      assert.match(body, /fixture-content/);
      if (failUpload) return route.fulfill({ status: 500, json: { error: 'Test-Uploadfehler' } });
      const file = { id: files.length + 1, original_name: /filename="([^"]+)"/.exec(body)[1], mime_type: 'application/x-lehrermaps-download-only' };
      files.push(file); return route.fulfill({ status: 201, json: file });
    }
    return route.fulfill({ status: 200, body: '' });
  });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/__test`;
  await page.goto(url);
  await page.getByText('Klausurdokumente', { exact: true }).waitFor();
  if (!baseline) {
    const cards = page.locator('article.lm-klausurplan-document');
    await cards.first().locator('strong').waitFor();
    const assertCollapsed = async card => {
      assert.deepEqual(await card.getByRole('button').allTextContents(), ['edit']);
      assert.equal(await card.getByRole('button', { name: 'edit', exact: true }).getAttribute('aria-expanded'), 'false');
      assert.equal(await card.locator('small:visible, svg:visible, [aria-hidden="true"]:visible').count(), 0);
    };
    await assertCollapsed(cards.first());
    await cards.first().getByRole('button', { name: 'edit', exact: true }).click();
    assert.equal(await cards.first().getByRole('button', { name: 'edit', exact: true }).getAttribute('aria-expanded'), 'true');
    await cards.first().getByRole('button', { name: 'Öffnen', exact: true }).waitFor();
    await cards.first().getByRole('button', { name: 'edit', exact: true }).click();
    await assertCollapsed(cards.first());
    assert.equal(uploads + renames + deletes, 0);
    await page.addLocatorHandler(page.locator('button[aria-expanded="false"]').filter({ hasText: /^edit$/ }).first(), async () => {
      for (const card of await cards.all()) {
        const toggle = card.getByRole('button', { name: 'edit', exact: true });
        if (await toggle.getAttribute('aria-expanded') === 'false') {
          await assertCollapsed(card);
          await toggle.click();
        }
      }
    }, { noWaitAfter: true });
  }
  await page.getByRole('button', { name: 'Öffnen', exact: true }).waitFor();
  if (!baseline) {
    const initialFiles = structuredClone(files);
    files = [{ id: 201, original_name: 'Q2-1.-Quartal.docx' }, { id: 202, original_name: 'Q2-2.-Quartal.docx' }];
    await page.reload();
    const q2 = page.locator('article.lm-klausurplan-document').filter({ has: page.getByText('Q2 · 1. Quartal', { exact: true }) });
    await q2.getByRole('button', { name: 'Löschen', exact: true }).waitFor();
    const stored = structuredClone(files);
    page.once('dialog', dialog => dialog.dismiss());
    await q2.getByRole('button', { name: 'Löschen', exact: true }).click();
    assert.equal(deletes, 0); assert.deepEqual(files, stored);
    assert.equal(await q2.count(), 1);
    assert.equal(await q2.getByRole('button', { name: 'Öffnen', exact: true }).isEnabled(), true);
    failDelete = true; page.once('dialog', dialog => dialog.accept());
    await q2.getByRole('button', { name: 'Löschen', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Test-Löschfehler' }).waitFor();
    assert.equal(deletes, 1); assert.deepEqual(files, stored);
    assert.equal(await q2.count(), 1);
    assert.equal(await q2.getByRole('button', { name: 'Öffnen', exact: true }).isEnabled(), true);
    failDelete = false; page.once('dialog', dialog => dialog.accept());
    await q2.getByRole('button', { name: 'Löschen', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'wurde gelöscht' }).waitFor();
    assert.equal(deletes, 2); assert.deepEqual(files, [stored[1]]);
    assert.deepEqual(deletedIds, [201, 201]);
    assert.equal(await q2.count(), 0, 'deleted Q2 article must disappear, not become a placeholder');
    await page.reload();
    await page.getByRole('button', { name: 'Öffnen', exact: true }).waitFor();
    assert.equal(await q2.count(), 0);
    assert.equal(await page.locator('article.lm-klausurplan-document').count(), 1);
    assert.deepEqual(files, [stored[1]]);
    files = initialFiles; deletes = 0; deletedIds.length = 0;
    await page.reload(); await page.getByRole('button', { name: 'Öffnen', exact: true }).waitFor();
  }
  const design = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      design.push(await page.evaluate(() => {
        const selectors = ['.lm-klausurplan-workspace > header', '.lm-klausurplan-document', '.lm-klausurplan-school-calendar'];
        return selectors.map(selector => { const node = document.querySelector(selector); const s = getComputedStyle(node); return { selector, font: s.fontFamily, size: s.fontSize, color: s.color, background: s.backgroundColor, border: s.border, radius: s.borderRadius, padding: s.padding, width: Math.round(node.getBoundingClientRect().width) }; });
      }));
      assert.equal(await page.locator('.lm-klausurplan-document').count(), baseline ? 4 : 1);
      if (!baseline) {
        assert.equal(await page.getByText('2. Quartal', { exact: true }).count(), 0);
        assert.equal(await page.getByText('Q2 · 2. Quartal', { exact: true }).count(), 0);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no horizontal overflow');
      assert.match(await page.locator('iframe').getAttribute('src'), /terminplan-schuljahr-2026-27.pdf/);
    }
  }
  if (baseline) {
    assert.equal(await page.getByRole('button', { name: 'Klausurpläne hinzufügen', exact: true }).count(), 0);
    await writeFile(process.env.KLAUSURPLAN_DESIGN_REPORT, JSON.stringify(design));
    console.log('PASS: baseline has four original cards/calendar, responsive layout; upload absent');
  } else {
    if (process.env.KLAUSURPLAN_DESIGN_REPORT) {
      // auto-fit expands a lone real card after placeholders disappear. Compare
      // card styling, but retain exact header/calendar width comparisons.
      const populationIndependent = report => report.map(sample => sample.map(({ width, ...style }) => style.selector === '.lm-klausurplan-document' ? style : { ...style, width }));
      assert.deepEqual(populationIndependent(design), populationIndependent(JSON.parse(await readFile(process.env.KLAUSURPLAN_DESIGN_REPORT, 'utf8'))), 'original visual styles and container widths retained');
    }
    const firstCard = page.locator('.lm-klausurplan-document').first();
    await firstCard.getByRole('button', { name: 'Umbenennen', exact: true }).waitFor();
    await firstCard.getByRole('button', { name: 'Löschen', exact: true }).waitFor();
    await firstCard.getByRole('button', { name: 'Öffnen', exact: true }).click();
    await page.getByRole('dialog').getByText('Klausurplan Vorschautest', { exact: true }).waitFor();
    await page.getByRole('dialog').getByRole('button', { name: 'Schließen', exact: true }).press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    const add = page.getByRole('button', { name: 'Klausurpläne hinzufügen', exact: true });
    await add.waitFor(); assert.equal(await add.isEnabled(), true);
    const chooser = page.waitForEvent('filechooser'); await add.click();
    await (await chooser).setFiles({ name: 'Manuell.pdf', mimeType: 'application/pdf', buffer: Buffer.from('fixture-content') });
    await page.locator('strong').filter({ hasText: /^Manuell\.pdf$/ }).waitFor();
    assert.equal(uploads, 1); assert.equal(files.length, 2);
    assert.equal(await page.locator('.lm-klausurplan-document').count(), 2);
    await page.reload(); await page.locator('strong').filter({ hasText: /^Manuell\.pdf$/ }).waitFor();
    const input = page.locator('input[type=file]');
    await input.setInputFiles([]); assert.equal(uploads, 1);
    await input.setInputFiles([{ name: 'Zwei.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture-content') }, { name: 'Drei.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('fixture-content') }]);
    await page.locator('strong').filter({ hasText: /^Drei\.docx$/ }).waitFor(); assert.equal(uploads, 3);
    failUpload = true;
    await input.setInputFiles({ name: 'Fehler.pdf', mimeType: 'application/pdf', buffer: Buffer.from('fixture-content') });
    await page.getByRole('alert').filter({ hasText: 'Test-Uploadfehler' }).waitFor();
    assert.equal(files.length, 4); assert.equal(uploads, 4); assert.equal(await add.isEnabled(), true);
    failUpload = false;
    await input.setInputFiles({ name: 'Fehler.pdf', mimeType: 'application/pdf', buffer: Buffer.from('fixture-content') });
    await page.locator('strong').filter({ hasText: /^Fehler\.pdf$/ }).waitFor(); assert.equal(uploads, 5);
    await page.evaluate(() => { const input = document.querySelector('input[type=file]'); const file = new File(['x'], 'ZuGross.pdf'); Object.defineProperty(file, 'size', { value: 300 * 1024 * 1024 + 1 }); const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.getByRole('alert').filter({ hasText: '300 MB' }).waitFor(); assert.equal(uploads, 5); assert.equal(files.length, 5);
    await input.setInputFiles({ name: files[0].original_name, mimeType: 'application/octet-stream', buffer: Buffer.from('fixture-content') });
    await page.getByRole('status').filter({ hasText: '1 Datei(en) hinzugefügt.' }).waitFor();
    assert.equal(await page.locator('.lm-klausurplan-document').count(), 6, 'duplicate quarter filename remains visible as an additional card');
    assert.equal(uploads, 6); assert.equal(files.length, 6);
    assert.equal(await page.locator('.lm-klausurplan-document').first().locator('strong').textContent(), '1. Quartal');
    assert.equal(await page.getByRole('button', { name: 'Nicht verfügbar', exact: true }).count(), 0);
    assert.equal(await page.locator('strong').filter({ hasText: files[0].original_name }).count(), 1);
    await page.reload();
    await page.locator('strong').filter({ hasText: files[0].original_name }).waitFor();
    assert.equal(await page.locator('.lm-klausurplan-document').count(), 6);
    assert.equal(uploads, 6); assert.equal(files.length, 6);
    const cardFor = name => page.locator('.lm-klausurplan-document').filter({ has: page.locator('small').filter({ hasText: name }) }).first();
    let card = cardFor('Manuell.pdf');
    await card.getByRole('button', { name: 'Öffnen', exact: true }).click();
    await page.getByRole('dialog').locator('canvas[data-rendered="true"]').waitFor();
    await page.getByRole('dialog').getByRole('button', { name: 'Schließen', exact: true }).click();
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme);
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'document actions do not overflow');
        assert.equal(await card.getByRole('button', { name: 'Löschen', exact: true }).isVisible(), true);
      }
    }
    await card.getByRole('button', { name: 'Umbenennen', exact: true }).click();
    const nameInput = page.getByRole('textbox', { name: 'Dokumentname', exact: true });
    await nameInput.fill('Abgebrochen');
    await nameInput.press('Escape');
    assert.equal(renames, 0); assert.ok(files.some(file => file.original_name === 'Manuell.pdf'));
    await card.getByRole('button', { name: 'Umbenennen', exact: true }).click();
    await nameInput.fill('Neuer Klausurplan');
    failRename = true;
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Test-Umbenennfehler' }).waitFor();
    assert.equal(renames, 1); assert.ok(files.some(file => file.original_name === 'Manuell.pdf'));
    failRename = false;
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    card = cardFor('Neuer Klausurplan.pdf'); await card.waitFor();
    assert.equal(renames, 2); assert.ok(files.some(file => file.original_name === 'Neuer Klausurplan.pdf'));
    await page.reload(); card = cardFor('Neuer Klausurplan.pdf'); await card.waitFor();
    await card.getByRole('button', { name: 'Titel bearbeiten', exact: true }).click();
    const titleInput = page.getByRole('textbox', { name: 'Dokumenttitel', exact: true });
    await titleInput.fill('');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Ungültiger Dokumenttitel' }).waitFor();
    assert.equal(renames, 2);
    await titleInput.fill('Prüfungen Herbst');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await card.locator('strong').filter({ hasText: /^Prüfungen Herbst$/ }).waitFor();
    assert.equal(files.find(file => file.original_name === 'Neuer Klausurplan.pdf').title, 'Prüfungen Herbst');
    await page.reload(); card = cardFor('Neuer Klausurplan.pdf');
    await card.locator('strong').filter({ hasText: /^Prüfungen Herbst$/ }).waitFor();
    await card.getByRole('button', { name: 'Titel bearbeiten', exact: true }).click();
    await titleInput.fill('Nicht speichern');
    await titleInput.press('Escape');
    assert.equal(files.find(file => file.original_name === 'Neuer Klausurplan.pdf').title, 'Prüfungen Herbst');
    assert.equal(renames, 3);
    const beforeDelete = JSON.stringify(files);
    page.once('dialog', dialog => dialog.dismiss());
    await card.getByRole('button', { name: 'Löschen', exact: true }).click();
    assert.equal(deletes, 0); assert.equal(JSON.stringify(files), beforeDelete);
    failDelete = true; page.once('dialog', dialog => dialog.accept());
    await card.getByRole('button', { name: 'Löschen', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Test-Löschfehler' }).waitFor();
    assert.equal(deletes, 1); assert.equal(JSON.stringify(files), beforeDelete);
    failDelete = false; page.once('dialog', dialog => dialog.accept());
    await card.getByRole('button', { name: 'Löschen', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'wurde gelöscht' }).waitFor();
    assert.equal(deletes, 2); assert.equal(await card.count(), 0);
    await page.reload(); await page.getByRole('button', { name: 'Klausurpläne hinzufügen', exact: true }).waitFor();
    assert.equal(await card.count(), 0); assert.ok(!files.some(file => file.original_name === 'Neuer Klausurplan.pdf'));
    // Persisted hidden documents (including normalized duplicates) stay stored;
    // the distinct Q2 document must still render, with no mutation requests.
    files.push(
      { id: 90, original_name: 'Klausurplan_8-9-10_2026-27 2_Quartal.docx' },
      { id: 91, original_name: '  KLAUSURPLAN_8-9-10_2026-27 2_QUARTAL.DOCX  ' },
      { id: 92, original_name: 'Q2-2.-Quartal.docx' },
    );
    const storedBeforeHide = JSON.stringify(files);
    const countersBeforeHide = [uploads, renames, deletes];
    await page.reload();
    await page.getByRole('button', { name: 'Öffnen', exact: true }).first().waitFor();
    assert.equal(await page.getByText('2. Quartal', { exact: true }).count(), 0);
    assert.equal(await page.locator('small').filter({ hasText: /2_Quartal\.docx/i }).count(), 0);
    const q2Card = page.locator('.lm-klausurplan-document').filter({ has: page.getByText('Q2 · 2. Quartal', { exact: true }) });
    assert.equal(await q2Card.count(), 1);
    assert.equal(await q2Card.getByRole('button', { name: 'Öffnen', exact: true }).isEnabled(), true);
    assert.equal(JSON.stringify(files), storedBeforeHide);
    assert.deepEqual([uploads, renames, deletes], countersBeforeHide);
    failLoad = true; await page.reload(); await page.getByRole('alert').waitFor(); assert.equal(await add.isDisabled(), true); assert.equal(uploads, 6);
    // Isolated first-quarter deletion: retain both available Q2 documents.
    failLoad = false;
    files = [
      { id: 101, original_name: 'Klausurplan_8_9-10_2026-27 1. Quartal.docx' },
      { id: 102, original_name: 'Q2-1.-Quartal.docx' },
      { id: 103, original_name: 'Q2-2.-Quartal.docx' },
    ];
    await page.reload();
    const quarterCard = page.locator('article.lm-klausurplan-document').filter({ has: page.getByText('1. Quartal', { exact: true }) });
    await quarterCard.getByRole('button', { name: 'Löschen', exact: true }).waitFor();
    const quarterFiles = JSON.stringify(files);
    const quarterCounters = [uploads, renames, deletes];
    const quarterDeletedIds = deletedIds.length;
    page.once('dialog', dialog => dialog.dismiss());
    await quarterCard.getByRole('button', { name: 'Löschen', exact: true }).click();
    assert.deepEqual([uploads, renames, deletes], quarterCounters);
    assert.equal(JSON.stringify(files), quarterFiles);
    assert.equal(await quarterCard.count(), 1);
    failDelete = true; page.once('dialog', dialog => dialog.accept());
    await quarterCard.getByRole('button', { name: 'Löschen', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Test-Löschfehler' }).waitFor();
    assert.deepEqual([uploads, renames, deletes], [quarterCounters[0], quarterCounters[1], quarterCounters[2] + 1]);
    assert.equal(JSON.stringify(files), quarterFiles);
    assert.equal(await quarterCard.count(), 1);
    failDelete = false; page.once('dialog', dialog => dialog.accept());
    await quarterCard.getByRole('button', { name: 'Löschen', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'wurde gelöscht' }).waitFor();
    assert.deepEqual(deletedIds.slice(quarterDeletedIds), [101, 101]);
    assert.deepEqual([uploads, renames, deletes], [quarterCounters[0], quarterCounters[1], quarterCounters[2] + 2]);
    assert.deepEqual(files.map(file => file.id), [102, 103]);
    assert.equal(await quarterCard.count(), 0, 'deleted first-quarter article must disappear, not become a placeholder');
    for (const reload of [false, true]) {
      if (reload) { await page.reload(); await page.getByRole('button', { name: 'Öffnen', exact: true }).first().waitFor(); }
      assert.equal(await quarterCard.count(), 0);
      assert.equal(await page.locator('article.lm-klausurplan-document').count(), 2);
      for (const label of ['Q2 · 1. Quartal', 'Q2 · 2. Quartal']) {
        const retained = page.locator('article.lm-klausurplan-document').filter({ has: page.getByText(label, { exact: true }) });
        assert.equal(await retained.getByRole('button', { name: 'Öffnen', exact: true }).isEnabled(), true);
      }
      assert.equal(await page.getByText('2. Quartal', { exact: true }).count(), 0);
    }
    files = []; await page.reload();
    await page.getByRole('button', { name: 'Klausurpläne hinzufügen', exact: true }).waitFor();
    assert.equal(await quarterCard.count(), 0);
    assert.equal(await page.locator('article.lm-klausurplan-document').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Nicht verfügbar', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: upload regressions; visible rename/delete; rename cancel/error/retry/extension/reload; delete cancel/error/retry/reload; in-app DOCX and PDF rendering/close; light/dark responsive actions and original card/calendar styles; production data untouched');
  }
} finally { await browser?.close(); await server.close(); await rm(cacheDir, { recursive: true, force: true }); }
