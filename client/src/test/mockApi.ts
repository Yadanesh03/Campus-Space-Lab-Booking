import type {
  BookingDto,
  BookingPolicyResponse,
  HealthResponse,
  PageMeta,
  Paginated,
  RoomDto,
  UserDto,
} from '@campusspace/shared';
import { vi } from 'vitest';
import { api, ApiError } from '../lib/api';

/**
 * Returns response data, or throws (e.g. an ApiError) to simulate a failed request.
 * Receives the request body (POST/PATCH) or the query params (GET).
 */
type Handler = (input?: unknown) => unknown;
type Routes = Record<string, Handler>;

function respond(routes: Routes, method: string, url: string, input?: unknown) {
  const handler = routes[url];
  if (!handler) return Promise.reject(new Error(`Unexpected ${method} ${url} in test`));
  try {
    return Promise.resolve({ data: handler(input) });
  } catch (err) {
    return Promise.reject(err instanceof Error ? err : new Error(String(err)));
  }
}

interface MockRoutes {
  get?: Routes;
  post?: Routes;
  patch?: Routes;
  delete?: Routes;
}

/** Stubs the shared axios instance per method and URL. Unlisted URLs fail loudly. */
export function mockApi({ get = {}, post = {}, patch = {}, delete: del = {} }: MockRoutes) {
  return {
    get: vi
      .spyOn(api, 'get')
      .mockImplementation((url: string, config?: { params?: unknown }) =>
        respond(get, 'GET', url, config?.params),
      ),
    post: vi
      .spyOn(api, 'post')
      .mockImplementation((url: string, body?: unknown) => respond(post, 'POST', url, body)),
    patch: vi
      .spyOn(api, 'patch')
      .mockImplementation((url: string, body?: unknown) => respond(patch, 'PATCH', url, body)),
    delete: vi
      .spyOn(api, 'delete')
      .mockImplementation((url: string) => respond(del, 'DELETE', url)),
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

export function makeRoom(overrides: Partial<RoomDto> = {}): RoomDto {
  return {
    id: '665f1c2e8b3e4a00aaaa0001',
    name: 'Seminar Room 101',
    type: 'ROOM',
    building: 'Main Block',
    capacity: 30,
    features: ['PROJECTOR', 'WHITEBOARD'],
    equipment: [],
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function page<T>(items: T[], meta: Partial<PageMeta> = {}): Paginated<T> {
  return {
    items,
    meta: { page: 1, limit: 12, total: items.length, totalPages: 1, ...meta },
  };
}

/** GET handlers for a signed-in (or anonymous, with `null`) session plus the health check. */
export function sessionRoutes(user: UserDto | null): Routes {
  return {
    '/auth/me': user ? () => ({ user }) : unauthorized,
    '/health': () => healthy,
    '/notifications/unread-count': user ? () => ({ count: 0 }) : unauthorized,
  };
}

export function makePolicy(overrides: Partial<BookingPolicyResponse> = {}): BookingPolicyResponse {
  return {
    timezone: 'Asia/Kolkata',
    slotMinutes: 15,
    maxDurationMinutes: 240,
    role: 'STUDENT',
    maxHoursPerDay: 2,
    maxAdvanceDays: 14,
    approvalRequiredFor: ['LAB'],
    ...overrides,
  };
}

/** Defaults to an approved booking far in the future (Wed 16 Jan 2030, 10:00–11:00 IST). */
export function makeBooking(overrides: Partial<BookingDto> = {}): BookingDto {
  return {
    id: '665f1c2e8b3e4a00bbbb0001',
    room: {
      id: '665f1c2e8b3e4a00aaaa0001',
      name: 'Seminar Room 101',
      building: 'Main Block',
      type: 'ROOM',
    },
    user: { id: '665f1c2e8b3e4a0012345678', name: 'Sara Student', email: 'student@campus.test' },
    start: '2030-01-16T04:30:00.000Z',
    end: '2030-01-16T05:30:00.000Z',
    purpose: 'Group study',
    status: 'APPROVED',
    statusReason: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}
