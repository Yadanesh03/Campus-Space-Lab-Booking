import { Roles } from '@campusspace/shared';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { logger } from '../../src/lib/logger';
import { currentUser, requireAuth, requireRole } from '../../src/middleware/auth';
import { errorHandler } from '../../src/middleware/errorHandler';
import { createUser, sessionCookieFor } from '../helpers/auth';

/** Exercises the auth middleware on throwaway routes, independent of feature routers. */
function buildApp(): Express {
  const app = express();
  app.use(pinoHttp({ logger }));
  app.use(cookieParser());
  app.get('/admin-only', requireAuth, requireRole(Roles.ADMIN), (req, res) => {
    res.json({ id: currentUser(req).id });
  });
  app.get('/staff', requireAuth, requireRole(Roles.FACULTY, Roles.ADMIN), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/misordered', requireRole(Roles.ADMIN), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('requireRole', () => {
  it('returns 401 for anonymous requests', async () => {
    const res = await request(buildApp()).get('/admin-only').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 FORBIDDEN for a signed-in user with the wrong role', async () => {
    const student = await createUser({ role: Roles.STUDENT });
    const res = await request(buildApp())
      .get('/admin-only')
      .set('Cookie', sessionCookieFor(student.id))
      .expect(403);
    expect(res.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'You do not have permission to do this' },
    });
  });

  it('lets a user with the required role through', async () => {
    const admin = await createUser({ role: Roles.ADMIN });
    const res = await request(buildApp())
      .get('/admin-only')
      .set('Cookie', sessionCookieFor(admin.id))
      .expect(200);
    expect(res.body).toEqual({ id: admin.id });
  });

  it.each([
    [Roles.STUDENT, 403],
    [Roles.FACULTY, 200],
    [Roles.ADMIN, 200],
  ] as const)('accepts any of several roles: %s → %i', async (role, status) => {
    const user = await createUser({ role });
    await request(buildApp()).get('/staff').set('Cookie', sessionCookieFor(user.id)).expect(status);
  });

  it('fails closed (401) if mounted without requireAuth', async () => {
    const admin = await createUser({ role: Roles.ADMIN });
    await request(buildApp())
      .get('/misordered')
      .set('Cookie', sessionCookieFor(admin.id))
      .expect(401);
  });
});
