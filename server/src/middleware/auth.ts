import type { Role, UserDto } from '@campusspace/shared';
import type { Request, RequestHandler } from 'express';
import { config } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { SESSION_COOKIE } from '../lib/sessionCookie';
import { verifySessionToken } from '../lib/token';
import { findUserById } from '../services/auth.service';
import { asyncHandler } from './asyncHandler';

/**
 * Resolves the session cookie to a user and attaches it as `req.user`.
 * Any missing, invalid or expired token, or a deleted account, is a 401.
 */
export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  const userId = typeof token === 'string' ? verifySessionToken(token, config) : null;
  const user = userId ? await findUserById(userId) : null;
  if (!user) throw new UnauthorizedError();

  req.user = user;
  next();
});

/** Must run after {@link requireAuth}. A signed-in user without one of `roles` gets 403. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError());
      return;
    }
    next();
  };
}

/** The authenticated user in a handler behind {@link requireAuth}. */
export function currentUser(req: Pick<Request, 'user'>): UserDto {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
