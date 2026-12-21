import dotenv from 'dotenv';
import { z } from 'zod';

function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, 'must be a mongodb:// or mongodb+srv:// connection string'),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /** Lifetime of the session token and its cookie. */
    JWT_TTL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(8 * 60),
    /** Defaults to true in production. Set false only when serving over plain http. */
    COOKIE_SECURE: booleanString.optional(),
    /** bcrypt cost factor; 4 is the library minimum and is only sensible in tests. */
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    CLIENT_ORIGIN: z.url(),
    CAMPUS_TIMEZONE: z
      .string()
      .default('Asia/Kolkata')
      .refine(isValidTimeZone, 'must be a valid IANA time zone, e.g. Asia/Kolkata'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    API_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
    API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    /** Stricter per-IP limit shared by login and registration (brute-force protection). */
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    /** Longest single booking for any role, in minutes (a multiple of 15). */
    MAX_BOOKING_DURATION_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .multipleOf(15, 'must be a multiple of 15')
      .default(240),
    STUDENT_MAX_HOURS_PER_DAY: z.coerce.number().positive().default(2),
    STUDENT_MAX_ADVANCE_DAYS: z.coerce.number().int().positive().default(14),
    FACULTY_MAX_HOURS_PER_DAY: z.coerce.number().positive().default(8),
    FACULTY_MAX_ADVANCE_DAYS: z.coerce.number().int().positive().default(60),
  })
  .transform((env) => ({
    ...env,
    COOKIE_SECURE: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
  }));

export type Config = Readonly<z.infer<typeof EnvSchema>>;

/**
 * Parses and validates environment variables. Empty strings count as "not set" so that
 * defaults apply. Throws one error listing every invalid variable.
 */
export function parseEnv(env: Record<string, string | undefined>): Config {
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = EnvSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return Object.freeze(result.data);
}

// Tests configure the environment explicitly (see vitest.config.ts); never read a dev .env there.
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ quiet: true });
}

export const config: Config = parseEnv(process.env);
