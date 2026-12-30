import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptPin, encryptPin } from '../quickAccessPins.js';
import { publicPin } from '../../routes/quickAccess.js';

test('encrypts PINs server-side and decrypts only with the configured key', () => {
  const original = process.env.QUICK_ACCESS_ENCRYPTION_KEY;
  process.env.QUICK_ACCESS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  const ciphertext = encryptPin('4826');
  assert.notEqual(ciphertext, '4826');
  assert.equal(decryptPin(ciphertext), '4826');
  if (original === undefined) delete process.env.QUICK_ACCESS_ENCRYPTION_KEY;
  else process.env.QUICK_ACCESS_ENCRYPTION_KEY = original;
});

test('rejects invalid PINs and missing keys', () => {
  const original = process.env.QUICK_ACCESS_ENCRYPTION_KEY;
  process.env.QUICK_ACCESS_ENCRYPTION_KEY = Buffer.alloc(32, 8).toString('base64');
  assert.throws(() => encryptPin('12ab'), /PIN/);
  delete process.env.QUICK_ACCESS_ENCRYPTION_KEY;
  assert.throws(() => encryptPin('1234'), /QUICK_ACCESS_ENCRYPTION_KEY/);
  if (original !== undefined) process.env.QUICK_ACCESS_ENCRYPTION_KEY = original;
});

test('normal PIN list projection never exposes stored encryption data', () => {
  const response = publicPin({ id: 4, station_name: 'Jahrgang 6', encrypted_pin: 'opaque-ciphertext', notes: '' });
  assert.deepEqual(response, { id: 4, station_name: 'Jahrgang 6', notes: '', has_pin: true });
  assert.equal(JSON.stringify(response).includes('opaque-ciphertext'), false);
});
