import { DEFAULT_SHORTCUTS, PRESENTIFY_ACTION_NAMES, readSettings, shortcutFor } from './presentify.js';

export const SHORTCUTS_CHANGED = 'lm-shortcuts-changed';
export const APP_BINDINGS = Object.freeze([
  { id: 'presentify', chord: 'Mod+p', label: 'Presentify öffnen' },
  { id: 'help', chord: 'Mod+k', label: 'Tastenkürzel durchsuchen' },
  { id: 'terminal', chord: 'Mod+j', label: 'Plesk-Terminal öffnen oder schließen' },
  { id: 'chrome', chord: 'Mod+s', label: 'App-Seitenleiste und Kopfzeile ein- oder ausblenden' },
  { id: 'theme', chord: 'Mod+Shift+l', label: 'Hell-/Dunkelmodus wechseln' },
  { id: 'headerPrevious', chord: 'Ctrl+Alt+Meta+ArrowLeft', label: 'Vorherige Header-App fokussieren' },
  { id: 'headerNext', chord: 'Ctrl+Alt+Meta+ArrowRight', label: 'Nächste Header-App fokussieren' },
  { id: 'sidebar', chord: 'Alt+Meta+t', label: 'Alle Seitenleisten-Bereiche ein- oder ausklappen' },
]);
const defaults = () => Object.fromEntries(APP_BINDINGS.map(({ id, chord }) => [id, chord]));
export function readAppBindings(storage, userKey) {
  try {
    const saved = JSON.parse(storage.getItem(`lm_shortcuts_v1:${userKey}`) || '{}');
    return Object.fromEntries(APP_BINDINGS.map(({ id, chord }) => [id, typeof saved?.[id] === 'string' ? saved[id] : chord]));
  } catch { return defaults(); }
}

// App Option+modified letters use the physical alpha key on macOS. Keep
// Presentify's character/punctuation handling in shortcutFor unchanged.
export function appShortcutFor(event, portable = false) {
  const key = event.altKey && (event.ctrlKey || event.metaKey) && /^Key[A-Z]$/.test(event.code || '') ? event.code.slice(3).toLowerCase() : event.key;
  let chord = shortcutFor({ key, code: event.code, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey, shiftKey: event.shiftKey, getModifierState: (name) => event.getModifierState?.(name) });
  // Only recording opts into Mod; runtime keeps Cmd-only defaults Cmd-only.
  if (portable && Boolean(event.ctrlKey) !== Boolean(event.metaKey)) chord = chord.replace(/(?:Ctrl|Meta)\+/, 'Mod+');
  return chord;
}

// Canonicalize modifier order and expand the cross-platform Cmd/Ctrl alias.
function variants(chord) {
  if (!chord) return [];
  // Known macOS Option-T alias also protects direct callers without event.code.
  if (chord.endsWith('+†') && chord.includes('Alt+') && /(?:Meta|Mod)\+/.test(chord)) chord = chord.slice(0, -1) + 't';
  const expand = chord.includes('Mod+') ? [chord.replace('Mod+', 'Meta+'), chord.replace('Mod+', 'Ctrl+')] : [chord];
  return expand.map((value) => {
    const pieces = value.split('+');
    const key = pieces.pop().toLowerCase();
    return [...pieces.sort(), key].join('+');
  });
}
export function chordsOverlap(a, b) { return variants(a).some((value) => variants(b).includes(value)); }
export function appShortcutAction(event, bindings) {
  if (event.isComposing || event.repeat || event.defaultPrevented) return null;
  const chord = appShortcutFor(event);
  return APP_BINDINGS.find(({ id }) => chordsOverlap(chord, bindings[id]))?.id || null;
}
export function shortcutLabel(chord) {
  if (!chord) return 'Nicht belegt';
  return chord.replace(/Mod/g, '⌘/Ctrl').replace(/Meta/g, '⌘').replace(/Shift/g, '⇧').replace(/Alt/g, '⌥').replace(/ArrowLeft/g, '←').replace(/ArrowRight/g, '→').replace(/ArrowDown/g, '↓').replace(/ArrowUp/g, '↑').replace(/Backspace/g, '⌫').replace(/(^|\+)([a-z])$/i, (_, prefix, key) => `${prefix}${key.toUpperCase()}`);
}
function actionName(action) {
  return PRESENTIFY_ACTION_NAMES[action] || (action.startsWith('color') ? `Lieblingsfarbe ${action.slice(5)}` : `Linienstärke ${action.slice(5)}`);
}
export function shortcutConflict(id, chord, appBindings, presentifyBindings, allowLegacyDefault = false) {
  if (!chord) return id.startsWith('app:') ? 'App-Kürzel benötigen eine Modifikatortaste und eine Taste.' : '';
  if (id.startsWith('app:') && !/(Mod|Meta|Ctrl|Alt)\+/.test(chord)) return 'App-Kürzel benötigen eine Modifikatortaste (Cmd, Ctrl oder Alt).';
  const key = chord.split('+').at(-1);
  if (['Escape', 'Tab', 'Enter', ' ', 'Delete', 'ArrowUp', 'ArrowDown'].includes(key) || chord === '?' || (key === 'Backspace' && id !== 'presentify:clear')) return 'Diese Taste ist für Navigation oder Dialoge fest reserviert.';
  const browser = ['Mod+q', 'Mod+w', 'Mod+r', 'Mod+t', 'Mod+n', 'Mod+l', 'Mod+Shift+t', 'Mod+Shift+n', 'Mod+Shift+w', 'Alt+F4', 'Meta+ ', 'Meta+Tab', 'Ctrl+Alt+Delete', 'F5', 'F11', 'F12'];
  if (!(allowLegacyDefault && DEFAULT_SHORTCUTS[id.split(':')[1]] === chord) && browser.some((reserved) => chordsOverlap(chord, reserved))) return 'Diese Kombination ist für Browser oder Betriebssystem reserviert. Bitte eine andere wählen.';
  for (const binding of APP_BINDINGS) {
    if (id !== `app:${binding.id}` && chordsOverlap(chord, appBindings[binding.id])) return `Bereits belegt: ${binding.label}. Bitte eine andere Kombination wählen.`;
  }
  const fixed = [['Mod+g', 'Gruppieren'], ['Mod+Shift+g', 'Gruppierung aufheben']];
  for (const [value, label] of fixed) if (chordsOverlap(chord, value)) return `Bereits belegt: ${label} (fest). Bitte eine andere Kombination wählen.`;
  if (id.startsWith('presentify:') && chordsOverlap(chord, 'Mod+s')) return 'Cmd/Ctrl+S ist für die App fest reserviert.';
  for (const [action, value] of Object.entries(presentifyBindings)) {
    if (id !== `presentify:${action}` && chordsOverlap(chord, value)) return `Bereits belegt: ${actionName(action)} (Presentify). Bitte eine andere Kombination wählen.`;
  }
  return '';
}
export function saveShortcut(storage, userKey, id, chord) {
  const [scope, action] = id.split(':');
  if (scope === 'app' ? !APP_BINDINGS.some(({ id: value }) => value === action) : scope !== 'presentify' || !Object.hasOwn(DEFAULT_SHORTCUTS, action)) return { error: 'Unbekanntes Tastenkürzel.' };
  const app = readAppBindings(storage, userKey);
  const settings = readSettings(storage, `lm_presentify_v1:${userKey}`);
  const error = shortcutConflict(id, chord, app, settings.shortcuts);
  if (error) return { error };
  return scope === 'app'
    ? persistShortcuts(storage, `lm_shortcuts_v1:${userKey}`, { ...app, [action]: chord })
    : persistShortcuts(storage, `lm_presentify_v1:${userKey}`, { ...settings, shortcuts: { ...settings.shortcuts, [action]: chord } });
}
function persistShortcuts(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return { error: '' };
  } catch { return { error: 'Das Kürzel konnte nicht lokal gespeichert werden. Die bisherige Belegung bleibt erhalten.' }; }
}
export function resetPresentifyShortcuts(storage, userKey) {
  const app = readAppBindings(storage, userKey);
  const key = `lm_presentify_v1:${userKey}`;
  const settings = readSettings(storage, key);
  // Validate the complete candidate before a single write. Legacy browser
  // reservations (e.g. Ctrl+L) are intentional defaults, not new assignments.
  for (const [action, chord] of Object.entries(DEFAULT_SHORTCUTS)) {
    const error = shortcutConflict(`presentify:${action}`, chord, app, DEFAULT_SHORTCUTS, true);
    if (error) return { error };
  }
  return persistShortcuts(storage, key, { ...settings, shortcuts: { ...DEFAULT_SHORTCUTS } });
}
