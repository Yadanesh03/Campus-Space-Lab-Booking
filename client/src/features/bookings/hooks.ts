import type { AdminBookingsQuery, MyBookingsQuery, ScheduleQuery } from '@campusspace/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { normalizeError } from '../../lib/api';
import * as bookingsApi from './api';

export const bookingKeys = {
  all: ['bookings'] as const,
  policy: () => [...bookingKeys.all, 'policy'] as const,
  mine: (query: MyBookingsQuery) => [...bookingKeys.all, 'mine', query] as const,
  admin: (query: AdminBookingsQuery) => [...bookingKeys.all, 'admin', query] as const,
  detail: (id: string) => [...bookingKeys.all, 'detail', id] as const,
  // Under bookingKeys.all, so every booking or blackout change refreshes open calendars.
  schedule: (roomId: string, range: ScheduleQuery | null) =>
    [...bookingKeys.all, 'schedule', roomId, range] as const,
};

export function useBookingPolicy() {
  return useQuery({
    queryKey: bookingKeys.policy(),
    queryFn: bookingsApi.fetchPolicy,
    staleTime: 10 * 60_000,
  });
}

/** Pass null to keep the query idle (e.g. before a calendar knows its range). */
export function useMyBookings(query: MyBookingsQuery | null) {
  return useQuery({
    queryKey: bookingKeys.mine(query ?? {}),
    queryFn: () => bookingsApi.fetchMyBookings(query!),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });
}

export function useAllBookings(query: AdminBookingsQuery) {
  return useQuery({
    queryKey: bookingKeys.admin(query),
    queryFn: () => bookingsApi.fetchAllBookings(query),
    placeholderData: keepPreviousData,
  });
}

/** A room's calendar for the visible range; idle until the calendar reports its range. */
export function useRoomSchedule(roomId: string, range: ScheduleQuery | null) {
  return useQuery({
    queryKey: bookingKeys.schedule(roomId, range),
    queryFn: () => bookingsApi.fetchRoomSchedule(roomId, range!),
    enabled: range !== null,
    placeholderData: keepPreviousData,
  });
}

export function useBooking(id: string) {
  return useQuery({
    queryKey: bookingKeys.detail(id),
    queryFn: () => bookingsApi.fetchBooking(id),
  });
}

export function useCreateBooking() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: bookingsApi.createBooking,
    onSuccess: async (booking) => {
      toast.success(
        booking.status === 'PENDING'
          ? 'Booking requested: it will be confirmed once an admin approves it'
          : 'Booking confirmed',
      );
      await client.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}

const ACTION_TOASTS: Record<bookingsApi.BookingAction, string> = {
  approve: 'Booking approved',
  reject: 'Booking rejected',
  cancel: 'Booking cancelled',
};

/** Approve, reject or cancel; refreshes every booking list and the detail view. */
export function useBookingAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: bookingsApi.BookingAction;
      reason?: string;
    }) => bookingsApi.changeBookingStatus(id, action, reason),
    onSuccess: async (_booking, { action }) => {
      toast.success(ACTION_TOASTS[action]);
      await client.invalidateQueries({ queryKey: bookingKeys.all });
    },
    onError: (error) => {
      toast.error(normalizeError(error).message);
    },
  });
}
