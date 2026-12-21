import type { BookingStatus } from '@campusspace/shared';
import type { Types } from 'mongoose';
import { Booking } from '../../src/models/booking.model';
import { campus } from './time';

/** Inserts a booking directly (no rules applied), e.g. to set up conflicts or past bookings. */
export async function insertBooking(fields: {
  room: Types.ObjectId | string;
  user: Types.ObjectId | string;
  start: string;
  end: string;
  status?: BookingStatus;
  purpose?: string;
}) {
  return Booking.create({
    room: fields.room,
    user: fields.user,
    start: campus(fields.start),
    end: campus(fields.end),
    purpose: fields.purpose ?? 'Existing booking',
    status: fields.status ?? 'APPROVED',
    statusReason: null,
  });
}
