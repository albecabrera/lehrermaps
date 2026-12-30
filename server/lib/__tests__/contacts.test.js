import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { ContactsVault, validateContacts } from '../contacts.js';

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'contacts-test-'));
  let now = 1000;
  const vault = new ContactsVault({ directory: dir, key: randomBytes(32), clock: () => now });
  return { vault, dir, advance: (ms) => { now += ms; }, cleanup: () => { vault.close(); rmSync(dir, { recursive: true, force: true }); } };
}
test('setup requires six ASCII digits and is atomic; capabilities bind to JWT and expire', async () => {
  const f = fixture();
  try {
    await assert.rejects(f.vault.setup('123', 'a'), { status: 400 });
    const access = await f.vault.setup('012345', 'jwt-a');
    await assert.rejects(f.vault.setup('123456', 'jwt-a'), { status: 409 });
    assert.equal(f.vault.authorized(access.capability, 'jwt-a'), true);
    assert.equal(f.vault.authorized(access.capability, 'jwt-b'), false);
    f.advance(300001);
    assert.equal(f.vault.authorized(access.capability, 'jwt-a'), false);
    const next = await f.vault.unlock('012345', 'jwt-a');
    f.vault.lock(next.capability, 'jwt-a');
    assert.equal(f.vault.authorized(next.capability, 'jwt-a'), false);
  } finally { f.cleanup(); }
});
test('wrong codes are forbidden and persisted lockout survives reopening', async () => {
  const f = fixture();
  try {
    await f.vault.setup('123456', 'a');
    for (let n = 0; n < 4; n++) await assert.rejects(f.vault.unlock('999999', 'a'), { status: 403 });
    await assert.rejects(f.vault.unlock('999999', 'a'), { status: 429 });
    await assert.rejects(f.vault.unlock('123456', 'a'), { status: 429 });
    assert.ok(f.vault.status().retryAfter > 0);
    const another = new ContactsVault({ directory: f.dir, key: f.vault.key, clock: () => 1000 });
    try { await assert.rejects(another.unlock('123456', 'a'), { status: 429 }); } finally { another.close(); }
    f.advance(900001);
    assert.ok((await f.vault.unlock('123456', 'a')).capability);
  } finally { f.cleanup(); }
});
test('contact payload is authenticated encrypted at rest and rejects malformed input', () => {
  const f = fixture();
  try {
    const data = [{ id: 'synthetic', student: 'Synthetic pupil', schoolClass: '6d', birthDate: '01.01.2015', guardians: 'Example parent', address: 'Example street', phones: ['0228 123456'], review: true, source: 1 }];
    f.vault.save(data);
    assert.deepEqual(f.vault.read(), data);
    assert.equal(readFileSync(path.join(f.dir, 'contacts.sqlite')).includes(Buffer.from('Synthetic pupil')), false);
    assert.throws(() => f.vault.save([{ student: 'bad', phones: ['javascript:alert(1)'] }]), { status: 400 });
  } finally { f.cleanup(); }
});
test('concurrent first setup admits only one code and unlocking revokes earlier capabilities', async () => {
  const f = fixture();
  try {
    const results = await Promise.allSettled([f.vault.setup('111111', 'a'), f.vault.setup('222222', 'a')]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.find((result) => result.status === 'rejected').reason.status, 409);
    const winner = results[0].status === 'fulfilled' ? '111111' : '222222';
    const previous = results.find((result) => result.status === 'fulfilled').value;
    const next = await f.vault.unlock(winner, 'a');
    assert.equal(f.vault.authorized(previous.capability, 'a'), false);
    assert.equal(f.vault.authorized(next.capability, 'a'), true);
  } finally { f.cleanup(); }
});
test('authenticated encryption rejects damaged ciphertext', () => {
  const f = fixture();
  try {
    f.vault.save([]);
    const encrypted = f.vault.db.prepare('SELECT encrypted FROM payload WHERE id=1').get().encrypted;
    const parts = encrypted.split('.');
    const bytes = Buffer.from(parts[2], 'base64'); bytes[0] ^= 1; parts[2] = bytes.toString('base64');
    f.vault.db.prepare('UPDATE payload SET encrypted=? WHERE id=1').run(parts.join('.'));
    assert.throws(() => f.vault.read());
  } finally { f.cleanup(); }
});

test('profile photos stay encrypted, remain optional for old contacts and reject unsafe or oversized input', () => {
  const f = fixture();
  try {
    const record = { id: 'photo', student: 'Synthetic pupil', schoolClass: '', birthDate: '', guardians: '', address: '', phones: [], review: false, source: null };
    f.vault.save([record]);
    const photo = 'data:image/jpeg;base64,/9j/AA==';
    f.vault.save([{ ...record, photo }]);
    assert.equal(f.vault.read()[0].photo, photo);
    const reopened = new ContactsVault({ directory: f.dir, key: f.vault.key });
    try { assert.equal(reopened.read()[0].photo, photo); } finally { reopened.close(); }
    assert.equal(readFileSync(path.join(f.dir, 'contacts.sqlite')).includes(Buffer.from(photo)), false);
    for (const invalid of [null, 123, 'https://example.com/photo.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,' + 'A'.repeat(32768)]) {
      assert.throws(() => f.vault.save([{ ...record, photo: invalid }]), { status: 400 });
    }
    const largePhoto = 'data:image/jpeg;base64,/9j/' + 'A'.repeat(32000);
    assert.throws(() => validateContacts(Array.from({ length: 31 }, (_, index) => ({ ...record, id: String(index), photo: largePhoto }))), { status: 400 });
    assert.equal(f.vault.read()[0].photo, photo, 'invalid writes preserve previous data');
  } finally { f.cleanup(); }
});
