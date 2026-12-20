import type { RoomListQuery } from '@campusspace/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import { makeRoom, makeUser, mockApi, page, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

const rooms = [
  makeRoom({ id: '665f1c2e8b3e4a00aaaa0001', name: 'Seminar Room 101' }),
  makeRoom({
    id: '665f1c2e8b3e4a00aaaa0002',
    name: 'Chemistry Lab',
    type: 'LAB',
    building: 'Science Block',
    features: ['AC'],
  }),
];

function setup(roomsHandler: (params?: unknown) => unknown) {
  return mockApi({
    get: {
      ...sessionRoutes(makeUser()),
      '/rooms': roomsHandler,
      '/rooms/buildings': () => ({ buildings: ['Main Block', 'Science Block'] }),
    },
  });
}

describe('RoomsPage', () => {
  it('lists rooms with type, building, capacity and features', async () => {
    setup(() => page(rooms));
    renderRoute('/rooms');

    const list = await screen.findByRole('list', { name: 'Rooms' });
    expect(within(list).getAllByRole('heading')).toHaveLength(2);
    expect(within(list).getByRole('link', { name: 'Seminar Room 101' })).toHaveAttribute(
      'href',
      '/rooms/665f1c2e8b3e4a00aaaa0001',
    );
    expect(within(list).getByText('Lab')).toBeInTheDocument();
    expect(within(list).getByText('Science Block · 30 seats')).toBeInTheDocument();
    expect(within(list).getAllByText('Projector')).toHaveLength(1);
  });

  it('applies filters through the URL and sends them to the API', async () => {
    const calls: RoomListQuery[] = [];
    setup((params) => {
      calls.push(params as RoomListQuery);
      return page(rooms);
    });
    const { router } = renderRoute('/rooms');
    await screen.findByRole('list', { name: 'Rooms' });

    await userEvent.selectOptions(screen.getByLabelText('Type'), 'LAB');
    await userEvent.selectOptions(await screen.findByLabelText('Building'), 'Science Block');
    await userEvent.type(screen.getByLabelText('Minimum capacity'), '25');
    await userEvent.click(screen.getByLabelText('Air conditioning'));
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await screen.findByRole('list', { name: 'Rooms' });
    expect(router.state.location.search).toBe(
      '?type=LAB&building=Science+Block&minCapacity=25&features=AC',
    );
    expect(calls.at(-1)).toEqual({
      page: 1,
      limit: 12,
      type: 'LAB',
      building: 'Science Block',
      minCapacity: 25,
      features: ['AC'],
    });
  });

  it('restores filters from the URL', async () => {
    const calls: RoomListQuery[] = [];
    setup((params) => {
      calls.push(params as RoomListQuery);
      return page(rooms);
    });
    renderRoute('/rooms?q=lab&features=PROJECTOR&features=BOGUS&page=2');

    await screen.findByRole('list', { name: 'Rooms' });
    expect(calls[0]).toEqual({ page: 2, limit: 12, q: 'lab', features: ['PROJECTOR'] });
    expect(screen.getByLabelText('Search by name')).toHaveValue('lab');
    expect(screen.getByLabelText('Projector')).toBeChecked();
  });

  it('pages through results', async () => {
    const calls: RoomListQuery[] = [];
    setup((params) => {
      const query = params as RoomListQuery;
      calls.push(query);
      return page(rooms, { page: query.page, total: 30, totalPages: 3 });
    });
    renderRoute('/rooms');

    expect(await screen.findByText('Page 1 of 3 · 30 results')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3 · 30 results')).toBeInTheDocument();
    expect(calls.at(-1)?.page).toBe(2);
  });

  it('shows an empty state when nothing matches', async () => {
    setup(() => page([]));
    renderRoute('/rooms');
    expect(await screen.findByText('No rooms match these filters')).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    let calls = 0;
    setup(() => {
      calls += 1;
      if (calls === 1)
        throw new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side');
      return page(rooms);
    });
    renderRoute('/rooms');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on our side');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('list', { name: 'Rooms' })).toBeInTheDocument();
  });
});

describe('RoomDetailPage', () => {
  it('shows lab equipment, and an edit link only for admins', async () => {
    const lab = makeRoom({ type: 'LAB', name: 'Physics Lab', equipment: ['Oscilloscopes'] });
    mockApi({ get: { ...sessionRoutes(makeUser()), [`/rooms/${lab.id}`]: () => ({ room: lab }) } });
    renderRoute(`/rooms/${lab.id}`);

    expect(await screen.findByRole('heading', { name: 'Physics Lab' })).toBeInTheDocument();
    expect(screen.getByText('Oscilloscopes')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit room' })).not.toBeInTheDocument();
  });

  it('shows a not-found state for an unknown room', async () => {
    mockApi({
      get: {
        ...sessionRoutes(makeUser()),
        '/rooms/665f1c2e8b3e4a0000000000': () => {
          throw new ApiError(404, 'NOT_FOUND', 'Room not found');
        },
      },
    });
    renderRoute('/rooms/665f1c2e8b3e4a0000000000');
    expect(await screen.findByText('Room not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });
});
