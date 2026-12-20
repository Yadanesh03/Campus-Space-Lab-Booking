import type { HealthResponse, UserDto } from '@campusspace/shared';
import { vi } from 'vitest';
import { api, ApiError } from '../lib/api';

/** Returns response data, or throws (e.g. an ApiError) to simulate a failed request. */
type Handler = (body?: unknown) => unknown;
type Routes = Record<string, Handler>;

function respond(routes: Routes, method: string, url: string, body?: unknown) {
  const handler = routes[url];
  if (!handler) return Promise.reject(new Error(`Unexpected ${method} ${url} in test`));
  try {
    return Promise.resolve({ data: handler(body) });
  } catch (err) {
    return Promise.reject(err instanceof Error ? err : new Error(String(err)));
  }
}

/** Stubs the shared axios instance per URL. Unlisted URLs fail loudly. */
export function mockApi({ get = {}, post = {} }: { get?: Routes; post?: Routes }) {
  return {
    get: vi.spyOn(api, 'get').mockImplementation((url: string) => respond(get, 'GET', url)),
    post: vi
      .spyOn(api, 'post')
      .mockImplementation((url: string, body?: unknown) => respond(post, 'POST', url, body)),
  };
}

export const unauthorized = () => {
  throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
};

export const healthy: HealthResponse = {
  status: 'ok',
  uptimeSeconds: 12,
  database: 'connected',
  timezone: 'Asia/Kolkata',
};

export function makeUser(overrides: Partial<UserDto> = {}): UserDto {
  return {
    id: '665f1c2e8b3e4a0012345678',
    name: 'Sara Student',
    email: 'student@campus.test',
    role: 'STUDENT',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/** GET handlers for a signed-in (or anonymous, with `null`) session plus the health check. */
export function sessionRoutes(user: UserDto | null): Routes {
  return {
    '/auth/me': user ? () => ({ user }) : unauthorized,
    '/health': () => healthy,
  };
}
