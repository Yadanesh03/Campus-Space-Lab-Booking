import type { UserDto } from '@campusspace/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import * as authApi from './api';

export const authKeys = {
  me: ['auth', 'me'] as const,
};

/**
 * Auth state lives in the TanStack Query cache under {@link authKeys.me}:
 * `undefined` while loading, `null` when signed out, a user when signed in.
 */
export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: authApi.fetchCurrentUser,
    staleTime: Infinity,
  });
}

/** Drops every cached query (they may belong to the previous user) and records the new user. */
function startSession(client: QueryClient, user: UserDto | null): void {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.me[0] });
  client.setQueryData(authKeys.me, user);
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (user) => {
      startSession(client, user);
      toast.success(`Welcome back, ${user.name}`);
    },
  });
}

export function useRegister() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: authApi.register,
    onSuccess: (user) => {
      startSession(client, user);
      toast.success('Your account is ready');
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    // Even if the request fails, forget the session locally; the cookie is httpOnly anyway.
    onSettled: () => {
      startSession(client, null);
    },
    onSuccess: () => toast.success('Signed out'),
  });
}

/**
 * Called when any request fails with 401 UNAUTHORIZED (expired or revoked session).
 * Marks the user signed out, which sends protected routes to the login page.
 */
export function handleSessionExpired(client: QueryClient): void {
  const wasSignedIn = client.getQueryData<UserDto | null>(authKeys.me);
  if (!wasSignedIn) return;
  startSession(client, null);
  toast.error('Your session has expired. Please sign in again.', { id: 'session-expired' });
}
