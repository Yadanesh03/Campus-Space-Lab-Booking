import { Roles } from '@campusspace/shared';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/env';
import { SESSION_COOKIE } from '../../src/lib/sessionCookie';
import { signSessionToken } from '../../src/lib/token';
import { User } from '../../src/models/user.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor, TEST_PASSWORD } from '../helpers/auth';

const validRegistration = { name: 'Riya Sharma', email: 'riya@campus.test', password: 'secret123' };

function sessionCookieFrom(res: request.Response): string | undefined {
  const cookies = res.get('Set-Cookie') ?? [];
  return cookies.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
}

describe('POST /api/auth/register', () => {
  it('creates a STUDENT, returns a safe user DTO and sets an httpOnly session cookie', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/register')
      .send({ ...validRegistration, email: '  Riya@Campus.TEST ' })
      .expect(201);

    expect(res.body).toEqual({
      user: {
        id: expect.any(String),
        name: 'Riya Sharma',
        email: 'riya@campus.test',
        role: 'STUDENT',
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|__v|_id/i);

    const cookie = sessionCookieFrom(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=\d+/);
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await request(createTestApp()).post('/api/auth/register').send(validRegistration).expect(201);
    const stored = await User.findOne({ email: validRegistration.email }).select('+passwordHash');
    expect(stored!.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored!.passwordHash).not.toContain(validRegistration.password);
  });

  it('rejects a duplicate email case-insensitively with 409 EMAIL_TAKEN on the email field', async () => {
    const app = createTestApp();
    await request(app).post('/api/auth/register').send(validRegistration).expect(201);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validRegistration, email: 'RIYA@campus.test' })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect(res.body.error.details).toEqual([
      { path: 'email', message: expect.any(String), location: 'body' },
    ]);
  });

  it('lets the unique index settle concurrent registrations of the same email', async () => {
    const app = createTestApp();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post('/api/auth/register').send(validRegistration),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    expect(await User.countDocuments({ email: validRegistration.email })).toBe(1);
  });

  it('reports every invalid field in one 400', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/register')
      .send({ name: 'R', email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = (res.body.error.details as { path: string }[]).map((d) => d.path);
    expect(new Set(paths)).toEqual(new Set(['name', 'email', 'password']));
  });

  it.each([
    ['without a digit', 'onlyletters'],
    ['without a letter', '12345678'],
    ['longer than 72 bytes', `a1${'é'.repeat(36)}`],
  ])('rejects a password %s', async (_label, password) => {
    const res = await request(createTestApp())
      .post('/api/auth/register')
      .send({ ...validRegistration, password })
      .expect(400);
    expect(res.body.error.details[0].path).toBe('password');
  });

  it('refuses a client-supplied role instead of ignoring it', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/register')
      .send({ ...validRegistration, role: 'ADMIN' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('POST /api/auth/login', () => {
  it('signs in with correct credentials (email case-insensitive) and sets the cookie', async () => {
    const user = await createUser({ email: 'asha@campus.test', role: Roles.ADMIN });
    const res = await request(createTestApp())
      .post('/api/auth/login')
      .send({ email: 'ASHA@campus.test', password: TEST_PASSWORD })
      .expect(200);
    expect(res.body.user).toMatchObject({ id: user.id, role: 'ADMIN' });
    expect(sessionCookieFrom(res)).toBeDefined();
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    await createUser({ email: 'asha@campus.test' });
    const app = createTestApp();
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@campus.test', password: 'wrong-pass1' })
      .expect(401);
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@campus.test', password: 'wrong-pass1' })
      .expect(401);

    expect(wrongPassword.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(sessionCookieFrom(wrongPassword)).toBeUndefined();
  });

  it('validates input before checking credentials', async () => {
    const res = await request(createTestApp()).post('/api/auth/login').send({}).expect(400);
    const paths = (res.body.error.details as { path: string }[]).map((d) => d.path).sort();
    expect(paths).toEqual(['email', 'password']);
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 without a session cookie', async () => {
    const res = await request(createTestApp()).get('/api/auth/me').expect(401);
    expect(res.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
  });

  it('returns the current user for a valid session', async () => {
    const user = await createUser({ role: Roles.FACULTY });
    const res = await request(createTestApp())
      .get('/api/auth/me')
      .set('Cookie', sessionCookieFor(user.id))
      .expect(200);
    expect(res.body.user).toMatchObject({ id: user.id, email: user.email, role: 'FACULTY' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('works end to end with the cookie set by login', async () => {
    await createUser({ email: 'sara@campus.test' });
    const agent = request.agent(createTestApp());
    await agent
      .post('/api/auth/login')
      .send({ email: 'sara@campus.test', password: TEST_PASSWORD })
      .expect(200);
    const res = await agent.get('/api/auth/me').expect(200);
    expect(res.body.user.email).toBe('sara@campus.test');
  });

  it('rejects a token signed with another secret', async () => {
    const user = await createUser();
    const forged = jwt.sign({}, 'some-other-secret-that-is-long-enough!!', { subject: user.id });
    await request(createTestApp())
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${forged}`)
      .expect(401);
  });

  it('rejects an expired token', async () => {
    const user = await createUser();
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, config.JWT_SECRET, {
      subject: user.id,
    });
    await request(createTestApp())
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${expired}`)
      .expect(401);
  });

  it('rejects an unsigned (alg=none) token', async () => {
    const user = await createUser();
    const unsigned = jwt.sign({}, '', { algorithm: 'none', subject: user.id });
    await request(createTestApp())
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${unsigned}`)
      .expect(401);
  });

  it('rejects a valid token whose account has been deleted', async () => {
    const user = await createUser();
    const cookie = sessionCookieFor(user.id);
    await User.deleteOne({ _id: user._id });
    await request(createTestApp()).get('/api/auth/me').set('Cookie', cookie).expect(401);
  });

  it('rejects a valid token whose subject is not an ObjectId', async () => {
    await request(createTestApp())
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${signSessionToken('not-an-id', config)}`)
      .expect(401);
  });

  it('reflects role changes without a new login', async () => {
    const user = await createUser({ role: Roles.STUDENT });
    const cookie = sessionCookieFor(user.id);
    await User.updateOne({ _id: user._id }, { role: Roles.ADMIN });
    const res = await request(createTestApp()).get('/api/auth/me').set('Cookie', cookie);
    expect(res.body.user.role).toBe('ADMIN');
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session cookie so the next request is anonymous', async () => {
    await createUser({ email: 'sara@campus.test' });
    const agent = request.agent(createTestApp());
    await agent
      .post('/api/auth/login')
      .send({ email: 'sara@campus.test', password: TEST_PASSWORD })
      .expect(200);

    const res = await agent.post('/api/auth/logout').expect(204);
    expect(sessionCookieFrom(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    await agent.get('/api/auth/me').expect(401);
  });

  it('is idempotent without a session', async () => {
    await request(createTestApp()).post('/api/auth/logout').expect(204);
  });
});

describe('auth rate limiting', () => {
  it('returns 429 after too many credential attempts from one IP', async () => {
    const app = createTestApp({ AUTH_RATE_LIMIT_MAX: 3 });
    const attempt = () =>
      request(app).post('/api/auth/login').send({ email: 'x@campus.test', password: 'nope' });

    for (let i = 0; i < 3; i += 1) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('shares one budget between login and register', async () => {
    const app = createTestApp({ AUTH_RATE_LIMIT_MAX: 2 });
    await request(app).post('/api/auth/login').send({}).expect(400);
    await request(app).post('/api/auth/register').send({}).expect(400);
    await request(app).post('/api/auth/register').send(validRegistration).expect(429);
  });

  it('does not throttle session checks', async () => {
    const user = await createUser();
    const app = createTestApp({ AUTH_RATE_LIMIT_MAX: 1 });
    for (let i = 0; i < 3; i += 1) {
      await request(app).get('/api/auth/me').set('Cookie', sessionCookieFor(user.id)).expect(200);
    }
  });
});

describe('User model', () => {
  it('enforces unique emails at the database level', async () => {
    await createUser({ email: 'dup@campus.test' });
    await expect(createUser({ email: 'dup@campus.test' })).rejects.toBeInstanceOf(
      mongoose.mongo.MongoServerError,
    );
  });
});
