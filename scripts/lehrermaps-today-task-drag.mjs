// Isolated rendered-control tests; no application build or live account writes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as taskHelpers from '../client/src/lib/todayTasks.js';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const { transformSync } = require('esbuild');
const source = await readFile(new URL('../client/src/components/TodayDashboard.jsx', import.meta.url), 'utf8');
const { code } = transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' });
let tasks;
let online = true;
let saves;
let hit;
let captured;
let state = [];
let cursor = 0;
const jsx = (type, props) => ({ type, props });
const modules = {
  'react/jsx-runtime': { jsx, jsxs: jsx },
  react: {
    useEffect() {},
    useRef: value => ({ current: value }),
    useState(initial) {
      const slot = cursor++;
      if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
      return [state[slot], value => { state[slot] = value; }];
    },
  },
  '../lib/api': {},
  '../hooks/useIsOnline': { __esModule: true, default: () => online },
  '../lib/offlineSnapshot': { isOfflineFallback: () => false },
  '../lib/todayGreeting': { getTodayGreeting: () => 'Hallo' },
  '../lib/todayTasks': taskHelpers,
  '../lib/pendingSync': { usePendingSync: options => {
    // Exercise the real dashboard normalization on every render and write.
    tasks = options.normalizeValue({ tasks });
    return [tasks, next => { tasks = options.normalizeValue(next); saves++; }, { hydrated: true, status: 'saved' }];
  } },
};
const module = { exports: {} };
vm.runInNewContext(code, { module, exports: module.exports, require: name => {
  assert.ok(name in modules, `Unexpected import: ${name}`);
  return modules[name];
}, document: { elementFromPoint: () => hit }, console, Date, Set });
function render() { cursor = 0; return module.exports.default(); }
function all(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(item => all(item, predicate));
  return [...(predicate(node) ? [node] : []), ...all(node.props?.children, predicate)];
}
function reset() {
  tasks = ['a', 'b', 'c', 'd'].map(id => ({ id, text: id, done: id === 'd' }));
  state = []; saves = 0; online = true;
}
function fixture() {
  const tree = render();
  const cards = all(tree, node => Boolean(node.props?.['data-today-task-id']));
  cards.forEach((card, index) => {
    card.dataset = { todayTaskId: card.props['data-today-task-id'] };
    card.getBoundingClientRect = () => ({ top: Math.floor(index / 2) * 100 });
  });
  const handles = cards.map(card => all(card, node => node.props?.className?.includes('lm-task-drag-handle'))[0]);
  return { cards, handles };
}
for (const [from, to] of [[0, 1], [1, 0], [0, 2], [2, 0]]) {
  reset();
  const { cards, handles } = fixture();
  const control = { focus() {}, setPointerCapture(id) { captured = id; } };
  handles[from].props.onPointerDown({ button: 0, pointerId: 7, currentTarget: control, preventDefault() {} });
  assert.equal(captured, 7);
  hit = { closest: () => cards[to] };
  handles[from].props.onPointerMove({ clientX: 20, clientY: 20 });
  handles[from].props.onPointerUp({ clientX: 20, clientY: 20 });
  assert.equal(tasks[to].id, cards[from].dataset.todayTaskId);
  assert.equal(saves, 1);
  assert.deepEqual(render() && tasks.map(task => task.id), taskHelpers.moveTodayTask(['a', 'b', 'c', 'd'].map(id => ({ id })), cards[from].dataset.todayTaskId, cards[to].dataset.todayTaskId).map(task => task.id));
}
reset();
let { cards, handles } = fixture();
handles[0].props.onKeyDown({ key: 'ArrowDown', preventDefault() {}, currentTarget: { closest: () => ({ children: cards }) } });
assert.equal(tasks[2].id, 'a');
reset();
({ cards, handles } = fixture());
handles[0].props.onPointerDown({ button: 0, pointerId: 1, preventDefault() {}, currentTarget: { focus() {}, setPointerCapture() {} } });
hit = { closest: () => cards[2] };
handles[0].props.onPointerCancel({});
handles[0].props.onPointerUp({});
assert.equal(saves, 0);
online = false;
({ handles } = fixture());
assert.equal(handles[0].props.disabled, true);
handles[0].props.onKeyDown({ key: 'ArrowRight', preventDefault() {}, currentTarget: { closest: () => ({ children: cards }) } });
assert.equal(saves, 0);
console.log('PASS: rendered task controls move left/right/up/down, retain order on refresh, support keyboard, cancel safely and respect read-only mode.');
