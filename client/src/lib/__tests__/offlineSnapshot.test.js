import test from 'node:test';
import assert from 'node:assert/strict';
import { clearOfflineLocalCaches, clearOfflineSnapshot, getOfflineSnapshot, hasOfflineFallback, isCompleteOfflineSnapshot, isOfflineFallback, markOfflineFallback, markOfflineSnapshotCleared, markOfflineSnapshotSynced, offlineTodayDashboard, saveOfflineSnapshot } from '../offlineSnapshot.js';

test('offline API fallback marker distinguishes cached objects from live responses', () => {
  const cached = { items: [] };
  assert.equal(isOfflineFallback(cached), false);
  assert.equal(markOfflineFallback(cached), cached);
  assert.equal(isOfflineFallback(cached), true);
  assert.equal(isOfflineFallback({ ...cached }), false);
  assert.equal(isOfflineFallback(null), false);
});

test('global cached-fallback status clears only after a successful snapshot sync', () => {
  const previousWindow = globalThis.window;
  const previousCustomEvent = globalThis.CustomEvent;
  const events = [];
  globalThis.window = { dispatchEvent: (event) => events.push(event.type) };
  globalThis.CustomEvent = class { constructor(type) { this.type = type; } };
  try {
    markOfflineFallback({ cached: true });
    assert.equal(hasOfflineFallback(), true);
    markOfflineSnapshotSynced();
    assert.equal(hasOfflineFallback(), false);
    markOfflineFallback({ cached: true });
    markOfflineSnapshotCleared();
    assert.equal(hasOfflineFallback(), false);
    assert.deepEqual(events, ['lm-offline-fallback-used', 'lm-offline-snapshot-synced', 'lm-offline-fallback-used', 'lm-offline-snapshot-cleared']);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousCustomEvent === undefined) delete globalThis.CustomEvent;
    else globalThis.CustomEvent = previousCustomEvent;
  }
});

test('clear removes only the active teacher schedule and allowlisted offline caches', () => {
  const keys = new Set([
    'lm_schedule:7', 'lm_schedule:8', 'lm_schedule:default', 'lm_brainstorming_board_terms',
    'lm_pending_today_tasks', 'lm_today_tasks', 'lehrermaps-bug-checklist:pending',
    'lehrermaps-bug-checklist', 'lm_token', 'lm_theme',
  ]);
  const storage = { removeItem: (key) => keys.delete(key) };
  clearOfflineLocalCaches(7, storage);
  assert.deepEqual([...keys].sort(), ['lm_schedule:8', 'lm_theme', 'lm_token']);
  clearOfflineLocalCaches(0, storage);
  assert.deepEqual([...keys].sort(), ['lm_schedule:8', 'lm_theme', 'lm_token']);
});

test('only complete, versioned, teacher-scoped snapshots are accepted', () => {
  const valid = { version: 1, complete: true, teacherId: 1, fetchedAt: '2026-10-12T10:00:00.000Z', data: {} };
  assert.equal(isCompleteOfflineSnapshot(valid), true);
  assert.equal(isCompleteOfflineSnapshot({ ...valid, complete: false }), false);
  assert.equal(isCompleteOfflineSnapshot({ ...valid, teacherId: 0 }), false);
  assert.equal(isCompleteOfflineSnapshot({ ...valid, version: 2 }), false);
});

test('offline dashboard selects a date-specific note without mutating the snapshot', () => {
  const source = { todayDashboard: { tasks: [{ text: 'Synthetic pupil', done: false }], notes: [
    { date: '2026-10-12', content: 'Monday note' }, { date: '2026-10-13', content: 'Tuesday note' },
  ] } };
  const result = offlineTodayDashboard(source, '2026-10-12');
  assert.equal(result.note, 'Monday note');
  assert.equal(result.date, '2026-10-12');
  assert.deepEqual(result.tasks, source.todayDashboard.tasks);
  assert.equal(offlineTodayDashboard(null, '2026-10-12'), null);
  assert.equal(source.todayDashboard.notes.length, 2);
});

test('offline storage fails closed without a valid positive teacher ID in the token', async () => {
  const previousStorage = globalThis.localStorage;
  const previousIndexedDB = globalThis.indexedDB;
  let openCalls = 0;
  const values = new Map();
  globalThis.localStorage = { getItem: (key) => values.get(key) ?? null };
  globalThis.indexedDB = { open: () => { openCalls += 1; throw new Error('must not open storage'); } };
  const validSnapshot = { version: 1, complete: true, teacherId: 1, fetchedAt: '2026-10-12T10:00:00.000Z', data: {} };
  const invalidTokens = [
    null,
    'not-a-jwt',
    'header.%%%invalid%%%.signature',
    `header.${Buffer.from(JSON.stringify({ role: 'lehrer' })).toString('base64url')}.signature`,
    ...[0, -1, '1', 1.5, null].map((user_id) => `header.${Buffer.from(JSON.stringify({ user_id })).toString('base64url')}.signature`),
  ];

  try {
    for (const token of invalidTokens) {
      if (token === null) values.delete('lm_token');
      else values.set('lm_token', token);
      assert.equal(await getOfflineSnapshot(), null, `read must reject token ${token}`);
      await assert.rejects(saveOfflineSnapshot(validSnapshot), /Refusing incomplete or mismatched/);
      await assert.rejects(clearOfflineSnapshot(), /Authenticated teacher identity/);
    }
    assert.equal(openCalls, 0, 'invalid identities must not open IndexedDB');
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
    if (previousIndexedDB === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = previousIndexedDB;
  }
});

test('switching teacher IDs cannot resolve another teacher snapshot', async () => {
  const previousStorage = globalThis.localStorage;
  const previousIndexedDB = globalThis.indexedDB;
  const values = new Map([['lm_token', `header.${Buffer.from(JSON.stringify({ user_id: 2 })).toString('base64url')}.signature`]]);
  const reads = [];
  const records = { '1': { scope: '1', version: 1, complete: true, teacherId: 1, fetchedAt: '2026-10-12T10:00:00.000Z', data: { secret: 'teacher one' } } };
  globalThis.localStorage = { getItem: (key) => values.get(key) ?? null };
  globalThis.indexedDB = { open: () => {
    const request = {};
    const store = { get: (key) => { reads.push(key); return { result: records[key] ?? undefined }; } };
    const db = { transaction: () => {
      const transaction = { objectStore: () => store };
      queueMicrotask(() => transaction.oncomplete?.());
      return transaction;
    }, close() {} };
    queueMicrotask(() => { request.result = db; request.onsuccess?.(); });
    return request;
  } };

  try {
    assert.equal(await getOfflineSnapshot(), null);
    assert.deepEqual(reads, ['2']);
    await assert.rejects(saveOfflineSnapshot(records['1']), /Refusing incomplete or mismatched/);
    assert.deepEqual(reads, ['2'], 'mismatched snapshots must not trigger additional storage lookups');
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
    if (previousIndexedDB === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = previousIndexedDB;
  }
});
