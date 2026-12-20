import jwt from 'jsonwebtoken';
import type { Config } from '../config/env';

const ALGORITHM = 'HS256';

/**
 * Session tokens carry only the user id (`sub`). Role and profile are loaded from the
 * database on each request, so role changes and deleted accounts take effect immediately.
 */
export function signSessionToken(
  userId: string,
  cfg: Pick<Config, 'JWT_SECRET' | 'JWT_TTL_MINUTES'>,
): string {
  return jwt.sign({}, cfg.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: userId,
    expiresIn: cfg.JWT_TTL_MINUTES * 60,
  });
}

/** Returns the user id, or null for a missing, malformed, tampered or expired token. */
export function verifySessionToken(token: string, cfg: Pick<Config, 'JWT_SECRET'>): string | null {
  try {
    const payload = jwt.verify(token, cfg.JWT_SECRET, { algorithms: [ALGORITHM] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
