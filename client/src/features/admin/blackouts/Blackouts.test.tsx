import type { BlackoutDto } from '@campusspace/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../lib/api';
import {
  makeBooking,
  makePolicy,
  makeRoom,
  makeUser,
  mockApi,
  page,
  sessionRoutes,
} from '../../../test/mockApi';
import { renderRoute } from '../../../test/renderWithProviders';

const admin = makeUser({ id: '665f1c2e8b3e4a00cccc0001', name: 'Asha Admin', role: 'ADMIN' });
const room = makeRoom();
const blackout: BlackoutDto = {
  id: 'bo1',
  scope: 'BUILDING',
  room: null,
  building: 'Science Block',
  start: '2030-01-20T02:30:00.000Z',
  end: '2030-01-21T02:30:00.000Z',
  reason: 'Fire drill',
  createdBy: { id: admin.id, name: 'Asha Admin' },
  createdAt: '2030-01-01T00:00:00.000Z',
};

const gets = {
  ...sessionRoutes(admin),
  '/bookings/policy': () => makePolicy({ role: 'ADMIN' }),
  '/blackouts': () => page([blackout]),
  '/rooms': () => page([room]),
  '/rooms/buildings': () => ({ buildings: ['Main Block', 'Science Block'] }),
};

async function fillRoomBlackout() {
  const user = userEvent.setup();
  await screen.findByRole('option', { name: 'Seminar Room 101 (Main Block)' });
  await user.selectOptions(screen.getByLabelText('Room'), room.id);
  await user.type(screen.getByLabelText('Start date'), '2030-01-16');
  await user.selectOptions(screen.getByLabelText('Start time'), '08:00');
  await user.type(screen.getByLabelText('End date'), '2030-01-16');
  await user.selectOptions(screen.getByLabelText('End time'), '18:00');
  await user.type(screen.getByLabelText('Reason'), 'Maintenance');
  return user;
}

const expectedRequest = {
  roomId: room.id,
  start: '2030-01-16T02:30:00.000Z',
  end: '2030-01-16T12:30:00.000Z',
  reason: 'Maintenance',
};

describe('BlackoutsPage', () => {
  it('lists upcoming blackouts in campus time', async () => {
    mockApi({ get: gets });
    renderRoute('/admin/blackouts');
    const list = await screen.findByRole('list', { name: 'Upcoming blackouts' });
    expect(within(list).getByText('All of Science Block')).toBeInTheDocument();
    expect(
      within(list).getByText('Sun 20 Jan 2030, 08:00 – Mon 21 Jan 2030, 08:00'),
    ).toBeInTheDocument();
    expect(within(list).getByText(/Fire drill · by Asha Admin/)).toBeInTheDocument();
  });

  it('previews affected bookings, then creates the blackout on confirm', async () => {
    const victim = makeBooking();
    const { post } = mockApi({
      get: gets,
      post: {
        '/blackouts/preview': () => ({ affected: [victim] }),
        '/blackouts': () => ({ blackout, cancelled: 1 }),
      },
    });
    renderRoute('/admin/blackouts');
    const user = await fillRoomBlackout();

    await user.click(screen.getByRole('button', { name: 'Preview affected bookings' }));
    expect(post).toHaveBeenCalledWith('/blackouts/preview', expectedRequest);
    const preview = await screen.findByRole('region', { name: 'Preview' });
    expect(within(preview).getByText(/1 booking will be cancelled/)).toBeInTheDocument();
    expect(within(preview).getByText(/Sara Student/)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalledWith('/blackouts', expect.anything());

    await user.click(within(preview).getByRole('button', { name: 'Confirm and cancel 1' }));
    expect(post).toHaveBeenCalledWith('/blackouts', expectedRequest);
    expect(await screen.findByText('Blackout created; 1 booking cancelled')).toBeInTheDocument();
  });

  it('discards the preview when the form is edited', async () => {
    mockApi({ get: gets, post: { '/blackouts/preview': () => ({ affected: [] }) } });
    renderRoute('/admin/blackouts');
    const user = await fillRoomBlackout();
    await user.click(screen.getByRole('button', { name: 'Preview affected bookings' }));
    expect(await screen.findByText('No bookings are affected.')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('End time'), '19:00');
    expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview affected bookings' })).toBeInTheDocument();
  });

  it('targets a whole building', async () => {
    const { post } = mockApi({
      get: gets,
      post: { '/blackouts/preview': () => ({ affected: [] }) },
    });
    renderRoute('/admin/blackouts');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'A whole building' }));
    await user.selectOptions(screen.getByLabelText('Building'), 'Main Block');
    await user.type(screen.getByLabelText('Start date'), '2030-01-16');
    await user.selectOptions(screen.getByLabelText('Start time'), '08:00');
    await user.type(screen.getByLabelText('End date'), '2030-01-17');
    await user.selectOptions(screen.getByLabelText('End time'), '24:00');
    await user.type(screen.getByLabelText('Reason'), 'Exams');
    await user.click(screen.getByRole('button', { name: 'Preview affected bookings' }));

    expect(post).toHaveBeenCalledWith('/blackouts/preview', {
      building: 'Main Block',
      start: '2030-01-16T02:30:00.000Z',
      end: '2030-01-17T18:30:00.000Z',
      reason: 'Exams',
    });
  });

  it('checks required fields before calling the server', async () => {
    const { post } = mockApi({ get: gets });
    renderRoute('/admin/blackouts');
    await userEvent.click(await screen.findByRole('button', { name: 'Preview affected bookings' }));
    expect(screen.getByLabelText('Room')).toHaveAccessibleDescription('Choose a room');
    expect(screen.getByLabelText('Reason')).toHaveAttribute('aria-invalid', 'true');
    expect(post).not.toHaveBeenCalled();
  });

  it('shows server field errors next to the inputs', async () => {
    mockApi({
      get: gets,
      post: {
        '/blackouts/preview': () => {
          throw new ApiError(400, 'VALIDATION_ERROR', 'The blackout times are not valid', [
            { path: 'start', message: 'Start time must be in the future', location: 'body' },
          ]);
        },
      },
    });
    renderRoute('/admin/blackouts');
    const user = await fillRoomBlackout();
    await user.click(screen.getByRole('button', { name: 'Preview affected bookings' }));
    expect(await screen.findByText('Start time must be in the future')).toBeInTheDocument();
  });

  it('lifts a blackout after confirmation', async () => {
    const { delete: del } = mockApi({ get: gets, delete: { '/blackouts/bo1': () => undefined } });
    renderRoute('/admin/blackouts');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Lift' }));
    expect(del).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: 'Confirm lifting the blackout for All of Science Block' }),
    );
    expect(del).toHaveBeenCalledWith('/blackouts/bo1');
  });

  it('is admin-only', async () => {
    mockApi({ get: sessionRoutes(makeUser()) });
    renderRoute('/admin/blackouts');
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});

describe('booking detail for admins', () => {
  const booking = makeBooking({ status: 'CANCELLED', statusReason: 'BLACKOUT' });

  it('shows a blackout cancellation in plain words', async () => {
    mockApi({
      get: {
        ...gets,
        [`/bookings/${booking.id}`]: () => ({
          booking,
          events: [
            {
              id: 'e1',
              actor: { id: admin.id, name: 'Asha Admin' },
              from: 'APPROVED',
              to: 'CANCELLED',
              reason: 'BLACKOUT',
              at: '2030-01-10T04:30:00.000Z',
            },
          ],
        }),
      },
    });
    renderRoute(`/bookings/${booking.id}`);
    expect(await screen.findByText('Reason: Room unavailable (blackout)')).toBeInTheDocument();
  });

  it('requires a reason when an admin cancels someone else’s booking', async () => {
    const active = makeBooking();
    const { post } = mockApi({
      get: { ...gets, [`/bookings/${active.id}`]: () => ({ booking: active, events: [] }) },
      post: {
        [`/bookings/${active.id}/cancel`]: () => ({ booking: { ...active, status: 'CANCELLED' } }),
      },
    });
    renderRoute(`/bookings/${active.id}`);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    await user.click(screen.getByRole('button', { name: 'Confirm cancel' }));
    expect(post).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText('Reason (required, sent to the owner)'),
      'Exam scheduled',
    );
    await user.click(screen.getByRole('button', { name: 'Confirm cancel' }));
    expect(post).toHaveBeenCalledWith(`/bookings/${active.id}/cancel`, {
      reason: 'Exam scheduled',
    });
  });
});
