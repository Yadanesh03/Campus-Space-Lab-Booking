import { Router } from 'express';
import type { Config } from '../config/env';
import * as auth from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { LoginBody, RegisterBody } from '../schemas/auth.schema';

export function createAuthRouter(cfg: Config): Router {
  const router = Router();

  // One shared budget for credential-accepting endpoints, per IP.
  const credentialsLimiter = createRateLimiter({
    windowMs: cfg.AUTH_RATE_LIMIT_WINDOW_MS,
    max: cfg.AUTH_RATE_LIMIT_MAX,
  });

  router.post('/register', credentialsLimiter, validate({ body: RegisterBody }), auth.register);
  router.post('/login', credentialsLimiter, validate({ body: LoginBody }), auth.login);
  router.post('/logout', auth.logout);
  router.get('/me', requireAuth, auth.me);

  return router;
}
