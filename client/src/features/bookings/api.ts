import type {
  AdminBookingsQuery,
  BookingDetailResponse,
  BookingDto,
  BookingPolicyResponse,
  BookingResponse,
  CreateBookingRequest,
  MyBookingsQuery,
  Paginated,
  RoomScheduleResponse,
  ScheduleQuery,
} from '@campusspace/shared';
import { api } from '../../lib/api';

export async function fetchPolicy(): Promise<BookingPolicyResponse> {
  return (await api.get<BookingPolicyResponse>('/bookings/policy')).data;
}

export async function fetchMyBookings(query: MyBookingsQuery): Promise<Paginated<BookingDto>> {
  return (await api.get<Paginated<BookingDto>>('/bookings/mine', { params: query })).data;
}

export async function fetchAllBookings(query: AdminBookingsQuery): Promise<Paginated<BookingDto>> {
  return (await api.get<Paginated<BookingDto>>('/bookings', { params: query })).data;
}

export async function fetchBooking(id: string): Promise<BookingDetailResponse> {
  return (await api.get<BookingDetailResponse>(`/bookings/${id}`)).data;
}

export async function createBooking(body: CreateBookingRequest): Promise<BookingDto> {
  return (await api.post<BookingResponse>('/bookings', body)).data.booking;
}

export type BookingAction = 'approve' | 'reject' | 'cancel';

export async function changeBookingStatus(
  id: string,
  action: BookingAction,
  reason?: string,
): Promise<BookingDto> {
  const body = reason ? { reason } : {};
  return (await api.post<BookingResponse>(`/bookings/${id}/${action}`, body)).data.booking;
}

export async function fetchRoomSchedule(
  roomId: string,
  range: ScheduleQuery,
): Promise<RoomScheduleResponse> {
  return (await api.get<RoomScheduleResponse>(`/rooms/${roomId}/schedule`, { params: range })).data;
}
