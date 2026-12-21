import type { BlackoutDto, BlackoutScope } from '@campusspace/shared';
import mongoose, { type Types } from 'mongoose';

export interface BlackoutFields {
  scope: BlackoutScope;
  /** Set for ROOM blackouts, null for BUILDING ones. */
  room: Types.ObjectId | null;
  /**
   * The building closed. For ROOM blackouts it is the room's building at creation time and
   * is only used for display; matching uses `room`.
   */
  building: string;
  start: Date;
  end: Date;
  reason: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const blackoutSchema = new mongoose.Schema<BlackoutFields>(
  {
    scope: { type: String, enum: ['ROOM', 'BUILDING'], required: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', default: null },
    building: { type: String, required: true, trim: true, maxlength: 80 },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 200 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// "Is this room blacked out between start and end?" is asked on every booking, as
// { room, start < e, end > s } or { scope: BUILDING, building, start < e, end > s }.
blackoutSchema.index({ room: 1, start: 1, end: 1 });
blackoutSchema.index({ scope: 1, building: 1, start: 1, end: 1 });
// Admin list of upcoming blackouts.
blackoutSchema.index({ end: 1, start: 1 });

export const Blackout = mongoose.model<BlackoutFields>('Blackout', blackoutSchema);

export interface PopulatedBlackout extends Omit<BlackoutFields, 'room' | 'createdBy'> {
  _id: Types.ObjectId;
  room: { _id: Types.ObjectId; name: string; building: string } | null;
  createdBy: { _id: Types.ObjectId; name: string } | null;
}

export const BLACKOUT_POPULATE = [
  { path: 'room', select: 'name building' },
  { path: 'createdBy', select: 'name' },
];

export function toBlackoutDto(blackout: PopulatedBlackout): BlackoutDto {
  return {
    id: blackout._id.toString(),
    scope: blackout.scope,
    room: blackout.room
      ? {
          id: blackout.room._id.toString(),
          name: blackout.room.name,
          building: blackout.room.building,
        }
      : null,
    building: blackout.building,
    start: blackout.start.toISOString(),
    end: blackout.end.toISOString(),
    reason: blackout.reason,
    createdBy: blackout.createdBy
      ? { id: blackout.createdBy._id.toString(), name: blackout.createdBy.name }
      : null,
    createdAt: blackout.createdAt.toISOString(),
  };
}
