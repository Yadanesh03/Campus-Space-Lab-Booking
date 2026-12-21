import { Roles } from '@campusspace/shared';
import { Router } from 'express';
import * as rooms from '../controllers/room.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { ScheduleQuery } from '../schemas/booking.schema';
import { IdParams } from '../schemas/common.schema';
import {
  AvailabilityQuery,
  CreateRoomBody,
  RoomListQuery,
  UpdateRoomBody,
} from '../schemas/room.schema';

export const roomRouter = Router();

const adminOnly = requireRole(Roles.ADMIN);

roomRouter.use(requireAuth);

roomRouter.get('/', validate({ query: RoomListQuery }), rooms.list);
roomRouter.get('/buildings', rooms.buildings);
// Rooms free for a whole time range; before '/:id' so it is not read as an id.
roomRouter.get('/available', validate({ query: AvailabilityQuery }), rooms.available);
roomRouter.get('/:id', validate({ params: IdParams }), rooms.get);
roomRouter.get(
  '/:id/schedule',
  validate({ params: IdParams, query: ScheduleQuery }),
  rooms.roomSchedule,
);

roomRouter.post('/', adminOnly, validate({ body: CreateRoomBody }), rooms.create);
roomRouter.patch(
  '/:id',
  adminOnly,
  validate({ params: IdParams, body: UpdateRoomBody }),
  rooms.update,
);
roomRouter.delete('/:id', adminOnly, validate({ params: IdParams }), rooms.deactivate);
