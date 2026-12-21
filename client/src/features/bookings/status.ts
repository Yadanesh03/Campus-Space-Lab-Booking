import type { BookingDto, BookingStatus } from '@campusspace/shared';

export const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Pending approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

/** A booking can be cancelled by its owner while it is active and has not started. */
export function isCancellable(booking: BookingDto, now = new Date()): boolean {
  return (
    (booking.status === 'PENDING' || booking.status === 'APPROVED') &&
    new Date(booking.start).getTime() > now.getTime()
  );
}

/** Human wording for stored reasons that are codes (e.g. a blackout cancellation). */
export function reasonLabel(reason: string): string {
  return reason === 'BLACKOUT' ? 'Room unavailable (blackout)' : reason;
}
