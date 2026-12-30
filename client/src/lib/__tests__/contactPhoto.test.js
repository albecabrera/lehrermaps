import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareContactPhoto, validContactPhoto } from '../contactPhoto.js';

const JPEG = 'data:image/jpeg;base64,/9j/AA==';

function withCanvas(run, { context = true, data = JPEG } = {}) {
  const previous = globalThis.document;
  const calls = [];
  globalThis.document = { createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => context ? {
      fillRect: (...args) => calls.push(['fillRect', ...args]),
      drawImage: (...args) => calls.push(['drawImage', ...args]),
      set fillStyle(value) { calls.push(['fillStyle', value]); },
    } : null,
    toDataURL: () => data,
  }) };
  return Promise.resolve().then(() => run(calls)).finally(() => { globalThis.document = previous; });
}

test('accepts only bounded embedded raster data URLs', () => {
  assert.equal(validContactPhoto(JPEG), true);
  assert.equal(validContactPhoto('data:image/png;base64,iVBORw0KGgoAAA='), true);
  assert.equal(validContactPhoto('data:image/webp;base64,UklGRAAA='), true);
  assert.equal(validContactPhoto('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(validContactPhoto('data:image/jpeg;base64,AAAA'), false);
});

test('uses createImageBitmap and produces a square JPEG thumbnail', async () => {
  const previous = globalThis.createImageBitmap;
  let closed = false;
  globalThis.createImageBitmap = async () => ({ width: 300, height: 200, close: () => { closed = true; } });
  try {
    await withCanvas(async (calls) => {
      assert.equal(await prepareContactPhoto({ type: 'image/png', size: 5 }), JPEG);
      assert.ok(calls.some(([name]) => name === 'drawImage'));
    });
    assert.equal(closed, true);
  } finally { globalThis.createImageBitmap = previous; }
});

test('falls back to Image decoding for mobile formats when bitmap decoding fails', async () => {
  const previous = { bitmap: globalThis.createImageBitmap, Image: globalThis.Image, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  let revoked = 0;
  globalThis.createImageBitmap = async () => { throw new Error('unsupported'); };
  globalThis.Image = class {
    width = 400;
    height = 300;
    set src(value) { this.value = value; queueMicrotask(() => this.onload()); }
  };
  URL.createObjectURL = () => 'blob:photo';
  URL.revokeObjectURL = () => { revoked += 1; };
  try {
    await withCanvas(async () => assert.equal(await prepareContactPhoto({ type: 'image/heic', name: 'photo.heic', size: 10 }), JPEG));
    assert.equal(revoked, 1);
  } finally {
    globalThis.createImageBitmap = previous.bitmap;
    globalThis.Image = previous.Image;
    URL.createObjectURL = previous.create;
    URL.revokeObjectURL = previous.revoke;
  }
});

test('reports unsupported images, missing canvas, oversize, and bad output clearly', async () => {
  await assert.rejects(prepareContactPhoto({ type: 'application/pdf', name: 'x.pdf', size: 1 }), /Bild bis 10 MB/);
  await assert.rejects(prepareContactPhoto({ type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 }), /Bild bis 10 MB/);

  const previousBitmap = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => ({ width: 20, height: 20, close() {} });
  try {
    await withCanvas(async () => assert.rejects(prepareContactPhoto({ type: 'image/jpeg', size: 1 }), /Bildverarbeitung/), { context: false });
    await withCanvas(async () => assert.rejects(prepareContactPhoto({ type: 'image/jpeg', size: 1 }), /nicht verarbeitet/), { data: 'data:image/jpeg;base64,AAAA' });
  } finally { globalThis.createImageBitmap = previousBitmap; }
});
