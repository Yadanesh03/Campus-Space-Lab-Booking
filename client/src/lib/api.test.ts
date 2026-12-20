import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { ApiError, normalizeError } from './api';
import { shouldRetry } from './queryClient';

function axiosErrorWith(status: number, data: unknown): AxiosError {
  const config = { headers: new AxiosHeaders() };
  const response = { status, data, statusText: '', headers: {}, config } as AxiosResponse;
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, response);
}

describe('normalizeError', () => {
  it('reads code, message and details from the standard error body', () => {
    const err = normalizeError(
      axiosErrorWith(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: [
            { path: 'email', message: 'Invalid email', location: 'body' },
            { path: 'email', message: 'Second message is ignored', location: 'body' },
            { path: 'capacity', message: 'Too small', location: 'body' },
          ],
        },
      }),
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    expect(err.message).toBe('Request validation failed');
    expect(err.fieldErrors).toEqual({ email: 'Invalid email', capacity: 'Too small' });
  });

  it('falls back to a generic HTTP error for non-standard bodies', () => {
    const err = normalizeError(axiosErrorWith(502, '<html>Bad gateway</html>'));
    expect(err).toMatchObject({ status: 502, code: 'HTTP_ERROR' });
  });

  it('reports network failures with status 0', () => {
    const err = normalizeError(new AxiosError('Network Error', AxiosError.ERR_NETWORK));
    expect(err).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('reports timeouts', () => {
    const err = normalizeError(new AxiosError('timeout', AxiosError.ECONNABORTED));
    expect(err).toMatchObject({ status: 0, code: 'TIMEOUT' });
  });

  it('wraps anything else as UNKNOWN_ERROR and passes ApiErrors through', () => {
    expect(normalizeError(new Error('x')).code).toBe('UNKNOWN_ERROR');
    const original = new ApiError(409, 'BOOKING_CONFLICT', 'Taken');
    expect(normalizeError(original)).toBe(original);
  });
});

describe('shouldRetry', () => {
  it('never retries client errors', () => {
    expect(shouldRetry(0, new ApiError(404, 'NOT_FOUND', 'x'))).toBe(false);
  });

  it('retries network and server errors up to the limit', () => {
    expect(shouldRetry(0, new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(true);
    expect(shouldRetry(1, new ApiError(503, 'HTTP_ERROR', 'x'))).toBe(true);
    expect(shouldRetry(2, new ApiError(503, 'HTTP_ERROR', 'x'))).toBe(false);
  });
});
