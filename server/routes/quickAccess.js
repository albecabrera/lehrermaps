import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pool from '../db.js';
import auth, { teacherOnly } from '../middleware/auth.js';
import { safeFileName, validateFileContent } from '../lib/fileValidation.js';
import { decryptPin, encryptPin } from '../lib/quickAccessPins.js';

const router = Router();
router.use(auth, teacherOnly);
const storageRoot = process.env.QUICK_ACCESS_STORAGE_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../storage/private/quick-access');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
const categories = new Set(['ucs', 'anton', 'swimming']);
const extensions = new Set(['pdf', 'png', 'jpg', 'jpeg', 'docx', 'xlsx', 'csv']);
const userId = (req) => Number(req.user?.user_id ?? req.user?.id ?? 1);
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const id = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
const fail = (res, message, status = 400) => res.status(status).json({ error: message });
const noStore = (res) => res.set('Cache-Control', 'private, no-store');
export function publicPin(row) {
  const { encrypted_pin: _encryptedPin, ...safe } = row;
  return { ...safe, has_pin: true };
}

function tags(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(',');
  return JSON.stringify([...new Set(values.map((tag) => text(String(tag), 60)).filter(Boolean))].slice(0, 20));
}
function documentInput(body = {}) {
  const category = text(body.category, 20);
  const title = text(body.title, 160);
  if (!categories.has(category) || !title) throw new Error('Titel und gültige Kategorie erforderlich');
  return { title, category, description: text(body.description, 2000), school_class: text(body.school_class, 100), school_year: text(body.school_year, 20), tags: tags(body.tags), is_favorite: body.is_favorite === true || body.is_favorite === 'true' ? 1 : 0 };
}
function fileInput(file) {
  if (!file?.buffer) throw new Error('Datei erforderlich');
  const name = safeFileName(file.originalname);
  const extension = path.extname(name).slice(1).toLowerCase();
  if (!extensions.has(extension) || !name || name !== file.originalname) throw new Error('Dateityp oder Dateiname nicht erlaubt');
  validateFileContent(name, file.buffer, 20 * 1024 * 1024);
  return { name, extension };
}
async function ownedItem(req) {
  const itemId = id(req.params.id);
  if (!itemId) return null;
  const [rows] = await pool.execute('SELECT * FROM quick_access_items WHERE id = ? AND user_id = ?', [itemId, userId(req)]);
  return rows[0] || null;
}
async function ownedPin(req) {
  const pinId = id(req.params.id);
  if (!pinId) return null;
  const [rows] = await pool.execute('SELECT * FROM ipad_station_pins WHERE id = ? AND user_id = ?', [pinId, userId(req)]);
  return rows[0] || null;
}

router.get('/quick-access', async (req, res) => {
  const query = `%${text(req.query.q, 120).toLocaleLowerCase()}%`;
  const category = text(req.query.category, 20);
  if (category && !categories.has(category) && category !== 'favorites') return fail(res, 'Ungültiger Filter');
  const sql = `SELECT id, title, category, description, school_class, school_year, tags, original_name, file_type, is_favorite, created_at, updated_at, last_opened_at
    FROM quick_access_items WHERE user_id = ? AND (? = '' OR lower(title || ' ' || category || ' ' || description || ' ' || school_class || ' ' || school_year || ' ' || tags) LIKE ?)
    AND (? != 'favorites' OR is_favorite = 1) AND (? = '' OR ? = 'favorites' OR category = ?)
    ORDER BY is_favorite DESC, last_opened_at DESC, updated_at DESC, id DESC`;
  const [rows] = await pool.execute(sql, [userId(req), text(req.query.q, 120), query, category, category, category, category]);
  noStore(res).json(rows.map((row) => ({ ...row, tags: JSON.parse(row.tags || '[]') })));
});
router.post('/quick-access', upload.single('file'), async (req, res) => {
  let storedName;
  try {
    const item = documentInput(req.body); const file = fileInput(req.file); storedName = randomUUID();
    await mkdir(storageRoot, { recursive: true, mode: 0o700 });
    await writeFile(path.join(storageRoot, storedName), req.file.buffer, { flag: 'wx', mode: 0o600 });
    const [created] = await pool.execute('INSERT INTO quick_access_items (user_id, title, category, description, school_class, school_year, tags, original_name, stored_name, file_type, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [userId(req), item.title, item.category, item.description, item.school_class, item.school_year, item.tags, file.name, storedName, file.extension, item.is_favorite]);
    res.status(201).json({ id: created.insertId });
  } catch (error) { if (storedName) await rm(path.join(storageRoot, storedName), { force: true }); fail(res, error.message); }
});
router.patch('/quick-access/:id', async (req, res) => {
  const item = await ownedItem(req); if (!item) return fail(res, 'Dokument nicht gefunden', 404);
  try { const next = documentInput({ ...item, ...req.body }); await pool.execute('UPDATE quick_access_items SET title = ?, category = ?, description = ?, school_class = ?, school_year = ?, tags = ?, is_favorite = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?', [next.title, next.category, next.description, next.school_class, next.school_year, next.tags, next.is_favorite, item.id, userId(req)]); res.json({ ok: true }); }
  catch (error) { fail(res, error.message); }
});
router.post('/quick-access/:id/replace', upload.single('file'), async (req, res) => {
  const item = await ownedItem(req); if (!item) return fail(res, 'Dokument nicht gefunden', 404);
  let storedName;
  try {
    const file = fileInput(req.file); storedName = randomUUID();
    await mkdir(storageRoot, { recursive: true, mode: 0o700 });
    await writeFile(path.join(storageRoot, storedName), req.file.buffer, { flag: 'wx', mode: 0o600 });
    await pool.execute('UPDATE quick_access_items SET original_name = ?, stored_name = ?, file_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?', [file.name, storedName, file.extension, item.id, userId(req)]);
    await rm(path.join(storageRoot, item.stored_name), { force: true });
    res.json({ ok: true });
  } catch (error) { if (storedName) await rm(path.join(storageRoot, storedName), { force: true }); fail(res, error.message); }
});
router.post('/quick-access/:id/open', async (req, res) => { const item = await ownedItem(req); if (!item) return fail(res, 'Dokument nicht gefunden', 404); await pool.execute('UPDATE quick_access_items SET last_opened_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?', [item.id, userId(req)]); noStore(res).json({ ok: true }); });
router.get('/quick-access/:id/content', async (req, res) => {
  const item = await ownedItem(req); if (!item) return fail(res, 'Dokument nicht gefunden', 404);
  try { const buffer = await readFile(path.join(storageRoot, item.stored_name)); const inline = ['pdf', 'png', 'jpg', 'jpeg'].includes(item.file_type) && req.query.download !== '1'; noStore(res).set({ 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(item.original_name)}` }).type(inline ? item.file_type === 'pdf' ? 'application/pdf' : `image/${item.file_type === 'jpg' ? 'jpeg' : item.file_type}` : 'application/octet-stream').send(buffer); }
  catch { fail(res, 'Datei nicht gefunden', 404); }
});
router.delete('/quick-access/:id', async (req, res) => { const item = await ownedItem(req); if (!item) return fail(res, 'Dokument nicht gefunden', 404); await pool.execute('DELETE FROM quick_access_items WHERE id = ? AND user_id = ?', [item.id, userId(req)]); await rm(path.join(storageRoot, item.stored_name), { force: true }); res.status(204).end(); });

function pinInput(body = {}) { const station_name = text(body.station_name, 160); const school_year_group = text(body.school_year_group, 30); if (!station_name || !school_year_group) throw new Error('Station und Jahrgang erforderlich'); return { station_name, school_year_group, notes: text(body.notes, 1000) }; }
router.get('/ipad-pins', async (req, res) => { const [rows] = await pool.execute('SELECT id, station_name, school_year_group, notes, created_at, updated_at FROM ipad_station_pins WHERE user_id = ? ORDER BY school_year_group, station_name', [userId(req)]); noStore(res).json(rows.map(publicPin)); });
router.post('/ipad-pins', async (req, res) => { try { const data = pinInput(req.body); const encrypted_pin = encryptPin(req.body.pin); const [created] = await pool.execute('INSERT INTO ipad_station_pins (user_id, station_name, school_year_group, encrypted_pin, notes) VALUES (?, ?, ?, ?, ?)', [userId(req), data.station_name, data.school_year_group, encrypted_pin, data.notes]); res.status(201).json({ id: created.insertId }); } catch (error) { fail(res, error.message); } });
router.patch('/ipad-pins/:id', async (req, res) => { const current = await ownedPin(req); if (!current) return fail(res, 'PIN nicht gefunden', 404); try { const data = pinInput({ ...current, ...req.body }); const encrypted = req.body.pin === undefined || req.body.pin === '' ? current.encrypted_pin : encryptPin(req.body.pin); await pool.execute('UPDATE ipad_station_pins SET station_name = ?, school_year_group = ?, notes = ?, encrypted_pin = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?', [data.station_name, data.school_year_group, data.notes, encrypted, current.id, userId(req)]); res.json({ ok: true }); } catch (error) { fail(res, error.message); } });
router.post('/ipad-pins/:id/reveal', async (req, res) => { const current = await ownedPin(req); if (!current) return fail(res, 'PIN nicht gefunden', 404); try { noStore(res).json({ pin: decryptPin(current.encrypted_pin) }); } catch (error) { fail(res, error.message, 500); } });
router.delete('/ipad-pins/:id', async (req, res) => { const current = await ownedPin(req); if (!current) return fail(res, 'PIN nicht gefunden', 404); await pool.execute('DELETE FROM ipad_station_pins WHERE id = ? AND user_id = ?', [current.id, userId(req)]); res.status(204).end(); });
router.use((error, _req, res, next) => { if (error instanceof multer.MulterError) return fail(res, error.code === 'LIMIT_FILE_SIZE' ? 'Datei überschreitet 20 MB' : 'Upload fehlgeschlagen'); next(error); });
export default router;
