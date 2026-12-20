import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/globalSetup.ts'],
    setupFiles: ['./test/setup.ts'],
    // First run downloads a mongod binary; later runs start in a second or two.
    hookTimeout: 180_000,
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      // The real connection string is injected by globalSetup (MongoMemoryReplSet).
      MONGODB_URI: 'mongodb://injected-by-global-setup',
      JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
      CLIENT_ORIGIN: 'http://localhost:5173',
      CAMPUS_TIMEZONE: 'Asia/Kolkata',
      LOG_LEVEL: 'silent',
      // Minimum cost factor keeps password hashing fast in tests.
      BCRYPT_ROUNDS: '4',
    },
  },
});
