import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptVaultPassword, encryptVaultPassword, isValidVaultPin, isVaultEscapeKey } from '../quickAccessVault.js';

test('validates numeric vault PINs without persisting them', () => {
  assert.equal(isValidVaultPin('1234'), true);
  assert.equal(isValidVaultPin('123'), false);
  assert.equal(isValidVaultPin('1234567890123'), false);
  assert.equal(isValidVaultPin('12a4'), false);
});

test('recognizes Escape as the vault lock shortcut without treating other keys as a lock', () => {
  assert.equal(isVaultEscapeKey({ key: 'Escape' }), true);
  assert.equal(isVaultEscapeKey({ key: 'Enter' }), false);
  assert.equal(isVaultEscapeKey(null), false);
});

test('encrypts and decrypts passwords with a PIN in Web Crypto', async () => {
  const plaintext = 'S3cret!ä';
  const encrypted = await encryptVaultPassword(plaintext, '4821');
  assert.deepEqual(Object.keys(encrypted).sort(), ['ciphertext', 'iv', 'kdf_iterations', 'salt']);
  assert.equal(typeof encrypted.ciphertext, 'string');
  assert.equal(JSON.stringify(encrypted).includes(plaintext), false);
  assert.equal(JSON.stringify(encrypted).includes('4821'), false);
  assert.equal(await decryptVaultPassword(encrypted, '4821'), plaintext);
  await assert.rejects(() => decryptVaultPassword(encrypted, '9999'));
});
