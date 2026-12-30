import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('failed placement rebuild restores the original table and assignments', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'placement-rollback-'));
  process.env.SQLITE_PATH = path.join(directory, 'test.sqlite');
  const { initSchema, default: pool } = await import('../../db.js');
  try {
    await initSchema();
    await pool.execute('DROP TABLE sidebar_app_placements');
    await pool.execute(`CREATE TABLE sidebar_app_placements (
      user_id INTEGER NOT NULL, app_key TEXT NOT NULL,
      section TEXT NOT NULL CHECK(section IN ('schule','informatik','spanisch','sport')),
      PRIMARY KEY(user_id,app_key))`);
    await pool.execute(`INSERT INTO sidebar_app_placements
      VALUES (1,'quizlet','spanisch'),(2,'quizlet','sport')`);
    // An external view forces ALTER TABLE to fail after the old table is dropped.
    await pool.execute('CREATE VIEW placement_probe AS SELECT * FROM sidebar_app_placements');
    const [before] = await pool.execute('SELECT * FROM placement_probe ORDER BY user_id');
    await assert.rejects(initSchema(), /error in view placement_probe/);
    const [after] = await pool.execute('SELECT * FROM placement_probe ORDER BY user_id');
    assert.deepEqual(after, before);
    const [leftovers] = await pool.execute("SELECT name FROM sqlite_master WHERE name='sidebar_app_placements_upgrade'");
    assert.deepEqual(leftovers, []);
    await pool.execute('DROP VIEW placement_probe');
    await initSchema();
    const [restored] = await pool.execute('SELECT * FROM sidebar_app_placements ORDER BY user_id');
    assert.deepEqual(restored, before, 'a later successful upgrade retains every assignment');
  } finally {
    pool.end();
    rmSync(directory, { recursive: true, force: true });
  }
});
