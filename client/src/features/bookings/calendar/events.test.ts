import type { RoomScheduleResponse } from '@campusspace/shared';
import { describe, expect, it } from 'vitest';
import { makeBooking } from '../../../test/mockApi';
import { myBookingsToEvents, scheduleToEvents, selectionToWhen } from './events';

const TZ = 'Asia/Kolkata';
const mine = makeBooking({ id: 'mine', purpose: 'Study group' });
const theirs = makeBooking({
  id: 'theirs',
  status: 'PENDING',
  purpose: 'Club meeting',
  user: { id: 'u2', name: 'Sam Student', email: 'student2@campus.test' },
});

const schedule: RoomScheduleResponse = {
  bookings: [
    { start: mine.start, end: mine.end, status: 'APPROVED', booking: mine },
    { start: theirs.start, end: theirs.end, status: 'PENDING', booking: theirs },
    {
      start: '2030-01-16T08:30:00.000Z',
      end: '2030-01-16T09:30:00.000Z',
      status: 'APPROVED',
      booking: null,
    },
    {
      start: '2030-01-16T09:30:00.000Z',
      end: '2030-01-16T10:00:00.000Z',
      status: 'PENDING',
      booking: null,
    },
  ],
  blackouts: [
    {
      id: 'b1',
      start: '2030-01-17T02:30:00.000Z',
      end: '2030-01-17T12:30:00.000Z',
      reason: 'Exams',
      scope: 'BUILDING',
    },
  ],
};

describe('scheduleToEvents', () => {
  it('labels bookings by who may see what, and shades blackouts', () => {
    const events = scheduleToEvents(schedule, { id: mine.user.id, isAdmin: false });
    expect(events.map((e) => e.title)).toEqual([
      'Your booking: Study group',
      'Sam Student: Club meeting',
      'Booked',
      'Requested',
      'Unavailable: Exams',
    ]);
    expect(events[0]).toMatchObject({ id: 'mine', classNames: ['cs-event', 'cs-event-approved'] });
    expect(events[1]!.classNames).toContain('cs-event-pending');
    expect(events[2]).toMatchObject({
      classNames: ['cs-event', 'cs-event-busy'],
      extendedProps: { booking: null },
    });
    expect(events[4]).toMatchObject({ display: 'background', classNames: ['cs-blackout'] });
  });
});

describe('myBookingsToEvents', () => {
  it('names the room and status and greys out inactive bookings', () => {
    const [approved, cancelled] = myBookingsToEvents([
      mine,
      { ...mine, id: 'c', status: 'CANCELLED' },
    ]);
    expect(approved!.title).toBe('Seminar Room 101: Study group (Approved)');
    expect(cancelled!.classNames).toContain('cs-event-inactive');
  });
});

describe('selectionToWhen', () => {
  const now = new Date('2030-01-15T03:30:00.000Z'); // 09:00 campus time

  it('turns a same-day selection into campus date and times', () => {
    expect(
      selectionToWhen(
        new Date('2030-01-16T04:30:00.000Z'),
        new Date('2030-01-16T05:45:00.000Z'),
        TZ,
        now,
      ),
    ).toEqual({ date: '2030-01-16', start: '10:00', end: '11:15' });
  });

  it('treats an end at midnight as the same day', () => {
    expect(
      selectionToWhen(
        new Date('2030-01-16T17:30:00.000Z'),
        new Date('2030-01-16T18:30:00.000Z'),
        TZ,
        now,
      ),
    ).toEqual({ date: '2030-01-16', start: '23:00', end: '24:00' });
  });

  it('refuses ranges across campus days or in the past', () => {
    expect(
      selectionToWhen(
        new Date('2030-01-16T17:30:00.000Z'),
        new Date('2030-01-16T19:30:00.000Z'),
        TZ,
        now,
      ),
    ).toBeNull();
    expect(
      selectionToWhen(
        new Date('2030-01-15T02:30:00.000Z'),
        new Date('2030-01-15T03:00:00.000Z'),
        TZ,
        now,
      ),
    ).toBeNull();
  });
});
