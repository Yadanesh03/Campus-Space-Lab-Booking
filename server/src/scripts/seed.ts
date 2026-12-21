/**
 * Resets the configured database to a known demo state.
 *
 *   npm run seed                                       (local, from the repo root)
 *   docker compose exec server node dist/seed.js --force   (docker-compose demo)
 *
 * Every registered collection is emptied and its indexes synced, then each seeder in
 * ./seeders runs in order.
 */
import { config } from '../config/env';
import { connectDatabase, disconnectDatabase } from '../db/connect';
import { logger } from '../lib/logger';
import { seedDemoData, seeders } from './seeders';

async function seed(): Promise<void> {
  // The docker-compose demo runs with NODE_ENV=production, so seeding there needs --force.
  if (config.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('Refusing to wipe a production database; pass --force if you really mean it');
  }

  await connectDatabase(config.MONGODB_URI);
  try {
    await seedDemoData();
    logger.info({ seeders: seeders.length }, 'Seed complete');
  } finally {
    await disconnectDatabase();
  }
}

seed().catch((err: unknown) => {
  logger.fatal({ err }, 'Seed failed');
  process.exitCode = 1;
});
