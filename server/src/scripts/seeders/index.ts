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
