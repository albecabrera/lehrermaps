import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { previewKind, docxXml, PREVIEW_ERROR } from '../klausurplanPreview.js';

test('requires both allowlisted extension and matching bytes, never MIME alone', () => {
  const bytes = (...values) => new Uint8Array(values);
  assert.equal(previewKind('plan.pdf', new TextEncoder().encode('%PDF-1.7')), 'pdf');
  assert.equal(previewKind('plan.PNG', bytes(137,80,78,71,13,10,26,10)), 'png');
  for (const ext of ['jpg', 'jpeg']) assert.equal(previewKind(`plan.${ext}`, bytes(255,216,255)), 'jpeg');
  assert.equal(previewKind('plan.docx', bytes(80,75,3,4)), 'docx');
  for (const ext of ['pdf', 'docx', 'png', 'jpeg', 'html', 'svg', 'bin']) {
    assert.throws(() => previewKind(`plan.${ext}`, new TextEncoder().encode('<svg onload="alert(1)"/>')));
  }
  assert.throws(() => previewKind('plan.svg', bytes(137,80,78,71,13,10,26,10)));
});
test('DOCX stops actual inflation at 2 MiB even when both ZIP sizes are forged small', async () => {
  const zip = new JSZip();
  zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + 'x'.repeat(2 * 1024 * 1024) + '</w:document>', { createFolders: false });
  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const local = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.ok(local >= 0 && central > local);
  bytes.writeUInt32LE(128, local + 22);
  bytes.writeUInt32LE(128, central + 24);
  assert.equal((await JSZip.loadAsync(bytes)).file('word/document.xml')._data.uncompressedSize, 128, 'forged size belongs to XML, not an implicit directory');
  await assert.rejects(docxXml(bytes), { message: PREVIEW_ERROR });
});
test('DOCX allows exactly 2 MiB of decoded UTF-8 bytes, rejects one more byte', async () => {
  const wrap = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:document>';
  const xml = wrap.replace('</w:document>', 'é'.repeat(Math.floor((2 * 1024 * 1024 - Buffer.byteLength(wrap)) / 2)) + '</w:document>');
  const exact = xml + ' '.repeat(2 * 1024 * 1024 - Buffer.byteLength(xml));
  const pack = async text => {
    const zip = new JSZip(); zip.file('word/document.xml', text);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  };
  assert.equal(await docxXml(await pack(exact)), exact);
  await assert.rejects(docxXml(await pack(exact + ' ')), { message: PREVIEW_ERROR });
});
test('DOCX accepts only bounded Word XML, not arbitrary zip or DTD/HTML', async () => {
  const pack = async text => {
    const zip = new JSZip(); zip.file('word/document.xml', text);
    return zip.generateAsync({ type: 'uint8array' });
  };
  const xml = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>';
  assert.equal(await docxXml(await pack(xml)), xml);
  for (const text of ['<!DOCTYPE x><x/>', '<html/>', '']) await assert.rejects(docxXml(await pack(text)));
  await assert.rejects(docxXml(new Uint8Array([80,75,3,4])));
  await assert.rejects(docxXml(await new JSZip().generateAsync({ type: 'uint8array' })));
});
