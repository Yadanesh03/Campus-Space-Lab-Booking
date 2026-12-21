import { BOOKING_STATUSES } from '@campusspace/shared';
import { z } from 'zod';
import { objectId, PaginationQuery, queryBoolean } from './common.schema';

/** ISO 8601 with an explicit offset or Z, so the instant is never ambiguous. */
const instant = (field: string) =>
  z.iso
    .datetime({ offset: true, message: `${field} must be an ISO 8601 date-time with a time zone` })
    .transform((value) => new Date(value));

const status = z.enum(BOOKING_STATUSES);

export const CreateBookingBody = z.strictObject({
  roomId: objectId,
  start: instant('Start'),
  end: instant('End'),
  purpose: z
    .string()
    .trim()
    .min(3, 'Purpose must be at least 3 characters')
    .max(200, 'Purpose must be at most 200 characters'),
});

const reason = z.string().trim().max(500, 'Reason must be at most 500 characters');

export const ApproveBookingBody = z.strictObject({
  reason: reason.optional().transform((value) => value || null),
});

export const RejectBookingBody = z.strictObject({
  reason: reason.min(3, 'Give a reason of at least 3 characters'),
});

export const CancelBookingBody = z
  .strictObject({ reason: reason.optional().transform((value) => value || null) })
  .default({ reason: null });

export const MyBookingsQuery = PaginationQuery.extend({
  scope: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
  status: status.optional(),
});

export const AdminBookingsQuery = PaginationQuery.extend({
  status: status.optional(),
  roomId: objectId.optional(),
  userId: objectId.optional(),
  from: instant('From').optional(),
  to: instant('To').optional(),
}).refine((q) => !q.from || !q.to || q.from < q.to, {
  message: '"from" must be before "to"',
  path: ['to'],
});

export const NotificationsQuery = PaginationQuery.extend({
  unreadOnly: queryBoolean.optional(),
});

export type CreateBookingInput = z.infer<typeof CreateBookingBody>;
export type MyBookingsQueryInput = z.infer<typeof MyBookingsQuery>;
export type AdminBookingsQueryInput = z.infer<typeof AdminBookingsQuery>;
export type NotificationsQueryInput = z.infer<typeof NotificationsQuery>;
