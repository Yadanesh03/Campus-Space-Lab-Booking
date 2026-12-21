import type { BookingDto, BookingStatus, RoomScheduleResponse } from '@campusspace/shared';
import type { EventInput } from '@fullcalendar/core';
import { DateTime } from 'luxon';
import type { When } from '../../rooms/availability';
import { STATUS_LABELS } from '../status';

/** Data attached to each calendar event, read back on click. */
export interface CalendarEventProps {
  booking: BookingDto | null;
}

const STATUS_CLASSES: Record<BookingStatus, string[]> = {
  APPROVED: ['cs-event', 'cs-event-approved'],
  PENDING: ['cs-event', 'cs-event-pending'],
  REJECTED: ['cs-event', 'cs-event-inactive'],
  CANCELLED: ['cs-event', 'cs-event-inactive'],
};

/**
 * A room's calendar. Your own bookings show their purpose; admins see who booked what;
 * other people's bookings are just "Booked" or "Requested". Blackouts are shaded.
 */
export function scheduleToEvents(
  schedule: RoomScheduleResponse,
  viewer: { id: string; isAdmin: boolean },
): EventInput[] {
  const bookings: EventInput[] = schedule.bookings.map((entry, index) => {
    const booking = entry.booking;
    const mine = booking?.user.id === viewer.id;
    const pending = entry.status === 'PENDING';
    let title: string;
    if (!booking) title = pending ? 'Requested' : 'Booked';
    else if (mine) title = `${pending ? 'Your request' : 'Your booking'}: ${booking.purpose}`;
    else title = `${booking.user.name}: ${booking.purpose}`;
    return {
      id: booking?.id ?? `busy-${index}`,
      title,
      start: entry.start,
      end: entry.end,
      classNames: booking ? STATUS_CLASSES[entry.status] : ['cs-event', 'cs-event-busy'],
      extendedProps: { booking } satisfies CalendarEventProps,
    };
  });
  const blackouts: EventInput[] = schedule.blackouts.map((blackout) => ({
    id: `blackout-${blackout.id}`,
    title: `Unavailable: ${blackout.reason}`,
    start: blackout.start,
    end: blackout.end,
    display: 'background',
    classNames: ['cs-blackout'],
  }));
  return [...bookings, ...blackouts];
}

/** "My bookings" calendar: every status, inactive ones greyed out. */
export function myBookingsToEvents(bookings: BookingDto[]): EventInput[] {
  return bookings.map((booking) => ({
    id: booking.id,
    title: `${booking.room.name}: ${booking.purpose} (${STATUS_LABELS[booking.status]})`,
    start: booking.start,
    end: booking.end,
    classNames: STATUS_CLASSES[booking.status],
    extendedProps: { booking } satisfies CalendarEventProps,
  }));
}

/**
 * A drag-selected range as a booking-form slot. Null unless it is within one campus day
 * (ending at midnight counts as the same day) and starts in the future.
 */
export function selectionToWhen(
  start: Date,
  end: Date,
  timezone: string,
  now = new Date(),
): When | null {
  if (start.getTime() <= now.getTime() || end.getTime() <= start.getTime()) return null;
  const from = DateTime.fromJSDate(start, { zone: timezone });
  const to = DateTime.fromJSDate(end, { zone: timezone });
  const endsAtMidnight = to.equals(from.startOf('day').plus({ days: 1 }));
  if (!endsAtMidnight && !from.hasSame(to, 'day')) return null;
  return {
    date: from.toISODate() ?? '',
    start: from.toFormat('HH:mm'),
    end: endsAtMidnight ? '24:00' : to.toFormat('HH:mm'),
  };
}
