import test from 'node:test';
import assert from 'node:assert/strict';
import { hashForView, isWidgetDestination, parseAppHash } from '../deepLinks.js';

test('maps only supported semantic hashes to rendered views', () => {
  assert.deepEqual(parseAppHash('#today'), { hash: '#today', view: 'today', focusId: null });
  assert.deepEqual(parseAppHash('#schedule'), { hash: '#schedule', view: 'schedule', focusId: null });
  assert.deepEqual(parseAppHash('#appointments'), { hash: '#appointments', view: 'appointments', focusId: null });
  assert.deepEqual(parseAppHash('#reflection'), { hash: '#reflection', view: 'reflection', focusId: null });
  assert.deepEqual(parseAppHash('#quick-access'), { hash: '#today', view: 'today', focusId: null });
  assert.deepEqual(parseAppHash('#tasks'), { hash: '#tasks', view: 'today', focusId: 'tasks' });
  assert.deepEqual(parseAppHash('#tasks-new'), { hash: '#tasks-new', view: 'today', focusId: 'new-task' });
});

test('ignores paths, query strings, tokens, fragments with parameters, and unknown anchors', () => {
  for (const value of ['', '/', '/schedule', '?view=schedule', '#schedule?token=secret', '#main-content', '#unknown']) {
    assert.equal(parseAppHash(value), null);
  }
});

test('returns canonical hashes only for public app views', () => {
  assert.equal(hashForView('today'), '#today');
  assert.equal(hashForView('schedule'), '#schedule');
  assert.equal(hashForView('appointments'), '#appointments');
  assert.equal(hashForView('reflection'), '#reflection');
  assert.equal(hashForView('quick-access'), '');
  assert.equal(hashForView('subjects'), '');
  assert.equal(hashForView('klausurplan'), '');
});

test('recognizes only widget destinations for the welcome-screen bypass', () => {
  for (const hash of ['#schedule', '#appointments', '#tasks', '#tasks-new']) {
    assert.equal(isWidgetDestination(hash), true);
  }
  for (const hash of ['', '#today', '#reflection', '#schedule?token=secret', '#unknown']) {
    assert.equal(isWidgetDestination(hash), false);
  }
});
