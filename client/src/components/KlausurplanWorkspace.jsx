import { createPortal } from '../lib/workspaceSurface';
import { useEffect, useRef, useState } from 'react';
import { getKlausurplanFolder, getFiles, uploadFile, deleteFile, renameFile, setFileTitle } from '../lib/api';
import FilePreview from './FilePreview';
import KlausurplanDocumentPreview from './KlausurplanDocumentPreview';

const DOCUMENTS = [
  { label: '1. Quartal', filename: 'Klausurplan_8_9-10_2026-27 1. Quartal.docx' },
  { label: '2. Quartal', filename: 'Klausurplan_8-9-10_2026-27 2_Quartal.docx' },
  { label: 'Q2 · 1. Quartal', filename: 'Q2-1.-Quartal.docx' },
  { label: 'Q2 · 2. Quartal', filename: 'Q2-2.-Quartal.docx' },
];

const normalize = (value) => String(value || '').normalize('NFKC').trim().toLocaleLowerCase();

export default function KlausurplanWorkspace() {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [folderId, setFolderId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [editingFile, setEditingFile] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [expandedFiles, setExpandedFiles] = useState({});
  const renameTriggerRef = useRef(null);
  const inputRef = useRef(null);
  const operationRef = useRef(false);

  const addFiles = async (event) => {
    const incoming = Array.from(event.target.files || []);
    event.target.value = '';
    if (!incoming.length || !folderId || operationRef.current) return;
    setError('');
    setStatus('');
    if (incoming.some((file) => file.size > 300 * 1024 * 1024)) {
      setError('Bitte maximal 300 MB pro Datei hinzufügen.');
      return;
    }
    operationRef.current = true;
    setBusy(true);
    const failures = [];
    let added = 0;
    for (const file of incoming) {
      setStatus(`„${file.name}“ wird hochgeladen …`);
      try {
        const uploaded = await uploadFile(folderId, file);
        setFiles((current) => [...current, uploaded]);
        added++;
      } catch (error) {
        failures.push(`${file.name}: ${error.response?.data?.error || error.message || 'Hochladen fehlgeschlagen.'}`);
      }
    }
    setError(failures.join(' '));
    setStatus(added ? `${added} Datei(en) hinzugefügt.` : '');
    operationRef.current = false;
    setBusy(false);
  };

  const removeFile = async (file) => {
    if (operationRef.current || !window.confirm(`„${file.original_name}“ wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.`)) return;
    operationRef.current = true;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await deleteFile(file.id);
      setFiles((current) => current.filter((item) => item.id !== file.id));
      setSelectedFile((current) => current?.id === file.id ? null : current);
      setEditingFile((current) => current?.file.id === file.id ? null : current);
      setStatus(`„${file.original_name}“ wurde gelöscht.`);
    } catch (error) {
      setError(error.response?.data?.error || error.message || 'Löschen fehlgeschlagen.');
    } finally {
      operationRef.current = false;
      setBusy(false);
    }
  };

  const finishRename = () => {
    setEditingFile(null);
  };

  useEffect(() => {
    if (!editingFile && !busy) renameTriggerRef.current?.focus();
  }, [editingFile, busy]);

  const saveName = async (event) => {
    event.preventDefault();
    if (!editingFile || operationRef.current) return;
    const isTitle = editingFile.mode === 'title';
    if (isTitle && (!draftName.trim() || draftName.length > 240 || /[\u0000-\u001f\u007f-\u009f]/.test(draftName))) {
      setError('Ungültiger Dokumenttitel: 1 bis 240 Zeichen, keine Steuerzeichen.');
      return;
    }
    if (!draftName.trim()) return;
    const newName = isTitle ? draftName.trim() : `${draftName.trim()}${editingFile.extension}`;
    if (newName === (isTitle ? editingFile.file.title : editingFile.file.original_name)) { finishRename(); return; }
    operationRef.current = true;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const updated = await (isTitle ? setFileTitle : renameFile)(editingFile.file.id, newName);
      setFiles((current) => current.map((file) => file.id === updated.id ? updated : file));
      setSelectedFile((current) => current?.id === updated.id ? updated : current);
      setStatus(isTitle ? `Dokumenttitel „${updated.title}“ wurde gespeichert.` : `Dokument wurde in „${updated.original_name}“ umbenannt.`);
      finishRename();
    } catch (error) {
      setError(error.response?.data?.error || error.message || (isTitle ? 'Titel konnte nicht gespeichert werden.' : 'Umbenennen fehlgeschlagen.'));
    } finally {
      operationRef.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getKlausurplanFolder()
      .then(async (folder) => ({ folder, files: await getFiles(folder.id) }))
      .then((result) => {
        if (!cancelled) { setFolderId(result.folder.id); setFiles(result.files); }
      })
      .catch(() => { if (!cancelled) setError('Klausurpläne konnten nicht geladen werden. Bitte lade die Seite erneut.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <main className="lm-klausurplan-workspace" id="main-content">
      <header>
        <p>Klausurplan</p>
        <h1>Prüfungen und Schultermine</h1>
        <span>Die Dokumente bleiben intern gespeichert und sind unabhängig von den archivierten Fachordnern verfügbar.</span>
      </header>
      <section aria-labelledby="klausurplan-documents-title">
        <div className="lm-klausurplan-section-heading">
          <h2 id="klausurplan-documents-title">Klausurdokumente</h2>
          <button className="lm-klausurplan-add" type="button" disabled={loading || busy || !folderId} onClick={() => inputRef.current?.click()}>Klausurpläne hinzufügen</button>
        </div>
        <input ref={inputRef} type="file" multiple hidden disabled={loading || busy || !folderId} onChange={addFiles} aria-label="Klausurpläne auswählen" />
        <p className="lm-klausurplan-upload-hint">Alle Dateitypen, z. B. PDF, DOCX, PNG und JPEG · Mehrfachauswahl möglich · maximal 300 MB pro Datei · Sichere Vorschau für PDF, DOCX, PNG und JPEG · Download für alle Dateien</p>
        {loading && <p role="status">Dokumente werden geladen …</p>}
        {error && <p role="alert" className="lm-klausurplan-error">{error}</p>}
        <p role="status" aria-live="polite">{status}</p>
        {!loading && folderId && files.length === 0 && <p>Noch keine Klausurpläne vorhanden.</p>}
        <div className="lm-klausurplan-document-grid" aria-busy={busy}>
          {files.filter((file) => normalize(file.original_name) !== normalize('Klausurplan_8-9-10_2026-27 2_Quartal.docx')).map((file) => {
            const document = DOCUMENTS.find((item) => normalize(item.filename) === normalize(file.original_name));
            const extensionStart = file.original_name.lastIndexOf('.');
            const title = file.title || document?.label || (extensionStart > 0 ? file.original_name.slice(0, extensionStart) : file.original_name);
            return (
              <article key={file.id} className={`lm-klausurplan-document${editingFile?.file.id === file.id ? ' is-renaming' : ''}`}>

                <div>
                  <strong>{title}</strong>
                  {expandedFiles[file.id] && (editingFile?.file.id === file.id ? (
                    <form className="lm-klausurplan-rename" onSubmit={saveName} onKeyDown={(event) => {
                      if (event.key === 'Escape' && !operationRef.current) { event.preventDefault(); finishRename(); }
                    }}>
                      <div className="lm-klausurplan-name-input">
                        <label>
                          {editingFile.mode === 'title' ? 'Dokumenttitel' : 'Dateiname'}
                          <input aria-label={editingFile.mode === 'title' ? 'Dokumenttitel' : 'Dokumentname'} value={draftName} maxLength={editingFile.mode === 'title' ? 240 : 240 - editingFile.extension.length} disabled={busy}
                            autoFocus onFocus={(event) => event.target.select()} onChange={(event) => setDraftName(event.target.value)} />
                        </label>
                        {editingFile.mode !== 'title' && <span>{editingFile.extension}</span>}
                      </div>
                      <div className="lm-klausurplan-rename-actions">
                        <button type="submit" disabled={busy || (editingFile.mode !== 'title' && !draftName.trim())} aria-label={editingFile.mode === 'title' ? 'Titel speichern' : 'Namen speichern'}>{busy ? 'Speichert …' : 'Speichern'}</button>
                        <button type="button" disabled={busy} onClick={finishRename} aria-label={editingFile.mode === 'title' ? 'Titel abbrechen' : 'Umbenennen abbrechen'}>Abbrechen</button>
                      </div>
                    </form>
                  ) : <small title={file.original_name}>{file.original_name}</small>)}
                </div>
                <button type="button" disabled={busy} aria-expanded={!!expandedFiles[file.id]} aria-controls={`document-actions-${file.id}`} onClick={() => {
                  if (editingFile?.file.id === file.id) finishRename();
                  renameTriggerRef.current = null;
                  setExpandedFiles(current => ({ ...current, [file.id]: !current[file.id] }));
                }}>edit</button>
                {expandedFiles[file.id] && <div id={`document-actions-${file.id}`} className="lm-klausurplan-document-actions">
                  <button type="button" disabled={busy} aria-label={`${file.original_name} Dokumenttitel bearbeiten`} aria-expanded={editingFile?.file.id === file.id && editingFile.mode === 'title'}
                    onClick={(event) => {
                      if (operationRef.current) return;
                      renameTriggerRef.current = event.currentTarget;
                      setEditingFile({ file, mode: 'title' });
                      setDraftName(title);
                      setError(''); setStatus('');
                    }}>Titel bearbeiten</button>
                  <button type="button" className="lm-klausurplan-rename-trigger" disabled={busy} title="Dateiname bearbeiten" aria-label={`${file.original_name} umbenennen`} aria-expanded={editingFile?.file.id === file.id}
                    onClick={(event) => {
                      if (operationRef.current) return;
                      const dot = file.original_name.lastIndexOf('.');
                      const extension = dot > 0 ? file.original_name.slice(dot) : '';
                      renameTriggerRef.current = event.currentTarget;
                      setEditingFile({ file, extension });
                      setDraftName(dot > 0 ? file.original_name.slice(0, dot) : file.original_name);
                      setError(''); setStatus('');
                    }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m16 3 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-5-5L4 14z" /></svg>
                  </button>
                  <button type="button" onClick={() => setSelectedFile(file)}>Öffnen</button>
                  <button type="button" className="lm-klausurplan-delete" disabled={busy} aria-label={`${file.original_name} löschen`} onClick={() => removeFile(file)}>Löschen</button>
                </div>}
              </article>
            );
          })}
        </div>
      </section>
      <section className="lm-klausurplan-school-calendar" aria-labelledby="school-calendar-title">
        <div className="lm-klausurplan-section-heading"><h2 id="school-calendar-title">Schulischer Terminplan</h2></div>
        <iframe src="/terminplan-schuljahr-2026-27.pdf#view=FitH" title="Terminplan Schuljahr 2026/27" />
      </section>
      {selectedFile && createPortal(
        <div className="lm-klausurplan-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedFile(null); }}>
          <section className="lm-klausurplan-preview-dialog" role="dialog" aria-modal="true" aria-label={`Klausurplan: ${selectedFile.original_name}`}>
            {selectedFile.mime_type === 'application/x-lehrermaps-download-only'
              ? <KlausurplanDocumentPreview key={selectedFile.id} file={selectedFile} onClose={() => setSelectedFile(null)} />
              : <FilePreview file={selectedFile} accent="#0F766E" onClose={() => setSelectedFile(null)} />}
          </section>
        </div>,
        document.body
      )}
    </main>
  );
}
