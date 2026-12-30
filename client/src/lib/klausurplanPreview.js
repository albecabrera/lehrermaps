import JSZip from 'jszip';

export const PREVIEW_LIMIT = 20 * 1024 * 1024;
export const PREVIEW_ERROR = 'Keine sichere Vorschau verfügbar. Bitte die Datei herunterladen.';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// Extension selects a decoder; it never establishes trust or changes stored provenance.
export function previewKind(name, bytes) {
  const ext = name.split('.').pop().toLowerCase();
  const starts = values => values.every((value, index) => bytes[index] === value);
  if (ext === 'pdf' && starts([37,80,68,70,45])) return 'pdf';
  if (ext === 'png' && starts([137,80,78,71,13,10,26,10])) return 'png';
  if (['jpg', 'jpeg'].includes(ext) && starts([255,216,255])) return 'jpeg';
  if (ext === 'docx' && starts([80,75,3,4])) return 'docx';
  throw new Error(PREVIEW_ERROR);
}

export async function docxXml(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file('word/document.xml');
  // Metadata is only an early rejection; enforce the cap on actual inflated bytes too.
  // No relationships, media, HTML altChunks or styles are loaded.
  const limit = 2 * 1024 * 1024;
  if (!entry || entry._data.uncompressedSize > limit) throw new Error(PREVIEW_ERROR);
  const data = await new Promise((resolve, reject) => {
    const stream = entry.internalStream('uint8array');
    let chunks = []; let size = 0; let stopped = false;
    stream.on('data', chunk => {
      if (stopped) return;
      if (chunk.byteLength > limit - size) {
        stopped = true; stream.pause(); chunks = [];
        reject(new Error(PREVIEW_ERROR));
        return;
      }
      size += chunk.byteLength; chunks.push(chunk);
    }).on('error', error => {
      if (stopped) return;
      stopped = true; chunks = []; reject(error);
    }).on('end', () => {
      if (stopped) return;
      stopped = true;
      const result = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
      chunks = []; resolve(result);
    }).resume();
  });
  const xml = new TextDecoder().decode(data);
  if (!xml.includes(WORD_NS) || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error(PREVIEW_ERROR);
  return xml;
}

export function wordBlocks(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const body = doc.getElementsByTagNameNS(WORD_NS, 'body')[0];
  if (doc.getElementsByTagName('parsererror').length || !body) throw new Error(PREVIEW_ERROR);
  const text = node => [...node.getElementsByTagNameNS(WORD_NS, 't')].map(t => t.textContent).join('');
  const children = (node, name) => [...node.children].filter(n => n.namespaceURI === WORD_NS && n.localName === name);
  const blocks = [...body.children].flatMap(node => {
    if (node.namespaceURI !== WORD_NS) return [];
    if (node.localName === 'p') return [{ text: text(node) }];
    if (node.localName === 'tbl') return [{ rows: children(node, 'tr').map(row => children(row, 'tc').map(text)) }];
    return [];
  });
  if (!blocks.some(b => b.text?.trim() || b.rows?.some(r => r.some(t => t.trim())))) throw new Error(PREVIEW_ERROR);
  return blocks;
}
