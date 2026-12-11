import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

async function bootstrap() {
  const db = getDb();
  await runMigrations(db);
  const seeded = await seedDatabase(db);
  if (seeded) console.log('[SinagGrid API] Seeded SG-HOUSE-01 prototype data.');

  const app = createApp();
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[SinagGrid API] Listening on http://0.0.0.0:${env.PORT} (env=${env.NODE_ENV}, db=${db.mode})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[SinagGrid API] Fatal error:', err);
  process.exit(1);
});
