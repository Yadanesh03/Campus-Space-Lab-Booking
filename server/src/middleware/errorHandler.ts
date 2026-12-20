import { ErrorCodes } from '@campusspace/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { toAppError } from '../errors/toAppError';

/** Catch-all for unmatched routes; must be registered after every router. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, ErrorCodes.ROUTE_NOT_FOUND, `Route ${req.method} ${req.path} not found`));
};

/** The single error middleware: every error response in the API is produced here. */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  const appError = toAppError(err);

  if (appError.statusCode >= 500) {
    req.log.error({ err }, 'Unhandled error while processing request');
  }

  if (res.headersSent) {
    // Too late to send our JSON body; let Express close the connection.
    next(err);
    return;
  }

  res.status(appError.statusCode).json(appError.toBody());
};
