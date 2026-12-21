import { defineConfig, devices } from '@playwright/test';

const API_PORT = 4100;
const CONTROL_PORT = 4101;
const WEB_PORT = 5174;
const WEB_URL = `http://localhost:${WEB_PORT}`;

/**
 * Drives the real client (Vite dev server) against the real API backed by an in-memory
 * MongoDB replica set; see server/test/e2eServer.ts. Both are started here.
 */
export default defineConfig({
  testDir: './tests',
  // One shared database, reset before each test, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run e2e:server -w server',
      cwd: '..',
      url: `http://localhost:${API_PORT}/api/health`,
      env: {
        E2E_API_PORT: String(API_PORT),
        E2E_CONTROL_PORT: String(CONTROL_PORT),
        E2E_CLIENT_ORIGIN: WEB_URL,
      },
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      stdout: 'pipe',
    },
    {
      command: `npm run dev -w client -- --port ${WEB_PORT} --strictPort`,
      cwd: '..',
      url: WEB_URL,
      env: { VITE_DEV_API_PROXY: `http://localhost:${API_PORT}` },
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
