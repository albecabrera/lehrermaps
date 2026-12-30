import test from 'node:test';
import assert from 'node:assert/strict';
import { PresentifyCapture } from '../presentifyCapture.js';

function fixture({ identity = true, restricted = false } = {}) {
  globalThis.location = { origin: 'https://fixture.example' };
  const state = { stopped: 0, frames: 0, videos: 0, config: null, options: null, events: {} };
  const track = { getCaptureHandle: () => identity ? { origin: location.origin, handle: state.config.handle } : { origin: location.origin, handle: 'other-tab' }, getSettings: () => ({ displaySurface: 'browser' }), stop: () => state.stopped++, addEventListener: (name, fn) => { state.events[name] = fn; } };
  if (restricted) { globalThis.RestrictionTarget = { fromElement: async (element) => element }; track.restrictTo = async () => {}; } else delete globalThis.RestrictionTarget;
  globalThis.document = { createElement: (kind) => { if (kind === 'video') { state.videos++; return { muted: false, videoWidth: 800, videoHeight: 600, play: async () => {}, pause: () => {}, requestVideoFrameCallback: (fn) => { state.frames++; queueMicrotask(fn); } }; } return { width: 0, height: 0, getContext: () => ({ drawImage: () => { if (state.failDraw) throw new Error('protected'); } }) }; } };
  globalThis.requestAnimationFrame = (fn) => queueMicrotask(fn);
  const mediaDevices = { setCaptureHandleConfig: (config) => { state.config = config; }, getDisplayMedia: async (options) => { state.options = options; return { getTracks: () => [track], getVideoTracks: () => [track] }; } };
  const overlays = { style: { visibility: 'visible' } };
  const capture = new PresentifyCapture({ surface: {}, overlays, mediaDevices, onEnded: () => { state.ended = true; } });
  return { capture, state, track, overlays };
}
test('unverifiable tab is stopped before any video or frame is consumed', async () => {
  const { capture, state } = fixture({ identity: false });
  await assert.rejects(capture.start(), /aktuellen LehrerMaps-Tab/);
  assert.equal(state.stopped, 1); assert.equal(state.videos, 0); assert.equal(state.frames, 0); assert.equal(capture.stream, null);
});
test('verified self tab offers only clean snapshots without element restriction', async () => {
  const { capture, state, overlays } = fixture();
  assert.equal(await capture.start(), 'snapshot'); assert.equal(state.options.audio, false);
  const snapshot = await capture.snapshot(); assert.equal(snapshot.width, 800); assert.equal(overlays.style.visibility, 'visible');
  assert.equal(state.frames, 3); capture.dispose(); assert.equal(state.stopped, 1); assert.equal(capture.video, null); assert.equal(state.config.handle, '');
});
test('successful self-only element restriction permits live rendering without nonce identity', async () => {
  const { capture, overlays } = fixture({ identity: false, restricted: true });
  assert.equal(await capture.start(), 'live'); await capture.snapshot(); assert.equal(overlays.style.visibility, 'visible'); capture.stop();
});
test('clean snapshot restores overlays even if drawing the frame fails', async () => {
  const { capture, state, overlays } = fixture(); await capture.start(); state.failDraw = true;
  await assert.rejects(capture.snapshot(), /protected/); assert.equal(overlays.style.visibility, 'visible'); capture.stop();
});
test('source switch or user ending capture stops streams and clears video immediately', async () => {
  const { capture, state, track } = fixture(); await capture.start(); track.getCaptureHandle = () => ({ handle: 'different', origin: location.origin }); state.events.capturehandlechange();
  assert.equal(capture.video, null); assert.equal(capture.stream, null); assert.equal(state.stopped, 1); assert.equal(state.ended, true);
});
test('permission completion after disposal does not leak a newly granted stream', async () => {
  const { capture, state, track } = fixture(); let grant;
  capture.mediaDevices.getDisplayMedia = () => new Promise((resolve) => { grant = resolve; });
  const pending = capture.start(); capture.dispose(); grant({ getTracks: () => [track], getVideoTracks: () => [track] });
  await assert.rejects(pending, /abgebrochen/); assert.equal(state.stopped, 1); assert.equal(state.videos, 0);
});

test('restriction failure safely downgrades only a nonce-verified current tab', async () => {
  const { capture, track } = fixture({ restricted: true });
  track.restrictTo = async () => { throw new Error('restriction unavailable'); };
  assert.equal(await capture.start(), 'snapshot'); capture.stop();
});

test('snapshot revalidates source before consuming frames even without source-change event', async () => {
  const { capture, track, state } = fixture(); await capture.start(); const frames = state.frames;
  track.getCaptureHandle = () => ({ origin: location.origin, handle: 'switched' });
  await assert.rejects(capture.snapshot(), /Quelle geändert/); assert.equal(state.frames, frames); assert.equal(capture.video, null);
});
