import { Roles } from '@campusspace/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Booking } from '../../src/models/booking.model';
import { BookingEvent } from '../../src/models/bookingEvent.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { createRoom } from '../helpers/rooms';
import { freezeClock, iso } from '../helpers/time';

/**
 * The guarantee the booking transaction exists for: no matter how many requests race for
 * the same slot, exactly one wins.
 */
describe('concurrent booking requests', () => {
  beforeEach(() => {
    // Hold every transaction open for a moment after its conflict check and insert, so the
    // parallel requests are guaranteed to be in flight together. Without the room lock this
    // reliably produces double bookings; with it, exactly one commits.
    const create = BookingEvent.create.bind(BookingEvent);
    vi.spyOn(BookingEvent, 'create').mockImplementation((async (...args: unknown[]) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return (create as (...a: unknown[]) => Promise<unknown>)(...args);
    }) as typeof BookingEvent.create);
  });

  it('lets exactly one of 20 parallel requests for the same slot succeed; the rest get 409', async () => {
    freezeClock();
    const app = createTestApp({ API_RATE_LIMIT_MAX: 1000 });
    const room = await createRoom({ name: 'Contested Room' });
    // Different users, so per-user limits play no part: the room lock alone must decide.
    const cookies = await Promise.all(
      Array.from({ length: 20 }, async () =>
        sessionCookieFor((await createUser({ role: Roles.FACULTY })).id),
      ),
    );

    const responses = await Promise.all(
      cookies.map((cookie, i) =>
        request(app)
          .post('/api/bookings')
          .set('Cookie', cookie)
          .send({
            roomId: room.id,
            // Same slot, or overlapping variations of it.
            start: iso(i % 2 === 0 ? '2030-01-16T10:00' : '2030-01-16T10:30'),
            end: iso(i % 2 === 0 ? '2030-01-16T11:00' : '2030-01-16T11:30'),
            purpose: `Request ${i}`,
          }),
      ),
    );

    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
    for (const res of responses.filter((r) => r.status === 409)) {
      expect(res.body.error.code).toBe('BOOKING_CONFLICT');
    }
    expect(await Booking.countDocuments({ room: room._id })).toBe(1);
  });

  it('holds a student to the daily limit even with parallel requests for different rooms', async () => {
    freezeClock();
    const app = createTestApp();
    const student = await createUser({ role: Roles.STUDENT });
    const cookie = sessionCookieFor(student.id);
    const rooms = await Promise.all([
      createRoom({ name: 'A' }),
      createRoom({ name: 'B' }),
      createRoom({ name: 'C' }),
    ]);

    // Three 1.5 h bookings on the same day in different rooms; the limit is 2 h.
    const responses = await Promise.all(
      rooms.map((room, i) =>
        request(app)
          .post('/api/bookings')
          .set('Cookie', cookie)
          .send({
            roomId: room.id,
            start: iso(`2030-01-16T${10 + i * 2}:00`),
            end: iso(`2030-01-16T${10 + i * 2 + 1}:30`),
            purpose: 'Study',
          }),
      ),
    );

    const statuses = responses.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 403, 403]);
    expect(await Booking.countDocuments({ user: student._id })).toBe(1);
  });
});
