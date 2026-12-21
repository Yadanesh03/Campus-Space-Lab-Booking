import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import { makePolicy, makeRoom, makeUser, mockApi, page, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';
import { bookingLink, toAvailabilityQuery, whenFromSearchParams } from './availability';
import { EMPTY_FILTERS } from './filters';

const room = makeRoom();
const lab = makeRoom({ id: '665f1c2e8b3e4a00aaaa0002', name: 'Chemistry Lab', type: 'LAB' });

const gets = {
  ...sessionRoutes(makeUser()),
  '/bookings/policy': () => makePolicy(),
  '/rooms/buildings': () => ({ buildings: ['Main Block'] }),
  '/rooms/available': () => page([room, lab]),
};

const SEARCH = '/availability?date=2030-01-16&start=10:00&end=11:00';

describe('availability URL helpers', () => {
  it('reads only well-formed slot values from the URL', () => {
    expect(
      whenFromSearchParams(new URLSearchParams('date=2030-01-16&start=10:00&end=24:00')),
    ).toEqual({
      date: '2030-01-16',
      start: '10:00',
      end: '24:00',
    });
    expect(whenFromSearchParams(new URLSearchParams('date=16/01/2030&start=10&end=25:00'))).toEqual(
      {
        date: '',
        start: '',
        end: '',
      },
    );
  });

  it('builds the API query in UTC, or null while the slot is incomplete', () => {
    const when = { date: '2030-01-16', start: '10:00', end: '11:00' };
    expect(toAvailabilityQuery(when, { ...EMPTY_FILTERS, type: 'LAB' }, 2, 'Asia/Kolkata')).toEqual(
      {
        start: '2030-01-16T04:30:00.000Z',
        end: '2030-01-16T05:30:00.000Z',
        type: 'LAB',
        page: 2,
        limit: 12,
      },
    );
    expect(toAvailabilityQuery({ ...when, end: '' }, EMPTY_FILTERS, 1, 'Asia/Kolkata')).toBeNull();
  });

  it('links to the booking form with the slot', () => {
    expect(bookingLink('r1', { date: '2030-01-16', start: '10:00', end: '11:00' })).toBe(
      '/bookings/new?roomId=r1&date=2030-01-16&start=10%3A00&end=11%3A00',
    );
  });
});

describe('AvailabilityPage', () => {
  it('waits for a slot before searching', async () => {
    const { get } = mockApi({ get: gets });
    renderRoute('/availability');
    expect(await screen.findByText('Pick a date and time')).toBeInTheDocument();
    expect(get).not.toHaveBeenCalledWith('/rooms/available', expect.anything());
  });

  it('searches with the slot in UTC plus filters, and puts it all in the URL', async () => {
    const { get } = mockApi({ get: gets });
    const { router } = renderRoute('/availability');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Date'), '2030-01-16');
    await user.selectOptions(screen.getByLabelText('From'), '10:00');
    await user.selectOptions(screen.getByLabelText('To'), '11:00');
    await user.selectOptions(screen.getByLabelText('Type'), 'LAB');
    await user.click(screen.getByRole('checkbox', { name: 'Projector' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(router.state.location.search).toBe(
      '?date=2030-01-16&start=10%3A00&end=11%3A00&type=LAB&features=PROJECTOR',
    );
    expect(
      await screen.findByText('2 rooms free Wed 16 Jan 2030, 10:00–11:00'),
    ).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/rooms/available', {
      params: {
        start: '2030-01-16T04:30:00.000Z',
        end: '2030-01-16T05:30:00.000Z',
        type: 'LAB',
        features: ['PROJECTOR'],
        page: 1,
        limit: 12,
      },
    });
  });

  it('offers a Book link that carries the slot to the booking form', async () => {
    mockApi({ get: { ...gets, [`/rooms/${room.id}`]: () => ({ room }) } });
    const { router } = renderRoute(SEARCH);
    const results = await screen.findByRole('list', { name: 'Free rooms' });
    await userEvent.click(within(results).getByRole('link', { name: 'Book Seminar Room 101' }));

    expect(router.state.location.pathname).toBe('/bookings/new');
    expect(await screen.findByLabelText('Date')).toHaveValue('2030-01-16');
    expect(screen.getByLabelText('Start time')).toHaveValue('10:00');
    expect(screen.getByLabelText('End time')).toHaveValue('11:00');
  });

  it('checks the slot before searching', async () => {
    const { get } = mockApi({ get: gets });
    renderRoute('/availability');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Date'), '2030-01-16');
    await user.selectOptions(screen.getByLabelText('From'), '11:00');
    await user.selectOptions(screen.getByLabelText('To'), '10:00');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByLabelText('To')).toHaveAccessibleDescription(
      'End time must be after the start time',
    );
    expect(get).not.toHaveBeenCalledWith('/rooms/available', expect.anything());
  });

  it('shows an empty result', async () => {
    mockApi({ get: { ...gets, '/rooms/available': () => page([]) } });
    renderRoute(SEARCH);
    expect(await screen.findByText('No free rooms match')).toBeInTheDocument();
  });

  it('puts server range errors on the matching field', async () => {
    mockApi({
      get: {
        ...gets,
        '/rooms/available': () => {
          throw new ApiError(400, 'VALIDATION_ERROR', 'The booking times are not valid', [
            { path: 'start', message: 'Start time must be in the future', location: 'query' },
          ]);
        },
      },
    });
    renderRoute(SEARCH);
    expect(await screen.findByText('Start time must be in the future')).toBeInTheDocument();
    expect(screen.getByLabelText('From')).toHaveAttribute('aria-invalid', 'true');
  });

  it('explains a policy refusal', async () => {
    mockApi({
      get: {
        ...gets,
        '/rooms/available': () => {
          throw new ApiError(
            403,
            'ADVANCE_LIMIT_EXCEEDED',
            'You can book at most 14 days in advance',
          );
        },
      },
    });
    renderRoute(SEARCH);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You can book at most 14 days in advance',
    );
  });

  it('is in the main navigation', async () => {
    mockApi({ get: gets });
    renderRoute('/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Find a free room' })).toHaveAttribute(
      'href',
      '/availability',
    );
  });
});
