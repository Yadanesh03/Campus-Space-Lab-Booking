import type { CookieOptions, Response } from 'express';
import type { Config } from '../config/env';

export const SESSION_COOKIE = 'cs_session';

function cookieOptions(cfg: Pick<Config, 'COOKIE_SECURE'>): CookieOptions {
  return {
    httpOnly: true,
    // Lax: sent on same-site requests and top-level navigation, never on cross-site POSTs.
    sameSite: 'lax',
    secure: cfg.COOKIE_SECURE,
    path: '/',
  };
}

export function setSessionCookie(
  res: Response,
  token: string,
  cfg: Pick<Config, 'COOKIE_SECURE' | 'JWT_TTL_MINUTES'>,
): void {
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(cfg),
    maxAge: cfg.JWT_TTL_MINUTES * 60_000,
  });
}

export function clearSessionCookie(res: Response, cfg: Pick<Config, 'COOKIE_SECURE'>): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions(cfg));
}
