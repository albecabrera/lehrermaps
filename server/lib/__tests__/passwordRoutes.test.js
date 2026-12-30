import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const directory = mkdtempSync(path.join(tmpdir(), 'lm-password-api-'));
process.env.SQLITE_PATH = path.join(directory, 'api.sqlite');
process.env.JWT_SECRET = 'synthetic-api-secret-at-least-32-characters';
process.env.APP_PASSWORD = 'synthetic old password';
const { default: pool, initSchema } = await import('../../db.js');
await initSchema();
const { default: router } = await import('../../routes/auth.js');
const { default: middleware } = await import('../../middleware/auth.js');

test('real auth API keeps proof errors local, rotates JWTs, and rejects stale HTTP/query tokens', async () => {
  const app = express(); app.use(express.json()); app.use('/api', router); app.get('/private', middleware, (_, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (url, token, body) => fetch(`${base}${url}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const newPassword = 'Synthetic owner passphrase 123';
  try {
    const old = (await (await call('/api/login', null, { password: 'synthetic old password' })).json()).token;
    const body = { newPassword, confirmPassword: newPassword, currentPassword: 'wrong' };
    assert.equal((await call('/api/auth/password', null, body)).status, 401);
    assert.equal((await call('/api/auth/password', jwt.sign({ role: 'schueler' }, process.env.JWT_SECRET), body)).status, 401);
    assert.equal((await call('/api/auth/password', old, body)).status, 403);
    assert.equal((await call('/private', old)).status, 200);
    const response = await call('/api/auth/password', old, { ...body, currentPassword: 'synthetic old password' });
    assert.equal(response.status, 200); const fresh = (await response.json()).token;
    assert.equal((await call('/private', fresh)).status, 200);
    assert.equal((await call('/private', old)).status, 401);
    assert.equal((await call(`/private?token=${old}`)).status, 401);
    assert.equal((await call('/api/login', null, { password: 'synthetic old password' })).status, 401);
    assert.equal((await call('/api/login', null, { password: newPassword })).status, 200);
    assert.equal((await call('/api/auth/password', old, body)).status, 401);
  } finally { await new Promise((resolve) => server.close(resolve)); pool.end(); rmSync(directory, { recursive: true, force: true }); }
});
