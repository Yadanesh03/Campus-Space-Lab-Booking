import type { AvailabilityQuery, RoomListQuery, UpdateRoomRequest } from '@campusspace/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { normalizeError } from '../../lib/api';
import * as roomsApi from './api';

export const roomKeys = {
  all: ['rooms'] as const,
  lists: () => [...roomKeys.all, 'list'] as const,
  list: (query: RoomListQuery) => [...roomKeys.lists(), query] as const,
  detail: (id: string) => [...roomKeys.all, 'detail', id] as const,
  buildings: () => [...roomKeys.all, 'buildings'] as const,
  available: (query: AvailabilityQuery | null) => [...roomKeys.all, 'available', query] as const,
};

export function useRooms(query: RoomListQuery) {
  return useQuery({
    queryKey: roomKeys.list(query),
    queryFn: () => roomsApi.fetchRooms(query),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

/** Free rooms for a time range; idle until there is a complete query. */
export function useAvailableRooms(query: AvailabilityQuery | null) {
  return useQuery({
    queryKey: roomKeys.available(query),
    queryFn: () => roomsApi.fetchAvailableRooms(query!),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });
}

export function useRoom(id: string) {
  return useQuery({ queryKey: roomKeys.detail(id), queryFn: () => roomsApi.fetchRoom(id) });
}

export function useBuildings() {
  return useQuery({ queryKey: roomKeys.buildings(), queryFn: roomsApi.fetchBuildings });
}

export function useCreateRoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: roomsApi.createRoom,
    onSuccess: async (room) => {
      client.setQueryData(roomKeys.detail(room.id), room);
      toast.success(`${room.name} created`);
      await client.invalidateQueries({ queryKey: roomKeys.lists() });
      await client.invalidateQueries({ queryKey: roomKeys.buildings() });
    },
  });
}

export function useUpdateRoom(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateRoomRequest) => roomsApi.updateRoom(id, body),
    onSuccess: async (room) => {
      client.setQueryData(roomKeys.detail(room.id), room);
      await client.invalidateQueries({ queryKey: roomKeys.lists() });
      await client.invalidateQueries({ queryKey: roomKeys.buildings() });
    },
  });
}

/** Deactivate (soft delete) or restore, with toasts for both outcomes. */
export function useSetRoomActive() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; name: string; active: boolean }) => {
      if (active) await roomsApi.updateRoom(id, { isActive: true });
      else await roomsApi.deactivateRoom(id);
    },
    onSuccess: async (_result, { id, name, active }) => {
      toast.success(active ? `${name} restored` : `${name} deactivated`);
      await client.invalidateQueries({ queryKey: roomKeys.detail(id) });
      await client.invalidateQueries({ queryKey: roomKeys.lists() });
      await client.invalidateQueries({ queryKey: roomKeys.buildings() });
    },
    onError: (error) => {
      toast.error(normalizeError(error).message);
    },
  });
}
