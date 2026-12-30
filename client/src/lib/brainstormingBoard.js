export const BRAINSTORMING_BOARD_STORAGE_KEY = 'lm_brainstorming_board_terms';

function parseCardPosition(position) {
  if (!position || typeof position !== 'object') return null;
  const { x, y } = position;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/**
 * Return connector endpoints where a straight line intersects the outside
 * edge of both cards. Coordinates are expressed in the same canvas space as
 * the card rectangles. Keeping this geometry independent from the DOM makes
 * it deterministic and prevents arrows from being anchored to a guessed
 * centre point when cards have different text lengths or font sizes.
 */
export function brainstormingConnectionEndpoints(source, target) {
  if (![source, target].every((rect) => rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite))) return null;
  if (source.width <= 0 || source.height <= 0 || target.width <= 0 || target.height <= 0) return null;
  const rectanglesOverlap = source.x < target.x + target.width
    && source.x + source.width > target.x
    && source.y < target.y + target.height
    && source.y + source.height > target.y;
  if (rectanglesOverlap) return null;

  const sourceCenter = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
  const targetCenter = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  const delta = { x: targetCenter.x - sourceCenter.x, y: targetCenter.y - sourceCenter.y };
  const distance = Math.hypot(delta.x, delta.y);
  if (!distance) return null;

  const direction = { x: delta.x / distance, y: delta.y / distance };
  const edgeDistance = (rect, vector) => Math.min(
    Math.abs(vector.x) > Number.EPSILON ? rect.width / 2 / Math.abs(vector.x) : Number.POSITIVE_INFINITY,
    Math.abs(vector.y) > Number.EPSILON ? rect.height / 2 / Math.abs(vector.y) : Number.POSITIVE_INFINITY,
  );
  const sourceOffset = edgeDistance(source, direction);
  const targetOffset = edgeDistance(target, direction);

  return {
    x1: sourceCenter.x + direction.x * sourceOffset,
    y1: sourceCenter.y + direction.y * sourceOffset,
    x2: targetCenter.x - direction.x * targetOffset,
    y2: targetCenter.y - direction.y * targetOffset,
  };
}

// Keep the colour names stable: they are stored with each card and therefore
// form part of the local board data format.
export const BRAINSTORMING_CARD_COLORS = [
  'turquoise',
  'violet',
  'amber',
  'rose',
  'blue',
  'green',
  'orange',
  'cyan',
  'indigo',
  'lime',
  'coral',
  'fuchsia',
];

function parseCardColor(color) {
  return BRAINSTORMING_CARD_COLORS.includes(color) ? color : null;
}

function parseCardConnections(value, cardIds) {
  if (!Array.isArray(value)) return [];
  const known = cardIds ? new Set(cardIds) : null;
  const unique = new Set();
  return value.reduce((connections, entry) => {
    const from = typeof entry?.from === 'string' ? entry.from : '';
    const to = typeof entry?.to === 'string' ? entry.to : '';
    if (!from || !to || from === to || (known && (!known.has(from) || !known.has(to)))) return connections;
    const id = typeof entry?.id === 'string' && entry.id ? entry.id : `${from}->${to}`;
    if (unique.has(id)) return connections;
    unique.add(id); connections.push({ id, from, to }); return connections;
  }, []);
}

export function topmostBrainstormingCardId(cards, defaultPosition = () => ({ x: 0, y: 0 })) {
  return cards.reduce((topmost, card, index) => {
    const position = card.position || defaultPosition(index);
    if (!topmost) return { id: card.id, y: position.y };
    return position.y < topmost.y ? { id: card.id, y: position.y } : topmost;
  }, null)?.id || null;
}

export function parseBrainstormingBoard(value) {
  try {
    const parsed = JSON.parse(value);
    const entries = Array.isArray(parsed) ? parsed : parsed?.cards;
    const cards = parseBrainstormingCards(JSON.stringify(entries || []));
    const connections = parseCardConnections(parsed?.connections, cards.map((card) => card.id));
    return { cards, connections };
  } catch { return { cards: [], connections: [] }; }
}

export function parseBrainstormingTerms(value) {
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((term) => typeof term === 'string').map((term) => term.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function readBrainstormingTerms(storage) {
  try {
    return parseBrainstormingTerms(storage.getItem(BRAINSTORMING_BOARD_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function parseBrainstormingCards(value) {
  try {
    const parsed = JSON.parse(value);
    const entries = Array.isArray(parsed) ? parsed : parsed?.cards;
    if (!Array.isArray(entries)) return [];
    return entries.reduce((cards, entry, index) => {
      const text = typeof entry === 'string' ? entry.trim() : entry?.text?.trim();
      if (!text) return cards;
      cards.push({
        id: typeof entry?.id === 'string' && entry.id ? entry.id : `term-${index}`,
        text,
        groupId: typeof entry?.groupId === 'string' && entry.groupId ? entry.groupId : null,
        color: parseCardColor(entry?.color),
        position: parseCardPosition(entry?.position),
      });
      return cards;
    }, []);
  } catch {
    return [];
  }
}

export function readBrainstormingBoard(storage) {
  try { return parseBrainstormingBoard(storage.getItem(BRAINSTORMING_BOARD_STORAGE_KEY)); }
  catch { return { cards: [], connections: [] }; }
}

export function readBrainstormingCards(storage) {
  return readBrainstormingBoard(storage).cards;
}
