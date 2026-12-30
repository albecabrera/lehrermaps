import { DatabaseSync } from 'node:sqlite';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'node:url';
import { authConfiguration } from './auth-configuration.mjs';
export function deploymentToken({ databasePath, JWT_SECRET }) {
  if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET is required for deployment verification.');
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const hasTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_credentials'").get();
    const version = hasTable ? db.prepare('SELECT auth_version FROM teacher_credentials WHERE id=1').get()?.auth_version : 0;
    if (!Number.isSafeInteger(version) || version < 0) throw new Error('Credential version unavailable.');
    return jwt.sign({ role: 'lehrer', auth_version: version }, JWT_SECRET, { expiresIn: 120 });
  } finally { db.close(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.stdout.write(`header = "Authorization: Bearer ${deploymentToken(authConfiguration())}"\n`); }
  catch { console.error('Cannot generate local deployment authorization.'); process.exitCode = 1; }
}
