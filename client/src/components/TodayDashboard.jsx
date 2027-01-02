import './TodayFocus.css';
import { useEffect, useRef, useState } from 'react';
import { getTodayDashboard, saveTodayDashboardTasks } from '../lib/api';
import { usePendingSync } from '../lib/pendingSync';
import { isTaskReminderEligible, normalizeTodayTasks, orderTasksByCompletion, taskDueAt, toggleTodayTask, updateTodayTaskDue, updateTodayTaskText } from '../lib/todayTasks';
import { getTodayGreeting } from '../lib/todayGreeting';

const LEGACY_TASKS_KEY = 'lm_today_tasks';
const REMINDER_MARKER_KEY = 'lm_today_task_reminders';

function reminderMarker(task) {
  return `${task.id}:${task.dueDate || ''}:${task.dueTime || ''}`;
}

function readReminderMarkers() {
  try { return JSON.parse(localStorage.getItem(REMINDER_MARKER_KEY) || '{}'); } catch { return {}; }
}

function formatDue(task) {
  const due = taskDueAt(task);
  if (!due) return task.dueDate ? `Termin: ${new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('de-DE')}` : '';
  return `Fällig: ${due.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}, ${task.dueTime}`;
}

function todayKey() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

const readLegacyTasks = () => {
  try { const tasks = normalizeTodayTasks(JSON.parse(localStorage.getItem(LEGACY_TASKS_KEY) || '[]')); return tasks.length ? tasks : undefined; } catch { return undefined; }
};

function pendingTaskIsNewer(pending, backendTasks, dashboard) {
  if (JSON.stringify(pending.value) === JSON.stringify(backendTasks)) return false;
  const pendingAt = Number(pending.updatedAt);
  const timestamp = typeof dashboard?.tasksUpdatedAt === 'string' ? dashboard.tasksUpdatedAt.replace(' ', 'T') : '';
  const storedAt = timestamp ? Date.parse(timestamp.endsWith('Z') ? timestamp : `${timestamp}Z`) : NaN;
  return Number.isFinite(pendingAt) ? (!Number.isFinite(storedAt) || pendingAt > storedAt) : backendTasks.length === 0;
}

export default function TodayDashboard() {
  const date = todayKey();
  const [now, setNow] = useState(() => new Date());
  const [taskText, setTaskText] = useState('');
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editingTaskText, setEditingTaskText] = useState('');
  const [editingTaskDueDate, setEditingTaskDueDate] = useState('');
  const [editingTaskDueTime, setEditingTaskDueTime] = useState('');
  const [taskAnnouncement, setTaskAnnouncement] = useState('');
  const [notificationPermission, setNotificationPermission] = useState(() => globalThis.Notification?.permission || 'unsupported');
  const editInputRef = useRef(null);
  const lastTaskTouchRef = useRef({ id: null, at: 0 });
  const [tasks, setTasks, tasksSync, retryTasksSync] = usePendingSync({
    storageKey: 'lm_pending_today_tasks', initialValue: [], load: () => getTodayDashboard(date),
    save: saveTodayDashboardTasks, isBackendEmpty: (value) => value.length === 0, isValid: Array.isArray,
    normalizeValue: (value) => orderTasksByCompletion(Array.isArray(value) ? value : value?.tasks),
    createPending: (value) => ({ value, updatedAt: Date.now() }), shouldUsePending: pendingTaskIsNewer,
    confirm: (response, value) => JSON.stringify(response?.tasks) === JSON.stringify(value), saveDelay: 150,
    readLegacy: readLegacyTasks, clearLegacy: () => localStorage.removeItem(LEGACY_TASKS_KEY), refreshInterval: 1_000,
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loaded = tasksSync.hydrated;
  const openTasks = tasks.filter((task) => !task.done).length;
  const dueTaskIds = new Set(tasks.filter((task) => isTaskReminderEligible(task, now)).map((task) => task.id));
  const entry = useRef(null);
  const commands = useRef(null);
  const [focusId, setFocusId] = useState(null);
  const [solo, setSolo] = useState(false);
  const priority = tasks.find(t => !t.done && t.id === focusId) ?? tasks.find(t => !t.done);
  const visible = priority ? [priority, ...tasks.filter(t => t !== priority)] : tasks;

  function handleShortcut(event) {
    if (event.altKey || event.nativeEvent.isComposing || commands.current.open) return;
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        event.stopPropagation();
        commands.current.showModal();
      }
      return;
    }
    if (event.key === ' ') event.stopPropagation();
    if (event.target.matches('input:not([type=checkbox])')) return;
    if (event.key === 'n') {
      event.preventDefault();
      event.stopPropagation();
      entry.current.focus();
    }
  }

  const addTask = () => {
    const text = taskText.trim();
    if (!text || !loaded || tasks.length >= 20) return;
    setSolo(false);
    setTasks([{ id: `${Date.now()}`, text, done: false }, ...tasks]);
    setTaskText('');
    setTaskAnnouncement('Aufgabe hinzugefügt.');
  };
  const startEditingTask = (task) => {
    if (!loaded) return;
    setEditingTaskId(task.id);
    setEditingTaskText(task.text);
    setEditingTaskDueDate(task.dueDate || '');
    setEditingTaskDueTime(task.dueTime || '');
    setTaskAnnouncement(`Aufgabe bearbeiten: ${task.text}`);
  };
  const cancelEditingTask = () => {
    setEditingTaskId(null);
    setEditingTaskText('');
    setEditingTaskDueDate('');
    setEditingTaskDueTime('');
    setTaskAnnouncement('Bearbeiten abgebrochen.');
  };
  const saveEditingTask = () => {
    if (!editingTaskId) return;
    const nextText = editingTaskText.trim();
    if (!nextText) {
      setTaskAnnouncement('Eine Aufgabe braucht einen Text.');
      editInputRef.current?.focus();
      return;
    }
    setTasks(updateTodayTaskDue(updateTodayTaskText(tasks, editingTaskId, nextText), editingTaskId, editingTaskDueDate, editingTaskDueTime));
    setEditingTaskId(null);
    setEditingTaskText('');
    setEditingTaskDueDate('');
    setEditingTaskDueTime('');
    setTaskAnnouncement('Aufgabe gespeichert.');
  };
  const toggleTask = (task) => {
    if (editingTaskId === task.id) return;
    setSolo(false);
    setTasks(toggleTodayTask(tasks, task.id));
    setTaskAnnouncement(task.done ? 'Aufgabe wieder geöffnet und zu den offenen Aufgaben verschoben.' : 'Aufgabe erledigt und ans Ende der Liste verschoben.');
  };

  useEffect(() => {
    if (editingTaskId) editInputRef.current?.focus();
  }, [editingTaskId]);

  useEffect(() => {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
    const markers = readReminderMarkers();
    let changed = false;
    tasks.filter((task) => isTaskReminderEligible(task, now)).forEach((task) => {
      const marker = reminderMarker(task);
      if (markers[marker]) return;
      if (globalThis.Notification?.permission === 'granted') {
        try {
          new Notification('LehrerMaps · Aufgabe fällig', { body: task.text, tag: marker });
          markers[marker] = Date.now();
          changed = true;
        } catch { /* in-app due state remains available */ }
      }
    });
    if (changed) { try { localStorage.setItem(REMINDER_MARKER_KEY, JSON.stringify(markers)); } catch {} }
  }, [now, tasks, notificationPermission]);

  const requestNotifications = async () => {
    if (!globalThis.Notification?.requestPermission) return;
    const permission = await globalThis.Notification.requestPermission();
    setNotificationPermission(permission);
    setTaskAnnouncement(permission === 'granted' ? 'Benachrichtigungen für offene Erinnerungen aktiviert.' : 'Benachrichtigungen sind nicht aktiviert. Fällige Aufgaben bleiben hier sichtbar.');
  };

  return (
    <div className="lm-today-view">
      <div className="lm-today-shell">
        <header className="lm-today-header">
          <div><div className="lm-eyebrow">Deine Aufgaben</div><h1>{getTodayGreeting(now)}</h1><div className="lm-today-date">{now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
        </header>

        <div className="lm-today-content">
          <section id="tasks" onKeyDown={handleShortcut} className="lm-editorial-card lm-today-tasks" aria-busy={!loaded}>
            <div className="lm-today-section-header"><div><h2><span className="lm-today-task-kicker">FOKUS</span>Meine Aufgaben</h2></div><button className="lm-button" onClick={() => commands.current.showModal()}>Befehle <kbd>⌘ / Strg K</kbd></button></div>
            <dialog ref={commands} className="lm-focus-menu" aria-label="Aufgabenbefehle" onKeyDown={e => e.stopPropagation()}>
              <h3>Aufgabenbefehle</h3>
              <button className="lm-button" onClick={() => { commands.current.close(); entry.current.focus(); }}>Neue Aufgabe · N</button>
              <p>Mit Tab zur Aufgabe wechseln. Mit F in den Fokus setzen. Mit der Leertaste das Kontrollkästchen umschalten.</p>
              <button className="lm-button" onClick={() => commands.current.close()}>Schließen · Esc</button>
            </dialog>
            <div className="lm-focus-progress">
              <progress max={tasks.length || 1} value={tasks.length - openTasks} aria-label="Fortschritt" />
              <span>{tasks.length - openTasks} von {tasks.length} erledigt</span>
              {priority && <button className="lm-button" disabled={!!editingTaskId} onClick={() => setSolo(!solo)}>{solo ? 'Alle anzeigen' : 'Nur Fokus'}</button>}
            </div>
            {tasks.length >= 20 && <p>20 Aufgaben erreicht. Lösche eine Aufgabe, um Platz zu schaffen.</p>}
            <div className="lm-today-task-entry"><input ref={entry} value={taskText} maxLength="500" disabled={!loaded || tasks.length >= 20} onChange={(e) => setTaskText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTask()} placeholder="Neue Aufgabe…" aria-label="Neue Aufgabe" /><button disabled={!loaded || tasks.length >= 20} onClick={addTask} className="lm-button lm-button-primary" aria-label="Aufgabe hinzufügen">+</button></div>
            {notificationPermission === 'default' && <button type="button" className="lm-text-button lm-task-notification-button" onClick={requestNotifications}>Benachrichtigungen aktivieren</button>}
            <p className="lm-task-reminder-disclosure">Erinnerungen funktionieren bestmöglich, solange LehrerMaps geöffnet und sichtbar ist. Bei geschlossener oder pausierter App können sie verspätet sein.</p>
            {tasks.length === 0 && <div className="lm-today-empty">Noch keine Aufgaben. Alles bereit.</div>}
            <div className="lm-today-task-list" aria-label="Aufgabenliste">
              {(solo && priority ? [priority] : visible).map((task) => {
                const editing = editingTaskId === task.id;
                return <div key={task.id} onKeyDown={event => {
                  if (!editing && !task.done && event.key === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey) {
                    event.stopPropagation();
                    setFocusId(task.id);
                  }
                }} className={`lm-today-task${task === priority ? ' is-priority' : ''}${editing ? ' is-editing' : ''}`}>
                  <input type="checkbox" disabled={!loaded || editing} checked={task.done} onChange={() => toggleTask(task)} aria-label={`${task.text} als ${task.done ? 'offen' : 'erledigt'} markieren`} />
                  {editing ? <div className="lm-today-task-editor"><input ref={editInputRef} value={editingTaskText} maxLength="500" onChange={(event) => setEditingTaskText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); saveEditingTask(); } if (event.key === 'Escape') { event.preventDefault(); cancelEditingTask(); } }} aria-label="Aufgabentext bearbeiten" /><div className="lm-today-task-due-fields"><label>Datum<input type="date" value={editingTaskDueDate} onChange={(event) => setEditingTaskDueDate(event.target.value)} aria-label="Fälligkeitsdatum" /></label><label>Uhrzeit<input type="time" value={editingTaskDueTime} disabled={!editingTaskDueDate} onChange={(event) => setEditingTaskDueTime(event.target.value)} aria-label="Fälligkeitszeit" /></label><button type="button" className="lm-text-button" onClick={() => { setEditingTaskDueDate(''); setEditingTaskDueTime(''); }}>Termin entfernen</button></div><div className="lm-today-task-editor-actions"><button type="button" className="lm-button lm-button-primary" onClick={saveEditingTask}>Speichern</button><button type="button" className="lm-button" onClick={cancelEditingTask}>Abbrechen</button></div></div> : <span className={`${task.done ? 'is-done' : ''}${dueTaskIds.has(task.id) ? ' is-due' : ''}`} onDoubleClick={(event) => { event.preventDefault(); startEditingTask(task); }} onPointerUp={(event) => { if (event.pointerType !== 'touch') return; const now = Date.now(); const previous = lastTaskTouchRef.current; if (previous.id === task.id && now - previous.at < 400) { lastTaskTouchRef.current = { id: null, at: 0 }; startEditingTask(task); } else { lastTaskTouchRef.current = { id: task.id, at: now }; } }} title="Doppelklicken oder doppeltippen zum Bearbeiten">{task.text}{formatDue(task) && <small className="lm-task-due">{formatDue(task)}{dueTaskIds.has(task.id) ? ' · fällig' : ''}</small>}</span>}
                  {!editing && !task.done && task !== priority && <button className="lm-icon-button" aria-label={`In den Fokus: ${task.text}`} title="In den Fokus (F)" onClick={() => setFocusId(task.id)}>◎</button>}
                  {!editing && <button type="button" disabled={!loaded} onClick={() => startEditingTask(task)} aria-label={`Aufgabe bearbeiten: ${task.text}`} className="lm-icon-button lm-task-edit-button"><span aria-hidden="true">✎</span></button>}
                  {!editing && <button type="button" disabled={!loaded} onClick={() => { setSolo(false); setTasks(tasks.filter((item) => item.id !== task.id)); }} aria-label={`Aufgabe löschen: ${task.text}`} className="lm-icon-button">×</button>}
                </div>;
              })}
            </div>
            <div className="lm-visually-hidden" aria-live="polite" aria-atomic="true">{taskAnnouncement}</div>
            <div className={tasksSync.status === 'error' ? 'lm-today-save-status is-error' : 'lm-today-save-status'} aria-live="polite">{tasksSync.status === 'error' ? <><span>Aufgaben konnten nicht gespeichert werden.</span> <button type="button" onClick={retryTasksSync} className="lm-text-button">Erneut versuchen</button></> : (tasksSync.status === 'pending' ? 'Wird gespeichert…' : 'In deinem Konto gespeichert.')}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
