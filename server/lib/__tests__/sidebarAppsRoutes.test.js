import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directory = mkdtempSync(path.join(tmpdir(), 'sidebar-apps-'));
process.env.SQLITE_PATH = path.join(directory, 'test.sqlite');
// Exercise an upgrade with existing placements, not just a newly created table.
const legacy = new DatabaseSync(process.env.SQLITE_PATH);
legacy.exec(`CREATE TABLE sidebar_app_placements (user_id INTEGER NOT NULL, app_key TEXT NOT NULL, section TEXT NOT NULL CHECK(section IN ('schule', 'informatik', 'spanisch', 'sport')), PRIMARY KEY (user_id, app_key));
 INSERT INTO sidebar_app_placements VALUES (90, 'quizlet', 'spanisch'), (91, 'quizlet', 'sport');`);
legacy.close();
const { initSchema, default: pool } = await import('../../db.js');
await initSchema();
await initSchema(); // Upgrades must be safe to repeat.
const { default: router } = await import('../../routes/appPreferences.js');

test('sidebar apps synchronize per account without stale replacement or resurrection', async () => {
  const app = express(); app.use(express.json()); app.use('/api', router);
  const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  const base = `http://127.0.0.1:${server.address().port}/api/sidebar-apps`;
  const token = id => jwt.sign({ role: 'lehrer', id }, process.env.JWT_SECRET || 'dev_secret');
  const call = (suffix = '', method = 'GET', body, id = 1) => fetch(`${base}${suffix}`, {
    method, headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: `Bearer ${token(id)}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const codi = { id: 'mac-codi', name: 'Codi', url: 'https://codi.link/' };
  const other = { id: 'phone-app', name: 'Other', url: 'https://example.com/' };
  try {
    assert.equal((await call('', 'GET', null, null)).status, 401);
    const placements = (method = 'GET', body, account = 1, key = '') => fetch(base.replace('/sidebar-apps', '/sidebar-app-placements') + key, { method, headers: { 'Content-Type': 'application/json', ...(account ? { Authorization: `Bearer ${token(account)}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    assert.equal((await placements('GET', null, null)).status, 401);
    assert.deepEqual((await (await placements('GET', null, 90)).json()).placements, { quizlet: 'spanisch' });
    assert.deepEqual((await (await placements('GET', null, 91)).json()).placements, { quizlet: 'sport' });
    const mathematics = await placements('PUT', { section: 'mathematik' }, 90, '/quizlet');
    assert.equal(mathematics.status, 200);
    assert.deepEqual(await mathematics.json(), { ok: true });
    await initSchema();
    assert.deepEqual((await (await placements('GET', null, 90)).json()).placements, { quizlet: 'mathematik' });
    assert.deepEqual((await (await placements('GET', null, 91)).json()).placements, { quizlet: 'sport' });
    const rejected = await placements('PUT', { section: 'invalid' }, 90, '/quizlet');
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: 'Valid app key and section required' });
    assert.deepEqual((await (await placements('GET', null, 90)).json()).placements, { quizlet: 'mathematik' });
    assert.equal((await placements('PUT', { section: 'informatik' }, 1, '/custom:mac-codi')).status, 200);
    assert.equal((await placements('PUT', { section: 'spanisch' }, 1, '/quizlet')).status, 200);
    assert.equal((await placements('PUT', { section: 'sport' }, 1, '/custom:mac-codi')).status, 200);
    assert.deepEqual((await (await placements()).json()).placements, { 'custom:mac-codi': 'sport', quizlet: 'spanisch' });
    assert.match((await placements()).headers.get('cache-control'), /no-store/);
    assert.equal((await fetch(base.replace('/sidebar-apps','/sidebar-app-placements/quizlet'), { method:'PUT', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${jwt.sign({role:'schueler',id:1},process.env.JWT_SECRET||'dev_secret')}` }, body:JSON.stringify({section:'sport'}) })).status,401);
    assert.deepEqual((await (await placements('GET', null, 2)).json()).placements, {});
    assert.equal((await placements('PUT', { section: 'invalid' }, 1, '/quizlet')).status, 400);
    assert.equal((await placements('PUT', { section: 'sport' }, 1, '/invalid:key')).status, 400);

    assert.equal((await call(`/${codi.id}`, 'PUT', codi)).status, 200, 'MacBook can save an app on the server');
    assert.equal((await call(`/${other.id}`, 'PUT', other)).status, 200);
    let response = await call();
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.deepEqual((await response.json()).apps, [codi, other], 'another device sees both independent additions');
    assert.deepEqual((await (await call('', 'GET', null, 2)).json()).apps, [], 'accounts are isolated');
    assert.equal((await call('/unsafe', 'PUT', { name: 'Bad', url: 'javascript:alert(1)' })).status, 400);
    assert.equal((await call(`/${codi.id}`, 'DELETE')).status, 200);
    assert.equal((await call(`/${codi.id}`, 'PUT', codi)).status, 200, 'retry/migration is idempotent');
    assert.deepEqual((await (await call()).json()).apps, [other], 'an old device cannot resurrect a deleted app');
    assert.equal((await call('/not-yet-uploaded', 'DELETE')).status, 200);
    await call('/not-yet-uploaded', 'PUT', { name: 'Late upload', url: 'https://example.org/' });
    assert.deepEqual((await (await call()).json()).apps, [other], 'a deletion arriving before an addition is retained');
  } finally {
    await new Promise(resolve => server.close(resolve));
    pool.end(); rmSync(directory, { recursive: true, force: true });
  }
});
