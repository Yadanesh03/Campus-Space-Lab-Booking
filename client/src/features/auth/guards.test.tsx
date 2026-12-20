import type { Role } from '@campusspace/shared';
import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Providers } from '../../app/Providers';
import { ApiError } from '../../lib/api';
import { makeUser, mockApi, unauthorized } from '../../test/mockApi';
import { GuestOnly, RequireAuth } from './guards';

/** A tiny route table around the guards, independent of the real app's pages. */
function renderGuarded(path: string, roles?: Role[]) {
  const router = createMemoryRouter(
    [
      {
        element: <GuestOnly />,
        children: [{ path: '/login', element: <h1>Login form</h1> }],
      },
      {
        element: <RequireAuth roles={roles} />,
        children: [{ path: '/admin', element: <h1>Admin area</h1> }],
      },
    ],
    { initialEntries: [path] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <Providers client={client}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}

describe('RequireAuth', () => {
  it('shows a loading state while the session is being checked', () => {
    mockApi({ get: { '/auth/me': () => ({ user: makeUser() }) } });
    renderGuarded('/admin');
    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i);
  });

  it('redirects anonymous users to /login, remembering where they were going', async () => {
    mockApi({ get: { '/auth/me': unauthorized } });
    const router = renderGuarded('/admin?tab=rooms');
    expect(await screen.findByRole('heading', { name: 'Login form' })).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: '/admin?tab=rooms' });
  });

  it('shows access denied to a signed-in user without the required role', async () => {
    mockApi({ get: { '/auth/me': () => ({ user: makeUser({ role: 'STUDENT' }) }) } });
    renderGuarded('/admin', ['ADMIN']);
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(screen.queryByText('Admin area')).not.toBeInTheDocument();
  });

  it.each(['ADMIN', 'FACULTY'] as const)(
    'lets a %s through when that role is allowed',
    async (role) => {
      mockApi({ get: { '/auth/me': () => ({ user: makeUser({ role }) }) } });
      renderGuarded('/admin', ['ADMIN', 'FACULTY']);
      expect(await screen.findByRole('heading', { name: 'Admin area' })).toBeInTheDocument();
    },
  );

  it('offers a retry when the session check fails for another reason', async () => {
    let calls = 0;
    mockApi({
      get: {
        '/auth/me': () => {
          calls += 1;
          if (calls === 1) throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server.');
          return { user: makeUser() };
        },
      },
    });
    renderGuarded('/admin');

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: 'Admin area' })).toBeInTheDocument();
  });
});

describe('GuestOnly', () => {
  it('ignores off-site redirect targets', async () => {
    mockApi({ get: { '/auth/me': () => ({ user: makeUser() }) } });
    const router = createMemoryRouter(
      [
        { element: <GuestOnly />, children: [{ path: '/login', element: <h1>Login form</h1> }] },
        { path: '/', element: <h1>Home</h1> },
      ],
      { initialEntries: [{ pathname: '/login', state: { from: '//evil.example' } }] },
    );
    render(
      <Providers client={new QueryClient()}>
        <RouterProvider router={router} />
      </Providers>,
    );
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });
});
