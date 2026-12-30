import test from 'node:test';
import assert from 'node:assert/strict';
import { maskFromDrag, moveMask } from '../classroomMasks.js';

test('normalizes reverse drag and rejects accidental clicks', () => {
  assert.deepEqual(maskFromDrag({ x: 80, y: 90 }, { x: 20, y: 40 }, { w: 100, h: 100 }), { x: 20, y: 40, w: 60, h: 50 });
  assert.equal(maskFromDrag({ x: 1, y: 1 }, { x: 5, y: 5 }, { w: 100, h: 100 }), null);
});
test('keeps a dragged cover within the viewport', () => {
  assert.deepEqual(moveMask({ id: 'a', x: 10, y: 10, w: 30, h: 20 }, 100, -100, { w: 80, h: 60 }), { id: 'a', x: 50, y: 0, w: 30, h: 20 });
});
