const HASH_ROUTES = Object.freeze({
  '#today': Object.freeze({ hash: '#today', view: 'today', focusId: null }),
  '#schedule': Object.freeze({ hash: '#schedule', view: 'schedule', focusId: null }),
  '#appointments': Object.freeze({ hash: '#appointments', view: 'appointments', focusId: null }),
  // Keep old bookmarks safe without exposing the retired frontend module.
  '#quick-access': Object.freeze({ hash: '#today', view: 'today', focusId: null }),
  '#reflection': Object.freeze({ hash: '#reflection', view: 'reflection', focusId: null }),
  '#tasks': Object.freeze({ hash: '#tasks', view: 'today', focusId: 'tasks' }),
  '#tasks-new': Object.freeze({ hash: '#tasks-new', view: 'today', focusId: 'new-task' }),
});

const VIEW_HASHES = Object.freeze({
  today: '#today',
  schedule: '#schedule',
  appointments: '#appointments',
  reflection: '#reflection',
});

const WIDGET_DESTINATION_HASHES = new Set(['#schedule', '#appointments', '#tasks', '#tasks-new']);

export function parseAppHash(hash) {
  return HASH_ROUTES[hash] || null;
}

export function hashForView(view) {
  return VIEW_HASHES[view] || '';
}

export function isWidgetDestination(hash) {
  return WIDGET_DESTINATION_HASHES.has(hash);
}
