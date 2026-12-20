import type { CreateRoomRequest } from '@campusspace/shared';
import { Room } from '../../models/room.model';
import type { Seeder } from './index';

type SeedRoom = CreateRoomRequest & { isActive?: boolean };

export const DEMO_ROOMS: SeedRoom[] = [
  // Main Block: lecture and seminar rooms
  {
    name: 'Lecture Hall A',
    type: 'ROOM',
    building: 'Main Block',
    capacity: 120,
    features: ['PROJECTOR', 'AC', 'SOUND_SYSTEM', 'WHEELCHAIR_ACCESS'],
  },
  {
    name: 'Seminar Room 101',
    type: 'ROOM',
    building: 'Main Block',
    capacity: 30,
    features: ['PROJECTOR', 'WHITEBOARD', 'AC'],
  },
  {
    name: 'Seminar Room 102',
    type: 'ROOM',
    building: 'Main Block',
    capacity: 24,
    features: ['WHITEBOARD'],
  },
  {
    name: 'Board Room',
    type: 'ROOM',
    building: 'Main Block',
    capacity: 12,
    features: ['VIDEO_CONFERENCING', 'SMART_BOARD', 'AC'],
  },
  // Science Block
  {
    name: 'Chemistry Lab',
    type: 'LAB',
    building: 'Science Block',
    capacity: 32,
    features: ['WHITEBOARD', 'WHEELCHAIR_ACCESS'],
    equipment: ['Fume hoods', 'Bunsen burners', 'Safety showers'],
  },
  {
    name: 'Physics Lab',
    type: 'LAB',
    building: 'Science Block',
    capacity: 28,
    features: ['WHITEBOARD', 'PROJECTOR'],
    equipment: ['Oscilloscopes', 'Optics benches', 'Signal generators'],
  },
  {
    name: 'Tutorial Room S1',
    type: 'ROOM',
    building: 'Science Block',
    capacity: 20,
    features: ['WHITEBOARD', 'AC'],
  },
  // Engineering Block
  {
    name: 'Computer Lab 1',
    type: 'LAB',
    building: 'Engineering Block',
    capacity: 40,
    features: ['PROJECTOR', 'AC', 'SMART_BOARD'],
    equipment: ['40 workstations', 'Linux and Windows images', 'Network printer'],
  },
  {
    name: 'Electronics Lab',
    type: 'LAB',
    building: 'Engineering Block',
    capacity: 24,
    features: ['WHITEBOARD', 'AC'],
    equipment: ['Soldering stations', 'Multimeters', 'Power supplies', 'FPGA kits'],
  },
  {
    name: 'Design Studio',
    type: 'ROOM',
    building: 'Engineering Block',
    capacity: 36,
    features: ['PROJECTOR', 'WHITEBOARD', 'VIDEO_CONFERENCING'],
  },
  {
    name: 'Old Drafting Room',
    type: 'ROOM',
    building: 'Engineering Block',
    capacity: 18,
    features: ['WHITEBOARD'],
    isActive: false,
  },
];

export const roomsSeeder: Seeder = {
  name: 'rooms',
  run: async () => (await Room.insertMany(DEMO_ROOMS)).length,
};
