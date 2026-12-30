import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProduct, searchUrl } from '../../routes/nutrition.js';

test('normalizes per-100 nutrient values and preserves missing values', () => {
  assert.deepEqual(normalizeProduct({
    code: '123', product_name: 'Haferdrink', brands: 'Beispiel',
    nutriments: { 'energy-kj_100g': 188, fat_100g: 2, proteins_100g: 1 },
  }), {
    code: '123', name: 'Haferdrink', brand: 'Beispiel', quantity: '',
    kcal: 45, fat: 2, carbs: null, protein: 1, source: 'Open Food Facts',
  });
  assert.equal(normalizeProduct({ code: '123' }), null);
});

test('uses explicit German country filter and bounded fields', () => {
  const url = searchUrl('Hafer Milch', 2);
  assert.equal(url.hostname, 'world.openfoodfacts.org');
  assert.equal(url.searchParams.get('search_terms'), 'Hafer Milch');
  assert.equal(url.searchParams.get('tagtype_0'), 'countries');
  assert.equal(url.searchParams.get('tag_0'), 'germany');
  assert.equal(url.searchParams.get('page_size'), '20');
  assert.equal(url.searchParams.get('page'), '2');
  assert.ok(url.searchParams.get('fields').includes('nutriments'));
});
