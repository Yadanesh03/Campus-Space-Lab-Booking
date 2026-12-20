/**
 * Resets the configured database to a known demo state.
 *
 *   npm run seed                                       (local, from the repo root)
 *   docker compose exec server node dist/seed.js --force   (docker-compose demo)
 *
 * Every registered collection is emptied and its indexes synced, then each seeder in
 * ./seeders runs in order.
 */
import mongoose from 'mongoose';
import { config } from '../config/env';
import { connectDatabase, disconnectDatabase } from '../db/connect';
import { logger } from '../lib/logger';
import { seeders } from './seeders';

async function resetCollections(): Promise<void> {
  await Promise.all(
    Object.values(mongoose.models).map(async (model) => {
      await model.deleteMany({});
      await model.syncIndexes();
    }),
  );
}

async function seed(): Promise<void> {
  // The docker-compose demo runs with NODE_ENV=production, so seeding there needs --force.
  if (config.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('Refusing to wipe a production database; pass --force if you really mean it');
  }

  await connectDatabase(config.MONGODB_URI);
  try {
    await resetCollections();
    for (const seeder of seeders) {
      const count = await seeder.run();
      logger.info({ seeder: seeder.name, count }, 'Seeded');
    }
    logger.info({ seeders: seeders.length }, 'Seed complete');
  } finally {
    await disconnectDatabase();
  }
}

seed().catch((err: unknown) => {
  logger.fatal({ err }, 'Seed failed');
  process.exitCode = 1;
});
