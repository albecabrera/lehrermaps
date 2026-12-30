import test from 'node:test';
import assert from 'node:assert/strict';
import { filterQuickAccessItems, filterQuickAccessPins } from '../quickAccessCatalog.js';

const items = [
  { title: 'UCS-Karteikarten 6d', category: 'ucs', school_class: '6d', school_year: '2026/27', description: '', tags: ['Login'], is_favorite: true },
  { title: 'Aufgangsgruppen', category: 'swimming', school_class: '', school_year: '6', description: 'Schwimmen', tags: ['Jahrgang 6'], is_favorite: false },
];

test('searches title, category, class, year, description and tags', () => {
  assert.equal(filterQuickAccessItems(items, '6d').length, 1);
  assert.equal(filterQuickAccessItems(items, 'UCS').length, 1);
  assert.equal(filterQuickAccessItems(items, 'Schwimmen').length, 1);
  assert.equal(filterQuickAccessItems(items, 'Jahrgang 6').length, 1);
});
test('combines search with category and favorites filters', () => {
  assert.equal(filterQuickAccessItems(items, '', 'favorites').length, 1);
  assert.equal(filterQuickAccessItems(items, '6', 'swimming').length, 1);
});
test('iPad filter and search return stations without exposing PIN values', () => {
  const pins = [{ id: 1, station_name: 'Station Jahrgang 6', school_year_group: '6', notes: 'Obergeschoss' }];
  assert.equal(filterQuickAccessPins(pins, 'iPad', 'ipad').length, 1);
  assert.equal(filterQuickAccessPins(pins, '6', 'all').length, 1);
  assert.equal(filterQuickAccessPins(pins, '', 'ucs').length, 0);
});
