import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from '../lib/workspaceSurface';
import { DEFAULT_SHORTCUTS, PRESENTIFY_ACTION_NAMES, readSettings, shortcutFor } from '../lib/presentify';
import { APP_BINDINGS, appShortcutFor, readAppBindings, saveShortcut, shortcutConflict, shortcutLabel, SHORTCUTS_CHANGED } from '../lib/keyboardShortcuts';
import './KeyboardHelp.css';

const CATEGORIES = ['App & Navigation', 'Dateien & Vorschau', 'Presentify'];
const FIXED = [
  { id: 'alias', category: CATEGORIES[0], label: 'Tastenkürzel anzeigen', chord: '?', note: 'Fester Hilfe-Alias' },
  { id: 'arrows', category: CATEGORIES[1], label: 'Ordner auswählen', chord: '↑ / ↓', note: 'Feste Navigation' },
  { id: 'space', category: CATEGORIES[1], label: 'Vorschau oder Ordner öffnen', chord: 'Leertaste', note: 'Feste Navigation' },
  { id: 'enter', category: CATEGORIES[1], label: 'Dateivorschau im Vollbild öffnen', chord: 'Enter', note: 'Feste Navigation' },
  { id: 'delete', category: CATEGORIES[1], label: 'Geöffnete Datei löschen', chord: 'Delete', note: 'Feste Navigation' },
  { id: 'escape', category: CATEGORIES[1], label: 'Dialog oder Vorschau schließen', chord: 'Esc', note: 'Feste Navigation' },
  { id: 'group', category: CATEGORIES[2], label: 'Gruppieren', chord: 'Mod+g', note: 'Fest · bei Mehrfachauswahl' },
  { id: 'ungroup', category: CATEGORIES[2], label: 'Gruppierung aufheben', chord: 'Mod+Shift+g', note: 'Fest · bei Mehrfachauswahl' },
  { id: 'connect', category: CATEGORIES[2], label: 'Verbinden', chord: 'Werkzeugleiste', note: 'Nur über die Werkzeugleiste' },
];
const normalize = (value) => value.toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const focusables = (node) => [...node.querySelectorAll('button:not(:disabled), input, select, [tabindex="0"]')].filter((item) => item.getClientRects().length);

export default function KeyboardHelp({ onClose, userKey = '' }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Alle');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [saveError, setSaveError] = useState('');
  const [, refresh] = useState(0);
  const root = useRef(null);
  const search = useRef(null);
  const recorder = useRef(null);
  const returnFocusId = useRef(null);
  const latest = useRef({ editing, onClose });
  latest.current = { editing, onClose };
  // Browser policy can deny the storage getter itself, before readers run.
  let storage = null;
  try { storage = window.localStorage; } catch { /* Show defaults without persistence. */ }
  const app = readAppBindings(storage, userKey);
  const presentify = readSettings(storage, `lm_presentify_v1:${userKey}`).shortcuts;
  const conflict = editing ? shortcutConflict(editing.id, draft, app, presentify) : '';
  const warning = saveError || conflict;
  const items = [
    ...APP_BINDINGS.map((binding) => ({ ...binding, id: `app:${binding.id}`, chord: app[binding.id], defaultChord: binding.chord, category: CATEGORIES[0], editable: true })),
    ...Object.keys(DEFAULT_SHORTCUTS).map((action) => ({ id: `presentify:${action}`, label: PRESENTIFY_ACTION_NAMES[action] || (action.startsWith('color') ? `Lieblingsfarbe ${action.slice(5)}` : `Linienstärke ${action.slice(5)}`), chord: presentify[action], defaultChord: DEFAULT_SHORTCUTS[action], category: CATEGORIES[2], editable: true })),
    ...FIXED,
  ];
  const needle = normalize(query.trim());
  const groups = CATEGORIES.map((name) => ({ name, items: items.filter((item) => item.category === name && (category === 'Alle' || category === name) && (!needle || normalize(`${name} ${item.label} ${shortcutLabel(item.chord)}`).includes(needle))) })).filter((group) => group.items.length);

  function cancelEdit(restoreFocus = true) {
    if (restoreFocus && latest.current.editing) returnFocusId.current = latest.current.editing.id;
    setEditing(null);
    setSaveError('');
  }

  useLayoutEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    // The native top layer sits above Presentify's isolated overlay while the
    // dialog remains in the workspace portal/capture subtree.
    root.current.showModal();
    document.body.style.overflow = 'hidden';
    search.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (latest.current.editing) cancelEdit();
        else latest.current.onClose();
      } else if (event.key === 'Tab') {
        const controls = focusables(root.current);
        const index = controls.indexOf(document.activeElement);
        if ((event.shiftKey && index <= 0) || (!event.shiftKey && (index === controls.length - 1 || index < 0))) {
          event.preventDefault();
          controls[event.shiftKey ? controls.length - 1 : 0]?.focus();
        }
      } else if (event.target === recorder.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.isComposing || event.repeat || ['Control', 'Meta', 'Alt', 'Shift', 'AltGraph', 'Dead', 'Process', 'Unidentified'].includes(event.key)) return;
        const chord = latest.current.editing?.id.startsWith('app:') ? appShortcutFor(event, true) : shortcutFor(event);
        setDraft(chord);
        setSaveError('');
      }
    };
    const containFocus = (event) => { if (!root.current?.contains(event.target)) search.current?.focus(); };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', containFocus);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', containFocus);
      document.body.style.overflow = overflow;
      root.current?.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (editing) recorder.current?.focus();
    else if (returnFocusId.current) {
      const button = root.current.querySelector(`[data-shortcut-id="${returnFocusId.current}"] button`);
      (button || search.current)?.focus({ preventScroll: true });
      returnFocusId.current = null;
    }
  }, [editing]);

  function beginEdit(item) {
    setDraft(item.chord);
    setSaveError('');
    setEditing(item);
  }

  function commit(item, chord) {
    const result = saveShortcut(storage, userKey, item.id, chord);
    if (result.error) {
      if (!editing || editing.id !== item.id) beginEdit(item);
      setDraft(chord);
      setSaveError(result.error);
      return;
    }
    window.dispatchEvent(new Event(SHORTCUTS_CHANGED));
    refresh((value) => value + 1);
    if (editing) returnFocusId.current = item.id;
    setEditing(null);
    setSaveError('');
  }

  return createPortal(
    <dialog ref={root} data-shortcut-studio role="dialog" aria-modal="true" aria-label="Tastenkürzel" className="lm-shortcut-studio" onKeyDown={(event) => event.stopPropagation()}>
      <div className="lm-shortcut-layout">
        <header className="lm-shortcut-header">
          <div><p className="lm-shortcut-eyebrow">DEIN WORKSPACE · DEINE TASTEN</p><h1>Weniger Klicks.<br />Mehr Flow.</h1><p>Tastenkürzel entdecken und direkt anpassen.</p></div>
          <button type="button" aria-label="Tastenkürzel schließen" onClick={onClose}>Esc <span aria-hidden="true">×</span></button>
        </header>
        <div className="lm-shortcut-filters">
          <input ref={search} type="search" aria-label="Tastenkürzel durchsuchen" placeholder="Funktion oder Tastenkürzel suchen …" value={query} onChange={(event) => { cancelEdit(false); setQuery(event.target.value); }} />
          <nav aria-label="Tastenkürzel-Kategorien">{['Alle', ...CATEGORIES].map((name) => <button type="button" key={name} aria-pressed={category === name} onClick={() => { cancelEdit(false); setCategory(name); }}>{name}</button>)}</nav>
        </div>
        <p className="lm-shortcut-local">Änderungen bleiben lokal in diesem Browser für dein Konto. Bekannte Browser- und Systemkürzel werden geprüft; eigene OS-/Browser-Belegungen können nicht vollständig erkannt werden.</p>
        {groups.map((group) => <section key={group.name} aria-label={group.name} className="lm-shortcut-group">
          <h2>{group.name}</h2>
          <ul className="lm-shortcut-grid">{group.items.map((item) => <li key={item.id} data-shortcut-id={item.id} className={`lm-shortcut-card${editing?.id === item.id ? ' is-recording' : ''}`}>
            <span className="lm-shortcut-tag">{item.editable ? 'Anpassbar' : item.note}</span>
            <h3>{item.label}</h3>
            <kbd>{shortcutLabel(item.chord)}</kbd>
            {editing?.id === item.id ? <div className="lm-shortcut-editor">
              <label htmlFor="lm-shortcut-recorder">Neue Tastenkombination</label>
              <input id="lm-shortcut-recorder" ref={recorder} readOnly value={shortcutLabel(draft)} aria-describedby={`lm-shortcut-hint${warning ? ' lm-shortcut-warning' : ''}`} aria-invalid={Boolean(warning)} />
              <p id="lm-shortcut-hint">Hier fokussieren und Tasten drücken. Esc verwirft die Aufnahme.</p>
              {warning && <p id="lm-shortcut-warning" role="alert" className="lm-shortcut-warning">{warning}</p>}
              <div className="lm-shortcut-actions"><button type="button" className="lm-shortcut-save" onClick={() => commit(item, draft)}>Speichern</button><button type="button" onClick={cancelEdit}>Abbrechen</button>
                {item.id.startsWith('presentify:') && <button type="button" onClick={() => commit(item, '')}>Belegung entfernen</button>}
              </div>
            </div> : item.editable && <div className="lm-shortcut-actions"><button type="button" onClick={() => beginEdit(item)}>Bearbeiten</button><button type="button" onClick={() => commit(item, item.defaultChord)}>Zurücksetzen</button></div>}
          </li>)}</ul>
        </section>)}
        {!groups.length && <p role="status" className="lm-shortcut-empty">Keine passenden Tastenkürzel gefunden.</p>}
        <footer className="lm-shortcut-local">Esc: erst Aufnahme abbrechen, dann Studio schließen · Feste Navigation und Werkzeugleisten-Aktionen sind nicht editierbar.</footer>
      </div>
    </dialog>, document.body
  );
}
