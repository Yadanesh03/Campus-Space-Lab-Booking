import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env';

const valid = {
  MONGODB_URI: 'mongodb://localhost:27017/campusspace?replicaSet=rs0',
  JWT_SECRET: 'x'.repeat(32),
  CLIENT_ORIGIN: 'http://localhost:5173',
};

describe('parseEnv', () => {
  it('applies defaults for optional variables', () => {
    const cfg = parseEnv(valid);
    expect(cfg).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      CAMPUS_TIMEZONE: 'Asia/Kolkata',
      LOG_LEVEL: 'info',
      TRUST_PROXY: 0,
    });
  });

  it('coerces numeric strings', () => {
    expect(parseEnv({ ...valid, PORT: '8080', API_RATE_LIMIT_MAX: '5' })).toMatchObject({
      PORT: 8080,
      API_RATE_LIMIT_MAX: 5,
    });
  });

  it('treats empty strings as unset so defaults apply', () => {
    expect(parseEnv({ ...valid, PORT: '', CAMPUS_TIMEZONE: '' })).toMatchObject({
      PORT: 4000,
      CAMPUS_TIMEZONE: 'Asia/Kolkata',
    });
  });

  it('makes cookies Secure by default only in production', () => {
    expect(parseEnv(valid).COOKIE_SECURE).toBe(false);
    expect(parseEnv({ ...valid, NODE_ENV: 'production' }).COOKIE_SECURE).toBe(true);
    expect(
      parseEnv({ ...valid, NODE_ENV: 'production', COOKIE_SECURE: 'false' }).COOKIE_SECURE,
    ).toBe(false);
    expect(() => parseEnv({ ...valid, COOKIE_SECURE: 'yes' })).toThrow(/COOKIE_SECURE/);
  });

  it('applies auth defaults and bounds the bcrypt cost', () => {
    expect(parseEnv(valid)).toMatchObject({
      JWT_TTL_MINUTES: 480,
      BCRYPT_ROUNDS: 12,
      AUTH_RATE_LIMIT_MAX: 20,
    });
    expect(() => parseEnv({ ...valid, BCRYPT_ROUNDS: '3' })).toThrow(/BCRYPT_ROUNDS/);
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(parseEnv(valid))).toBe(true);
  });

  it('lists every invalid variable in one error', () => {
    expect(() =>
      parseEnv({ JWT_SECRET: 'short', CLIENT_ORIGIN: 'not a url', CAMPUS_TIMEZONE: 'Mars/Base' }),
    ).toThrowError(
      expect.objectContaining({
        message: expect.stringMatching(
          /MONGODB_URI[\s\S]*JWT_SECRET: must be at least 32[\s\S]*CLIENT_ORIGIN[\s\S]*CAMPUS_TIMEZONE: must be a valid IANA/,
        ),
      }),
    );
  });

  it('rejects a non-mongodb connection string', () => {
    expect(() => parseEnv({ ...valid, MONGODB_URI: 'postgres://db' })).toThrow(/MONGODB_URI/);
  });

  it('rejects an out-of-range port', () => {
    expect(() => parseEnv({ ...valid, PORT: '70000' })).toThrow(/PORT/);
  });
});
