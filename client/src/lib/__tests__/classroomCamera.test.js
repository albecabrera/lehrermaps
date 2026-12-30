import test from 'node:test';
import assert from 'node:assert/strict';
import { ClassroomCameraSession } from '../classroomCamera.js';

function stream() {
  const track = { stopped: false, stop() { this.stopped = true; }, addEventListener(_name, callback) { this.ended = callback; } };
  return { track, getTracks: () => [track], getVideoTracks: () => [track] };
}
test('camera starts without audio, switches devices and stops old tracks', async () => {
  const streams = [stream(), stream()];
  const calls = [];
  const session = new ClassroomCameraSession({ getUserMedia: async (options) => { calls.push(options); return streams.shift(); } });
  const first = await session.start();
  assert.deepEqual(calls[0], { audio: false, video: { facingMode: 'environment' } });
  await session.start('rear');
  assert.equal(first.track.stopped, true);
  assert.deepEqual(calls[1].video, { deviceId: { exact: 'rear' } });
  session.stop();
});
test('late camera permission cannot revive a closed session', async () => {
  let grant;
  const late = stream();
  const session = new ClassroomCameraSession({ getUserMedia: () => new Promise((resolve) => { grant = resolve; }) });
  const pending = session.start();
  session.stop();
  grant(late);
  assert.equal(await pending, null);
  assert.equal(late.track.stopped, true);
});
test('late failure from an older request does not stop a newer camera', async () => {
  let rejectOld;
  const newer = stream();
  let calls = 0;
  const session = new ClassroomCameraSession({ getUserMedia: () => {
    calls++;
    return calls === 1 ? new Promise((_resolve, reject) => { rejectOld = reject; }) : Promise.resolve(newer);
  } });
  const old = session.start().catch((error) => error);
  assert.equal(await session.start('new'), newer);
  rejectOld(new Error('Old device disconnected'));
  assert.match((await old).message, /Old device/);
  assert.equal(session.stream, newer);
  assert.equal(newer.track.stopped, false);
  session.stop();
});
