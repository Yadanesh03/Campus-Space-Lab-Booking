import type {
  AvailabilityQuery,
  BuildingsResponse,
  CreateRoomRequest,
  Paginated,
  RoomDto,
  RoomListQuery,
  RoomResponse,
  UpdateRoomRequest,
} from '@campusspace/shared';
import { api } from '../../lib/api';

export async function fetchRooms(query: RoomListQuery): Promise<Paginated<RoomDto>> {
  return (await api.get<Paginated<RoomDto>>('/rooms', { params: query })).data;
}

export async function fetchRoom(id: string): Promise<RoomDto> {
  return (await api.get<RoomResponse>(`/rooms/${id}`)).data.room;
}

export async function fetchBuildings(): Promise<string[]> {
  return (await api.get<BuildingsResponse>('/rooms/buildings')).data.buildings;
}

export async function createRoom(body: CreateRoomRequest): Promise<RoomDto> {
  return (await api.post<RoomResponse>('/rooms', body)).data.room;
}

export async function updateRoom(id: string, body: UpdateRoomRequest): Promise<RoomDto> {
  return (await api.patch<RoomResponse>(`/rooms/${id}`, body)).data.room;
}

export async function deactivateRoom(id: string): Promise<void> {
  await api.delete(`/rooms/${id}`);
}

export async function fetchAvailableRooms(query: AvailabilityQuery): Promise<Paginated<RoomDto>> {
  return (await api.get<Paginated<RoomDto>>('/rooms/available', { params: query })).data;
}
