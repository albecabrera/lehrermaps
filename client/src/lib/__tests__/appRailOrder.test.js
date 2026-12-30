import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileRailOrder, moveRailItem } from '../appRailOrder.js';

test('dragging custom apps above and below built-in apps preserves all items', () => {
  const order = ['one', 'custom:demo', 'two'];
  assert.deepEqual(moveRailItem(order, 'custom:demo', 'one', 'before'), ['custom:demo', 'one', 'two']);
  assert.deepEqual(moveRailItem(order, 'custom:demo', 'two', 'after'), ['one', 'two', 'custom:demo']);
  assert.deepEqual(moveRailItem(order, 'one', 'custom:demo', 'after'), ['custom:demo', 'one', 'two']);
  assert.deepEqual(order, ['one', 'custom:demo', 'two']);
});
test('unknown items and dropping onto itself leave the order unchanged', () => {
  const order = ['a', 'b'];
  assert.equal(moveRailItem(order, 'a', 'a'), order);
  assert.equal(moveRailItem(order, 'missing', 'a'), order);
  assert.equal(moveRailItem(order, 'a', 'missing'), order);
});
test('saved mixed order survives reload, adds new apps and removes deleted ones', () => {
  assert.deepEqual(reconcileRailOrder(['b', 'custom:x', 'a', 'b', 'deleted'], ['a', 'b', 'custom:x', 'custom:new']), ['b', 'custom:x', 'a', 'custom:new']);
  assert.deepEqual(reconcileRailOrder(null, ['a', 'custom:x']), ['a', 'custom:x']);
});
