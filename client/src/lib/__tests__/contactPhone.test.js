import test from 'node:test';
import assert from 'node:assert/strict';
import { contactPhoneHref } from '../contactPhone.js';
test('telephone links preserve leading zero and international prefixes, not unsafe schemes', () => {
  assert.equal(contactPhoneHref('0228 12345'), 'tel:022812345');
  assert.equal(contactPhoneHref('+49 (228) 123-45'), 'tel:+4922812345');
  assert.equal(contactPhoneHref('0049/228/12345'), 'tel:004922812345');
  for (const input of ['', '12', 'javascript:alert(1)', '0228 ext 12', '0228;12345']) assert.equal(contactPhoneHref(input), null);
});
