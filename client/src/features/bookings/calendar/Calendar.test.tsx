import type { RoomScheduleResponse } from '@campusspace/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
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

// The page loads FullCalendar lazily; import it up front so the first test doesn't spend
// its waiting time on module loading.
beforeAll(async () => {
  await import('./BookingCalendar');
});

const user = makeUser();
const admin = makeUser({ id: '665f1c2e8b3e4a00cccc0001', name: 'Asha Admin', role: 'ADMIN' });
const room = makeRoom();

/** Half an hour starting at the current hour: always inside the visible week view. */
function slotToday() {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + 30 * 60_000).toISOString(),
  };
}

function scheduleRoutes(viewer: typeof user, schedule: RoomScheduleResponse) {
  return {
    ...sessionRoutes(viewer),
    '/bookings/policy': () => makePolicy({ role: viewer.role }),
    [`/rooms/${room.id}`]: () => ({ room }),
    [`/rooms/${room.id}/schedule`]: () => schedule,
  };
}

describe('room calendar (real FullCalendar)', () => {
  it('asks for the visible week and draws the bookings', async () => {
    const booking = makeBooking(slotToday());
    const schedule: RoomScheduleResponse = {
      bookings: [{ start: booking.start, end: booking.end, status: 'APPROVED', booking }],
      blackouts: [],
    };
    const { get } = mockApi({
      get: {
        ...sessionRoutes(user),
        '/bookings/policy': () => makePolicy(),
        [`/rooms/${room.id}`]: () => ({ room }),
        [`/rooms/${room.id}/schedule`]: () => schedule,
      },
    });
    renderRoute(`/rooms/${room.id}`);

    expect(await screen.findByRole('heading', { name: 'Schedule' })).toBeInTheDocument();
    expect(await screen.findByText('Your booking: Group study')).toBeInTheDocument();
    const call = get.mock.calls.find(([url]) => url === `/rooms/${room.id}/schedule`);
    const params = (call?.[1] as { params: { from: string; to: string } }).params;
    expect(new Date(params.to).getTime() - new Date(params.from).getTime()).toBe(7 * 864e5);
  });

  it('lets an admin approve a request straight from the calendar', async () => {
    const slot = slotToday();
    // Starts in an hour so it can still be approved.
    const start = new Date(new Date(slot.start).getTime() + 60 * 60_000).toISOString();
    const end = new Date(new Date(start).getTime() + 30 * 60_000).toISOString();
    const request = makeBooking({
      start,
      end,
      status: 'PENDING',
      purpose: 'Club meeting',
      user: { id: 'u2', name: 'Sam Student', email: 'student2@campus.test' },
    });
    const { post } = mockApi({
      get: scheduleRoutes(admin, {
        bookings: [{ start, end, status: 'PENDING', booking: request }],
        blackouts: [],
      }),
      post: {
        [`/bookings/${request.id}/approve`]: () => ({
          booking: { ...request, status: 'APPROVED' },
        }),
      },
    });
    renderRoute(`/rooms/${room.id}`);
    const user = userEvent.setup();

    await user.click(await screen.findByText('Sam Student: Club meeting'));
    const panel = screen.getByRole('region', { name: 'Selected booking' });
    expect(within(panel).getByRole('link', { name: 'Details and history' })).toHaveAttribute(
      'href',
      `/bookings/${request.id}`,
    );
    await user.click(within(panel).getByRole('button', { name: 'Approve' }));
    await user.click(within(panel).getByRole('button', { name: 'Confirm approval' }));
    expect(post).toHaveBeenCalledWith(`/bookings/${request.id}/approve`, {});
    expect(screen.queryByRole('region', { name: 'Selected booking' })).not.toBeInTheDocument();
  });

  it('shows other people as just Booked and opens nothing for them', async () => {
    mockApi({
      get: scheduleRoutes(user, {
        bookings: [{ ...slotToday(), status: 'APPROVED', booking: null }],
        blackouts: [],
      }),
    });
    renderRoute(`/rooms/${room.id}`);
    await userEvent.click(await screen.findByText('Booked'));
    expect(screen.queryByRole('region', { name: 'Selected booking' })).not.toBeInTheDocument();
  });
});

describe('my bookings calendar', () => {
  it('loads my bookings for the visible range and opens one on click', async () => {
    const booking = makeBooking({ ...slotToday(), purpose: 'Revision' });
    const { get } = mockApi({
      get: {
        ...sessionRoutes(user),
        '/bookings/policy': () => makePolicy(),
        '/bookings/mine': () => page([booking]),
      },
    });
    renderRoute('/bookings?view=calendar');
    await userEvent.click(await screen.findByText('Seminar Room 101: Revision (Approved)'));
    expect(screen.getByRole('region', { name: 'Selected booking' })).toBeInTheDocument();

    const call = get.mock.calls.find(([url]) => url === '/bookings/mine');
    expect((call?.[1] as { params: object }).params).toMatchObject({
      scope: 'all',
      page: 1,
      limit: 100,
    });
  });
});
