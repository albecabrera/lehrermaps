#!/usr/bin/env node
// Isolated browser proof: synthetic contacts and a temporary private database only.
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { ContactsVault } from '../server/lib/contacts.js';
import { createContactsRouter } from '../server/routes/contacts.js';
const clientRequire = createRequire(new URL('../client/package.json', import.meta.url));
const serverRequire = createRequire(new URL('../server/package.json', import.meta.url));
const { createServer } = await import(path.join(path.dirname(clientRequire.resolve('vite/package.json')), 'dist/node/index.js'));
const { chromium } = clientRequire('playwright');
const express = serverRequire('express');
const jwt = serverRequire('jsonwebtoken');
const directory = mkdtempSync(path.join(tmpdir(), 'contacts-browser-'));
const vault = new ContactsVault({ directory, key: randomBytes(32) });
vault.save([{ id: 'synthetic', student: 'Synthetic pupil', schoolClass: '6d', birthDate: '01.01.2015', guardians: 'Example guardian ' + 'G'.repeat(160), address: 'Example street ' + 'A'.repeat(160), phones: ['0228 12345'], source: null, review: true, notes: 'Aus Foto übertragen. ' + 'N'.repeat(160) }]);
const api = express(); api.use(express.json({ limit: '1mb' })); api.use('/api/contacts', createContactsRouter({ vaultFactory: () => vault, sourceDirectory: directory }));
const appSource = readFileSync(new URL('../client/src/pages/App.jsx', import.meta.url), 'utf8');
const phoneButton = appSource.match(/<button type="button" className="lm-phone-contacts-trigger[\s\S]*?<\/button>/)?.[0];
assert.ok(phoneButton, 'dedicated phone contacts entry exists outside hidden launcher');
const header = `<header class="lm-tabbar lm-phone-focus-header"><nav class="lm-mobile-header-apps">Hidden launcher</nav><nav class="lm-phone-header-utilities">${phoneButton.replaceAll('className=', 'class=').replaceAll('strokeWidth=', 'stroke-width=').replaceAll('strokeLinecap=', 'stroke-linecap=').replaceAll('strokeLinejoin=', 'stroke-linejoin=').replace(/onClick=\{[^}]+\}/, '').replace('type="button"', 'id="open" type="button"')}</nav></header>`;
const html = '<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>' + header + '<div id="root"></div><script type="module">import React,{useState} from "react";import{createRoot}from"react-dom/client";import Contacts from"/src/components/Contacts.jsx";import"/src/index.css";function Harness(){const[open,setOpen]=useState(false);document.getElementById("open").onclick=()=>setOpen(true);return open?React.createElement(Contacts,{onClose:()=>setOpen(false)}):null}createRoot(document.getElementById("root")).render(React.createElement(React.StrictMode,null,React.createElement(Harness)));</script></body></html>';
const quickHtml = '<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module">import React from "react";import{createRoot}from"react-dom/client";import QuickAccess from"/src/components/QuickAccess.jsx";import"/src/index.css";createRoot(document.getElementById("root")).render(React.createElement(QuickAccess));</script></body></html>';
const vite = await createServer({ root: path.resolve('client'), configFile: path.resolve('client/vite.config.js'), server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'contacts-synthetic-harness', configureServer(server) {
  server.middlewares.use(api);
  server.middlewares.use(async (req, res, next) => {
    if (!['/__contacts-test.html', '/__contact-cards-test.html'].includes(req.url)) return next();
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(await server.transformIndexHtml(req.url, req.url === '/__contacts-test.html' ? html : quickHtml));
  });
} }] });
let browser;
try {
  await vite.listen();
  const port = vite.httpServer.address().port;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.clock.install();
  page.on('pageerror', (error) => console.error(error.message));
  const browserToken = jwt.sign({ role: 'lehrer', jti: 'browser-synthetic' }, process.env.JWT_SECRET || 'dev_secret');
  await page.addInitScript((token) => localStorage.setItem('lm_token', token), browserToken);
  await page.goto(`http://127.0.0.1:${port}/__contacts-test.html`);
  await page.getByRole('button', { name: 'Kontakte öffnen' }).waitFor({ state: 'visible' });
  assert.equal(await page.locator('.lm-mobile-header-apps').isVisible(), false, 'phone launcher remains hidden');
  const launcher = page.getByRole('button', { name: 'Kontakte öffnen' });
  assert.equal(await launcher.locator('svg[aria-hidden="true"]').count(), 1, 'contacts launcher uses a decorative icon');
  assert.equal((await launcher.innerText()).trim(), '', 'contacts launcher has no visible text');
  assert.equal(await launcher.getAttribute('title'), 'Kontakte öffnen');
  const launcherBounds = await launcher.boundingBox();
  assert.ok(launcherBounds.width >= 44 && launcherBounds.height >= 44, 'contacts icon retains a touch target');
  for (const width of [320, 390, 600]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.getByRole('button', { name: 'Kontakte öffnen' }).isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Kontakte öffnen' }).click();
  await page.getByLabel('Zugangscode', { exact: true }).fill('012345');
  await page.getByLabel('Code bestätigen').fill('012345');
  await page.getByRole('button', { name: 'Code speichern & öffnen' }).click();
  await page.getByText('Synthetic pupil', { exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: '0228 12345 anrufen' }).getAttribute('href'), 'tel:022812345');
  assert.equal(await page.locator('dialog').evaluate((node) => node.open), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.getByRole('button', { name: 'Jetzt sperren', exact: true }).count(), 0, 'redundant lock action removed');
  assert.equal(await page.getByText(/Bitte anhand Original prüfen|Aus Foto[s]? übertragen/).count(), 0, 'import boilerplate removed from contact view');
  assert.equal(await page.locator('.lm-contact-notes').innerText(), 'N'.repeat(160), 'custom contact notes stay visible');
  assert.equal(vault.read()[0].notes, 'Aus Foto übertragen. ' + 'N'.repeat(160), 'stored notes are not rewritten');
  await page.getByRole('button', { name: 'Prüfen', exact: true }).click();
  await page.getByLabel('Noch am Original zu prüfen').uncheck();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).waitFor();
  const studentCell = page.locator('.lm-contact-student').filter({ has: page.getByText('Synthetic pupil', { exact: true }) });
  assert.equal(await studentCell.getByRole('link', { name: '0228 12345 anrufen' }).count(), 1, 'phone belongs below birthdate inside contact card');
  assert.equal(await studentCell.evaluate((node) => node.querySelector('small').compareDocumentPosition(node.querySelector('a')) & Node.DOCUMENT_POSITION_FOLLOWING), 4);
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 844 });
  assert.equal(await page.locator('dialog').evaluate((node) => node.scrollWidth <= node.clientWidth), true, 'contact editor fits narrow phones without horizontal scrolling');
  await page.setViewportSize({ width: 390, height: 844 });
  const pixel = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 2; canvas.getContext('2d').fillRect(0, 0, 2, 2); return canvas.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.getByLabel('Profilfoto', { exact: true }).setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: pixel });
  await page.getByRole('img', { name: 'Profilfoto-Vorschau' }).waitFor();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.getByRole('img', { name: 'Profilfoto von Synthetic pupil', exact: true }).waitFor();
  assert.match(vault.read()[0].photo, /^data:image\/jpeg;base64,/);
  await page.getByRole('button', { name: 'Kontakt hinzufügen' }).click();
  await page.getByLabel('Schüler/in', { exact: true }).fill('Synthetic addition');
  await page.getByLabel('Telefonnummern (eine pro Zeile)').fill('+49 228 98765');
  await page.getByLabel('Prüfhinweise', { exact: true }).fill('Aus Foto übertragen.');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.getByText('Synthetic addition', { exact: true }).waitFor();
  assert.equal(vault.read().length, 2, 'new contact persisted');
  assert.equal(await page.locator('.lm-contact-card').filter({ hasText: 'Synthetic addition' }).locator('.lm-contact-notes').count(), 0, 'boilerplate-only notes leave no empty block');
  for (const width of [320, 390, 600, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.locator('.lm-contacts-grid').evaluate((grid) => {
      const cards = [...grid.querySelectorAll('.lm-contact-card')];
      return {
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        overflow: grid.scrollWidth > grid.clientWidth || grid.closest('dialog').scrollWidth > grid.closest('dialog').clientWidth,
        contained: cards.every((card) => card.scrollWidth <= card.clientWidth),
        fields: cards.every((card) => ['Klasse', 'Erziehungsberechtigte', 'Anschrift'].every((label) => [...card.querySelectorAll('dt')].some((node) => node.textContent === label))),
      };
    });
    assert.equal(layout.columns, width >= 768 ? 2 : 1, `contact card columns at ${width}px`);
    assert.equal(layout.overflow, false, `no horizontal dialog/grid scroll at ${width}px`);
    assert.equal(layout.contained, true, `all contact content stays inside cards at ${width}px`);
    assert.equal(layout.fields, true, 'each card retains labeled contact details');
    const toolbar = await page.locator('.lm-contacts-search-toolbar').evaluate((node) => {
      const search = node.querySelector('input');
      const button = node.querySelector('button');
      const a = search.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      const bounds = node.getBoundingClientRect();
      return {
        separated: a.right <= b.left || a.bottom <= b.top,
        contained: [a, b].every((rect) => rect.left >= bounds.left && rect.right <= bounds.right + 1),
        stacked: a.bottom <= b.top,
        aligned: Math.abs(a.bottom - b.bottom) <= 1,
        touchTargets: a.height >= 44 && b.height >= 44,
      };
    });
    assert.equal(toolbar.separated, true, `search and add action do not overlap at ${width}px`);
    assert.equal(toolbar.contained, true, `search and add action fit toolbar at ${width}px`);
    assert.equal(toolbar.stacked, width <= 600, `toolbar deliberately stacks only on phones at ${width}px`);
    if (width > 600) assert.equal(toolbar.aligned, true, `desktop search and add action align at ${width}px`);
    assert.equal(toolbar.touchTargets, true, `search and add action remain touch-friendly at ${width}px`);
    await page.getByLabel('Kontakte suchen', { exact: true }).fill('Synthetic addition');
    assert.equal(await page.locator('.lm-contact-card').count(), 1, `search filters at ${width}px`);
    await page.getByLabel('Kontakte suchen', { exact: true }).fill('no matching contact');
    await page.getByText('Keine Kontakte gefunden.', { exact: true }).waitFor();
    await page.getByLabel('Kontakte suchen', { exact: true }).fill('');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('.lm-contact-card').filter({ hasText: 'Synthetic addition' }).getByRole('button', { name: 'Löschen', exact: true }).click();
  assert.equal(vault.read().length, 2, 'cancelled deletion preserves contact');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('.lm-contact-card').filter({ hasText: 'Synthetic addition' }).getByRole('button', { name: 'Löschen', exact: true }).click();
  await page.getByText('Synthetic addition', { exact: true }).waitFor({ state: 'detached' });
  assert.equal(vault.read().length, 1, 'confirmed deletion persisted');
  await page.getByRole('button', { name: 'Schließen & sperren', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.getByText('Synthetic pupil', { exact: true }).count(), 0);
  assert.equal(vault.capabilities.size, 0, 'closing revokes contact access');
  await page.getByRole('button', { name: 'Kontakte öffnen' }).click();
  await page.getByLabel('Zugangscode', { exact: true }).fill('999999');
  await page.getByRole('button', { name: 'Entsperren', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Zugangscode ist falsch.' }).waitFor();
  // A delayed unlock response must not undo a visibility-triggered lock.
  let releaseUnlock;
  let capturedUnlock;
  let capturedCapability;
  const delayed = new Promise((resolve) => { releaseUnlock = resolve; });
  const captured = new Promise((resolve) => { capturedUnlock = resolve; });
  await page.route('**/api/contacts/unlock', async (route) => {
    const response = await route.fetch();
    capturedCapability = (await response.json()).capability;
    capturedUnlock();
    await delayed;
    await route.fulfill({ response });
  });
  await page.getByLabel('Zugangscode', { exact: true }).fill('012345');
  await page.getByRole('button', { name: 'Entsperren', exact: true }).click();
  await captured;
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  releaseUnlock();
  await page.waitForTimeout(250);
  assert.equal(await page.getByText('Synthetic pupil', { exact: true }).count(), 0, 'delayed unlock cannot restore hidden contact data');
  assert.equal(vault.authorized(capturedCapability, browserToken), false, 'discarded unlock capability is revoked');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
  await page.unroute('**/api/contacts/unlock');
  await page.getByLabel('Zugangscode', { exact: true }).fill('012345');
  await page.getByRole('button', { name: 'Entsperren', exact: true }).click();
  await page.getByText('Synthetic pupil', { exact: true }).waitFor();
  await page.clock.fastForward(300001);
  await page.getByRole('heading', { name: 'Kontakte entsperren' }).waitFor();
  assert.equal(await page.getByText('Synthetic pupil', { exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some((key) => /contact|code|unlock/i.test(key))), false);
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'open');
  const hubContacts = Array.from({ length: 3 }, (_, index) => ({ id: `hub-${index}`, name: `Synthetic card ${index} ` + 'C'.repeat(100), category: 'school', class_name: '6d', phone: '+49 228 98765', email: 'long.' + 'e'.repeat(100) + '@example.test', notes: 'Synthetic note ' + 'N'.repeat(160), is_favorite: false }));
  await page.route('**/api/**', (route) => route.fulfill({ json: route.request().url().endsWith('/teacher-hub/contacts') ? hubContacts : [] }));
  await page.goto(`http://127.0.0.1:${port}/__contact-cards-test.html`);
  await page.getByRole('button', { name: 'Kontakte', exact: true }).click();
  await page.locator('.lm-quick-access-card').first().waitFor();
  assert.equal(await page.locator('.lm-quick-access-card').count(), 3);
  for (const width of [320, 390, 600, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.locator('.lm-quick-access-card-grid').evaluate((grid) => ({
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      contained: [...grid.querySelectorAll('.lm-quick-access-card')].every((card) => card.scrollWidth <= card.clientWidth),
      signalsStacked: [...grid.querySelectorAll('.lm-quick-access-card-signal')].every((signal) => getComputedStyle(signal).gridTemplateColumns.split(' ').length === 1),
      valuesUntruncated: [...grid.querySelectorAll('.lm-quick-access-card-signal a')].every((link) => link.scrollWidth <= link.clientWidth && getComputedStyle(link).whiteSpace === 'normal'),
    }));
    assert.equal(layout.columns, width >= 768 ? 2 : 1, `LehrerHub card columns at ${width}px`);
    assert.equal(layout.contained, true, `LehrerHub content stays inside cards at ${width}px`);
    assert.equal(layout.signalsStacked, true, 'contact labels, values and copy actions stack vertically');
    assert.equal(layout.valuesUntruncated, true, 'long email values wrap instead of truncating');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth), true, `no horizontal LehrerHub scrolling at ${width}px`);
  }
  console.log(JSON.stringify({ status: 'PASS', checks: ['StrictMode first setup', 'synthetic responsive contact cards', 'leading-zero tel link', 'native modal and mobile overflow', 'edit/review persistence', 'visible mobile header contacts at 320/390/600px', 'parent phone below birthdate', 'single-column mobile and two-column tablet/laptop cards at 320/390/600/768/1024/1440px', 'long guardian/address/notes contained without horizontal scrolling', 'icon-only accessible mobile contacts launcher', 'encrypted resized profile photo persistence', 'manual contact creation', 'cancelled and confirmed deletion', 'close-and-lock removes data and revokes access', 'removed import boilerplate preserves custom notes and stored data', 'responsive search/add toolbar and filtering at 320/390/600/768/1024/1440px', 'wrong code stays in dialog', 'hidden-page delayed unlock stays locked and revokes capability', 'five-minute automatic lock', 'no contact secrets in localStorage', 'Escape revocation and focus restoration', 'LehrerHub card columns and long email wrapping at 320/390/600/768/1024/1440px'] }));
} finally {
  await browser?.close(); await vite.close(); vault.close(); rmSync(directory, { recursive: true, force: true });
}
