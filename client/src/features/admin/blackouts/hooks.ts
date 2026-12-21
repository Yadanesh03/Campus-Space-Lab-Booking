import type {
  BlackoutDto,
  BlackoutPreviewResponse,
  CreateBlackoutRequest,
  CreateBlackoutResponse,
  Paginated,
} from '@campusspace/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api, normalizeError } from '../../../lib/api';
import { bookingKeys } from '../../bookings/hooks';

export const blackoutKeys = {
  all: ['blackouts'] as const,
  list: (page: number) => [...blackoutKeys.all, 'list', page] as const,
};

export function useBlackouts(page: number) {
  return useQuery({
    queryKey: blackoutKeys.list(page),
    queryFn: async () =>
      (await api.get<Paginated<BlackoutDto>>('/blackouts', { params: { page, limit: 20 } })).data,
    placeholderData: keepPreviousData,
  });
}

/** Dry run: which bookings would this blackout cancel? */
export function usePreviewBlackout() {
  return useMutation({
    mutationFn: async (body: CreateBlackoutRequest) =>
      (await api.post<BlackoutPreviewResponse>('/blackouts/preview', body)).data.affected,
  });
}

export function useCreateBlackout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateBlackoutRequest) =>
      (await api.post<CreateBlackoutResponse>('/blackouts', body)).data,
    onSuccess: async ({ cancelled }) => {
      toast.success(
        cancelled === 0
          ? 'Blackout created'
          : `Blackout created; ${cancelled} booking${cancelled === 1 ? '' : 's'} cancelled`,
      );
      await client.invalidateQueries({ queryKey: blackoutKeys.all });
      await client.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}

export function useDeleteBlackout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/blackouts/${id}`);
    },
    onSuccess: async () => {
      toast.success('Blackout lifted');
      await client.invalidateQueries({ queryKey: blackoutKeys.all });
    },
    onError: (error) => {
      toast.error(normalizeError(error).message);
    },
  });
}
