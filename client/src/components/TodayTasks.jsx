import { useRef, useState } from 'react';
import './TodayTasks.css';

export default function TodayTasks({ tasks, onChange, onOpenNotes }) {
  const [draft, setDraft] = useState('');
  const [focusId, setFocusId] = useState(null);
  const [onlyFocus, setOnlyFocus] = useState(false);
  const input = useRef(null);
  const menu = useRef(null);
  const open = tasks.filter(task => !task.done);
  const done = tasks.filter(task => task.done);
  const priority = open.find(task => task.id === focusId) ?? open[0];
  const rest = open.filter(task => task !== priority);

  function add(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onChange([{ id: String(Date.now()), text, done: false }, ...tasks]);
    setDraft('');
    setOnlyFocus(false);
    input.current.focus();
  }

  function toggle(task) {
    onChange(tasks.map(item => item === task ? { ...item, done: !item.done } : item));
    if (task === priority) {
      setFocusId(null);
      setOnlyFocus(false);
    }
  }

  function shortcut(event) {
    if (event.isComposing || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation();
      if (!menu.current.open) menu.current.showModal();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.target === input.current) return;
    if (event.key === ' ') event.stopPropagation();
    if (menu.current.open) return;
    if (event.key === 'n') {
      event.preventDefault();
      event.stopPropagation();
      input.current.focus();
    }
  }

  function row(task) {
    const active = task === priority;
    return (
      <div key={task.id} className="lm-plan-row" data-focus={active} data-done={task.done}
        onKeyDown={event => {
          if (!task.done && event.key === 'f' && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.stopPropagation();
            setFocusId(task.id);
            input.current.focus();
          }
        }}>
        <input type="checkbox" checked={task.done} aria-label={task.text} onChange={() => toggle(task)} />
        <button type="button" className="lm-plan-title" onClick={() => toggle(task)}
          aria-label={task.done ? 'Wieder öffnen: ' + task.text : 'Erledigen: ' + task.text}>
          {task.text}
        </button>
        {!task.done && !active && <button type="button" title="In den Fokus verschieben (F)"
          aria-label={'In den Fokus: ' + task.text} onClick={() => setFocusId(task.id)}>◎</button>}
        <button type="button" title="Aufgabe löschen" aria-label={'Aufgabe löschen: ' + task.text}
          onClick={() => {
            if (active) setOnlyFocus(false);
            onChange(tasks.filter(item => item !== task));
          }}>×</button>
      </div>
    );
  }

  return (
    <section className="lm-plan" aria-label="Meine Aufgaben" onKeyDown={shortcut}>
      <header>
        <h2>Meine Aufgaben</h2>
        <button type="button" onClick={() => menu.current.showModal()} aria-haspopup="dialog">
          Befehle <kbd>⌘ / Strg K</kbd>
        </button>
      </header>
      <div className="lm-plan-progress">
        <progress value={done.length} max={tasks.length || 1} aria-label="Tagesfortschritt" />
        <span aria-live="polite">{done.length} von {tasks.length} erledigt</span>
      </div>
      <div className="lm-plan-band">
        <strong>✳ Fokus</strong>
        {priority && <button type="button" aria-pressed={onlyFocus} onClick={() => setOnlyFocus(!onlyFocus)}>
          {onlyFocus ? 'Alle anzeigen' : 'Nur Fokus'}
        </button>}
      </div>
      {priority ? row(priority) : <p>{tasks.length ? 'Alles erledigt!' : 'Was ist heute wichtig?'}</p>}
      <form onSubmit={add}>
        <input ref={input} value={draft} onChange={event => setDraft(event.target.value)}
          aria-label="Neue Aufgabe" placeholder="Neue Aufgabe…" />
        <button type="submit" disabled={!draft.trim()} aria-label="Aufgabe hinzufügen">+</button>
      </form>
      {!onlyFocus && rest.length > 0 && <>
        <strong>Als Nächstes · {rest.length}</strong>
        {rest.map(row)}
      </>}
      {!onlyFocus && done.length > 0 && <details>
        <summary>Erledigt · {done.length}</summary>
        {done.map(row)}
      </details>}
      <footer>
        <button type="button" onClick={onOpenNotes}>Notizen öffnen ↗</button>
        <span>Im Browser gespeichert</span>
      </footer>
      <dialog ref={menu} aria-label="Aufgabenbefehle" onKeyDown={event => event.stopPropagation()}>
        <header><h2>Aufgabenbefehle</h2>
          <button type="button" onClick={() => menu.current.close()}>Schließen <kbd>Esc</kbd></button>
        </header>
        <p>Bei aktiver Aufgabenliste</p>
        <button type="button" onClick={() => { menu.current.close(); input.current.focus(); }}>Neue Aufgabe <kbd>N</kbd></button>
        {priority && <button type="button" onClick={() => { menu.current.close(); setOnlyFocus(!onlyFocus); }}>
          {onlyFocus ? 'Alle anzeigen' : 'Nur Fokus'}
        </button>}
        <p>Aufgabe mit Tab auswählen</p>
        <div>In den Fokus verschieben <kbd>F</kbd></div>
        <div>Kontrollkästchen umschalten <kbd>Leertaste</kbd></div>
      </dialog>
    </section>
  );
}
