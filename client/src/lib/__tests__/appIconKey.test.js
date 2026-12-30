import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { appIconKey } from '../appIconKey.js';
import { EXTERNAL_APP_RAIL_LAUNCHERS } from '../../constants/appLaunchers.js';

const custom = (name, url) => appIconKey({ id: 'custom:x', custom: true, name, url });

test('saved web apps resolve to their drawn icon by address', () => {
  assert.equal(custom('codi.link', 'https://codi.link/abc%7C'), 'codi');
  assert.equal(custom('kahoot', 'https://www.kahoot.it/'), 'kahoot-play');
  assert.equal(custom('WebGreenfoot', 'https://w9k.de/worlds/'), 'greenfoot');
  assert.equal(custom('WebBluJ', 'https://w9k.de/worlds/'), 'bluej');
  assert.equal(custom('BlueJ', 'https://w9k.de/worlds/'), 'bluej');
});
test('unknown, lookalike and broken addresses fall back to initials', () => {
  assert.equal(custom('Neu', 'https://example.com/'), null);
  assert.equal(custom('codi', 'https://not-codi.link/'), null);
  assert.equal(custom('x', 'https://constructor/'), null);
  assert.equal(custom('x', 'kein link'), null);
});
test('every built-in app and every resolved key has a drawing', async () => {
  const source = await readFile(new URL('../../components/AppIcons.jsx', import.meta.url), 'utf8');
  const keys = [...EXTERNAL_APP_RAIL_LAUNCHERS.map(appIconKey), 'codi', 'kahoot-play', 'inf-tools', 'xlogo', 'mathe-tafel', 'greenfoot', 'bluej'];
  for (const key of keys) assert.match(source, new RegExp(`^  '?${key}'?: \\{ tile:`, 'm'), key);
});
