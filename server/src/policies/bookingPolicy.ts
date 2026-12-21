import {
  BOOKING_SLOT_MINUTES,
  BookingStatuses,
  ErrorCodes,
  Roles,
  RoomTypes,
  type BookingStatus,
  type FieldError,
  type Role,
  type RoomType,
  type UserDto,
} from '@campusspace/shared';
import { DateTime } from 'luxon';
import type { Config } from '../config/env';
import { ForbiddenError, ValidationError } from '../errors/AppError';

type PolicyConfig = Pick<
  Config,
  | 'CAMPUS_TIMEZONE'
  | 'MAX_BOOKING_DURATION_MINUTES'
  | 'STUDENT_MAX_HOURS_PER_DAY'
  | 'STUDENT_MAX_ADVANCE_DAYS'
  | 'FACULTY_MAX_HOURS_PER_DAY'
  | 'FACULTY_MAX_ADVANCE_DAYS'
>;

export interface RolePolicy {
  /** Null: unlimited. */
  maxHoursPerDay: number | null;
  maxAdvanceDays: number | null;
  approvalRequiredFor: readonly RoomType[];
}

/**
 * Role rules in one place:
 * - STUDENT: daily-hours and advance-window limits; LAB bookings need admin approval.
 * - FACULTY: larger limits, always auto-approved.
 * - ADMIN: no daily or advance limits, auto-approved.
 * Every role is bound by slot granularity and the maximum duration.
 */
export function rolePolicy(role: Role, cfg: PolicyConfig): RolePolicy {
  switch (role) {
    case Roles.STUDENT:
      return {
        maxHoursPerDay: cfg.STUDENT_MAX_HOURS_PER_DAY,
        maxAdvanceDays: cfg.STUDENT_MAX_ADVANCE_DAYS,
        approvalRequiredFor: [RoomTypes.LAB],
      };
    case Roles.FACULTY:
      return {
        maxHoursPerDay: cfg.FACULTY_MAX_HOURS_PER_DAY,
        maxAdvanceDays: cfg.FACULTY_MAX_ADVANCE_DAYS,
        approvalRequiredFor: [],
      };
    case Roles.ADMIN:
      return { maxHoursPerDay: null, maxAdvanceDays: null, approvalRequiredFor: [] };
  }
}

export function initialStatus(policy: RolePolicy, roomType: RoomType): BookingStatus {
  return policy.approvalRequiredFor.includes(roomType)
    ? BookingStatuses.PENDING
    : BookingStatuses.APPROVED;
}

function isOnSlotBoundary(date: Date): boolean {
  return date.getTime() % (BOOKING_SLOT_MINUTES * 60_000) === 0;
}

/**
 * Shape-of-time rules (400, on the offending field): 15-minute boundaries, a future
 * start, end after start, and (when given) a maximum duration. Shared by bookings and
 * blackouts so the two always line up on the same grid.
 */
export function assertValidTimeRange(
  { start, end }: { start: Date; end: Date },
  now: Date,
  { maxDurationMinutes, subject }: { maxDurationMinutes: number | null; subject: string },
): void {
  const errors: FieldError[] = [];
  const slot = `Must be on a ${BOOKING_SLOT_MINUTES}-minute boundary (e.g. 09:00, 09:15)`;

  if (!isOnSlotBoundary(start)) errors.push({ path: 'start', message: slot, location: 'body' });
  else if (start.getTime() <= now.getTime()) {
    errors.push({ path: 'start', message: 'Start time must be in the future', location: 'body' });
  }

  if (!isOnSlotBoundary(end)) errors.push({ path: 'end', message: slot, location: 'body' });
  else if (end.getTime() <= start.getTime()) {
    errors.push({
      path: 'end',
      message: 'End time must be after the start time',
      location: 'body',
    });
  } else if (
    maxDurationMinutes !== null &&
    end.getTime() - start.getTime() > maxDurationMinutes * 60_000
  ) {
    errors.push({
      path: 'end',
      message: `A ${subject} can last at most ${maxDurationMinutes / 60} hours`,
      location: 'body',
    });
  }

  if (errors.length > 0) throw new ValidationError(`The ${subject} times are not valid`, errors);
}

export function assertValidTiming(
  range: { start: Date; end: Date },
  now: Date,
  cfg: Pick<PolicyConfig, 'MAX_BOOKING_DURATION_MINUTES'>,
): void {
  assertValidTimeRange(range, now, {
    maxDurationMinutes: cfg.MAX_BOOKING_DURATION_MINUTES,
    subject: 'booking',
  });
}

/** 403 ADVANCE_LIMIT_EXCEEDED when the start is beyond the role's booking window. */
export function assertWithinAdvanceWindow(start: Date, now: Date, policy: RolePolicy): void {
  if (policy.maxAdvanceDays === null) return;
  const limit = now.getTime() + policy.maxAdvanceDays * 24 * 60 * 60_000;
  if (start.getTime() > limit) {
    throw new ForbiddenError(
      `You can book at most ${policy.maxAdvanceDays} days in advance`,
      ErrorCodes.ADVANCE_LIMIT_EXCEEDED,
    );
  }
}

interface Interval {
  start: Date;
  end: Date;
}

/** The campus-local calendar days an interval touches, as [dayStart, dayEnd) in UTC. */
export function campusDaysTouched({ start, end }: Interval, timezone: string): Interval[] {
  const days: Interval[] = [];
  let day = DateTime.fromJSDate(start, { zone: timezone }).startOf('day');
  while (day.toMillis() < end.getTime()) {
    const next = day.plus({ days: 1 });
    days.push({ start: day.toJSDate(), end: next.toJSDate() });
    day = next;
  }
  return days;
}

function overlapMs(a: Interval, b: Interval): number {
  return Math.max(
    0,
    Math.min(a.end.getTime(), b.end.getTime()) - Math.max(a.start.getTime(), b.start.getTime()),
  );
}

/**
 * 403 DAILY_LIMIT_EXCEEDED if, on any campus-local day the new booking touches, the
 * user's active bookings plus the new one exceed the role's daily hours. A booking that
 * crosses midnight counts towards each day for the part that falls on it.
 */
export function assertWithinDailyLimit(
  candidate: Interval,
  existing: readonly Interval[],
  policy: RolePolicy,
  timezone: string,
): void {
  if (policy.maxHoursPerDay === null) return;
  const limitMs = policy.maxHoursPerDay * 60 * 60_000;

  for (const day of campusDaysTouched(candidate, timezone)) {
    const used = existing.reduce((sum, booking) => sum + overlapMs(booking, day), 0);
    if (used + overlapMs(candidate, day) > limitMs) {
      const usedHours = Math.round((used / 3_600_000) * 100) / 100;
      const label = DateTime.fromJSDate(day.start, { zone: timezone }).toFormat('d LLL yyyy');
      throw new ForbiddenError(
        `This would exceed your limit of ${policy.maxHoursPerDay} booked hours on ${label} ` +
          `(already booked: ${usedHours} h)`,
        ErrorCodes.DAILY_LIMIT_EXCEEDED,
      );
    }
  }
}

/** Owners and admins may see a booking; to anyone else it does not exist. */
export function canViewBooking(user: UserDto, booking: { user: { toString(): string } }): boolean {
  return user.role === Roles.ADMIN || booking.user.toString() === user.id;
}

/** Cancelling someone else's booking needs a reason, and the owner is told about it. */
export function isCancellingForSomeoneElse(
  user: UserDto,
  booking: { user: { toString(): string } },
): boolean {
  return booking.user.toString() !== user.id;
}

/** Owners may cancel their own bookings; admins may cancel anyone's. */
export function canCancelBooking(
  user: UserDto,
  booking: { user: { toString(): string } },
): boolean {
  return user.role === Roles.ADMIN || booking.user.toString() === user.id;
}
