import { Roles, type BookingDto, type Paginated } from '@campusspace/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Notification } from '../../src/models/notification.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { insertBooking } from '../helpers/bookings';
import { createRoom } from '../helpers/rooms';
import { freezeClock } from '../helpers/time';

let app: Express;
let student: Awaited<ReturnType<typeof createUser>>;
let studentCookie: string;
let adminCookie: string;
let otherCookie: string;
let lab: Awaited<ReturnType<typeof createRoom>>;

beforeEach(async () => {
  freezeClock(); // Tue 15 Jan 2030, 09:00 campus time
  app = createTestApp();
  student = await createUser({ role: Roles.STUDENT, name: 'Sara Student' });
  studentCookie = sessionCookieFor(student.id);
  adminCookie = sessionCookieFor((await createUser({ role: Roles.ADMIN, name: 'Asha Admin' })).id);
  otherCookie = sessionCookieFor((await createUser({ role: Roles.STUDENT })).id);
  lab = await createRoom({ name: 'Chem Lab', type: 'LAB' });
});

const pending = (start = '2030-01-16T10:00', end = '2030-01-16T11:00') =>
  insertBooking({ room: lab._id, user: student._id, start, end, status: 'PENDING' });

const post = (path: string, cookie: string, body: object = {}) =>
  request(app).post(path).set('Cookie', cookie).send(body);
const get = (path: string, cookie: string) => request(app).get(path).set('Cookie', cookie);
const days = (body: Paginated<BookingDto>) => body.items.map((b) => b.start.slice(0, 10));

describe('approval flow', () => {
  it('approves a pending booking, records the event and notifies the owner', async () => {
    const booking = await pending();
    const res = await post(`/api/bookings/${booking.id}/approve`, adminCookie, {
      reason: 'Bring goggles',
    });
    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({ status: 'APPROVED', statusReason: 'Bring goggles' });

    const detail = await get(`/api/bookings/${booking.id}`, studentCookie);
    expect(detail.body.events).toEqual([
      {
        id: expect.any(String),
        actor: { id: expect.any(String), name: 'Asha Admin' },
        from: 'PENDING',
        to: 'APPROVED',
        reason: 'Bring goggles',
        at: expect.any(String),
      },
    ]);

    const notes = await Notification.find({ user: student._id }).lean();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ type: 'BOOKING_APPROVED', readAt: null });
    expect(notes[0]!.message).toBe(
      'Your booking for Chem Lab on Wed 16 Jan 2030, 10:00–11:00 was approved. Note: Bring goggles',
    );
  });

  it('rejects with a required reason and notifies the owner', async () => {
    const booking = await pending();
    const missing = await post(`/api/bookings/${booking.id}/reject`, adminCookie, {});
    expect(missing.status).toBe(400);
    expect(missing.body.error.details[0].path).toBe('reason');

    const res = await post(`/api/bookings/${booking.id}/reject`, adminCookie, {
      reason: 'Lab under maintenance',
    });
    expect(res.body.booking).toMatchObject({
      status: 'REJECTED',
      statusReason: 'Lab under maintenance',
    });
    const note = await Notification.findOne({ user: student._id }).lean();
    expect(note).toMatchObject({ type: 'BOOKING_REJECTED' });
    expect(note!.message).toMatch(/was rejected\. Reason: Lab under maintenance$/);
  });

  it('frees the slot after a rejection', async () => {
    const booking = await pending();
    await post(`/api/bookings/${booking.id}/reject`, adminCookie, { reason: 'Not this week' });
    const res = await post('/api/bookings', adminCookie, {
      roomId: lab.id,
      start: booking.start.toISOString(),
      end: booking.end.toISOString(),
      purpose: 'Staff training',
    });
    expect(res.status).toBe(201);
  });

  it('only lets admins approve or reject', async () => {
    const booking = await pending();
    expect((await post(`/api/bookings/${booking.id}/approve`, studentCookie)).status).toBe(403);
    expect(
      (await post(`/api/bookings/${booking.id}/reject`, studentCookie, { reason: 'nope' })).status,
    ).toBe(403);
  });

  it('returns 404 for an unknown booking', async () => {
    const res = await post('/api/bookings/665f1c2e8b3e4a0012345678/approve', adminCookie);
    expect(res.status).toBe(404);
  });
});

describe('invalid transitions return 409', () => {
  it.each([
    ['approve', 'APPROVED'],
    ['approve', 'REJECTED'],
    ['approve', 'CANCELLED'],
    ['reject', 'APPROVED'],
    ['reject', 'CANCELLED'],
  ] as const)('%s on a %s booking', async (action, status) => {
    const booking = await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
      status,
    });
    const res = await post(`/api/bookings/${booking.id}/${action}`, adminCookie, {
      reason: 'Some reason',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it.each(['REJECTED', 'CANCELLED'] as const)('cancel on a %s booking', async (status) => {
    const booking = await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
      status,
    });
    const res = await post(`/api/bookings/${booking.id}/cancel`, studentCookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('a second concurrent approval of the same booking', async () => {
    const booking = await pending();
    const [a, b] = await Promise.all([
      post(`/api/bookings/${booking.id}/approve`, adminCookie),
      post(`/api/bookings/${booking.id}/reject`, adminCookie, { reason: 'Clash' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await Notification.countDocuments()).toBe(1);
  });
});

describe('cancellation', () => {
  it('lets the owner cancel a pending or approved future booking', async () => {
    const p = await pending();
    const a = await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-17T10:00',
      end: '2030-01-17T11:00',
    });

    const res = await post(`/api/bookings/${p.id}/cancel`, studentCookie, {
      reason: 'Plans changed',
    });
    expect(res.body.booking).toMatchObject({ status: 'CANCELLED', statusReason: 'Plans changed' });
    expect((await post(`/api/bookings/${a.id}/cancel`, studentCookie)).body.booking.status).toBe(
      'CANCELLED',
    );

    const detail = await get(`/api/bookings/${p.id}`, studentCookie);
    expect(detail.body.events[0]).toMatchObject({
      from: 'PENDING',
      to: 'CANCELLED',
      reason: 'Plans changed',
    });
    expect(await Notification.countDocuments()).toBe(0); // owners do not notify themselves
  });

  it('refuses to cancel a booking that has started or ended', async () => {
    const started = await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-15T08:45',
      end: '2030-01-15T10:00',
    });
    const res = await post(`/api/bookings/${started.id}/cancel`, studentCookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BOOKING_ALREADY_STARTED');
  });

  it('hides other users’ bookings from non-admins (404)', async () => {
    const booking = await pending();
    expect((await post(`/api/bookings/${booking.id}/cancel`, otherCookie)).status).toBe(404);
  });

  it('lets an admin cancel someone else’s booking with a reason, and notifies the owner', async () => {
    const booking = await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-17T10:00',
      end: '2030-01-17T11:00',
    });
    const noReason = await post(`/api/bookings/${booking.id}/cancel`, adminCookie);
    expect(noReason.status).toBe(400);
    expect(noReason.body.error.details[0].path).toBe('reason');

    const res = await post(`/api/bookings/${booking.id}/cancel`, adminCookie, {
      reason: 'Exam scheduled',
    });
    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({ status: 'CANCELLED', statusReason: 'Exam scheduled' });

    const note = await Notification.findOne({ user: student._id }).lean();
    expect(note).toMatchObject({ type: 'BOOKING_CANCELLED' });
    expect(note!.message).toBe(
      'Your booking for Chem Lab on Thu 17 Jan 2030, 10:00–11:00 was cancelled by an administrator. Reason: Exam scheduled',
    );
    const detail = await get(`/api/bookings/${booking.id}`, studentCookie);
    expect(detail.body.events[0]).toMatchObject({ actor: { name: 'Asha Admin' }, to: 'CANCELLED' });
  });

  it('lets an admin cancel their own booking without a reason or notification', async () => {
    const admin = await createUser({ role: Roles.ADMIN });
    const own = await insertBooking({
      room: lab._id,
      user: admin._id,
      start: '2030-01-17T10:00',
      end: '2030-01-17T11:00',
    });
    const res = await post(`/api/bookings/${own.id}/cancel`, sessionCookieFor(admin.id));
    expect(res.status).toBe(200);
    expect(await Notification.countDocuments()).toBe(0);
  });
});

describe('reading bookings', () => {
  it('shows the detail to the owner and admins only', async () => {
    const booking = await pending();
    expect((await get(`/api/bookings/${booking.id}`, studentCookie)).status).toBe(200);
    expect((await get(`/api/bookings/${booking.id}`, adminCookie)).status).toBe(200);
    expect((await get(`/api/bookings/${booking.id}`, otherCookie)).status).toBe(404);
  });

  it('lists my upcoming bookings soonest first and past bookings latest first', async () => {
    await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-18T10:00',
      end: '2030-01-18T11:00',
    });
    await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
      status: 'CANCELLED',
    });
    await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-10T10:00',
      end: '2030-01-10T11:00',
    });
    await insertBooking({
      room: lab._id,
      user: student._id,
      start: '2030-01-12T10:00',
      end: '2030-01-12T11:00',
    });
    await insertBooking({
      room: lab._id,
      user: (await createUser())._id,
      start: '2030-01-19T10:00',
      end: '2030-01-19T11:00',
    });

    const upcoming = await get('/api/bookings/mine', studentCookie);
    expect(days(upcoming.body)).toEqual(['2030-01-16', '2030-01-18']);
    expect(upcoming.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });

    const past = await get('/api/bookings/mine?scope=past', studentCookie);
    expect(days(past.body)).toEqual(['2030-01-12', '2030-01-10']);

    const cancelled = await get('/api/bookings/mine?scope=all&status=CANCELLED', studentCookie);
    expect(cancelled.body.meta.total).toBe(1);
  });

  it('gives admins a filterable list of everyone’s bookings', async () => {
    const other = await createUser();
    const room = await createRoom({ name: 'Seminar 1' });
    await pending();
    await insertBooking({
      room: room._id,
      user: other._id,
      start: '2030-01-17T10:00',
      end: '2030-01-17T11:00',
    });

    expect((await get('/api/bookings', studentCookie)).status).toBe(403);
    expect((await get('/api/bookings', adminCookie)).body.meta.total).toBe(2);
    const queue = await get('/api/bookings?status=PENDING', adminCookie);
    expect(queue.body.items).toHaveLength(1);
    expect(queue.body.items[0].room.name).toBe('Chem Lab');
    expect((await get(`/api/bookings?roomId=${room.id}`, adminCookie)).body.meta.total).toBe(1);
    expect((await get(`/api/bookings?userId=${other.id}`, adminCookie)).body.meta.total).toBe(1);

    const from = encodeURIComponent('2030-01-17T00:00:00+05:30');
    expect((await get(`/api/bookings?from=${from}`, adminCookie)).body.meta.total).toBe(1);
    const bad = await get(`/api/bookings?from=${from}&to=${from}`, adminCookie);
    expect(bad.status).toBe(400);
  });

  it('describes the caller’s booking policy', async () => {
    const res = await get('/api/bookings/policy', studentCookie);
    expect(res.body).toEqual({
      timezone: 'Asia/Kolkata',
      slotMinutes: 15,
      maxDurationMinutes: 240,
      role: 'STUDENT',
      maxHoursPerDay: 2,
      maxAdvanceDays: 14,
      approvalRequiredFor: ['LAB'],
    });
    expect((await get('/api/bookings/policy', adminCookie)).body).toMatchObject({
      maxHoursPerDay: null,
      approvalRequiredFor: [],
    });
  });
});
