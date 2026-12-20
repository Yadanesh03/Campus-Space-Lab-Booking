import type { CreateRoomRequest } from '@campusspace/shared';
import { Room } from '../../src/models/room.model';

let counter = 0;

/** Inserts a room directly; defaults to an active 30-seat ROOM in "Main Block". */
export async function createRoom(
  overrides: Partial<CreateRoomRequest> & { isActive?: boolean } = {},
) {
  counter += 1;
  return Room.create({
    name: `Room ${counter}`,
    type: 'ROOM',
    building: 'Main Block',
    capacity: 30,
    features: [],
    equipment: [],
    ...overrides,
  });
}
