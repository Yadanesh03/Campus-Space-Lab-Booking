import { Roles, type BlackoutDto, type BookingDto, type Paginated } from '@campusspace/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Blackout } from '../../src/models/blackout.model';
import { Booking } from '../../src/models/booking.model';
import { BookingEvent } from '../../src/models/bookingEvent.model';
import { Notification } from '../../src/models/notification.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { insertBooking } from '../helpers/bookings';
import { createRoom } from '../helpers/rooms';
import { freezeClock, iso } from '../helpers/time';

let app: Express;
let admin: Awaited<ReturnType<typeof createUser>>;
let adminCookie: string;
let student: Awaited<ReturnType<typeof createUser>>;
let studentCookie: string;
let seminar: Awaited<ReturnType<typeof createRoom>>;
let lab: Awaited<ReturnType<typeof createRoom>>;
let annexRoom: Awaited<ReturnType<typeof createRoom>>;

beforeEach(async () => {
  freezeClock(); // Tue 15 Jan 2030, 09:00 campus time
  app = createTestApp({ API_RATE_LIMIT_MAX: 1000 });
  admin = await createUser({ role: Roles.ADMIN, name: 'Asha Admin' });
  adminCookie = sessionCookieFor(admin.id);
  student = await createUser({ role: Roles.STUDENT });
  studentCookie = sessionCookieFor(student.id);
  seminar = await createRoom({ name: 'Seminar 1', building: 'Main Block' });
  lab = await createRoom({ name: 'Chem Lab', type: 'LAB', building: 'Main Block' });
  annexRoom = await createRoom({ name: 'Annex 1', building: 'Annex' });
});

const window = {
  start: iso('2030-01-16T08:00'),
  end: iso('2030-01-16T18:00'),
  reason: 'Maintenance',
};
const post = (path: string, cookie: string, body: object) =>
  request(app).post(path).set('Cookie', cookie).send(body);
const ids = (items: { id: string }[]) => items.map((i) => i.id).sort();

describe('access', () => {
  it('is admin-only', async () => {
    expect(
      (await post('/api/blackouts', studentCookie, { ...window, roomId: seminar.id })).status,
    ).toBe(403);
    expect(
      (await post('/api/blackouts/preview', studentCookie, { ...window, roomId: seminar.id }))
        .status,
    ).toBe(403);
    expect((await request(app).get('/api/blackouts').set('Cookie', studentCookie)).status).toBe(
      403,
    );
  });
});

describe('validation', () => {
  it.each([
    [{ ...window }, 'roomId'],
    [{ ...window, roomId: 'x' }, 'roomId'],
    [{ ...window, roomId: '665f1c2e8b3e4a0012345678', building: 'Main Block' }, 'building'],
    [{ ...window, building: 'Main Block', reason: 'x' }, 'reason'],
    [{ ...window, building: 'Main Block', start: iso('2030-01-14T08:00') }, 'start'],
    [{ ...window, building: 'Main Block', end: iso('2030-01-16T08:00') }, 'end'],
    [{ ...window, building: 'Main Block', start: iso('2030-01-16T08:10') }, 'start'],
    [{ ...window, building: 'Nowhere' }, 'building'],
  ])('rejects %j on %s', async (body, path) => {
    const res = await post('/api/blackouts/preview', adminCookie, body);
    expect(res.status).toBe(400);
    expect((res.body.error.details as { path: string }[]).map((d) => d.path)).toContain(path);
  });

  it('allows long blackouts (no maximum duration)', async () => {
    const res = await post('/api/blackouts/preview', adminCookie, {
      ...window,
      building: 'Main Block',
      end: iso('2030-03-01T00:00'),
    });
    expect(res.status).toBe(200);
  });

  it('returns 404 for an unknown room', async () => {
    const res = await post('/api/blackouts/preview', adminCookie, {
      ...window,
      roomId: '665f1c2e8b3e4a0012345678',
    });
    expect(res.status).toBe(404);
  });
});

describe('preview', () => {
  let hit: Awaited<ReturnType<typeof insertBooking>>;
  let pendingHit: Awaited<ReturnType<typeof insertBooking>>;
  let labHit: Awaited<ReturnType<typeof insertBooking>>;

  beforeEach(async () => {
    hit = await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T07:30',
      end: '2030-01-16T08:30',
    });
    pendingHit = await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T17:45',
      end: '2030-01-16T19:00',
      status: 'PENDING',
    });
    labHit = await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-16T12:00',
      end: '2030-01-16T13:00',
    });
    // Not affected: touching either edge, inactive statuses, another day, another building.
    await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T07:00',
      end: '2030-01-16T08:00',
    });
    await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T18:00',
      end: '2030-01-16T19:00',
      status: 'PENDING',
    });
    await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
      status: 'CANCELLED',
    });
    await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T11:00',
      end: '2030-01-16T12:00',
      status: 'REJECTED',
    });
    await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-17T10:00',
      end: '2030-01-17T11:00',
    });
    await insertBooking({
      room: annexRoom._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
  });

  it('lists the active, overlapping bookings of one room', async () => {
    const res = await post('/api/blackouts/preview', adminCookie, {
      ...window,
      roomId: seminar.id,
    });
    expect(res.status).toBe(200);
    expect(ids(res.body.affected)).toEqual([hit.id, pendingHit.id].sort());
    expect(await Blackout.countDocuments()).toBe(0); // dry run
  });

  it('covers every room in the building for a building blackout', async () => {
    const res = await post('/api/blackouts/preview', adminCookie, {
      ...window,
      building: 'Main Block',
    });
    const affected = res.body.affected as BookingDto[];
    expect(ids(affected)).toEqual([hit.id, pendingHit.id, labHit.id].sort());
    expect(affected.map((b) => b.start)).toEqual([...affected.map((b) => b.start)].sort()); // soonest first
  });

  it('leaves out bookings that have already started', async () => {
    freezeClock('2030-01-16T07:45'); // `hit` (07:30–08:30) is under way
    const res = await post('/api/blackouts/preview', adminCookie, {
      ...window,
      roomId: seminar.id,
    });
    expect(ids(res.body.affected)).toEqual([pendingHit.id]);
  });
});

describe('confirming a blackout', () => {
  it('cancels affected bookings with reason BLACKOUT, logs events and notifies owners', async () => {
    const other = await createUser();
    const a = await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
    const b = await insertBooking({
      room: lab._id,
      user: other._id,
      start: '2030-01-16T12:00',
      end: '2030-01-16T13:00',
      status: 'PENDING',
    });
    const untouched = await insertBooking({
      room: annexRoom._id,
      user: other._id,
      start: '2030-01-16T12:00',
      end: '2030-01-16T13:00',
    });

    const res = await post('/api/blackouts', adminCookie, { ...window, building: 'Main Block' });
    expect(res.status).toBe(201);
    expect(res.body.cancelled).toBe(2);
    expect(res.body.blackout).toEqual({
      id: expect.any(String),
      scope: 'BUILDING',
      room: null,
      building: 'Main Block',
      start: '2030-01-16T02:30:00.000Z',
      end: '2030-01-16T12:30:00.000Z',
      reason: 'Maintenance',
      createdBy: { id: admin.id, name: 'Asha Admin' },
      createdAt: expect.any(String),
    } satisfies BlackoutDto);

    for (const booking of [a, b]) {
      expect(await Booking.findById(booking.id).lean()).toMatchObject({
        status: 'CANCELLED',
        statusReason: 'BLACKOUT',
      });
    }
    expect((await Booking.findById(untouched.id).lean())!.status).toBe('APPROVED');

    const events = await BookingEvent.find().sort({ from: 1 }).lean();
    expect(events.map((e) => [e.from, e.to, e.reason, e.actor?.toString()])).toEqual([
      ['APPROVED', 'CANCELLED', 'BLACKOUT', admin.id],
      ['PENDING', 'CANCELLED', 'BLACKOUT', admin.id],
    ]);

    const notes = await Notification.find().lean();
    expect(notes.map((n) => [n.user.toString(), n.type]).sort()).toEqual(
      [
        [student.id, 'BOOKING_CANCELLED_BY_BLACKOUT'],
        [other.id, 'BOOKING_CANCELLED_BY_BLACKOUT'],
      ].sort(),
    );
    const mine = notes.find((n) => n.user.toString() === student.id)!;
    expect(mine.booking?.toString()).toBe(a.id);
    expect(mine.message).toBe(
      'Your booking for Seminar 1 on Wed 16 Jan 2030, 10:00–11:00 was cancelled because the room is unavailable (Maintenance).',
    );
  });

  it('works when nothing is affected', async () => {
    const res = await post('/api/blackouts', adminCookie, { ...window, roomId: seminar.id });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      cancelled: 0,
      blackout: { scope: 'ROOM', room: { name: 'Seminar 1' }, building: 'Main Block' },
    });
    expect(await Notification.countDocuments()).toBe(0);
  });
});

describe('booking inside a blackout', () => {
  // Faculty, so the student daily limit plays no part here.
  let facultyCookie: string;
  beforeEach(async () => {
    facultyCookie = sessionCookieFor((await createUser({ role: Roles.FACULTY })).id);
  });
  const book = (roomId: string, from: string, to: string) =>
    post('/api/bookings', facultyCookie, {
      roomId,
      start: iso(from),
      end: iso(to),
      purpose: 'Study',
    });

  it('is refused with 409 ROOM_BLACKED_OUT; touching the edges is fine', async () => {
    await post('/api/blackouts', adminCookie, { ...window, roomId: seminar.id }).expect(201);

    const inside = await book(seminar.id, '2030-01-16T17:30', '2030-01-16T18:30');
    expect(inside.status).toBe(409);
    expect(inside.body.error).toEqual({
      code: 'ROOM_BLACKED_OUT',
      message: 'This room is unavailable Wed 16 Jan 2030, 08:00–18:00 (Maintenance)',
    });
    expect((await book(seminar.id, '2030-01-16T07:00', '2030-01-16T08:00')).status).toBe(201);
    expect((await book(seminar.id, '2030-01-16T18:00', '2030-01-16T19:00')).status).toBe(201);
    expect((await book(lab.id, '2030-01-16T10:00', '2030-01-16T11:00')).status).toBe(201);
  });

  it('applies a building blackout to rooms added to that building later', async () => {
    await post('/api/blackouts', adminCookie, { ...window, building: 'Main Block' }).expect(201);
    const newRoom = await createRoom({ name: 'Brand New', building: 'Main Block' });
    expect((await book(newRoom.id, '2030-01-16T10:00', '2030-01-16T11:00')).body.error.code).toBe(
      'ROOM_BLACKED_OUT',
    );
    expect((await book(annexRoom.id, '2030-01-16T10:00', '2030-01-16T11:00')).status).toBe(201);
  });

  it('is allowed again once the blackout is lifted (cancelled bookings stay cancelled)', async () => {
    const victim = await insertBooking({
      room: seminar._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
    const created = await post('/api/blackouts', adminCookie, { ...window, roomId: seminar.id });
    const id = (created.body.blackout as BlackoutDto).id;

    await request(app).delete(`/api/blackouts/${id}`).set('Cookie', adminCookie).expect(204);
    await request(app).delete(`/api/blackouts/${id}`).set('Cookie', adminCookie).expect(404);
    expect((await book(seminar.id, '2030-01-16T12:00', '2030-01-16T13:00')).status).toBe(201);
    expect((await Booking.findById(victim.id).lean())!.status).toBe('CANCELLED');
  });
});

describe('listing', () => {
  it('shows upcoming blackouts soonest first by default, and all on request', async () => {
    await Blackout.create([
      {
        scope: 'ROOM',
        room: seminar._id,
        building: 'Main Block',
        start: new Date('2030-01-20T00:00Z'),
        end: new Date('2030-01-21T00:00Z'),
        reason: 'Later',
        createdBy: admin._id,
      },
      {
        scope: 'BUILDING',
        room: null,
        building: 'Annex',
        start: new Date('2030-01-17T00:00Z'),
        end: new Date('2030-01-18T00:00Z'),
        reason: 'Sooner',
        createdBy: admin._id,
      },
      {
        scope: 'BUILDING',
        room: null,
        building: 'Annex',
        start: new Date('2030-01-01T00:00Z'),
        end: new Date('2030-01-02T00:00Z'),
        reason: 'Over',
        createdBy: admin._id,
      },
    ]);
    const res = await request(app).get('/api/blackouts').set('Cookie', adminCookie);
    const body = res.body as Paginated<BlackoutDto>;
    expect(body.items.map((b) => b.reason)).toEqual(['Sooner', 'Later']);
    expect(body.items[1]!.room).toEqual({
      id: seminar.id,
      name: 'Seminar 1',
      building: 'Main Block',
    });

    const all = await request(app).get('/api/blackouts?upcoming=false').set('Cookie', adminCookie);
    expect(all.body.meta.total).toBe(3);
  });
});

describe('concurrency', () => {
  it('never leaves an active booking inside a blackout, however requests interleave', async () => {
    // Hold each booking transaction open briefly so the blackout lands mid-flight.
    const create = BookingEvent.create.bind(BookingEvent);
    vi.spyOn(BookingEvent, 'create').mockImplementation((async (...args: unknown[]) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return (create as (...a: unknown[]) => Promise<unknown>)(...args);
    }) as typeof BookingEvent.create);

    const users = await Promise.all(
      Array.from({ length: 8 }, () => createUser({ role: Roles.FACULTY })),
    );
    const bookings = users.map((user, i) =>
      post('/api/bookings', sessionCookieFor(user.id), {
        roomId: seminar.id,
        start: iso(`2030-01-16T${String(8 + i).padStart(2, '0')}:00`),
        end: iso(`2030-01-16T${String(8 + i).padStart(2, '0')}:45`),
        purpose: `Slot ${i}`,
      }),
    );
    const blackout = post('/api/blackouts', adminCookie, { ...window, roomId: seminar.id });
    const [blackoutRes, ...bookingRes] = await Promise.all([blackout, ...bookings]);

    expect(blackoutRes.status).toBe(201);
    for (const res of bookingRes) expect([201, 409]).toContain(res.status);
    const stillActive = await Booking.countDocuments({
      room: seminar._id,
      status: { $in: ['PENDING', 'APPROVED'] },
    });
    expect(stillActive).toBe(0);
    // Every booking that got in first was cancelled by the blackout and its owner told.
    const created = bookingRes.filter((r) => r.status === 201).length;
    expect(blackoutRes.body.cancelled).toBe(created);
    expect(await Notification.countDocuments({ type: 'BOOKING_CANCELLED_BY_BLACKOUT' })).toBe(
      created,
    );
  });
});
