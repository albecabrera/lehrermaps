import test from 'node:test';
import assert from 'node:assert/strict';
import { takeRecoveryFragment, captureBlocked, suspendForCredentials, releaseCredentials, subscribeSecurityModal } from '../securityModal.js';
import { PresentifyCapture } from '../presentifyCapture.js';
test('recovery secret immediately removed and malformed grants rejected', () => {
  const token = 'a'.repeat(43); let replaced;
  const history = { replaceState: (_, __, url) => { replaced = url; } };
  assert.equal(takeRecoveryFragment({ pathname: '/', search: '?view=tools', hash: `#password-recovery=${token}` }, history), token);
  assert.equal(replaced, '/?view=tools');
  assert.equal(takeRecoveryFragment({ pathname: '/', search: '', hash: '#password-recovery=invalid' }, history), null);
  assert.equal(replaced, '/');
});
test('credential suspension stops existing capture synchronously and blocks all new capture', async () => {
  let stopped = 0, requested = 0;
  const capture = new PresentifyCapture({ surface: {}, overlays: {}, mediaDevices: { getDisplayMedia: () => { requested++; } } });
  capture.stream = { getTracks: () => [{ stop: () => stopped++ }] };
  const unsubscribe = subscribeSecurityModal((blocked) => { if (blocked) capture.stop(); });
  suspendForCredentials(); assert.equal(captureBlocked(), true); assert.equal(stopped, 1);
  await assert.rejects(capture.start()); await assert.rejects(capture.snapshot()); assert.equal(requested, 0);
  releaseCredentials(); assert.equal(captureBlocked(), false); assert.equal(capture.stream, null); unsubscribe();
});
test('permission granted after credential suspension is stopped before frames are consumed', async () => {
  let allow, stopped = 0;
  const capture = new PresentifyCapture({ surface: {}, overlays: {}, mediaDevices: { getDisplayMedia: () => new Promise((resolve) => { allow = resolve; }) } });
  const starting = capture.start();
  const unsubscribe = subscribeSecurityModal((blocked) => { if (blocked) capture.stop(); });
  suspendForCredentials();
  allow({ getTracks: () => [{ stop: () => stopped++ }] });
  await assert.rejects(starting); assert.equal(stopped, 1); assert.equal(capture.video, null);
  releaseCredentials(); unsubscribe();
});
