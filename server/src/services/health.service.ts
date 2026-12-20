import type { HealthResponse } from '@campusspace/shared';
import { config } from '../config/env';
import { pingDatabase } from '../db/connect';

export async function getHealthStatus(): Promise<HealthResponse> {
  const databaseUp = await pingDatabase();
  return {
    status: databaseUp ? 'ok' : 'degraded',
    uptimeSeconds: Math.round(process.uptime()),
    database: databaseUp ? 'connected' : 'disconnected',
    timezone: config.CAMPUS_TIMEZONE,
  };
}
