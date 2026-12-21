import { Roles, type RoomScheduleResponse } from '@campusspace/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Blackout } from '../../src/models/blackout.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { insertBooking } from '../helpers/bookings';
import { createRoom } from '../helpers/rooms';
import { campus, freezeClock, iso } from '../helpers/time';

let app: Express;
let owner: Awaited<ReturnType<typeof createUser>>;
let other: Awaited<ReturnType<typeof createUser>>;
let admin: Awaited<ReturnType<typeof createUser>>;
let room: Awaited<ReturnType<typeof createRoom>>;

const WEEK = { from: iso('2030-01-14T00:00'), to: iso('2030-01-21T00:00') };

beforeEach(async () => {
  freezeClock();
  app = createTestApp();
  owner = await createUser({ role: Roles.STUDENT, name: 'Owner' });
  other = await createUser({ role: Roles.STUDENT, name: 'Other' });
  admin = await createUser({ role: Roles.ADMIN });
  room = await createRoom({ name: 'Seminar', building: 'Main Block' });
});

const schedule = (cookie: string, range: Record<string, string> = WEEK, id = room.id) =>
  request(app)
    .get(`/api/rooms/${id}/schedule?${new URLSearchParams(range).toString()}`)
    .set('Cookie', cookie);

describe('GET /api/rooms/:id/schedule', () => {
  beforeEach(async () => {
    await insertBooking({
      room: room._id,
      user: owner._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
      purpose: 'Mine',
    });
    await insertBooking({
      room: room._id,
      user: other._id,
      start: '2030-01-16T12:00',
      end: '2030-01-16T13:00',
      status: 'PENDING',
      purpose: 'Secret',
    });
    // Not shown: inactive status, outside the window, another room.
    await insertBooking({
      room: room._id,
      user: other._id,
      start: '2030-01-16T14:00',
      end: '2030-01-16T15:00',
      status: 'CANCELLED',
    });
    await insertBooking({
      room: room._id,
      user: other._id,
      start: '2030-01-22T10:00',
      end: '2030-01-22T11:00',
    });
    const elsewhere = await createRoom({ name: 'Elsewhere', building: 'Annex' });
    await insertBooking({
      room: elsewhere._id,
      user: other._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
  });

  it("shows busy slots to everyone but other people's details only to admins", async () => {
    const res = await schedule(sessionCookieFor(owner.id));
    expect(res.status).toBe(200);
    const body = res.body as RoomScheduleResponse;
    expect(body.bookings).toHaveLength(2);
    expect(body.bookings[0]).toMatchObject({ status: 'APPROVED', booking: { purpose: 'Mine' } });
    expect(body.bookings[1]).toEqual({
      start: campus('2030-01-16T12:00').toISOString(),
      end: campus('2030-01-16T13:00').toISOString(),
      status: 'PENDING',
      booking: null,
    });
    expect(JSON.stringify(body)).not.toContain('Secret');

    const asAdmin = (await schedule(sessionCookieFor(admin.id))).body as RoomScheduleResponse;
    expect(asAdmin.bookings.map((b) => b.booking?.purpose)).toEqual(['Mine', 'Secret']);
  });

  it('includes room and building blackouts that overlap the window', async () => {
    const blackout = (fields: object) =>
      Blackout.create({ reason: 'Closed', createdBy: admin._id, ...fields });
    await blackout({
      scope: 'ROOM',
      room: room._id,
      building: 'Main Block',
      start: campus('2030-01-17T08:00'),
      end: campus('2030-01-17T12:00'),
    });
    await blackout({
      scope: 'BUILDING',
      room: null,
      building: 'Main Block',
      start: campus('2030-01-20T00:00'),
      end: campus('2030-01-25T00:00'),
    });
    await blackout({
      scope: 'BUILDING',
      room: null,
      building: 'Annex',
      start: campus('2030-01-17T00:00'),
      end: campus('2030-01-18T00:00'),
    });
    await blackout({
      scope: 'ROOM',
      room: room._id,
      building: 'Main Block',
      start: campus('2030-01-21T00:00'),
      end: campus('2030-01-22T00:00'),
    });

    const body = (await schedule(sessionCookieFor(owner.id))).body as RoomScheduleResponse;
    expect(body.blackouts.map((b) => b.scope)).toEqual(['ROOM', 'BUILDING']);
    expect(body.blackouts[0]).toMatchObject({ id: expect.any(String), reason: 'Closed' });
  });

  it('validates the window', async () => {
    const cookie = sessionCookieFor(owner.id);
    expect((await schedule(cookie, {})).status).toBe(400);
    expect((await schedule(cookie, { from: WEEK.to, to: WEEK.from })).status).toBe(400);
    const tooLong = await schedule(cookie, {
      from: iso('2030-01-01T00:00'),
      to: iso('2030-02-13T00:00'),
    });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.details[0]).toMatchObject({
      path: 'to',
      message: 'The range can span at most 42 days',
    });
    expect(
      (await schedule(cookie, { from: iso('2030-01-01T00:00'), to: iso('2030-02-12T00:00') }))
        .status,
    ).toBe(200);
  });

  it('hides inactive rooms from non-admins', async () => {
    const closed = await createRoom({ name: 'Closed', isActive: false });
    expect((await schedule(sessionCookieFor(owner.id), WEEK, closed.id)).status).toBe(404);
    expect((await schedule(sessionCookieFor(admin.id), WEEK, closed.id)).status).toBe(200);
    expect(
      (await schedule(sessionCookieFor(owner.id), WEEK, '665f1c2e8b3e4a0012345678')).status,
    ).toBe(404);
  });
});

describe('GET /api/bookings/mine with a calendar window', () => {
  it('returns my bookings of any status overlapping [from, to)', async () => {
    const b = (start: string, end: string, status?: 'CANCELLED') =>
      insertBooking({ room: room._id, user: owner._id, start, end, status });
    await b('2030-01-13T23:00', '2030-01-14T01:00'); // crosses into the window
    await b('2030-01-16T10:00', '2030-01-16T11:00', 'CANCELLED');
    await b('2030-01-20T23:00', '2030-01-21T00:00'); // ends exactly at `to`
    await b('2030-01-21T00:00', '2030-01-21T01:00'); // starts at `to`: outside
    await b('2030-01-10T10:00', '2030-01-10T11:00'); // before

    const res = await request(app)
      .get(
        `/api/bookings/mine?scope=all&from=${encodeURIComponent(WEEK.from)}&to=${encodeURIComponent(WEEK.to)}`,
      )
      .set('Cookie', sessionCookieFor(owner.id));
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(3);
  });

  it('combines the window with the upcoming scope', async () => {
    await insertBooking({
      room: room._id,
      user: owner._id,
      start: '2030-01-14T10:00',
      end: '2030-01-14T11:00',
    }); // past
    await insertBooking({
      room: room._id,
      user: owner._id,
      start: '2030-01-16T10:00',
      end: '2030-01-16T11:00',
    });
    const res = await request(app)
      .get(
        `/api/bookings/mine?from=${encodeURIComponent(WEEK.from)}&to=${encodeURIComponent(WEEK.to)}`,
      )
      .set('Cookie', sessionCookieFor(owner.id));
    expect(res.body.meta.total).toBe(1);
  });
});
