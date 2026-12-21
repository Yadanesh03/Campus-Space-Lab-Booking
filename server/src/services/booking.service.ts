import {
  ACTIVE_BOOKING_STATUSES,
  BookingStatuses,
  ErrorCodes,
  NotificationTypes,
  type AdminBookingsQuery,
  type BookingDetailResponse,
  type BookingDto,
  type BookingPolicyResponse,
  type BookingScope,
  type BookingStatus,
  type Paginated,
  type UserDto,
} from '@campusspace/shared';
import type { ClientSession, QueryFilter, Types } from 'mongoose';
import { config } from '../config/env';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError';
import { clock } from '../lib/clock';
import { paginate } from '../lib/pagination';
import { inTransaction } from '../lib/transaction';
import { formatCampusRange } from '../lib/time';
import {
  Booking,
  BOOKING_POPULATE,
  toBookingDto,
  type BookingFields,
  type PopulatedBooking,
} from '../models/booking.model';
import { BookingEvent, toBookingEventDto } from '../models/bookingEvent.model';
import { Room } from '../models/room.model';
import { User } from '../models/user.model';
import {
  assertValidTiming,
  assertWithinAdvanceWindow,
  assertWithinDailyLimit,
  campusDaysTouched,
  canCancelBooking,
  canViewBooking,
  initialStatus,
  isCancellingForSomeoneElse,
  rolePolicy,
} from '../policies/bookingPolicy';
import { assertNotStarted, assertTransition } from '../policies/bookingStateMachine';
import { assertNotBlackedOut } from './blackout.service';
import { createNotifications, type NewNotification } from './notification.service';

const ACTIVE = [...ACTIVE_BOOKING_STATUSES];
const BOOKING_NOT_FOUND = 'Booking not found';

/** Overlap of [start, end) with an existing booking; touching ranges do not overlap. */
export function overlapping(start: Date, end: Date) {
  return { start: { $lt: end }, end: { $gt: start } };
}

async function loadBookingDto(id: Types.ObjectId | string): Promise<BookingDto> {
  const booking = await Booking.findById(id).populate(BOOKING_POPULATE).lean<PopulatedBooking>();
  if (!booking) throw new NotFoundError(BOOKING_NOT_FOUND);
  return toBookingDto(booking);
}

export function getBookingPolicy(user: UserDto): BookingPolicyResponse {
  const policy = rolePolicy(user.role, config);
  return {
    timezone: config.CAMPUS_TIMEZONE,
    slotMinutes: 15,
    maxDurationMinutes: config.MAX_BOOKING_DURATION_MINUTES,
    role: user.role,
    maxHoursPerDay: policy.maxHoursPerDay,
    maxAdvanceDays: policy.maxAdvanceDays,
    approvalRequiredFor: [...policy.approvalRequiredFor],
  };
}

export interface NewBooking {
  roomId: string;
  start: Date;
  end: Date;
  purpose: string;
}

/**
 * Creates a booking without ever double-booking a room.
 *
 * "Check for overlap, then insert" alone is a race: two requests can both see a free slot.
 * Inside one transaction we first `$inc` the room's `lockVersion`; a second transaction
 * touching the same room hits a write conflict and is retried by `withTransaction` after
 * the first commits, at which point it sees the new booking and fails with 409. The same
 * trick on the user document serialises a user's own bookings so their daily limit holds
 * under parallel requests for different rooms.
 */
export async function createBooking(user: UserDto, input: NewBooking): Promise<BookingDto> {
  const now = clock.now();
  const policy = rolePolicy(user.role, config);
  assertValidTiming(input, now, config);
  assertWithinAdvanceWindow(input.start, now, policy);

  const bookingId = await inTransaction(async (session) => {
    const room = await Room.findOneAndUpdate(
      { _id: input.roomId },
      { $inc: { lockVersion: 1 } },
      { session, returnDocument: 'after' },
    ).lean();
    if (!room) throw new NotFoundError('Room not found');
    if (!room.isActive) {
      throw new ConflictError('This room is not available for booking', ErrorCodes.ROOM_INACTIVE);
    }
    await assertNotBlackedOut(room, input, session);
    await User.updateOne({ _id: user.id }, { $inc: { lockVersion: 1 } }, { session });

    const clash = await Booking.exists({
      room: room._id,
      status: { $in: ACTIVE },
      ...overlapping(input.start, input.end),
    }).session(session);
    if (clash) {
      throw new ConflictError(
        'This room is already booked for part of that time',
        ErrorCodes.BOOKING_CONFLICT,
      );
    }

    if (policy.maxHoursPerDay !== null) {
      const days = campusDaysTouched(input, config.CAMPUS_TIMEZONE);
      const existing = await Booking.find({
        user: user.id,
        status: { $in: ACTIVE },
        ...overlapping(days[0]!.start, days[days.length - 1]!.end),
      })
        .select('start end')
        .session(session)
        .lean();
      assertWithinDailyLimit(input, existing, policy, config.CAMPUS_TIMEZONE);
    }

    const status = initialStatus(policy, room.type);
    const [booking] = await Booking.create(
      [
        {
          room: room._id,
          user: user.id,
          start: input.start,
          end: input.end,
          purpose: input.purpose,
          status,
          statusReason: null,
        },
      ],
      { session },
    );
    await BookingEvent.create(
      [{ booking: booking!._id, actor: user.id, from: null, to: status, reason: null }],
      { session },
    );
    return booking!._id;
  });

  return loadBookingDto(bookingId);
}

interface StatusChange {
  bookingId: string;
  /** Null for system actions. */
  actor: UserDto | null;
  to: BookingStatus;
  reason: string | null;
  /** Throws if `actor` may not make this change (404 hides others' bookings). */
  authorize?: (booking: { user: Types.ObjectId }) => void;
  /** Notification for the booking's owner, if this change warrants one. */
  notify?: (booking: {
    user: Types.ObjectId;
    start: Date;
    end: Date;
    roomName: string;
  }) => Omit<NewNotification, 'user' | 'booking'> | null;
}

/**
 * Applies one state-machine transition with its audit event (and notification) in a
 * single transaction. Concurrent changes to the same booking write-conflict, so the loser
 * is retried, re-reads the new status, and fails the transition check with 409.
 */
export async function changeStatus(change: StatusChange, session: ClientSession): Promise<void> {
  const booking = await Booking.findById(change.bookingId).session(session);
  if (!booking) throw new NotFoundError(BOOKING_NOT_FOUND);
  change.authorize?.(booking);

  assertTransition(booking.status, change.to);
  assertNotStarted(booking, clock.now());

  const from = booking.status;
  booking.status = change.to;
  booking.statusReason = change.reason;
  await booking.save({ session });

  await BookingEvent.create(
    [
      {
        booking: booking._id,
        actor: change.actor?.id ?? null,
        from,
        to: change.to,
        reason: change.reason,
      },
    ],
    { session },
  );

  if (change.notify) {
    const room = await Room.findById(booking.room).select('name').session(session).lean();
    const notification = change.notify({
      user: booking.user,
      start: booking.start,
      end: booking.end,
      roomName: room?.name ?? 'your room',
    });
    if (notification) {
      await createNotifications(
        [{ ...notification, user: booking.user, booking: booking._id }],
        session,
      );
    }
  }
}

function describe(booking: { start: Date; end: Date; roomName: string }): string {
  return `${booking.roomName} on ${formatCampusRange(booking.start, booking.end, config.CAMPUS_TIMEZONE)}`;
}

export async function approveBooking(
  admin: UserDto,
  bookingId: string,
  reason: string | null,
): Promise<BookingDto> {
  await inTransaction((session) =>
    changeStatus(
      {
        bookingId,
        actor: admin,
        to: BookingStatuses.APPROVED,
        reason,
        notify: (booking) => ({
          type: NotificationTypes.BOOKING_APPROVED,
          message: `Your booking for ${describe(booking)} was approved.${reason ? ` Note: ${reason}` : ''}`,
        }),
      },
      session,
    ),
  );
  return loadBookingDto(bookingId);
}

export async function rejectBooking(
  admin: UserDto,
  bookingId: string,
  reason: string,
): Promise<BookingDto> {
  await inTransaction((session) =>
    changeStatus(
      {
        bookingId,
        actor: admin,
        to: BookingStatuses.REJECTED,
        reason,
        notify: (booking) => ({
          type: NotificationTypes.BOOKING_REJECTED,
          message: `Your booking for ${describe(booking)} was rejected. Reason: ${reason}`,
        }),
      },
      session,
    ),
  );
  return loadBookingDto(bookingId);
}

/**
 * Owners cancel their own bookings (reason optional, no notification). Admins may cancel
 * anyone's; for someone else's booking a reason is required and the owner is notified.
 */
export async function cancelBooking(
  user: UserDto,
  bookingId: string,
  reason: string | null,
): Promise<BookingDto> {
  let forSomeoneElse = false;
  await inTransaction((session) =>
    changeStatus(
      {
        bookingId,
        actor: user,
        to: BookingStatuses.CANCELLED,
        reason,
        authorize: (booking) => {
          if (!canCancelBooking(user, booking)) throw new NotFoundError(BOOKING_NOT_FOUND);
          forSomeoneElse = isCancellingForSomeoneElse(user, booking);
          if (forSomeoneElse && !reason) {
            throw new ValidationError("Give a reason when cancelling someone else's booking", [
              { path: 'reason', message: 'A reason is required', location: 'body' },
            ]);
          }
        },
        notify: (booking) =>
          forSomeoneElse
            ? {
                type: NotificationTypes.BOOKING_CANCELLED,
                message: `Your booking for ${describe(booking)} was cancelled by an administrator. Reason: ${reason ?? ''}`,
              }
            : null,
      },
      session,
    ),
  );
  return loadBookingDto(bookingId);
}

export async function getBookingDetail(
  user: UserDto,
  bookingId: string,
): Promise<BookingDetailResponse> {
  const booking = await Booking.findById(bookingId)
    .populate(BOOKING_POPULATE)
    .lean<PopulatedBooking>();
  if (!booking || !canViewBooking(user, { user: booking.user._id })) {
    throw new NotFoundError(BOOKING_NOT_FOUND);
  }
  const events = await BookingEvent.find({ booking: booking._id })
    .sort({ createdAt: 1, _id: 1 })
    .populate({ path: 'actor', select: 'name' })
    .lean<Parameters<typeof toBookingEventDto>[0][]>();
  return { booking: toBookingDto(booking), events: events.map(toBookingEventDto) };
}

export interface MyBookingsFilter {
  page: number;
  limit: number;
  scope: BookingScope;
  status?: BookingStatus;
  from?: Date;
  to?: Date;
}

/** Upcoming: not yet ended, soonest first. Past/all: most recent first. */
export async function listMyBookings(
  user: UserDto,
  query: MyBookingsFilter,
): Promise<Paginated<BookingDto>> {
  const now = clock.now();
  const filter: QueryFilter<BookingFields> = { user: user.id };
  if (query.status) filter.status = query.status;
  if (query.scope === 'upcoming') filter.end = { $gt: now };
  if (query.scope === 'past') filter.end = { $lte: now };
  // Calendar window, combined with the scope's own condition on `end`.
  const window: QueryFilter<BookingFields>[] = [];
  if (query.from) window.push({ end: { $gt: query.from } });
  if (query.to) window.push({ start: { $lt: query.to } });
  if (window.length > 0) filter.$and = window;

  return paginate<BookingFields, BookingDto, PopulatedBooking>(
    Booking,
    filter,
    query,
    { sort: { start: query.scope === 'upcoming' ? 1 : -1 }, populate: BOOKING_POPULATE },
    toBookingDto,
  );
}

export type AdminBookingsFilter = Required<Pick<AdminBookingsQuery, 'page' | 'limit'>> &
  Omit<AdminBookingsQuery, 'page' | 'limit' | 'from' | 'to'> & { from?: Date; to?: Date };

/** Admin view of every booking, soonest first (the approval queue uses status=PENDING). */
export async function listAllBookings(query: AdminBookingsFilter): Promise<Paginated<BookingDto>> {
  const filter: QueryFilter<BookingFields> = {};
  if (query.status) filter.status = query.status;
  if (query.roomId) filter.room = query.roomId;
  if (query.userId) filter.user = query.userId;
  if (query.from) filter.end = { $gt: query.from };
  if (query.to) filter.start = { $lt: query.to };

  return paginate<BookingFields, BookingDto, PopulatedBooking>(
    Booking,
    filter,
    query,
    { sort: { start: 1 }, populate: BOOKING_POPULATE },
    toBookingDto,
  );
}
