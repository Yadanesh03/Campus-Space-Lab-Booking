import {
  ACTIVE_BOOKING_STATUSES,
  type Paginated,
  type RoomDto,
  type UserDto,
} from '@campusspace/shared';
import type { QueryFilter, Types } from 'mongoose';
import { config } from '../config/env';
import { clock } from '../lib/clock';
import { paginate } from '../lib/pagination';
import { Blackout } from '../models/blackout.model';
import { Booking } from '../models/booking.model';
import { Room, toRoomDto, type RoomFields } from '../models/room.model';
import {
  assertValidTiming,
  assertWithinAdvanceWindow,
  rolePolicy,
} from '../policies/bookingPolicy';
import { overlapping } from './booking.service';
import { ROOM_SORT, roomCriteriaFilter, type RoomCriteria } from './room.service';

export type AvailabilitySearch = RoomCriteria & {
  start: Date;
  end: Date;
  page: number;
  limit: number;
};

/** Bookings that hold a slot somewhere in [start, end), across all rooms. */
export function busyBookingsFilter(start: Date, end: Date) {
  return { status: { $in: [...ACTIVE_BOOKING_STATUSES] }, ...overlapping(start, end) };
}

/**
 * Builds the room query for "free for the whole of [start, end)" in three indexed steps:
 * rooms with an active overlapping booking (`{ status, start, end }` index), blackouts
 * overlapping the range (`{ end, start }` index), then the room catalogue filtered by the
 * user's criteria minus everything blocked.
 */
export async function availableRoomsFilter(
  search: AvailabilitySearch,
): Promise<QueryFilter<RoomFields>> {
  const [busyRoomIds, blackouts] = await Promise.all([
    Booking.distinct('room', busyBookingsFilter(search.start, search.end)),
    Blackout.find(overlapping(search.start, search.end)).select('scope room building').lean(),
  ]);

  const blockedRooms: Types.ObjectId[] = [
    ...busyRoomIds,
    ...blackouts.flatMap((b) => (b.scope === 'ROOM' && b.room ? [b.room] : [])),
  ];
  const blockedBuildings = blackouts.flatMap((b) => (b.scope === 'BUILDING' ? [b.building] : []));

  const filter = roomCriteriaFilter(search, { includeInactive: false });
  const exclusions: QueryFilter<RoomFields>[] = [];
  if (blockedRooms.length > 0) exclusions.push({ _id: { $nin: blockedRooms } });
  if (blockedBuildings.length > 0) exclusions.push({ building: { $nin: blockedBuildings } });
  return exclusions.length > 0 ? { ...filter, $and: exclusions } : filter;
}

/**
 * Active rooms matching the criteria that could be booked for the whole range. The range
 * follows the booking rules (grid, future start, max duration, the caller's advance
 * window), so every result can actually be booked by this user, apart from their daily
 * hours, which depend on what else they book.
 */
export async function findAvailableRooms(
  user: UserDto,
  search: AvailabilitySearch,
): Promise<Paginated<RoomDto>> {
  const now = clock.now();
  assertValidTiming(search, now, config);
  assertWithinAdvanceWindow(search.start, now, rolePolicy(user.role, config));

  const filter = await availableRoomsFilter(search);
  return paginate(Room, filter, search, { sort: ROOM_SORT }, toRoomDto);
}
