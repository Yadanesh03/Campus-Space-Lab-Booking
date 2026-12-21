import { Roles } from '@campusspace/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Booking } from '../../src/models/booking.model';
import { BookingEvent } from '../../src/models/bookingEvent.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { insertBooking } from '../helpers/bookings';
import { createRoom } from '../helpers/rooms';
import { freezeClock, iso } from '../helpers/time';

let app: Express;
let student: Awaited<ReturnType<typeof createUser>>;
let studentCookie: string;
let roomId: string;
let labId: string;

beforeEach(async () => {
  freezeClock(); // Tue 15 Jan 2030, 09:00 campus time
  app = createTestApp();
  student = await createUser({ role: Roles.STUDENT });
  studentCookie = sessionCookieFor(student.id);
  roomId = (await createRoom({ name: 'Seminar 1' })).id;
  labId = (await createRoom({ name: 'Chem Lab', type: 'LAB' })).id;
});

function book(cookie: string, body: Record<string, unknown>) {
  return request(app).post('/api/bookings').set('Cookie', cookie).send(body);
}

const slot = (from: string, to: string, room = () => roomId) => ({
  roomId: room(),
  start: iso(from),
  end: iso(to),
  purpose: 'Group study',
});

describe('POST /api/bookings: basics', () => {
  it('creates an auto-approved room booking with populated room/user and an audit event', async () => {
    const res = await book(studentCookie, slot('2030-01-16T10:00', '2030-01-16T11:00'));
    expect(res.status).toBe(201);
    expect(res.body.booking).toEqual({
      id: expect.any(String),
      room: { id: roomId, name: 'Seminar 1', building: 'Main Block', type: 'ROOM' },
      user: { id: student.id, name: student.name, email: student.email },
      start: '2030-01-16T04:30:00.000Z', // stored in UTC
      end: '2030-01-16T05:30:00.000Z',
      purpose: 'Group study',
      status: 'APPROVED',
      statusReason: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    const events = await BookingEvent.find({ booking: res.body.booking.id }).lean();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ from: null, to: 'APPROVED', reason: null });
    expect(events[0]!.actor?.toString()).toBe(student.id);
  });

  it('accepts any ISO offset and normalises to UTC', async () => {
    const res = await book(studentCookie, {
      ...slot('2030-01-16T10:00', '2030-01-16T11:00'),
      start: '2030-01-16T10:00:00+05:30',
      end: '2030-01-16T05:30:00Z',
    });
    expect(res.status).toBe(201);
    expect(res.body.booking.start).toBe('2030-01-16T04:30:00.000Z');
  });

  it('requires a session', async () => {
    await request(app)
      .post('/api/bookings')
      .send(slot('2030-01-16T10:00', '2030-01-16T11:00'))
      .expect(401);
  });

  it('validates the body', async () => {
    const res = await book(studentCookie, {
      roomId: 'nope',
      start: '2030-01-16 10:00',
      end: 5,
      purpose: 'x',
    });
    expect(res.status).toBe(400);
    const paths = (res.body.error.details as { path: string }[]).map((d) => d.path).sort();
    expect(paths).toEqual(['end', 'purpose', 'roomId', 'start']);
  });

  it('returns 404 for an unknown room and 409 ROOM_INACTIVE for a deactivated one', async () => {
    const missing = await book(studentCookie, {
      ...slot('2030-01-16T10:00', '2030-01-16T11:00'),
      roomId: '665f1c2e8b3e4a0012345678',
    });
    expect(missing.status).toBe(404);

    const closed = await createRoom({ name: 'Closed', isActive: false });
    const res = await book(
      studentCookie,
      slot('2030-01-16T10:00', '2030-01-16T11:00', () => closed.id),
    );
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ROOM_INACTIVE');
    expect(await Booking.countDocuments()).toBe(0);
  });
});

describe('overlap rules', () => {
  beforeEach(async () => {
    // Existing approved booking: 10:00–11:00 on the 16th.
    await insertBooking({
      room: roomId,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
  });

  it.each([
    ['identical range', '2030-01-16T10:00', '2030-01-16T11:00'],
    ['overlapping the start', '2030-01-16T09:30', '2030-01-16T10:15'],
    ['overlapping the end', '2030-01-16T10:45', '2030-01-16T11:30'],
    ['inside the existing booking', '2030-01-16T10:15', '2030-01-16T10:45'],
    ['containing the existing booking', '2030-01-16T09:45', '2030-01-16T11:15'],
  ])('rejects a booking %s with 409 BOOKING_CONFLICT', async (_label, from, to) => {
    const other = sessionCookieFor((await createUser()).id);
    const res = await book(other, slot(from, to));
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'BOOKING_CONFLICT',
      message: 'This room is already booked for part of that time',
    });
  });

  it.each([
    ['ending exactly when it starts', '2030-01-16T09:00', '2030-01-16T10:00'],
    ['starting exactly when it ends', '2030-01-16T11:00', '2030-01-16T12:00'],
  ])('allows a touching booking %s', async (_label, from, to) => {
    const other = sessionCookieFor((await createUser()).id);
    expect((await book(other, slot(from, to))).status).toBe(201);
  });

  it('ignores bookings in other rooms', async () => {
    const other = await createRoom({ name: 'Seminar 2' });
    const res = await book(
      studentCookie,
      slot('2030-01-16T10:00', '2030-01-16T11:00', () => other.id),
    );
    expect(res.status).toBe(201);
  });

  it('lets a PENDING booking hold the slot, but not REJECTED or CANCELLED ones', async () => {
    const owner = await createUser();
    await insertBooking({
      room: labId,
      user: owner._id,
      start: '2030-01-17T10:00',
      end: '2030-01-17T11:00',
      status: 'PENDING',
    });
    await insertBooking({
      room: labId,
      user: owner._id,
      start: '2030-01-17T12:00',
      end: '2030-01-17T13:00',
      status: 'REJECTED',
    });
    await insertBooking({
      room: labId,
      user: owner._id,
      start: '2030-01-17T14:00',
      end: '2030-01-17T15:00',
      status: 'CANCELLED',
    });
    const faculty = sessionCookieFor((await createUser({ role: Roles.FACULTY })).id);

    expect(
      (
        await book(
          faculty,
          slot('2030-01-17T10:00', '2030-01-17T11:00', () => labId),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await book(
          faculty,
          slot('2030-01-17T12:00', '2030-01-17T13:00', () => labId),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await book(
          faculty,
          slot('2030-01-17T14:00', '2030-01-17T15:00', () => labId),
        )
      ).status,
    ).toBe(201);
  });
});

describe('role policies through the API', () => {
  it('puts a student LAB booking in PENDING; faculty and admin labs are auto-approved', async () => {
    const studentLab = await book(
      studentCookie,
      slot('2030-01-16T10:00', '2030-01-16T11:00', () => labId),
    );
    expect(studentLab.body.booking.status).toBe('PENDING');

    const faculty = sessionCookieFor((await createUser({ role: Roles.FACULTY })).id);
    const facultyLab = await book(
      faculty,
      slot('2030-01-16T12:00', '2030-01-16T13:00', () => labId),
    );
    expect(facultyLab.body.booking.status).toBe('APPROVED');

    const admin = sessionCookieFor((await createUser({ role: Roles.ADMIN })).id);
    const adminLab = await book(
      admin,
      slot('2030-01-16T14:00', '2030-01-16T15:00', () => labId),
    );
    expect(adminLab.body.booking.status).toBe('APPROVED');
  });

  it('rejects bad timing with field errors', async () => {
    const res = await book(studentCookie, slot('2030-01-16T10:10', '2030-01-16T09:00'));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('The booking times are not valid');
    expect((res.body.error.details as { path: string }[]).map((d) => d.path)).toEqual([
      'start',
      'end',
    ]);
  });

  it('rejects a start in the past', async () => {
    const res = await book(studentCookie, slot('2030-01-15T08:00', '2030-01-15T08:30'));
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({
      path: 'start',
      message: 'Start time must be in the future',
    });
  });

  it('rejects a booking longer than the maximum duration (4 h)', async () => {
    const res = await book(studentCookie, slot('2030-01-16T08:00', '2030-01-16T12:15'));
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('end');
  });

  it('enforces the student advance window (14 days) but not for faculty', async () => {
    const tooFar = slot('2030-01-30T10:00', '2030-01-30T11:00');
    const res = await book(studentCookie, tooFar);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ADVANCE_LIMIT_EXCEEDED');

    const faculty = sessionCookieFor((await createUser({ role: Roles.FACULTY })).id);
    expect((await book(faculty, tooFar)).status).toBe(201);
  });

  it('enforces the student daily limit (2 h) across rooms, counting pending but not cancelled', async () => {
    await insertBooking({
      room: labId,
      user: student._id,
      start: '2030-01-16T08:00',
      end: '2030-01-16T09:00',
      status: 'PENDING',
    });
    await insertBooking({
      room: labId,
      user: student._id,
      start: '2030-01-16T12:00',
      end: '2030-01-16T15:00',
      status: 'CANCELLED',
    });

    expect((await book(studentCookie, slot('2030-01-16T10:00', '2030-01-16T11:00'))).status).toBe(
      201,
    );
    const over = await book(studentCookie, slot('2030-01-16T16:00', '2030-01-16T16:15'));
    expect(over.status).toBe(403);
    expect(over.body.error.code).toBe('DAILY_LIMIT_EXCEEDED');

    // A different campus day is a fresh allowance.
    expect((await book(studentCookie, slot('2030-01-17T10:00', '2030-01-17T12:00'))).status).toBe(
      201,
    );
  });

  it('gives faculty a larger daily limit (8 h)', async () => {
    const faculty = await createUser({ role: Roles.FACULTY });
    const cookie = sessionCookieFor(faculty.id);
    expect((await book(cookie, slot('2030-01-16T08:00', '2030-01-16T12:00'))).status).toBe(201);
    expect((await book(cookie, slot('2030-01-16T13:00', '2030-01-16T17:00'))).status).toBe(201);
    const over = await book(cookie, slot('2030-01-16T18:00', '2030-01-16T18:15'));
    expect(over.body.error.code).toBe('DAILY_LIMIT_EXCEEDED');
  });

  it('leaves nothing behind when a rule fails inside the transaction', async () => {
    await insertBooking({
      room: roomId,
      user: student._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
    await book(
      sessionCookieFor((await createUser()).id),
      slot('2030-01-16T10:00', '2030-01-16T11:00'),
    );
    expect(await Booking.countDocuments()).toBe(1);
    expect(await BookingEvent.countDocuments()).toBe(0);
  });
});
