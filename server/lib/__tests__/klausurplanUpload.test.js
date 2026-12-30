import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import http from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Never load deployed configuration or open deployed data, even during imports.
dotenv.config = () => ({ parsed: {} });
const scratch = mkdtempSync(path.join(tmpdir(), 'klausurplan-test-'));
process.env.SQLITE_PATH = path.join(scratch, 'test.sqlite');
process.env.STORAGE_DIR = path.join(scratch, 'storage');
process.env.JWT_SECRET = 'isolated-klausurplan-test-secret';
// Exercise the additive migration against the pre-title files schema.
const legacy = new DatabaseSync(process.env.SQLITE_PATH);
legacy.exec(`CREATE TABLE files (id INTEGER PRIMARY KEY, folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE, original_name TEXT NOT NULL, stored_name TEXT NOT NULL, mime_type TEXT, size_bytes INTEGER, uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, timer_minutes INTEGER, is_shared INTEGER NOT NULL DEFAULT 0, due_at TEXT, is_public INTEGER NOT NULL DEFAULT 0, public_token TEXT, material_role TEXT NOT NULL DEFAULT 'other', version_group_id TEXT, version_number INTEGER NOT NULL DEFAULT 1, is_current_version INTEGER NOT NULL DEFAULT 1)`);
legacy.close();
const { default: pool, initSchema } = await import('../../db.js');
await initSchema();
const { default: filesRouter } = await import('../../routes/files.js');
const { default: foldersRouter } = await import('../../routes/folders.js');
const app = express(); app.use(express.json());
app.use('/api/files', filesRouter); app.use('/api/folders', foldersRouter);
const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const token = jwt.sign({ role: 'lehrer' }, process.env.JWT_SECRET);
const call = (url, options = {}) => fetch(`${origin}/api${url}`, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
const jsonCall = (url, method, body) => call(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const upload = (folder, name, bytes, mime = 'application/octet-stream', auth = token, route = '/files/upload') => {
  const form = new FormData(); form.append('folder_id', String(folder)); form.append('file', new Blob([bytes], { type: mime }), name);
  return call(route, { method: 'POST', body: form, headers: { Authorization: auth ? `Bearer ${auth}` : '' } });
};
const listing = async id => { const r = await call(`/files/${id}`); assert.equal(r.status, 200); return r.json(); };
const disk = () => ['uploads', 'staging'].map(dir => readdirSync(path.join(process.env.STORAGE_DIR, dir)).sort());
const download = async (file, bytes, route = 'download') => {
  const r = await call(`/files/${route}/${file.id}`);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/octet-stream');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('content-disposition'), `attachment; filename*=UTF-8''${encodeURIComponent(file.original_name)}`);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), bytes);
};
const rejected = async (folder, request, status, error) => {
  const before = await listing(folder), stored = disk();
  const response = await request(); assert.equal(response.status, status); assert.deepEqual(await response.json(), { error });
  assert.deepEqual(await listing(folder), before); assert.deepEqual(disk(), stored);
};
// Real streaming multipart, without allocating a 300 MB fixture in memory.
async function largeUpload(folder, size) {
  const boundary = 'isolated-klausurplan-boundary';
  const request = http.request(`${origin}/api/files/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/form-data; boundary=${boundary}` } });
  const responsePromise = once(request, 'response');
  const write = async bytes => { if (!request.write(bytes)) await once(request, 'drain'); };
  await write(`--${boundary}\r\nContent-Disposition: form-data; name="folder_id"\r\n\r\n${folder}\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="large.bin"\r\nContent-Type: application/octet-stream\r\n\r\n`);
  const chunk = Buffer.alloc(1024 * 1024, 0xab);
  for (let sent = 0; sent < size; sent += chunk.length) await write(chunk.subarray(0, Math.min(chunk.length, size - sent)));
  request.end(`\r\n--${boundary}--\r\n`);
  const [response] = await responsePromise; const chunks = [];
  for await (const chunk of response) chunks.push(chunk);
  return { status: response.statusCode, json: async () => JSON.parse(Buffer.concat(chunks)) };
}

test('authenticated Klausurplan multipart accepts any bytes and preserves download-only provenance', async t => {
  try {
    const folder = await (await call('/folders/klausurplan')).json();
    const regularResponse = await jsonCall('/folders', 'POST', { subject: 'test', group_name: 'Test', name: 'Regular' });
    assert.equal(regularResponse.status, 201); const regular = await regularResponse.json();
    const bytes = Buffer.from([0, 255, 1, 60, 115, 99, 114, 105, 112, 116, 62]);
    await t.test('authentication and missing/archived destination leave files unchanged', async () => {
      await rejected(folder.id, () => upload(folder.id, 'unauthorized.bin', bytes, undefined, null), 401, 'Nicht autorisiert');
      await rejected(folder.id, () => upload(999999, 'missing.bin', bytes), 404, 'Zielordner nicht gefunden');
      const [archived] = await pool.execute("INSERT INTO folders (subject, group_name, name, is_archived) VALUES ('test', 'Test', 'Archived', 1)");
      await rejected(folder.id, () => upload(archived.insertId, 'archived.bin', bytes), 404, 'Zielordner nicht gefunden');
    });
    let arbitrary;
    await t.test('PDF DOCX PNG JPEG JPG unknown binary extensionless and browser Unicode names', async () => {
      for (const name of ['plan.pdf', 'plan.docx', 'plan.png', 'plan.jpeg', 'plan.jpg', 'plan.unknown', 'README', 'Pausenaufsichten_-_18_03_24_A\u0308nderungen.pdf']) {
        const r = await upload(folder.id, name, bytes, 'text/html'); assert.equal(r.status, 201, name);
        const file = await r.json(); assert.equal(file.title, null); assert.equal(file.original_name, name.normalize('NFC')); assert.equal(file.mime_type, 'application/x-lehrermaps-download-only');
        await download(file, bytes); await download(file, bytes, 'view'); arbitrary = file;
        assert.equal((await call(`/files/preview/${file.id}`)).status, 415);
        assert.equal((await call(`/files/open/${file.id}`)).status, 415);
      }
      assert.equal((await listing(folder.id)).length, 8);
    });
    await t.test('document title is independent, validated before mutations, and persists through schema initialization', async () => {
      const before = { ...arbitrary }, stored = disk();
      const r = await jsonCall(`/files/${arbitrary.id}`, 'PUT', { title: '  Klausurplan Herbst  ' });
      assert.equal(r.status, 200); arbitrary = await r.json();
      assert.deepEqual(arbitrary, { ...before, title: 'Klausurplan Herbst' });
      assert.deepEqual(disk(), stored); await download(arbitrary, bytes);
      await initSchema();
      assert.deepEqual((await listing(folder.id)).find(f => f.id === arbitrary.id), arbitrary);
      for (const title of [null, 42, {}, [], '', '   ', 'bad\u0000title', 'bad\n title', 'bad\u007ftitle', 'bad\u0085title', 'x'.repeat(241)]) {
        await rejected(folder.id, () => jsonCall(`/files/${arbitrary.id}`, 'PUT', { title, original_name: 'must-not-change.pdf', folder_id: regular.id, material_role: 'exam' }), 400, 'Ungültiger Dokumenttitel: 1 bis 240 Zeichen, keine Steuerzeichen.');
      }
      const boundary = await jsonCall(`/files/${arbitrary.id}`, 'PUT', { title: 'x'.repeat(240) });
      assert.equal(boundary.status, 200); arbitrary = await boundary.json(); assert.equal(arbitrary.title.length, 240);
      assert.equal(arbitrary.original_name, before.original_name); await download(arbitrary, bytes);
    });
    await t.test('move and rename cannot enable inline MIME or conversion', async () => {
      const r = await jsonCall(`/files/${arbitrary.id}`, 'PUT', { folder_id: regular.id, original_name: 'renamed.docx' });
      assert.equal(r.status, 200); arbitrary = await r.json();
      assert.equal(arbitrary.title, 'x'.repeat(240)); assert.equal(arbitrary.original_name, 'renamed.docx'); assert.equal(arbitrary.folder_id, regular.id);
      const role = await jsonCall(`/files/${arbitrary.id}`, 'PUT', { material_role: 'exam' });
      assert.equal(role.status, 200); arbitrary = await role.json(); assert.equal(arbitrary.material_role, 'exam'); assert.equal(arbitrary.title, 'x'.repeat(240));
      await download(arbitrary, bytes, 'view');
      assert.equal((await call(`/files/preview/${arbitrary.id}`)).status, 415);
      assert.equal((await call(`/files/open/${arbitrary.id}`)).status, 415);
    });
    await t.test('version and edit-copy routes retain download-only provenance', async () => {
      assert.equal((await call(`/files/${arbitrary.id}/edit-copy`, { method: 'POST' })).status, 200);
      const copy = await call(`/files/${arbitrary.id}/edit-copy/download`);
      assert.equal(copy.headers.get('content-type'), 'application/octet-stream'); assert.equal(copy.headers.get('x-content-type-options'), 'nosniff');
      assert.deepEqual(Buffer.from(await copy.arrayBuffer()), bytes);
      const r = await upload(regular.id, 'edited.docx', bytes, 'text/html', token, `/files/${arbitrary.id}/versions/commit`);
      assert.equal(r.status, 201); const version = await r.json(); await download(version, bytes, 'view');
      assert.equal(version.title, arbitrary.title); assert.equal(version.original_name, arbitrary.original_name);
      assert.equal((await call(`/files/preview/${version.id}`)).status, 415);
      const versions = await (await call(`/files/${version.id}/versions`)).json(); assert.equal(versions.length, 2);
      assert.equal(versions.filter(v => v.is_current_version).length, 1);
      const copyVersion = await call(`/files/${version.id}/edit-copy`, { method: 'POST' }); assert.equal(copyVersion.status, 200);
      const committed = await call(`/files/${version.id}/versions/commit`, { method: 'POST' }); assert.equal(committed.status, 201);
      const copyCommitted = await committed.json(); assert.equal(copyCommitted.title, arbitrary.title);
      await download(copyCommitted, bytes, 'view');
      await download(arbitrary, bytes, 'view');
      assert.deepEqual(readdirSync(path.join(process.env.STORAGE_DIR, 'staging')), []);
    });
    await t.test('regular and non-internal lookalike folders remain strict; valid PDF preserved', async () => {
      const [lookalike] = await pool.execute("INSERT INTO folders (subject, group_name, name) VALUES ('klausurplan', 'Test', 'Klausurplan')");
      for (const id of [regular.id, lookalike.insertId]) {
        await rejected(id, () => upload(id, 'blocked.bin', bytes), 400, 'Dateityp .bin nicht erlaubt');
        await rejected(id, () => upload(id, 'spoof.pdf', bytes, 'application/pdf'), 400, 'Dateiinhalt stimmt nicht mit der Endung überein');
        await rejected(id, () => upload(id, 'mime.pdf', Buffer.from('%PDF-1.4'), 'text/html'), 400, 'MIME-Typ stimmt nicht mit der Dateiendung überein');
      }
      await rejected(regular.id, () => upload(regular.id, 'nul.txt', Buffer.concat([Buffer.alloc(128, 65), Buffer.from([0])]), 'text/plain'), 400, 'Dateiinhalt stimmt nicht mit der Endung überein');
      const r = await upload(regular.id, 'valid.pdf', Buffer.from('%PDF-1.4'), 'application/pdf'); assert.equal(r.status, 201);
      const file = await r.json(); const view = await call(`/files/view/${file.id}`);
      assert.equal(view.headers.get('content-type'), 'application/pdf'); assert.match(view.headers.get('content-disposition'), /^inline;/); assert.equal(await view.text(), '%PDF-1.4');
      const version = await upload(regular.id, 'valid.pdf', Buffer.from('%PDF-1.5'), 'application/pdf', token, `/files/${file.id}/versions/commit`);
      assert.equal(version.status, 201); const updated = await version.json(); assert.equal(updated.version_number, 2);
      const versionsBefore = await (await call(`/files/${updated.id}/versions`)).json();
      await rejected(regular.id, () => upload(regular.id, 'invalid.pdf', bytes, 'application/pdf', token, `/files/${updated.id}/versions/commit`), 400, 'Dateiinhalt stimmt nicht mit der Endung überein');
      assert.deepEqual(await (await call(`/files/${updated.id}/versions`)).json(), versionsBefore);
    });
    await t.test('existing Druckfertig octet-stream files keep inline viewing and strict version validation', async () => {
      const response = await jsonCall('/folders', 'POST', { subject: 'system', group_name: 'Test', name: 'Druckfertig' });
      assert.equal(response.status, 201); const printReady = await response.json();
      const created = await upload(printReady.id, 'legacy.pdf', Buffer.from('%PDF-1.4'));
      assert.equal(created.status, 201); const file = await created.json();
      const view = await call(`/files/view/${file.id}`);
      assert.equal(view.status, 200);
      assert.match(view.headers.get('content-disposition'), /^inline;/);
      assert.equal(await view.text(), '%PDF-1.4');
      await rejected(printReady.id, () => upload(printReady.id, 'legacy.pdf', bytes, 'application/pdf', token, `/files/${file.id}/versions/commit`), 400, 'Dateiinhalt stimmt nicht mit der Endung überein');
    });
    await t.test('300 MB boundary is accepted; one byte over returns exact error without side effects', async () => {
      const r = await largeUpload(folder.id, 300 * 1024 * 1024); assert.equal(r.status, 201); assert.equal((await r.json()).size_bytes, 300 * 1024 * 1024);
      await rejected(folder.id, () => largeUpload(folder.id, 300 * 1024 * 1024 + 1), 413, 'Datei zu groß — max. 300 MB');
    });
  } finally {
    await new Promise(resolve => server.close(resolve)); pool.end(); rmSync(scratch, { recursive: true, force: true });
  }
});
