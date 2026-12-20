import type { LoginRequest, RegisterRequest } from '@campusspace/shared';
import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254));

// bcrypt only uses the first 72 bytes; refusing longer input avoids silently ignoring the rest.
const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes')
  .refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
    'Password must contain at least one letter and one number',
  );

/** Strict: unknown keys (such as `role`) are rejected, not silently dropped. */
export const RegisterBody = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email,
  password: newPassword,
}) satisfies z.ZodType<RegisterRequest>;

export const LoginBody = z.object({
  email,
  // No policy hints on login: any non-empty string is checked against the stored hash.
  password: z.string().min(1, 'Password is required').max(1024),
}) satisfies z.ZodType<LoginRequest>;
