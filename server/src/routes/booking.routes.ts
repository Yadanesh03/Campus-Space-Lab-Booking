import { Roles } from '@campusspace/shared';
import { Router } from 'express';
import * as bookings from '../controllers/booking.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  AdminBookingsQuery,
  ApproveBookingBody,
  CancelBookingBody,
  CreateBookingBody,
  MyBookingsQuery,
  RejectBookingBody,
} from '../schemas/booking.schema';
import { IdParams } from '../schemas/common.schema';

export const bookingRouter = Router();

const adminOnly = requireRole(Roles.ADMIN);

bookingRouter.use(requireAuth);

bookingRouter.get('/policy', bookings.policy);
bookingRouter.get('/mine', validate({ query: MyBookingsQuery }), bookings.listMine);
bookingRouter.get('/', adminOnly, validate({ query: AdminBookingsQuery }), bookings.listAll);
bookingRouter.post('/', validate({ body: CreateBookingBody }), bookings.create);
bookingRouter.get('/:id', validate({ params: IdParams }), bookings.detail);

bookingRouter.post(
  '/:id/approve',
  adminOnly,
  validate({ params: IdParams, body: ApproveBookingBody }),
  bookings.approve,
);
bookingRouter.post(
  '/:id/reject',
  adminOnly,
  validate({ params: IdParams, body: RejectBookingBody }),
  bookings.reject,
);
bookingRouter.post(
  '/:id/cancel',
  validate({ params: IdParams, body: CancelBookingBody }),
  bookings.cancel,
);
