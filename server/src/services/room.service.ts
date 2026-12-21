import {
  ErrorCodes,
  RoomTypes,
  type CreateRoomRequest,
  type Paginated,
  type RoomDto,
  type UpdateRoomRequest,
} from '@campusspace/shared';
import mongoose, { type QueryFilter } from 'mongoose';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError';
import { paginate } from '../lib/pagination';
import { Room, ROOM_NAME_COLLATION, toRoomDto, type RoomFields } from '../models/room.model';
import type { RoomListQueryInput } from '../schemas/room.schema';

const ROOM_NOT_FOUND = 'Room not found';

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function nameTaken(building: string): ConflictError {
  const message = `A room with this name already exists in ${building}`;
  return new ConflictError(message, ErrorCodes.ROOM_NAME_TAKEN, [
    { path: 'name', message, location: 'body' },
  ]);
}

function isDuplicateKey(err: unknown): boolean {
  return err instanceof mongoose.mongo.MongoServerError && err.code === 11000;
}

/** Equipment describes lab apparatus; a plain room must not list any. */
function assertEquipmentAllowed(type: RoomFields['type'], equipment: readonly string[]): void {
  if (type === RoomTypes.ROOM && equipment.length > 0) {
    throw new ValidationError(undefined, [
      { path: 'equipment', message: 'Only labs can list equipment', location: 'body' },
    ]);
  }
}

async function assertNameFree(name: string, building: string, exceptId?: string): Promise<void> {
  const clash = await Room.findOne({
    name,
    building,
    ...(exceptId && { _id: { $ne: exceptId } }),
  })
    .collation(ROOM_NAME_COLLATION)
    .select('_id')
    .lean();
  if (clash) throw nameTaken(building);
}

export interface RoomViewer {
  isAdmin: boolean;
}

export type RoomCriteria = Pick<
  RoomListQueryInput,
  'type' | 'building' | 'minCapacity' | 'features' | 'q'
>;

/** The catalogue filters shared by the room list and the availability search. */
export function roomCriteriaFilter(
  criteria: RoomCriteria,
  { includeInactive }: { includeInactive: boolean },
): QueryFilter<RoomFields> {
  const filter: QueryFilter<RoomFields> = {};
  if (!includeInactive) filter.isActive = true;
  if (criteria.type) filter.type = criteria.type;
  if (criteria.building) filter.building = criteria.building;
  if (criteria.minCapacity) filter.capacity = { $gte: criteria.minCapacity };
  if (criteria.features?.length) filter.features = { $all: criteria.features };
  if (criteria.q) filter.name = { $regex: escapeRegex(criteria.q), $options: 'i' };
  return filter;
}

/** Sort for every room listing. */
export const ROOM_SORT = { building: 1, name: 1 } as const;

export async function listRooms(
  query: RoomListQueryInput,
  viewer: RoomViewer,
): Promise<Paginated<RoomDto>> {
  // Deactivated rooms are only ever visible to admins who ask for them.
  const filter = roomCriteriaFilter(query, {
    includeInactive: viewer.isAdmin && query.includeInactive === true,
  });
  return paginate(Room, filter, query, { sort: ROOM_SORT }, toRoomDto);
}

export async function getRoom(id: string, viewer: RoomViewer): Promise<RoomDto> {
  const room = await Room.findById(id).lean();
  if (!room || (!room.isActive && !viewer.isAdmin)) throw new NotFoundError(ROOM_NOT_FOUND);
  return toRoomDto(room);
}

/** Buildings that currently have at least one active room, for filter dropdowns. */
export async function listBuildings(): Promise<string[]> {
  const buildings = await Room.distinct('building', { isActive: true });
  return buildings.sort((a, b) => a.localeCompare(b));
}

export async function createRoom(input: CreateRoomRequest): Promise<RoomDto> {
  const equipment = input.equipment ?? [];
  assertEquipmentAllowed(input.type, equipment);
  await assertNameFree(input.name, input.building);
  try {
    const room = await Room.create({ ...input, features: input.features ?? [], equipment });
    return toRoomDto(room);
  } catch (err) {
    if (isDuplicateKey(err)) throw nameTaken(input.building);
    throw err;
  }
}

export async function updateRoom(id: string, changes: UpdateRoomRequest): Promise<RoomDto> {
  const room = await Room.findById(id);
  if (!room) throw new NotFoundError(ROOM_NOT_FOUND);

  // Rules are checked against the room as it will be after the update.
  const next = {
    name: changes.name ?? room.name,
    building: changes.building ?? room.building,
    type: changes.type ?? room.type,
    equipment: changes.equipment ?? room.equipment,
  };
  assertEquipmentAllowed(next.type, next.equipment);
  if (changes.name !== undefined || changes.building !== undefined) {
    await assertNameFree(next.name, next.building, id);
  }

  room.set(changes);
  try {
    await room.save();
  } catch (err) {
    if (isDuplicateKey(err)) throw nameTaken(next.building);
    throw err;
  }
  return toRoomDto(room);
}

/** Soft delete. Idempotent: deactivating an inactive room is a no-op. */
export async function deactivateRoom(id: string): Promise<void> {
  const result = await Room.updateOne({ _id: id }, { isActive: false });
  if (result.matchedCount === 0) throw new NotFoundError(ROOM_NOT_FOUND);
}
