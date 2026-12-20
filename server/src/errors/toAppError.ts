import { ErrorCodes, type FieldError } from '@campusspace/shared';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError, ConflictError, InternalServerError, ValidationError } from './AppError';

type Location = FieldError['location'];

export function zodIssuesToFieldErrors(error: ZodError, location?: Location): FieldError[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
    ...(location && { location }),
  }));
}

/** Errors raised by Express' body parser carry `type`, `status` and `expose`. */
interface HttpParserError {
  type?: unknown;
  status: number;
  expose?: boolean;
  message: string;
}

function isHttpParserError(err: unknown): err is HttpParserError {
  return (
    err instanceof Error &&
    typeof (err as Partial<HttpParserError>).status === 'number' &&
    'type' in err
  );
}

function isDuplicateKeyError(
  err: unknown,
): err is { code: 11000; keyValue?: Record<string, unknown> } {
  return err instanceof mongoose.mongo.MongoServerError && err.code === 11000;
}

/**
 * Maps anything thrown inside a request to an {@link AppError}. Unknown errors become a
 * generic 500 so internal messages and stack traces never reach the client.
 */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    return new ValidationError(undefined, zodIssuesToFieldErrors(err));
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return new ValidationError(
      undefined,
      Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })),
    );
  }

  if (err instanceof mongoose.Error.CastError) {
    return new ValidationError(undefined, [
      { path: err.path, message: `Invalid value for ${err.path}` },
    ]);
  }

  if (isDuplicateKeyError(err)) {
    const fields = Object.keys(err.keyValue ?? {});
    return new ConflictError(
      'A record with the same unique value already exists',
      ErrorCodes.DUPLICATE_KEY,
      fields.map((path) => ({ path, message: 'Already in use' })),
    );
  }

  if (isHttpParserError(err) && err.status >= 400 && err.status < 500) {
    if (err.type === 'entity.parse.failed') {
      return new AppError(400, ErrorCodes.INVALID_JSON, 'Request body is not valid JSON');
    }
    return new AppError(
      err.status,
      ErrorCodes.BAD_REQUEST,
      err.expose ? err.message : 'Bad request',
    );
  }

  return new InternalServerError();
}
