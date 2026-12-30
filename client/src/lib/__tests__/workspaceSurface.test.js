import test from 'node:test';
import assert from 'node:assert/strict';
import { requestWorkspaceFullscreen, isWorkspaceFullscreen, clearWorkspaceFullscreen, presentationOwnsInput } from '../workspaceSurface.js';
function setup() {
  const classes = new Set(); const element = { classList: { add: (v) => classes.add(v), remove: (v) => classes.delete(v) } };
  const overlay = { dataset: { drawing: 'true' } };
  const shell = { requestFullscreen: () => { document.fullscreenElement = shell; return Promise.resolve(); } };
  globalThis.document = { fullscreenElement: null, getElementById: (id) => id === 'lm-workspace-shell' ? shell : id === 'lm-presentify-overlay' ? overlay : null };
  return { element, classes, shell, overlay };
}
test('native request keeps owner identity while fullscreening the common shell synchronously', async () => {
  const { element, classes, shell } = setup(); const pending = requestWorkspaceFullscreen(element);
  assert.equal(document.fullscreenElement, shell); assert.equal(isWorkspaceFullscreen(element), true); assert(classes.has('lm-workspace-fullscreen-owner')); await pending;
  document.fullscreenElement = null; clearWorkspaceFullscreen(); assert.equal(classes.size, 0); assert.equal(isWorkspaceFullscreen(element), false); assert.equal(isWorkspaceFullscreen(null), false);
});
test('unavailable or denied fullscreen restores owner classes for immersive fallback', async () => {
  const { element, classes, shell } = setup(); delete shell.requestFullscreen;
  await assert.rejects(requestWorkspaceFullscreen(element), /unavailable/); assert.equal(classes.size, 0);
  shell.requestFullscreen = () => Promise.reject(new Error('denied'));
  await assert.rejects(requestWorkspaceFullscreen(element), /denied/); assert.equal(classes.size, 0);
});
test('app keyboard handlers yield to drawing and toolbar but not editable controls or Cmd+S', () => {
  const { overlay } = setup();
  assert.equal(presentationOwnsInput({ key: 'a' }), true);
  assert.equal(presentationOwnsInput({ key: 's', metaKey: true }), false);
  assert.equal(presentationOwnsInput({ key: 'a', target: { closest: (selector) => selector.includes('input') ? {} : null } }), false);
  overlay.dataset.drawing = 'false'; assert.equal(presentationOwnsInput({ key: 'a' }), false);
  assert.equal(presentationOwnsInput({ key: 'a', target: { closest: () => ({}) } }), true);
  assert.equal(presentationOwnsInput({ key: 'a', defaultPrevented: true }), true);
});
