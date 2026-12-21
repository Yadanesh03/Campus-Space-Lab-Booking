import {
  Roles,
  type BuildingsResponse,
  type CreateRoomRequest,
  type Paginated,
  type RoomDto,
  type RoomResponse,
  type RoomScheduleResponse,
  type UpdateRoomRequest,
} from '@campusspace/shared';
import type { Request } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { currentUser } from '../middleware/auth';
import type { AvailabilityQueryInput, RoomListQueryInput } from '../schemas/room.schema';
import type { ScheduleQueryInput } from '../schemas/booking.schema';
import * as availability from '../services/availability.service';
import * as schedule from '../services/schedule.service';
import * as rooms from '../services/room.service';

type IdParams = { id: string };
type NoParams = Request['params'];

function viewerOf(req: Pick<Request, 'user'>): rooms.RoomViewer {
  return { isAdmin: currentUser(req).role === Roles.ADMIN };
}

export const list = asyncHandler<NoParams, Paginated<RoomDto>, unknown, RoomListQueryInput>(
  async (req, res) => {
    res.json(await rooms.listRooms(req.query, viewerOf(req)));
  },
);

export const buildings = asyncHandler<NoParams, BuildingsResponse>(async (_req, res) => {
  res.json({ buildings: await rooms.listBuildings() });
});

export const get = asyncHandler<IdParams, RoomResponse>(async (req, res) => {
  res.json({ room: await rooms.getRoom(req.params.id, viewerOf(req)) });
});

export const create = asyncHandler<NoParams, RoomResponse, CreateRoomRequest>(async (req, res) => {
  res.status(201).json({ room: await rooms.createRoom(req.body) });
});

export const update = asyncHandler<IdParams, RoomResponse, UpdateRoomRequest>(async (req, res) => {
  res.json({ room: await rooms.updateRoom(req.params.id, req.body) });
});

export const deactivate = asyncHandler<IdParams>(async (req, res) => {
  await rooms.deactivateRoom(req.params.id);
  res.status(204).end();
});

export const available = asyncHandler<
  NoParams,
  Paginated<RoomDto>,
  unknown,
  AvailabilityQueryInput
>(async (req, res) => {
  res.json(await availability.findAvailableRooms(currentUser(req), req.query));
});

export const roomSchedule = asyncHandler<
  IdParams,
  RoomScheduleResponse,
  unknown,
  ScheduleQueryInput
>(async (req, res) => {
  res.json(await schedule.getRoomSchedule(currentUser(req), req.params.id, req.query));
});
