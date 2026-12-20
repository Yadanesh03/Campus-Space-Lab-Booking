import type { RoomFeature, RoomType } from '@campusspace/shared';

export const FEATURE_LABELS: Record<RoomFeature, string> = {
  PROJECTOR: 'Projector',
  AC: 'Air conditioning',
  WHITEBOARD: 'Whiteboard',
  SMART_BOARD: 'Smart board',
  VIDEO_CONFERENCING: 'Video conferencing',
  SOUND_SYSTEM: 'Sound system',
  WHEELCHAIR_ACCESS: 'Wheelchair access',
};

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  ROOM: 'Room',
  LAB: 'Lab',
};
