import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('all three click & teach books use the bundled publisher logo', async () => {
  const app = await readFile(new URL('../../pages/App.jsx', import.meta.url), 'utf8');
  for (const id of ['5-6', '7-8', '9-10']) {
    const entry = app.split('\n').find((line) => line.includes(`id: 'click-and-teach-${id}'`));
    assert.ok(entry);
    assert.match(entry, /iconSrc: '\/assets\/click-teach-publisher-logo.png'/);
  }
  assert.doesNotMatch(app, /https:\/\/www.click-and-teach.de\/img\/CCBLogo.png/);
  const image = await readFile(new URL('../../../public/assets/click-teach-publisher-logo.png', import.meta.url));
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(image.readUInt32BE(16) > 0);
  assert.ok(image.readUInt32BE(20) > 0);
  const worker = await readFile(new URL('../../../public/service-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /'\/assets\/click-teach-publisher-logo.png'/);
});
