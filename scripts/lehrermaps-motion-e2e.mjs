#!/usr/bin/env node
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(new URL('../client/package.json', import.meta.url));
const { chromium } = require('playwright');

const baseUrl = process.env.LEHRERMAPS_URL || 'http://localhost:8090';
const teacherPassword = process.env.LEHRERMAPS_TEACHER_PASSWORD || 'lehrer';
const results = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function pass(name, detail) { results.push({ name, status: 'PASS', detail }); }
function fail(name, error) { results.push({ name, status: 'FAIL', detail: error.message }); }

async function submitLogin(page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
  const loginBackdrop = page.locator('.lm-login-shell > .lm-esg-backdrop--login');
  await loginBackdrop.waitFor({ state: 'visible' });
  assert(await loginBackdrop.getAttribute('aria-hidden') === 'true', 'login ESG logo must be hidden from assistive technology');
  assert(await loginBackdrop.getAttribute('tabindex') === '-1', 'login ESG logo must not be focusable');
  assert(await loginBackdrop.evaluate((node) => getComputedStyle(node).pointerEvents === 'none'), 'login ESG logo must not intercept input');
  const loginBranding = await loginBackdrop.evaluate((node) => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return {
      opacity: Number.parseFloat(style.opacity),
      width: Number.parseFloat(style.width),
      centerX: box.left + box.width / 2,
      zIndex: Number.parseInt(style.zIndex, 10),
    };
  });
  assert(loginBranding.opacity >= .12 && loginBranding.opacity <= .24, 'desktop login ESG logo must remain visible but stay subordinate to the colored welcome surface');
  assert(loginBranding.width >= 420 && loginBranding.width <= 560, 'desktop login ESG logo must remain compact enough for the colored welcome surface');
  assert(Math.abs(loginBranding.centerX - 640) <= 24, 'login ESG logo must be centered in the viewport');
  assert(loginBranding.zIndex >= 2, 'login ESG logo must sit above the blue selection surface');
  assert(await page.getByText('LehrerMaps', { exact: true }).count(), 'LehrerMaps label must remain visible');
  assert(await page.getByRole('heading', { name: /Herzlich\s*Willkommen/i }).count(), 'welcome heading must remain visible');

  const bannerBrand = await page.locator('.lm-welcome-banner').evaluate((node) => {
    const style = getComputedStyle(node, '::after');
    return { content: style.content, display: style.display, backgroundImage: style.backgroundImage };
  });
  assert(bannerBrand.content === 'none' || bannerBrand.display === 'none', 'selection surface must not render a second small school logo');
  assert(bannerBrand.backgroundImage === 'none', 'selection surface must leave school branding to the centered large logo');

  const roleCard = page.locator('.lm-login-role-card');
  const roleCardBox = await roleCard.boundingBox();
  const roleAvatarBox = await roleCard.locator('.lm-teacher-avatar-frame').boundingBox();
  assert(roleCardBox?.width >= 290, 'desktop login card must use the enlarged premium width');
  assert(roleAvatarBox?.width >= 110, 'desktop login avatar must scale with the card');
  const teacherButton = page.getByRole('button', { name: /Lehrer/i });
  if (await teacherButton.count()) await teacherButton.first().click();
  const passwordCard = page.locator('.lm-login-password-card');
  await passwordCard.waitFor({ state: 'visible' });
  const passwordCardBox = await passwordCard.boundingBox();
  assert(passwordCardBox?.width >= 420, 'desktop password card must use the enlarged premium width');
  const passwordBrand = await passwordCard.evaluate((node) => getComputedStyle(node, '::before').backgroundImage);
  assert(passwordBrand.includes('esg-logo-overlay.svg'), 'password surface must retain the school logo');
  await page.locator('input[type="password"]').fill(teacherPassword);
  await page.locator('form button[type="submit"]').click();
}

async function assertWorkspaceMotion(page, reducedMotion) {
  const workspaceBackdrop = page.locator('.lm-app-shell > .lm-esg-backdrop--workspace');
  assert(await workspaceBackdrop.count() === 1, 'workspace backdrop element must remain available for the app shell');
  assert(!(await workspaceBackdrop.isVisible()), 'workspace must not render a large centralized ESG logo');
  assert(await workspaceBackdrop.getAttribute('aria-hidden') === 'true', 'workspace ESG logo must be hidden from assistive technology');
  assert(await workspaceBackdrop.evaluate((node) => getComputedStyle(node).display === 'none'), 'workspace backdrop must be disabled in favor of corner marks');

  const assertCornerMark = async (selector, expectedMinimumWidth) => {
    const details = await page.locator(selector).evaluate((node) => {
      const style = getComputedStyle(node, '::before');
      return {
        content: style.content,
        pointerEvents: style.pointerEvents,
        right: style.right,
        bottom: style.bottom,
        width: Number.parseFloat(style.width),
        opacity: Number.parseFloat(style.opacity),
        animationName: style.animationName,
      };
    });
    assert(details.content !== 'none', `${selector} must render a lower-right corner mark`);
    assert(details.pointerEvents === 'none', `${selector} corner mark must not intercept input`);
    assert(details.right !== 'auto' && details.bottom !== 'auto', `${selector} corner mark must be anchored lower-right`);
    assert(details.width >= expectedMinimumWidth, `${selector} corner mark must use the configured compact size`);
    assert(details.opacity >= 0.14, `${selector} corner mark must remain visibly branded without competing with content`);
    if (reducedMotion === 'reduce') {
      assert(details.animationName === 'none', `${selector} corner mark must not animate for reduced-motion users`);
    } else {
      assert(details.animationName === 'lm-section-brand-float', `${selector} corner mark must use the bounded decorative animation`);
    }
    return details.width;
  };

  const todayMarkWidth = await assertCornerMark('.lm-today-view', 70);

  await page.locator('button[title="Stundenplan"]').click();
  await page.locator('.lm-schedule-view').waitFor({ state: 'visible' });
  await assertCornerMark('.lm-schedule-view', 70);
  await page.locator('button[title="Heute"]').click();
  await page.locator('.lm-today-view').waitFor({ state: 'visible' });
  assert(todayMarkWidth <= 160, 'regular workspace marks must remain compact');

  assert(await page.locator('button[title="Schnellzugriff"]').count() === 0, 'retired module has no navigation action');
  assert(await page.locator('.lm-quick-access-view').count() === 0, 'retired module is not rendered');

  await page.locator('button[title="Termine"]').click();
  await page.locator('.eb-board').waitFor({ state: 'visible' });
  const appointmentsMarkWidth = await assertCornerMark('.eb-board', 120);
  assert(appointmentsMarkWidth > todayMarkWidth, 'appointments may use a larger corner mark than regular workspaces');
  await page.keyboard.press('Escape');
  await page.locator('.lm-today-view').waitFor({ state: 'visible' });
}

async function runCase(browser, { name, reducedMotion }) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  try {
    await submitLogin(page);
    if (reducedMotion === 'reduce') {
      await page.locator('.lm-app-shell').waitFor({ state: 'visible' });
      assert(!(await page.locator('.lm-login-welcome').isVisible().catch(() => false)), 'reduced motion must bypass the welcome screen');
      await assertWorkspaceMotion(page, reducedMotion);
      pass(name, 'welcome bypassed; compact non-interactive corner branding and view navigation remained functional');
      return;
    }

    const welcome = page.locator('.lm-login-welcome');
    await welcome.waitFor({ state: 'visible' });
    const welcomeBackground = await welcome.evaluate((node) => getComputedStyle(node).backgroundImage);
    assert(welcomeBackground.includes('49, 47, 128'), 'welcome background must use the school indigo palette');
    assert(welcomeBackground.includes('253, 82, 102'), 'welcome background must use the school coral palette');
    assert(welcomeBackground.includes('143, 255, 83'), 'welcome background must use the school lime palette');
    const school = welcome.locator('.lm-login-welcome-school');
    assert(await school.locator('img').evaluate((node) => node.complete && node.naturalWidth === 1600), 'optimized school photo must load');
    assert(await school.evaluate((node) => getComputedStyle(node).animationName) === 'lm-login-school-quake', 'school must shake before subjects emerge');
    assert(await welcome.locator('.lm-login-welcome-stage').getAttribute('aria-hidden') === 'true', 'decorative school scene must be hidden from assistive technology');
    assert(await welcome.getByRole('button', { name: 'Weiter zur App' }).isVisible(), 'welcome must allow skipping immediately');
    const welcomeMark = welcome.locator('.lm-login-welcome-mark');
    assert(await welcomeMark.count() === 0, 'the welcome screen must not render a second foreground school logo');
    const materials = welcome.locator('.lm-login-welcome-material');
    assert(await materials.count() === 11, 'the welcome screen must retain all eleven educational materials and subjects');
    for (const subject of ['Mathematik', 'Informatik', 'Spanisch', 'Sport']) {
      assert(await materials.filter({ hasText: subject }).count() === 1, `${subject} must appear in the welcome animation`);
    }
    const materialAnimation = await materials.filter({ hasText: 'Informatik' }).evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        duration: style.animationDuration,
        name: style.animationName,
        minWidth: Number.parseFloat(style.minWidth),
        willChange: style.willChange,
      };
    });
    assert(materialAnimation.duration === '0.9s', `subjects must emerge in 0.9 seconds (received ${materialAnimation.duration})`);
    assert(materialAnimation.name === 'lm-login-subject-burst', 'materials must use the staggered subject burst animation');
    assert(materialAnimation.minWidth >= 44, 'educational materials must use the enlarged premium presentation');
    assert(materialAnimation.willChange.includes('transform'), 'educational materials must use compositor-friendly motion');
    const startedAt = Date.now();
    await welcome.waitFor({ state: 'hidden', timeout: 7000 });
    const elapsed = Date.now() - startedAt;
    assert(elapsed >= 5300 && elapsed <= 6800, `welcome must auto-close at about 6 seconds (received ${elapsed}ms)`);
    await page.locator('.lm-app-shell').waitFor({ state: 'visible' });
    for (const shortcut of ['Meta+s', 'Control+s']) {
      await page.keyboard.press(shortcut);
      assert(!(await page.locator('.lm-desktop-app-rail').isVisible().catch(() => false)), `${shortcut} must hide the app rail`);
      assert(!(await page.locator('.lm-tabbar').isVisible().catch(() => false)), `${shortcut} must hide the header`);
      await page.keyboard.press(shortcut);
      assert(await page.locator('.lm-desktop-app-rail').isVisible(), `${shortcut} must restore the app rail`);
      assert(await page.locator('.lm-tabbar').isVisible(), `${shortcut} must restore the header`);
    }
    await assertWorkspaceMotion(page, reducedMotion);
    pass(name, 'welcome auto-closes, chrome shortcuts work, and compact corner branding preserves view navigation');
  } catch (error) {
    fail(name, error);
  } finally {
    await context.close();
  }
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  try {
    await runCase(browser, { name: 'standard motion welcome', reducedMotion: 'no-preference' });
    await runCase(browser, { name: 'reduced motion welcome', reducedMotion: 'reduce' });
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({ baseUrl, results }, null, 2));
  if (results.some(({ status }) => status === 'FAIL')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    console.error(JSON.stringify({ status: 'FAIL', error: error.message }, null, 2));
    process.exitCode = 1;
  });
}
