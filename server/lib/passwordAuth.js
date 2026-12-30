import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';
const derive = promisify(scrypt);
export const authEvents = new EventEmitter();
export const authSchema = `CREATE TABLE IF NOT EXISTS teacher_credentials (id INTEGER PRIMARY KEY CHECK(id=1), hash TEXT, salt TEXT, kdf TEXT, auth_version INTEGER NOT NULL DEFAULT 0); INSERT OR IGNORE INTO teacher_credentials(id) VALUES(1); CREATE TABLE IF NOT EXISTS password_recovery_grants (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, auth_version INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0);`;
let active = 0;
export async function hashPassword(password, salt = randomBytes(32).toString('hex')) {
  if (active >= 2) throw Object.assign(new Error('Bitte später erneut versuchen.'), { status: 429 });
  active++;
  try { return { salt, hash: (await derive(password, Buffer.from(salt, 'hex'), 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })).toString('hex'), kdf: 'scrypt-N32768-r8-p3' }; }
  finally { active--; }
}
export function validNewPassword(value) { return typeof value === 'string' && [...value].length >= 15 && [...value].length <= 128 && Buffer.byteLength(value) <= 1024; }
export const grantHash = (token) => createHash('sha256').update(token).digest('hex');
export function createPasswordAuth(pool) {
  const credential = async () => (await pool.execute('SELECT * FROM teacher_credentials WHERE id=1'))[0][0];
  const secret = () => process.env.JWT_SECRET || 'dev_secret';
  const sign = (version, expiresIn = '30d') => jwt.sign({ role: 'lehrer', user_id: 1, auth_version: version }, secret(), { expiresIn });
  async function verify(token) {
    const payload = jwt.verify(token, secret());
    const current = await credential();
    if (payload.role !== 'lehrer' || (payload.auth_version ?? 0) !== current.auth_version) throw new Error('Unauthorized');
    // LehrerMaps currently has one teacher credential (teacher_credentials.id=1).
    // Older tokens predate user_id; derive their identity from the verified
    // singleton credential rather than letting individual routes guess/fallback.
    return { ...payload, user_id: current.id };
  }
  async function proof(password, current) {
    if (typeof password !== 'string' || Buffer.byteLength(password) > 1024) return false;
    if (current.hash) { const result = await hashPassword(password, current.salt); return timingSafeEqual(Buffer.from(result.hash, 'hex'), Buffer.from(current.hash, 'hex')); }
    const digest = (value) => createHash('sha256').update(value).digest();
    return timingSafeEqual(digest(password), digest(process.env.APP_PASSWORD || 'lehrer'));
  }
  async function login(password) { const current = await credential(); if (!await proof(password, current)) return null; if ((await credential()).auth_version !== current.auth_version) return null; return sign(current.auth_version); }
  async function change(payload, body) {
    const { newPassword, confirmPassword, currentPassword, recoveryToken } = body || {};
    const currentProof = Object.hasOwn(body || {}, 'currentPassword'), recoveryProof = Object.hasOwn(body || {}, 'recoveryToken');
    if (!validNewPassword(newPassword) || confirmPassword !== newPassword || currentProof === recoveryProof || (currentProof && typeof currentPassword !== 'string') || (recoveryProof && typeof recoveryToken !== 'string')) throw Object.assign(new Error('Bitte Passwort (15–128 Zeichen), Bestätigung und genau einen Nachweis angeben.'), { status: 400 });
    const current = await credential();
    if ((payload.auth_version ?? 0) !== current.auth_version) throw Object.assign(new Error('Sitzung abgelaufen.'), { status: 401 });
    let tokenHash;
    if (typeof recoveryToken === 'string') {
      if (!/^[A-Za-z0-9_-]{43}$/.test(recoveryToken)) throw Object.assign(new Error('Freigabe ungültig oder abgelaufen.'), { status: 403 });
      tokenHash = grantHash(recoveryToken);
      const [rows] = await pool.execute('SELECT * FROM password_recovery_grants WHERE token_hash=?', [tokenHash]);
      if (!rows[0] || rows[0].consumed || rows[0].expires_at <= Date.now() || rows[0].auth_version !== current.auth_version) throw Object.assign(new Error('Freigabe ungültig oder abgelaufen.'), { status: 403 });
    } else if (!await proof(currentPassword, current)) throw Object.assign(new Error('Aktuelles Passwort ist falsch.'), { status: 403 });
    const next = await hashPassword(newPassword);
    pool.transaction((db) => {
      const [[fresh]] = db.execute('SELECT * FROM teacher_credentials WHERE id=1');
      if (fresh.auth_version !== current.auth_version) throw Object.assign(new Error('Sitzung abgelaufen.'), { status: 401 });
      if (tokenHash) { const [[grant]] = db.execute('SELECT * FROM password_recovery_grants WHERE token_hash=?', [tokenHash]); if (!grant || grant.consumed || grant.expires_at <= Date.now() || grant.auth_version !== fresh.auth_version) throw Object.assign(new Error('Freigabe ungültig oder abgelaufen.'), { status: 403 }); }
      db.execute('UPDATE teacher_credentials SET hash=?, salt=?, kdf=?, auth_version=auth_version+1 WHERE id=1', [next.hash, next.salt, next.kdf]);
      db.execute('UPDATE password_recovery_grants SET consumed=1');
    });
    authEvents.emit('rotated');
    return sign(current.auth_version + 1);
  }
  return { credential, sign, verify, login, change };
}
