import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfflineSnapshotHandler } from '../../routes/offlineSnapshot.js';

async function request(handler, user) {
  const response = {
    headers: {}, statusCode: 200, body: null,
    set(key, value) { this.headers[key] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({ user }, response);
  return response;
}

test('offline snapshot is an authenticated allowlist and marks complete only after every query', async () => {
  const calls = [];
  const db = { execute: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT data FROM schedule')) return [[{ data: '{"monday":"lesson"}' }]];
    if (sql.startsWith('SELECT tasks_json')) return [[{ tasks_json: '[{"text":"Synthetic pupil","done":false}]' }]];
    if (sql.startsWith('SELECT note_date')) return [[{ note_date: '2026-10-12', content: 'Synthetic note' }]];
    if (sql.startsWith('SELECT items_json')) return [[{ items_json: '[]' }]];
    if (sql.startsWith('SELECT board_json')) return [[{ board_json: '{"cards":[],"connections":[]}' }]];
    if (sql.startsWith('SELECT * FROM reflection_boards')) return [[]];
    throw new Error(`Unexpected query: ${sql}`);
  } };
  const response = await request(createOfflineSnapshotHandler(db), { role: 'lehrer', user_id: 7 });
  assert.equal(response.statusCode, 200);
  assert.match(response.headers['Cache-Control'], /no-store/);
  const snapshot = response.body;
  assert.equal(snapshot.complete, true);
  assert.equal(snapshot.teacherId, 7);
  assert.deepEqual(snapshot.data.schedule, { monday: 'lesson' });
  assert.deepEqual(snapshot.excluded, ['folders', 'files', 'links', 'exams', 'contacts', 'teacher-hub', 'quick-access-file-content', 'backups', 'ai', 'live-display']);
  assert.equal(calls.length, 6);
  assert.ok(calls.every(({ params, sql }) => params[0] === 7 && /user_id = \?/.test(sql)));
  assert.ok(calls.every(({ sql }) => !/folders|files|links|exams|hub_contacts|hub_documents|hub_vault|user_backups/i.test(sql)));
});

test('snapshot rejects missing teacher identity and never returns a partial snapshot', async () => {
  const queries = { execute: async () => { throw new Error('database unavailable'); } };
  assert.equal((await request(createOfflineSnapshotHandler(queries), { role: 'lehrer' })).statusCode, 403);

  let count = 0;
  const response = await request(createOfflineSnapshotHandler({ execute: async () => { count += 1; if (count === 3) throw new Error('partial read'); return [[]]; } }), { user_id: 7 });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: 'Offline snapshot is temporarily unavailable' });
});
