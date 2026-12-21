import { Router } from 'express';
import type { Config } from '../config/env';
import { createRateLimiter } from '../middleware/rateLimit';
import { createAuthRouter } from './auth.routes';
import { blackoutRouter } from './blackout.routes';
import { bookingRouter } from './booking.routes';
import { healthRouter } from './health.routes';
import { notificationRouter } from './notification.routes';
import { roomRouter } from './room.routes';

/** Builds the `/api` router. Feature routers are mounted here as they are added. */
export function createApiRouter(cfg: Config): Router {
  const router = Router();

  // Health is exempt from rate limiting so orchestrator probes never get throttled.
  router.use('/health', healthRouter);

  router.use(
    createRateLimiter({ windowMs: cfg.API_RATE_LIMIT_WINDOW_MS, max: cfg.API_RATE_LIMIT_MAX }),
  );

  router.use('/auth', createAuthRouter(cfg));
  router.use('/rooms', roomRouter);
  router.use('/bookings', bookingRouter);
  router.use('/notifications', notificationRouter);
  router.use('/blackouts', blackoutRouter);

  return router;
}
