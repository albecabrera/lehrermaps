import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, DEFAULT_SHORTCUTS, annotationColors, presentifyShortcutEntries, shortcutAction, shortcutFor, constrainPoint, bounds, hit, connectable, connectorAnchor, expandGroupSelection, groupItems, ungroupItems, unlinkConnectors, moveItems, historyPush, historyUndo, historyRedo, readSettings, projectItem, moveViewportItems, drawItem, textFontSize, resizeTextFont, resizeTextItems } from '../presentify.js';
const event = (key, modifiers = {}) => ({ key, ...modifiers });
const state = { annotate: true, halo: false, spotlight: false, zoom: false };
test('original control globals remain distinct from command history and app save', () => {
  assert.equal(shortcutAction(event('z', { ctrlKey: true }), DEFAULT_SETTINGS, state), 'zoom');
  assert.equal(shortcutAction(event('z', { metaKey: true }), DEFAULT_SETTINGS, state), 'undo');
  assert.equal(shortcutAction(event('z', { metaKey: true, shiftKey: true }), DEFAULT_SETTINGS, state), 'redo');
  assert.equal(shortcutAction(event('s', { metaKey: true }), DEFAULT_SETTINGS, state), null);
  assert.equal(shortcutAction(event('s', { ctrlKey: true }), DEFAULT_SETTINGS, state), null);
  assert.equal(shortcutAction(event('a', { ctrlKey: true, altKey: true }), DEFAULT_SETTINGS, state), 'bare');
});
test('editable fields, composition, repeats and inactive modes are not intercepted', () => {
  assert.equal(shortcutAction(event('a', { ctrlKey: true, target: { closest: () => ({}) } }), DEFAULT_SETTINGS, state), null);
  assert.equal(shortcutAction(event('f', { isComposing: true }), DEFAULT_SETTINGS, state), null);
  assert.equal(shortcutAction(event('f', { repeat: true }), DEFAULT_SETTINGS, state), null);
  assert.equal(shortcutAction(event('f'), DEFAULT_SETTINGS, { annotate: false }), null);
  assert.equal(shortcutAction(event('f'), DEFAULT_SETTINGS, { annotate: true, interact: true }), null);
  assert.equal(shortcutAction(event('.', { ctrlKey: true }), DEFAULT_SETTINGS, state), null);
  assert.equal(shortcutAction(event('.', { ctrlKey: true }), DEFAULT_SETTINGS, { ...state, zoom: true }), 'zoomIn');
});
test('Cmd/Ctrl+G groups a nonempty active selection while editable targets retain native shortcuts', () => {
  assert.equal(shortcutAction(event('g', { metaKey: true }), DEFAULT_SETTINGS, state, ['a', 'b']), 'group');
  assert.equal(shortcutAction(event('g', { ctrlKey: true }), DEFAULT_SETTINGS, state, ['a']), 'group');
  assert.equal(shortcutAction(event('G', { metaKey: true, shiftKey: true }), DEFAULT_SETTINGS, state, ['a']), 'ungroup');
  assert.equal(shortcutAction(event('g', { metaKey: true }), DEFAULT_SETTINGS, state, []), null);
  assert.equal(shortcutAction(event('g', { metaKey: true, target: { closest: () => ({}) } }), DEFAULT_SETTINGS, state, ['a', 'b']), null);
  assert.equal(shortcutAction(event('g', { metaKey: true }), DEFAULT_SETTINGS, { ...state, interact: true }, ['a', 'b']), null);
});
test('all original tools, colors and exact widths are registered', () => {
  for (let i = 1; i <= 9; i++) assert.equal(shortcutAction(event(String(i), { ctrlKey: true, altKey: true }), DEFAULT_SETTINGS, state), `width${i}`);
  assert.equal(shortcutFor(event('Z', { metaKey: true, shiftKey: true })), 'Meta+Shift+z');
  assert.equal(DEFAULT_SHORTCUTS.whiteboard, 'w');
  assert.equal(DEFAULT_SHORTCUTS.randomColors, '6'); assert.equal(DEFAULT_SHORTCUTS.gradient, '');
});
test('shortcut catalog reflects configured Presentify keys, toolbar tools and fixed grouping shortcuts', () => {
  const entries = presentifyShortcutEntries({ ...DEFAULT_SHORTCUTS, text: 'x', gradient: '' });
  assert(entries.some(({ label, chord }) => label === 'Text' && chord === 'x'));
  assert(entries.some(({ label, chord }) => label === 'Farbverlauf' && chord === '—'));
  assert(entries.some(({ label, chord }) => label === 'Gruppieren' && chord === 'Meta/Ctrl+G'));
  assert(entries.some(({ label, chord }) => label === 'Gruppierung aufheben' && chord === 'Meta/Ctrl+Shift+G'));
  assert(entries.some(({ label, chord }) => label === 'Verbinden' && chord === 'Werkzeugleiste'));
});
test('square, circle and snapped straight constraints', () => {
  assert.deepEqual(constrainPoint({ x: 10, y: 10 }, { x: 20, y: 40 }, 'rectangle', true), { x: 40, y: 40 });
  assert.deepEqual(constrainPoint({ x: 10, y: 10 }, { x: 2, y: 40 }, 'ellipse', true), { x: -20, y: 40 });
  const p = constrainPoint({ x: 0, y: 0 }, { x: 30, y: 2 }, 'pen', true); assert.equal(p.y, 0);
});
test('history preserves independent boards and clears redo on new ink', () => {
  const empty = { items: [], past: [], future: [] }, a = [{ id: 'a' }], b = [...a, { id: 'b' }];
  const history = historyPush(historyPush(empty, a), b);
  assert.deepEqual(historyUndo(history).items, a);
  assert.deepEqual(historyRedo(historyUndo(history)).items, b);
  assert.deepEqual(historyPush(historyUndo(history), [{ id: 'c' }]).future, []);
  assert.deepEqual(empty.items, []);
});
test('selection moves selected shapes only without mutating source', () => {
  const items = [{ id: 'a', kind: 'pen', points: [{ x: 10, y: 20 }, { x: 30, y: 40 }] }, { id: 'b', kind: 'ellipse', points: [{ x: 100, y: 100 }, { x: 120, y: 120 }] }];
  assert.equal(hit(items[0], { x: 20, y: 30 }), true);
  assert.equal(hit(items[0], { x: 100, y: 100 }), false);
  const moved = moveItems(items, ['a'], { x: 5, y: 6 });
  assert.deepEqual(moved[0].points[0], { x: 15, y: 26 }); assert.equal(moved[1], items[1]); assert.equal(items[0].points[0].x, 10);
  assert.equal(bounds({ kind: 'text', width: 4, text: 'Hello', points: [{ x: 50, y: 50 }] }).w > 50, true);
});
test('group selection expands from any member and grouping, movement, undo and ungrouping stay atomic', () => {
  const items = [
    { id: 'a', kind: 'pen', points: [{ x: 10, y: 20 }], viewport: { w: 100, h: 100 } },
    { id: 'b', kind: 'text', text: 'hello', fontSize: 20, points: [{ x: 40, y: 50 }], viewport: { w: 100, h: 100 } },
    { id: 'c', kind: 'ellipse', points: [{ x: 80, y: 80 }], viewport: { w: 100, h: 100 } },
  ];
  const grouped = groupItems(items, ['a', 'b'], 'group-1');
  assert.deepEqual(expandGroupSelection(grouped, ['b']), ['a', 'b']);
  assert.deepEqual(expandGroupSelection(grouped, ['c']), ['c']);
  assert.equal(groupItems(items, ['a'], 'unused'), items, 'a single ungrouped item cannot be grouped');
  const selection = expandGroupSelection(grouped, ['a']);
  const moved = moveViewportItems(grouped, selection, { x: 12, y: -5 }, { w: 100, h: 100 });
  assert.deepEqual(moved[0].points[0], { x: 22, y: 15 });
  assert.deepEqual(moved[1].points[0], { x: 52, y: 45 });
  assert.deepEqual(moved[2].points[0], { x: 80, y: 80 });
  const history = historyPush({ items, past: [], future: [] }, grouped);
  assert.deepEqual(historyUndo(history).items, items);
  assert.deepEqual(historyRedo(historyUndo(history)).items, grouped);
  const ungrouped = ungroupItems(grouped, ['b']);
  assert.equal('groupId' in ungrouped[0], false);
  assert.equal('groupId' in ungrouped[1], false);
  assert.equal(ungrouped[2], grouped[2]);
  assert.equal(ungroupItems(items, ['a']), items, 'ungrouping standalone selection is a no-op');
});

test('connector selection expands transitively and unlinking leaves an independently selectable arrow', () => {
  const field = { id: 'field', kind: 'text', text: 'Name', fontSize: 20, points: [{ x: 10, y: 50 }] };
  const shape = { id: 'shape', kind: 'rectangle', points: [{ x: 160, y: 30 }, { x: 220, y: 80 }] };
  const connector = { id: 'connector', kind: 'arrow', points: [{ x: 100, y: 40 }, { x: 160, y: 55 }], connectedItemIds: ['field', 'shape'] };
  assert.equal(connectable(field), true);
  assert.equal(connectable(shape), true);
  assert.equal(connectable(connector), false);
  const fieldAnchor = connectorAnchor(field, { x: 180, y: 40 });
  assert.ok(fieldAnchor.x > bounds(field).x + bounds(field).w / 2, 'anchor should face target on the right');
  const connected = [field, shape, connector].map((item) => ({ ...item, viewport: { w: 400, h: 300 } }));
  const ids = expandGroupSelection(connected, ['shape']);
  assert.deepEqual(ids, ['field', 'shape', 'connector']);
  const moved = moveViewportItems(connected, ids, { x: 15, y: -4 }, { w: 400, h: 300 });
  assert.deepEqual(moved.map((item) => item.points[0]), [{ x: 25, y: 46 }, { x: 175, y: 26 }, { x: 115, y: 36 }]);
  const moveHistory = historyPush({ items: connected, past: [], future: [] }, moved);
  assert.deepEqual(historyRedo(historyUndo(moveHistory)).items, moved, 'undo/redo preserves the complete connected move');
  const linked = [field, shape, { ...connector, groupId: 'group' }];
  const free = unlinkConnectors(linked, ['connector']);
  assert.equal(free[2].kind, 'arrow');
  assert.equal('connectedItemIds' in free[2], false);
  assert.equal('groupId' in free[2], false);
  assert.deepEqual(expandGroupSelection(free, ['connector']), ['connector']);
  assert.equal(free[0], linked[0]);
  assert.equal(unlinkConnectors(free, ['field']), free, 'unlinking a non-connector is a no-op');
});
test('settings tolerate malformed storage and clamp unsafe dimensions', () => {
  const storage = (value) => ({ getItem: () => value });
  assert.equal(readSettings(storage('{'), 'user').width, 4);
  const settings = readSettings(storage(JSON.stringify({ width: 500, cursorSize: -2, zoomLevel: 90, colors: ['red'], shortcuts: { pen: 'p' } })), 'user');
  assert.equal(settings.width, 9); assert.equal(settings.cursorSize, 30); assert.equal(settings.zoomLevel, 8); assert.equal(settings.colors.length, 5); assert.equal(settings.shortcuts.pen, 'p'); assert.equal(settings.shortcuts.zoom, 'Ctrl+z');
});

test('German punctuation consumes only character-producing Shift and AltGraph modifiers', () => {
  const slash = event('/', { shiftKey: true, code: 'Digit7' });
  assert.equal(shortcutFor(slash), '/'); assert.equal(shortcutAction(slash, DEFAULT_SETTINGS, state), 'help');
  const zoom = event('/', { ctrlKey: true, shiftKey: true, code: 'Digit7' });
  assert.equal(shortcutFor(zoom), 'Ctrl+/'); assert.equal(shortcutAction(zoom, DEFAULT_SETTINGS, { ...state, zoom: true }), 'fullZoom');
  for (const [key, code, action] of [['[', 'Digit8', 'thinner'], [']', 'Digit9', 'thicker']]) {
    const bracket = event(key, { code, ctrlKey: true, altKey: true, getModifierState: (name) => name === 'AltGraph' });
    assert.equal(shortcutFor(bracket), key); assert.equal(shortcutAction(bracket, DEFAULT_SETTINGS, state), action);
    assert.equal(shortcutAction({ ...bracket, getModifierState: () => false }, DEFAULT_SETTINGS, state), action);
  }
  assert.equal(shortcutAction(event('=', { ctrlKey: true, shiftKey: true, code: 'Digit0' }), DEFAULT_SETTINGS, { ...state, halo: true }), 'larger');
});
test('deliberate custom punctuation chords and recorder normalization round-trip', () => {
  for (const keyboardEvent of [event('/', { code: 'Slash', ctrlKey: true, shiftKey: true }), event('[', { code: 'BracketLeft', ctrlKey: true, altKey: true, getModifierState: () => false }), event('[', { code: 'BracketLeft', altKey: true })]) {
    const chord = shortcutFor(keyboardEvent);
    const custom = { ...DEFAULT_SETTINGS, shortcuts: { ...DEFAULT_SHORTCUTS, pen: chord } };
    assert.equal(shortcutAction(keyboardEvent, custom, state), 'pen');
  }
  const recorded = shortcutFor(event('/', { code: 'Digit7', shiftKey: true }));
  const custom = { ...DEFAULT_SETTINGS, shortcuts: { ...DEFAULT_SHORTCUTS, help: '', pen: recorded } };
  assert.equal(shortcutAction(event('/', { code: 'Digit7', shiftKey: true }), custom, state), 'pen');
});
test('Random Colors samples fresh stable gradient endpoints per annotation without altering favorites', () => {
  let seed = 0; const random = () => ((seed++ % 10) / 10);
  const options = { colors: [...DEFAULT_SETTINGS.colors], colorIndex: 0, randomColors: true };
  const first = annotationColors(options, random), second = annotationColors(options, random);
  assert.equal(first.gradient, true); assert.notEqual(first.color, second.color); assert.notEqual(first.endColor, second.endColor);
  assert.match(first.color, /^#[0-9a-f]{6}$/); assert.notEqual(first.color, first.endColor);
  assert.deepEqual(options.colors, DEFAULT_SETTINGS.colors);
  const history = historyPush({ items: [], past: [], future: [] }, [{ id: 'random', ...first }]);
  assert.deepEqual(historyRedo(historyUndo(history)).items[0], { id: 'random', ...first });
  assert.deepEqual(annotationColors({ ...options, randomColors: false, gradient: true }), { color: options.colors[0], endColor: options.colors[1], gradient: true });
});

test('viewport projection follows resizing and scrolling without mutating stored ink', () => {
  const item = { viewport: { w: 100, h: 100 }, points: [{ x: 50, y: 40 }] };
  assert.deepEqual(projectItem(item, { w: 200, h: 300 }, { x: 10, y: 20 }).points, [{ x: 90, y: 100 }]);
  assert.deepEqual(item.points, [{ x: 50, y: 40 }]);
  assert.deepEqual(moveViewportItems([{ ...item, id: 'a' }], ['a'], { x: 20, y: 30 }, { w: 200, h: 300 })[0].points, [{ x: 60, y: 50 }]);
});
test('bounded immutable history retains at most fifty undo states', () => {
  let history = { items: [], past: [], future: [] };
  for (let i = 0; i < 100; i++) history = historyPush(history, [{ id: i }]);
  assert.equal(history.past.length, 50);
});
test('highlighter stores configurable opacity at the rendering boundary', () => {
  let alpha;
  const ctx = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() { alpha = this.globalAlpha; } };
  drawItem(ctx, { kind: 'highlighter', width: 4, color: '#112233', opacity: .6, points: [{ x: 1, y: 1 }] });
  assert.equal(alpha, .6);
});

test('screenshot palette defaults and saved favorites remain distinct', () => {
  assert.deepEqual(DEFAULT_SETTINGS.colors, ['#ff426a', '#00c3e8', '#8bed31', '#a35cff', '#ffc329']);
  const colors = ['#112233', '#223344', '#334455', '#445566', '#556677'];
  assert.deepEqual(readSettings({ getItem: () => JSON.stringify({ colors }) }, 'fixture').colors, colors);
});
test('halo shortcut migrates reserved save chords without colliding with a custom binding', () => {
  assert.equal(shortcutAction(event('h', { ctrlKey: true, altKey: true }), DEFAULT_SETTINGS, state), 'halo');
  for (const halo of ['Ctrl+s', 'Meta+s']) {
    const settings = readSettings({ getItem: () => JSON.stringify({ shortcuts: { halo } }) }, 'fixture');
    assert.equal(settings.shortcuts.halo, DEFAULT_SHORTCUTS.halo);
    assert.equal(shortcutAction(event('s', { ctrlKey: true }), settings, state), null);
  }
  const occupied = readSettings({ getItem: () => JSON.stringify({ shortcuts: { halo: 'Ctrl+s', pen: DEFAULT_SHORTCUTS.halo } }) }, 'fixture');
  assert.equal(occupied.shortcuts.halo, '');
});


test('text corner drag scales actual font size in both directions with safe limits', () => {
  const start = { x: 100, y: 100 }, box = { w: 200, h: 80 };
  assert.equal(resizeTextFont(30, start, { x: 300, y: 180 }, box), 60);
  assert.equal(resizeTextFont(30, start, { x: 0, y: 60 }, box), 15);
  assert.equal(resizeTextFont(30, start, { x: -1000, y: -1000 }, box), 12);
  assert.equal(resizeTextFont(30, start, { x: 10000, y: 10000 }, box), 160);
  assert.equal(textFontSize({ width: 4 }), 30, 'legacy width-based text remains readable');
  assert.equal(textFontSize({ fontSize: NaN, width: 4 }), 30);
});
test('resized text uses stored font size for canvas, export, selection and history', () => {
  const item = { id: 'text', kind: 'text', fontSize: 72, width: 4, text: 'Hello', color: '#112233', points: [{ x: 50, y: 100 }] };
  const calls = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, stroke() {}, fillText(text, x, y) { calls.push({ font: this.font, text, x, y }); } };
  drawItem(ctx, item);
  assert.deepEqual(calls[0], { font: '600 72px sans-serif', text: 'Hello', x: 50, y: 100 });
  assert.deepEqual(bounds(item), { x: 42, y: 20, w: 232, h: 88 });
  assert.equal(hit(item, { x: 260, y: 50 }), true);
  assert.equal(projectItem(item, { w: 390, h: 844 }).fontSize, 72);
  const history = historyPush({ items: [], past: [], future: [] }, [item]);
  assert.deepEqual(historyUndo(history).items, []);
  assert.equal(historyRedo(historyUndo(history)).items[0].fontSize, 72);
  drawItem(ctx, { ...item, fontSize: undefined });
  assert.equal(calls[1].font, '600 30px sans-serif');
});

test('resizing committed text preserves anchors and other items, including legacy text', () => {
  const legacy = { id: 'legacy', kind: 'text', width: 4, text: 'Hello', points: [{ x: 50, y: 100 }], viewport: { w: 390, h: 844 }, color: '#ff426a' };
  const shape = { id: 'shape', kind: 'rectangle', points: [{ x: 10, y: 10 }, { x: 20, y: 20 }] };
  const original = [legacy, shape], resized = resizeTextItems(original, 'legacy', 60);
  assert.equal(resized[0].fontSize, 60);
  assert.equal(resized[0].points, legacy.points);
  assert.equal(resized[0].viewport, legacy.viewport);
  assert.equal(resized[0].color, legacy.color);
  assert.equal(resized[1], shape);
  assert.equal(legacy.fontSize, undefined);
  assert(bounds(resized[0]).w > bounds(legacy).w);
  const initial = { items: original, past: [], future: [] }, history = historyPush(initial, resized);
  assert.deepEqual(historyUndo(history).items, original);
  assert.deepEqual(historyRedo(historyUndo(history)).items, resized);
  assert.equal(resizeTextItems(original, 'legacy', -100)[0].fontSize, 12);
  assert.equal(resizeTextItems(original, 'shape', 60)[1], shape);
});
