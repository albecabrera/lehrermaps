import { Router } from 'express';
import pool from '../db.js';
import auth, { teacherOnly } from '../middleware/auth.js';

const router = Router();
const MAX_CARDS = 300;
const MAX_CONNECTIONS = 1000;
const MAX_TEXT_LENGTH = 120;
const MAX_GROUP_LENGTH = 60;
const MAX_ID_LENGTH = 128;
const COLORS = new Set(['turquoise', 'violet', 'amber', 'rose', 'blue', 'green', 'orange', 'cyan', 'indigo', 'lime', 'coral', 'fuchsia']);

router.use(auth);
router.use(teacherOnly);

const userIdFor = (req) => Number(req.user?.user_id) || Number(req.user?.id) || 1;
const emptyBoard = () => ({ cards: [], connections: [] });

function normalizeBoard(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !Array.isArray(value.cards) || !Array.isArray(value.connections)
    || value.cards.length > MAX_CARDS || value.connections.length > MAX_CONNECTIONS) return null;

  const ids = new Set();
  const cards = [];
  for (const card of value.cards) {
    if (!card || typeof card !== 'object' || Array.isArray(card)
      || typeof card.id !== 'string' || !card.id || card.id.length > MAX_ID_LENGTH || ids.has(card.id)
      || typeof card.text !== 'string' || !card.text.trim() || card.text.length > MAX_TEXT_LENGTH) return null;
    const position = card.position;
    if (position !== null && position !== undefined && (!position || typeof position !== 'object' || !Number.isFinite(position.x) || !Number.isFinite(position.y))) return null;
    const groupId = typeof card.groupId === 'string' && card.groupId.trim() ? card.groupId.trim().slice(0, MAX_GROUP_LENGTH) : null;
    const color = COLORS.has(card.color) ? card.color : null;
    ids.add(card.id);
    cards.push({ id: card.id, text: card.text.trim(), groupId, color, position: position ? { x: position.x, y: position.y } : null });
  }

  const connectionIds = new Set();
  const connections = [];
  for (const connection of value.connections) {
    if (!connection || typeof connection !== 'object' || Array.isArray(connection)
      || typeof connection.id !== 'string' || !connection.id || connection.id.length > MAX_ID_LENGTH || connectionIds.has(connection.id)
      || typeof connection.from !== 'string' || typeof connection.to !== 'string'
      || !ids.has(connection.from) || !ids.has(connection.to) || connection.from === connection.to) return null;
    connectionIds.add(connection.id);
    connections.push({ id: connection.id, from: connection.from, to: connection.to });
  }
  return { cards, connections };
}

router.get('/brainstorming-board', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT board_json, updated_at FROM brainstorming_boards WHERE user_id = ?', [userIdFor(req)]);
    if (!rows[0]) return res.json({ board: emptyBoard(), exists: false, updatedAt: null });
    let board = emptyBoard();
    try { board = normalizeBoard(JSON.parse(rows[0].board_json)) || emptyBoard(); } catch {}
    res.json({ board, exists: true, updatedAt: rows[0].updated_at });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/brainstorming-board', async (req, res) => {
  const board = normalizeBoard(req.body?.board);
  if (!board) return res.status(400).json({ error: 'Invalid brainstorming board payload' });
  try {
    await pool.execute(
      `INSERT INTO brainstorming_boards (user_id, board_json, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET board_json = excluded.board_json, updated_at = CURRENT_TIMESTAMP`,
      [userIdFor(req), JSON.stringify(board)]
    );
    const [rows] = await pool.execute('SELECT updated_at FROM brainstorming_boards WHERE user_id = ?', [userIdFor(req)]);
    res.json({ board, updatedAt: rows[0]?.updated_at || null });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
