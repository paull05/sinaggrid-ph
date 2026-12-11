import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, type DatabaseClient } from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(db: DatabaseClient = getDb()): Promise<string[]> {
  const migrationsDir = path.resolve(__dirname, '../../migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRes = await db.query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRes.rows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
    await db.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [
      file,
    ]);
    newlyApplied.push(file);
  }
  return newlyApplied;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const db = getDb();
  runMigrations(db)
    .then(async (applied) => {
      console.log(
        applied.length > 0
          ? `[SinagGrid DB] Applied: ${applied.join(', ')}`
          : '[SinagGrid DB] Up to date.'
      );
      await db.close();
    })
    .catch(async (err) => {
      console.error(err);
      await db.close();
      process.exit(1);
    });
}
