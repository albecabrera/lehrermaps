import test from 'node:test';
import assert from 'node:assert/strict';
import { scaled, todayKey, totalsFor, validAmount } from '../../../public/nutrition/model.js';

test('scales nutrient values without converting missing data to zero', () => {
  assert.equal(scaled(200, 75), 150);
  assert.equal(scaled(null, 75), null);
  assert.equal(scaled(undefined, 75), null);
});

test('totals flag incomplete products', () => {
  const result = totalsFor([
    { amount: 50, product: { kcal: 200, fat: 10, carbs: 20, protein: 5 } },
    { amount: 100, product: { kcal: null, fat: 0, carbs: 0, protein: 1 } },
  ]);
  assert.equal(result.total.kcal, 100);
  assert.equal(result.incomplete.kcal, true);
  assert.equal(result.total.protein, 3.5);
});

test('validates amounts and local date keys', () => {
  assert.equal(validAmount(0), null);
  assert.equal(validAmount(10001), null);
  assert.equal(validAmount('125.5'), 125.5);
  assert.equal(todayKey(new Date(2026, 0, 2)), '2026-01-02');
});
