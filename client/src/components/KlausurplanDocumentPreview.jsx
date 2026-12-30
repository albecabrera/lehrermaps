import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { downloadFile } from '../lib/api';
import { PREVIEW_ERROR, PREVIEW_LIMIT, previewKind, docxXml, wordBlocks } from '../lib/klausurplanPreview';
import '../styles/klausurplanPreview.css';

pdfjs.GlobalWorkerOptions.workerSrc = worker;

export default function KlausurplanDocumentPreview({ file, onClose }) {
  const content = useRef(null);
  const close = useRef(null);
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus();
    return () => previous?.isConnected && previous.focus();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false; let objectUrl; let task;
    const renders = [];
    setState({ loading: true });
    content.current.replaceChildren();
    (async () => {
      const response = await fetch(downloadFile(file.id), { credentials: 'same-origin', signal: controller.signal });
      if (!response.ok || Number(response.headers.get('Content-Length')) > PREVIEW_LIMIT) throw new Error();
      const reader = response.body.getReader(); const chunks = []; let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > PREVIEW_LIMIT) throw new Error();
          chunks.push(value);
        }
      } finally { await reader.cancel(); }
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
      const kind = previewKind(file.original_name, bytes);
      if (disposed) return;
      if (kind === 'pdf') {
        task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, enableXfa: false, useSystemFonts: false });
        const pdf = await task.promise;
        if (pdf.numPages > 100) throw new Error();
        for (let n = 1; n <= pdf.numPages; n++) {
          if (disposed) return;
          const page = await pdf.getPage(n);
          if (disposed) return;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(1.5, 1000 / Math.max(base.width, base.height)) });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width; canvas.height = viewport.height;
          canvas.setAttribute('aria-label', `PDF Seite ${n}`);
          content.current.append(canvas);
          const render = page.render({ canvasContext: canvas.getContext('2d'), viewport }); renders.push(render);
          await render.promise;
          canvas.dataset.rendered = 'true';
        }
      } else if (kind === 'docx') {
        const blocks = wordBlocks(await docxXml(bytes));
        if (!disposed) setState({ blocks });
        return;
      } else {
        objectUrl = URL.createObjectURL(new Blob([bytes], { type: `image/${kind}` }));
        const image = new Image(); image.alt = file.original_name; image.src = objectUrl;
        await image.decode();
        if (image.naturalWidth * image.naturalHeight > 40_000_000) throw new Error();
        if (disposed) return;
        image.dataset.rendered = 'true'; content.current.append(image);
      }
      if (!disposed) setState({});
    })().catch(() => {
      if (!disposed) { content.current.replaceChildren(); setState({ error: true }); }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      task?.destroy();
    });
    return () => {
      disposed = true; controller.abort(); renders.forEach(render => render.cancel());
      task?.destroy(); if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file.id, file.original_name]);

  return <div className="lm-kp-safe-preview" onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
    if (event.key === 'Tab') {
      const controls = [...event.currentTarget.querySelectorAll('button,a')];
      const next = (controls.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
      event.preventDefault(); controls[next].focus();
    }
  }}>
    <header><h2>{file.original_name}</h2><button ref={close} type="button" onClick={onClose}>Schließen</button></header>
    <div className="lm-kp-safe-preview-body">
      {state.loading && <p role="status">Vorschau wird geladen …</p>}
      {state.error && <p role="alert">{PREVIEW_ERROR}</p>}
      {state.blocks && <><p>Vereinfachte Textvorschau · Bilder und Verknüpfungen werden nicht geladen.</p>{state.blocks.map((block, i) => block.rows
        ? <table key={i}><tbody>{block.rows.map((row, j) => <tr key={j}>{row.map((cell, k) => <td key={k}>{cell}</td>)}</tr>)}</tbody></table>
        : <p key={i}>{block.text}</p>)}</>}
      <div ref={content} />
    </div>
    <footer><a href={downloadFile(file.id)} target="_blank" rel="noreferrer">Herunterladen</a><small>Lokale Vorschau bis 20 MB · PDF bis 100 Seiten. Das Original bleibt unverändert.</small></footer>
  </div>;
}
