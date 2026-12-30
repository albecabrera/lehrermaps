import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../lib/api';
import { buildContactFromFreeText, detectContactDetails } from '../lib/quickAccess';
import { decryptVaultPassword, encryptVaultPassword, isValidVaultPin, isVaultEscapeKey } from '../lib/quickAccessVault';

const contactCategories = { accounts: 'Konten', school: 'Schule', emergency: 'Notfall', parents: 'Elternkontakte', responsibilities: 'Zuständigkeiten', other: 'Sonstiges' };
const emptyContact = { category: 'school', name: '', phone: '', email: '', class_name: '', notes: '', is_favorite: false };
const card = { background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: 'var(--radius-lg)', padding: 16 };
const control = { minHeight: 'var(--touch-target)', border: '1px solid var(--c-border)', borderRadius: 'var(--radius-md)', background: 'var(--c-surface)', color: 'var(--c-text)', padding: '8px 10px', font: 'inherit' };
const button = { ...control, cursor: 'pointer' };
const detailLabel = { color: 'var(--c-text-2)', fontSize: 12, margin: 0 };
const detailValue = { margin: 0, minWidth: 0, overflowWrap: 'anywhere' };
const formatError = (error) => error.response?.data?.error || error.message || 'Aktion fehlgeschlagen';
const extension = (name) => name.split('.').pop().toLowerCase();

function parseCsv(value) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '"') {
      if (quoted && value[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && value[index + 1] === '\n') index += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('CSV enthält nicht geschlossene Anführungszeichen');
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
function stringifyCsv(rows) {
  return rows.map((row) => row.map((cell) => /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell).join(',')).join('\r\n');
}

export default function QuickAccess() {
  const [contacts, setContacts] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [vaultItems, setVaultItems] = useState([]);
  const [tab, setTab] = useState(null);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [contact, setContact] = useState(emptyContact);
  const [editingId, setEditingId] = useState(null);
  const [contactFormOpen, setContactFormOpen] = useState(false);
  const [smartTitle, setSmartTitle] = useState('');
  const [smartInput, setSmartInput] = useState('');
  const contactFormRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [versions, setVersions] = useState([]);
  const [content, setContent] = useState('');
  const [grid, setGrid] = useState(false);
  const [csvRows, setCsvRows] = useState([]);
  const [pdfUrl, setPdfUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [vaultForm, setVaultForm] = useState({ id: null, title: '', password: '', pin: '' });
  const [vaultPasswordVisible, setVaultPasswordVisible] = useState(false);
  const [vaultPinInput, setVaultPinInput] = useState('');
  const [revealedPasswords, setRevealedPasswords] = useState({});
  const vaultTimeoutRef = useRef(null);
  const vaultPinInputRef = useRef(null);

  async function refresh() {
    const [c, d, v] = await Promise.all([api.get('/teacher-hub/contacts'), api.get('/teacher-hub/documents'), api.get('/teacher-hub/vault')]);
    setContacts(c.data); setDocuments(d.data); setVaultItems(v.data);
  }
  useEffect(() => {
    let alive = true;
    Promise.all([api.get('/teacher-hub/contacts'), api.get('/teacher-hub/documents'), api.get('/teacher-hub/vault')])
      .then(([c, d, v]) => { if (alive) { setContacts(c.data); setDocuments(d.data); setVaultItems(v.data); } })
      .catch((error) => { if (alive) setNotice(formatError(error)); });
    return () => { alive = false; };
  }, []);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);
  useEffect(() => () => { if (vaultTimeoutRef.current) window.clearTimeout(vaultTimeoutRef.current); }, []);
  useEffect(() => { if (contactFormOpen) contactFormRef.current?.scrollIntoView({ block: 'nearest' }); }, [contactFormOpen, editingId]);
  useEffect(() => {
    if (tab !== 'vault' || !Object.keys(revealedPasswords).length) return undefined;
    const onVaultEscape = (event) => {
      if (!isVaultEscapeKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      lockVault();
      window.setTimeout(() => vaultPinInputRef.current?.focus(), 0);
    };
    document.addEventListener('keydown', onVaultEscape);
    return () => document.removeEventListener('keydown', onVaultEscape);
  }, [tab, revealedPasswords]);

  const classes = useMemo(() => [...new Set(contacts.map((item) => item.class_name).filter(Boolean))].sort(), [contacts]);
  const filtered = contacts.filter((item) => (!classFilter || item.class_name === classFilter)
    && [item.name, item.category, item.class_name, item.notes, item.phone, item.email].join(' ').toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const smartDetails = useMemo(() => detectContactDetails(smartInput), [smartInput]);

  async function saveContact(event) {
    event.preventDefault(); setBusy(true); setNotice('');
    try {
      if (editingId) await api.put(`/teacher-hub/contacts/${editingId}`, contact);
      else await api.post('/teacher-hub/contacts', contact);
      setContact(emptyContact); setEditingId(null); setContactFormOpen(false); await refresh();
    } catch (error) { setNotice(formatError(error)); } finally { setBusy(false); }
  }
  async function saveSmartContact(event) {
    event.preventDefault();
    if (!smartInput.trim()) return setNotice('Bitte zuerst Informationen eingeben.');
    setBusy(true); setNotice('');
    try {
      await api.post('/teacher-hub/contacts', buildContactFromFreeText(smartInput, smartTitle));
      setSmartTitle(''); setSmartInput(''); await refresh(); setNotice('Kontakt gespeichert');
    } catch (error) { setNotice(formatError(error)); } finally { setBusy(false); }
  }
  async function changeContact(item, patch) {
    try { await api.put(`/teacher-hub/contacts/${item.id}`, { ...item, ...patch }); await refresh(); }
    catch (error) { setNotice(formatError(error)); }
  }
  async function useContact(item) {
    try { await api.post(`/teacher-hub/contacts/${item.id}/used`); await refresh(); }
    catch (error) { setNotice(formatError(error)); }
  }
  async function copy(value, item) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const textarea = document.createElement('textarea');
        textarea.value = value; textarea.setAttribute('readonly', ''); textarea.style.position = 'fixed'; textarea.style.opacity = '0';
        document.body.append(textarea); textarea.select();
        if (!document.execCommand('copy')) throw new Error('copy failed');
        textarea.remove();
      }
      if (item) await useContact(item);
      setNotice('Kopiert');
    }
    catch { setNotice('Kopieren nicht möglich. Bitte Browserberechtigung prüfen.'); }
  }
  function lockVault() {
    if (vaultTimeoutRef.current) window.clearTimeout(vaultTimeoutRef.current);
    vaultTimeoutRef.current = null;
    setVaultPinInput('');
    setRevealedPasswords({});
  }
  function scheduleVaultLock() {
    if (vaultTimeoutRef.current) window.clearTimeout(vaultTimeoutRef.current);
    vaultTimeoutRef.current = window.setTimeout(lockVault, 10_000);
  }
  function resetVaultForm() {
    setVaultForm({ id: null, title: '', password: '', pin: '' });
    setVaultPasswordVisible(false);
  }
  function editVaultItem(item) {
    setVaultForm({ id: item.id, title: item.title, password: '', pin: '' });
    setVaultPasswordVisible(false);
    setNotice('Eintrag bearbeiten. Ein leeres Kennwort lässt das bestehende Kennwort unverändert.');
  }
  function cancelVaultEdit() {
    resetVaultForm();
    setNotice('Bearbeitung abgebrochen.');
  }
  async function saveVaultItem(event) {
    event.preventDefault();
    const existing = vaultForm.id ? vaultItems.find((item) => item.id === vaultForm.id) : null;
    const changesPassword = Boolean(vaultForm.password);
    if (!vaultForm.title.trim() || (!existing && !changesPassword)) return setNotice('Bezeichnung und Kennwort erforderlich.');
    if (changesPassword && !isValidVaultPin(vaultForm.pin)) return setNotice('Für ein neues Kennwort muss der PIN aus 4 bis 12 Ziffern bestehen.');
    setBusy(true); setNotice('');
    try {
      const encrypted = changesPassword
        ? await encryptVaultPassword(vaultForm.password, vaultForm.pin)
        : { ciphertext: existing.ciphertext, iv: existing.iv, salt: existing.salt, kdf_iterations: existing.kdf_iterations };
      const payload = { title: vaultForm.title.trim(), ...encrypted };
      if (existing) await api.put(`/teacher-hub/vault/${existing.id}`, payload);
      else await api.post('/teacher-hub/vault', payload);
      resetVaultForm();
      await refresh();
      setNotice(existing ? 'Tresoreintrag aktualisiert.' : 'Kennwort sicher verschlüsselt gespeichert.');
    } catch (error) { setNotice(formatError(error)); } finally { setBusy(false); }
  }
  async function unlockVault(event) {
    event.preventDefault();
    if (!isValidVaultPin(vaultPinInput)) return setNotice('Der PIN muss aus 4 bis 12 Ziffern bestehen.');
    if (!vaultItems.length) return setNotice('Noch keine Passwörter gespeichert.');
    setBusy(true); setNotice('');
    try {
      const entries = await Promise.all(vaultItems.map(async (item) => [item.id, await decryptVaultPassword(item, vaultPinInput)]));
      setVaultPinInput('');
      setRevealedPasswords(Object.fromEntries(entries));
      scheduleVaultLock();
      setNotice('Tresor entsperrt. Die Passwörter werden 10 Sekunden angezeigt.');
    } catch { lockVault(); setNotice('PIN falsch oder verschlüsselter Eintrag beschädigt.'); } finally { setBusy(false); }
  }
  async function copyVaultPassword(item) {
    const password = revealedPasswords[item.id];
    if (!password) return setNotice('Bitte zuerst den Tresor mit dem PIN entsperren.');
    await copy(password);
    scheduleVaultLock();
  }
  async function deleteVaultItem(item) {
    if (!window.confirm(`Passwort „${item.title}“ löschen?`)) return;
    try { await api.delete(`/teacher-hub/vault/${item.id}`); await refresh(); setRevealedPasswords((current) => { const next = { ...current }; delete next[item.id]; return next; }); }
    catch (error) { setNotice(formatError(error)); }
  }
  async function uploadDocument(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return setNotice('Maximal 20 MB pro Datei');
    const form = new FormData(); form.append('file', file);
    setBusy(true); setNotice('');
    try { await api.post('/teacher-hub/documents', form); await refresh(); }
    catch (error) { setNotice(formatError(error)); } finally { setBusy(false); }
  }
  async function readDocument(doc) {
    setSelected(doc); setGrid(false); setContent(''); setCsvRows([]); setVersions([]); setNotice('');
    if (pdfUrl) setPdfUrl('');
    try {
      const list = await api.get(`/teacher-hub/documents/${doc.id}/versions`); setVersions(list.data);
      if (['txt', 'csv', 'pdf'].includes(extension(doc.name))) {
        const response = await api.get(`/teacher-hub/documents/${doc.id}/content`, { responseType: 'blob' });
        if (extension(doc.name) === 'pdf') setPdfUrl(URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' })));
        else { const value = await response.data.text(); setContent(value); if (extension(doc.name) === 'csv') setCsvRows(parseCsv(value)); }
      }
    } catch (error) { setNotice(formatError(error)); }
  }
  async function download(doc, version) {
    try {
      const response = await api.get(`/teacher-hub/documents/${doc.id}/content`, { params: { download: 1, ...(version ? { version } : {}) }, responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = doc.name; document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (error) { setNotice(formatError(error)); }
  }
  async function saveVersion(doc, file) {
    setBusy(true); setNotice('');
    try {
      if (file) {
        if (file.size > 20 * 1024 * 1024 || extension(file.name) !== extension(doc.name)) throw new Error('Dateiendung muss gleich sein und die Datei darf maximal 20 MB groß sein');
        const form = new FormData(); form.append('file', file); await api.post(`/teacher-hub/documents/${doc.id}/versions`, form);
      } else await api.post(`/teacher-hub/documents/${doc.id}/versions`, { content: grid && extension(doc.name) === 'csv' ? stringifyCsv(csvRows) : content });
      await refresh(); await readDocument({ ...doc, current_version: doc.current_version + 1 }); setNotice('Neue Version gespeichert');
    } catch (error) { setNotice(formatError(error)); } finally { setBusy(false); }
  }
  return <main className="lm-quick-access-view" style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 'clamp(16px, 3vw, 32px)', color: 'var(--c-text)' }}>
    <div style={{ maxWidth: 1100, margin: '0 auto', display: 'grid', gap: 18 }}>
      <header><div className="lm-eyebrow">LEHRERHUB</div><h1 style={{ margin: '6px 0' }}>Schnellzugriff & Dokumente</h1><p style={{ color: 'var(--c-text-2)' }}>Kontakte und Unterlagen bleiben in deinem geschützten Bereich.</p></header>
      {notice && <p role="status" style={{ ...card, borderColor: 'var(--c-accent)', margin: 0 }}>{notice}</p>}
      <nav aria-label="LehrerHub-Bereiche" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[['contacts', 'Kontakte'], ['vault', 'Passwort-Tresor'], ['documents', 'Dokumente']].map(([id, label]) => <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined} style={{ ...button, background: tab === id ? 'var(--c-accent)' : 'var(--c-surface)', color: tab === id ? 'white' : 'var(--c-text)' }}>{label}</button>)}
      </nav>
      {tab === 'contacts' ? <section style={card} aria-labelledby="quick-access-contacts-title">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
          <h2 id="quick-access-contacts-title" style={{ margin: 0 }}>Kontakte</h2>
          <button type="button" style={{ ...button, background: 'var(--c-accent)', color: 'white', borderColor: 'var(--c-accent)' }} onClick={() => { setContact(emptyContact); setEditingId(null); setContactFormOpen(true); }}>Kontakt hinzufügen</button>
        </div>
        {contactFormOpen && <form ref={contactFormRef} onSubmit={saveContact} style={{ ...card, background: 'var(--c-surface-2)', marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>{editingId ? 'Kontakt bearbeiten' : 'Kontakt hinzufügen'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
            <select aria-label="Kategorie" value={contact.category} onChange={(event) => setContact({ ...contact, category: event.target.value })} style={control}>{Object.entries(contactCategories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
            {[['name', 'Name'], ['phone', 'Telefon'], ['email', 'E-Mail'], ['class_name', 'Klasse oder Kurs'], ['notes', 'Notiz']].map(([key, label]) => <input key={key} aria-label={label} placeholder={label} required={key === 'name'} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} value={contact[key]} onChange={(event) => setContact({ ...contact, [key]: event.target.value })} style={control} />)}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button type="submit" disabled={busy} style={button}>Speichern</button><button type="button" style={button} onClick={() => { setContact(emptyContact); setEditingId(null); setContactFormOpen(false); }}>Abbrechen</button></div>
        </form>}
        <form className="lm-quick-access-capture" onSubmit={saveSmartContact}>
          <div className="lm-quick-access-capture-copy">
            <div className="lm-eyebrow">SMART CAPTURE</div>
            <h3>Alles Wichtige auf einmal erfassen</h3>
            <p>Füge Notizen, E-Mail-Adressen oder Telefonnummern einfach ein. Die erkannten Kontaktdaten werden automatisch als Kopierfelder in deiner Karte abgelegt.</p>
          </div>
          <div className="lm-quick-access-capture-fields">
            <label htmlFor="quick-access-card-title">Name der Karte <span className="lm-quick-access-optional">(optional)</span>
              <input id="quick-access-card-title" value={smartTitle} onChange={(event) => setSmartTitle(event.target.value)} placeholder="z. B. Sekretariat oder Frau Müller" style={control} maxLength={160} aria-describedby="quick-access-card-title-hint" />
              <span id="quick-access-card-title-hint" className="lm-quick-access-field-hint">Wenn leer, wird ein passender Name aus dem Inhalt übernommen.</span>
            </label>
            <label htmlFor="quick-access-card-content">Inhalt der Karte
              <textarea id="quick-access-card-content" aria-label="Inhalt der Karte" value={smartInput} onChange={(event) => setSmartInput(event.target.value)} placeholder={'Notiz, E-Mail-Adresse oder Telefonnummer eingeben oder einfügen …\n\nBeispiel: sekretariat@schule.de · +49 30 123456'} maxLength={1000} rows={4} required aria-describedby="quick-access-card-content-hint" />
              <span id="quick-access-card-content-hint" className="lm-quick-access-field-hint">E-Mail-Adressen und Telefonnummern werden automatisch als Kopierfelder erkannt.</span>
            </label>
            {(smartDetails.emails.length > 0 || smartDetails.phones.length > 0) && <div className="lm-quick-access-detections" aria-live="polite">
              <span className="lm-quick-access-detections-label">Erkannt und kopierbar</span>
              {smartDetails.emails.map((value) => <button type="button" key={`email-${value}`} onClick={() => copy(value)} className="lm-quick-access-detection lm-quick-access-detection--email" aria-label={`E-Mail ${value} kopieren`}><span aria-hidden="true">✉</span>{value}<span aria-hidden="true">⧉</span></button>)}
              {smartDetails.phones.map((value) => <button type="button" key={`phone-${value}`} onClick={() => copy(value)} className="lm-quick-access-detection lm-quick-access-detection--phone" aria-label={`Telefonnummer ${value} kopieren`}><span aria-hidden="true">☎</span>{value}<span aria-hidden="true">⧉</span></button>)}
            </div>}
            <div className="lm-quick-access-capture-actions"><span>{smartInput.length}/1000</span><button type="submit" disabled={busy || !smartInput.trim()} style={{ ...button, background: 'var(--c-accent)', color: 'white', borderColor: 'var(--c-accent)' }}>Karte erstellen</button></div>
          </div>
        </form>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}><input aria-label="Kontakte suchen" placeholder="Kontakte suchen" value={search} onChange={(event) => setSearch(event.target.value)} style={{ ...control, flex: '1 1 180px' }} /><select aria-label="Klasse oder Kurs filtern" value={classFilter} onChange={(event) => setClassFilter(event.target.value)} style={control}><option value="">Alle Klassen und Kurse</option>{classes.map((name) => <option key={name}>{name}</option>)}</select></div>
        <div className="lm-quick-access-card-grid">
          {filtered.map((item) => { const details = detectContactDetails([item.notes, item.phone, item.email].filter(Boolean).join('\n')); return <article key={item.id} className="lm-quick-access-card" style={{ ...card, padding: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8 }}>
              <div className="lm-quick-access-card-heading"><span className="lm-quick-access-card-icon" aria-hidden="true">{item.is_favorite ? '★' : '✦'}</span><div style={{ minWidth: 0 }}><strong style={{ overflowWrap: 'anywhere' }}>{item.name}</strong><div style={{ color: 'var(--c-text-2)', fontSize: 13 }}>{contactCategories[item.category] || item.category}{item.class_name ? ` · ${item.class_name}` : ''}</div></div></div>
              <button type="button" style={{ ...button, minHeight: 32, padding: '4px 8px' }} aria-label={`${item.name} ${item.is_favorite ? 'aus Favoriten entfernen' : 'favorisieren'}`} onClick={() => changeContact(item, { is_favorite: !item.is_favorite })}>{item.is_favorite ? '★' : '☆'}</button>
            </div>
            <div className="lm-quick-access-card-body">{(details.phones.length > 0 || details.emails.length > 0) && <div className="lm-quick-access-card-signals">
              {details.phones.map((value) => <div className="lm-quick-access-card-signal" key={`phone-${value}`}><span className="lm-quick-access-card-signal-label">Telefon</span><a href={`tel:${value.replace(/[^+\d]/g, '')}`} onClick={() => useContact(item)}>{value}</a><button type="button" onClick={() => copy(value, item)} aria-label={`Telefonnummer ${value} kopieren`}>Kopieren</button></div>)}
              {details.emails.map((value) => <div className="lm-quick-access-card-signal" key={`email-${value}`}><span className="lm-quick-access-card-signal-label">E-Mail</span><a href={`mailto:${encodeURIComponent(value)}`} onClick={() => useContact(item)}>{value}</a><button type="button" onClick={() => copy(value, item)} aria-label={`E-Mail-Adresse ${value} kopieren`}>Kopieren</button></div>)}
            </div>}
            {item.notes && <p className="lm-quick-access-card-notes">{item.notes}</p>}
            {!item.notes && !details.phones.length && !details.emails.length && <p className="lm-quick-access-card-empty">Noch keine Zusatzinformationen</p>}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--c-border-soft)' }}><button type="button" style={{ ...button, minHeight: 32, padding: '4px 8px' }} onClick={() => { setEditingId(item.id); setContact(item); setContactFormOpen(true); }}>Bearbeiten</button><button type="button" style={{ ...button, minHeight: 32, padding: '4px 8px' }} onClick={async () => { if (!window.confirm('Kontakt löschen?')) return; try { await api.delete(`/teacher-hub/contacts/${item.id}`); if (editingId === item.id) { setContact(emptyContact); setEditingId(null); setContactFormOpen(false); } await refresh(); } catch (error) { setNotice(formatError(error)); } }}>Löschen</button></div>
          </article>; })}
          {!filtered.length && <p style={{ color: 'var(--c-text-2)', margin: 0 }}>Keine Kontakte gefunden.</p>}
        </div>
      </section> : tab === 'vault' ? <section className="lm-quick-access-vault" style={{ ...card, background: 'linear-gradient(145deg, color-mix(in srgb, var(--c-accent) 8%, var(--c-surface)), var(--c-surface))' }} aria-labelledby="quick-access-vault-title">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 14, flexWrap: 'wrap' }}>
          <div><div className="lm-eyebrow">PRIVATE VAULT</div><h2 id="quick-access-vault-title" style={{ margin: '6px 0' }}>Passwort-Tresor</h2><p style={{ color: 'var(--c-text-2)', maxWidth: 640, marginTop: 0 }}>Passwörter werden bereits im Browser mit deinem PIN verschlüsselt. Der Server speichert ausschließlich Chiffretext und technische Metadaten.</p></div>
          {Object.keys(revealedPasswords).length > 0 && <button type="button" style={{ ...button, borderColor: 'var(--c-accent)' }} onClick={lockVault}>Sofort ausblenden</button>}
        </header>
        <form onSubmit={saveVaultItem} style={{ ...card, marginTop: 14, background: 'var(--c-surface-2)' }}>
          <h3 style={{ marginTop: 0 }}>{vaultForm.id ? 'Tresoreintrag bearbeiten' : 'Neues Kennwort speichern'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
            <label>Bezeichnung<input required value={vaultForm.title} onChange={(event) => setVaultForm({ ...vaultForm, title: event.target.value })} placeholder="z. B. Schulportal" style={control} maxLength={160} /></label>
            <label>Kennwort / Passwort<div style={{ display: 'flex', gap: 6 }}><input name="password" required={!vaultForm.id} type={vaultPasswordVisible ? 'text' : 'password'} autoComplete="new-password" value={vaultForm.password} onChange={(event) => setVaultForm({ ...vaultForm, password: event.target.value })} placeholder={vaultForm.id ? 'Leer lassen = bestehendes Kennwort behalten' : 'Kennwort eingeben'} style={{ ...control, flex: 1, minWidth: 0 }} maxLength={4000} aria-describedby={vaultForm.id ? 'quick-access-vault-edit-hint' : undefined} /><button type="button" style={{ ...button, minHeight: 40, padding: '8px 10px' }} onClick={() => setVaultPasswordVisible((visible) => !visible)} aria-pressed={vaultPasswordVisible} aria-label={vaultPasswordVisible ? 'Kennwort ausblenden' : 'Kennwort anzeigen'}>{vaultPasswordVisible ? 'Verbergen' : 'Anzeigen'}</button></div></label>
            <label>PIN (4–12 Ziffern){vaultForm.id && !vaultForm.password ? ' – nur bei neuem Kennwort' : ''}<input required={Boolean(vaultForm.password)} type="password" inputMode="numeric" autoComplete="new-password" value={vaultForm.pin} onChange={(event) => setVaultForm({ ...vaultForm, pin: event.target.value.replace(/\D/g, '').slice(0, 12) })} placeholder="Eigener PIN" style={control} minLength={4} maxLength={12} /></label>
          </div>
          {vaultForm.id && <p id="quick-access-vault-edit-hint" style={{ color: 'var(--c-text-2)', fontSize: 12, margin: '10px 0 0' }}>Das Kennwortfeld ist absichtlich leer. Trage ein neues Kennwort ein, wenn du es ändern möchtest. Der Server erhält nur den verschlüsselten Wert.</p>}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button type="submit" disabled={busy} style={{ ...button, background: 'var(--c-accent)', color: 'white', borderColor: 'var(--c-accent)' }}>{vaultForm.id ? 'Änderungen speichern' : 'Verschlüsselt speichern'}</button>{vaultForm.id && <button type="button" disabled={busy} style={button} onClick={cancelVaultEdit}>Abbrechen</button>}</div>
        </form>
        {vaultItems.length > 0 && <>
          <form onSubmit={unlockVault} style={{ ...card, marginTop: 14, display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 220px' }}>PIN zum Anzeigen<input ref={vaultPinInputRef} type="password" inputMode="numeric" autoComplete="current-password" value={vaultPinInput} onChange={(event) => setVaultPinInput(event.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="PIN eingeben" style={{ ...control, width: '100%', boxSizing: 'border-box' }} aria-describedby="quick-access-vault-escape-hint" /></label>
            <button type="submit" disabled={busy || !vaultPinInput} style={{ ...button, background: 'var(--c-accent)', color: 'white', borderColor: 'var(--c-accent)' }}>Kurz anzeigen</button>
            <span id="quick-access-vault-escape-hint" style={{ flexBasis: '100%', color: 'var(--c-text-2)', fontSize: 12 }}>Esc blendet die Passwörter sofort aus und sperrt den Tresor wieder.</span>
          </form>
          <div className="lm-quick-access-vault-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 14 }}>
            {vaultItems.map((item) => { const revealed = revealedPasswords[item.id]; return <article key={item.id} style={{ ...card, padding: 0, overflow: 'hidden' }}><div style={{ padding: 16 }}><div style={{ color: 'var(--c-text-2)', fontSize: 12 }}>GESCHÜTZTER EINTRAG</div><h3 style={{ margin: '6px 0 14px', overflowWrap: 'anywhere' }}>{item.title}</h3><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><code style={{ filter: revealed ? 'none' : 'blur(5px)', userSelect: revealed ? 'text' : 'none', overflowWrap: 'anywhere' }}>{revealed || 'Kennwort verborgen'}</code><span aria-hidden="true">🔒</span></div></div><div style={{ display: 'flex', gap: 8, padding: '10px 16px', borderTop: '1px solid var(--c-border-soft)' }}><button type="button" disabled={!revealed} style={{ ...button, minHeight: 34, padding: '4px 10px' }} onClick={() => copyVaultPassword(item)}>Kopieren</button><button type="button" style={{ ...button, minHeight: 34, padding: '4px 10px' }} onClick={() => editVaultItem(item)}>Bearbeiten</button><button type="button" style={{ ...button, minHeight: 34, padding: '4px 10px' }} onClick={() => deleteVaultItem(item)}>Löschen</button></div></article>; })}
          </div>
        </>}
        {!vaultItems.length && <p style={{ ...card, marginTop: 14, color: 'var(--c-text-2)' }}>Noch keine Passwörter gespeichert.</p>}
      </section> : tab === 'documents' ? <><section style={card}><h2 style={{ marginTop: 0 }}>Dokumente</h2><label style={{ ...button, display: 'inline-block' }}>Datei hochladen<input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={uploadDocument} disabled={busy} style={{ display: 'block', maxWidth: '100%', marginTop: 8 }} /></label><p style={{ color: 'var(--c-text-2)' }}>PDF, Office, CSV und Text · maximal 20 MB. Office-Dateien lokal bearbeiten und als neue Version hochladen.</p><div style={{ display: 'grid', gap: 8 }}>{documents.map((doc) => <div key={doc.id} style={{ ...card, padding: 12, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><div><strong>{doc.name}</strong><div style={{ color: 'var(--c-text-2)' }}>Version {doc.current_version}{doc.category ? ` · ${doc.category}` : ''}</div></div><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}><button style={button} type="button" onClick={() => readDocument(doc)}>Öffnen</button><button style={button} type="button" onClick={() => download(doc)}>Download</button><button style={button} type="button" onClick={async () => { if (!window.confirm('Dokument und alle Versionen löschen?')) return; try { await api.delete(`/teacher-hub/documents/${doc.id}`); if (selected?.id === doc.id) setSelected(null); await refresh(); } catch (error) { setNotice(formatError(error)); } }}>Löschen</button></div></div>)}{!documents.length && <p>Noch keine Dokumente.</p>}</div></section>
        {selected && <section style={card}><h2 style={{ marginTop: 0, overflowWrap: 'anywhere' }}>{selected.name}</h2><label>Kategorie / Ordner <input style={control} defaultValue={selected.category} key={selected.id} onBlur={async (event) => { try { await api.patch(`/teacher-hub/documents/${selected.id}`, { category: event.target.value }); await refresh(); } catch (error) { setNotice(formatError(error)); } }} /></label>
          {extension(selected.name) === 'pdf' && <>{pdfUrl && <iframe title={`PDF ${selected.name}`} src={pdfUrl} style={{ width: '100%', height: 'min(70vh, 700px)', border: '1px solid var(--c-border)', marginTop: 12 }} />}<p>PDFs können hier angezeigt und versioniert, aber nicht browsernativ bearbeitet werden.</p></>}
          {['txt', 'csv'].includes(extension(selected.name)) && <><div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>{extension(selected.name) === 'csv' && <button style={button} type="button" onClick={() => { if (grid) setContent(stringifyCsv(csvRows)); else { try { setCsvRows(parseCsv(content)); } catch (error) { setNotice(error.message); return; } } setGrid(!grid); }}>{grid ? 'Textansicht' : 'Tabellenraster'}</button>}</div>{grid && extension(selected.name) === 'csv' ? <div style={{ overflowX: 'auto' }}><table><tbody>{csvRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, columnIndex) => <td key={columnIndex}><input aria-label={`Zeile ${rowIndex + 1}, Spalte ${columnIndex + 1}`} style={{ ...control, minWidth: 110 }} value={cell} onChange={(event) => setCsvRows((previous) => previous.map((r, i) => i === rowIndex ? r.map((c, j) => j === columnIndex ? event.target.value : c) : r))} /></td>)}</tr>)}</tbody></table><button style={button} type="button" onClick={() => setCsvRows([...csvRows, Array(Math.max(1, ...csvRows.map((row) => row.length))).fill('')])}>Zeile hinzufügen</button></div> : <textarea aria-label="Dokumenttext" value={content} onChange={(event) => setContent(event.target.value)} rows={12} style={{ ...control, width: '100%', boxSizing: 'border-box', resize: 'vertical' }} />}<button type="button" disabled={busy} style={{ ...button, marginTop: 8 }} onClick={() => saveVersion(selected)}>Als neue Version speichern</button></>}
          {['doc', 'docx', 'xls', 'xlsx'].includes(extension(selected.name)) && <p>Office-Datei herunterladen, lokal bearbeiten und anschließend die neue Version hochladen.</p>}
          <div style={{ marginTop: 14 }}><label>Neue Dateiversion auswählen <input type="file" accept={`.${extension(selected.name)}`} disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) saveVersion(selected, file); }} /></label></div><h3>Versionen</h3><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{versions.map((version) => <button key={version.id} type="button" style={button} onClick={() => download(selected, version.version_number)}>Version {version.version_number} herunterladen</button>)}</div>
        </section>}
      </> : null}
    </div>
  </main>;
}
