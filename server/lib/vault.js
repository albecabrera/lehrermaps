const MIN_KDF_ITERATIONS = 100_000;
const MAX_KDF_ITERATIONS = 500_000;
const DEFAULT_KDF_ITERATIONS = 210_000;
const MAX_CIPHERTEXT_BYTES = 8 * 1024;

function decodeBase64(value, label, minBytes, maxBytes) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) throw new Error(`${label} ist ungültig`);
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < minBytes || bytes.length > maxBytes || bytes.toString('base64') !== value) throw new Error(`${label} ist ungültig`);
  return value;
}

export const VAULT_DEFAULT_KDF_ITERATIONS = DEFAULT_KDF_ITERATIONS;

/** Validate only encrypted vault metadata. Plaintext secrets are never accepted by this API. */
export function validateVaultInput(body = {}) {
  if (body.password !== undefined || body.pin !== undefined || body.value !== undefined) throw new Error('Nur verschlüsselte Tresordaten sind erlaubt');
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
  if (!title) throw new Error('Bezeichnung erforderlich');
  const iterations = Number(body.kdf_iterations);
  if (!Number.isSafeInteger(iterations) || iterations < MIN_KDF_ITERATIONS || iterations > MAX_KDF_ITERATIONS) throw new Error('Ungültige Verschlüsselungsparameter');
  const salt = decodeBase64(body.salt, 'Salt', 16, 64);
  const iv = decodeBase64(body.iv, 'IV', 12, 32);
  const ciphertext = decodeBase64(body.ciphertext, 'Chiffretext', 16, MAX_CIPHERTEXT_BYTES);
  return { title, ciphertext, iv, salt, kdf_iterations: iterations };
}
