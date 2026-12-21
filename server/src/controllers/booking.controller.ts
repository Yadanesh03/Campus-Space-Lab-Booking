import type {
  BookingDetailResponse,
  BookingDto,
  BookingPolicyResponse,
  BookingResponse,
  Paginated,
} from '@campusspace/shared';
import type { Request, RequestHandler } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { currentUser } from '../middleware/auth';
import type {
  AdminBookingsQueryInput,
  CreateBookingInput,
  MyBookingsQueryInput,
} from '../schemas/booking.schema';
import * as bookings from '../services/booking.service';

type IdParams = { id: string };
type NoParams = Request['params'];

export const policy: RequestHandler = (req, res) => {
  const body: BookingPolicyResponse = bookings.getBookingPolicy(currentUser(req));
  res.json(body);
};

export const create = asyncHandler<NoParams, BookingResponse, CreateBookingInput>(
  async (req, res) => {
    const booking = await bookings.createBooking(currentUser(req), req.body);
    res.status(201).json({ booking });
  },
);

export const listMine = asyncHandler<
  NoParams,
  Paginated<BookingDto>,
  unknown,
  MyBookingsQueryInput
>(async (req, res) => {
  res.json(await bookings.listMyBookings(currentUser(req), req.query));
});

export const listAll = asyncHandler<
  NoParams,
  Paginated<BookingDto>,
  unknown,
  AdminBookingsQueryInput
>(async (req, res) => {
  res.json(await bookings.listAllBookings(req.query));
});

export const detail = asyncHandler<IdParams, BookingDetailResponse>(async (req, res) => {
  res.json(await bookings.getBookingDetail(currentUser(req), req.params.id));
});

export const approve = asyncHandler<IdParams, BookingResponse, { reason: string | null }>(
  async (req, res) => {
    const booking = await bookings.approveBooking(currentUser(req), req.params.id, req.body.reason);
    res.json({ booking });
  },
);

export const reject = asyncHandler<IdParams, BookingResponse, { reason: string }>(
  async (req, res) => {
    const booking = await bookings.rejectBooking(currentUser(req), req.params.id, req.body.reason);
    res.json({ booking });
  },
);

export const cancel = asyncHandler<IdParams, BookingResponse, { reason: string | null }>(
  async (req, res) => {
    const booking = await bookings.cancelBooking(currentUser(req), req.params.id, req.body.reason);
    res.json({ booking });
  },
);
