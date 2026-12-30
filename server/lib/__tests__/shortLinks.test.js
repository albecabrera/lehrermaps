import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidShortLinkCode, normalizeShortLinkUrl } from '../shortLinks.js';

test('accepts compact new codes and legacy codes, but rejects malformed paths', () => {
  assert.equal(isValidShortLinkCode('moqTLizW2CmL'), true);
  assert.equal(isValidShortLinkCode('Oss6TrFHfllMG7La'), true);
  assert.equal(isValidShortLinkCode('too-short'), false);
  assert.equal(isValidShortLinkCode('1234567890123'), false);
});

test('accepts and canonicalizes HTTP(S) URLs with or without an explicit scheme', () => {
  assert.equal(normalizeShortLinkUrl(' https://example.org/lesson?q=1#page '), 'https://example.org/lesson?q=1#page');
  assert.equal(normalizeShortLinkUrl('http://example.org/ä'), 'http://example.org/%C3%A4');
  assert.equal(normalizeShortLinkUrl('example.org/lesson?q=1#page'), 'https://example.org/lesson?q=1#page');
  assert.equal(normalizeShortLinkUrl('example.org:8443/lesson'), 'https://example.org:8443/lesson');
});

test('rejects malformed URLs, whitespace, protocol-relative, and non-HTTP(S) protocols', () => {
  for (const value of [null, '', 'https://', 'https://bad host', '//example.org', 'javascript:alert(1)', 'mailto:teacher@example.org', 'ftp://example.org', 'example.org:not-a-port']) {
    assert.equal(normalizeShortLinkUrl(value), null, String(value));
  }
});
