import test from 'node:test';
import assert from 'node:assert/strict';
import * as shortcuts from '../keyboardShortcuts.js';
import { DEFAULT_SHORTCUTS, readSettings, shortcutFor } from '../presentify.js';

const appDefaults = () => Object.fromEntries(shortcuts.APP_BINDINGS.map(({ id, chord }) => [id, chord]));
const storage = () => {
  const data = new Map();
  let writes = 0;
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { writes++; data.set(key, value); }, get writes() { return writes; } };
};
const snapshot = (store) => [store.getItem('lm_shortcuts_v1:a'), store.getItem('lm_presentify_v1:a'), store.writes];

test('Option alpha capture and dispatch agree without changing Presentify layout-aware punctuation', () => {
  const event = { key: '†', code: 'KeyT', metaKey: true, altKey: true };
  assert.equal(shortcuts.appShortcutAction(event, appDefaults()), 'sidebar');
  assert.equal(shortcuts.appShortcutFor(event, true), 'Alt+Mod+t');
  assert.equal(shortcuts.appShortcutFor(event), 'Alt+Meta+t');
  assert.equal(shortcuts.appShortcutAction({ ...event, metaKey: false, ctrlKey: true }, appDefaults()), null);
  const bindings = { ...appDefaults(), sidebar: 'Mod+Shift+u' };
  for (const modifier of ['ctrlKey', 'metaKey']) assert.equal(shortcuts.appShortcutAction({ key: 'U', shiftKey: true, [modifier]: true }, bindings), 'sidebar');
  assert.equal(shortcuts.appShortcutFor({ key: '¥', code: 'KeyY', altKey: true, ctrlKey: true }), 'Ctrl+Alt+y');
  assert.equal(shortcuts.appShortcutAction({ key: '¥', code: 'KeyY', altKey: true, ctrlKey: true }, { ...bindings, terminal: 'Ctrl+Alt+y' }), 'terminal');
  assert.equal(shortcutFor({ key: '/', code: 'Digit7', ctrlKey: true, shiftKey: true }), 'Ctrl+/');
  assert.equal(shortcutFor(event), 'Alt+Meta+†', 'Presentify still uses produced characters');
  const store = storage();
  const chord = shortcuts.appShortcutFor({ key: '¥', code: 'KeyY', altKey: true, metaKey: true }, true);
  assert.equal(shortcuts.saveShortcut(store, 'a', 'app:terminal', chord).error, '');
  for (const modifier of ['ctrlKey', 'metaKey']) {
    assert.equal(shortcuts.appShortcutAction({ key: '¥', code: 'KeyY', altKey: true, [modifier]: true }, shortcuts.readAppBindings(store, 'a')), 'terminal');
  }
});

test('direct known Option-T aliases cannot bypass duplicate validation or write either store', () => {
  const store = storage();
  assert.equal(shortcuts.saveShortcut(store, 'a', 'app:theme', 'Mod+Shift+y').error, '');
  const before = snapshot(store);
  for (const chord of ['Alt+Meta+†', 'Alt+Mod+†', 'Alt+Meta+t']) {
    assert.match(shortcuts.saveShortcut(store, 'a', 'app:terminal', chord).error, /Seitenleisten/);
    assert.deepEqual(snapshot(store), before);
  }
});

test('atomic Presentify reset rejects a global collision without writes; success preserves other settings', () => {
  const store = storage();
  store.setItem('lm_presentify_v1:a', JSON.stringify({ width: 7, grid: true, shortcuts: { ...DEFAULT_SHORTCUTS, bare: 'Ctrl+Alt+y' } }));
  assert.equal(shortcuts.saveShortcut(store, 'a', 'app:terminal', 'Ctrl+Alt+a').error, '');
  const before = snapshot(store);
  assert.equal(typeof shortcuts.resetPresentifyShortcuts, 'function');
  assert.match(shortcuts.resetPresentifyShortcuts(store, 'a').error, /Terminal/);
  assert.deepEqual(snapshot(store), before);
  assert.equal(shortcuts.saveShortcut(store, 'a', 'app:terminal', 'Mod+j').error, '');
  const appBefore = store.getItem('lm_shortcuts_v1:a');
  const settingsBefore = readSettings(store, 'lm_presentify_v1:a');
  assert.equal(shortcuts.resetPresentifyShortcuts(store, 'a').error, '');
  assert.deepEqual(readSettings(store, 'lm_presentify_v1:a'), { ...settingsBefore, shortcuts: { ...DEFAULT_SHORTCUTS } });
  assert.equal(store.getItem('lm_shortcuts_v1:a'), appBefore);
  assert.equal(readSettings(store, 'lm_presentify_v1:a').shortcuts.spotlight, 'Ctrl+l', 'legacy reserved defaults remain intentional');
});
