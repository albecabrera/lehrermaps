import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { authSchema, createPasswordAuth, grantHash, validNewPassword } from '../passwordAuth.js';
import { deploymentToken } from '../../scripts/deployment-auth.mjs';
const secret = 'synthetic-test-secret-at-least-32-characters';
process.env.JWT_SECRET = secret; process.env.APP_PASSWORD = 'synthetic legacy';
function fixture() {
  const directory = mkdtempSync(path.join(tmpdir(), 'lm-password-'));
  const databasePath = path.join(directory, 'auth.sqlite');
  const db = new DatabaseSync(databasePath); db.exec(authSchema);
  db.exec("CREATE TABLE unrelated(value TEXT); INSERT INTO unrelated VALUES('retained');");
  const execute = (sql, values = []) => { const statement = db.prepare(sql); return /^SELECT/.test(sql) ? [statement.all(...values)] : [statement.run(...values)]; };
  const pool = { execute: async (...args) => execute(...args), transaction(callback) { db.exec('BEGIN IMMEDIATE'); try { const result = callback({ execute }); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } } };
  return { db, databasePath, auth: createPasswordAuth(pool), pool, cleanup() { db.close(); rmSync(directory, { recursive: true, force: true }); } };
}
const password = 'Synthetic new passphrase 123';
test('legacy login, rotation, persistent hash, version invalidation and read-only deployment token', async () => {
  const f = fixture();
  try {
    const legacy = jwt.sign({ role: 'lehrer' }, secret);
    assert.equal((await f.auth.verify(legacy)).role, 'lehrer');
    assert.ok(await f.auth.login('synthetic legacy')); assert.equal(await f.auth.login('wrong'), null);
    await assert.rejects(f.auth.change(await f.auth.verify(legacy), { newPassword: password, confirmPassword: password, currentPassword: 'wrong' }), { status: 403 });
    const token = await f.auth.change(await f.auth.verify(legacy), { newPassword: password, confirmPassword: password, currentPassword: 'synthetic legacy' });
    assert.equal((await f.auth.verify(token)).auth_version, 1);
    await assert.rejects(f.auth.verify(legacy));
    await assert.rejects(f.auth.verify(jwt.sign({ role: 'schueler', auth_version: 1 }, secret)));
    assert.equal(await f.auth.login('synthetic legacy'), null);
    assert.ok(await createPasswordAuth(f.pool).login(password));
    const row = await f.auth.credential(); assert.equal(row.salt.length, 64); assert.equal(row.hash.length, 128); assert.equal(row.kdf, 'scrypt-N32768-r8-p3');
    assert.equal(f.db.prepare('SELECT value FROM unrelated').get().value, 'retained');
    assert.ok(!readFileSync(f.databasePath).includes(Buffer.from(password)));
    const smoke = deploymentToken({ databasePath: f.databasePath, JWT_SECRET: secret });
    const payload = await f.auth.verify(smoke); assert.equal(payload.exp - payload.iat, 120);
    assert.equal(payload.auth_version, 1);
  } finally { f.cleanup(); }
});
test('recovery expiry, version binding, atomic concurrent rotation and replay', async () => {
  const f = fixture();
  try {
    const token = randomBytes(32).toString('base64url');
    const put = (expires, version) => f.db.prepare('INSERT OR REPLACE INTO password_recovery_grants VALUES(?,?,?,0)').run(grantHash(token), expires, version);
    const body = { newPassword: password, confirmPassword: password, recoveryToken: token };
    put(Date.now() - 1, 0); await assert.rejects(f.auth.change({ auth_version: 0 }, body), { status: 403 });
    put(Date.now() + 30000, 1); await assert.rejects(f.auth.change({ auth_version: 0 }, body), { status: 403 });
    put(Date.now() + 15, 0); await assert.rejects(f.auth.change({ auth_version: 0 }, body), { status: 403 });
    put(Date.now() + 30000, 0);
    const results = await Promise.allSettled([f.auth.change({ auth_version: 0 }, body), f.auth.change({ auth_version: 0 }, body)]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal((await f.auth.credential()).auth_version, 1);
    await assert.rejects(f.auth.change({ auth_version: 1 }, body), { status: 403 });
    assert.equal(f.db.prepare('SELECT consumed FROM password_recovery_grants').get().consumed, 1);
    assert.ok(!readFileSync(f.databasePath).includes(Buffer.from(token)));
  } finally { f.cleanup(); }
});
test('password policy counts Unicode without trimming and rejects invalid inputs/proof combinations', async () => {
  const f = fixture();
  try {
    assert.equal(validNewPassword('😀'.repeat(15)), true); assert.equal(validNewPassword(' '.repeat(15)), true);
    for (const value of [null, [], 123, 'x'.repeat(14), 'x'.repeat(129)]) assert.equal(validNewPassword(value), false);
    for (const extra of [{}, { currentPassword: 'synthetic legacy', recoveryToken: 'x' }, { currentPassword: 5 }]) await assert.rejects(f.auth.change({}, { newPassword: password, confirmPassword: password, ...extra }), { status: 400 });
    await assert.rejects(f.auth.change({}, { newPassword: password, confirmPassword: 'different', currentPassword: 'synthetic legacy' }), { status: 400 });
  } finally { f.cleanup(); }
});

test('owner grant CLI binds to current version and deployment read-only supports pre-migration databases', () => {
  const f = fixture();
  try {
    const script = fileURLToPath(new URL('../../scripts/issue-password-recovery.mjs', import.meta.url));
    const link = execFileSync(process.execPath, [script], { encoding: 'utf8', env: { ...process.env, SQLITE_PATH: f.databasePath, APP_PUBLIC_URL: 'http://localhost:5189/', NODE_ENV: 'test' }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const url = new URL(link), token = new URLSearchParams(url.hash.slice(1)).get('password-recovery');
    assert.equal(url.origin, 'http://localhost:5189'); assert.equal(token.length, 43);
    const row = f.db.prepare('SELECT * FROM password_recovery_grants').get();
    assert.equal(row.token_hash, grantHash(token)); assert.equal(row.auth_version, 0);
    assert.ok(row.expires_at > Date.now() + 29 * 60 * 1000);
    f.db.exec('DROP TABLE teacher_credentials');
    const smoke = deploymentToken({ databasePath: f.databasePath, JWT_SECRET: secret }); assert.equal(jwt.verify(smoke, secret).auth_version, 0);
    assert.equal(f.db.prepare("SELECT name FROM sqlite_master WHERE name='teacher_credentials'").get(), undefined);
  } finally { f.cleanup(); }
});
