import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError, ConflictError, NotFoundError } from '../../src/errors/AppError';
import { toAppError } from '../../src/errors/toAppError';

describe('toAppError', () => {
  it('passes AppErrors through unchanged', () => {
    const err = new ConflictError('Slot taken', 'BOOKING_CONFLICT');
    expect(toAppError(err)).toBe(err);
  });

  it('maps a ZodError to a 400 with field details', () => {
    const result = z.object({ email: z.email() }).safeParse({ email: 'nope' });
    const appError = toAppError(result.error);
    expect(appError.statusCode).toBe(400);
    expect(appError.code).toBe('VALIDATION_ERROR');
    expect(appError.details).toEqual([{ path: 'email', message: expect.any(String) }]);
  });

  it('maps a Mongoose CastError to a 400', () => {
    const err = new mongoose.Error.CastError('ObjectId', 'abc', 'roomId');
    expect(toAppError(err)).toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
  });

  it('maps a duplicate-key error to 409 DUPLICATE_KEY naming the field', () => {
    const err = new mongoose.mongo.MongoServerError({
      message: 'E11000 duplicate key',
      code: 11000,
    });
    Object.assign(err, { keyValue: { email: 'a@b.c' } });
    expect(toAppError(err).toBody()).toEqual({
      error: {
        code: 'DUPLICATE_KEY',
        message: expect.any(String),
        details: [{ path: 'email', message: 'Already in use' }],
      },
    });
  });

  it('hides unknown errors behind a generic 500', () => {
    const appError = toAppError(new Error('connection string mongodb://secret@host leaked'));
    expect(appError.statusCode).toBe(500);
    expect(appError.code).toBe('INTERNAL_ERROR');
    expect(appError.message).not.toMatch(/secret/);
  });

  it('handles non-Error throwables', () => {
    expect(toAppError('a string')).toMatchObject({ statusCode: 500 });
    expect(toAppError(undefined)).toMatchObject({ statusCode: 500 });
  });

  it('omits empty details from the response body', () => {
    expect(new NotFoundError().toBody()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Resource not found' },
    });
    expect(new AppError(400, 'X', 'm', []).toBody()).toEqual({
      error: { code: 'X', message: 'm' },
    });
  });
});
