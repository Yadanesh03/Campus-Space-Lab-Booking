import {
  ROOM_FEATURES,
  ROOM_TYPES,
  type RoomDto,
  type RoomFeature,
  type RoomType,
} from '@campusspace/shared';
import mongoose, { type Types } from 'mongoose';

/** Case-insensitive comparison for room names within a building. */
export const ROOM_NAME_COLLATION = { locale: 'en', strength: 2 } as const;

export interface RoomFields {
  name: string;
  type: RoomType;
  building: string;
  capacity: number;
  features: RoomFeature[];
  equipment: string[];
  isActive: boolean;
  lockVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const roomSchema = new mongoose.Schema<RoomFields>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    type: { type: String, enum: ROOM_TYPES, required: true },
    building: { type: String, required: true, trim: true, maxlength: 80 },
    capacity: { type: Number, required: true, min: 1, max: 1000 },
    features: { type: [{ type: String, enum: ROOM_FEATURES }], default: [] },
    equipment: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    // Soft delete: deactivated rooms disappear from listings but keep their booking history.
    isActive: { type: Boolean, required: true, default: true },
    // Incremented inside every booking transaction for this room. Concurrent transactions
    // writing the same document conflict, so overlapping bookings serialise (see DECISIONS).
    lockVersion: { type: Number, required: true, default: 0, select: false },
  },
  { timestamps: true },
);

// One name per building, compared case-insensitively ("Lab 1" == "lab 1").
roomSchema.index({ building: 1, name: 1 }, { unique: true, collation: ROOM_NAME_COLLATION });
// Listing / availability filters: equality fields first, then the capacity range.
roomSchema.index({ isActive: 1, type: 1, building: 1, capacity: 1 });

export const Room = mongoose.model<RoomFields>('Room', roomSchema);

export function toRoomDto(room: RoomFields & { _id: Types.ObjectId }): RoomDto {
  return {
    id: room._id.toString(),
    name: room.name,
    type: room.type,
    building: room.building,
    capacity: room.capacity,
    features: [...room.features],
    equipment: [...room.equipment],
    isActive: room.isActive,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
  };
}
