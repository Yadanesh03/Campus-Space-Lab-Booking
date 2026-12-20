import type { HealthResponse } from '@campusspace/shared';
import type { Request } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { getHealthStatus } from '../services/health.service';

export const getHealth = asyncHandler<Request['params'], HealthResponse>(async (_req, res) => {
  const health = await getHealthStatus();
  res.status(health.status === 'ok' ? 200 : 503).json(health);
});
