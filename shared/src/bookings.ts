import type { Role } from './auth';
import type { RoomType } from './rooms';

export const BookingStatuses = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

export type BookingStatus = (typeof BookingStatuses)[keyof typeof BookingStatuses];

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  BookingStatuses.PENDING,
  BookingStatuses.APPROVED,
  BookingStatuses.REJECTED,
  BookingStatuses.CANCELLED,
];

/** Statuses that hold a slot: they count in conflict checks and daily limits. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = [
  BookingStatuses.PENDING,
  BookingStatuses.APPROVED,
];

/** Bookings start and end on these boundaries (minutes). */
export const BOOKING_SLOT_MINUTES = 15;

export interface BookingRoomSummary {
  id: string;
  name: string;
  building: string;
  type: RoomType;
}

export interface BookingUserSummary {
  id: string;
  name: string;
  email: string;
}

export interface BookingDto {
  id: string;
  room: BookingRoomSummary;
  user: BookingUserSummary;
  /** ISO 8601, UTC. */
  start: string;
  end: string;
  purpose: string;
  status: BookingStatus;
  /** Reason given with the latest status change (rejection, cancellation…), if any. */
  statusReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingEventDto {
  id: string;
  /** Null when the system made the change (e.g. a blackout cancellation). */
  actor: { id: string; name: string } | null;
  from: BookingStatus | null;
  to: BookingStatus;
  reason: string | null;
  at: string;
}

export interface CreateBookingRequest {
  roomId: string;
  /** ISO 8601 with offset; stored as UTC. */
  start: string;
  end: string;
  purpose: string;
}

export interface BookingDecisionRequest {
  reason?: string;
}

export interface RejectBookingRequest {
  reason: string;
}

export type BookingScope = 'upcoming' | 'past' | 'all';

export interface MyBookingsQuery {
  page?: number;
  limit?: number;
  scope?: BookingScope;
  status?: BookingStatus;
  /** Only bookings overlapping [from, to) (ISO 8601), e.g. for a calendar. */
  from?: string;
  to?: string;
}

export interface AdminBookingsQuery {
  page?: number;
  limit?: number;
  status?: BookingStatus;
  roomId?: string;
  userId?: string;
  /** Bookings overlapping [from, to). ISO 8601. */
  from?: string;
  to?: string;
}

export interface BookingResponse {
  booking: BookingDto;
}

export interface BookingDetailResponse {
  booking: BookingDto;
  events: BookingEventDto[];
}

/** The rules that apply to the current user, so the UI can explain and pre-check them. */
export interface BookingPolicyResponse {
  timezone: string;
  slotMinutes: number;
  maxDurationMinutes: number;
  role: Role;
  /** Null when the role has no limit. */
  maxHoursPerDay: number | null;
  maxAdvanceDays: number | null;
  approvalRequiredFor: RoomType[];
}

/** Longest range a calendar may ask for (a six-week month view). */
export const MAX_SCHEDULE_RANGE_DAYS = 42;

export interface ScheduleQuery {
  /** ISO 8601 with offset; entries overlapping [from, to) are returned. */
  from: string;
  to: string;
}

/** One slot on a room's calendar. */
export interface RoomScheduleEntry {
  start: string;
  end: string;
  status: BookingStatus;
  /** The full booking when it is yours or you are an admin; otherwise just "busy". */
  booking: BookingDto | null;
}

export interface ScheduleBlackout {
  id: string;
  start: string;
  end: string;
  reason: string;
  scope: 'ROOM' | 'BUILDING';
}

export interface RoomScheduleResponse {
  bookings: RoomScheduleEntry[];
  blackouts: ScheduleBlackout[];
}
