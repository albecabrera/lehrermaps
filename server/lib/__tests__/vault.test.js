import test from 'node:test';
import assert from 'node:assert/strict';
import { validateVaultInput } from '../vault.js';

const valid = {
  title: 'Schulportal',
  ciphertext: Buffer.from('encrypted-password').toString('base64'),
  iv: Buffer.alloc(12, 1).toString('base64'),
  salt: Buffer.alloc(16, 2).toString('base64'),
  kdf_iterations: 210000,
};

test('accepts encrypted vault metadata and returns no plaintext fields', () => {
  const parsed = validateVaultInput(valid);
  assert.deepEqual(parsed, valid);
  assert.equal(Object.hasOwn(parsed, 'password'), false);
  assert.equal(Object.hasOwn(parsed, 'pin'), false);
});

test('rejects plaintext password or PIN payloads', () => {
  assert.throws(() => validateVaultInput({ ...valid, password: 'secret' }), /verschlüsselte/);
  assert.throws(() => validateVaultInput({ ...valid, pin: '1234' }), /verschlüsselte/);
});

test('rejects malformed encryption metadata and weak KDF settings', () => {
  assert.throws(() => validateVaultInput({ ...valid, iv: 'not-base64' }), /IV/);
  assert.throws(() => validateVaultInput({ ...valid, salt: Buffer.alloc(8).toString('base64') }), /Salt/);
  assert.throws(() => validateVaultInput({ ...valid, kdf_iterations: 10 }), /Verschlüsselungsparameter/);
});
