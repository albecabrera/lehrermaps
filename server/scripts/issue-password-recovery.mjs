import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { authConfiguration } from './auth-configuration.mjs';
import { grantHash } from '../lib/passwordAuth.js';
const configuration = authConfiguration();
// Never derive a recovery origin from an HTTP request or Host header.
const origin = new URL(configuration.APP_PUBLIC_URL || 'https://lehrermaps.albertocabrera.de/');
if (origin.username || origin.password || origin.search || origin.hash || (origin.protocol !== 'https:' && !(configuration.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(origin.hostname) && origin.protocol === 'http:'))) throw new Error('APP_PUBLIC_URL must be a trusted HTTPS app URL.');
if (!fs.existsSync(configuration.databasePath)) throw new Error('Credential database must already exist.');
const db = new DatabaseSync(configuration.databasePath);
try {
  const credential = db.prepare('SELECT auth_version FROM teacher_credentials WHERE id=1').get();
  if (!credential) throw new Error('Deploy and initialize credential schema first.');
  const token = randomBytes(32).toString('base64url');
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = db.prepare('SELECT auth_version FROM teacher_credentials WHERE id=1').get();
    db.prepare('UPDATE password_recovery_grants SET consumed=1').run();
    db.prepare('INSERT INTO password_recovery_grants(token_hash,expires_at,auth_version) VALUES(?,?,?)').run(grantHash(token), Date.now() + 30 * 60 * 1000, current.auth_version);
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  origin.hash = `password-recovery=${token}`;
  // Deliberate secret output: deliver privately to the already logged-in owner.
  process.stdout.write(`${origin.href}\n`);
} finally { db.close(); }
