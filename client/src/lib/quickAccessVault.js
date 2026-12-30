export const VAULT_KDF_ITERATIONS = 210_000;
const encoder = new TextEncoder();

function getCrypto() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) throw new Error('Web Crypto wird von diesem Browser nicht unterstützt.');
  return globalThis.crypto;
}

function toBase64(bytes) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(binary, 'binary').toString('base64');
}

function fromBase64(value) {
  const binary = typeof atob === 'function' ? atob(value) : Buffer.from(value, 'base64').toString('binary');
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function deriveKey(pin, salt, iterations = VAULT_KDF_ITERATIONS) {
  if (typeof pin !== 'string' || !pin) throw new Error('PIN erforderlich');
  const cryptoApi = getCrypto();
  const material = await cryptoApi.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return cryptoApi.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptVaultPassword(password, pin) {
  if (typeof password !== 'string' || !password) throw new Error('Passwort erforderlich');
  const cryptoApi = getCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pin, salt);
  const ciphertext = await cryptoApi.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(password));
  return { ciphertext: toBase64(new Uint8Array(ciphertext)), iv: toBase64(iv), salt: toBase64(salt), kdf_iterations: VAULT_KDF_ITERATIONS };
}

export async function decryptVaultPassword(item, pin) {
  const cryptoApi = getCrypto();
  const salt = fromBase64(item.salt);
  const iv = fromBase64(item.iv);
  const key = await deriveKey(pin, salt, Number(item.kdf_iterations));
  const plaintext = await cryptoApi.subtle.decrypt({ name: 'AES-GCM', iv }, key, fromBase64(item.ciphertext));
  return new TextDecoder().decode(plaintext);
}

export function isValidVaultPin(pin) {
  return /^\d{4,12}$/.test(String(pin || ''));
}

export function isVaultEscapeKey(event) {
  return event?.key === 'Escape';
}
