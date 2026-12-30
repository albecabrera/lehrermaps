const DB_NAME = 'lehrermaps-offline';
const STORE_NAME = 'snapshots';
const SNAPSHOT_VERSION = 1;
const offlineFallbackResults = new WeakSet();
let offlineFallbackActive = false;
const LEGACY_OFFLINE_CACHE_KEYS = [
  'lm_brainstorming_board_terms',
  'lm_pending_today_tasks',
  'lm_today_tasks',
  'lehrermaps-bug-checklist:pending',
  'lehrermaps-bug-checklist',
];

function dispatchOfflineStatusEvent(name) {
  if (typeof globalThis.window?.dispatchEvent !== 'function' || typeof globalThis.CustomEvent !== 'function') return;
  globalThis.window.dispatchEvent(new CustomEvent(name));
}

export function markOfflineFallback(value) {
  if (value && typeof value === 'object') {
    offlineFallbackResults.add(value);
    offlineFallbackActive = true;
    dispatchOfflineStatusEvent('lm-offline-fallback-used');
  }
  return value;
}

export function isOfflineFallback(value) {
  return Boolean(value && typeof value === 'object' && offlineFallbackResults.has(value));
}

export function hasOfflineFallback() {
  return offlineFallbackActive;
}

export function markOfflineSnapshotSynced() {
  offlineFallbackActive = false;
  dispatchOfflineStatusEvent('lm-offline-snapshot-synced');
}

export function markOfflineSnapshotCleared() {
  offlineFallbackActive = false;
  dispatchOfflineStatusEvent('lm-offline-snapshot-cleared');
}

export function clearOfflineLocalCaches(teacherId, storage) {
  let target = storage;
  try { target ||= globalThis.localStorage; } catch { return; }
  if (!Number.isSafeInteger(teacherId) || teacherId < 1 || !target?.removeItem) return;
  for (const key of [`lm_schedule:${teacherId}`, 'lm_schedule:default', ...LEGACY_OFFLINE_CACHE_KEYS]) {
    try { target.removeItem(key); } catch {}
  }
}

function teacherScope() {
  try {
    const token = globalThis.localStorage?.getItem('lm_token');
    if (typeof token !== 'string') return null;
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return null;
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized));
    return Number.isSafeInteger(payload?.user_id) && payload.user_id > 0 ? payload.user_id : null;
  } catch { return null; }
}

export function isCompleteOfflineSnapshot(value) {
  return Boolean(value && value.version === SNAPSHOT_VERSION && value.complete === true
    && Number.isInteger(value.teacherId) && value.teacherId > 0
    && typeof value.fetchedAt === 'string' && value.data && typeof value.data === 'object');
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('IndexedDB is unavailable'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'scope' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to open offline storage'));
  });
}

async function withStore(mode, run) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      let result;
      try { result = run(store); } catch (error) { reject(error); return; }
      transaction.oncomplete = () => resolve(result?.result);
      transaction.onerror = () => reject(transaction.error || new Error('Offline storage transaction failed'));
      transaction.onabort = () => reject(transaction.error || new Error('Offline storage transaction aborted'));
    });
  } finally { db.close(); }
}

export async function saveOfflineSnapshot(snapshot) {
  const scope = teacherScope();
  if (!scope || !isCompleteOfflineSnapshot(snapshot) || snapshot.teacherId !== scope) {
    throw new Error('Refusing incomplete or mismatched offline snapshot');
  }
  // A single object-store put is atomic: failed refreshes leave the last good
  // snapshot unchanged.
  await withStore('readwrite', (store) => store.put({ ...snapshot, scope: String(scope) }));
  window.dispatchEvent(new CustomEvent('lm-offline-snapshot-updated'));
}

export async function getOfflineSnapshot() {
  const scope = teacherScope();
  if (!scope) return null;
  try {
    const record = await withStore('readonly', (store) => store.get(String(scope)));
    if (!record || record.scope !== String(scope) || !isCompleteOfflineSnapshot(record) || record.teacherId !== scope) return null;
    return record;
  } catch { return null; }
}

export async function clearOfflineSnapshot() {
  const scope = teacherScope();
  if (!scope) throw new Error('Authenticated teacher identity is required to clear offline data');
  await withStore('readwrite', (store) => store.delete(String(scope)));
  clearOfflineLocalCaches(scope);
  markOfflineSnapshotCleared();
  window.dispatchEvent(new CustomEvent('lm-offline-snapshot-updated'));
}

export async function readOfflineData(key) {
  const snapshot = await getOfflineSnapshot();
  return snapshot?.data?.[key] ?? null;
}

export function offlineTodayDashboard(snapshotData, date) {
  if (!snapshotData?.todayDashboard) return null;
  const notes = snapshotData.todayDashboard.notes || [];
  return {
    tasks: snapshotData.todayDashboard.tasks || [],
    tasksUpdatedAt: null,
    note: notes.find((item) => item.date === date)?.content || '',
    date,
  };
}
