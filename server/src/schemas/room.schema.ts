import {
  ROOM_FEATURES,
  ROOM_TYPES,
  type CreateRoomRequest,
  type UpdateRoomRequest,
} from '@campusspace/shared';
import { z } from 'zod';
import { listParam, PaginationQuery, queryBoolean } from './common.schema';

const name = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(80, 'Name must be at most 80 characters');
const building = z
  .string()
  .trim()
  .min(1, 'Building is required')
  .max(80, 'Building must be at most 80 characters');
const capacity = z
  .number('Capacity must be a number')
  .int('Capacity must be a whole number')
  .min(1, 'Capacity must be at least 1')
  .max(1000, 'Capacity must be at most 1000');
const type = z.enum(ROOM_TYPES, 'Type must be ROOM or LAB');
const feature = z.enum(ROOM_FEATURES, `Unknown feature (allowed: ${ROOM_FEATURES.join(', ')})`);

/** Duplicates are removed; order is kept. */
const features = z
  .array(feature)
  .max(ROOM_FEATURES.length)
  .transform((list) => [...new Set(list)]);
const equipment = z
  .array(z.string().trim().min(1, 'Equipment entries cannot be empty').max(80))
  .max(50, 'At most 50 equipment entries')
  .transform((list) => [...new Set(list)]);

export const CreateRoomBody = z.strictObject({
  name,
  type,
  building,
  capacity,
  features: features.default([]),
  equipment: equipment.default([]),
}) satisfies z.ZodType<CreateRoomRequest>;

export const UpdateRoomBody = z
  .strictObject({
    name: name.optional(),
    type: type.optional(),
    building: building.optional(),
    capacity: capacity.optional(),
    features: features.optional(),
    equipment: equipment.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (body: UpdateRoomRequest) => Object.keys(body).length > 0,
    'Provide at least one field to update',
  );

export const RoomListQuery = PaginationQuery.extend({
  type: type.optional(),
  building: z.string().trim().min(1).max(80).optional(),
  minCapacity: z.coerce.number().int().min(1).max(1000).optional(),
  features: listParam(feature).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  includeInactive: queryBoolean.optional(),
});

const instant = (field: string) =>
  z.iso
    .datetime({ offset: true, message: `${field} must be an ISO 8601 date-time with a time zone` })
    .transform((value) => new Date(value));

export const AvailabilityQuery = RoomListQuery.omit({ includeInactive: true }).extend({
  start: instant('Start'),
  end: instant('End'),
});

export type RoomListQueryInput = z.infer<typeof RoomListQuery>;
export type AvailabilityQueryInput = z.infer<typeof AvailabilityQuery>;
