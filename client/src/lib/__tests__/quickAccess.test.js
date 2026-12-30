import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContactFromFreeText, detectContactDetails } from '../quickAccess.js';

test('detects multiple email addresses and formatted phone numbers', () => {
  const details = detectContactDetails('Sekretariat\nsekretariat@schule.de\n+49 (30) 123 45 67\ninfo@schule.de');
  assert.deepEqual(details.emails, ['sekretariat@schule.de', 'info@schule.de']);
  assert.deepEqual(details.phones, ['+49 (30) 123 45 67']);
});

test('builds a compatible contact without dropping free-form notes', () => {
  const contact = buildContactFromFreeText('Frau Müller\nmueller@schule.de\n030 123456\nRaum 12', 'Sekretariat');
  assert.equal(contact.name, 'Sekretariat');
  assert.equal(contact.email, 'mueller@schule.de');
  assert.equal(contact.phone, '030 123456');
  assert.equal(contact.notes, 'Frau Müller\nmueller@schule.de\n030 123456\nRaum 12');
  assert.equal(contact.category, 'school');
});

test('uses a useful first-line name when no title is supplied', () => {
  const contact = buildContactFromFreeText('Hausmeister\nNur vormittags erreichbar');
  assert.equal(contact.name, 'Hausmeister');
  assert.equal(contact.phone, '');
  assert.equal(contact.email, '');
});
