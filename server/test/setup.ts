import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject, vi } from 'vitest';
import { connectDatabase } from '../src/db/connect';

// One database per test file keeps files isolated while they run in parallel workers.
beforeAll(async () => {
  await connectDatabase(inject('mongoUri'), { dbName: `test_${randomUUID()}` });
  // Build indexes up front so tests that rely on unique/compound indexes are deterministic.
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
});

afterEach(async () => {
  // Spies (frozen clock, injected delays) never leak into the next test.
  vi.restoreAllMocks();
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
