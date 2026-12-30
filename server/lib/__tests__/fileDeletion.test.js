import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Set isolated configuration before any router or database import.
dotenv.config = () => ({ parsed: {} });
const scratch = mkdtempSync(path.join(tmpdir(), 'file-deletion-test-'));
process.env.SQLITE_PATH = path.join(scratch, 'test.sqlite');
process.env.STORAGE_DIR = path.join(scratch, 'storage');
process.env.JWT_SECRET = 'isolated-file-deletion-test-secret';
const { default: pool, initSchema } = await import('../../db.js');
await initSchema();
const { default: filesRouter } = await import('../../routes/files.js');
const { default: foldersRouter } = await import('../../routes/folders.js');
const app = express();
app.use(express.json());
app.use('/api/files', filesRouter);
app.use('/api/folders', foldersRouter);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const token = jwt.sign({ role: 'lehrer' }, process.env.JWT_SECRET);
const call = (url, options = {}) => fetch(`${origin}/api${url}`, {
  ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers },
});
const listing = async id => {
  const response = await call(`/files/${id}`);
  assert.equal(response.status, 200);
  return response.json();
};
const bytes = Buffer.from([0, 255, 1, 60, 115, 99, 114, 105, 112, 116, 62]);
const checkDownload = async file => {
  const response = await call(`/files/download/${file.id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
};

test('file deletion preserves authorization and recovers a removed staging directory', async t => {
  try {
    const folderResponse = await call('/folders/klausurplan');
    assert.equal(folderResponse.status, 200);
    const folder = await folderResponse.json();
    for (const missingStaging of [false, true]) {
      await t.test(missingStaging ? 'delete after staging disappears' : 'normal delete', async () => {
        const form = new FormData();
        form.append('folder_id', String(folder.id));
        form.append('file', new Blob([bytes]), 'known-body.bin');
        const uploaded = await call('/files/upload', { method: 'POST', body: form });
        assert.equal(uploaded.status, 201);
        const file = await uploaded.json();
        const before = await listing(folder.id);
        assert.deepEqual(before.find(row => row.id === file.id), file);
        await checkDownload(file);
        const rejected = await call(`/files/${file.id}`, { method: 'DELETE', headers: { Authorization: '' } });
        assert.equal(rejected.status, 401);
        assert.deepEqual(await rejected.json(), { error: 'Nicht autorisiert' });
        assert.deepEqual(await listing(folder.id), before);
        await checkDownload(file);
        if (missingStaging) rmSync(path.join(process.env.STORAGE_DIR, 'staging'), { recursive: true });
        const response = await call(`/files/${file.id}`, { method: 'DELETE' });
        const body = await response.json();
        assert.equal(response.status, 200, JSON.stringify(body));
        assert.deepEqual(body, { ok: true });
        assert.deepEqual(await listing(folder.id), before.filter(row => row.id !== file.id));
        const download = await call(`/files/download/${file.id}`);
        assert.equal(download.status, 404);
        assert.deepEqual(await download.json(), { error: 'Datei nicht gefunden' });
      });
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    pool.end();
    rmSync(scratch, { recursive: true, force: true });
  }
});
