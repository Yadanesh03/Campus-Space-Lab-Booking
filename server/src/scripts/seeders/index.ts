import mongoose from 'mongoose';
import { logger } from '../../lib/logger';
import { bookingsSeeder } from './bookings';
import { roomsSeeder } from './rooms';
import { usersSeeder } from './users';

export interface Seeder {
  name: string;
  /** Inserts the seeder's documents and returns how many were created. */
  run: () => Promise<number>;
}

/** Run in order; later seeders may depend on earlier ones. */
export const seeders: Seeder[] = [usersSeeder, roomsSeeder, bookingsSeeder];

/** Empties every registered collection and syncs its indexes. */
export async function resetCollections(): Promise<void> {
  await Promise.all(
    Object.values(mongoose.models).map(async (model) => {
      await model.deleteMany({});
      await model.syncIndexes();
    }),
  );
}

/** Resets the connected database to the demo data. */
export async function seedDemoData(): Promise<void> {
  await resetCollections();
  for (const seeder of seeders) {
    const count = await seeder.run();
    logger.info({ seeder: seeder.name, count }, 'Seeded');
  }
}
