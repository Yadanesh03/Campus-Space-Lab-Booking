import { Roles, type RoomDto } from '@campusspace/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Room } from '../../src/models/room.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { createRoom } from '../helpers/rooms';

let app: Express;
let adminCookie: string;
let studentCookie: string;

beforeEach(async () => {
  app = createTestApp();
  adminCookie = sessionCookieFor((await createUser({ role: Roles.ADMIN })).id);
  studentCookie = sessionCookieFor((await createUser({ role: Roles.STUDENT })).id);
});

const newLab = {
  name: 'Robotics Lab',
  type: 'LAB',
  building: 'Engineering Block',
  capacity: 20,
  features: ['PROJECTOR', 'AC', 'PROJECTOR'],
  equipment: ['Robot arms', '3D printer'],
};

const names = (body: { items: RoomDto[] }) => body.items.map((room) => room.name);

describe('POST /api/rooms', () => {
  it('lets an admin create a room and returns the full DTO', async () => {
    const res = await request(app).post('/api/rooms').set('Cookie', adminCookie).send(newLab);
    expect(res.status).toBe(201);
    expect(res.body.room).toEqual({
      id: expect.any(String),
      name: 'Robotics Lab',
      type: 'LAB',
      building: 'Engineering Block',
      capacity: 20,
      features: ['PROJECTOR', 'AC'], // de-duplicated
      equipment: ['Robot arms', '3D printer'],
      isActive: true,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('requires authentication (401) and the ADMIN role (403)', async () => {
    await request(app).post('/api/rooms').send(newLab).expect(401);
    const res = await request(app).post('/api/rooms').set('Cookie', studentCookie).send(newLab);
    expect(res.status).toBe(403);
    expect(await Room.countDocuments()).toBe(0);
  });

  it('reports each invalid field', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .set('Cookie', adminCookie)
      .send({ name: ' ', type: 'HALL', capacity: 0, features: ['JACUZZI'], extra: 1 })
      .expect(400);
    const paths = (res.body.error.details as { path: string }[]).map((d) => d.path).sort();
    expect(paths).toEqual(['', 'building', 'capacity', 'features.0', 'name', 'type']);
  });

  it('rejects a non-integer or out-of-range capacity', async () => {
    for (const capacity of [2.5, 1001, '30']) {
      const res = await request(app)
        .post('/api/rooms')
        .set('Cookie', adminCookie)
        .send({ ...newLab, capacity });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('capacity');
    }
  });

  it('refuses equipment on a plain room', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .set('Cookie', adminCookie)
      .send({ ...newLab, type: 'ROOM' })
      .expect(400);
    expect(res.body.error.details).toEqual([
      { path: 'equipment', message: 'Only labs can list equipment', location: 'body' },
    ]);
  });

  it('rejects a duplicate name in the same building, case-insensitively', async () => {
    await createRoom({ name: 'Robotics Lab', building: 'Engineering Block' });
    const res = await request(app)
      .post('/api/rooms')
      .set('Cookie', adminCookie)
      .send({ ...newLab, name: 'ROBOTICS lab' })
      .expect(409);
    expect(res.body.error.code).toBe('ROOM_NAME_TAKEN');
    expect(res.body.error.details[0].path).toBe('name');
  });

  it('allows the same name in a different building', async () => {
    await createRoom({ name: 'Robotics Lab', building: 'Main Block' });
    await request(app).post('/api/rooms').set('Cookie', adminCookie).send(newLab).expect(201);
  });

  it('lets the unique index settle concurrent creations of the same name', async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        request(app).post('/api/rooms').set('Cookie', adminCookie).send(newLab),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
    expect(results.filter((r) => r.status === 409).map((r) => r.body.error.code)).toEqual([
      'ROOM_NAME_TAKEN',
      'ROOM_NAME_TAKEN',
      'ROOM_NAME_TAKEN',
    ]);
  });
});

describe('GET /api/rooms', () => {
  beforeEach(async () => {
    await createRoom({
      name: 'Hall',
      building: 'Main Block',
      capacity: 120,
      features: ['PROJECTOR', 'AC'],
    });
    await createRoom({
      name: 'Seminar',
      building: 'Main Block',
      capacity: 30,
      features: ['PROJECTOR'],
    });
    await createRoom({
      name: 'Chem Lab',
      type: 'LAB',
      building: 'Science Block',
      capacity: 32,
      features: ['AC', 'WHITEBOARD'],
      equipment: ['Fume hood'],
    });
    await createRoom({ name: 'Closed', building: 'Science Block', capacity: 50, isActive: false });
  });

  it('requires authentication', async () => {
    await request(app).get('/api/rooms').expect(401);
  });

  it('lists active rooms sorted by building then name, with pagination meta', async () => {
    const res = await request(app).get('/api/rooms').set('Cookie', studentCookie).expect(200);
    expect(names(res.body)).toEqual(['Hall', 'Seminar', 'Chem Lab']);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
  });

  it.each([
    ['type=LAB', ['Chem Lab']],
    ['building=Main%20Block', ['Hall', 'Seminar']],
    ['minCapacity=31', ['Hall', 'Chem Lab']],
    ['features=PROJECTOR,AC', ['Hall']],
    ['features=AC&features=WHITEBOARD', ['Chem Lab']],
    ['q=sem', ['Seminar']],
    ['q=.*', []], // regex characters are matched literally
    ['type=ROOM&minCapacity=100', ['Hall']],
  ])('filters with %s', async (query, expected) => {
    const res = await request(app)
      .get(`/api/rooms?${query}`)
      .set('Cookie', studentCookie)
      .expect(200);
    expect(names(res.body)).toEqual(expected);
    expect(res.body.meta.total).toBe(expected.length);
  });

  it('pages through results', async () => {
    const page1 = await request(app).get('/api/rooms?limit=2').set('Cookie', studentCookie);
    const page2 = await request(app).get('/api/rooms?limit=2&page=2').set('Cookie', studentCookie);
    const page9 = await request(app).get('/api/rooms?limit=2&page=9').set('Cookie', studentCookie);
    expect(names(page1.body)).toEqual(['Hall', 'Seminar']);
    expect(names(page2.body)).toEqual(['Chem Lab']);
    expect(page2.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
    expect(page9.body.items).toEqual([]);
  });

  it('validates query parameters', async () => {
    const res = await request(app)
      .get('/api/rooms?page=0&limit=500&type=HALL&features=JACUZZI&includeInactive=yes')
      .set('Cookie', studentCookie)
      .expect(400);
    const paths = (res.body.error.details as { path: string }[]).map((d) => d.path).sort();
    expect(paths).toEqual(['features.0', 'includeInactive', 'limit', 'page', 'type']);
  });

  it('shows deactivated rooms only to admins who ask for them', async () => {
    const student = await request(app)
      .get('/api/rooms?includeInactive=true')
      .set('Cookie', studentCookie);
    expect(names(student.body)).not.toContain('Closed');

    const adminDefault = await request(app).get('/api/rooms').set('Cookie', adminCookie);
    expect(names(adminDefault.body)).not.toContain('Closed');

    const adminAll = await request(app)
      .get('/api/rooms?includeInactive=true')
      .set('Cookie', adminCookie);
    expect(names(adminAll.body)).toContain('Closed');
    expect(adminAll.body.meta.total).toBe(4);
  });

  it('lists buildings that have active rooms', async () => {
    await createRoom({ name: 'Gone', building: 'Annex', isActive: false });
    const res = await request(app).get('/api/rooms/buildings').set('Cookie', studentCookie);
    expect(res.body).toEqual({ buildings: ['Main Block', 'Science Block'] });
  });
});

describe('GET /api/rooms/:id', () => {
  it('returns a room', async () => {
    const room = await createRoom({ name: 'Seminar' });
    const res = await request(app).get(`/api/rooms/${room.id}`).set('Cookie', studentCookie);
    expect(res.status).toBe(200);
    expect(res.body.room).toMatchObject({ id: room.id, name: 'Seminar' });
  });

  it('returns 400 for a malformed id and 404 for an unknown one', async () => {
    const bad = await request(app).get('/api/rooms/123').set('Cookie', studentCookie).expect(400);
    expect(bad.body.error.details[0]).toMatchObject({ path: 'id', location: 'params' });
    const missing = await request(app)
      .get('/api/rooms/665f1c2e8b3e4a0012345678')
      .set('Cookie', studentCookie)
      .expect(404);
    expect(missing.body.error).toEqual({ code: 'NOT_FOUND', message: 'Room not found' });
  });

  it('hides a deactivated room from non-admins but not from admins', async () => {
    const room = await createRoom({ isActive: false });
    await request(app).get(`/api/rooms/${room.id}`).set('Cookie', studentCookie).expect(404);
    await request(app).get(`/api/rooms/${room.id}`).set('Cookie', adminCookie).expect(200);
  });
});

describe('PATCH /api/rooms/:id', () => {
  it('updates only the given fields', async () => {
    const room = await createRoom({ name: 'Seminar', capacity: 30, features: ['AC'] });
    const res = await request(app)
      .patch(`/api/rooms/${room.id}`)
      .set('Cookie', adminCookie)
      .send({ capacity: 40 })
      .expect(200);
    expect(res.body.room).toMatchObject({ name: 'Seminar', capacity: 40, features: ['AC'] });
  });

  it('is admin-only', async () => {
    const room = await createRoom();
    await request(app)
      .patch(`/api/rooms/${room.id}`)
      .set('Cookie', studentCookie)
      .send({ capacity: 40 })
      .expect(403);
  });

  it('rejects an empty update', async () => {
    const room = await createRoom();
    const res = await request(app)
      .patch(`/api/rooms/${room.id}`)
      .set('Cookie', adminCookie)
      .send({})
      .expect(400);
    expect(res.body.error.details[0].message).toBe('Provide at least one field to update');
  });

  it('checks name uniqueness against the target building, excluding itself', async () => {
    await createRoom({ name: 'Board Room', building: 'Main Block' });
    const room = await createRoom({ name: 'Studio', building: 'Science Block' });

    // Renaming to its own name (different case) is fine.
    await request(app)
      .patch(`/api/rooms/${room.id}`)
      .set('Cookie', adminCookie)
      .send({ name: 'STUDIO' })
      .expect(200);

    // Moving into a building that already has the name is not.
    const res = await request(app)
      .patch(`/api/rooms/${room.id}`)
      .set('Cookie', adminCookie)
      .send({ name: 'board room', building: 'Main Block' })
      .expect(409);
    expect(res.body.error.code).toBe('ROOM_NAME_TAKEN');
  });

  it('applies the equipment rule to the room as it will be after the update', async () => {
    const lab = await createRoom({ type: 'LAB', equipment: ['Microscopes'] });
    const res = await request(app)
      .patch(`/api/rooms/${lab.id}`)
      .set('Cookie', adminCookie)
      .send({ type: 'ROOM' })
      .expect(400);
    expect(res.body.error.details[0].path).toBe('equipment');

    await request(app)
      .patch(`/api/rooms/${lab.id}`)
      .set('Cookie', adminCookie)
      .send({ type: 'ROOM', equipment: [] })
      .expect(200);
  });

  it('restores a deactivated room', async () => {
    const room = await createRoom({ isActive: false });
    const res = await request(app)
      .patch(`/api/rooms/${room.id}`)
      .set('Cookie', adminCookie)
      .send({ isActive: true })
      .expect(200);
    expect(res.body.room.isActive).toBe(true);
  });

  it('returns 404 for an unknown room', async () => {
    await request(app)
      .patch('/api/rooms/665f1c2e8b3e4a0012345678')
      .set('Cookie', adminCookie)
      .send({ capacity: 10 })
      .expect(404);
  });
});

describe('DELETE /api/rooms/:id (soft delete)', () => {
  it('deactivates instead of deleting, idempotently', async () => {
    const room = await createRoom();
    await request(app).delete(`/api/rooms/${room.id}`).set('Cookie', adminCookie).expect(204);
    await request(app).delete(`/api/rooms/${room.id}`).set('Cookie', adminCookie).expect(204);

    const stored = await Room.findById(room.id).lean();
    expect(stored?.isActive).toBe(false);
    const list = await request(app).get('/api/rooms').set('Cookie', studentCookie);
    expect(list.body.meta.total).toBe(0);
  });

  it('is admin-only and 404s for unknown rooms', async () => {
    const room = await createRoom();
    await request(app).delete(`/api/rooms/${room.id}`).set('Cookie', studentCookie).expect(403);
    await request(app)
      .delete('/api/rooms/665f1c2e8b3e4a0012345678')
      .set('Cookie', adminCookie)
      .expect(404);
  });
});
