import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { detectedFileKind, safeFileName, validateFileContent } from './fileValidation.js';

export const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;
// Persist the untrusted disposition in the existing MIME field, independent of
// folder/name. Renames, moves, edit copies and versions must never promote it.
export const DOWNLOAD_ONLY_MIME = 'application/x-lehrermaps-download-only';
export const isDownloadOnly = file => file.mime_type === DOWNLOAD_ONLY_MIME;
export const isKlausurplanStore = folder => folder.subject === 'klausurplan' && folder.is_internal === 1;

export function browserFileName(name) {
  // Busboy decodes legacy multipart filename parameters as Latin-1; browsers
  // send UTF-8. Decode only a valid UTF-8 round trip, retaining legacy names.
  const value = String(name || '');
  if ([...value].some(char => char.charCodeAt(0) > 255)) return safeFileName(value);
  const bytes = Buffer.from(value, 'latin1');
  const decoded = bytes.toString('utf8');
  return safeFileName(Buffer.from(decoded, 'utf8').equals(bytes) ? decoded : value);
}

// Preserve the shared validator's signature and text/NUL rules without reading
// a potentially 300 MB file into memory. Binary signatures need only a prefix.
export async function validateStoredContent(name, filePath) {
  const { size } = await stat(filePath);
  // Let the existing validator retain its extension/name/size error ordering.
  if (!size) return validateFileContent(name, Buffer.alloc(0));
  if (size > MAX_UPLOAD_BYTES) return validateFileContent(name, Buffer.alloc(1), 0);
  let prefix = Buffer.alloc(0), containsNull = false;
  for await (const chunk of createReadStream(filePath)) {
    if (prefix.length < 64) prefix = Buffer.concat([prefix, chunk.subarray(0, 64 - prefix.length)]);
    containsNull ||= chunk.includes(0);
  }
  if (detectedFileKind(prefix) === 'text' && containsNull) prefix = Buffer.concat([prefix, Buffer.from([0])]);
  return validateFileContent(name, prefix);
}
