/**
 * Runs the real API for the browser end-to-end tests (see /e2e), against a throwaway
 * in-memory MongoDB replica set seeded with the demo data.
 *
 * A second, loopback-only port takes `POST /reset`, which restores the demo data between
 * tests. It is a separate server on purpose: the app itself has no test-only routes.
 *
 *   npm run e2e:server -w server
 */
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const API_PORT = Number(process.env.E2E_API_PORT ?? 4100);
const CONTROL_PORT = Number(process.env.E2E_CONTROL_PORT ?? 4101);

const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
});

Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: String(API_PORT),
  MONGODB_URI: replSet.getUri('campusspace_e2e'),
  JWT_SECRET: randomBytes(32).toString('hex'),
  CLIENT_ORIGIN: process.env.E2E_CLIENT_ORIGIN ?? 'http://localhost:5174',
  LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
  BCRYPT_ROUNDS: '4',
  // Every test signs in several times from the same address.
  API_RATE_LIMIT_MAX: '100000',
  AUTH_RATE_LIMIT_MAX: '100000',
});

// Imported only now: configuration is read from the environment when it is first loaded.
const { config } = await import('../src/config/env');
const { createApp } = await import('../src/app');
const { connectDatabase, disconnectDatabase } = await import('../src/db/connect');
const { logger } = await import('../src/lib/logger');
const { seedDemoData } = await import('../src/scripts/seeders');

await connectDatabase(config.MONGODB_URI);
await seedDemoData();

const api = createApp(config).listen(API_PORT, () => {
  logger.warn({ port: API_PORT }, 'e2e API listening');
});

// Resets run one at a time, so a slow reset never overlaps the next.
let resetting: Promise<void> = Promise.resolve();
const control = createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/reset') {
    res.writeHead(404).end();
    return;
  }
  resetting = resetting.then(seedDemoData);
  resetting.then(
    () => res.writeHead(204).end(),
    (err: unknown) => {
      logger.error({ err }, 'e2e reset failed');
      res.writeHead(500).end();
    },
  );
});
control.listen(CONTROL_PORT, '127.0.0.1');

async function shutdown(): Promise<void> {
  api.close();
  control.close();
  await disconnectDatabase();
  await replSet.stop();
  process.exit(0);
}
process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
