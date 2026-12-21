import type { NotificationDto } from '@campusspace/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeUser, mockApi, page, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

const unread: NotificationDto = {
  id: 'n1',
  type: 'BOOKING_APPROVED',
  message: 'Your booking for Chemistry Lab on Wed 16 Jan 2030, 10:00–11:30 was approved.',
  bookingId: 'b1',
  read: false,
  createdAt: new Date().toISOString(),
};

const gets = {
  ...sessionRoutes(makeUser()),
  '/notifications/unread-count': () => ({ count: 2 }),
  '/notifications': () =>
    page([unread, { ...unread, id: 'n2', read: true, message: 'Older note' }]),
};

describe('NotificationBell', () => {
  it('shows the unread count and lists notifications on open', async () => {
    const { get } = mockApi({ get: gets });
    renderRoute('/');
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    expect(get).not.toHaveBeenCalledWith('/notifications', expect.anything());

    await userEvent.click(bell);
    expect(await screen.findByText(/was approved/)).toBeInTheDocument();
    expect(screen.getByText('Older note')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/notifications', { params: { limit: 10 } });
  });

  it('marks a notification read and opens its booking', async () => {
    const { post } = mockApi({
      get: gets,
      post: { '/notifications/n1/read': () => undefined },
    });
    const { router } = renderRoute('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    await user.click(await screen.findByRole('button', { name: /^Unread:\s*Your booking/ }));

    expect(post).toHaveBeenCalledWith('/notifications/n1/read');
    expect(router.state.location.pathname).toBe('/bookings/b1');
  });

  it('marks all as read', async () => {
    const { post } = mockApi({
      get: gets,
      post: { '/notifications/read-all': () => ({ updated: 2 }) },
    });
    renderRoute('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }));
    expect(post).toHaveBeenCalledWith('/notifications/read-all');
  });

  it('has no badge when everything is read', async () => {
    mockApi({ get: { ...gets, '/notifications/unread-count': () => ({ count: 0 }) } });
    renderRoute('/');
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });
});
