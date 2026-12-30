import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { contactPhoneHref } from '../../client/src/lib/contactPhone.js';
import { validContactPhoto } from '../../client/src/lib/contactPhoto.js';

const derive = promisify(scrypt);
const failure = (status, message) => Object.assign(new Error(message), { status });
const fingerprint = (value) => createHash('sha256').update(String(value || '')).digest('hex');
export function contactsKey(value = process.env.CONTACTS_ENCRYPTION_KEY || '') {
  const bytes = Buffer.from(value, /^[a-f0-9]{64}$/i.test(value) ? 'hex' : 'base64');
  if (bytes.length !== 32) throw failure(503, 'Kontakte sind noch nicht sicher konfiguriert');
  return bytes;
}
export function validateContacts(records) {
  if (!Array.isArray(records) || records.length > 500) throw failure(400, 'Ungültige Kontaktliste');
  const seen = new Set();
  for (const record of records) {
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(record.id) || seen.has(record.id)) throw failure(400, 'Ungültige Kontakt-ID');
    seen.add(record.id);
    for (const field of ['student', 'schoolClass', 'birthDate', 'guardians', 'address']) if (typeof record[field] !== 'string' || record[field].length > 2000) throw failure(400, 'Ungültige Kontaktdaten');
    if (!record.student.trim() || !Array.isArray(record.phones) || record.phones.length > 10 || record.phones.some((phone) => typeof phone !== 'string' || !contactPhoneHref(phone))) throw failure(400, 'Ungültige Telefonnummer');
    if (typeof record.review !== 'boolean' || ![1, 2, null].includes(record.source)) throw failure(400, 'Ungültiger Prüfstatus');
    if (record.notes !== undefined && (typeof record.notes !== 'string' || record.notes.length > 2000)) throw failure(400, 'Ungültige Notizen');
    if (!validContactPhoto(record.photo)) throw failure(400, 'Ungültiges Profilfoto');
  }
  if (Buffer.byteLength(JSON.stringify({ records })) > 950000) throw failure(400, 'Kontaktliste zu groß. Bitte einige Profilfotos entfernen.');
  return records;
}

export class ContactsVault {
  constructor({ directory, key = contactsKey(), clock = Date.now }) {
    this.key = key;
    this.clock = clock;
    this.capabilities = new Map();
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    chmodSync(directory, 0o700);
    const filename = path.join(directory, 'contacts.sqlite');
    this.db = new DatabaseSync(filename);
    chmodSync(filename, 0o600);
    this.db.exec(`PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS credential (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY CHECK(id=1), count INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
      INSERT OR IGNORE INTO attempts(id) VALUES(1);
      CREATE TABLE IF NOT EXISTS payload (id INTEGER PRIMARY KEY CHECK(id=1), encrypted TEXT NOT NULL);`);
  }
  status() {
    const attempt = this.db.prepare('SELECT * FROM attempts WHERE id=1').get();
    return { configured: Boolean(this.db.prepare('SELECT id FROM credential WHERE id=1').get()), retryAfter: Math.max(0, Math.ceil((attempt.locked_until - this.clock()) / 1000)) };
  }
  beginAttempt(code) {
    const now = this.clock();
    const attempt = this.db.prepare('SELECT * FROM attempts WHERE id=1').get();
    if (attempt.locked_until > now) throw failure(429, 'Zu viele Versuche. Bitte 15 Minuten warten.');
    if (attempt.locked_until) this.db.prepare('UPDATE attempts SET count=0, locked_until=0 WHERE id=1').run();
    this.db.prepare('UPDATE attempts SET count=count+1 WHERE id=1').run();
    const count = this.db.prepare('SELECT count FROM attempts WHERE id=1').get().count;
    if (count >= 5) this.db.prepare('UPDATE attempts SET locked_until=? WHERE id=1').run(now + 900000);
    if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) throw failure(count >= 5 ? 429 : 400, 'Der Code muss genau sechs Ziffern haben.');
    return count;
  }
  issue(session) {
    const now = this.clock();
    const binding = fingerprint(session);
    for (const [token, value] of this.capabilities) if (value.expiresAt <= now || value.binding === binding) this.capabilities.delete(token);
    if (this.capabilities.size >= 1000) throw failure(429, 'Zu viele aktive Freigaben');
    const capability = randomBytes(32).toString('base64url');
    const expiresAt = now + 300000;
    this.capabilities.set(fingerprint(capability), { binding, expiresAt });
    return { capability, expiresAt };
  }
  async setup(code, session) {
    if (this.status().configured) throw failure(409, 'Ein Zugangscode wurde bereits eingerichtet.');
    this.beginAttempt(code);
    const salt = randomBytes(32).toString('hex');
    const hash = (await derive(code, salt, 64)).toString('hex');
    const result = this.db.prepare('INSERT OR IGNORE INTO credential(id,salt,hash) VALUES(1,?,?)').run(salt, hash);
    if (!result.changes) throw failure(409, 'Ein Zugangscode wurde bereits eingerichtet.');
    this.db.prepare('UPDATE attempts SET count=0, locked_until=0 WHERE id=1').run();
    return this.issue(session);
  }
  async unlock(code, session) {
    const count = this.beginAttempt(code);
    const credential = this.db.prepare('SELECT * FROM credential WHERE id=1').get();
    if (!credential) throw failure(409, 'Bitte zuerst einen Zugangscode einrichten.');
    const candidate = await derive(code, credential.salt, 64);
    if (!timingSafeEqual(candidate, Buffer.from(credential.hash, 'hex'))) throw failure(count >= 5 ? 429 : 403, 'Zugangscode ist falsch.');
    this.db.prepare('UPDATE attempts SET count=0, locked_until=0 WHERE id=1').run();
    return this.issue(session);
  }
  authorized(capability, session) {
    if (typeof capability !== 'string' || capability.length > 100) return false;
    const token = fingerprint(capability);
    const access = this.capabilities.get(token);
    if (!access) return false;
    if (access.expiresAt <= this.clock()) { this.capabilities.delete(token); return false; }
    return access.binding === fingerprint(session);
  }
  lock(capability, session) { if (this.authorized(capability, session)) this.capabilities.delete(fingerprint(capability)); }
  encrypt(value) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from('lehrermaps-pupil-contacts-v1'));
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64')).join('.');
  }
  read() {
    const row = this.db.prepare('SELECT encrypted FROM payload WHERE id=1').get();
    if (!row) return [];
    const [iv, tag, data] = row.encrypted.split('.').map((part) => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAAD(Buffer.from('lehrermaps-pupil-contacts-v1'));
    decipher.setAuthTag(tag);
    return validateContacts(JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')));
  }
  save(records) {
    const encrypted = this.encrypt(validateContacts(records));
    this.db.prepare('INSERT INTO payload(id,encrypted) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET encrypted=excluded.encrypted').run(encrypted);
  }
  close() { this.capabilities.clear(); this.db.close(); }
}
