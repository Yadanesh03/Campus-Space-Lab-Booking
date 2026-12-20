import express, { type Express } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ConflictError } from '../../src/errors/AppError';
import { logger } from '../../src/lib/logger';
import { asyncHandler } from '../../src/middleware/asyncHandler';
import { errorHandler } from '../../src/middleware/errorHandler';
import { validate } from '../../src/middleware/validate';

const ParamsSchema = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/, 'must be an ObjectId') });
const QuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const BodySchema = z.strictObject({
  name: z.string().trim().min(1),
  capacity: z.number().int().positive(),
});

type Params = z.infer<typeof ParamsSchema>;
type Query = z.infer<typeof QuerySchema>;
type Body = z.infer<typeof BodySchema>;

/** A minimal app exercising the shared middleware independently of feature routes. */
function buildApp(): Express {
  const app = express();
  app.use(pinoHttp({ logger }));
  app.use(express.json());

  app.post(
    '/things/:id',
    validate({ params: ParamsSchema, query: QuerySchema, body: BodySchema }),
    asyncHandler<Params, unknown, Body, Query>(async (req, res) => {
      await Promise.resolve();
      res.json({ params: req.params, query: req.query, body: req.body });
    }),
  );
  app.get(
    '/conflict',
    asyncHandler(async () => {
      await Promise.resolve();
      throw new ConflictError('That slot is taken', 'BOOKING_CONFLICT');
    }),
  );
  app.get(
    '/boom',
    asyncHandler(async () => {
      await Promise.resolve();
      throw new Error('database password is hunter2');
    }),
  );

  app.use(errorHandler);
  return app;
}

const ID = 'a'.repeat(24);

describe('validate()', () => {
  it('replaces params, query and body with parsed values', async () => {
    const res = await request(buildApp())
      .post(`/things/${ID}?page=3`)
      .send({ name: '  Lab A  ', capacity: 30 })
      .expect(200);
    expect(res.body).toEqual({
      params: { id: ID },
      query: { page: 3, limit: 20 },
      body: { name: 'Lab A', capacity: 30 },
    });
  });

  it('reports every invalid field across locations in one 400', async () => {
    const res = await request(buildApp())
      .post('/things/not-an-id?limit=1000')
      .send({ name: '', capacity: -1, extra: true })
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const details = (res.body as { error: { details: { path: string; location: string }[] } }).error
      .details;
    expect(details.map((d) => `${d.location}:${d.path}`).sort()).toEqual(
      ['body:', 'body:capacity', 'body:name', 'params:id', 'query:limit'].sort(),
    );
  });

  it('rejects a missing body', async () => {
    const res = await request(buildApp()).post(`/things/${ID}`).expect(400);
    expect(res.body.error.details[0]).toMatchObject({ location: 'body', path: '' });
  });
});

describe('asyncHandler + errorHandler', () => {
  it('forwards a rejected AppError with its status and code', async () => {
    const res = await request(buildApp()).get('/conflict').expect(409);
    expect(res.body).toEqual({
      error: { code: 'BOOKING_CONFLICT', message: 'That slot is taken' },
    });
  });

  it('turns an unexpected rejection into a generic 500 without leaking the message', async () => {
    const res = await request(buildApp()).get('/boom').expect(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' },
    });
  });
});
