import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api';
import { createQueryClient } from '../../lib/queryClient';
import { makeUser, mockApi, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';
import { authKeys, handleSessionExpired } from './hooks';

describe('session lifecycle', () => {
  it('shows the user and role in the header, and signs out back to the login page', async () => {
    const { post } = mockApi({
      get: sessionRoutes(makeUser({ name: 'Asha Admin', role: 'ADMIN' })),
      post: { '/auth/logout': () => undefined },
    });
    const { router } = renderRoute('/');

    expect(await screen.findByText('Asha Admin')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(post).toHaveBeenCalledWith('/auth/logout');
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('treats any UNAUTHORIZED response as an expired session', async () => {
    const onUnauthorized = vi.fn();
    const client = createQueryClient({ onUnauthorized });

    await client
      .fetchQuery({
        queryKey: ['rooms'],
        queryFn: () => Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'Authentication required')),
        retry: false,
      })
      .catch(() => undefined);

    expect(onUnauthorized).toHaveBeenCalledWith(client);
  });

  it('does not treat a failed login (INVALID_CREDENTIALS) as an expired session', async () => {
    const onUnauthorized = vi.fn();
    const client = createQueryClient({ onUnauthorized });

    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () =>
          Promise.reject(new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')),
      })
      .execute(undefined)
      .catch(() => undefined);

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('signs the user out locally and drops cached data when the session expires', async () => {
    const client = createQueryClient();
    client.setQueryData(authKeys.me, makeUser());
    client.setQueryData(['bookings', 'mine'], ['private data']);

    handleSessionExpired(client);

    await waitFor(() => expect(client.getQueryData(authKeys.me)).toBeNull());
    expect(client.getQueryData(['bookings', 'mine'])).toBeUndefined();
  });
});
