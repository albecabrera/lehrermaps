import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { authSchema } from './lib/passwordAuth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Resolve configuration relative to the server directory, rather than the
// process working directory. This keeps one persistent database regardless of
// how the service is launched (systemd, Plesk, or a manual command).
dotenv.config({ path: path.join(__dirname, '.env') });
const configuredPath = process.env.SQLITE_PATH;
const databasePath = configuredPath
  ? path.resolve(__dirname, configuredPath)
  : path.join(__dirname, 'data', 'lehrermaps.sqlite');
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

// SQLite is embedded in Node: no database server, credentials, or network are needed.
const database = new DatabaseSync(databasePath, { enableForeignKeyConstraints: true });
database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

function translate(sql) {
  return sql.replace(/`/g, '')
    .replace(/INSERT\s+IGNORE\s+INTO/gi, 'INSERT OR IGNORE INTO')
    .replace(/NOW\(\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/\bIF\(([^,]+),\s*([^,]+),\s*([^)]+)\)/gi, 'CASE WHEN $1 THEN $2 ELSE $3 END')
    .replace(/([\w.]+)::text/gi, '$1');
}

class Connection {
  async execute(sql, values = []) {
    const query = translate(sql);
    const statement = database.prepare(query);
    if (/^\s*(SELECT|WITH|PRAGMA|EXPLAIN)\b/i.test(query)) return [statement.all(...values), []];
    const result = statement.run(...values);
    if (/^\s*INSERT\b/i.test(query)) return [{ insertId: Number(result.lastInsertRowid), affectedRows: result.changes }, []];
    return [{ affectedRows: result.changes }, []];
  }
  query(sql, values = []) { return this.execute(sql, values); }
  async beginTransaction() { database.exec('BEGIN'); }
  async commit() { database.exec('COMMIT'); }
  async rollback() { try { database.exec('ROLLBACK'); } catch {} }
  release() {}
  transaction(callback) {
    database.exec('BEGIN IMMEDIATE');
    const syncConnection = {
      execute(sql, values = []) {
        const query = translate(sql);
        const statement = database.prepare(query);
        if (/^\s*(SELECT|WITH|PRAGMA|EXPLAIN)\b/i.test(query)) return [statement.all(...values), []];
        const result = statement.run(...values);
        if (/^\s*INSERT\b/i.test(query)) return [{ insertId: Number(result.lastInsertRowid), affectedRows: result.changes }, []];
        return [{ affectedRows: result.changes }, []];
      },
    };
    try {
      const result = callback(syncConnection);
      if (result && typeof result.then === 'function') throw new Error('SQLite transaction callbacks must be synchronous');
      database.exec('COMMIT');
      return result;
    } catch (error) {
      try { database.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }
}

const pool = new Connection();
pool.getConnection = async () => new Connection();
pool.end = () => database.close();

const schema = [
  `CREATE TABLE IF NOT EXISTS folders (id INTEGER PRIMARY KEY, subject TEXT NOT NULL, group_name TEXT NOT NULL, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, is_favorite INTEGER NOT NULL DEFAULT 0, due_at TEXT, parent_id INTEGER REFERENCES folders(id) ON DELETE CASCADE, color TEXT, is_archived INTEGER NOT NULL DEFAULT 0, is_internal INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY, folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE, original_name TEXT NOT NULL, title TEXT, stored_name TEXT NOT NULL, mime_type TEXT, size_bytes INTEGER, uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, timer_minutes INTEGER, is_shared INTEGER NOT NULL DEFAULT 0, due_at TEXT, is_public INTEGER NOT NULL DEFAULT 0, public_token TEXT, material_role TEXT NOT NULL DEFAULT 'other', version_group_id TEXT, version_number INTEGER NOT NULL DEFAULT 1, is_current_version INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS links (id INTEGER PRIMARY KEY, folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE, title TEXT NOT NULL, url TEXT NOT NULL, is_shared INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS file_edit_copies (id INTEGER PRIMARY KEY, file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE, copy_name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS schedule (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS hub_contacts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, category TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', class_name TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', is_favorite INTEGER NOT NULL DEFAULT 0, last_used_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS hub_vault_items (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, salt TEXT NOT NULL, kdf_iterations INTEGER NOT NULL DEFAULT 210000, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS hub_documents (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', current_version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS hub_document_versions (id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES hub_documents(id) ON DELETE CASCADE, version_number INTEGER NOT NULL, stored_name TEXT NOT NULL UNIQUE, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(document_id, version_number))`,
  `CREATE TABLE IF NOT EXISTS quick_access_items (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL CHECK (category IN ('ucs', 'anton', 'swimming')), description TEXT NOT NULL DEFAULT '', school_class TEXT NOT NULL DEFAULT '', school_year TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]', original_name TEXT NOT NULL, stored_name TEXT NOT NULL UNIQUE, file_type TEXT NOT NULL, is_favorite INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_opened_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS ipad_station_pins (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, station_name TEXT NOT NULL, school_year_group TEXT NOT NULL, encrypted_pin TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS today_dashboard_tasks (user_id INTEGER PRIMARY KEY, tasks_json TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS today_dashboard_notes (user_id INTEGER NOT NULL, note_date TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, note_date))`,
  `CREATE TABLE IF NOT EXISTS bug_checklists (user_id INTEGER PRIMARY KEY, items_json TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS brainstorming_boards (user_id INTEGER PRIMARY KEY, board_json TEXT NOT NULL DEFAULT '{"cards":[],"connections":[]}', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS app_preferences (user_id INTEGER PRIMARY KEY, app_rail_order_json TEXT NOT NULL DEFAULT '[]', randomizer_json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS sidebar_app_placements (user_id INTEGER NOT NULL, app_key TEXT NOT NULL, section TEXT NOT NULL CHECK(section IN ('schule', 'mathematik', 'informatik', 'spanisch', 'sport')), PRIMARY KEY (user_id, app_key))`,
  `CREATE TABLE IF NOT EXISTS sidebar_apps (user_id INTEGER NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, id))`,
  `CREATE TABLE IF NOT EXISTS randomizer_rosters (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'class', last_groups_json TEXT NOT NULL DEFAULT '[]', sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS randomizer_students (id INTEGER PRIMARY KEY, roster_id INTEGER NOT NULL REFERENCES randomizer_rosters(id) ON DELETE CASCADE, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS user_backups (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS reflection_boards (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, subject TEXT NOT NULL DEFAULT '', class_name TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '', reflection_date TEXT NOT NULL DEFAULT '', current_question TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS reflection_items (id INTEGER PRIMARY KEY, board_id INTEGER NOT NULL REFERENCES reflection_boards(id) ON DELETE CASCADE, category TEXT NOT NULL CHECK (category IN ('koffer', 'muellkorb', 'unklar')), content TEXT NOT NULL, likes INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS document_annotations (id INTEGER PRIMARY KEY, file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE, user_id INTEGER NOT NULL DEFAULT 1, page_number INTEGER NOT NULL, type TEXT NOT NULL, data_json TEXT NOT NULL, style_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS document_annotation_history (id INTEGER PRIMARY KEY, annotation_id INTEGER NOT NULL, file_id INTEGER NOT NULL, user_id INTEGER NOT NULL, page_number INTEGER NOT NULL, type TEXT NOT NULL, data_json TEXT NOT NULL, style_json TEXT, action TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS exams (id INTEGER PRIMARY KEY, title TEXT NOT NULL, class_name TEXT NOT NULL, subject TEXT, exam_date TEXT NOT NULL, exam_time TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS lesson_sessions (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL, title TEXT NOT NULL, lesson_date TEXT NOT NULL, class_name TEXT, subject TEXT, learning_goal TEXT, teacher_notes TEXT, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS lesson_phases (id INTEGER PRIMARY KEY, lesson_session_id INTEGER NOT NULL REFERENCES lesson_sessions(id) ON DELETE CASCADE, position INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL, duration_seconds INTEGER NOT NULL DEFAULT 300, description TEXT, teacher_notes TEXT, student_instruction TEXT, student_responses TEXT, status TEXT NOT NULL DEFAULT 'pending', timer_state TEXT NOT NULL DEFAULT 'idle', timer_started_at TEXT, timer_remaining_seconds INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS lesson_phase_materials (id INTEGER PRIMARY KEY, phase_id INTEGER NOT NULL REFERENCES lesson_phases(id) ON DELETE CASCADE, file_id INTEGER REFERENCES files(id) ON DELETE CASCADE, folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE, visibility TEXT NOT NULL DEFAULT 'private', position INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS lesson_display_sessions (id INTEGER PRIMARY KEY, lesson_session_id INTEGER NOT NULL REFERENCES lesson_sessions(id) ON DELETE CASCADE, active_phase_id INTEGER REFERENCES lesson_phases(id) ON DELETE SET NULL, token TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS lesson_phase_canvases (id INTEGER PRIMARY KEY, phase_id INTEGER NOT NULL REFERENCES lesson_phases(id) ON DELETE CASCADE, version INTEGER NOT NULL DEFAULT 1, title TEXT NOT NULL DEFAULT 'Unterrichtsleinwand', viewport_json TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(phase_id, is_active))`,
  `CREATE TABLE IF NOT EXISTS lesson_phase_elements (id INTEGER PRIMARY KEY, canvas_id INTEGER NOT NULL REFERENCES lesson_phase_canvases(id) ON DELETE CASCADE, type TEXT NOT NULL, content_json TEXT, position_json TEXT, style_json TEXT, visibility TEXT NOT NULL DEFAULT 'private', layer INTEGER NOT NULL DEFAULT 0, is_live_annotation INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS short_links (code TEXT PRIMARY KEY, destination_url TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`
];

function parseScheduleJson(data) {
  try { return JSON.parse(data || '{}'); } catch { try { return JSON.parse(String(data).replaceAll('\\"', '"')); } catch { return {}; } }
}

export async function initSchema() {
  for (const statement of schema) database.exec(statement);
  // SQLite cannot widen a CHECK constraint in place. Copy existing assignments
  // atomically; failed upgrades roll back without losing placements.
  database.exec('BEGIN IMMEDIATE');
  try {
    const placementsSchema = database.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sidebar_app_placements'").get().sql;
    if (!placementsSchema.includes("'mathematik'")) {
      database.exec(`
        CREATE TABLE sidebar_app_placements_upgrade (user_id INTEGER NOT NULL, app_key TEXT NOT NULL, section TEXT NOT NULL CHECK(section IN ('schule', 'mathematik', 'informatik', 'spanisch', 'sport')), PRIMARY KEY (user_id, app_key));
        INSERT INTO sidebar_app_placements_upgrade (user_id, app_key, section) SELECT user_id, app_key, section FROM sidebar_app_placements;
        DROP TABLE sidebar_app_placements;
        ALTER TABLE sidebar_app_placements_upgrade RENAME TO sidebar_app_placements;
      `);
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
  database.exec(authSchema);
  const fileColumns = database.prepare('PRAGMA table_info(files)').all();
  if (!fileColumns.some((column) => column.name === 'title')) {
    database.exec('ALTER TABLE files ADD COLUMN title TEXT');
  }
  const preferenceColumns = database.prepare('PRAGMA table_info(app_preferences)').all();
  if (!preferenceColumns.some((column) => column.name === 'randomizer_json')) {
    database.exec("ALTER TABLE app_preferences ADD COLUMN randomizer_json TEXT NOT NULL DEFAULT '{}'");
  }
  database.exec('CREATE INDEX IF NOT EXISTS randomizer_rosters_user_order ON randomizer_rosters(user_id, sort_order, id); CREATE INDEX IF NOT EXISTS randomizer_students_roster_order ON randomizer_students(roster_id, sort_order, id);');
  const [legacyRandomizerRows] = await pool.execute("SELECT user_id, randomizer_json FROM app_preferences WHERE randomizer_json IS NOT NULL AND randomizer_json != '{}' ");
  for (const legacy of legacyRandomizerRows) {
    const [existingRoster] = await pool.execute('SELECT id FROM randomizer_rosters WHERE user_id = ? LIMIT 1', [legacy.user_id]);
    if (existingRoster.length) continue;
    try {
      const state = JSON.parse(legacy.randomizer_json);
      const names = Array.isArray(state.names) ? state.names.map((name) => String(name || '').trim()).filter(Boolean) : [];
      if (!names.length) continue;
      const [created] = await pool.execute("INSERT INTO randomizer_rosters (user_id, name, kind, last_groups_json, sort_order) VALUES (?, 'Allgemein', 'class', ?, 0)", [legacy.user_id, JSON.stringify(Array.isArray(state.groups) ? state.groups : [])]);
      for (const [index, name] of names.entries()) await pool.execute('INSERT INTO randomizer_students (roster_id, name, sort_order) VALUES (?, ?, ?)', [created.insertId, name, index]);
    } catch {
      // Keep malformed legacy JSON untouched; the new roster editor starts cleanly.
    }
  }
  // Workspace redesign migration: legacy subject folders remain recoverable but
  // never participate in the active workspace. The exam-plan store is internal
  // so it is available only through the Klausurplan surface.
  const folderColumns = database.prepare('PRAGMA table_info(folders)').all();
  if (!folderColumns.some((column) => column.name === 'is_archived')) {
    database.exec('ALTER TABLE folders ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0');
  }
  if (!folderColumns.some((column) => column.name === 'is_internal')) {
    database.exec('ALTER TABLE folders ADD COLUMN is_internal INTEGER NOT NULL DEFAULT 0');
  }
  if (folderColumns.some((column) => column.name === 'notes')) {
    database.exec('ALTER TABLE folders DROP COLUMN notes');
  }
  // Removed products must not survive upgrades as orphaned SQLite tables. Drop
  // dependents first so existing databases remain FK-safe during migration.
  database.exec(`
    DROP TRIGGER IF EXISTS notebooks_touch_updated_at;
    DROP TRIGGER IF EXISTS sections_touch_updated_at;
    DROP TRIGGER IF EXISTS pages_touch_updated_at;
    DROP TRIGGER IF EXISTS blocks_touch_updated_at;
    DROP TRIGGER IF EXISTS annual_plans_touch_updated_at;
    DROP TRIGGER IF EXISTS annual_plan_entries_touch_updated_at;
    DROP TRIGGER IF EXISTS annual_plan_materials_validate_insert;
    DROP TRIGGER IF EXISTS annual_plan_materials_validate_update;
    DROP TABLE IF EXISTS annual_plan_materials;
    DROP TABLE IF EXISTS annual_plan_entries;
    DROP TABLE IF EXISTS annual_plans;
    DROP TABLE IF EXISTS blocks;
    DROP TABLE IF EXISTS pages;
    DROP TABLE IF EXISTS sections;
    DROP TABLE IF EXISTS notebooks;
    DROP TABLE IF EXISTS quick_notes;
  `);
  const [backupRows] = await pool.execute('SELECT id, payload_json FROM user_backups');
  for (const backup of backupRows) {
    try {
      const payload = JSON.parse(backup.payload_json);
      if (!payload?.data || typeof payload.data !== 'object') continue;
      for (const key of ['notebooks', 'sections', 'pages', 'blocks', 'quick_notes', 'annual_plans', 'annual_plan_entries', 'annual_plan_materials']) delete payload.data[key];
      await pool.execute('UPDATE user_backups SET payload_json = ? WHERE id = ?', [JSON.stringify(payload), backup.id]);
    } catch {
      // Preserve unreadable legacy backups rather than failing application startup.
    }
  }
  const [examStoreRows] = await pool.execute("SELECT id FROM folders WHERE subject = 'klausurplan' AND is_internal = 1 LIMIT 1");
  let examStoreId = examStoreRows[0]?.id;
  if (!examStoreId) {
    const [created] = await pool.execute("INSERT INTO folders (subject, group_name, name, is_internal) VALUES ('klausurplan', 'Klausurplan', 'Klausurplan', 1)");
    examStoreId = created.insertId;
  }
  // Move only actual exam-plan documents. Other legacy content remains intact
  // in its archived folder and can be restored later without data loss.
  await pool.execute(`UPDATE files SET folder_id = ? WHERE folder_id IN (
    SELECT id FROM folders WHERE subject = 'system' AND name = 'Druckfertig'
  ) AND (lower(original_name) LIKE '%klausurplan%' OR lower(original_name) LIKE '%quartal%')`, [examStoreId]);
  await pool.execute("UPDATE folders SET is_archived = 1 WHERE subject IN ('spanisch', 'informatik', 'sport', 'klasse', 'system')");
  await pool.execute("UPDATE folders SET is_archived = 0, is_internal = 1 WHERE id = ?", [examStoreId]);

  const scheduleColumns = database.prepare('PRAGMA table_info(schedule)').all();
  if (!scheduleColumns.some((column) => column.name === 'user_id')) {
    database.exec('ALTER TABLE schedule ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1');
  }
  database.exec(`
    -- These tables are keyed by user_id (and note_date), not by an id column.
    -- Older releases accidentally installed the generic id-based trigger here,
    -- turning every subsequent task/note update into "no such column: id".
    DROP TRIGGER IF EXISTS today_dashboard_tasks_touch_updated_at;
    DROP TRIGGER IF EXISTS today_dashboard_notes_touch_updated_at;
  `);
  database.exec(`
    DELETE FROM schedule
    WHERE id NOT IN (
      SELECT MAX(id) FROM schedule GROUP BY user_id
    );
    CREATE INDEX IF NOT EXISTS folders_subject_group_parent_order ON folders(subject, group_name, parent_id, sort_order);
    CREATE INDEX IF NOT EXISTS folders_active_visibility ON folders(is_archived, is_internal, subject);
    CREATE INDEX IF NOT EXISTS files_folder_current_uploaded ON files(folder_id, is_current_version, uploaded_at);
    CREATE INDEX IF NOT EXISTS files_public_token ON files(public_token, is_public);
    CREATE INDEX IF NOT EXISTS files_version_group_number ON files(version_group_id, version_number);
    CREATE INDEX IF NOT EXISTS links_folder_created ON links(folder_id, created_at);
    CREATE INDEX IF NOT EXISTS document_annotation_owner ON document_annotations(file_id, user_id, page_number);
    CREATE INDEX IF NOT EXISTS document_annotation_history_owner ON document_annotation_history(file_id, user_id, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS files_one_current_version ON files(version_group_id) WHERE is_current_version = 1;
    CREATE INDEX IF NOT EXISTS lesson_sessions_user_date ON lesson_sessions(user_id, lesson_date, updated_at);
    CREATE INDEX IF NOT EXISTS lesson_phases_session_position ON lesson_phases(lesson_session_id, position);
    CREATE INDEX IF NOT EXISTS lesson_elements_canvas_layer ON lesson_phase_elements(canvas_id, layer, id);
    CREATE INDEX IF NOT EXISTS today_dashboard_notes_user_date ON today_dashboard_notes(user_id, note_date);
    CREATE UNIQUE INDEX IF NOT EXISTS schedule_user_unique ON schedule(user_id);
    CREATE INDEX IF NOT EXISTS user_backups_user_created ON user_backups(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS hub_contacts_user_category ON hub_contacts(user_id, category, is_favorite);
    CREATE INDEX IF NOT EXISTS hub_vault_items_user_updated ON hub_vault_items(user_id, updated_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS hub_documents_user ON hub_documents(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS quick_access_items_user_recent ON quick_access_items(user_id, is_favorite DESC, last_opened_at DESC, updated_at DESC);
    CREATE INDEX IF NOT EXISTS quick_access_items_user_category ON quick_access_items(user_id, category);
    CREATE INDEX IF NOT EXISTS ipad_station_pins_user_station ON ipad_station_pins(user_id, school_year_group, station_name);
    CREATE INDEX IF NOT EXISTS reflection_items_board_order ON reflection_items(board_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS reflection_items_board_likes ON reflection_items(board_id, likes DESC, id);
  `);
  for (const table of ['schedule', 'document_annotations', 'lesson_sessions', 'lesson_phases', 'lesson_phase_canvases', 'lesson_phase_elements']) database.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_touch_updated_at AFTER UPDATE ON ${table} FOR EACH ROW BEGIN UPDATE ${table} SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id; END;`);
  database.exec(`CREATE TRIGGER IF NOT EXISTS reflection_boards_touch_updated_at AFTER UPDATE ON reflection_boards FOR EACH ROW BEGIN UPDATE reflection_boards SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id; END;`);
  database.exec(`CREATE TRIGGER IF NOT EXISTS reflection_items_touch_updated_at AFTER UPDATE ON reflection_items FOR EACH ROW BEGIN UPDATE reflection_items SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id; END;`);
  await pool.execute("UPDATE folders SET group_name = 'Klasse 9' WHERE subject = 'spanisch' AND group_name = 'es-9'");
  await pool.execute("UPDATE folders SET group_name = 'Q1' WHERE subject = 'spanisch' AND group_name IN ('Klasse 12', 'es-12')");
  await pool.execute("UPDATE folders SET group_name = 'WP Klasse 6–7' WHERE subject = 'informatik' AND group_name = 'inf-67'");
  await pool.execute("UPDATE folders SET group_name = 'WP Klasse 8–10' WHERE subject = 'informatik' AND group_name = 'inf-810'");
  await pool.execute("UPDATE folders SET group_name = 'Q1' WHERE subject = 'sport' AND group_name IN ('Klasse 12', 'sp-q1')");
  // Keep the Informatik 6 hierarchy stable: 6d and 6f belong below the
  // Klasse-6 main folder, while the obsolete 6e folder must stay deleted.
  const [klasse6Folders] = await pool.execute("SELECT id FROM folders WHERE subject = 'informatik' AND name = 'Klasse 6' AND parent_id IS NULL LIMIT 1");
  let klasse6Id = klasse6Folders[0]?.id;
  if (!klasse6Id) {
    const [created] = await pool.execute("INSERT INTO folders (subject, group_name, name, parent_id) VALUES ('informatik', 'Klasse 6', 'Klasse 6', NULL)");
    klasse6Id = created.insertId;
  }
  await pool.execute("UPDATE folders SET parent_id = ?, group_name = 'Klasse 6' WHERE subject = 'informatik' AND name IN ('6d', '6f')", [klasse6Id]);
  await pool.execute('UPDATE files SET version_group_id = lower(hex(randomblob(16))) WHERE version_group_id IS NULL');
  // Legacy sharing columns remain for SQLite compatibility, but all old access
  // grants are revoked on every startup so no public or student link survives.
  await pool.execute('UPDATE files SET is_shared = 0, is_public = 0, public_token = NULL, timer_minutes = NULL WHERE is_shared != 0 OR is_public != 0 OR public_token IS NOT NULL OR timer_minutes IS NOT NULL');
  await pool.execute('UPDATE links SET is_shared = 0 WHERE is_shared != 0');
  const bookLinks = [[['Klasse 6'], 'click & teach – Buch Informatik Klasse 6', 'https://www.click-and-teach.de/Player/id/1280/page/21'], [['WP 7', 'WP 8', 'WP 9', 'WP 10'], 'click & teach – Buch Informatik', 'https://www.click-and-teach.de/Player/id/1259/page/10']];
  for (const [groups, title, url] of bookLinks) for (const group of groups) await pool.execute('INSERT OR IGNORE INTO links (folder_id, title, url) SELECT f.id, ?, ? FROM folders f WHERE f.subject = \'informatik\' AND f.group_name = ? AND f.parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM links l WHERE l.folder_id = f.id AND l.url = ?)', [title, url, group, url]);
  // Legacy setup above can run on a fresh database; archive its compatibility folders as well.
  await pool.execute("UPDATE folders SET is_archived = 1 WHERE subject IN ('spanisch', 'informatik', 'sport', 'klasse', 'system')");
  await pool.execute("UPDATE folders SET is_archived = 0, is_internal = 1 WHERE id = ?", [examStoreId]);
  const [rows] = await pool.execute('SELECT COUNT(*) AS c FROM schedule WHERE user_id = 1');
  if (Number(rows[0].c) === 0) await pool.execute("INSERT INTO schedule (user_id, data) VALUES (1, '{}')");

  // Subject-linked timetable cells point at archived teaching repositories.
  // Retain only neutral appointments in the new timetable.
  const legacyScheduleIds = new Set(['klassenstunde', 'elsa', 'inf6', 'inf7', 'es9', 'esq1', 'sportq1', 'sport5d']);
  const legacySubjects = new Set(['klasse', 'informatik', 'spanisch', 'sport']);
  const [scheduleForMigration] = await pool.execute('SELECT id, data FROM schedule');
  for (const schedule of scheduleForMigration) {
    const parsed = parseScheduleJson(schedule.data);
    const clean = Object.fromEntries(Object.entries(parsed).filter(([key, value]) => (
      key.startsWith('break-') || !(legacyScheduleIds.has(value?.id) || legacySubjects.has(value?.subjectId))
    )));
    if (JSON.stringify(clean) !== JSON.stringify(parsed)) await pool.execute('UPDATE schedule SET data = ? WHERE id = ?', [JSON.stringify(clean), schedule.id]);
  }

  // Repair timetable JSON from the legacy recovery import, which escaped each
  // quote before saving it and therefore made the record invalid JSON.
  const [scheduleRows] = await pool.execute('SELECT id, data FROM schedule ORDER BY id');
  for (const schedule of scheduleRows) {
    try {
      JSON.parse(schedule.data);
    } catch {
      try {
        const recovered = JSON.parse(schedule.data.replaceAll('\\"', '"'));
        await pool.execute('UPDATE schedule SET data = ? WHERE id = ?', [JSON.stringify(recovered), schedule.id]);
      } catch {
        // Leave genuinely invalid input untouched; the route safely returns an empty timetable.
      }
    }
  }
}

export default pool;
