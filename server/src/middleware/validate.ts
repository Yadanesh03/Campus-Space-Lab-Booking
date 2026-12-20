import type { FieldError } from '@campusspace/shared';
import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/AppError';
import { zodIssuesToFieldErrors } from '../errors/toAppError';

export interface RequestSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

/**
 * Validates `req.body`, `req.params` and `req.query` against Zod schemas and replaces them
 * with the parsed (coerced, defaulted, stripped) values. All locations are checked before
 * responding, so the client gets every field error in one 400 response.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const details: FieldError[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (result.success) req.params = result.data as typeof req.params;
      else details.push(...zodIssuesToFieldErrors(result.error, 'params'));
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (result.success) {
        // Express 5 exposes req.query as a getter; shadow it with the parsed value.
        Object.defineProperty(req, 'query', {
          value: result.data,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      } else details.push(...zodIssuesToFieldErrors(result.error, 'query'));
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (result.success) req.body = result.data;
      else details.push(...zodIssuesToFieldErrors(result.error, 'body'));
    }

    if (details.length > 0) {
      next(new ValidationError(undefined, details));
      return;
    }
    next();
  };
}
