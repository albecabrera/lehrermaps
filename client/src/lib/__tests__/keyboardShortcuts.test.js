import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SHORTCUTS } from '../presentify.js';
import { APP_BINDINGS, appShortcutAction, shortcutConflict, saveShortcut, readAppBindings } from '../keyboardShortcuts.js';

const event = (key, flags = {}) => ({ key, ...flags });
const defaults = () => Object.fromEntries(APP_BINDINGS.map(({ id, chord }) => [id, chord]));
const storage = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };

test('global defaults and customized bindings dispatch with Cmd and Ctrl', () => {
  const bindings = defaults();
  for (const [key, flags, action] of [['k', {}, 'help'], ['p', {}, 'presentify'], ['s', {}, 'chrome'], ['j', {}, 'terminal'], ['L', { shiftKey: true }, 'theme'], ['ArrowLeft', { ctrlKey: true, altKey: true }, 'headerPrevious'], ['ArrowRight', { ctrlKey: true, altKey: true }, 'headerNext'], ['t', { altKey: true }, 'sidebar']]) {
    assert.equal(appShortcutAction(event(key, { metaKey: true, ...flags }), bindings), action);
  }
  assert.equal(appShortcutAction(event('k', { ctrlKey: true }), bindings), 'help');
  assert.equal(appShortcutAction(event('k', { metaKey: true, shiftKey: true }), bindings), null);
  assert.equal(appShortcutAction(event('k', { metaKey: true, isComposing: true }), bindings), null);
  assert.equal(appShortcutAction(event('k', { metaKey: true, repeat: true }), bindings), null);
  bindings.presentify = 'Mod+Shift+y';
  assert.equal(appShortcutAction(event('p', { metaKey: true }), bindings), null);
  assert.equal(appShortcutAction(event('Y', { ctrlKey: true, shiftKey: true }), bindings), 'presentify');
});

test('conflicts warn about global aliases, Presentify, fixed and browser shortcuts', () => {
  const bindings = defaults();
  assert.match(shortcutConflict('app:terminal', 'Meta+p', bindings, DEFAULT_SHORTCUTS), /Presentify öffnen/);
  assert.match(shortcutConflict('app:terminal', 'Ctrl+p', bindings, DEFAULT_SHORTCUTS), /Presentify öffnen/);
  assert.match(shortcutConflict('presentify:pen', 'Meta+k', bindings, DEFAULT_SHORTCUTS), /Tastenkürzel/);
  assert.match(shortcutConflict('presentify:pen', 'l', bindings, DEFAULT_SHORTCUTS), /Linie/);
  assert.match(shortcutConflict('presentify:pen', 'Meta+Shift+g', bindings, DEFAULT_SHORTCUTS), /Gruppierung/);
  assert.match(shortcutConflict('app:terminal', 'Meta+q', bindings, DEFAULT_SHORTCUTS), /Browser|Betriebssystem/);
  assert.match(shortcutConflict('presentify:pen', 'Escape', bindings, DEFAULT_SHORTCUTS), /fest/);
  assert.match(shortcutConflict('app:terminal', 'f', bindings, DEFAULT_SHORTCUTS), /Modifikatortaste/);
  assert.equal(shortcutConflict('presentify:pen', 'f', bindings, DEFAULT_SHORTCUTS), '');
  assert.equal(shortcutConflict('app:help', 'Mod+k', bindings, DEFAULT_SHORTCUTS), '');
});

test('public save API rejects conflicts without changing either store; isolates accounts and preserves settings', () => {
  const store = storage();
  store.setItem('lm_presentify_v1:alice', JSON.stringify({ width: 8, shortcuts: { pen: 'x' } }));
  const before = store.getItem('lm_presentify_v1:alice');
  assert.match(saveShortcut(store, 'alice', 'app:help', 'Meta+p').error, /belegt/);
  assert.equal(store.getItem('lm_presentify_v1:alice'), before);
  assert.equal(store.getItem('lm_shortcuts_v1:alice'), null);
  assert.equal(saveShortcut(store, 'alice', 'app:presentify', 'Mod+Shift+y').error, '');
  assert.equal(readAppBindings(store, 'alice').presentify, 'Mod+Shift+y');
  assert.equal(readAppBindings(store, 'bob').presentify, 'Mod+p');
  assert.equal(saveShortcut(store, 'alice', 'presentify:pen', 'u').error, '');
  assert.equal(JSON.parse(store.getItem('lm_presentify_v1:alice')).width, 8);
  assert.equal(JSON.parse(store.getItem('lm_presentify_v1:alice')).shortcuts.pen, 'u');
  assert.equal(saveShortcut(store, 'alice', 'presentify:pen', '').error, '');
  assert.equal(JSON.parse(store.getItem('lm_presentify_v1:alice')).shortcuts.pen, '');
});

test('malformed and unavailable storage fails safely without claiming a save', () => {
  assert.equal(readAppBindings({ getItem: () => '{broken' }, 'a').help, 'Mod+k');
  const result = saveShortcut({ getItem: () => null, setItem: () => { throw Error('quota'); } }, 'a', 'app:help', 'Mod+Shift+y');
  assert.match(result.error, /gespeichert/);
  assert.match(saveShortcut(storage(), 'a', 'app:unknown', 'Mod+x').error, /Unbekannt/);
});
