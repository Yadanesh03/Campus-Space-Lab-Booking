import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../helpers/app';

describe('GET /api/health', () => {
  it('reports ok when the database answers', async () => {
    const res = await request(createTestApp()).get('/api/health').expect(200);
    expect(res.body).toEqual({
      status: 'ok',
      uptimeSeconds: expect.any(Number),
      database: 'connected',
      timezone: 'Asia/Kolkata',
    });
  });

  it('reports 503 degraded when the database ping fails', async () => {
    const db = mongoose.connection.db!;
    const admin = db.admin();
    vi.spyOn(db, 'admin').mockReturnValue(admin);
    vi.spyOn(admin, 'ping').mockRejectedValueOnce(new Error('down'));

    const res = await request(createTestApp()).get('/api/health').expect(503);
    expect(res.body).toMatchObject({ status: 'degraded', database: 'disconnected' });
    vi.restoreAllMocks();
  });
});

describe('security middleware', () => {
  it('sets helmet security headers and hides x-powered-by', async () => {
    const res = await request(createTestApp()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows the configured client origin with credentials', async () => {
    const res = await request(createTestApp())
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not allow other origins', async () => {
    const res = await request(createTestApp())
      .get('/api/health')
      .set('Origin', 'https://evil.test');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.test');
  });
});
