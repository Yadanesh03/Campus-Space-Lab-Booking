import { BOOKING_STATUSES, type BookingEventDto, type BookingStatus } from '@campusspace/shared';
import mongoose, { type Types } from 'mongoose';

/** Append-only audit log: one document per status change of a booking. */
export interface BookingEventFields {
  booking: Types.ObjectId;
  /** Null for system actions (e.g. cancellation by a blackout). */
  actor: Types.ObjectId | null;
  from: BookingStatus | null;
  to: BookingStatus;
  reason: string | null;
  createdAt: Date;
}

const bookingEventSchema = new mongoose.Schema<BookingEventFields>(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    from: { type: String, enum: [...BOOKING_STATUSES, null], default: null },
    to: { type: String, enum: BOOKING_STATUSES, required: true },
    reason: { type: String, default: null, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

bookingEventSchema.index({ booking: 1, createdAt: 1 });

export const BookingEvent = mongoose.model<BookingEventFields>(
  'BookingEvent',
  bookingEventSchema,
  'bookingEvents',
);

export function toBookingEventDto(
  event: Omit<BookingEventFields, 'actor'> & {
    _id: Types.ObjectId;
    actor: { _id: Types.ObjectId; name: string } | null;
  },
): BookingEventDto {
  return {
    id: event._id.toString(),
    actor: event.actor ? { id: event.actor._id.toString(), name: event.actor.name } : null,
    from: event.from ?? null,
    to: event.to,
    reason: event.reason ?? null,
    at: event.createdAt.toISOString(),
  };
}
