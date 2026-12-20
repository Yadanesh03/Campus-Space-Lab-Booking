import type { HealthResponse } from '@campusspace/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

export const healthKeys = {
  all: ['health'] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: healthKeys.all,
    queryFn: async () => (await api.get<HealthResponse>('/health')).data,
  });
}
