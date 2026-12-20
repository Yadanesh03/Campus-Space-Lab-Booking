import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import { TooManyRequestsError } from '../errors/AppError';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
}

/**
 * Per-IP fixed-window limiter (in-memory store). Rejections go through the error
 * middleware so 429s use the standard error body.
 */
export function createRateLimiter({ windowMs, max }: RateLimitOptions): RequestHandler {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new TooManyRequestsError());
    },
  });
}
