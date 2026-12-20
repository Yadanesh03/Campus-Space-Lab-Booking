import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import { makeRoom, makeUser, mockApi, page, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

const admin = makeUser({ name: 'Asha Admin', role: 'ADMIN' });
const active = makeRoom({ id: '665f1c2e8b3e4a00aaaa0001', name: 'Seminar Room 101' });
const inactive = makeRoom({ id: '665f1c2e8b3e4a00aaaa0002', name: 'Old Room', isActive: false });

const adminGets = {
  ...sessionRoutes(admin),
  '/rooms': () => page([active, inactive]),
  '/rooms/buildings': () => ({ buildings: ['Main Block'] }),
};

describe('admin navigation', () => {
  it('shows "Manage rooms" to admins only', async () => {
    mockApi({ get: sessionRoutes(makeUser({ role: 'STUDENT' })) });
    renderRoute('/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Rooms' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Manage rooms' })).not.toBeInTheDocument();
  });

  it('blocks students from admin pages', async () => {
    mockApi({ get: sessionRoutes(makeUser({ role: 'STUDENT' })) });
    renderRoute('/admin/rooms');
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});

describe('AdminRoomsPage', () => {
  it('lists rooms including inactive ones', async () => {
    const { get } = mockApi({ get: adminGets });
    renderRoute('/admin/rooms');

    expect(await screen.findByRole('rowheader', { name: 'Seminar Room 101' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Old Room' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/rooms', {
      params: { page: 1, limit: 20, includeInactive: true },
    });
  });

  it('deactivates a room only after confirmation', async () => {
    const { delete: del } = mockApi({
      get: adminGets,
      delete: { [`/rooms/${active.id}`]: () => undefined },
    });
    renderRoute('/admin/rooms');

    const row = (await screen.findByRole('rowheader', { name: 'Seminar Room 101' })).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Deactivate' }));
    expect(del).not.toHaveBeenCalled();

    await userEvent.click(
      within(row).getByRole('button', { name: 'Confirm deactivating Seminar Room 101' }),
    );
    expect(del).toHaveBeenCalledWith(`/rooms/${active.id}`);
    expect(await screen.findByText('Seminar Room 101 deactivated')).toBeInTheDocument();
  });

  it('restores an inactive room', async () => {
    const { patch } = mockApi({
      get: adminGets,
      patch: { [`/rooms/${inactive.id}`]: () => ({ room: { ...inactive, isActive: true } }) },
    });
    renderRoute('/admin/rooms');

    const row = (await screen.findByRole('rowheader', { name: 'Old Room' })).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Restore' }));
    expect(patch).toHaveBeenCalledWith(`/rooms/${inactive.id}`, { isActive: true });
  });
});

describe('room form', () => {
  it('checks required fields on the client', async () => {
    const { post } = mockApi({ get: adminGets });
    renderRoute('/admin/rooms/new');

    await userEvent.click(await screen.findByRole('button', { name: 'Create room' }));

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Name is required');
    expect(screen.getByLabelText('Building')).toHaveAccessibleDescription('Building is required');
    expect(screen.getByLabelText('Capacity')).toHaveAccessibleDescription(
      'Capacity must be a whole number from 1 to 1000',
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('shows equipment only for labs and sends it one item per line', async () => {
    const { post } = mockApi({
      get: adminGets,
      post: { '/rooms': () => ({ room: makeRoom({ name: 'Robotics Lab', type: 'LAB' }) }) },
    });
    const { router } = renderRoute('/admin/rooms/new');

    await userEvent.type(await screen.findByLabelText('Name'), 'Robotics Lab');
    expect(screen.queryByLabelText('Equipment')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Lab'));
    await userEvent.type(screen.getByLabelText('Building'), 'Engineering Block');
    await userEvent.type(screen.getByLabelText('Capacity'), '20');
    await userEvent.click(screen.getByLabelText('Projector'));
    await userEvent.type(screen.getByLabelText('Equipment'), 'Robot arms{enter}{enter}3D printer');
    await userEvent.click(screen.getByRole('button', { name: 'Create room' }));

    expect(post).toHaveBeenCalledWith('/rooms', {
      name: 'Robotics Lab',
      type: 'LAB',
      building: 'Engineering Block',
      capacity: 20,
      features: ['PROJECTOR'],
      equipment: ['Robot arms', '3D printer'],
    });
    expect(await screen.findByText('Robotics Lab created')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/rooms');
  });

  it('shows a taken name from the server next to the name field', async () => {
    mockApi({
      get: adminGets,
      post: {
        '/rooms': () => {
          throw new ApiError(409, 'ROOM_NAME_TAKEN', 'Name taken', [
            {
              path: 'name',
              message: 'A room with this name already exists in Main Block',
              location: 'body',
            },
          ]);
        },
      },
    });
    const { router } = renderRoute('/admin/rooms/new');

    await userEvent.type(await screen.findByLabelText('Name'), 'Seminar Room 101');
    await userEvent.type(screen.getByLabelText('Building'), 'Main Block');
    await userEvent.type(screen.getByLabelText('Capacity'), '30');
    await userEvent.click(screen.getByRole('button', { name: 'Create room' }));

    expect(await screen.findByLabelText('Name')).toHaveAccessibleDescription(
      'A room with this name already exists in Main Block',
    );
    expect(router.state.location.pathname).toBe('/admin/rooms/new');
  });

  it('maps nested server errors (equipment.0) to their field', async () => {
    mockApi({
      get: adminGets,
      post: {
        '/rooms': () => {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
            { path: 'equipment.0', message: 'Equipment entries cannot be empty', location: 'body' },
          ]);
        },
      },
    });
    renderRoute('/admin/rooms/new');

    await userEvent.type(await screen.findByLabelText('Name'), 'Lab X');
    await userEvent.click(screen.getByLabelText('Lab'));
    await userEvent.type(screen.getByLabelText('Building'), 'Main Block');
    await userEvent.type(screen.getByLabelText('Capacity'), '10');
    await userEvent.type(screen.getByLabelText('Equipment'), 'Microscope');
    await userEvent.click(screen.getByRole('button', { name: 'Create room' }));

    expect(await screen.findByText('Equipment entries cannot be empty')).toBeInTheDocument();
    expect(screen.getByLabelText('Equipment')).toBeInvalid();
  });

  it('pre-fills the edit form and saves changes', async () => {
    const lab = makeRoom({ type: 'LAB', name: 'Physics Lab', equipment: ['Oscilloscopes'] });
    const { patch } = mockApi({
      get: { ...adminGets, [`/rooms/${lab.id}`]: () => ({ room: lab }) },
      patch: { [`/rooms/${lab.id}`]: (body) => ({ room: { ...lab, ...(body as object) } }) },
    });
    renderRoute(`/admin/rooms/${lab.id}/edit`);

    const capacity = await screen.findByLabelText('Capacity');
    expect(screen.getByLabelText('Name')).toHaveValue('Physics Lab');
    expect(screen.getByLabelText('Equipment')).toHaveValue('Oscilloscopes');
    await userEvent.clear(capacity);
    await userEvent.type(capacity, '35');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(patch).toHaveBeenCalledWith(
      `/rooms/${lab.id}`,
      expect.objectContaining({ capacity: 35, equipment: ['Oscilloscopes'] }),
    );
    expect(await screen.findByText('Physics Lab saved')).toBeInTheDocument();
  });
});
