/**
 * Wire-level contract types shared by server and client.
 * Only types and plain constants live here: no runtime dependencies.
 */

/** Machine-readable error codes. Every error response carries exactly one of these. */
export const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_JSON: 'INVALID_JSON',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
  CONFLICT: 'CONFLICT',
  DUPLICATE_KEY: 'DUPLICATE_KEY',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  ROOM_NAME_TAKEN: 'ROOM_NAME_TAKEN',
  ROOM_INACTIVE: 'ROOM_INACTIVE',
  ROOM_BLACKED_OUT: 'ROOM_BLACKED_OUT',
  BOOKING_CONFLICT: 'BOOKING_CONFLICT',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  BOOKING_ALREADY_STARTED: 'BOOKING_ALREADY_STARTED',
  DAILY_LIMIT_EXCEEDED: 'DAILY_LIMIT_EXCEEDED',
  ADVANCE_LIMIT_EXCEEDED: 'ADVANCE_LIMIT_EXCEEDED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

/**
 * One problem with one input field. `path` is dot-joined and relative to `location`
 * (e.g. `email`, `features.0`), so the client can match it to a form input by name.
 */
export interface FieldError {
  path: string;
  message: string;
  location?: 'body' | 'query' | 'params';
}

/** The one error response shape used by every endpoint. */
export interface ApiErrorBody {
  error: {
    /** Usually an {@link ErrorCode}; domain errors may add more specific codes (e.g. BOOKING_CONFLICT). */
    code: string;
    message: string;
    details?: FieldError[];
  };
}

/** Pagination metadata returned by every list endpoint. */
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PageMeta;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  database: 'connected' | 'disconnected';
  timezone: string;
}
