import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function key() {
  const value = process.env.QUICK_ACCESS_ENCRYPTION_KEY || '';
  const encoding = /^[0-9a-f]{64}$/i.test(value) ? 'hex' : 'base64';
  const bytes = Buffer.from(value, encoding);
  if (bytes.length !== 32) throw new Error('QUICK_ACCESS_ENCRYPTION_KEY muss ein 32-Byte-Base64- oder Hex-Schlüssel sein');
  return bytes;
}

export function encryptPin(pin) {
  if (!/^\d{4,12}$/.test(String(pin || ''))) throw new Error('PIN muss aus 4 bis 12 Ziffern bestehen');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(pin), 'utf8'), cipher.final()]);
  return `${iv.toString('base64')}.${cipher.getAuthTag().toString('base64')}.${ciphertext.toString('base64')}`;
}

export function decryptPin(payload) {
  const [ivText, tagText, ciphertextText, ...extra] = String(payload || '').split('.');
  if (extra.length || !ivText || !tagText || !ciphertextText) throw new Error('Gespeicherte PIN ist ungültig');
  try {
    const decipher = createDecipheriv(ALGORITHM, key(), Buffer.from(ivText, 'base64'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64'));
    const pin = Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64')), decipher.final()]).toString('utf8');
    if (!/^\d{4,12}$/.test(pin)) throw new Error('invalid');
    return pin;
  } catch {
    throw new Error('Gespeicherte PIN kann nicht entschlüsselt werden');
  }
}
