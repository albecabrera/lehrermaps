#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const cacheDir = await mkdtemp(path.join(tmpdir(), 'klausurplan-vite-'));
const requireClient = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = requireClient('playwright');
const { PDFDocument, StandardFonts } = requireClient('pdf-lib');
const JSZip = requireClient('jszip');
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
pdf.addPage([300, 300]).drawText('Klausurplan PDF', { x: 20, y: 220, font });
const zip = new JSZip();
zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Klausurplan DOCX</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Montag</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>');
zip.file('word/active.html', '<img src="https://unsafe.invalid/pixel" onerror="parent.previewExecuted=true"><script>parent.previewExecuted=true</script>');
zip.file('word/_rels/document.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="chunk" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="active.html"/><Relationship Id="remote" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" TargetMode="External" Target="https://unsafe.invalid/pixel"/></Relationships>');
zip.file('word/document.xml', (await zip.file('word/document.xml').async('string')).replace('</w:body>', '<w:altChunk xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="chunk"/><w:p><w:hyperlink xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="remote"><w:r><w:t>Nur Text</w:t></w:r></w:hyperlink></w:p></w:body>'));
const fixtures = { pdf: Buffer.from(await pdf.save()), docx: await zip.generateAsync({ type: 'nodebuffer' }) };
const { createServer } = await import('../client/node_modules/vite/dist/node/index.js');
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import Workspace from '/src/components/KlausurplanWorkspace.jsx'; import {LangProvider} from '/src/contexts/LangContext.jsx'; import '/src/index.css'; createRoot(document.getElementById('root')).render(<LangProvider><Workspace/></LangProvider>);`;
const server = await createServer({
  root: fileURLToPath(new URL('../client/', import.meta.url)), configFile: false, cacheDir,
  server: { host: '127.0.0.1', port: 0 }, esbuild: { jsx: 'automatic' },
  plugins: [{ name: 'klausurplan-test',
    configureServer(vite) { vite.middlewares.use(async (req, res, next) => {
      if (req.url === '/__test') { res.setHeader('Content-Type', 'text/html'); res.end('<html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><div id="lm-workspace-portals"></div><script type="module" src="/__entry.jsx"></script></html>'); }
      else if (req.url === '/__entry.jsx') { const result = await vite.transformRequest('/__virtual.jsx'); res.setHeader('Content-Type', 'application/javascript'); res.end(result.code); }
      else next();
    }); },
    resolveId(id) { if (id === '/__virtual.jsx') return id; },
    load(id) { if (id === '/__virtual.jsx') return entry; },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const runtimeErrors = []; page.on('pageerror', error => runtimeErrors.push(error.message));
  let files = [{ id: 1, original_name: 'Klausurplan_8_9-10_2026-27 1. Quartal.docx' }];
  const rasters = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 40; canvas.height = 30;
    canvas.getContext('2d').fillRect(0, 0, 40, 30);
    return ['image/png', 'image/jpeg'].map(type => canvas.toDataURL(type).split(',')[1]);
  });
  fixtures.png = Buffer.from(rasters[0], 'base64'); fixtures.jpeg = fixtures.jpg = Buffer.from(rasters[1], 'base64');
  const bytes = new Map([[1, fixtures.docx]]);
  let renames = 0; let titleWrites = 0; let failTitle = false; let failRename = false; let failDownload = false;
  const network = []; page.on('request', request => network.push(request.url()));
  let nextId = 2; let uploads = 0; let deletions = 0; let failUpload = false; let failDelete = false; let failLoad = false;
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    const reply = (status, data) => route.fulfill({ status, json: data });
    if (pathname === '/api/folders/klausurplan') return reply(failLoad ? 500 : 200, failLoad ? { error: 'Laden fehlgeschlagen' } : { id: 77 });
    if (pathname === '/api/files/77') return reply(200, files);
    if (/\/api\/files\/(download|preview)\//.test(pathname)) return route.fulfill({ status: failDownload ? 500 : 200, contentType: 'application/octet-stream', body: bytes.get(Number(pathname.split('/').pop())) || Buffer.from('invalid') });
    if (pathname === '/api/files/upload') {
      uploads++;
      if (failUpload) return reply(500, { error: 'Upload fehlgeschlagen' });
      const body = route.request().postDataBuffer().toString();
      assert.match(body, /name="folder_id"\r\n\r\n77/);
      const file = { id: nextId++, original_name: body.match(/filename="([^"]+)"/)[1].normalize('NFC'), mime_type: 'application/x-lehrermaps-download-only' };
      bytes.set(file.id, payload(file.original_name).buffer);
      files.push(file); return reply(201, file);
    }
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      const file = files.find(file => file.id === Number(pathname.split('/').pop()));
      if (Object.hasOwn(body, 'title')) {
        titleWrites++;
        if (failTitle) return reply(500, { error: 'Titel konnte nicht gespeichert werden.' });
        if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 240 || /[\u0000-\u001f\u007f-\u009f]/.test(body.title)) return reply(400, { error: 'Ungültiger Dokumenttitel: 1 bis 240 Zeichen, keine Steuerzeichen.' });
      }
      if (Object.hasOwn(body, 'original_name')) {
        renames++;
        if (failRename) return reply(500, { error: 'Umbenennen fehlgeschlagen' });
        file.original_name = body.original_name;
      }
      if (Object.hasOwn(body, 'title')) file.title = body.title.trim();
      return reply(200, file);
    }
    if (route.request().method() === 'DELETE') {
      deletions++;
      if (failDelete) return reply(500, { error: 'Löschen fehlgeschlagen' });
      files = files.filter(file => file.id !== Number(pathname.split('/').pop()));
      return reply(200, { ok: true });
    }
    return reply(200, []);
  });
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  await page.goto(`${origin}/__test`);
  await page.getByRole('button', { name: 'Klausurpläne hinzufügen', exact: true }).waitFor();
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
  assert.equal(renames + titleWrites + deletions + uploads, 0);
  // Exercise every newly loaded/uploaded card's collapsed state before exposing
  // the existing regression actions. The handler runs only when an action is needed.
  await cards.first().getByRole('button', { name: 'edit', exact: true }).click();
  await page.addLocatorHandler(page.locator('button[aria-expanded="false"]').filter({ hasText: /^edit$/ }).first(), async () => {
    for (const card of await cards.all()) {
      const toggle = card.getByRole('button', { name: 'edit', exact: true });
      if (await toggle.getAttribute('aria-expanded') === 'false') {
        await assertCollapsed(card);
        await toggle.click();
      }
    }
  }, { noWaitAfter: true });
  const input = page.locator('input[type=file]');
  assert.equal(await input.getAttribute('accept'), null, 'all file types selectable');
  assert.equal(await page.getByTitle(files[0].original_name).count(), 1, 'existing document preserved');
  assert.match(await page.locator('.lm-klausurplan-school-calendar iframe').getAttribute('src'), /terminplan-schuljahr/);
  const payload = name => ({ name, mimeType: 'application/octet-stream', buffer: fixtures[name.split('.').pop()] || Buffer.from('<svg onload="window.previewExecuted=true"><script>window.previewExecuted=true</script></svg>') });
  // Preview is directly available without entering rename mode.
  const firstCard = page.locator('article').first();
  assert.equal(await firstCard.getByRole('button', { name: 'Öffnen', exact: true }).count(), 1);
  await firstCard.getByRole('button', { name: 'Öffnen', exact: true }).click();
  await page.getByRole('dialog', { name: `Klausurplan: ${files[0].original_name}`, exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: /schließen/i }).first().click();
  assert.equal(await page.getByRole('textbox', { name: 'Dokumentname', exact: true }).count(), 0);
  assert.equal(renames, 0); assert.equal(deletions, 0);
  // Previously stored documents retain their existing preview UI.
  await page.getByRole('button', { name: `${files[0].original_name} umbenennen`, exact: true }).click();
  await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).click();
  await page.getByRole('dialog', { name: `Klausurplan: ${files[0].original_name}`, exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: /schließen/i }).first().click();
  await page.getByRole('textbox', { name: 'Dokumentname', exact: true }).press('Escape');
  await input.setInputFiles(['plan.png', 'plan.pdf', 'plan.jpeg', 'plan.docx'].map(payload));
  await page.getByTitle('plan.docx', { exact: true }).waitFor();
  assert.equal(uploads, 4); assert.equal(files.length, 5);
  await page.getByRole('button', { name: 'plan.png umbenennen', exact: true }).click();
  for (let i = 0; i < 2; i++) {
    await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('img[data-rendered=true]').waitFor();
    assert.equal(await dialog.locator('img').evaluate(img => img.naturalWidth), 40);
    assert.equal(await dialog.getByRole('heading', { name: 'plan.png', exact: true }).count(), 1);
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
  }
  await page.reload(); await page.getByTitle('plan.png', { exact: true }).waitFor();
  // Client-side size rejection must not send a request or change stored state.
  await input.evaluate(el => {
    const file = new File(['tiny'], 'oversize.bin');
    Object.defineProperty(file, 'size', { value: 300 * 1024 * 1024 + 1 });
    const transfer = new DataTransfer(); transfer.items.add(file); el.files = transfer.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.getByRole('alert').filter({ hasText: 'maximal 300 MB pro Datei' }).waitFor();
  assert.equal(uploads, 4); assert.equal(files.length, 5); assert.equal(nextId, 6);
  failUpload = true;
  await input.setInputFiles(payload('failed.pdf'));
  await page.getByRole('alert').filter({ hasText: 'Upload fehlgeschlagen' }).waitFor();
  assert.equal(files.length, 5); assert.equal(nextId, 6); failUpload = false;
  // Preview and confirmed deletion are directly available on every card.
  const assertDefaultActions = async () => {
    assert.equal(await page.getByRole('button', { name: 'Öffnen', exact: true }).count(), files.length);
    assert.equal(await page.getByRole('button', { name: / löschen$/ }).count(), files.length);
  };
  await assertDefaultActions();
  // Rename through the public UI; keep the document extension and reject empty names.
  const editName = () => page.getByRole('textbox', { name: 'Dokumentname', exact: true });
  await page.getByRole('button', { name: 'plan.pdf umbenennen', exact: true }).click();
  assert.equal(await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).count(), 1, 'new uploads expose Öffnen in pencil editor');
  assert.equal(await page.getByRole('button', { name: 'plan.pdf löschen', exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'plan.png löschen', exact: true }).count(), 1);
  assert.equal(await editName().inputValue(), 'plan');
  assert.equal(await editName().evaluate(el => el === document.activeElement), true);
  await editName().fill('   ');
  assert.equal(await page.getByRole('button', { name: 'Namen speichern', exact: true }).isDisabled(), true);
  await editName().press('Enter');
  assert.equal(renames, 0); assert.equal(files[2].original_name, 'plan.pdf');
  await editName().press('Escape');
  await assertDefaultActions();
  await page.getByRole('button', { name: 'plan.pdf umbenennen', exact: true }).click();
  await editName().fill('Nicht speichern');
  await page.getByRole('button', { name: 'Umbenennen abbrechen', exact: true }).click();
  await assertDefaultActions();
  assert.equal(renames, 0); assert.equal(files[2].original_name, 'plan.pdf');
  await page.getByRole('button', { name: 'plan.pdf umbenennen', exact: true }).click();
  await editName().fill('Prüfungen Herbst');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'editor fits phone');
  failRename = true;
  await editName().press('Enter');
  await page.getByRole('alert').filter({ hasText: 'Umbenennen fehlgeschlagen' }).waitFor();
  assert.equal(await editName().inputValue(), 'Prüfungen Herbst');
  assert.equal(files[2].original_name, 'plan.pdf'); assert.equal(renames, 1);
  failRename = false;
  await page.getByRole('button', { name: 'Namen speichern', exact: true }).click();
  await page.getByTitle('Prüfungen Herbst.pdf', { exact: true }).waitFor();
  await assertDefaultActions();
  assert.equal(renames, 2); assert.equal(files.length, 5); assert.equal(nextId, 6);
  await page.reload(); await page.getByTitle('Prüfungen Herbst.pdf', { exact: true }).waitFor();
  const renamedCard = page.locator('article').filter({ has: page.getByTitle('Prüfungen Herbst.pdf', { exact: true }) });
  assert.equal(await renamedCard.locator('strong').textContent(), 'Prüfungen Herbst', 'renamed document title persists after reload');
  // A cancelled deletion must never reach the API.
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'plan.png löschen', exact: true }).click();
  assert.equal(deletions, 0); assert.equal(files.length, 5);
  await page.getByRole('button', { name: 'plan.png umbenennen', exact: true }).click();
  failDelete = true; page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'plan.png löschen', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Löschen fehlgeschlagen' }).waitFor();
  assert.equal(files.length, 5); assert.equal(await editName().inputValue(), 'plan');
  failDelete = false; page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'plan.png löschen', exact: true }).click();
  await page.getByRole('button', { name: 'plan.png umbenennen', exact: true }).waitFor({ state: 'detached' });
  await assertDefaultActions();
  assert.equal(files.length, 4);
  await page.reload(); await page.getByTitle('Prüfungen Herbst.pdf', { exact: true }).waitFor();
  assert.equal(await page.getByTitle('plan.png', { exact: true }).count(), 0);
  // Unknown bytes, JPG and browser Unicode filenames use the same upload button.
  const unicodeName = 'Pausenaufsichten_-_18_03_24_A\u0308nderungen.pdf';
  await input.setInputFiles(['unknown.bin', 'plan.jpg', unicodeName].map(payload));
  await page.getByTitle(unicodeName.normalize('NFC'), { exact: true }).waitFor();
  const supervisionCard = page.locator('article').filter({ has: page.getByTitle(unicodeName.normalize('NFC'), { exact: true }) });
  assert.equal(await supervisionCard.locator('strong').textContent(), unicodeName.normalize('NFC').slice(0, -4), 'supervision title uses its own name, not Klausurplan');
  assert.equal(uploads, 8); assert.equal(files.length, 7);
  for (const actualName of ['Prüfungen Herbst.pdf', 'plan.docx', 'plan.jpeg', 'plan.jpg', 'unknown.bin', unicodeName.normalize('NFC')]) {
    const card = page.locator('article').filter({ has: page.getByRole('button', { name: `${actualName} umbenennen`, exact: true }) });
    await card.getByRole('button', { name: `${actualName} umbenennen`, exact: true }).click();
    assert.equal(await card.getByRole('button', { name: 'Namen speichern', exact: true }).count(), 1);
    assert.equal(await card.getByRole('button', { name: `${actualName} löschen`, exact: true }).count(), 1);
    await editName().press('Escape');
    await card.getByRole('button', { name: 'Öffnen', exact: true }).click();
    const dialog = page.getByRole('dialog');
    assert.match(await dialog.getByRole('link', { name: 'Herunterladen', exact: true }).getAttribute('href'), /\/api\/files\/download\//);
    if (actualName.endsWith('.pdf')) {
      await dialog.locator('canvas[data-rendered=true]').waitFor();
      assert.ok(await dialog.locator('canvas').evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 !== 3 && v < 100)), 'PDF has rendered ink');
    } else if (actualName.endsWith('.docx')) {
      await dialog.getByText('Klausurplan DOCX', { exact: true }).waitFor();
      await dialog.getByRole('cell', { name: 'Montag', exact: true }).waitFor();
      assert.equal(await dialog.locator('img,iframe,script').count(), 0);
      assert.equal(await dialog.getByRole('link').count(), 1);
    } else if (/\.jpe?g$/.test(actualName)) {
      await dialog.locator('img[data-rendered=true]').waitFor();
      assert.equal(await dialog.locator('img').evaluate(i => i.naturalWidth), 40);
    } else await dialog.getByRole('alert').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'preview fits phone');
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.equal(await editName().count(), 0, 'preview does not enter rename mode');
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no phone overflow');
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no desktop overflow');
  await page.getByRole('button', { name: 'Prüfungen Herbst.pdf umbenennen', exact: true }).click();
  assert.ok((await editName().boundingBox()).width >= 100, 'desktop editor has usable width');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'editor fits desktop');
  await editName().press('Escape');
  // Unsupported active content and spoofed/invalid supported formats must never execute or succeed blank.
  const badNames = ['active.html', 'active.svg', 'spoof.pdf', 'spoof.docx', 'spoof.png', 'spoof.jpeg', 'broken.pdf', 'broken.docx', 'broken.png', 'broken.jpeg'];
  await input.setInputFiles(badNames.map(name => ({ ...payload(name), buffer: name.startsWith('broken.')
    ? fixtures[name.split('.').pop()].subarray(0, 12)
    : Buffer.from('<svg onload="window.previewExecuted=true"><script>window.previewExecuted=true</script></svg>') })));
  await page.getByTitle('broken.jpeg', { exact: true }).waitFor();
  for (const name of badNames) {
    const file = files.find(f => f.original_name === name);
    bytes.set(file.id, name.startsWith('broken.') ? fixtures[name.split('.').pop()].subarray(0, 12) : Buffer.from('<svg onload="window.previewExecuted=true"/>'));
    await page.getByRole('button', { name: `${name} umbenennen`, exact: true }).click();
    await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('alert').filter({ hasText: 'Keine sichere Vorschau verfügbar' }).waitFor();
    assert.equal(await dialog.locator('[data-rendered=true]').count(), 0);
    assert.equal(await dialog.getByRole('link').count(), 1, 'only download, no generic open or conversion');
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    await editName().press('Escape');
  }
  assert.equal(await page.evaluate(() => window.previewExecuted), undefined);
  assert.deepEqual(network.filter(url => !['chrome:', 'chrome-extension:'].includes(new URL(url).protocol) && new URL(url).origin !== origin), [], 'no external content fetched (exclude built-in Chromium PDF-viewer resources for the calendar)');
  await page.getByRole('button', { name: 'Prüfungen Herbst.pdf umbenennen', exact: true }).click();
  failDownload = true;
  await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).click();
  await page.getByRole('dialog').getByRole('alert').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen', exact: true }).click();
  failDownload = false;
  await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).click();
  await page.getByRole('dialog').locator('canvas[data-rendered=true]').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen', exact: true }).press('Escape');
  await editName().press('Escape');
  // Explicit document titles override legacy labels and filename stems independently.
  await input.setInputFiles(payload('Klausurplan.pdf'));
  await page.getByTitle('Klausurplan.pdf', { exact: true }).waitFor();
  const titleInput = () => page.getByRole('textbox', { name: 'Dokumenttitel', exact: true });
  for (const [name, fallback, custom] of [[files[0].original_name, '1. Quartal', 'Herbstquartal'], ['Klausurplan.pdf', 'Klausurplan', 'Eigener Klausurplan'], ['Prüfungen Herbst.pdf', 'Prüfungen Herbst', 'Klausurplan']]) {
    const card = page.locator('article').filter({ has: page.getByTitle(name, { exact: true }) });
    assert.equal(await card.locator('strong').textContent(), fallback);
    const before = JSON.stringify(files), writes = titleWrites, renameCount = renames;
    await card.getByRole('button', { name: `${name} Dokumenttitel bearbeiten`, exact: true }).click();
    assert.equal(await titleInput().inputValue(), fallback);
    await titleInput().fill('Nicht speichern');
    await page.getByRole('button', { name: 'Titel abbrechen', exact: true }).click();
    assert.equal(JSON.stringify(files), before); assert.equal(titleWrites, writes);
    await card.getByRole('button', { name: `${name} Dokumenttitel bearbeiten`, exact: true }).click();
    await titleInput().fill('   '); await titleInput().press('Enter');
    await page.getByRole('alert').filter({ hasText: 'Ungültiger Dokumenttitel' }).waitFor();
    assert.equal(JSON.stringify(files), before); assert.equal(titleWrites, writes);
    await titleInput().fill('Ungültig\u007f'); await titleInput().press('Enter');
    await page.getByRole('alert').filter({ hasText: 'Ungültiger Dokumenttitel' }).waitFor();
    assert.equal(JSON.stringify(files), before); assert.equal(titleWrites, writes);
    await titleInput().fill(custom); failTitle = true;
    await page.getByRole('button', { name: 'Titel speichern', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Titel konnte nicht gespeichert werden.' }).waitFor();
    assert.equal(JSON.stringify(files), before); assert.equal(await titleInput().inputValue(), custom);
    failTitle = false;
    await page.getByRole('button', { name: 'Titel speichern', exact: true }).click();
    await titleInput().waitFor({ state: 'detached' });
    await page.reload(); await card.waitFor();
    assert.equal(await card.locator('strong').textContent(), custom);
    assert.equal(files.find(f => f.original_name === name).title, custom);
    assert.equal(renames, renameCount);
  }
  // Existing document rename/save and confirmed deletion retain their API behavior.
  await page.getByRole('button', { name: `${files[0].original_name} umbenennen`, exact: true }).click();
  assert.equal(await page.locator('article.is-renaming').getByRole('button', { name: 'Öffnen', exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: `${files[0].original_name} löschen`, exact: true }).count(), 1);
  await editName().fill('Bestand'); await editName().press('Enter');
  await page.getByTitle('Bestand.docx', { exact: true }).waitFor();
  assert.equal(await page.locator('article').filter({ has: page.getByTitle('Bestand.docx', { exact: true }) }).locator('strong').textContent(), 'Herbstquartal', 'filename rename preserves independent title');
  await page.getByRole('button', { name: 'Bestand.docx umbenennen', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Bestand.docx löschen', exact: true }).click();
  await page.getByTitle('Bestand.docx', { exact: true }).waitFor({ state: 'detached' });
  files = []; await page.reload(); await page.getByText('Noch keine Klausurpläne vorhanden.', { exact: true }).waitFor();
  failLoad = true; await page.reload(); await page.getByRole('alert').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Klausurpläne hinzufügen', exact: true }).isDisabled(), true);
  assert.deepEqual(runtimeErrors, []);
  console.log('PASS: independent document titles (legacy 1. Quartal, generic Klausurplan), save/reload, cancel, blank/control rejection without mutation, title error/retry, filename rename preserves custom title; direct preview and confirmed delete actions, inline rename, cancel, empty-name rejection, rename error/retry, extension preservation, persistence, PNG/PDF/JPEG/DOCX upload, persistence, size rejection, unknown binary/JPG/Unicode uploads, real rendered PDF/DOCX/PNG/JPEG, safe fallback for HTML/SVG/binary/spoofed/truncated bytes, download retention, close/reopen/fetch errors, existing save/delete, upload/delete errors, confirmed/cancelled deletion, legacy preview, calendar, empty/load-error states, phone/desktop layout. API mocked; no production data modified.');
} finally { await browser?.close(); await server.close(); await rm(cacheDir, { recursive: true, force: true }); }
