#!/usr/bin/env node
// Public wrapper navigation proof; APIs are synthetic, never forwarded.
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { createServer } = await import(path.join(path.dirname(require.resolve('vite/package.json')), 'dist/node/index.js'));
const { chromium } = require('playwright');
const root = path.resolve(process.env.QUICK_ACCESS_SOURCE_ROOT || 'client');
const scratch = mkdtempSync(path.join(tmpdir(), 'quick-navigation-'));
const html = '<html><body><div id="root"></div><script type="module">import React from "react";import{createRoot}from"react-dom/client";import QuickAccess from"/src/components/QuickAccess.jsx";import"/src/index.css";createRoot(document.getElementById("root")).render(React.createElement(QuickAccess));</script></body></html>';
let vite, browser;
try {
 vite = await createServer({ root, configFile: path.join(root, 'vite.config.js'), cacheDir: path.join(scratch, 'vite'), server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'synthetic-navigation', configureServer(server) { server.middlewares.use(async (req, res, next) => { if (req.url !== '/__navigation.html') return next(); res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml(req.url, html)); }); } }] });
 await vite.listen(); browser = await chromium.launch(); const page = await browser.newPage();
 const errors = [], mutations = [];
 page.on('pageerror', error => errors.push(error.message));
 await page.route('**/api/**', route => {
  const request = route.request(); if (request.method() !== 'GET') mutations.push(request.method());
  return route.fulfill({ json: [] });
 });
 await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/__navigation.html`);
 const nav = page.getByRole('navigation', { name: 'LehrerHub-Bereiche' });
 const back = page.getByRole('button', { name: 'Zur Übersicht', exact: true });
 const catalog = page.getByRole('heading', { name: '⚡ Schnellzugriff', exact: true });
 await nav.waitFor();
 assert.equal(await catalog.count(), 0, 'no initial overview/catalog');
 assert.deepEqual(await page.getByRole('button').allTextContents(), ['Kontakte', 'Passwort-Tresor', 'Dokumente'], 'initial UI has only three area buttons');
 assert.equal(await page.locator('section').count(), 0, 'no default content section');
 assert.equal(await nav.locator('[aria-current]').count(), 0, 'no initial selection');
 const absent = async () => assert.equal(await page.getByRole('button', { name: /Schnellzugriff/ }).count(), 0, 'redundant Schnellzugriff button absent');
 await absent(); assert.equal(await back.count(), 0, 'no overview control');
 assert.deepEqual(await nav.getByRole('button').allTextContents(), ['Kontakte', 'Passwort-Tresor', 'Dokumente']);
 for (const label of ['Kontakte', 'Passwort-Tresor', 'Dokumente']) {
  await nav.getByRole('button', { name: label, exact: true }).click();
  await page.getByRole('heading', { name: label, exact: true }).waitFor();
  assert.equal(await nav.getByRole('button', { name: label, exact: true }).getAttribute('aria-current'), 'page');
  assert.equal(await catalog.count(), 0); await absent(); assert.equal(await back.count(), 0);
  assert.deepEqual(await nav.getByRole('button').allTextContents(), ['Kontakte', 'Passwort-Tresor', 'Dokumente']);
  if (label === 'Kontakte') assert.equal(await page.getByRole('button', { name: 'Kontakt hinzufügen', exact: true }).isVisible(), true);
  if (label === 'Passwort-Tresor') assert.equal(await page.getByRole('button', { name: 'Verschlüsselt speichern', exact: true }).isVisible(), true);
  if (label === 'Dokumente') assert.equal(await page.getByText('Datei hochladen', { exact: true }).isVisible(), true);
  assert.equal(await page.getByRole('heading', { name: /^(Kontakte|Passwort-Tresor|Dokumente)$/ }).count(), 1, 'only chosen area rendered');
 }
 assert.deepEqual(mutations, [], 'navigation never mutates stored data'); assert.deepEqual(errors, []);
 console.log('PASS: initial three buttons with no selection/content; 3 area switches, no catalog/overview controls in all 4 states, preserved area controls, no mutations or browser errors');
} finally { await browser?.close(); await vite?.close(); rmSync(scratch, { recursive: true, force: true }); }
