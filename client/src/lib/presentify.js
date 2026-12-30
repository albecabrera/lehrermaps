export const DEFAULT_SHORTCUTS = Object.freeze({ annotate: 'Ctrl+a', bare: 'Ctrl+Alt+a', halo: 'Ctrl+Alt+h', spotlight: 'Ctrl+l', zoom: 'Ctrl+z', smaller: 'Ctrl+-', larger: 'Ctrl+=', zoomOut: 'Ctrl+,', zoomIn: 'Ctrl+.', fullZoom: 'Ctrl+/', pen: 'f', line: 'l', eraser: 'e', select: 'v', arrow: 'a', rectangle: 'r', ellipse: 'c', text: 't', clear: 'Backspace', help: '/', highlighter: 'h', thinner: '[', thicker: ']', touch: 'd', whiteboard: 'w', save: 's', undo: 'Meta+z', redo: 'Meta+Shift+z', color1: '1', color2: '2', color3: '3', color4: '4', color5: '5', randomColors: '6', gradient: '', ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`width${i + 1}`, `Ctrl+Alt+${i + 1}`])) });
export const PRESENTIFY_ACTION_NAMES = Object.freeze({ annotate: 'Zeichnen', bare: 'Ohne Werkzeugleiste', halo: 'Cursor hervorheben', spotlight: 'Spotlight', zoom: 'Lupe', smaller: 'Cursor verkleinern', larger: 'Cursor vergrößern', zoomOut: 'Zoom verringern', zoomIn: 'Zoom erhöhen', fullZoom: 'Vollbild-Zoom', pen: 'Freihand', line: 'Linie', eraser: 'Radierer', select: 'Auswahl', arrow: 'Pfeil', connect: 'Verbinden', rectangle: 'Rechteck', ellipse: 'Kreis', text: 'Text', clear: 'Löschen', help: 'Hilfe', highlighter: 'Textmarker', thinner: 'Linie dünner', thicker: 'Linie dicker', touch: 'Touch', whiteboard: 'Whiteboard', save: 'PNG speichern', undo: 'Rückgängig', redo: 'Wiederholen', group: 'Gruppieren', ungroup: 'Gruppierung aufheben', gradient: 'Farbverlauf', randomColors: 'Zufallsfarben' });
export function presentifyShortcutEntries(shortcuts) {
  const entries = Object.entries(shortcuts).map(([action, chord]) => ({ action, label: PRESENTIFY_ACTION_NAMES[action] || (action.startsWith('color') ? `Lieblingsfarbe ${action.slice(5)}` : action.startsWith('width') ? `Linienstärke ${action.slice(5)}` : action), chord: chord || '—' }));
  return [...entries, { action: 'connect', label: PRESENTIFY_ACTION_NAMES.connect, chord: 'Werkzeugleiste' }, { action: 'group', label: PRESENTIFY_ACTION_NAMES.group, chord: 'Meta/Ctrl+G' }, { action: 'ungroup', label: PRESENTIFY_ACTION_NAMES.ungroup, chord: 'Meta/Ctrl+Shift+G' }];
}
export const DEFAULT_SETTINGS = { colors: ['#ff426a', '#00c3e8', '#8bed31', '#a35cff', '#ffc329'], width: 4, opacity: 1, highlighterOpacity: .35, fill: false, whiteboardTheme: 'light', grid: false, spotlightOpacity: .7, autoErase: false, eraseSeconds: 5, touch: true, cursorSize: 70, cursorShape: 'ring', cursorColor: '#ffbb38', clicks: true, zoomLevel: 2, shortcuts: DEFAULT_SHORTCUTS };
function rawShortcutFor(event) {
  return [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.metaKey && 'Meta', event.shiftKey && 'Shift', event.key.length === 1 ? event.key.toLowerCase() : event.key].filter(Boolean).join('+');
}
export function shortcutFor(event) {
  // Character-producing layout modifiers are not shortcut modifiers. Keep
  // other modifiers (including actual Ctrl for Ctrl+Shift+7 => Ctrl+/).
  const altGraph = event.getModifierState?.('AltGraph') || (['[', ']'].includes(event.key) && ['Digit8', 'Digit9'].includes(event.code) && event.ctrlKey && event.altKey);
  const punctuation = ['/', '[', ']', '=', '-', ',', '.'].includes(event.key);
  const producingShift = event.shiftKey && ((event.key === '/' && event.code === 'Digit7') || (event.key === '=' && event.code === 'Digit0'));
  return rawShortcutFor({ ...event, key: event.key, ctrlKey: event.ctrlKey && !(altGraph && punctuation), altKey: event.altKey && !(altGraph && punctuation), metaKey: event.metaKey, shiftKey: event.shiftKey && !producingShift });
}
export function annotationColors({ colors, colorIndex, gradient = false, randomColors = false }, random = Math.random) {
  const randomColor = () => `#${Array.from({ length: 3 }, () => (64 + Math.floor(random() * 192)).toString(16).padStart(2, '0')).join('')}`;
  return randomColors ? { color: randomColor(), endColor: randomColor(), gradient: true } : { color: colors[colorIndex], endColor: colors[(colorIndex + 1) % colors.length], gradient };
}

export function editableTarget(target) { return Boolean(target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]')); }
export function shortcutAction(event, settings, state, selected = []) {
  if (editableTarget(event.target) || event.isComposing || event.repeat) return null;
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') return null;
  if (state.annotate && !state.interact && (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'g' && selected.length) return event.shiftKey ? 'ungroup' : 'group';
  const chord = shortcutFor(event);
  const action = Object.keys(settings.shortcuts).find((name) => settings.shortcuts[name] === chord);
  if (['annotate', 'bare', 'halo', 'spotlight', 'zoom'].includes(action)) return action;
  if (['smaller', 'larger'].includes(action)) return state.halo || state.spotlight || state.zoom ? action : null;
  if (['zoomOut', 'zoomIn', 'fullZoom'].includes(action)) return state.zoom ? action : null;
  return state.annotate && !state.interact ? action || null : null;
}
export function readSettings(storage, key) {
  try {
    const saved = JSON.parse(storage.getItem(key) || '{}');
    const shortcuts = { ...DEFAULT_SHORTCUTS, ...(saved.shortcuts || {}) };
    if (['Ctrl+s', 'Meta+s'].includes(shortcuts.halo)) shortcuts.halo = Object.entries(shortcuts).some(([name, chord]) => name !== 'halo' && chord === DEFAULT_SHORTCUTS.halo) ? '' : DEFAULT_SHORTCUTS.halo;
    return { ...DEFAULT_SETTINGS, ...saved, colors: Array.isArray(saved.colors) && saved.colors.length === 5 && saved.colors.every((c) => /^#[a-f\d]{6}$/i.test(c)) ? saved.colors : [...DEFAULT_SETTINGS.colors], opacity: Math.min(1, Math.max(.1, Number(saved.opacity) || 1)), highlighterOpacity: Math.min(.8, Math.max(.1, Number(saved.highlighterOpacity) || .35)), spotlightOpacity: Math.min(.9, Math.max(.2, Number(saved.spotlightOpacity) || .7)), whiteboardTheme: saved.whiteboardTheme === 'dark' ? 'dark' : 'light', width: Math.min(9, Math.max(1, Number(saved.width) || 4)), cursorSize: Math.min(500, Math.max(30, Number(saved.cursorSize) || 70)), zoomLevel: Math.min(8, Math.max(1.2, Number(saved.zoomLevel) || 2)), eraseSeconds: Math.min(60, Math.max(1, Number(saved.eraseSeconds) || 5)), shortcuts };
  } catch { return { ...DEFAULT_SETTINGS, colors: [...DEFAULT_SETTINGS.colors] }; }
}
export function constrainPoint(start, point, kind, shift) {
  if (!shift) return point;
  const dx = point.x - start.x, dy = point.y - start.y;
  if (kind === 'rectangle' || kind === 'ellipse') { const size = Math.max(Math.abs(dx), Math.abs(dy)); return { x: start.x + Math.sign(dx || 1) * size, y: start.y + Math.sign(dy || 1) * size }; }
  const length = Math.hypot(dx, dy), angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  return { x: start.x + Math.cos(angle) * length, y: start.y + Math.sin(angle) * length };
}
export const TEXT_SIZE_LIMITS = Object.freeze({ min: 12, max: 160 });
export function textFontSize(item) {
  const size = Number.isFinite(item.fontSize) ? item.fontSize : (item.width || 4) * 4 + 14;
  return Math.min(TEXT_SIZE_LIMITS.max, Math.max(TEXT_SIZE_LIMITS.min, size));
}
export function resizeTextFont(size, start, point, box) {
  // Project the drag onto the box diagonal: either axis can resize the text.
  const scale = 1 + ((point.x - start.x) * box.w + (point.y - start.y) * box.h) / (box.w ** 2 + box.h ** 2);
  return textFontSize({ fontSize: Math.round(size * scale) });
}
export function resizeTextItems(items, id, fontSize) {
  return items.map((item) => item.id === id && item.kind === 'text' ? { ...item, fontSize: textFontSize({ fontSize }) } : item);
}
export function bounds(item) {
  const points = item.points, xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  let x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  if (item.kind === 'text') { w = item.text.length * textFontSize(item) * .6; h = textFontSize(item); y -= h; }
  return { x: x - 8, y: y - 8, w: Math.max(16, w + 16), h: Math.max(16, h + 16) };
}
export function hit(item, point) { const b = bounds(item); return point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h; }
export function connectable(item) { return ['text', 'rectangle', 'ellipse'].includes(item.kind); }
export function connectorAnchor(item, toward) {
  const b = bounds(item), center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = toward.x - center.x, dy = toward.y - center.y;
  if (!dx && !dy) return { x: b.x + b.w, y: center.y };
  const scales = [dx ? (b.w / 2) / Math.abs(dx) : Infinity, dy ? (b.h / 2) / Math.abs(dy) : Infinity];
  const scale = Math.min(...scales);
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}
export function expandGroupSelection(items, selected) {
  const ids = new Set(selected);
  let changed = true;
  while (changed) {
    changed = false;
    const groupIds = new Set(items.filter((item) => ids.has(item.id) && item.groupId).map((item) => item.groupId));
    items.forEach((item) => {
      if (item.groupId && groupIds.has(item.groupId) && !ids.has(item.id)) { ids.add(item.id); changed = true; }
      if (item.connectedItemIds?.length && (ids.has(item.id) || item.connectedItemIds.some((id) => ids.has(id)))) {
        if (!ids.has(item.id)) { ids.add(item.id); changed = true; }
        item.connectedItemIds.forEach((id) => { if (!ids.has(id)) { ids.add(id); changed = true; } });
      }
    });
  }
  return items.filter((item) => ids.has(item.id)).map((item) => item.id);
}
export function groupItems(items, selected, groupId) {
  const ids = new Set(expandGroupSelection(items, selected));
  if (ids.size < 2) return items;
  return items.map((item) => ids.has(item.id) ? { ...item, groupId } : item);
}
export function ungroupItems(items, selected) {
  const ids = new Set(expandGroupSelection(items, selected));
  if (!items.some((item) => ids.has(item.id) && item.groupId)) return items;
  return items.map((item) => {
    if (!ids.has(item.id) || !item.groupId) return item;
    const { groupId, ...ungrouped } = item;
    return ungrouped;
  });
}
export function unlinkConnectors(items, selected) {
  const ids = new Set(selected);
  let changed = false;
  const result = items.map((item) => {
    if (!ids.has(item.id) || !item.connectedItemIds?.length) return item;
    const { connectedItemIds, groupId, ...freeArrow } = item;
    changed = true;
    return freeArrow;
  });
  return changed ? result : items;
}
export function moveItems(items, selected, delta) { return items.map((item) => selected.includes(item.id) ? { ...item, points: item.points.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y })) } : item); }
export function historyPush(history, items) { return { past: [...history.past.slice(-49), history.items], items, future: [] }; }
export function historyUndo(history) { return history.past.length ? { past: history.past.slice(0, -1), items: history.past.at(-1), future: [history.items, ...history.future] } : history; }
export function historyRedo(history) { return history.future.length ? { past: [...history.past, history.items], items: history.future[0], future: history.future.slice(1) } : history; }
export function drawItem(ctx, item) {
  const a = item.points[0], b = item.points.at(-1);
  ctx.save(); ctx.lineWidth = item.kind === 'highlighter' ? item.width * 5 : item.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let color = item.color;
  if (item.gradient) { color = ctx.createLinearGradient(a.x, a.y, b.x === a.x ? a.x + 80 : b.x, b.y); color.addColorStop(0, item.color); color.addColorStop(1, item.endColor); }
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.globalAlpha = item.opacity ?? (item.kind === 'highlighter' ? .35 : 1);
  ctx.beginPath();
  if (item.kind === 'text') { ctx.font = `600 ${textFontSize(item)}px sans-serif`; ctx.fillText(item.text, a.x, a.y); }
  else if (item.kind === 'rectangle') { ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }
  else if (item.kind === 'ellipse') { ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(.5, Math.abs(a.x - b.x) / 2), Math.max(.5, Math.abs(a.y - b.y) / 2), 0, 0, Math.PI * 2); }
  else { ctx.moveTo(a.x, a.y); item.points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y)); if (item.points.length === 1) ctx.lineTo(a.x + .1, a.y); }
  if (item.fill) { ctx.globalAlpha = (item.opacity ?? 1) * .2; ctx.fill(); ctx.globalAlpha = item.opacity ?? 1; }
  ctx.stroke();
  if (item.kind === 'arrow') { const angle = Math.atan2(b.y - a.y, b.x - a.x), size = item.width * 3 + 10; ctx.beginPath(); ctx.moveTo(b.x - size * Math.cos(angle - .5), b.y - size * Math.sin(angle - .5)); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x - size * Math.cos(angle + .5), b.y - size * Math.sin(angle + .5)); ctx.stroke(); }
  ctx.restore();
}

// Persist geometry in its creation viewport; project only at the rendering edge.
export function projectItem(item, viewport, scroll = { x: 0, y: 0 }) {
  const basis = item.viewport || viewport;
  return { ...item, points: item.points.map((p) => ({ x: p.x * viewport.w / basis.w - scroll.x, y: p.y * viewport.h / basis.h - scroll.y })) };
}
export function moveViewportItems(items, selected, delta, viewport) {
  return items.map((item) => selected.includes(item.id) ? { ...item, points: item.points.map((p) => ({ x: p.x + delta.x * (item.viewport?.w || viewport.w) / viewport.w, y: p.y + delta.y * (item.viewport?.h || viewport.h) / viewport.h })) } : item);
}
export function paintWhiteboard(ctx, viewport, settings) {
  ctx.fillStyle = settings.whiteboardTheme === 'dark' ? '#17212d' : '#ffffff';
  ctx.fillRect(0, 0, viewport.w, viewport.h);
  if (!settings.grid) return;
  ctx.strokeStyle = settings.whiteboardTheme === 'dark' ? '#ffffff16' : '#17212d16'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 0; x < viewport.w; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, viewport.h); }
  for (let y = 0; y < viewport.h; y += 32) { ctx.moveTo(0, y); ctx.lineTo(viewport.w, y); }
  ctx.stroke();
}
