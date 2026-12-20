import { ErrorCodes, type ApiErrorBody, type FieldError } from '@campusspace/shared';

/**
 * Base class for every error the API reports on purpose. The error middleware turns it
 * into the standard `{ error: { code, message, details } }` body with `statusCode`.
 */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: FieldError[],
  ) {
    super(message);
    this.name = new.target.name;
  }

  toBody(): ApiErrorBody {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details && this.details.length > 0 && { details: this.details }),
      },
    };
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Request validation failed', details?: FieldError[]) {
    super(400, ErrorCodes.VALIDATION_ERROR, message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code: string = ErrorCodes.UNAUTHORIZED) {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'You do not have permission to do this',
    code: string = ErrorCodes.FORBIDDEN,
  ) {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', code: string = ErrorCodes.NOT_FOUND) {
    super(404, code, message);
  }
}

/** 409. Domain conflicts pass a specific code, e.g. `BOOKING_CONFLICT`. */
export class ConflictError extends AppError {
  constructor(message: string, code: string = ErrorCodes.CONFLICT, details?: FieldError[]) {
    super(409, code, message, details);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests, please try again later') {
    super(429, ErrorCodes.TOO_MANY_REQUESTS, message);
  }
}

export class InternalServerError extends AppError {
  constructor(message = 'Something went wrong on our side') {
    super(500, ErrorCodes.INTERNAL_ERROR, message);
  }
}
