import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import {
  makeBooking,
  makePolicy,
  makeRoom,
  makeUser,
  mockApi,
  page,
  sessionRoutes,
} from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

const student = makeUser();
const room = makeRoom();
const lab = makeRoom({ id: '665f1c2e8b3e4a00aaaa0002', name: 'Chemistry Lab', type: 'LAB' });
const booking = makeBooking();

const studentGets = {
  ...sessionRoutes(student),
  '/bookings/policy': () => makePolicy(),
  [`/rooms/${room.id}`]: () => ({ room }),
  [`/rooms/${lab.id}`]: () => ({ room: lab }),
};

async function fillForm(date = '2030-01-16', start = '10:00', end = '11:00') {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Date'), date);
  await user.selectOptions(screen.getByLabelText('Start time'), start);
  await user.selectOptions(screen.getByLabelText('End time'), end);
  await user.type(screen.getByLabelText('Purpose'), 'Group study');
  return user;
}

describe('NewBookingPage', () => {
  it('shows the policy and sends campus times as UTC', async () => {
    const { post } = mockApi({
      get: { ...studentGets, [`/bookings/${booking.id}`]: () => ({ booking, events: [] }) },
      post: { '/bookings': () => ({ booking }) },
    });
    const { router } = renderRoute(`/bookings/new?roomId=${room.id}`);

    expect(
      await screen.findByRole('heading', { name: 'Book Seminar Room 101' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/up to 2 hours per day/i)).toBeInTheDocument();
    expect(screen.getByText(/Asia\/Kolkata/)).toBeInTheDocument();

    const user = await fillForm();
    await user.click(screen.getByRole('button', { name: 'Book room' }));

    expect(post).toHaveBeenCalledWith('/bookings', {
      roomId: room.id,
      start: '2030-01-16T04:30:00.000Z',
      end: '2030-01-16T05:30:00.000Z',
      purpose: 'Group study',
    });
    await screen.findByRole('heading', { name: 'Seminar Room 101' });
    expect(router.state.location.pathname).toBe(`/bookings/${booking.id}`);
  });

  it('tells students that lab bookings need approval', async () => {
    mockApi({ get: studentGets });
    renderRoute(`/bookings/new?roomId=${lab.id}`);
    expect(await screen.findByText(/need admin approval/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request booking' })).toBeInTheDocument();
  });

  it('catches an end time before the start without calling the server', async () => {
    const { post } = mockApi({ get: studentGets });
    renderRoute(`/bookings/new?roomId=${room.id}`);
    const user = await fillForm('2030-01-16', '11:00', '10:00');
    await user.click(screen.getByRole('button', { name: 'Book room' }));

    expect(screen.getByLabelText('End time')).toHaveAccessibleDescription(
      'End time must be after the start time',
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('shows a conflict from the server as a form error', async () => {
    mockApi({
      get: studentGets,
      post: {
        '/bookings': () => {
          throw new ApiError(
            409,
            'BOOKING_CONFLICT',
            'This room is already booked for part of that time',
          );
        },
      },
    });
    renderRoute(`/bookings/new?roomId=${room.id}`);
    const user = await fillForm();
    await user.click(screen.getByRole('button', { name: 'Book room' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This room is already booked for part of that time',
    );
  });

  it('puts server field errors next to the matching input', async () => {
    mockApi({
      get: studentGets,
      post: {
        '/bookings': () => {
          throw new ApiError(400, 'VALIDATION_ERROR', 'The booking times are not valid', [
            { path: 'start', message: 'Start time must be in the future', location: 'body' },
          ]);
        },
      },
    });
    renderRoute(`/bookings/new?roomId=${room.id}`);
    const user = await fillForm();
    await user.click(screen.getByRole('button', { name: 'Book room' }));

    expect(await screen.findByText('Start time must be in the future')).toBeInTheDocument();
    expect(screen.getByLabelText('Start time')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('MyBookingsPage', () => {
  it('lists upcoming bookings in campus time and cancels after confirmation', async () => {
    const { get, post } = mockApi({
      get: { ...studentGets, '/bookings/mine': () => page([booking]) },
      post: {
        [`/bookings/${booking.id}/cancel`]: () => ({
          booking: { ...booking, status: 'CANCELLED' },
        }),
      },
    });
    renderRoute('/bookings');

    const item = (await screen.findByRole('link', { name: 'Seminar Room 101' })).closest('li')!;
    expect(within(item).getByText('Wed 16 Jan 2030, 10:00–11:00')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/bookings/mine', {
      params: { scope: 'upcoming', page: 1, limit: 10 },
    });

    const user = userEvent.setup();
    await user.click(within(item).getByRole('button', { name: 'Cancel booking' }));
    await user.type(within(item).getByLabelText('Reason (optional)'), 'Plans changed');
    await user.click(within(item).getByRole('button', { name: 'Confirm cancel' }));
    expect(post).toHaveBeenCalledWith(`/bookings/${booking.id}/cancel`, {
      reason: 'Plans changed',
    });
  });

  it('shows an empty state and switches to past bookings', async () => {
    const { get } = mockApi({ get: { ...studentGets, '/bookings/mine': () => page([]) } });
    renderRoute('/bookings');
    expect(await screen.findByText('No upcoming bookings')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Past' }));
    expect(await screen.findByText('No past bookings')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/bookings/mine', {
      params: { scope: 'past', page: 1, limit: 10 },
    });
  });

  it('does not offer cancel for rejected bookings', async () => {
    mockApi({
      get: {
        ...studentGets,
        '/bookings/mine': () => page([{ ...booking, status: 'REJECTED' as const }]),
      },
    });
    renderRoute('/bookings');
    expect(await screen.findByText('Rejected')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
  });
});

describe('BookingDetailPage', () => {
  it('shows the booking with its history', async () => {
    mockApi({
      get: {
        ...studentGets,
        [`/bookings/${booking.id}`]: () => ({
          booking: { ...booking, status: 'REJECTED', statusReason: 'Lab closed' },
          events: [
            {
              id: 'e1',
              actor: { id: student.id, name: 'Sara Student' },
              from: null,
              to: 'PENDING',
              reason: null,
              at: '2030-01-10T04:30:00.000Z',
            },
            {
              id: 'e2',
              actor: { id: 'a', name: 'Asha Admin' },
              from: 'PENDING',
              to: 'REJECTED',
              reason: 'Lab closed',
              at: '2030-01-11T04:30:00.000Z',
            },
          ],
        }),
      },
    });
    renderRoute(`/bookings/${booking.id}`);

    const history = await screen.findByRole('list', { name: 'Booking history' });
    const items = within(history).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Requested (awaiting approval)');
    expect(items[0]).toHaveTextContent('Sara Student · Thu 10 Jan 2030, 10:00');
    expect(items[1]).toHaveTextContent('Pending approval → Rejected');
    expect(items[1]).toHaveTextContent('Reason: Lab closed');
  });

  it('shows not found for a booking that is not yours', async () => {
    mockApi({
      get: {
        ...studentGets,
        '/bookings/missing': () => {
          throw new ApiError(404, 'NOT_FOUND', 'Booking not found');
        },
      },
    });
    renderRoute('/bookings/missing');
    expect(await screen.findByRole('alert')).toHaveTextContent('Booking not found');
  });
});

describe('RoomDetailPage', () => {
  it('links to the booking form for active rooms', async () => {
    mockApi({ get: studentGets });
    renderRoute(`/rooms/${room.id}`);
    expect(await screen.findByRole('link', { name: 'Book this room' })).toHaveAttribute(
      'href',
      `/bookings/new?roomId=${room.id}`,
    );
  });
});
