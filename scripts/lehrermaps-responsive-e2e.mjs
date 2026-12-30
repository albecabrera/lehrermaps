#!/usr/bin/env node
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');

const baseUrl = process.env.LEHRERMAPS_URL || 'http://localhost:8090';
const teacherPassword = process.env.LEHRERMAPS_TEACHER_PASSWORD || 'lehrer';
const viewports = [
  { name: 'iPhone 13', width: 390, height: 844, deviceScaleFactor: 3, touch: true, mobileUi: true },
  { name: 'iPad mini portrait', width: 768, height: 1024, deviceScaleFactor: 2, touch: true, mobileUi: false },
  { name: 'iPad Pro 13 M5 portrait', width: 1032, height: 1376, deviceScaleFactor: 2, touch: true, mobileUi: false },
  { name: 'iPad Pro 13 M5 landscape', width: 1376, height: 1032, deviceScaleFactor: 2, touch: true, mobileUi: false },
  { name: 'Smartboard HD', width: 1280, height: 720, deviceScaleFactor: 1, touch: true, mobileUi: false, smartboard: true },
  { name: 'Smartboard Full HD', width: 1920, height: 1080, deviceScaleFactor: 1, touch: true, mobileUi: false, smartboard: true },
  { name: 'MacBook Pro 16 M1', width: 1728, height: 1117, deviceScaleFactor: 2, touch: false, mobileUi: false },
];

const results = [];
const pass = (name, detail = '') => results.push({ name, status: 'PASS', detail });
const fail = (name, error) => results.push({ name, status: 'FAIL', detail: error.message });

export function browserLaunchOptions(environment = process.env) {
  return environment.CHROME_PATH
    ? { headless: true, executablePath: environment.CHROME_PATH }
    : { headless: true };
}

export function browserLaunchError(error, environment = process.env) {
  const configuredBrowser = environment.CHROME_PATH
    ? `CHROME_PATH=${environment.CHROME_PATH}`
    : 'the bundled Playwright Chromium';
  return `Could not launch ${configuredBrowser}. Install the bundled browser with "npx playwright install chromium" from client/, or set CHROME_PATH to a valid Chromium/Chrome executable. Original error: ${error.message}`;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function measureLayout(page, viewport) {
  const state = await page.evaluate(() => {
    const doc = document.documentElement;
    const visible = [...document.querySelectorAll('button, input, textarea, select, [role="dialog"]')]
      .filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { label: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 30), width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom, position: getComputedStyle(element).position, inNav: Boolean(element.closest('nav')) };
      });
    return { scrollWidth: Math.max(doc.scrollWidth, document.body.scrollWidth), innerWidth: window.innerWidth, innerHeight: window.innerHeight, visible };
  });
  assert(state.scrollWidth <= state.innerWidth + 2, `horizontal overflow ${state.scrollWidth}px > ${state.innerWidth}px`);
  // Controls in intentionally scrollable lists may be below the viewport. Only
  // fixed overlays and dialogs are layout-clipping regressions.
  const clipped = state.visible.filter((item) => (item.position === 'fixed' || item.label === undefined) && (item.right > state.innerWidth + 2 || item.bottom > state.innerHeight + 2));
  assert(!clipped.length, `clipped control/dialog: ${JSON.stringify(clipped.slice(0, 3))}`);
  if (viewport.touch) {
    const minimum = await page.evaluate(() => document.documentElement.dataset.smartboard === 'true' ? 56 : 44);
    const small = state.visible.filter((item) => item.inNav && (item.width < minimum || item.height < minimum));
    assert(!small.length, `touch target below ${minimum}px: ${JSON.stringify(small.slice(0, 3))}`);
  }
}

async function assertLoginSelectionLayout(page, viewport) {
  const state = await page.evaluate(() => {
    const logo = document.querySelector('.lm-esg-backdrop--login')?.getBoundingClientRect();
    const avatar = document.querySelector('.lm-welcome-login .lm-teacher-avatar-frame')?.getBoundingClientRect();
    return {
      innerWidth: window.innerWidth,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      logo: logo && { left: logo.left, right: logo.right, width: logo.width },
      avatar: avatar && { width: avatar.width, height: avatar.height },
    };
  });
  assert(state.scrollWidth <= state.innerWidth + 2, `${viewport.name} login has horizontal overflow ${state.scrollWidth}px > ${state.innerWidth}px`);
  assert(state.logo && state.logo.left >= -4 && state.logo.right <= state.innerWidth + 4, `${viewport.name} school logo exceeds the viewport: ${JSON.stringify(state.logo)}`);
  const minimumAvatar = viewport.width <= 420 ? 108 : viewport.width <= 860 ? 112 : 140;
  assert(state.avatar && state.avatar.width >= minimumAvatar && state.avatar.height >= minimumAvatar, `${viewport.name} teacher photo is too small: ${JSON.stringify(state.avatar)}`);
}

async function login(page) {
  // The app keeps API/service-worker activity alive; DOM readiness is the stable
  // boundary for this audit, followed by a short settling delay below.
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
  const teacherButton = page.getByRole('button', { name: /Lehrer/i });
  if (await teacherButton.count()) await teacherButton.first().click();
  await page.locator('input[type="password"]').waitFor({ state: 'visible' });
  await page.locator('input[type="password"]').fill(teacherPassword);
  await page.locator('form button[type="submit"]').click();
  const welcome = page.locator('.lm-login-welcome');
  await welcome.waitFor({ state: 'visible' });
  const startedAt = Date.now();
  await welcome.waitFor({ state: 'hidden', timeout: 8000 });
  const elapsed = Date.now() - startedAt;
  assert(elapsed >= 5200 && elapsed <= 7500, `welcome must auto-close within the 5–7 second experience window plus browser scheduling tolerance (received ${elapsed}ms)`);
  await page.waitForTimeout(700);
  assert(!(await page.locator('body').innerText()).includes('Falsches Passwort'), 'teacher login failed');
}

async function exerciseWorkspaceVisibilityShortcut(page) {
  for (const shortcut of ['Meta+s', 'Control+s']) {
    await page.keyboard.press(shortcut);
    assert(!(await page.locator('.lm-focus-rail').isVisible().catch(() => false)), `${shortcut} must hide the app rail`);
    assert(!(await page.locator('.lm-tabbar').isVisible().catch(() => false)), `${shortcut} must hide the header`);
    await page.keyboard.press(shortcut);
    assert(await page.locator('.lm-focus-rail').isVisible(), `${shortcut} must restore the app rail`);
    assert(await page.locator('.lm-tabbar').isVisible(), `${shortcut} must restore the header`);
  }
}

async function exerciseHomeDrawer(page) {
  // Seeded deployments may reopen the last teacher overlay; reset it before
  // exercising Home navigation underneath.
  if (await page.locator('.eb-board').count()) {
    const dismiss = page.getByRole('button', { name: /Weiter zu LehrerMaps/i });
    if (await dismiss.count()) await dismiss.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  }
  const menu = page.getByRole('button', { name: /Materialien und Fächer öffnen|Sidebar ausklappen|Seitenleiste öffnen/i }).first();
  // The phone materials action lives in the shared menu sheet.
  if (await page.getByRole('button', { name: 'Menü öffnen', exact: true }).count()) await page.getByRole('button', { name: 'Menü öffnen', exact: true }).click();
  assert(await menu.count() === 1, 'Home drawer trigger is unavailable');
  await page.keyboard.press('Escape');

  if (await page.getByRole('button', { name: 'Menü öffnen', exact: true }).count()) await page.getByRole('button', { name: 'Menü öffnen', exact: true }).click();
  await menu.click();
  await page.locator('.lm-drawer').waitFor({ state: 'visible' });
  await page.mouse.click(page.viewportSize().width - 4, page.viewportSize().height / 2);
  await page.locator('.lm-drawer').waitFor({ state: 'hidden' });

  if (await page.getByRole('button', { name: 'Menü öffnen', exact: true }).count()) await page.getByRole('button', { name: 'Menü öffnen', exact: true }).click();
  await menu.click();
  await page.locator('.lm-drawer').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await page.locator('.lm-drawer').waitFor({ state: 'hidden' });
}

async function exerciseKlausurplan(page, viewport) {
  // Phones use the compact drawer; tablets use the same workspace as laptops.
  if (viewport.mobileUi) return;
  const toggle = page.getByRole('button', { name: 'Klausurplan' }).first();
  assert(await toggle.count() === 1, 'Klausurplan toggle is unavailable');

  await toggle.click();
  const workspace = page.locator('.lm-klausurplan-workspace');
  await workspace.waitFor({ state: 'visible' });
  for (const label of ['1. Quartal', '2. Quartal', 'Q2 · 1. Quartal', 'Q2 · 2. Quartal']) {
    assert(await workspace.getByText(label, { exact: true }).count() === 1, `${label} is unavailable`);
  }
  await measureLayout(page, viewport);
}

async function exerciseOneNote(page, viewport) {
  if (viewport.mobileUi) {
    await page.getByRole('button', { name: /Mehr/i }).click();
    await page.getByRole('button', { name: 'OneNote' }).waitFor({ state: 'visible' });
    return;
  }

  const oneNote = page.locator('.lm-desktop-primary-nav a.lm-topbar-onenote');
  assert(await oneNote.count() === 1, 'OneNote desktop header link is unavailable');
  assert((await oneNote.getAttribute('href'))?.startsWith('onenote:https://onedrive.live.com/'), 'OneNote link must open the installed app');
  assert(await oneNote.getAttribute('target') === null, 'OneNote app link must not open a browser tab');
}

async function exerciseExternalAppRail(page, viewport) {
  const rail = page.locator(viewport.width <= 600 ? '.lm-focus-rail' : '.lm-desktop-app-rail');
  if (viewport.width <= 600) {
    assert(await rail.isVisible(), 'compact external app rail is unavailable on phones');
    assert(await rail.locator('.lm-focus-compact button').count() >= 4, 'phone app rail is missing section launchers');
    return;
  }

  await rail.waitFor({ state: 'visible' });
  const launchers = rail.locator('a.lm-desktop-app-rail-launcher');
  assert(await launchers.count() >= 18, 'all external app launchers must be present in the left rail');
  for (const id of ['anton', 'vamos-1', 'vamos-2', 'taskcards', 'quizlet', 'kahoot', 'tafino']) {
    const launcher = rail.locator(`a.lm-app-rail-${id}`);
    assert(await launcher.count() === 1, `${id} launcher is unavailable`);
    assert(await launcher.getAttribute('target') === '_blank', `${id} must open in a new tab`);
    assert(await launcher.getAttribute('rel') === 'noopener noreferrer', `${id} must use safe new-tab rel attributes`);
    assert((await launcher.getAttribute('aria-label'))?.includes('öffnet in neuem Tab'), `${id} needs an accessible label`);
  }
}

async function exerciseResizableAppRail(page, viewport) {
  if (!viewport.name.startsWith('iPad') && !viewport.name.startsWith('MacBook')) return;
  const rail = page.locator('.lm-desktop-app-rail');
  const handle = rail.locator('.lm-desktop-app-rail-resize');
  await handle.waitFor({ state: 'visible' });
  const startWidth = (await rail.boundingBox()).width;
  assert(Math.abs(startWidth - 180) <= 2, `app rail must start at 180px (received ${startWidth}px)`);

  const handleBox = await handle.boundingBox();
  const x = handleBox.x + handleBox.width / 2;
  const y = handleBox.y + handleBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 48, y, { steps: 6 });
  await page.mouse.up();
  const resizedWidth = (await rail.boundingBox()).width;
  assert(resizedWidth >= startWidth + 40, `drag must widen app rail (from ${startWidth}px to ${resizedWidth}px)`);

  for (const id of ['click-and-teach-9-10', 'netcologne-ticket', 'school-home']) {
    const label = rail.locator(`.lm-app-rail-${id} .lm-app-rail-touch-name`);
    const sizes = await label.evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }));
    assert(sizes.scrollWidth <= sizes.clientWidth, `${id} label is ellipsized: ${JSON.stringify(sizes)}`);
  }

  const savedWidth = await page.evaluate(() => Number(localStorage.getItem('lm-external-app-rail-width')));
  assert(savedWidth >= startWidth + 40, `app rail width was not saved (received ${savedWidth}px)`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await rail.waitFor({ state: 'visible', timeout: 7000 });
  const restoredWidth = (await rail.boundingBox()).width;
  assert(Math.abs(restoredWidth - savedWidth) <= 2, `app rail width did not persist after reload (${savedWidth}px saved, ${restoredWidth}px restored)`);
}

async function exerciseTabletWorkspace(page, viewport) {
  if (viewport.width < 768 || viewport.width > 1100) return;
  assert(await page.locator('.lm-desktop-primary-nav').isVisible(), 'tablet desktop header is unavailable');
  assert(await page.locator('.lm-mobile-header-apps').count() === 0, 'tablet must not render the compact mobile header');
  const label = page.locator('.lm-desktop-app-rail-launcher .lm-app-rail-touch-name').first();
  assert(await label.isVisible(), 'touch tablet app names must remain visible without hover');
}

async function exerciseSmartboardMode(page, viewport) {
  if (!viewport.smartboard) return;
  assert(await page.evaluate(() => document.documentElement.dataset.smartboard === 'true'), 'coarse pointer must activate automatic smartboard mode');
  assert(await page.evaluate(() => localStorage.getItem('lm_smartboard_mode') === 'auto'), 'automatic smartboard preference must be persisted');

  const tools = page.getByRole('button', { name: 'Tools' }).first();
  await tools.click();
  const modeControl = page.getByRole('menuitem', { name: /Smartboard-Modus:/ });
  assert((await modeControl.getAttribute('aria-label')).includes('Automatisch'), 'desktop tools must expose automatic smartboard state');
  await modeControl.click();
  assert(await page.evaluate(() => localStorage.getItem('lm_smartboard_mode') === 'on'), 'manual smartboard on mode must persist');
  assert(await page.evaluate(() => document.documentElement.dataset.smartboard === 'true'), 'manual on mode must remain active');

  await tools.click();
  await page.getByRole('menuitem', { name: /Smartboard-Modus:/ }).click();
  assert(await page.evaluate(() => localStorage.getItem('lm_smartboard_mode') === 'off'), 'manual smartboard off mode must persist');
  assert(await page.evaluate(() => document.documentElement.dataset.smartboard !== 'true'), 'manual off mode must override touch detection');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.lm-app-shell').waitFor({ state: 'visible', timeout: 7000 });
  assert(await page.evaluate(() => localStorage.getItem('lm_smartboard_mode') === 'off' && document.documentElement.dataset.smartboard !== 'true'), 'manual off mode must survive reload');

  await page.evaluate(() => localStorage.setItem('lm_smartboard_mode', 'auto'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.lm-app-shell').waitFor({ state: 'visible', timeout: 7000 });
  assert(await page.evaluate(() => document.documentElement.dataset.smartboard === 'true'), 'restored auto mode must reactivate on touch hardware');
  const undersized = await page.locator('.lm-tabbar button:visible, .lm-tabbar a:visible').evaluateAll((elements) => elements
    .map((element) => ({ label: element.getAttribute('aria-label') || element.textContent.trim(), rect: element.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width < 56 || rect.height < 56)
    .map(({ label, rect }) => ({ label, width: rect.width, height: rect.height })));
  assert(!undersized.length, `smartboard header target below 56px: ${JSON.stringify(undersized.slice(0, 3))}`);
}

async function run() {
  let browser;
  try {
    browser = await chromium.launch(browserLaunchOptions());
  } catch (error) {
    throw new Error(browserLaunchError(error));
  }
  try {
    for (const viewport of viewports) {
      for (const role of ['teacher']) {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          isMobile: viewport.touch,
          hasTouch: viewport.touch,
          deviceScaleFactor: viewport.deviceScaleFactor,
        });
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        const consoleErrors = [];
        page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
        page.on('pageerror', (error) => consoleErrors.push(error.message));
        try {
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
          await assertLoginSelectionLayout(page, viewport);
          await login(page);
          if (viewport.mobileUi) {
            assert(!(await page.locator('.lm-focus-rail').isVisible().catch(() => false)), 'phone app rail must start hidden');
            assert(await page.locator('.lm-phone-header-utilities button:visible').count() === 1, 'phone header must have one menu action');
          }
          await exerciseWorkspaceVisibilityShortcut(page);
          await measureLayout(page, viewport);
          if (viewport.mobileUi && role === 'teacher') await exerciseHomeDrawer(page);
          await exerciseKlausurplan(page, viewport);
          await exerciseOneNote(page, viewport);
          await exerciseExternalAppRail(page, viewport);
          await exerciseResizableAppRail(page, viewport);
          await exerciseTabletWorkspace(page, viewport);
          await exerciseSmartboardMode(page, viewport);
          await measureLayout(page, viewport);
          assert(!consoleErrors.length, `console errors: ${consoleErrors.join('; ')}`);
          pass(`${viewport.name} · ${role}`, 'login, layout, interaction, console');
        } catch (error) {
          fail(`${viewport.name} · ${role}`, error);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(results, null, 2));
  if (results.some(({ status }) => status === 'FAIL')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    console.error(JSON.stringify({ status: 'FAIL', error: error.message }, null, 2));
    process.exitCode = 1;
  });
}
