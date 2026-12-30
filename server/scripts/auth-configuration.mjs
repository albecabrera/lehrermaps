import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
export function authConfiguration() {
  const serverDirectory = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const file = path.join(serverDirectory, '.env');
  const configuration = { ...(fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {}), ...process.env };
  return { ...configuration, databasePath: path.resolve(serverDirectory, configuration.SQLITE_PATH || 'data/lehrermaps.sqlite') };
}
