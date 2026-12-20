import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Wraps an async route handler so a rejected promise always reaches the error middleware.
 * Express 5 does this natively too; the wrapper keeps the guarantee explicit and
 * independent of the Express version.
 *
 * The type parameters describe the request *after* `validate()` has replaced
 * params/body/query with parsed values. Express cannot see that, so the returned handler
 * is a plain `RequestHandler` and the narrowing happens here, in one place. Only declare
 * types that a preceding `validate()` schema actually guarantees.
 */
export function asyncHandler<
  P = Request['params'],
  ResBody = unknown,
  ReqBody = unknown,
  ReqQuery = Request['query'],
>(
  fn: (
    req: Request<P, ResBody, ReqBody, ReqQuery>,
    res: Response<ResBody>,
    next: NextFunction,
  ) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(
      req as unknown as Request<P, ResBody, ReqBody, ReqQuery>,
      res as Response<ResBody>,
      next,
    ).catch(next);
  };
}
