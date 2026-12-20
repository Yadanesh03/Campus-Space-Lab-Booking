import type { Express } from 'express';
import { createApp } from '../../src/app';
import { config, type Config } from '../../src/config/env';

/** A fresh app (fresh rate-limit counters) with optional config overrides. */
export function createTestApp(overrides: Partial<Config> = {}): Express {
  return createApp({ ...config, ...overrides });
}
