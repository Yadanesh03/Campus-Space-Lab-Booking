import type { HealthResponse } from '@campusspace/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../lib/api';
import { renderRoute } from '../test/renderWithProviders';

const healthy: HealthResponse = {
  status: 'ok',
  uptimeSeconds: 12,
  database: 'connected',
  timezone: 'Asia/Kolkata',
};

describe('app shell', () => {
  it('renders the layout and the home page with API status', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: healthy });
    renderRoute('/');

    expect(screen.getByRole('link', { name: 'CampusSpace' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /welcome to campusspace/i })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/checking the api/i);
    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.getByText('Asia/Kolkata')).toBeInTheDocument();
  });

  it('shows an error state with retry when the API is unreachable', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server.'))
      .mockResolvedValueOnce({ data: healthy });
    renderRoute('/');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Cannot reach the server.');

    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('renders the not-found page for unknown routes', () => {
    renderRoute('/no/such/page');
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to home/i })).toHaveAttribute('href', '/');
  });
});
