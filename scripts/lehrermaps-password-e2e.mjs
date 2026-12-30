#!/usr/bin/env node
// Synthetic tokens, grants and passwords only; intercept all API traffic.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const base = process.env.LEHRERMAPS_URL || 'http://127.0.0.1:5189';
const grant = 's'.repeat(43), password = 'Synthetic browser passphrase 123';
const token = (version) => `e30.${Buffer.from(JSON.stringify({ role: 'lehrer', sub: 'password-fixture', auth_version: version })).toString('base64')}.fixture`;
try {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    await context.addInitScript((oldToken) => { localStorage.setItem('lm_token', oldToken); if (navigator.mediaDevices) navigator.mediaDevices.setCaptureHandleConfig = (config) => { window.__captureConfig = config; }; }, token(0));
    const page = await context.newPage(); const errors = []; const changes = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/**', async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.endsWith('/auth/password')) {
        const body = route.request().postDataJSON(); changes.push(body);
        await route.fulfill({ status: body.currentPassword === 'wrong' ? 403 : 200, contentType: 'application/json', body: JSON.stringify(body.currentPassword === 'wrong' ? { error: 'Aktuelles Passwort ist falsch.' } : { token: token(1) }) }); return;
      }
      const body = pathname.includes('today-dashboard') ? { tasks: [], schedule: [], appointments: [], exams: [], nextLesson: null } : pathname.endsWith('/randomizer') ? { rosters: [] } : pathname.endsWith('/app-rail') ? { order: [] } : pathname.includes('ai/status') ? { available: false } : pathname.includes('reflection-board') ? { items: [], question: '' } : [];
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await page.goto(base); await page.locator('#lm-workspace-capture').waitFor();
    await page.getByRole('button', { name: 'Presentify öffnen', exact: true }).click();
    await page.evaluate(() => {
      window.RestrictionTarget = { fromElement: async (node) => node };
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement('canvas'); canvas.width = 100; canvas.height = 100; const ctx = canvas.getContext('2d');
        const draw = () => { ctx.fillStyle = '#abcdef'; ctx.fillRect(0, 0, 100, 100); }; draw();
        const timer = setInterval(draw, 40), stream = canvas.captureStream(30), track = stream.getVideoTracks()[0];
        track.getCaptureHandle = () => ({ handle: window.__captureConfig.handle, origin: location.origin }); track.getSettings = () => ({ displaySurface: 'browser' }); track.restrictTo = async () => {};
        const stop = track.stop.bind(track); track.stop = () => { clearInterval(timer); stop(); }; window.__track = track; return stream;
      };
    });
    await page.getByRole('button', { name: 'Lupe', exact: true }).click(); await page.locator('.lm-presentify-capture-label').filter({ hasText: 'LIVE' }).waitFor();
    await page.getByRole('button', { name: 'Interagieren', exact: true }).click();
    if (viewport.width < 600) await page.getByRole('button', { name: 'Mehr', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).first().click();
    await page.getByRole('group', { name: 'LehrerMaps-Konto', exact: true }).getByRole('menuitem', { name: 'LehrerMaps-Passwort ändern', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Passwort ändern', exact: true }); await modal.waitFor();
    assert.equal(await page.evaluate(() => window.__track.readyState), 'ended');
    assert.equal(await page.locator('#lm-presentify-overlay').count(), 0);
    await page.keyboard.press('Control+a'); await page.keyboard.press('Control+z');
    assert.equal(await page.locator('#lm-presentify-overlay').count(), 0);
    await modal.getByLabel('Aktuelles Passwort', { exact: true }).fill('wrong');
    await modal.getByLabel('Neues Passwort', { exact: true }).fill(password);
    await modal.getByLabel('Neues Passwort bestätigen', { exact: true }).fill('mismatch');
    assert.equal(await modal.getByRole('button', { name: 'Passwort sicher ändern' }).isDisabled(), true);
    await modal.getByLabel('Neues Passwort bestätigen', { exact: true }).fill(password);
    await modal.getByRole('button', { name: 'Passwort sicher ändern' }).click();
    await modal.getByRole('alert').waitFor(); assert.equal(await page.evaluate(() => localStorage.getItem('lm_token')), token(0));
    await modal.getByLabel('Aktuelles Passwort', { exact: true }).fill('synthetic old password');
    await modal.getByRole('button', { name: 'Passwort sicher ändern' }).click();
    await modal.getByRole('status').filter({ hasText: 'Passwort geändert' }).waitFor(); assert.equal(await modal.locator('input').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('lm_token')), token(1));
    assert.equal(await page.evaluate((secret) => JSON.stringify(localStorage).includes(secret), password), false);
    await modal.getByRole('button', { name: 'Fertig' }).click();
    assert.equal(await page.locator('.lm-presentify-lens').count(), 0);
    await page.goto(`${base}/#password-recovery=${grant}`);
    await page.waitForFunction(() => location.hash === ''); await modal.waitFor();
    assert.equal(await modal.getByLabel('Aktuelles Passwort', { exact: true }).count(), 0);
    await modal.getByLabel('Neues Passwort', { exact: true }).fill(password);
    await modal.getByLabel('Neues Passwort bestätigen', { exact: true }).fill(password);
    await modal.getByRole('button', { name: 'Passwort sicher ändern' }).click();
    await modal.getByRole('status').filter({ hasText: 'Passwort geändert' }).waitFor();
    assert.equal(changes.at(-1).recoveryToken, grant);
    assert.equal(await page.evaluate((secret) => JSON.stringify(localStorage).includes(secret), grant), false);
    assert.deepEqual(errors, []);
    console.log(`PASS password UI ${viewport.width}: Tools, masked form, validation, local 403, fresh session, recovery scrubbing, live capture suspension`);
    await context.close();
  }
} finally { await browser.close(); }
