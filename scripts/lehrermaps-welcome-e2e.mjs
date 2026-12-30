#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const { createServer } = await import('../client/node_modules/vite/dist/node/index.js');
const root = fileURLToPath(new URL('../client/', import.meta.url));
const html = '<html lang="de"><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="root"></div><script type="module" src="/__welcome-test.jsx"></script></body></html>';
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import LoginWelcome from '/src/components/LoginWelcome.jsx'; import {ThemeProvider} from '/src/contexts/ThemeContext.jsx'; import '/src/index.css'; window.selection = null; createRoot(document.getElementById('root')).render(<ThemeProvider><LoginWelcome displayName="Alex" onComplete={(id) => { window.selection = id || 'overview'; }} /></ThemeProvider>);`;
const server = await createServer({
  root,
  configFile: false,
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'welcome-test',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url.startsWith('/__welcome-test.jsx')) {
          const result = await vite.transformRequest('/__virtual-welcome.jsx');
          res.setHeader('Content-Type', 'application/javascript');
          res.end(result.code);
        } else if (req.url.startsWith('/__welcome-test')) {
          res.setHeader('Content-Type', 'text/html');
          res.end(html);
        } else next();
      });
    },
    resolveId(id) { if (id === '/__virtual-welcome.jsx') return id; },
    load(id) { if (id === '/__virtual-welcome.jsx') return entry; },
  }],
  esbuild: { jsx: 'automatic' },
});

await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    if (width <= 700) {
      await page.addInitScript(() => localStorage.setItem('lm_theme', 'dark'));
    }
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/__welcome-test`);
    assert.equal(await page.getByText('Hallo Alex', { exact: true }).count(), 0, 'the personal greeting is omitted');
    assert.equal(await page.locator('.welcome-portal-eyebrow').count(), 0, 'the duplicate school-name eyebrow is omitted');
    assert.equal(await page.getByText('Drei Fächer. Drei Perspektiven. Dein Raum für Unterricht.', { exact: true }).count(), 0, 'the portal tagline is omitted');
    assert(await page.getByText('Alberto Cabrera').isVisible());
    assert(await page.getByText('Elisabeth-Selbert-Gesamtschule Bonn').isVisible());
    assert(await page.locator('.welcome-portal-header-actions .welcome-portal-teacher').isVisible(), 'profile card is in the portal header');
    assert(await page.locator('.welcome-portal-header-actions').getByRole('button', { name: 'App' }).isVisible(), 'App button is beside the profile card');
    assert.deepEqual(await page.locator('.welcome-portal-subject-name').allTextContents(), ['Informatik', 'Spanisch', 'Sport']);
    const cards = await page.locator('.welcome-portal-subject').evaluateAll(items => items.map(item => {
      const { x, y, width, height, bottom } = item.getBoundingClientRect();
      return { x, y, width, height, bottom };
    }));
    assert(cards.every(card => Math.abs(card.width - cards[0].width) < 1 && Math.abs(card.height - cards[0].height) < 1), `subjects have equal card sizes: ${JSON.stringify(cards)}`);
    const covered = await page.locator('.welcome-portal-subject').evaluateAll(items => items.map(item => {
      const range = document.createRange();
      range.selectNodeContents(item.querySelector('.welcome-portal-subject-name'));
      const name = range.getBoundingClientRect();
      const object = item.querySelector('.welcome-portal-object').getBoundingClientRect();
      const inset = object.width * .08; // the render has a transparent margin
      return name.right > object.left + inset && name.bottom > object.top + inset && name.top < object.bottom - inset;
    }));
    assert.deepEqual(covered, [false, false, false], `${width}px: 3D objects must not cover the subject names`);
    if (width <= 700) {
      assert(cards[0].y < cards[1].y && cards[1].y < cards[2].y, `mobile subjects stack vertically in order: ${JSON.stringify(cards)}`);
      assert(cards.every(card => card.bottom <= height), `all mobile subjects fit on the initial screen: ${JSON.stringify(cards)}`);
      assert.equal(await page.locator('.welcome-portal').getAttribute('data-theme'), 'light', 'mobile portal forces its light theme');
      assert.equal(await page.locator('.welcome-portal-theme').isVisible(), false, 'mobile portal hides the theme icon');
    } else {
      const subjectCenter = (cards[0].y + cards[cards.length - 1].bottom) / 2;
      assert(Math.abs(subjectCenter - height / 2) <= 20, `tablet and desktop subjects are vertically centered: ${JSON.stringify({ cards, subjectCenter, height })}`);
    }
    assert(await page.locator('.welcome-portal-backdrop img').evaluate(img => img.complete && img.naturalWidth > 0));
    const videos = await page.locator('.welcome-portal-subject video').evaluateAll(items => items.map(video => ({ muted: video.muted, loop: video.loop, playsInline: video.playsInline, paused: video.paused })));
    assert.equal(videos.length, 3);
    assert(videos.every(video => video.muted && video.loop && video.playsInline), 'all three videos are muted inline loops');
    assert(videos.every(video => !video.paused), 'all three videos run in parallel');
    assert(await page.locator('.welcome-portal-teacher img').evaluate(img => img.complete && img.naturalWidth > 0));
    assert(await page.evaluate(() => document.querySelector('.welcome-portal').scrollWidth <= innerWidth), 'no horizontal overflow');
    assert(await page.getByRole('button', { name: 'App' }).isVisible(), 'app entry is immediately available');
    await page.getByRole('button', { name: 'Animation überspringen' }).click();
    assert.equal(await page.locator('.is-settled').count(), 1);
    assert(await page.locator('.welcome-portal-subject video').evaluateAll(items => items.every(video => !video.paused)), 'skipping the intro keeps videos playing');
    assert.equal(await page.getByRole('button', { name: 'Animation erneut abspielen' }).count(), 0, 'replay control is removed');
    if (width === 390 || width === 1440) await page.screenshot({ path: `/tmp/lehrermaps-premium-portal-${width}.png`, fullPage: true });
    for (const id of ['informatik', 'spanisch', 'sport']) {
      await page.locator(`.welcome-portal-subject-${id}`).click();
      assert.equal(await page.evaluate(() => window.selection), id);
    }
    await page.getByRole('button', { name: 'App' }).click();
    assert.equal(await page.evaluate(() => window.selection), 'overview');
    await page.reload();
    assert.equal(await page.locator('.is-settled').count(), 1, 'animation plays automatically once per session');
    await page.waitForFunction(() => [...document.querySelectorAll('.welcome-portal-subject video')].every(video => !video.paused && video.defaultMuted && video.currentTime > 0));
    assert.deepEqual(errors, []);
    console.log(`${width}x${height}: identity, equal subjects, media, motion, navigation, layout PASS`);
    await page.close();
  }
  const themeContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const themePage = await themeContext.newPage();
  await themePage.goto(`${origin}/__welcome-test`);
  const portal = themePage.locator('.welcome-portal');
  const themeToggle = themePage.getByRole('button', { name: 'Dunkelmodus' });
  assert.equal(await portal.getAttribute('data-theme'), 'light', 'system color scheme is the initial fallback');
  assert.equal(await themeToggle.getAttribute('aria-pressed'), 'false');
  const lightBackground = await portal.evaluate(element => getComputedStyle(element).backgroundColor);
  await themeToggle.click();
  assert.equal(await portal.getAttribute('data-theme'), 'dark', 'toggle switches the welcome theme');
  assert.equal(await themeToggle.getAttribute('aria-pressed'), 'true');
  assert.equal(await themePage.locator('html').getAttribute('data-theme'), 'dark', 'Portal toggle updates the shared application theme');
  const darkBackground = await portal.evaluate(element => getComputedStyle(element).backgroundColor);
  assert.notEqual(darkBackground, lightBackground, 'light and dark themes have distinct page colors');
  await themePage.keyboard.press('Meta+Shift+l');
  await themePage.waitForFunction(() => document.querySelector('.welcome-portal')?.dataset.theme === 'light');
  assert.equal(await themeToggle.getAttribute('aria-pressed'), 'false', 'shortcut updates the visible Portal theme control');
  assert.equal(await themePage.locator('html').getAttribute('data-theme'), 'light', 'shortcut updates the shared application theme');
  await themePage.keyboard.press('Meta+Shift+l');
  await themePage.waitForFunction(() => document.querySelector('.welcome-portal')?.dataset.theme === 'dark');
  await themePage.reload();
  assert.equal(await themePage.locator('.welcome-portal').getAttribute('data-theme'), 'dark', 'saved theme survives reload');
  await themePage.getByRole('button', { name: 'Dunkelmodus' }).click();
  assert.equal(await themePage.locator('.welcome-portal').getAttribute('data-theme'), 'light', 'saved theme can be changed back');
  console.log('welcome light/dark toggle, system fallback and persistence PASS');
  await themeContext.close();

  const legacyThemeContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
  const legacyThemePage = await legacyThemeContext.newPage();
  await legacyThemePage.addInitScript(() => {
    localStorage.removeItem('lm_theme');
    localStorage.setItem('lm_welcome_theme', 'dark');
  });
  await legacyThemePage.goto(`${origin}/__welcome-test`);
  assert.equal(await legacyThemePage.locator('.welcome-portal').getAttribute('data-theme'), 'light', 'mobile portal remains light when a legacy dark preference exists');
  assert.equal(await legacyThemePage.locator('html').getAttribute('data-theme'), 'dark', 'legacy Portal preference initializes the application shell');
  assert.equal(await legacyThemePage.evaluate(() => localStorage.getItem('lm_theme')), 'dark', 'legacy Portal preference migrates to the shared key');
  await legacyThemeContext.close();

  const darkSchemeContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  const darkSchemePage = await darkSchemeContext.newPage();
  await darkSchemePage.goto(`${origin}/__welcome-test`);
  assert.equal(await darkSchemePage.locator('.welcome-portal').getAttribute('data-theme'), 'light', 'mobile portal stays light in dark system mode');
  await darkSchemeContext.close();

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(`${origin}/__welcome-test`);
  assert.equal(await page.locator('.is-settled').count(), 1);
  assert(await page.locator('.welcome-portal-subject video').evaluateAll(items => items.every(video => video.paused)), 'reduced motion pauses all videos');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('welcome-portal-enter')), true);
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('welcome-portal-subject')), true);
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.selection), 'informatik');
  console.log('reduced motion, keyboard focus and immediate entry PASS');
  await page.close();

  const blockedPage = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await blockedPage.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    document.addEventListener('click', event => {
      if (event.target.closest('button')?.textContent === 'Videos starten') window.allowWelcomePlayback = true;
    }, true);
    HTMLMediaElement.prototype.play = function () {
      if (!window.allowWelcomePlayback) {
        this.autoplay = false;
        this.pause();
        return Promise.reject(new DOMException('Autoplay denied', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });
  await blockedPage.goto(`${origin}/__welcome-test`);
  const startVideos = blockedPage.getByRole('button', { name: 'Videos starten' });
  await startVideos.waitFor();
  await startVideos.click();
  await blockedPage.waitForFunction(() => [...document.querySelectorAll('.welcome-portal-subject video')].every(video => !video.paused && video.currentTime > 0));
  await startVideos.waitFor({ state: 'hidden' });
  await blockedPage.emulateMedia({ reducedMotion: 'reduce' });
  await blockedPage.waitForFunction(() => [...document.querySelectorAll('.welcome-portal-subject video')].every(video => video.paused));
  await blockedPage.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  assert(await blockedPage.locator('video').evaluateAll(videos => videos.every(video => video.paused)), 'recovery never overrides reduced motion');
  await blockedPage.emulateMedia({ reducedMotion: 'no-preference' });
  await blockedPage.waitForFunction(() => [...document.querySelectorAll('.welcome-portal-subject video')].every(video => !video.paused));
  await blockedPage.locator('video').evaluateAll(videos => videos.forEach(video => video.pause()));
  await blockedPage.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await blockedPage.waitForFunction(() => [...document.querySelectorAll('.welcome-portal-subject video')].every(video => !video.paused));
  console.log('blocked autoplay fallback, restored webapp playback and reduced-motion changes PASS');
  await blockedPage.close();

  const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await fallback.goto(`${origin}/__welcome-test`);
  await fallback.locator('.welcome-portal-backdrop img').evaluate(img => img.dispatchEvent(new Event('error')));
  await fallback.locator('.welcome-portal-teacher img').evaluate(img => img.dispatchEvent(new Event('error')));
  await fallback.locator('.welcome-portal-subject-sport video').evaluate(video => video.dispatchEvent(new Event('error')));
  await fallback.locator('.welcome-portal-backdrop.has-no-photo').waitFor();
  assert.equal(await fallback.locator('.welcome-portal-subject-sport video').count(), 0);
  assert.equal(await fallback.locator('.welcome-portal-subject-sport .welcome-portal-subject-media img').count(), 1);
  await fallback.getByRole('button', { name: 'App' }).click();
  assert.equal(await fallback.evaluate(() => window.selection), 'overview');
  assert.equal(await fallback.locator('.welcome-portal-stage').count(), 0, 'without three.js no 3D canvas is left behind');
  assert(await fallback.locator('.welcome-portal-object img').evaluateAll(items => items.length === 5 && items.every(img => img.naturalWidth > 0)), 'still images replace the 3D objects');
  console.log('media failure fallback and app entry PASS');
  await fallback.close();
} finally {
  await browser?.close();
  await server.close();
}
