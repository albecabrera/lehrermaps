import { Router } from 'express';
import pool from '../db.js';
import auth, { teacherOnly } from '../middleware/auth.js';

const router = Router();
router.use(auth, teacherOnly);

function teacherId(req) {
  return Number.isInteger(req.user?.user_id) && req.user.user_id > 0 ? req.user.user_id : null;
}

function parseJson(value, fallback) {
  try { return JSON.parse(value); } catch { return fallback; }
}

export function createOfflineSnapshotRouter({ db = pool, authenticate = auth, authorizeTeacher = teacherOnly } = {}) {
  const snapshotRouter = Router();
  snapshotRouter.use(authenticate, authorizeTeacher);
  snapshotRouter.get('/offline-snapshot', createOfflineSnapshotHandler(db));
  return snapshotRouter;
}

export function createOfflineSnapshotHandler(db = pool) {
  return async (req, res) => {
    const userId = teacherId(req);
    if (!userId) return res.status(403).json({ error: 'Authenticated teacher identity is required' });
    res.set('Cache-Control', 'no-store');
    try {
      // Only data with an explicit user_id ownership column is included. The
      // legacy global folders/files/links/exams tables are intentionally absent.
      const [scheduleRows] = await db.execute('SELECT data FROM schedule WHERE user_id = ?', [userId]);
      const [taskRows] = await db.execute('SELECT tasks_json FROM today_dashboard_tasks WHERE user_id = ?', [userId]);
      const [noteRows] = await db.execute('SELECT note_date, content FROM today_dashboard_notes WHERE user_id = ? ORDER BY note_date', [userId]);
      const [checklistRows] = await db.execute('SELECT items_json FROM bug_checklists WHERE user_id = ?', [userId]);
      const [boardRows] = await db.execute('SELECT board_json FROM brainstorming_boards WHERE user_id = ?', [userId]);
      const [reflectionRows] = await db.execute('SELECT * FROM reflection_boards WHERE user_id = ?', [userId]);

      let reflectionBoard = null;
      if (reflectionRows[0]) {
        const [items] = await db.execute(
          'SELECT id, category, content, likes, sort_order AS sortOrder, created_at AS createdAt, updated_at AS updatedAt FROM reflection_items WHERE board_id = ? ORDER BY sort_order, id',
          [reflectionRows[0].id],
        );
        const row = reflectionRows[0];
        reflectionBoard = {
          id: row.id,
          metadata: { subject: row.subject, className: row.class_name, topic: row.topic, date: row.reflection_date },
          question: row.current_question,
          items,
          updatedAt: row.updated_at,
        };
      }

      // complete is emitted only after every allowlisted query succeeds.
      return res.json({
        version: 1,
        complete: true,
        fetchedAt: new Date().toISOString(),
        teacherId: userId,
        data: {
          schedule: parseJson(scheduleRows[0]?.data, {}),
          todayDashboard: {
            tasks: parseJson(taskRows[0]?.tasks_json, []),
            notes: noteRows.map(({ note_date, content }) => ({ date: note_date, content })),
          },
          bugChecklist: { items: parseJson(checklistRows[0]?.items_json, []) },
          brainstormingBoard: {
            board: parseJson(boardRows[0]?.board_json, { cards: [], connections: [] }),
            exists: Boolean(boardRows[0]),
            updatedAt: null,
          },
          reflectionBoard,
        },
        excluded: ['folders', 'files', 'links', 'exams', 'contacts', 'teacher-hub', 'quick-access-file-content', 'backups', 'ai', 'live-display'],
      });
    } catch (error) {
      // A partial response is never marked complete or persisted by clients.
      return res.status(503).json({ error: 'Offline snapshot is temporarily unavailable' });
    }
  };
}

router.get('/offline-snapshot', createOfflineSnapshotHandler(pool));

export default router;
