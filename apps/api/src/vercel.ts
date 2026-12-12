import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app.js';
import { getDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

const app = createApp();
let initPromise: Promise<void> | null = null;

function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = getDb();
      await runMigrations(db);
      await seedDatabase(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function vercelHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await ensureInitialized();
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
