import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import {
  makeBooking,
  makePolicy,
  makeUser,
  mockApi,
  page,
  sessionRoutes,
} from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

const admin = makeUser({ id: '665f1c2e8b3e4a00cccc0001', name: 'Asha Admin', role: 'ADMIN' });
const request = makeBooking({
  status: 'PENDING',
  room: { id: 'r1', name: 'Chemistry Lab', building: 'Science Block', type: 'LAB' },
});

const adminGets = {
  ...sessionRoutes(admin),
  '/bookings/policy': () =>
    makePolicy({
      role: 'ADMIN',
      maxHoursPerDay: null,
      maxAdvanceDays: null,
      approvalRequiredFor: [],
    }),
  '/bookings': () => page([request]),
};

describe('ApprovalsPage', () => {
  it('lists pending requests with the requester', async () => {
    const { get } = mockApi({ get: adminGets });
    renderRoute('/admin/approvals');
    const item = (await screen.findByRole('link', { name: 'Chemistry Lab' })).closest('li')!;
    expect(within(item).getByText(/Sara Student \(student@campus\.test\)/)).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/bookings', {
      params: { status: 'PENDING', page: 1, limit: 10 },
    });
  });

  it('approves with an optional note', async () => {
    const { post } = mockApi({
      get: adminGets,
      post: {
        [`/bookings/${request.id}/approve`]: () => ({
          booking: { ...request, status: 'APPROVED' },
        }),
      },
    });
    renderRoute('/admin/approvals');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Confirm approval' }));
    expect(post).toHaveBeenCalledWith(`/bookings/${request.id}/approve`, {});
  });

  it('requires a reason to reject', async () => {
    const { post } = mockApi({
      get: adminGets,
      post: {
        [`/bookings/${request.id}/reject`]: () => ({ booking: { ...request, status: 'REJECTED' } }),
      },
    });
    renderRoute('/admin/approvals');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Reject' }));
    await user.click(screen.getByRole('button', { name: 'Confirm rejection' }));
    expect(screen.getByLabelText('Reason (required)')).toHaveAccessibleDescription(
      'Give a reason of at least 3 characters',
    );
    expect(post).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Reason (required)'), 'Lab under maintenance');
    await user.click(screen.getByRole('button', { name: 'Confirm rejection' }));
    expect(post).toHaveBeenCalledWith(`/bookings/${request.id}/reject`, {
      reason: 'Lab under maintenance',
    });
  });

  it('toasts a 409 when someone else already decided', async () => {
    mockApi({
      get: adminGets,
      post: {
        [`/bookings/${request.id}/approve`]: () => {
          throw new ApiError(
            409,
            'INVALID_STATUS_TRANSITION',
            'A rejected booking cannot be approved',
          );
        },
      },
    });
    renderRoute('/admin/approvals');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Confirm approval' }));
    expect(await screen.findByText('A rejected booking cannot be approved')).toBeInTheDocument();
  });

  it('shows an empty queue', async () => {
    mockApi({ get: { ...adminGets, '/bookings': () => page([]) } });
    renderRoute('/admin/approvals');
    expect(await screen.findByText('No pending requests')).toBeInTheDocument();
  });

  it('is admin-only and appears in the admin nav', async () => {
    mockApi({ get: sessionRoutes(makeUser()) });
    renderRoute('/admin/approvals');
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'My bookings' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Approvals' })).not.toBeInTheDocument();
  });
});

describe('AllBookingsPage', () => {
  it('filters by status through the URL', async () => {
    const { get } = mockApi({ get: adminGets });
    const { router } = renderRoute('/admin/bookings');
    await screen.findByRole('link', { name: 'Chemistry Lab' });

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'CANCELLED');
    expect(router.state.location.search).toBe('?status=CANCELLED');
    expect(get).toHaveBeenCalledWith('/bookings', {
      params: { status: 'CANCELLED', page: 1, limit: 20 },
    });
  });
});
