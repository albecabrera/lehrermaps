import { useEffect, useRef, useState } from 'react';
import { getTodayDashboard, saveTodayDashboardTasks } from '../lib/api';
import useIsOnline from '../hooks/useIsOnline';
import { usePendingSync } from '../lib/pendingSync';
import { isTaskReminderEligible, normalizeTodayTasks, moveTodayTask, taskDueAt, toggleTodayTask, updateTodayTaskDue, updateTodayTaskText } from '../lib/todayTasks';
import { getTodayGreeting } from '../lib/todayGreeting';
import { isOfflineFallback } from '../lib/offlineSnapshot';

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
  const online = useIsOnline();
  const [staleOfflineSnapshot, setStaleOfflineSnapshot] = useState(false);
  const readOnly = !online || staleOfflineSnapshot;
  const date = todayKey();
  const [now, setNow] = useState(() => new Date());
  const [taskText, setTaskText] = useState('');
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editingTaskText, setEditingTaskText] = useState('');
  const [editingTaskDueDate, setEditingTaskDueDate] = useState('');
  const [editingTaskDueTime, setEditingTaskDueTime] = useState('');
  const [taskAnnouncement, setTaskAnnouncement] = useState('');
  const [notificationPermission, setNotificationPermission] = useState(() => globalThis.Notification?.permission || 'unsupported');
  const dragRef = useRef(null);
  const [dragTarget, setDragTarget] = useState(null);
  const editInputRef = useRef(null);
  const newTaskInputRef = useRef(null);
  const lastTaskTouchRef = useRef({ id: null, at: 0 });
  const [tasks, setTasks, tasksSync, retryTasksSync, resetTasksAndRefresh] = usePendingSync({
    storageKey: 'lm_pending_today_tasks', initialValue: [], load: async () => {
      const response = await getTodayDashboard(date);
      setStaleOfflineSnapshot(isOfflineFallback(response));
      return response;
    },
    save: saveTodayDashboardTasks, isBackendEmpty: (value) => value.length === 0, isValid: Array.isArray,
    normalizeValue: (value) => normalizeTodayTasks(Array.isArray(value) ? value : value?.tasks),
    createPending: (value) => ({ value, updatedAt: Date.now() }), shouldUsePending: pendingTaskIsNewer,
    confirm: (response, value) => JSON.stringify(response?.tasks) === JSON.stringify(value), saveDelay: 150,
    readLegacy: readLegacyTasks, clearLegacy: () => localStorage.removeItem(LEGACY_TASKS_KEY), refreshInterval: 1_000,
  });

  useEffect(() => {
    const snapshotCleared = () => {
      setStaleOfflineSnapshot(false);
      resetTasksAndRefresh();
    };
    window.addEventListener('lm-offline-snapshot-cleared', snapshotCleared);
    return () => window.removeEventListener('lm-offline-snapshot-cleared', snapshotCleared);
  }, [resetTasksAndRefresh]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loaded = tasksSync.hydrated;
  const openTasks = tasks.filter((task) => !task.done).length;
  const dueTaskIds = new Set(tasks.filter((task) => isTaskReminderEligible(task, now)).map((task) => task.id));
  const moveTask = (source, target) => {
    if (!loaded || readOnly || editingTaskId) return;
    const next = moveTodayTask(tasks, source, target);
    if (next !== tasks) {
      setTasks(next);
      setTaskAnnouncement(`Aufgabe auf Position ${next.findIndex(task => task.id === source) + 1} verschoben.`);
    }
  };
  const finishDrag = (event, cancelled = false) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragTarget(null);
    if (!drag || cancelled) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-today-task-id]');
    if (target) moveTask(drag.id, target.dataset.todayTaskId);
  };
  const addTask = () => {
    if (readOnly) return;
    const text = taskText.trim();
    if (!text) return;
    setTasks([{ id: `${Date.now()}`, text, done: false }, ...tasks].slice(0, 20));
    setTaskText('');
    setTaskAnnouncement('Aufgabe hinzugefügt.');
  };
  const startEditingTask = (task) => {
    if (!loaded || readOnly) return;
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
    if (readOnly || !editingTaskId) return;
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
    if (readOnly || editingTaskId === task.id) return;
    setTasks(toggleTodayTask(tasks, task.id));
    setTaskAnnouncement(task.done ? 'Aufgabe wieder geöffnet und zu den offenen Aufgaben verschoben.' : 'Aufgabe erledigt und ans Ende der Liste verschoben.');
  };

  useEffect(() => {
    if (editingTaskId) editInputRef.current?.focus();
  }, [editingTaskId]);

  useEffect(() => {
    if (loaded && !readOnly && window.location.hash === '#tasks-new') {
      newTaskInputRef.current?.focus({ preventScroll: true });
    }
  }, [loaded, readOnly]);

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
          <section id="tasks" className="lm-editorial-card lm-today-tasks" aria-busy={!loaded}>
            <div className="lm-today-section-header"><div><h2><span className="lm-today-task-kicker">FOKUS</span>Meine Aufgaben</h2></div><span className="lm-task-count">{openTasks}</span></div>
            <div className="lm-today-task-entry"><input ref={newTaskInputRef} id="new-task" value={taskText} disabled={!loaded || readOnly} onChange={(e) => setTaskText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTask()} placeholder="Neue Aufgabe…" aria-label="Neue Aufgabe" /><button disabled={!loaded || readOnly} onClick={addTask} className="lm-button lm-button-primary" aria-label="Aufgabe hinzufügen">+</button></div>
            {notificationPermission === 'default' && <button type="button" className="lm-text-button lm-task-notification-button" onClick={requestNotifications}>Benachrichtigungen aktivieren</button>}
            <p className="lm-task-reminder-disclosure">Aufgaben am Ziehgriff im Raster verschieben oder den Griff fokussieren und die Pfeiltasten verwenden. Erinnerungen funktionieren bestmöglich, solange LehrerMaps geöffnet und sichtbar ist. Bei geschlossener oder pausierter App können sie verspätet sein.</p>
            {tasks.length === 0 && <div className="lm-today-empty">Noch keine Aufgaben. Alles bereit.</div>}
            <div className="lm-today-task-list" aria-label="Aufgabenliste">
              {tasks.map((task) => {
                const editing = editingTaskId === task.id;
                return <div key={task.id} data-today-task-id={task.id} style={dragTarget === task.id ? { outline: '2px solid var(--c-accent, #2563eb)', outlineOffset: 2 } : undefined} className={`lm-today-task${dragTarget === task.id ? ' is-drop-target' : ''}${editing ? ' is-editing' : ''}`}>
                  <button type="button" className="lm-icon-button lm-task-drag-handle" style={{ touchAction: 'none', cursor: 'grab', flexShrink: 0 }} disabled={!loaded || readOnly || Boolean(editingTaskId)} aria-label={`Aufgabe verschieben: ${task.text}`} title="Ziehen zum Verschieben · alternativ Pfeiltasten" onPointerDown={(event) => {
                    if (event.button !== 0 || !loaded || readOnly || editingTaskId) return;
                    event.preventDefault();
                    event.currentTarget.focus();
                    dragRef.current = { id: task.id };
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }} onPointerMove={(event) => {
                    if (!dragRef.current) return;
                    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-today-task-id]');
                    setDragTarget(target?.dataset.todayTaskId || null);
                  }} onPointerUp={finishDrag} onPointerCancel={(event) => finishDrag(event, true)} onLostPointerCapture={() => { dragRef.current = null; setDragTarget(null); }} onKeyDown={(event) => {
                    if (event.key === 'Escape') { dragRef.current = null; setDragTarget(null); return; }
                    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
                    event.preventDefault();
                    const cards = [...event.currentTarget.closest('.lm-today-task-list').children];
                    const index = cards.findIndex(card => card.dataset.todayTaskId === task.id);
                    const columns = cards.filter(card => Math.abs(card.getBoundingClientRect().top - cards[0].getBoundingClientRect().top) < 2).length || 1;
                    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
                    const target = cards[index + offset];
                    if (target) moveTask(task.id, target.dataset.todayTaskId);
                  }}><span aria-hidden="true">⠿</span></button>
                  <input type="checkbox" disabled={!loaded || readOnly || editing} checked={task.done} onChange={() => toggleTask(task)} aria-label={`${task.text} als ${task.done ? 'offen' : 'erledigt'} markieren`} />
                  {editing ? <div className="lm-today-task-editor"><input ref={editInputRef} disabled={readOnly} value={editingTaskText} maxLength="500" onChange={(event) => setEditingTaskText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); saveEditingTask(); } if (event.key === 'Escape') { event.preventDefault(); cancelEditingTask(); } }} aria-label="Aufgabentext bearbeiten" /><div className="lm-today-task-due-fields"><label>Datum<input type="date" disabled={readOnly} value={editingTaskDueDate} onChange={(event) => setEditingTaskDueDate(event.target.value)} aria-label="Fälligkeitsdatum" /></label><label>Uhrzeit<input type="time" value={editingTaskDueTime} disabled={readOnly || !editingTaskDueDate} onChange={(event) => setEditingTaskDueTime(event.target.value)} aria-label="Fälligkeitszeit" /></label><button type="button" disabled={readOnly} className="lm-text-button" onClick={() => { setEditingTaskDueDate(''); setEditingTaskDueTime(''); }}>Termin entfernen</button></div><div className="lm-today-task-editor-actions"><button type="button" disabled={readOnly} className="lm-button lm-button-primary" onClick={saveEditingTask}>Speichern</button><button type="button" className="lm-button" onClick={cancelEditingTask}>Abbrechen</button></div></div> : <span className={`${task.done ? 'is-done' : ''}${dueTaskIds.has(task.id) ? ' is-due' : ''}`} onDoubleClick={(event) => { event.preventDefault(); startEditingTask(task); }} onPointerUp={(event) => { if (readOnly || event.pointerType !== 'touch') return; const now = Date.now(); const previous = lastTaskTouchRef.current; if (previous.id === task.id && now - previous.at < 400) { lastTaskTouchRef.current = { id: null, at: 0 }; startEditingTask(task); } else { lastTaskTouchRef.current = { id: task.id, at: now }; } }} title={!readOnly ? 'Doppelklicken oder doppeltippen zum Bearbeiten' : undefined}>{task.text}{formatDue(task) && <small className="lm-task-due">{formatDue(task)}{dueTaskIds.has(task.id) ? ' · fällig' : ''}</small>}</span>}
                  {!editing && <button type="button" disabled={!loaded || readOnly} onClick={() => startEditingTask(task)} aria-label={`Aufgabe bearbeiten: ${task.text}`} className="lm-icon-button lm-task-edit-button"><span aria-hidden="true">✎</span></button>}
                  {!editing && <button type="button" disabled={!loaded || readOnly} onClick={() => { if (!readOnly) setTasks(tasks.filter((item) => item.id !== task.id)); }} aria-label={`Aufgabe löschen: ${task.text}`} className="lm-icon-button">×</button>}
                </div>;
              })}
            </div>
            <div className="lm-visually-hidden" aria-live="polite" aria-atomic="true">{taskAnnouncement}</div>
            <div className={tasksSync.status === 'error' ? 'lm-today-save-status is-error' : 'lm-today-save-status'} aria-live="polite">{readOnly ? 'Offline-Kopie · schreibgeschützt.' : tasksSync.status === 'error' ? <><span>Aufgaben konnten nicht gespeichert werden.</span> <button type="button" onClick={retryTasksSync} className="lm-text-button">Erneut versuchen</button></> : (tasksSync.status === 'pending' ? 'Wird gespeichert…' : 'In deinem Konto gespeichert.')}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
