import { useEffect, useRef, useState } from 'react';
import api from '../lib/api';
import { contactPhoneHref } from '../lib/contactPhone';
import { prepareContactPhoto } from '../lib/contactPhoto';

const contactNotes = (notes = '') => notes.replace(/Aus Foto übertragen\./g, '').trim();
const empty = () => ({ id: crypto.randomUUID(), student: '', schoolClass: '6d', birthDate: '', guardians: '', address: '', phones: [], source: null, review: false, notes: '', photo: '' });
export default function Contacts({ onClose }) {
  const dialog = useRef(null);
  const returnFocus = useRef(null);
  const capability = useRef(null);
  const lockGeneration = useRef(0);
  const mounted = useRef(true);
  const controller = useRef(new AbortController());
  const sourceUrl = useRef(null);
  const [status, setStatus] = useState(null);
  const [records, setRecords] = useState([]);
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [image, setImage] = useState(null);

  const revoke = (token) => {
    if (token) api.post('/contacts/lock', {}, { headers: { 'X-Contacts-Unlock': token } }).catch(() => {});
  };
  const lock = () => {
    lockGeneration.current += 1;
    const token = capability.current;
    capability.current = null;
    setExpiresAt(0); setRecords([]); setEditing(null); setImage(null); setQuery(''); setCode(''); setConfirm('');
    if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
    sourceUrl.current = null;
    revoke(token);
  };
  const request = async (method, url, data, extra = {}) => {
    const generation = lockGeneration.current;
    const token = capability.current;
    try {
      const response = await api.request({ method, url: `/contacts${url}`, data, signal: controller.current.signal, headers: { 'X-Contacts-Unlock': token || '' }, ...extra });
      return response.data;
    } catch (err) {
      if (err.response?.status === 423 && generation === lockGeneration.current && token === capability.current) lock();
      throw err;
    }
  };
  useEffect(() => {
    mounted.current = true;
    controller.current = new AbortController();
    returnFocus.current ||= document.activeElement;
    dialog.current.showModal();
    api.get('/contacts/status', { signal: controller.current.signal }).then(({ data }) => {
      if (mounted.current) setStatus(data);
    }).catch((err) => { if (mounted.current && err.code !== 'ERR_CANCELED') setError(err.response?.data?.error || 'Kontakte konnten nicht geladen werden.'); });
    const hide = () => { if (document.hidden) lock(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      mounted.current = false;
      lockGeneration.current += 1;
      controller.current.abort();
      const token = capability.current;
      capability.current = null;
      revoke(token);
      if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
      document.removeEventListener('visibilitychange', hide);
      dialog.current?.close();
      returnFocus.current?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (!expiresAt) return undefined;
    const timer = window.setTimeout(() => { lock(); setError('Freigabe abgelaufen. Bitte erneut entsperren.'); }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiresAt]);
  const run = async (action) => {
    setBusy(true); setError('');
    try { await action(); } catch (err) { if (mounted.current) setError(err.response?.data?.error || err.message || 'Aktion fehlgeschlagen.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  const unlock = (event) => {
    event.preventDefault();
    if (busy) return;
    const generation = lockGeneration.current;
    if (!status.configured && code !== confirm) { setError('Die Codes stimmen nicht überein.'); return; }
    run(async () => {
      const access = await request('post', status.configured ? '/unlock' : '/setup', { code });
      if (!mounted.current || generation !== lockGeneration.current || document.hidden) {
        if (mounted.current) { setCode(''); setConfirm(''); setStatus({ configured: true }); }
        revoke(access.capability);
        return;
      }
      capability.current = access.capability;
      setCode(''); setConfirm(''); setStatus({ configured: true });
      setExpiresAt(access.expiresAt);
      const data = await request('get', '/');
      if (mounted.current && generation === lockGeneration.current && capability.current === access.capability && !document.hidden) setRecords(data.records);
    });
  };
  const save = (event) => {
    event.preventDefault();
    if (busy) return;
    const generation = lockGeneration.current;
    const token = capability.current;
    run(async () => {
      const next = { ...editing, phones: editing.phoneText.split('\n').map((phone) => phone.trim()).filter(Boolean) };
      delete next.phoneText;
      if (next.phones.some((phone) => !contactPhoneHref(phone))) throw new Error('Bitte gültige Telefonnummern eintragen, eine Nummer pro Zeile.');
      const updated = records.some((record) => record.id === next.id) ? records.map((record) => record.id === next.id ? next : record) : [...records, next];
      await request('put', '/', { records: updated });
      if (mounted.current && generation === lockGeneration.current && capability.current === token && !document.hidden) { setRecords(updated); setEditing(null); }
    });
  };
  const remove = (record) => {
    if (busy || !window.confirm(`Kontakt von ${record.student} wirklich löschen?`)) return;
    const generation = lockGeneration.current;
    const token = capability.current;
    run(async () => {
      const updated = records.filter((item) => item.id !== record.id);
      await request('put', '/', { records: updated });
      if (mounted.current && generation === lockGeneration.current && capability.current === token && !document.hidden) {
        setRecords(updated);
        setEditing((current) => current?.id === record.id ? null : current);
      }
    });
  };
  const uploadPhoto = (file) => {
    if (!file || busy) return;
    const generation = lockGeneration.current;
    const id = editing.id;
    run(async () => {
      const photo = await prepareContactPhoto(file);
      if (mounted.current && generation === lockGeneration.current && !document.hidden) {
        setEditing((current) => current?.id === id ? { ...current, photo } : current);
      }
    });
  };
  const source = (id) => {
    const generation = lockGeneration.current;
    const token = capability.current;
    return run(async () => {
      const blob = await request('get', `/sources/${id}`, undefined, { responseType: 'blob' });
      if (!mounted.current || generation !== lockGeneration.current || capability.current !== token || !token || document.hidden) return;
      if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
      sourceUrl.current = URL.createObjectURL(blob);
      setImage(sourceUrl.current);
    });
  };
  const edit = (record) => setEditing({ ...record, phoneText: record.phones.join('\n') });
  const filtered = records.filter((record) => `${record.student} ${record.guardians} ${record.address} ${record.schoolClass}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <dialog ref={dialog} className="lm-contacts-dialog lm-modal-surface" aria-labelledby="contacts-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="lm-contacts-toolbar">
      <div><h2 id="contacts-title">Kontakte</h2><p>Schüleradressen · Klasse 6d · 2026/27</p></div>
      <button className="lm-button lm-button-secondary" onClick={onClose}>Schließen & sperren</button>
    </header>
    {error && <p role="alert" className="lm-contacts-error">{error}</p>}
    {!expiresAt ? <form onSubmit={unlock} className="lm-contacts-gate">
      <h3>{status?.configured ? 'Kontakte entsperren' : 'Zugangscode einrichten'}</h3>
      <p>{status?.configured ? 'Gib deinen sechsstelligen Code ein. Die Freigabe gilt für fünf Minuten.' : 'Lege einen eigenen sechsstelligen Code fest. Dieser schützt die Kontaktdaten zusätzlich zur Anmeldung.'}</p>
      {status?.retryAfter > 0 && <p>Nach zu vielen Versuchen bitte 15 Minuten warten.</p>}
      <label>Zugangscode<input type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} autoComplete="off" required value={code} onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ''))} /></label>
      {!status?.configured && <label>Code bestätigen<input type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" required value={confirm} onChange={(event) => setConfirm(event.target.value.replace(/[^0-9]/g, ''))} /></label>}
      <button className="lm-button lm-button-primary" disabled={busy || !status}>{busy ? 'Bitte warten…' : status?.configured ? 'Entsperren' : 'Code speichern & öffnen'}</button>
    </form> : <>
      <div className="lm-contacts-toolbar lm-contacts-search-toolbar">
        <label className="lm-contacts-search">Kontakte suchen<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button className="lm-button lm-button-secondary" onClick={() => edit(empty())} disabled={busy}>Kontakt hinzufügen</button>
      </div>
      <p>{records.length} Kontakte</p>
      <div className="lm-contacts-toolbar">
        <button className="lm-button lm-button-secondary" disabled={busy} onClick={() => source(1)}>Original: Seite 1</button>
        <button className="lm-button lm-button-secondary" disabled={busy} onClick={() => source(2)}>Original: Seite 2</button>
      </div>
      {image && <section><button className="lm-button lm-button-secondary" onClick={() => { setImage(null); URL.revokeObjectURL(sourceUrl.current); sourceUrl.current = null; }}>Original schließen</button><img className="lm-contacts-source" src={image} alt="Geschützte Schüleradressentabelle zum Abgleich" /></section>}
      {editing && <form className="lm-contacts-editor" onSubmit={save}>
        <h3>Kontakt bearbeiten</h3>
        <label>Profilfoto<input type="file" accept="image/*" disabled={busy} onChange={(event) => { uploadPhoto(event.target.files?.[0]); event.target.value = ''; }} /></label>
        {editing.photo && <div><img className="lm-contact-avatar" src={editing.photo} alt="Profilfoto-Vorschau" /><button type="button" className="lm-button lm-button-secondary" disabled={busy} onClick={() => setEditing({ ...editing, photo: '' })}>Foto entfernen</button></div>}
        {[['student', 'Schüler/in'], ['schoolClass', 'Klasse'], ['birthDate', 'Geburtsdatum'], ['guardians', 'Erziehungsberechtigte'], ['address', 'Anschrift'], ['phoneText', 'Telefonnummern (eine pro Zeile)'], ['notes', 'Prüfhinweise']].map(([field, label]) => <label key={field}>{label}<textarea value={editing[field] || ''} maxLength={2000} required={field === 'student'} rows={['guardians', 'address', 'phoneText'].includes(field) ? 2 : 1} onChange={(event) => setEditing({ ...editing, [field]: event.target.value })} /></label>)}
        <label className="lm-contacts-review"><input type="checkbox" checked={editing.review} onChange={(event) => setEditing({ ...editing, review: event.target.checked })} /> Noch am Original zu prüfen</label>
        <div className="lm-contacts-toolbar"><button className="lm-button lm-button-primary" disabled={busy}>Speichern</button><button type="button" className="lm-button lm-button-secondary" onClick={() => setEditing(null)}>Abbrechen</button></div>
      </form>}
      <div className="lm-contacts-grid">{filtered.map((record) => <article key={record.id} className="lm-contact-card" aria-label={`Kontakt von ${record.student}`}>
        <div className="lm-contact-student">{record.photo ? <img className="lm-contact-avatar" src={record.photo} alt={`Profilfoto von ${record.student}`} /> : <span className="lm-contact-avatar lm-contact-avatar--fallback" aria-label="Noch kein Profilfoto">{record.student.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('')}</span>}<div><h3>{record.student}</h3><small>geb. am {record.birthDate || '—'}</small><div aria-label="Telefonnummern der Eltern">{record.phones.map((phone, index) => <a key={index} href={contactPhoneHref(phone)} aria-label={`${phone} anrufen`} className="lm-contacts-phone">{phone}</a>)}</div></div></div>
        <dl className="lm-contact-details">{[['Klasse', record.schoolClass], ['Erziehungsberechtigte', record.guardians], ['Anschrift', record.address]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
        {contactNotes(record.notes) && <div className="lm-contact-notes"><p>{contactNotes(record.notes)}</p></div>}
        <div className="lm-contact-actions"><button className="lm-button lm-button-secondary" disabled={busy} onClick={() => edit(record)}>{record.review ? 'Prüfen' : 'Bearbeiten'}</button><button type="button" className="lm-button lm-button-secondary" disabled={busy} onClick={() => remove(record)}>Löschen</button></div>
      </article>)}</div>
      {!filtered.length && <p>Keine Kontakte gefunden.</p>}
    </>}
  </dialog>;
}
