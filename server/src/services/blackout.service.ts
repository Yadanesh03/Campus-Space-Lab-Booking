import {
  ACTIVE_BOOKING_STATUSES,
  BLACKOUT_CANCELLATION_REASON,
  BookingStatuses,
  ErrorCodes,
  NotificationTypes,
  type BlackoutDto,
  type BlackoutScope,
  type BookingDto,
  type CreateBlackoutResponse,
  type Paginated,
  type UserDto,
} from '@campusspace/shared';
import type { ClientSession, QueryFilter, Types } from 'mongoose';
import { config } from '../config/env';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError';
import { clock } from '../lib/clock';
import { inTransaction } from '../lib/transaction';
import { paginate } from '../lib/pagination';
import { formatCampusRange } from '../lib/time';
import {
  Blackout,
  BLACKOUT_POPULATE,
  toBlackoutDto,
  type BlackoutFields,
  type PopulatedBlackout,
} from '../models/blackout.model';
import {
  Booking,
  BOOKING_POPULATE,
  toBookingDto,
  type BookingFields,
  type PopulatedBooking,
} from '../models/booking.model';
import { BookingEvent } from '../models/bookingEvent.model';
import { Room, type RoomFields } from '../models/room.model';
import { assertValidTimeRange } from '../policies/bookingPolicy';
import { createNotifications } from './notification.service';

const ACTIVE = [...ACTIVE_BOOKING_STATUSES];

export interface BlackoutInput {
  roomId?: string;
  building?: string;
  start: Date;
  end: Date;
  reason: string;
}

interface ResolvedScope {
  scope: BlackoutScope;
  room: Types.ObjectId | null;
  building: string;
  /** Selects every room the blackout closes. */
  rooms: QueryFilter<RoomFields>;
}

/** 404 for an unknown room; 400 on `building` for a building with no rooms. */
async function resolveScope(input: BlackoutInput, session?: ClientSession): Promise<ResolvedScope> {
  if (input.roomId) {
    const room = await Room.findById(input.roomId)
      .select('building')
      .session(session ?? null)
      .lean();
    if (!room) throw new NotFoundError('Room not found');
    return { scope: 'ROOM', room: room._id, building: room.building, rooms: { _id: room._id } };
  }
  const building = input.building ?? '';
  const exists = await Room.exists({ building }).session(session ?? null);
  if (!exists) {
    throw new ValidationError('Unknown building', [
      { path: 'building', message: 'No rooms are listed in this building', location: 'body' },
    ]);
  }
  return { scope: 'BUILDING', room: null, building, rooms: { building } };
}

function validateTiming(input: BlackoutInput): Date {
  const now = clock.now();
  assertValidTimeRange(input, now, { maxDurationMinutes: null, subject: 'blackout' });
  return now;
}

/**
 * Bookings a blackout would cancel: active, overlapping, in one of its rooms, and not yet
 * started (a booking already in progress cannot be cancelled; see DECISIONS D31).
 */
function affectedFilter(roomIds: Types.ObjectId[], input: BlackoutInput, now: Date) {
  return {
    room: { $in: roomIds },
    status: { $in: ACTIVE },
    start: { $lt: input.end, $gt: now },
    end: { $gt: input.start },
  } satisfies QueryFilter<BookingFields>;
}

/**
 * 409 ROOM_BLACKED_OUT if a blackout for this room (or its building) overlaps the range.
 * Called from inside the booking transaction, after the room lock.
 */
export async function assertNotBlackedOut(
  room: { _id: Types.ObjectId; building: string },
  range: { start: Date; end: Date },
  session: ClientSession,
): Promise<void> {
  const blackout = await Blackout.findOne({
    $or: [{ room: room._id }, { scope: 'BUILDING', building: room.building }],
    start: { $lt: range.end },
    end: { $gt: range.start },
  })
    .sort({ start: 1 })
    .session(session)
    .lean();
  if (blackout) {
    const when = formatCampusRange(blackout.start, blackout.end, config.CAMPUS_TIMEZONE);
    throw new ConflictError(
      `This room is unavailable ${when} (${blackout.reason})`,
      ErrorCodes.ROOM_BLACKED_OUT,
    );
  }
}

/** Dry run for the admin: what would confirming cancel? Writes nothing. */
export async function previewBlackout(input: BlackoutInput): Promise<BookingDto[]> {
  const now = validateTiming(input);
  const scope = await resolveScope(input);
  const roomIds = (await Room.find(scope.rooms).select('_id').lean()).map((room) => room._id);
  const affected = await Booking.find(affectedFilter(roomIds, input, now))
    .sort({ start: 1, _id: 1 })
    .populate(BOOKING_POPULATE)
    .lean<PopulatedBooking[]>();
  return affected.map(toBookingDto);
}

async function loadBlackoutDto(id: Types.ObjectId): Promise<BlackoutDto> {
  const blackout = await Blackout.findById(id)
    .populate(BLACKOUT_POPULATE)
    .lean<PopulatedBlackout>();
  if (!blackout) throw new NotFoundError('Blackout not found');
  return toBlackoutDto(blackout);
}

/**
 * Creates the blackout and cancels every affected booking in one transaction.
 *
 * Every room in scope gets its `lockVersion` bumped first. A booking transaction for one of
 * those rooms bumps the same field, so the two can't interleave: a booking either commits
 * first (and is cancelled here) or retries after us and is refused with ROOM_BLACKED_OUT.
 * Concurrent approvals or cancellations of an affected booking write-conflict on the
 * booking itself and are retried the same way.
 */
export async function createBlackout(
  admin: UserDto,
  input: BlackoutInput,
): Promise<CreateBlackoutResponse> {
  const now = validateTiming(input);

  const { blackoutId, cancelled } = await inTransaction(async (session) => {
    const scope = await resolveScope(input, session);
    const rooms = await Room.find(scope.rooms).select('name').session(session).lean();
    const roomIds = rooms.map((room) => room._id);
    await Room.updateMany({ _id: { $in: roomIds } }, { $inc: { lockVersion: 1 } }, { session });

    const [blackout] = await Blackout.create(
      [
        {
          scope: scope.scope,
          room: scope.room,
          building: scope.building,
          start: input.start,
          end: input.end,
          reason: input.reason,
          createdBy: admin.id,
        },
      ],
      { session },
    );

    const affected = await Booking.find(affectedFilter(roomIds, input, now))
      .select('room user start end status')
      .session(session)
      .lean();
    if (affected.length > 0) {
      await Booking.updateMany(
        { _id: { $in: affected.map((b) => b._id) } },
        { status: BookingStatuses.CANCELLED, statusReason: BLACKOUT_CANCELLATION_REASON },
        { session },
      );
      await BookingEvent.insertMany(
        affected.map((booking) => ({
          booking: booking._id,
          actor: admin.id,
          from: booking.status,
          to: BookingStatuses.CANCELLED,
          reason: BLACKOUT_CANCELLATION_REASON,
        })),
        { session },
      );
      const roomName = new Map(rooms.map((room) => [room._id.toString(), room.name]));
      await createNotifications(
        affected.map((booking) => ({
          user: booking.user,
          booking: booking._id,
          type: NotificationTypes.BOOKING_CANCELLED_BY_BLACKOUT,
          message:
            `Your booking for ${roomName.get(booking.room.toString()) ?? 'a room'} on ` +
            `${formatCampusRange(booking.start, booking.end, config.CAMPUS_TIMEZONE)} was ` +
            `cancelled because the room is unavailable (${input.reason}).`,
        })),
        session,
      );
    }
    return { blackoutId: blackout!._id, cancelled: affected.length };
  });

  return { blackout: await loadBlackoutDto(blackoutId), cancelled };
}

export async function listBlackouts(query: {
  page: number;
  limit: number;
  upcoming: boolean;
}): Promise<Paginated<BlackoutDto>> {
  const filter: QueryFilter<BlackoutFields> = query.upcoming ? { end: { $gt: clock.now() } } : {};
  return paginate<BlackoutFields, BlackoutDto, PopulatedBlackout>(
    Blackout,
    filter,
    query,
    { sort: { start: 1 }, populate: BLACKOUT_POPULATE },
    toBlackoutDto,
  );
}

/**
 * Lifts a blackout so the slot can be booked again. Bookings it cancelled stay cancelled:
 * their owners were told, and may have booked elsewhere.
 */
export async function deleteBlackout(id: string): Promise<void> {
  const result = await Blackout.deleteOne({ _id: id });
  if (result.deletedCount === 0) throw new NotFoundError('Blackout not found');
}
