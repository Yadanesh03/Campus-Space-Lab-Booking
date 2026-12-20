import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import { healthy, makeUser, mockApi, sessionRoutes } from '../test/mockApi';
import { renderRoute } from '../test/renderWithProviders';

describe('app shell', () => {
  it('renders the layout and the home page with API status for a signed-in user', async () => {
    mockApi({ get: sessionRoutes(makeUser()) });
    renderRoute('/');

    expect(screen.getByRole('link', { name: 'CampusSpace' })).toBeInTheDocument();
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Welcome, Sara Student' })).toBeInTheDocument();
    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.getByText('Asia/Kolkata')).toBeInTheDocument();
  });

  it('shows an error state with retry when the API status check fails', async () => {
    let calls = 0;
    mockApi({
      get: {
        ...sessionRoutes(makeUser()),
        '/health': () => {
          calls += 1;
          if (calls === 1) throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server.');
          return healthy;
        },
      },
    });
    renderRoute('/');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Cannot reach the server.');

    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('connected')).toBeInTheDocument();
  });

  it('shows sign-in and register links to anonymous visitors', async () => {
    mockApi({ get: sessionRoutes(null) });
    renderRoute('/register');
    const header = await screen.findByRole('banner');
    expect(await within(header).findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(within(header).getByRole('link', { name: 'Register' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('renders the not-found page for unknown routes', () => {
    mockApi({ get: sessionRoutes(null) });
    renderRoute('/no/such/page');
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to home/i })).toHaveAttribute('href', '/');
  });
});
