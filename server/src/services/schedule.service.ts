import {
  ACTIVE_BOOKING_STATUSES,
  Roles,
  type RoomScheduleResponse,
  type UserDto,
} from '@campusspace/shared';
import { NotFoundError } from '../errors/AppError';
import { Blackout } from '../models/blackout.model';
import {
  Booking,
  BOOKING_POPULATE,
  toBookingDto,
  type PopulatedBooking,
} from '../models/booking.model';
import { Room } from '../models/room.model';
import { overlapping } from './booking.service';

/**
 * A room's calendar for [from, to): its active bookings and the blackouts that close it.
 * Everyone may see when a room is busy; who booked it and why is only shown to the
 * booking's owner and to admins.
 */
export async function getRoomSchedule(
  user: UserDto,
  roomId: string,
  range: { from: Date; to: Date },
): Promise<RoomScheduleResponse> {
  const isAdmin = user.role === Roles.ADMIN;
  const room = await Room.findById(roomId).select('building isActive').lean();
  if (!room || (!room.isActive && !isAdmin)) throw new NotFoundError('Room not found');

  const [bookings, blackouts] = await Promise.all([
    Booking.find({
      room: room._id,
      status: { $in: [...ACTIVE_BOOKING_STATUSES] },
      ...overlapping(range.from, range.to),
    })
      .sort({ start: 1, _id: 1 })
      .populate(BOOKING_POPULATE)
      .lean<PopulatedBooking[]>(),
    Blackout.find({
      $or: [{ room: room._id }, { scope: 'BUILDING', building: room.building }],
      ...overlapping(range.from, range.to),
    })
      .sort({ start: 1, _id: 1 })
      .lean(),
  ]);

  return {
    bookings: bookings.map((booking) => {
      const visible = isAdmin || booking.user._id.toString() === user.id;
      return {
        start: booking.start.toISOString(),
        end: booking.end.toISOString(),
        status: booking.status,
        booking: visible ? toBookingDto(booking) : null,
      };
    }),
    blackouts: blackouts.map((blackout) => ({
      id: blackout._id.toString(),
      start: blackout.start.toISOString(),
      end: blackout.end.toISOString(),
      reason: blackout.reason,
      scope: blackout.scope,
    })),
  };
}
