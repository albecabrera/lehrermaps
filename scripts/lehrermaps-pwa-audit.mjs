#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const baseUrl = (process.env.LEHRERMAPS_URL || 'http://localhost:8090').replace(/\/$/, '');
const dist = path.resolve(new URL('../client/dist/', import.meta.url).pathname);
const results = [];

const pass = (name, detail = '') => results.push({ name, status: 'PASS', detail });
const fail = (name, detail) => results.push({ name, status: 'FAIL', detail });
const warn = (name, detail) => results.push({ name, status: 'WARN', detail });

async function get(url) {
  return fetch(`${baseUrl}${url}`, { redirect: 'manual', headers: { Accept: url.endsWith('.json') || url.startsWith('/api/') ? 'application/json' : '*/*' } });
}

function requireContentType(response, pattern, resource) {
  const type = response.headers.get('content-type') || '';
  if (!pattern.test(type)) throw new Error(`${resource}: Content-Type=${type || '(missing)'} (possible SPA fallback)`);
}

async function check(name, callback) {
  try {
    await callback();
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error));
  }
}

await check('base URL', async () => {
  const response = await get('/');
  if (!response.ok && response.status !== 304) throw new Error(`HTTP ${response.status}`);
  if (new URL(baseUrl).protocol !== 'https:') {
    warn('HTTPS', 'The audit URL is not HTTPS; service workers require a secure context in production.');
  }
  pass('base URL', `HTTP ${response.status}`);
});

await check('manifest', async () => {
  const response = await get('/manifest.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  requireContentType(response, /application\/(manifest\+json|json)/i, '/manifest.json');
  const deployedManifest = await response.text();
  const builtManifest = await fs.readFile(path.join(dist, 'manifest.json'), 'utf8');
  if (deployedManifest !== builtManifest) throw new Error('deployed manifest differs from client/dist/manifest.json');
  const manifest = JSON.parse(deployedManifest);
  for (const field of ['name', 'short_name', 'start_url', 'scope', 'display', 'icons']) {
    if (manifest[field] === undefined) throw new Error(`missing ${field}`);
  }
  if (manifest.display !== 'standalone') throw new Error(`display=${manifest.display}`);
  for (const icon of manifest.icons) {
    const iconResponse = await get(icon.src);
    if (!iconResponse.ok) throw new Error(`${icon.src} -> HTTP ${iconResponse.status}`);
    requireContentType(iconResponse, /^image\//i, icon.src);
  }
  pass('manifest', `${manifest.icons.length} icons`);
});

await check('LehrerMaps app icons', async () => {
  const pageResponse = await get('/index.html');
  if (!pageResponse.ok) throw new Error(`index.html -> HTTP ${pageResponse.status}`);
  const html = await pageResponse.text();
  for (const expected of [
    'href="/assets/icons/LehrerMaps_logo-16.png"',
    'href="/assets/icons/LehrerMaps_logo-32.png"',
    'rel="apple-touch-icon-precomposed"',
  ]) {
    if (!html.includes(expected)) throw new Error(`missing ${expected}`);
  }
  const appleTouchIcon = html.match(/<link\b(?=[^>]*\brel="apple-touch-icon")(?:[^>]*\bhref="([^"]+)")[^>]*>/i)?.[1];
  if (!appleTouchIcon) throw new Error('missing Apple touch icon link');
  if (new URL(appleTouchIcon, baseUrl).pathname !== '/assets/icons/LehrerMaps_logo-apple-touch-icon.png') {
    throw new Error(`unexpected Apple touch icon path: ${appleTouchIcon}`);
  }
  for (const icon of ['/favicon.ico', '/apple-touch-icon.png', '/apple-touch-icon-180x180.png', '/assets/icons/LehrerMaps_logo-16.png', '/assets/icons/LehrerMaps_logo-32.png', appleTouchIcon]) {
    const iconResponse = await get(icon);
    if (!iconResponse.ok) throw new Error(`${icon} -> HTTP ${iconResponse.status}`);
    requireContentType(iconResponse, /^image\//i, icon);
  }
  pass('LehrerMaps app icons', 'browser, iOS and PWA icon links');
});

await check('service worker', async () => {
  const response = await get('/service-worker.js');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  requireContentType(response, /javascript|ecmascript/i, '/service-worker.js');
  const source = await response.text();
  const builtSource = await fs.readFile(path.join(dist, 'service-worker.js'), 'utf8');
  if (source !== builtSource) throw new Error('deployed service worker differs from client/dist/service-worker.js');
  for (const marker of ["addEventListener('install'", "addEventListener('activate'", "addEventListener('fetch'"]) {
    if (!source.includes(marker)) throw new Error(`missing ${marker}`);
  }
  pass('service worker', 'install/activate/fetch handlers present');
});

await check('service worker pre-cache', async () => {
  const source = await fs.readFile(new URL('../client/public/service-worker.js', import.meta.url), 'utf8');
  const shellSource = source.match(/const APP_SHELL = \[([\s\S]*?)\];/)?.[1];
  if (!shellSource) throw new Error('missing APP_SHELL');
  const cachedPaths = new Set(Array.from(shellSource.matchAll(/'([^']+)'/g), ([, value]) => value));
  const legacyIcon = [...cachedPaths].find((value) => /^\/assets\/icons\/lehrermaps-(?:favicon|icon|apple-touch-icon|v2-|v3-)/.test(value));
  if (legacyIcon) throw new Error(`legacy icon alias remains in pre-cache: ${legacyIcon}`);

  const manifest = JSON.parse(await fs.readFile(new URL('../client/public/manifest.json', import.meta.url), 'utf8'));
  const html = await fs.readFile(new URL('../client/index.html', import.meta.url), 'utf8');
  const activeIcons = new Set([
    ...manifest.icons.map(({ src }) => src),
    ...Array.from(html.matchAll(/<link\b[^>]*href="(\/assets\/icons\/[^\"]+)"/g), ([, href]) => href),
  ]);
  for (const icon of activeIcons) {
    if (!cachedPaths.has(icon)) throw new Error(`active icon missing from pre-cache: ${icon}`);
  }
  pass('service worker pre-cache', `${activeIcons.size} active icons, no legacy aliases`);
});

await check('cache headers', async () => {
  for (const resource of ['/index.html', '/manifest.json', '/service-worker.js']) {
    const response = await get(resource);
    const cacheControl = response.headers.get('cache-control') || '';
    if (!/no-cache|no-store|must-revalidate/i.test(cacheControl)) {
      throw new Error(`${resource}: Cache-Control=${cacheControl || '(missing)'}`);
    }
  }
  pass('cache headers', 'index, manifest and service worker are revalidated');
});

await check('API health', async () => {
  const response = await get('/api/health');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  requireContentType(response, /application\/json/i, '/api/health');
  const body = await response.json();
  if (body.ok !== true) throw new Error('health response is not ok=true');
  pass('API health');
});

await check('production dist integrity', async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(dist, 'manifest.json'), 'utf8'));
  for (const icon of manifest.icons) {
    const emittedPath = icon.src.replace(/^\//, '');
    await fs.access(path.join(dist, emittedPath));
  }
  const index = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
  for (const asset of index.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)) {
    const emittedPath = new URL(asset[1], baseUrl).pathname.replace(/^\//, '');
    await fs.access(path.join(dist, emittedPath));
  }
  pass('production dist integrity');
});

console.log(JSON.stringify({ baseUrl, results }, null, 2));
if (results.some(({ status }) => status === 'FAIL')) process.exitCode = 1;
