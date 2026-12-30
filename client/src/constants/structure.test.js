import test from 'node:test';
import assert from 'node:assert/strict';
import { SUBJECTS } from './structure.js';

test('defines the four dashboard subjects with unique ids and labels', () => {
  const dashboardSubjects = SUBJECTS.filter(({ id }) => ['mathematik', 'informatik', 'spanisch', 'sport'].includes(id));

  assert.deepEqual(dashboardSubjects.map(({ id }) => id), ['mathematik', 'spanisch', 'informatik', 'sport']);
  assert.deepEqual(dashboardSubjects.map(({ name }) => name), ['Mathematik', 'Spanisch', 'Informatik', 'Sport']);
  assert.equal(new Set(SUBJECTS.map(({ id }) => id)).size, SUBJECTS.length);
});
