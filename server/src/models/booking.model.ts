import {
  BOOKING_STATUSES,
  type BookingDto,
  type BookingStatus,
  type RoomType,
} from '@campusspace/shared';
import mongoose, { type Types } from 'mongoose';

export interface BookingFields {
  room: Types.ObjectId;
  user: Types.ObjectId;
  start: Date;
  end: Date;
  purpose: string;
  status: BookingStatus;
  statusReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new mongoose.Schema<BookingFields>(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    purpose: { type: String, required: true, trim: true, maxlength: 200 },
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    statusReason: { type: String, default: null, maxlength: 500 },
  },
  { timestamps: true },
);

// Conflict check: { room, status ∈ active, start < newEnd, end > newStart }.
bookingSchema.index({ room: 1, status: 1, start: 1, end: 1 });
// "My bookings" and the per-user daily limit.
bookingSchema.index({ user: 1, start: 1 });
// Approval queue, admin listing, and cross-room busy-room lookups (availability search).
bookingSchema.index({ status: 1, start: 1, end: 1 });

export const Booking = mongoose.model<BookingFields>('Booking', bookingSchema);

/** A booking with `room` and `user` populated with the fields the DTO needs. */
export interface PopulatedBooking extends Omit<BookingFields, 'room' | 'user'> {
  _id: Types.ObjectId;
  room: { _id: Types.ObjectId; name: string; building: string; type: RoomType };
  user: { _id: Types.ObjectId; name: string; email: string };
}

export const BOOKING_POPULATE = [
  { path: 'room', select: 'name building type' },
  { path: 'user', select: 'name email' },
];

export function toBookingDto(booking: PopulatedBooking): BookingDto {
  return {
    id: booking._id.toString(),
    room: {
      id: booking.room._id.toString(),
      name: booking.room.name,
      building: booking.room.building,
      type: booking.room.type,
    },
    user: {
      id: booking.user._id.toString(),
      name: booking.user.name,
      email: booking.user.email,
    },
    start: booking.start.toISOString(),
    end: booking.end.toISOString(),
    purpose: booking.purpose,
    status: booking.status,
    statusReason: booking.statusReason ?? null,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  };
}
