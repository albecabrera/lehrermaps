import test from 'node:test';
import assert from 'node:assert/strict';
import { SidebarAppsSync, normalizeSidebarApp } from '../sidebarAppsSync.js';
const codi = { id: 'codi', name: 'Codi', url: 'https://codi.link/' };
const other = { id: 'other', name: 'Other', url: 'https://example.com/' };
const storage = () => { const values = new Map(); return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
const settle = () => new Promise(resolve => setImmediate(resolve));
function backend() {
  const apps = new Map(), deleted = new Set();
  return {
    load: async () => [...apps.values()],
    put: async app => { if (!deleted.has(app.id) && !apps.has(app.id)) apps.set(app.id, app); },
    remove: async id => { deleted.add(id); apps.delete(id); },
  };
}
const client = (api, local = storage(), account = 'teacher') => new SidebarAppsSync({ account, storage: local, ...api });

test('three devices share additions and deletions without uploading stale snapshots', async () => {
  const api = backend(); const mac = client(api), ipad = client(api), iphone = client(api);
  await Promise.all([mac.start(), ipad.start(), iphone.start()]);
  mac.add(codi); await settle();
  await Promise.all([ipad.refresh(), iphone.refresh()]);
  assert.deepEqual(ipad.apps, [codi]); assert.deepEqual(iphone.apps, [codi]);
  iphone.add(other); await settle(); await mac.refresh();
  assert.deepEqual(mac.apps, [codi, other]);
  ipad.delete(codi.id); await settle(); await mac.refresh(); await iphone.refresh();
  assert.deepEqual(mac.apps, [other]); assert.deepEqual(iphone.apps, [other]);
});

test('legacy apps migrate once and cannot resurrect when an old device upgrades', async () => {
  const api = backend(), local = storage();
  local.setItem('lm_custom_sidebar_apps', JSON.stringify([codi]));
  const mac = client(api, local); await mac.start();
  assert.deepEqual(await api.load(), [codi]);
  assert.equal(local.getItem('lm_custom_sidebar_apps'), null);
  await api.remove(codi.id);
  const stale = storage(); stale.setItem('lm_custom_sidebar_apps', JSON.stringify([codi]));
  const ipad = client(api, stale); await ipad.start();
  assert.deepEqual(ipad.apps, [], 'server tombstone wins over migration');
  const reloaded = client(api, local); await reloaded.start();
  assert.deepEqual(reloaded.apps, [], 'cached apps are never automatically re-uploaded');
  local.setItem('lm_custom_sidebar_apps', JSON.stringify([other]));
  const differentAccount = client(backend(), local, 'someone-else'); await differentAccount.start();
  assert.deepEqual(differentAccount.apps, [], 'legacy data is never imported into a second account');
});

test('offline pending additions/removals survive reload and retry without replacing remote apps', async () => {
  const api = backend(), local = storage(); let offline = true;
  const flaky = { ...api, put: async app => { if (offline) throw Error('offline'); await api.put(app); }, remove: async id => { if (offline) throw Error('offline'); await api.remove(id); } };
  await api.put(other);
  const mac = client(flaky, local); await mac.start(); mac.add(codi); await settle(); mac.delete(other.id); await settle(); mac.stop();
  assert.equal(JSON.parse(local.getItem('lm_sidebar_apps_v1:teacher')).pending.length, 2);
  offline = false;
  const restored = client(flaky, local); await restored.start();
  assert.deepEqual(await api.load(), [codi]);
  assert.deepEqual(restored.apps, [codi]);
  assert.deepEqual(JSON.parse(local.getItem('lm_sidebar_apps_v1:teacher')).pending, []);
});

test('an edit during an in-flight save/read survives older responses', async () => {
  const api = backend(); let release;
  const wait = new Promise(resolve => { release = resolve; });
  const mac = client({ ...api, put: async app => { if (app.id === codi.id) await wait; await api.put(app); } });
  await mac.start(); mac.add(codi); mac.delete(codi.id); mac.add(other);
  release(); await settle(); await settle();
  assert.deepEqual(await api.load(), [other]); assert.deepEqual(mac.apps, [other]);
});

test('a response after account disposal cannot update cache/UI', async () => {
  let release; const wait = new Promise(resolve => { release = resolve; }); let changes = 0;
  const mac = new SidebarAppsSync({ ...backend(), account: 'a', storage: storage(), load: async () => { await wait; return [codi]; }, onChange: () => changes++ });
  const started = mac.start(); mac.stop(); const before = changes; release(); await started;
  assert.equal(changes, before); assert.deepEqual(mac.apps, []);
});

test('invalid protocols, credentials and oversized names are rejected', () => {
  assert.equal(normalizeSidebarApp({ ...codi, url: 'javascript:alert(1)' }), null);
  assert.equal(normalizeSidebarApp({ ...codi, url: 'https://name:password@example.com' }), null);
  assert.equal(normalizeSidebarApp({ ...codi, name: 'a'.repeat(121) }), null);
  assert.deepEqual(normalizeSidebarApp(codi), codi);
});
