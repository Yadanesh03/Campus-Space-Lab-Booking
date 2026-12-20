import { describe, expect, it, vi } from 'vitest';
import { signSessionToken, verifySessionToken } from '../../src/lib/token';

const cfg = { JWT_SECRET: 'unit-test-secret-that-is-at-least-32-chars', JWT_TTL_MINUTES: 60 };

describe('session tokens', () => {
  it('round-trips the user id', () => {
    expect(verifySessionToken(signSessionToken('user-1', cfg), cfg)).toBe('user-1');
  });

  it('returns null for garbage, tampered or foreign tokens', () => {
    const token = signSessionToken('user-1', cfg);
    expect(verifySessionToken('garbage', cfg)).toBeNull();
    expect(verifySessionToken(`${token}x`, cfg)).toBeNull();
    expect(
      verifySessionToken(token, { JWT_SECRET: 'another-secret-that-is-at-least-32-chars' }),
    ).toBeNull();
  });

  it('expires after the configured TTL', () => {
    vi.useFakeTimers();
    try {
      const token = signSessionToken('user-1', { ...cfg, JWT_TTL_MINUTES: 1 });
      vi.advanceTimersByTime(59_000);
      expect(verifySessionToken(token, cfg)).toBe('user-1');
      vi.advanceTimersByTime(2_000);
      expect(verifySessionToken(token, cfg)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
