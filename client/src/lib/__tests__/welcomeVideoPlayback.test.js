import test from 'node:test';
import assert from 'node:assert/strict';
import { watchWelcomeVideos } from '../welcomeVideoPlayback.js';

const flush = () => new Promise(resolve => setImmediate(resolve));
function setup({ hidden = false, failure } = {}) {
  const doc = new EventTarget();
  doc.visibilityState = hidden ? 'hidden' : 'visible';
  const win = new EventTarget();
  let observer;
  win.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; observer = this; }
    observe() {}
    disconnect() { this.disconnected = true; }
  };
  const video = new EventTarget();
  Object.assign(video, {
    paused: true, calls: 0, failure,
    play() {
      this.calls++;
      assert.equal(this.defaultMuted, true);
      assert.equal(this.muted, true);
      assert.equal(this.playsInline, true);
      if (this.failure) return Promise.reject(this.failure);
      this.paused = false;
      return Promise.resolve();
    },
    pause() { this.paused = true; },
  });
  const reports = [];
  const controller = watchWelcomeVideos([video], blocked => reports.push(blocked), { document: doc, window: win });
  return { doc, win, video, reports, controller, get observer() { return observer; } };
}

test('starts muted inline playback on mount', async () => {
  const state = setup();
  await flush();
  assert.equal(state.video.calls, 1);
  assert.equal(state.video.paused, false);
  assert.deepEqual(state.reports, [false]);
  state.controller.stop();
});

test('defers hidden launches and retries after foreground, app restore and focus', async () => {
  const state = setup({ hidden: true });
  assert.equal(state.video.calls, 0);
  state.doc.visibilityState = 'visible';
  state.doc.dispatchEvent(new Event('visibilitychange'));
  await flush();
  assert.equal(state.video.calls, 1);
  for (const event of ['pageshow', 'focus']) {
    state.video.pause();
    state.win.dispatchEvent(new Event(event));
    await flush();
  }
  assert.equal(state.video.calls, 3);
  state.controller.stop();
});

test('recovers aborted startup on media readiness and visibility without timer polling', async () => {
  const state = setup({ failure: { name: 'AbortError' } });
  await flush();
  assert.deepEqual(state.reports, []);
  state.video.failure = null;
  state.video.dispatchEvent(new Event('loadeddata'));
  state.video.dispatchEvent(new Event('canplay'));
  await flush();
  assert.equal(state.video.calls, 2, 'pending attempts are not duplicated');
  state.video.pause();
  state.observer.callback([{ target: state.video, isIntersecting: true }]);
  await flush();
  assert.equal(state.video.calls, 3);
  state.controller.stop();
});

test('reports policy denial and retries synchronously from a manual gesture', async () => {
  const state = setup({ failure: { name: 'NotAllowedError' } });
  await flush();
  assert.deepEqual(state.reports, [true]);
  state.video.failure = null;
  state.controller.retry();
  assert.equal(state.video.calls, 2, 'play is called inside the gesture, without awaiting');
  await flush();
  assert.deepEqual(state.reports, [true, false]);
  state.controller.stop();
});

test('cleanup pauses media, removes recovery listeners and ignores late rejections', async () => {
  const state = setup();
  await flush();
  state.video.pause();
  let reject;
  state.video.play = () => new Promise((resolve, rejectPromise) => { reject = rejectPromise; });
  state.controller.retry();
  state.controller.stop();
  reject({ name: 'NotAllowedError' });
  await flush();
  assert.deepEqual(state.reports, [false]);
  assert.equal(state.video.paused, true);
  assert.equal(state.observer.disconnected, true);
  state.video.play = () => assert.fail('play after cleanup');
  state.win.dispatchEvent(new Event('pageshow'));
  state.video.dispatchEvent(new Event('canplay'));
  state.controller.retry();
});
