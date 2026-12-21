import { BookingStatuses, ErrorCodes, type BookingStatus } from '@campusspace/shared';
import { ConflictError } from '../errors/AppError';

const { PENDING, APPROVED, REJECTED, CANCELLED } = BookingStatuses;

/**
 * The only legal status changes. Creation (null → PENDING | APPROVED) is decided by
 * {@link initialStatus} in bookingPolicy; REJECTED and CANCELLED are terminal.
 */
export const TRANSITIONS: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  [PENDING]: [APPROVED, REJECTED, CANCELLED],
  [APPROVED]: [CANCELLED],
  [REJECTED]: [],
  [CANCELLED]: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Throws 409 INVALID_STATUS_TRANSITION for anything the table above does not allow. */
export function assertTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransition(from, to)) {
    const state = from.toLowerCase();
    const article = /^[aeiou]/.test(state) ? 'An' : 'A';
    throw new ConflictError(
      `${article} ${state} booking cannot be ${to.toLowerCase()}`,
      ErrorCodes.INVALID_STATUS_TRANSITION,
    );
  }
}

/** Status changes only apply to bookings that have not started yet. */
export function assertNotStarted(booking: { start: Date }, now: Date): void {
  if (booking.start.getTime() <= now.getTime()) {
    throw new ConflictError(
      'This booking has already started and can no longer be changed',
      ErrorCodes.BOOKING_ALREADY_STARTED,
    );
  }
}
