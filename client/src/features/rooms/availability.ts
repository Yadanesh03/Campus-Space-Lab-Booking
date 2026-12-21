import type { AvailabilityQuery } from '@campusspace/shared';
import { campusToUtcIso } from '../bookings/time';
import { toRoomListQuery, toSearchParams, type RoomFilters } from './filters';

/** The searched slot, as picked in the form: campus date plus "HH:mm" times. */
export interface When {
  date: string;
  start: string;
  end: string;
}

export const EMPTY_WHEN: When = { date: '', start: '', end: '' };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-4]):[0-5]\d$/;

export function whenFromSearchParams(params: URLSearchParams): When {
  const date = params.get('date') ?? '';
  const start = params.get('start') ?? '';
  const end = params.get('end') ?? '';
  return {
    date: DATE.test(date) ? date : '',
    start: TIME.test(start) ? start : '',
    end: TIME.test(end) ? end : '',
  };
}

export function isComplete(when: When): boolean {
  return Boolean(when.date && when.start && when.end);
}

/** URL for a search: the slot first, then the usual room filters. */
export function toAvailabilitySearchParams(
  when: When,
  filters: RoomFilters,
  page = 1,
): URLSearchParams {
  const params = new URLSearchParams();
  if (when.date) params.set('date', when.date);
  if (when.start) params.set('start', when.start);
  if (when.end) params.set('end', when.end);
  for (const [key, value] of toSearchParams(filters, page)) params.append(key, value);
  return params;
}

/** Null until the slot is complete, which keeps the query idle. */
export function toAvailabilityQuery(
  when: When,
  filters: RoomFilters,
  page: number,
  timezone: string,
): AvailabilityQuery | null {
  if (!isComplete(when)) return null;
  const start = campusToUtcIso(when.date, when.start, timezone);
  const end = campusToUtcIso(when.date, when.end, timezone);
  if (!start || !end) return null;
  return { ...toRoomListQuery(filters, page), start, end };
}

/** Link to the booking form with this room and slot filled in. */
export function bookingLink(roomId: string, when: When): string {
  const params = new URLSearchParams({ roomId, ...when });
  return `/bookings/new?${params.toString()}`;
}
