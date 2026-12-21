import type { BookingDto } from './bookings';

/** A blackout closes either one room or every room in a building. */
export type BlackoutScope = 'ROOM' | 'BUILDING';

/** Stored as the reason on bookings a blackout cancels. */
export const BLACKOUT_CANCELLATION_REASON = 'BLACKOUT';

export interface BlackoutDto {
  id: string;
  scope: BlackoutScope;
  /** Set when scope is ROOM. */
  room: { id: string; name: string; building: string } | null;
  /** The building closed (scope BUILDING), or the room's building (scope ROOM). */
  building: string;
  /** ISO 8601, UTC. */
  start: string;
  end: string;
  reason: string;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
}

/** Exactly one of `roomId` and `building`. */
export interface CreateBlackoutRequest {
  roomId?: string;
  building?: string;
  start: string;
  end: string;
  reason: string;
}

export interface BlackoutListQuery {
  page?: number;
  limit?: number;
  /** Default true: only blackouts that have not ended yet. */
  upcoming?: boolean;
}

/** What confirming the blackout would cancel. */
export interface BlackoutPreviewResponse {
  affected: BookingDto[];
}

export interface CreateBlackoutResponse {
  blackout: BlackoutDto;
  /** Bookings cancelled because of this blackout (their owners were notified). */
  cancelled: number;
}
