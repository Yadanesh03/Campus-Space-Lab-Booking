import { z } from 'zod';
import { objectId, PaginationQuery, queryBoolean } from './common.schema';

const instant = (field: string) =>
  z.iso
    .datetime({ offset: true, message: `${field} must be an ISO 8601 date-time with a time zone` })
    .transform((value) => new Date(value));

/** A blackout closes exactly one room (`roomId`) or one whole building (`building`). */
export const BlackoutBody = z
  .strictObject({
    roomId: objectId.optional(),
    building: z.string().trim().min(1, 'Building is required').max(80).optional(),
    start: instant('Start'),
    end: instant('End'),
    reason: z
      .string()
      .trim()
      .min(3, 'Give a reason of at least 3 characters')
      .max(200, 'Reason must be at most 200 characters'),
  })
  .superRefine((body, ctx) => {
    if (body.roomId && body.building) {
      ctx.addIssue({
        code: 'custom',
        path: ['building'],
        message: 'Choose either a room or a building, not both',
      });
    } else if (!body.roomId && !body.building) {
      ctx.addIssue({ code: 'custom', path: ['roomId'], message: 'Choose a room or a building' });
    }
  });

export const BlackoutListQuery = PaginationQuery.extend({
  upcoming: queryBoolean.default(true),
});

export type BlackoutBodyInput = z.infer<typeof BlackoutBody>;
export type BlackoutListQueryInput = z.infer<typeof BlackoutListQuery>;
