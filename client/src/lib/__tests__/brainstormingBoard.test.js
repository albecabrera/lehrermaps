import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAINSTORMING_BOARD_STORAGE_KEY, BRAINSTORMING_CARD_COLORS, brainstormingConnectionEndpoints, parseBrainstormingBoard, parseBrainstormingCards, parseBrainstormingTerms, readBrainstormingTerms, topmostBrainstormingCardId } from '../brainstormingBoard.js';

test('parses stored terms and discards invalid or empty entries', () => {
  assert.deepEqual(parseBrainstormingTerms('[" Idee ", "", 42, null, "zweiter Begriff"]'), ['Idee', 'zweiter Begriff']);
});

test('returns an empty board for malformed data or unavailable storage', () => {
  assert.deepEqual(parseBrainstormingTerms('{invalid'), []);
  assert.deepEqual(readBrainstormingTerms({ getItem: () => { throw new Error('storage unavailable'); } }), []);
  assert.deepEqual(readBrainstormingTerms({ getItem: (key) => {
    assert.equal(key, BRAINSTORMING_BOARD_STORAGE_KEY);
    return null;
  } }), []);
});

test('migrates legacy terms and retains saved card groups', () => {
  assert.deepEqual(parseBrainstormingCards('["Idee", "  Thema "]'), [
    { id: 'term-0', text: 'Idee', groupId: null, color: null, position: null },
    { id: 'term-1', text: 'Thema', groupId: null, color: null, position: null },
  ]);
  assert.deepEqual(parseBrainstormingCards('{"cards":[{"id":"a","text":"Wasser","groupId":"group-a"}]}'), [
    { id: 'a', text: 'Wasser', groupId: 'group-a', color: null, position: null },
  ]);
});


test('retains finite saved positions and drops malformed position data', () => {
  assert.deepEqual(parseBrainstormingCards('{"cards":[{"id":"a","text":"Wasser","position":{"x":240,"y":180}},{"id":"b","text":"Wind","position":{"x":"240","y":180}}]}'), [
    { id: 'a', text: 'Wasser', groupId: null, color: null, position: { x: 240, y: 180 } },
    { id: 'b', text: 'Wind', groupId: null, color: null, position: null },
  ]);
});

test('retains recognized manual card colors and discards unknown colors', () => {
  assert.deepEqual(parseBrainstormingCards('{"cards":[{"id":"a","text":"Wasser","color":"violet"},{"id":"b","text":"Wind","color":"chartreuse"}]}'), [
    { id: 'a', text: 'Wasser', groupId: null, color: 'violet', position: null },
    { id: 'b', text: 'Wind', groupId: null, color: null, position: null },
  ]);
});

test('parses persisted arrow connections only when both cards exist', () => {
  assert.deepEqual(parseBrainstormingBoard(JSON.stringify({ cards: [{ id: 'a', text: 'Wasser' }, { id: 'b', text: 'Wind' }], connections: [
    { id: 'a->b', from: 'a', to: 'b' }, { id: 'missing', from: 'a', to: 'x' }, { id: 'loop', from: 'a', to: 'a' }, { id: 'a->b', from: 'a', to: 'b' },
  ] })), {
    cards: [{ id: 'a', text: 'Wasser', groupId: null, color: null, position: null }, { id: 'b', text: 'Wind', groupId: null, color: null, position: null }],
    connections: [{ id: 'a->b', from: 'a', to: 'b' }],
  });
});

test('selects the manually highest card as the visual lead term', () => {
  const cards = [{ id: 'a', position: { x: 1, y: 180 } }, { id: 'b', position: { x: 1, y: 90 } }, { id: 'c', position: { x: 1, y: 130 } }];
  assert.equal(topmostBrainstormingCardId(cards), 'b');
  assert.equal(topmostBrainstormingCardId([{ id: 'first' }, { id: 'second' }], (index) => ({ x: 0, y: index * 10 })), 'first');
});

test('exposes an expanded unique color palette and persists new colors', () => {
  assert.ok(BRAINSTORMING_CARD_COLORS.length >= 12);
  assert.equal(new Set(BRAINSTORMING_CARD_COLORS).size, BRAINSTORMING_CARD_COLORS.length);
  assert.deepEqual(parseBrainstormingCards('{"cards":[{"id":"a","text":"Wasser","color":"green"},{"id":"b","text":"Wind","color":"fuchsia"}]}'), [
    { id: 'a', text: 'Wasser', groupId: null, color: 'green', position: null },
    { id: 'b', text: 'Wind', groupId: null, color: 'fuchsia', position: null },
  ]);
});

test('anchors horizontal arrows at the outer edge of each card', () => {
  assert.deepEqual(brainstormingConnectionEndpoints(
    { x: 20, y: 40, width: 120, height: 56 },
    { x: 320, y: 32, width: 180, height: 72 },
  ), { x1: 140, y1: 68, x2: 320, y2: 68 });
});

test('anchors diagonal arrows at rectangle boundaries without using card centres', () => {
  const endpoints = brainstormingConnectionEndpoints(
    { x: 0, y: 0, width: 100, height: 100 },
    { x: 200, y: 160, width: 80, height: 60 },
  );
  assert.ok(endpoints);
  assert.equal(endpoints.x1, 100);
  assert.equal(endpoints.y1, 86.84210526315789);
  assert.equal(endpoints.x2, 200);
  assert.equal(endpoints.y2, 160.52631578947367);
});

test('rejects degenerate or malformed connector rectangles', () => {
  assert.equal(brainstormingConnectionEndpoints({ x: 0, y: 0, width: 100, height: 50 }, { x: 50, y: 25, width: 20, height: 20 }), null);
  assert.equal(brainstormingConnectionEndpoints({ x: 0, y: 0, width: 0, height: 50 }, { x: 100, y: 0, width: 20, height: 20 }), null);
  assert.equal(brainstormingConnectionEndpoints({ x: 0, y: 0, width: 100, height: 50 }, { x: 100, y: Number.NaN, width: 20, height: 20 }), null);
});
