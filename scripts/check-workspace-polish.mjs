import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const { chromium } = createRequire(new URL('../client/package.json', import.meta.url))('playwright');
const browser = await chromium.launch();
try {
  for (const theme of ['light', 'dark']) {
    for (const reducedMotion of ['reduce', 'no-preference']) {
      const page = await browser.newPage({ reducedMotion });
      await page.setContent(`<html data-theme="${theme}"><body>
        <button class="lm-workspace-nav-item is-active">Heute</button>
        <main class="lm-today-view"><section class="lm-editorial-card">
          <button class="lm-button-primary">Neu</button>
        </section></main>
        <nav class="lm-mobile-bottom-nav"><button class="is-active">Heute</button></nav>
      </body></html>`);
      await page.addStyleTag({ path: resolve(process.argv[2] || 'client/src/index.css') });
      const style = (selector, property) => page.locator(selector).evaluate(
        (el, key) => getComputedStyle(el)[key], property);
      const reduced = reducedMotion === 'reduce';
      assert.equal(await style('main', 'animationName'), reduced ? 'none' : 'lm-esg-view-enter');
      if (!reduced) assert.equal(await style('main', 'animationFillMode'), 'backwards');
      await page.keyboard.press('Tab');
      assert.equal(await style('.lm-workspace-nav-item', 'outlineStyle'), 'solid');
      await page.keyboard.press('Tab');
      assert.equal(await style('section', 'transitionDuration') === '0s', reduced);
      await page.waitForFunction(() =>
        /0px 0px 0px 2px/.test(getComputedStyle(document.querySelector('section')).boxShadow));
      assert.match(await style('section', 'boxShadow'), /0px 0px 0px 2px/);
      await page.keyboard.down('Space');
      try {
        await page.waitForFunction(expected =>
          getComputedStyle(document.querySelector('.lm-button-primary')).scale === expected,
        reduced ? 'none' : '0.98');
        assert.equal(await style('.lm-button-primary', 'scale'), reduced ? 'none' : '0.98');
        assert.match(await style('.lm-button-primary', 'boxShadow'), /inset/);
      } finally {
        await page.keyboard.up('Space');
      }
      await page.setViewportSize({ width: 390, height: 844 });
      assert.match(await style('nav button', 'boxShadow'), /inset/);
      await page.close();
      console.log('PASS', theme, reducedMotion);
    }
  }
} finally {
  await browser.close();
}
