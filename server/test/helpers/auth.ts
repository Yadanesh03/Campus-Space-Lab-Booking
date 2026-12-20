import { Roles, type Role } from '@campusspace/shared';
import bcrypt from 'bcrypt';
import { config } from '../../src/config/env';
import { SESSION_COOKIE } from '../../src/lib/sessionCookie';
import { signSessionToken } from '../../src/lib/token';
import { User } from '../../src/models/user.model';

export const TEST_PASSWORD = 'Passw0rd!';

let counter = 0;

/** Inserts a user directly (bypassing the API) so tests can pick any role. */
export async function createUser(overrides: { role?: Role; email?: string; name?: string } = {}) {
  counter += 1;
  return User.create({
    name: overrides.name ?? `Test User ${counter}`,
    email: overrides.email ?? `user${counter}@campus.test`,
    role: overrides.role ?? Roles.STUDENT,
    passwordHash: await bcrypt.hash(TEST_PASSWORD, 4),
  });
}

/** A `Cookie` header value carrying a valid session for the user. */
export function sessionCookieFor(userId: string): string {
  return `${SESSION_COOKIE}=${signSessionToken(userId, config)}`;
}
