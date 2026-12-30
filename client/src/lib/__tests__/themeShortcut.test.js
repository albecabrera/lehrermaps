import test from 'node:test';
import assert from 'node:assert/strict';
import { isEditingTarget, isThemeToggleShortcut } from '../themeShortcut.js';

test('recognizes Cmd/Ctrl+Shift+L without Alt or IME composition', () => {
  assert.equal(isThemeToggleShortcut({ key: 'L', metaKey: true, shiftKey: true }), true);
  assert.equal(isThemeToggleShortcut({ key: 'l', ctrlKey: true, shiftKey: true }), true);
  assert.equal(isThemeToggleShortcut({ key: 'l', metaKey: true, shiftKey: true, altKey: true }), false);
  assert.equal(isThemeToggleShortcut({ key: 'l', metaKey: true, shiftKey: false }), false);
  assert.equal(isThemeToggleShortcut({ key: 'l', metaKey: true, shiftKey: true, isComposing: true }), false);
  assert.equal(isThemeToggleShortcut({ key: 'k', metaKey: true, shiftKey: true }), false);
});

test('identifies editable and contenteditable targets', () => {
  assert.equal(isEditingTarget({ isContentEditable: true }), true);
  assert.equal(isEditingTarget({ closest: (selector) => selector.includes('input') ? {} : null }), true);
  assert.equal(isEditingTarget({ closest: () => null }), false);
  assert.equal(isEditingTarget(null), false);
});
