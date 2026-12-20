import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app';

describe('API error responses', () => {
  it('returns 404 ROUTE_NOT_FOUND in the standard shape for unknown routes', async () => {
    const res = await request(createTestApp()).get('/api/does-not-exist').expect(404);
    expect(res.body).toEqual({
      error: { code: 'ROUTE_NOT_FOUND', message: 'Route GET /api/does-not-exist not found' },
    });
  });

  it('returns 400 INVALID_JSON for a malformed JSON body', async () => {
    const res = await request(createTestApp())
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"broken": ')
      .expect(400);
    expect(res.body).toEqual({
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
    });
  });

  it('rejects oversized bodies with a 4xx in the standard shape', async () => {
    const res = await request(createTestApp())
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(200 * 1024) }))
      .expect(413);
    expect(res.body).toEqual({ error: { code: 'BAD_REQUEST', message: expect.any(String) } });
  });
});

describe('API rate limiting', () => {
  it('returns 429 TOO_MANY_REQUESTS once the general limit is exceeded', async () => {
    const app = createTestApp({ API_RATE_LIMIT_MAX: 2 });
    await request(app).get('/api/x').expect(404);
    await request(app).get('/api/x').expect(404);
    const res = await request(app).get('/api/x').expect(429);
    expect(res.body).toEqual({
      error: { code: 'TOO_MANY_REQUESTS', message: expect.any(String) },
    });
    expect(res.headers['ratelimit-policy']).toBeDefined();
  });

  it('does not rate limit the health endpoint', async () => {
    const app = createTestApp({ API_RATE_LIMIT_MAX: 1 });
    for (let i = 0; i < 3; i += 1) {
      await request(app).get('/api/health').expect(200);
    }
  });
});
