import { BOOKING_STATUSES, type BookingStatus } from '@campusspace/shared';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/env';
import { AppError } from '../../src/errors/AppError';
import {
  assertValidTiming,
  assertWithinAdvanceWindow,
  assertWithinDailyLimit,
  campusDaysTouched,
  initialStatus,
  rolePolicy,
} from '../../src/policies/bookingPolicy';
import {
  assertNotStarted,
  assertTransition,
  canTransition,
} from '../../src/policies/bookingStateMachine';
import { campus, CAMPUS_TZ } from '../helpers/time';

const now = campus('2030-01-15T09:00');
const student = rolePolicy('STUDENT', config);
const faculty = rolePolicy('FACULTY', config);
const admin = rolePolicy('ADMIN', config);

function caught(fn: () => void): AppError {
  try {
    fn();
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('Expected an AppError');
}

const range = (from: string, to: string) => ({ start: campus(from), end: campus(to) });

describe('role policies', () => {
  it('give students limits and lab approval, faculty larger limits, admins none', () => {
    expect(student).toEqual({
      maxHoursPerDay: 2,
      maxAdvanceDays: 14,
      approvalRequiredFor: ['LAB'],
    });
    expect(faculty).toEqual({ maxHoursPerDay: 8, maxAdvanceDays: 60, approvalRequiredFor: [] });
    expect(admin).toEqual({ maxHoursPerDay: null, maxAdvanceDays: null, approvalRequiredFor: [] });
  });

  it.each([
    ['STUDENT', 'LAB', 'PENDING'],
    ['STUDENT', 'ROOM', 'APPROVED'],
    ['FACULTY', 'LAB', 'APPROVED'],
    ['ADMIN', 'LAB', 'APPROVED'],
  ] as const)('%s booking a %s starts as %s', (role, roomType, status) => {
    expect(initialStatus(rolePolicy(role, config), roomType)).toBe(status);
  });
});

describe('assertValidTiming', () => {
  const cfg = { MAX_BOOKING_DURATION_MINUTES: 240 };

  it('accepts a future slot-aligned booking within the maximum duration', () => {
    expect(() =>
      assertValidTiming(range('2030-01-16T10:00', '2030-01-16T14:00'), now, cfg),
    ).not.toThrow();
  });

  it.each([
    ['start off the 15-minute grid', '2030-01-16T10:05', '2030-01-16T11:00', 'start'],
    ['end off the 15-minute grid', '2030-01-16T10:00', '2030-01-16T10:50', 'end'],
    ['start in the past', '2030-01-14T10:00', '2030-01-14T11:00', 'start'],
    ['start exactly now', '2030-01-15T09:00', '2030-01-15T10:00', 'start'],
    ['end equal to start', '2030-01-16T10:00', '2030-01-16T10:00', 'end'],
    ['end before start', '2030-01-16T10:00', '2030-01-16T09:00', 'end'],
    ['longer than the maximum', '2030-01-16T10:00', '2030-01-16T14:15', 'end'],
  ])('rejects %s on the %4$s field', (_label, from, to, field) => {
    const err = caught(() => assertValidTiming(range(from, to), now, cfg));
    expect(err.statusCode).toBe(400);
    expect(err.details?.map((d) => d.path)).toContain(field);
  });

  it('rejects seconds even on an otherwise aligned minute', () => {
    const start = new Date(campus('2030-01-16T10:00').getTime() + 1000);
    const err = caught(() =>
      assertValidTiming({ start, end: campus('2030-01-16T11:00') }, now, cfg),
    );
    expect(err.details?.[0]?.path).toBe('start');
  });
});

describe('assertWithinAdvanceWindow', () => {
  it('lets a student book up to 14 days ahead, not beyond', () => {
    expect(() => assertWithinAdvanceWindow(campus('2030-01-29T09:00'), now, student)).not.toThrow();
    const err = caught(() => assertWithinAdvanceWindow(campus('2030-01-29T09:15'), now, student));
    expect(err).toMatchObject({ statusCode: 403, code: 'ADVANCE_LIMIT_EXCEEDED' });
  });

  it('gives faculty a longer window and admins no window', () => {
    expect(() => assertWithinAdvanceWindow(campus('2030-03-01T09:00'), now, faculty)).not.toThrow();
    expect(() => assertWithinAdvanceWindow(campus('2031-01-01T09:00'), now, admin)).not.toThrow();
  });
});

describe('campusDaysTouched', () => {
  it('uses campus-local midnights, not UTC', () => {
    // 23:00–01:00 campus time spans two campus days (it is 17:30–19:30 UTC, one UTC day).
    const days = campusDaysTouched(range('2030-01-16T23:00', '2030-01-17T01:00'), CAMPUS_TZ);
    expect(days).toEqual([
      range('2030-01-16T00:00', '2030-01-17T00:00'),
      range('2030-01-17T00:00', '2030-01-18T00:00'),
    ]);
  });

  it('does not count a day the booking merely touches at midnight', () => {
    expect(
      campusDaysTouched(range('2030-01-16T22:00', '2030-01-17T00:00'), CAMPUS_TZ),
    ).toHaveLength(1);
  });
});

describe('assertWithinDailyLimit (student: 2 h/day)', () => {
  const check = (candidate: [string, string], existing: [string, string][]) => () =>
    assertWithinDailyLimit(
      range(...candidate),
      existing.map((e) => range(...e)),
      student,
      CAMPUS_TZ,
    );

  it('allows exactly the limit', () => {
    expect(
      check(['2030-01-16T10:00', '2030-01-16T11:00'], [['2030-01-16T14:00', '2030-01-16T15:00']]),
    ).not.toThrow();
  });

  it('rejects going over the limit on the same campus day', () => {
    const err = caught(
      check(['2030-01-16T10:00', '2030-01-16T11:15'], [['2030-01-16T14:00', '2030-01-16T15:00']]),
    );
    expect(err).toMatchObject({ statusCode: 403, code: 'DAILY_LIMIT_EXCEEDED' });
    expect(err.message).toMatch(/16 Jan 2030/);
  });

  it('counts bookings on other days separately', () => {
    expect(
      check(['2030-01-16T10:00', '2030-01-16T12:00'], [['2030-01-17T10:00', '2030-01-17T12:00']]),
    ).not.toThrow();
  });

  it('splits a booking that crosses campus midnight between the two days', () => {
    // 1.5 h already on the 17th; a 23:00–01:00 booking adds 1 h to the 17th → 2.5 h.
    expect(
      check(['2030-01-16T23:00', '2030-01-17T01:00'], [['2030-01-17T10:00', '2030-01-17T11:30']]),
    ).toThrow();
    // …but only 0.5 h already on the 17th is fine (1.5 h total).
    expect(
      check(['2030-01-16T23:00', '2030-01-17T01:00'], [['2030-01-17T10:00', '2030-01-17T10:30']]),
    ).not.toThrow();
  });

  it('does not apply to admins', () => {
    expect(() =>
      assertWithinDailyLimit(
        range('2030-01-16T08:00', '2030-01-16T12:00'),
        [range('2030-01-16T13:00', '2030-01-16T18:00')],
        admin,
        CAMPUS_TZ,
      ),
    ).not.toThrow();
  });
});

describe('booking state machine', () => {
  const allowed: [BookingStatus, BookingStatus][] = [
    ['PENDING', 'APPROVED'],
    ['PENDING', 'REJECTED'],
    ['PENDING', 'CANCELLED'],
    ['APPROVED', 'CANCELLED'],
  ];

  it('allows exactly the documented transitions', () => {
    for (const from of BOOKING_STATUSES) {
      for (const to of BOOKING_STATUSES) {
        const expected = allowed.some(([f, t]) => f === from && t === to);
        expect(canTransition(from, to), `${from} → ${to}`).toBe(expected);
      }
    }
  });

  it('reports an invalid transition as 409 INVALID_STATUS_TRANSITION', () => {
    const err = caught(() => assertTransition('APPROVED', 'REJECTED'));
    expect(err).toMatchObject({ statusCode: 409, code: 'INVALID_STATUS_TRANSITION' });
    expect(err.message).toBe('An approved booking cannot be rejected');
    expect(caught(() => assertTransition('CANCELLED', 'APPROVED')).message).toBe(
      'A cancelled booking cannot be approved',
    );
  });

  it('refuses changes once a booking has started', () => {
    expect(() => assertNotStarted({ start: campus('2030-01-15T09:15') }, now)).not.toThrow();
    const err = caught(() => assertNotStarted({ start: campus('2030-01-15T09:00') }, now));
    expect(err).toMatchObject({ statusCode: 409, code: 'BOOKING_ALREADY_STARTED' });
  });
});
