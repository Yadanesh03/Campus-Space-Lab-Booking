import type { ApiErrorBody, FieldError } from '@campusspace/shared';
import axios, { AxiosError } from 'axios';

/**
 * The one error type the UI deals with. Every failed request through {@link api} rejects
 * with an ApiError, whatever went wrong (server error body, network failure, timeout).
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Field errors keyed by path (first message wins), for showing next to form inputs. */
  get fieldErrors(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const detail of this.details) {
      if (detail.path && !(detail.path in map)) map[detail.path] = detail.message;
    }
    return map;
  }
}

function isApiErrorBody(data: unknown): data is ApiErrorBody {
  if (typeof data !== 'object' || data === null || !('error' in data)) return false;
  const { error } = data;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}

export function normalizeError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;

  if (err instanceof AxiosError) {
    if (err.response) {
      const { status } = err.response;
      const data: unknown = err.response.data;
      if (isApiErrorBody(data)) {
        return new ApiError(status, data.error.code, data.error.message, data.error.details);
      }
      return new ApiError(status, 'HTTP_ERROR', `Request failed with status ${status}`);
    }
    if (err.code === AxiosError.ECONNABORTED || err.code === AxiosError.ETIMEDOUT) {
      return new ApiError(0, 'TIMEOUT', 'The server took too long to respond. Please try again.');
    }
    return new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection.');
  }

  return new ApiError(0, 'UNKNOWN_ERROR', 'Something unexpected went wrong.');
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  withCredentials: true,
  timeout: 15_000,
  // Arrays as repeated keys (?features=A&features=B), which the API's list params accept.
  paramsSerializer: { indexes: null },
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(normalizeError(error)),
);
