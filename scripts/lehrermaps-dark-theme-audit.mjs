#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cssPath = path.join(root, 'client/src/index.css');
const themeContextPath = path.join(root, 'client/src/contexts/ThemeContext.jsx');
const firstPaintPath = path.join(root, 'client/index.html');

const MIDNIGHT_DARK_TOKENS = {
  '--c-bg': '#090d16',
  '--c-bg-secondary': '#0e1420',
  '--c-surface': '#121928',
  '--c-surface-2': '#192234',
  '--c-surface-elevated': '#202b40',
  '--c-input-bg': '#0b101a',
  '--c-border': 'rgba(178,202,240,.17)',
  '--c-text': '#f4f7fc',
  '--c-text-2': '#c4d0e2',
  '--c-text-3': '#a3b3c9',
  '--c-hover': '#26334b',
  '--c-active': '#203a5f',
  '--c-danger': '#ff7a7a',
  '--c-success': '#5fe08f',
  '--c-warning': '#ffd06b',
  '--c-glass-border': 'rgba(178,202,240,.15)',
  '--lm-liquid-highlight': 'none',
  '--c-accent': '#7ab2ff',
  '--c-glass-bg': 'rgba(16,22,36,.92)',
  '--c-glass-shadow': '0 10px 30px rgba(2,5,12,.44), inset 0 1px 0 rgba(214,228,255,.055)',
  '--radius-lg': '18px',
  '--radius-md': '12px',
};

const LIGHT_REFERENCE_TOKENS = {
  '--c-bg': '#eef3f6',
  '--c-surface': '#ffffff',
  '--c-surface-2': '#f4f8fa',
  '--c-text': '#13283d',
  '--c-text-2': '#52677b',
  '--c-text-3': '#718397',
  '--c-turquoise': '#514bb6',
  '--c-orange': '#e87824',
};

const LEGACY_DARK_HEX_VALUES = [
  '#071827', '#10263a', '#162f45', '#061724', '#0c2639', '#12354b', '#082033',
];

function ruleBlocks(source, selector) {
  const blocks = [];
  let cursor = 0;
  while (cursor < source.length) {
    const start = source.indexOf(selector, cursor);
    if (start === -1) break;
    const open = source.indexOf('{', start + selector.length);
    if (open === -1) break;

    let depth = 1;
    let end = open + 1;
    while (end < source.length && depth > 0) {
      if (source[end] === '{') depth += 1;
      if (source[end] === '}') depth -= 1;
      end += 1;
    }
    blocks.push(source.slice(open + 1, end - 1));
    cursor = end;
  }
  return blocks;
}

function declarations(blocks) {
  const result = new Map();
  for (const block of blocks) {
    for (const [, , name, value] of block.matchAll(/(^|[;\n])\s*(--[\w-]+)\s*:\s*([^;}]*)/gm)) {
      result.set(name, value.trim().toLowerCase());
    }
  }
  return result;
}

function expectTokens(tokens, expected, themeName) {
  for (const [name, value] of Object.entries(expected)) {
    assert.equal(tokens.get(name), value.toLowerCase(), `${themeName} ${name} must be ${value}`);
  }
}

function contrastRatio(foreground, background) {
  const luminance = (hex) => {
    const channels = hex.slice(1).match(/../g).map((value) => parseInt(value, 16) / 255);
    const linear = channels.map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  };
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

async function run() {
  const [css, themeContext, firstPaint] = await Promise.all([
    fs.readFile(cssPath, 'utf8'),
    fs.readFile(themeContextPath, 'utf8'),
    fs.readFile(firstPaintPath, 'utf8'),
  ]);

  const rootBlocks = ruleBlocks(css, ':root');
  assert.ok(rootBlocks.length > 0, 'the light :root token block must exist');
  expectTokens(declarations([rootBlocks[0]]), LIGHT_REFERENCE_TOKENS, 'light theme');

  const darkBlocks = [...css.matchAll(/^\[data-theme="dark"\]\s*\{([^}]+)\}/gm)].map((match) => match[1]);
  const darkTokenBlocks = css.match(/^\[data-theme="dark"\]\s*\{/gm) || [];
  assert.equal(darkTokenBlocks.length, 1, 'Midnight Glass dark tokens must have one central definition');
  assert.ok(darkBlocks.length > 0, 'the dark theme token block must exist');
  expectTokens(declarations(darkBlocks), MIDNIGHT_DARK_TOKENS, 'dark theme');

  const darkTokens = declarations(darkBlocks);
  for (const foreground of ['--c-text', '--c-text-2', '--c-text-3', '--c-accent', '--c-danger', '--c-success', '--c-warning']) {
    for (const background of ['--c-bg', '--c-surface', '--c-surface-2', '--c-surface-elevated', '--c-hover', '--c-active']) {
      assert.ok(contrastRatio(darkTokens.get(foreground), darkTokens.get(background)) >= 4.5,
        `${foreground} must meet normal-text contrast on ${background}`);
    }
  }
  assert.ok(contrastRatio(darkTokens.get('--c-bg'), darkTokens.get('--c-accent')) >= 4.5,
    'primary actions must have readable dark text on blue');
  assert.equal(darkTokens.get('--c-action-text'), 'var(--c-bg)', 'primary action text must use the contrasting background token');
  assert.equal(darkTokens.get('--c-action-bg'), 'var(--c-accent)', 'primary actions must use the accent token');

  const darkSource = darkBlocks.join('\n').toLowerCase();
  assert.doesNotMatch(darkSource, /#(?:000|000000)\b/i, 'dark theme blocks must not use pure black');
  for (const legacyValue of LEGACY_DARK_HEX_VALUES) {
    assert.ok(!darkSource.includes(legacyValue), `dark theme blocks must not retain legacy ${legacyValue}`);
  }

  assert.match(themeContext, /useState\(readInitialTheme\)/, 'theme state must use the saved-theme initializer');
  assert.match(themeContext, /for\s*\(const key of \['lm_theme',\s*'lm_welcome_theme'\]\)/, 'theme initializer must support current and legacy preferences');
  assert.match(themeContext, /localStorage\.getItem\(key\)/, 'theme initializer must read a saved preference');
  assert.match(themeContext, /return\s+!window\.matchMedia\(COLOR_SCHEME_QUERY\)\.matches/, 'theme initializer must fall back to the system color scheme');
  assert.match(themeContext, /document\.documentElement\.setAttribute\('data-theme',\s*isDark\s*\?\s*'dark'\s*:\s*'light'\)/, 'theme state must update data-theme');
  assert.match(themeContext, /const theme\s*=\s*isDark\s*\?\s*'dark'\s*:\s*'light'/, 'theme state must resolve the selected value');
  assert.match(themeContext, /localStorage\.setItem\('lm_theme',\s*theme\)/, 'theme state must persist the selected theme');
  assert.match(themeContext, /localStorage\.setItem\('lm_welcome_theme',\s*theme\)/, 'theme state must keep the legacy preference in sync');
  assert.match(themeContext, /toggle:\s*\(\)\s*=>\s*setIsDark\(\(d\)\s*=>\s*!d\)/, 'theme toggle must update state without navigation');
  assert.doesNotMatch(themeContext, /(?:window\.)?location\.reload\s*\(/, 'theme toggle must not reload the page');
  assert.match(themeContext, /isDark\s*\?\s*'#090D16'\s*:\s*'#EEF3F6'/, 'dark browser chrome must use the Midnight Glass background without changing light mode');
  assert.match(firstPaint, /style\.background=dark\?'#090D16':'#EEF3F6'/, 'first paint must match the dark background without changing light mode');
  assert.match(firstPaint, /tc\.setAttribute\('content',dark\?'#090D16':'#EEF3F6'\)/, 'first-paint browser chrome must match the dark background');
  assert.match(css, /\[data-theme="dark"\] body\s*\{[^}]*rgba\(93, 89, 195, \.1\)[^}]*rgba\(33, 160, 174, \.06\)/s, 'body gradients must stay subdued on near-black glass');
  assert.match(css, /\[data-theme="dark"\] :is\(\.lm-app-shell, \.lm-today-view\)\s*\{[^}]*rgba\(96,140,250,\.075\)/s, 'workspace glow must not brighten the dark canvas');
  assert.match(css, /\[data-theme="dark"\]\s+\.lm-app-rail-icon\s*\{[^}]*filter:\s*saturate\(\.78\)\s+brightness\(\.88\)\s+contrast\(\.96\)/s, 'app logos must be subdued in dark mode without changing their light-mode appearance');
  assert.match(themeContext, /SMARTBOARD_STORAGE_KEY\s*=\s*'lm_smartboard_mode'/, 'smartboard preference must use the stable storage key');
  assert.match(themeContext, /SMARTBOARD_MEDIA_QUERY\s*=\s*'\(any-pointer: coarse\)'/, 'automatic smartboard mode must follow coarse-pointer media');
  assert.match(themeContext, /addEventListener\?\.\('change',\s*update\)/, 'automatic smartboard mode must react to media changes');
  assert.match(themeContext, /setAttribute\('data-smartboard',\s*'true'\)/, 'active smartboard mode must be projected onto the document');
  assert.match(themeContext, /localStorage\.setItem\(SMARTBOARD_STORAGE_KEY,\s*smartboardMode\)/, 'smartboard mode must persist');

  assert.match(css, /\[data-smartboard="true"\]\s*\{[^}]*--touch-target:\s*56px/s, 'smartboard mode must expose a 56px target token');
  assert.match(css, /\[data-smartboard="true"\][^{]*:is\([^}]*min-height:\s*56px\s*!important/s, 'smartboard controls must enforce 56px touch targets');

  for (const selector of [
    '.lm-tabbar',
    '.lm-sidebar',
    '.lm-modal-surface',
    '.lm-editorial-card',
    '.lm-schedule-grid-wrap',
    '.lm-classroom-timer',
  ]) {
    assert.match(css, new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^{}]*\\{[^}]*var\\(--c-(?:surface|surface-elevated|glass-bg|bg)`), `${selector} must consume central surface tokens`);
  }

  assert.match(css, /@supports\s*\(backdrop-filter: blur\(1px\)\)/, 'glass must be progressive enhancement');
  assert.match(css, /@media\s*\(prefers-reduced-transparency: reduce\)/, 'reduced transparency must have an opaque fallback');
  assert.match(css, /\[data-smartboard="true"\]\s*\{[^}]*--c-glass-bg:\s*var\(--c-surface\)/s, 'smartboard must replace glass with a solid surface');
  assert.match(css, /\.lm-mobile-bottom-nav[^{}]*\{[^}]*var\(--c-/s, 'mobile navigation must consume semantic tokens');

  console.log(JSON.stringify({
    status: 'PASS',
    checks: [
      'light reference tokens',
      'Midnight Glass dark tokens',
      'normal-text and primary-action contrast',
      'legacy black token guard',
      'theme toggle persistence without reload',
      'matching first-paint and browser chrome colors',
      'subdued near-black canvas gradients',
      'key dark-mode surfaces consume tokens',
      'smartboard auto/manual persistence contract',
      'smartboard 56px target contract',
      'progressive glass, reduced transparency and opaque smartboard',
      'semantic mobile navigation',
    ],
  }));
}

run().catch((error) => {
  console.error(`Dark-theme audit failed: ${error.message}`);
  process.exitCode = 1;
});
