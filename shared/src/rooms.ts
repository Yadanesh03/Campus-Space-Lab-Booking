export const RoomTypes = {
  ROOM: 'ROOM',
  LAB: 'LAB',
} as const;

export type RoomType = (typeof RoomTypes)[keyof typeof RoomTypes];

export const ROOM_TYPES: readonly RoomType[] = [RoomTypes.ROOM, RoomTypes.LAB];

/**
 * Fixed catalogue of room features, so filters match reliably. Lab equipment, by contrast,
 * is free text because it varies too much to enumerate.
 */
export const ROOM_FEATURES = [
  'PROJECTOR',
  'AC',
  'WHITEBOARD',
  'SMART_BOARD',
  'VIDEO_CONFERENCING',
  'SOUND_SYSTEM',
  'WHEELCHAIR_ACCESS',
] as const;

export type RoomFeature = (typeof ROOM_FEATURES)[number];

export interface RoomDto {
  id: string;
  name: string;
  type: RoomType;
  building: string;
  capacity: number;
  features: RoomFeature[];
  /** Only labs carry equipment; always empty for rooms. */
  equipment: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRoomRequest {
  name: string;
  type: RoomType;
  building: string;
  capacity: number;
  features?: RoomFeature[];
  equipment?: string[];
}

/** Every field optional; `isActive: true` restores a deactivated room. */
export type UpdateRoomRequest = Partial<CreateRoomRequest> & { isActive?: boolean };

export interface RoomListQuery {
  page?: number;
  limit?: number;
  type?: RoomType;
  building?: string;
  minCapacity?: number;
  /** Rooms must have all of these. */
  features?: RoomFeature[];
  /** Case-insensitive match on the room name. */
  q?: string;
  /** Admins only: include deactivated rooms. */
  includeInactive?: boolean;
}

export interface RoomResponse {
  room: RoomDto;
}

export interface BuildingsResponse {
  buildings: string[];
}

/** Rooms free for the whole of [start, end): no active booking and no blackout. */
export interface AvailabilityQuery extends Omit<RoomListQuery, 'includeInactive'> {
  /** ISO 8601 with offset. */
  start: string;
  end: string;
}
