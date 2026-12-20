import type { RoomDto } from '@campusspace/shared';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { pageFromSearchParams } from '../rooms/filters';
import { useRooms, useSetRoomActive } from '../rooms/hooks';
import { InactiveBadge, RoomTypeBadge } from '../rooms/RoomBadges';

const PAGE_SIZE = 20;

/** Deactivation asks for a second click instead of a blocking browser dialog. */
function ActiveToggle({ room }: { room: RoomDto }) {
  const [confirming, setConfirming] = useState(false);
  const setActive = useSetRoomActive();
  const busy = setActive.isPending;

  if (!room.isActive) {
    return (
      <Button
        variant="secondary"
        className="px-3 py-1"
        loading={busy}
        onClick={() => setActive.mutate({ id: room.id, name: room.name, active: true })}
      >
        Restore
      </Button>
    );
  }
  if (!confirming) {
    return (
      <Button variant="secondary" className="px-3 py-1" onClick={() => setConfirming(true)}>
        Deactivate
      </Button>
    );
  }
  return (
    <span className="inline-flex gap-1">
      <Button
        variant="danger"
        className="px-3 py-1"
        loading={busy}
        aria-label={`Confirm deactivating ${room.name}`}
        onClick={() =>
          setActive.mutate(
            { id: room.id, name: room.name, active: false },
            { onSettled: () => setConfirming(false) },
          )
        }
      >
        Confirm
      </Button>
      <Button variant="secondary" className="px-3 py-1" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </span>
  );
}

export function AdminRoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = pageFromSearchParams(searchParams);
  const rooms = useRooms({ page, limit: PAGE_SIZE, includeInactive: true });

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Manage rooms</h1>
        <Link
          to="/admin/rooms/new"
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          New room
        </Link>
      </header>

      {rooms.isPending && <LoadingState label="Loading rooms…" />}
      {rooms.isError && (
        <ErrorState
          title="Could not load rooms"
          message={normalizeError(rooms.error).message}
          onRetry={() => void rooms.refetch()}
        />
      )}
      {rooms.isSuccess && rooms.data.items.length === 0 && (
        <EmptyState title="No rooms yet">Create the first room to get started.</EmptyState>
      )}
      {rooms.isSuccess && rooms.data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Building
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    Capacity
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rooms.data.items.map((room) => (
                  <tr key={room.id}>
                    <th scope="row" className="px-4 py-2 font-medium">
                      <Link to={`/rooms/${room.id}`} className="hover:underline">
                        {room.name}
                      </Link>
                    </th>
                    <td className="px-4 py-2">
                      <RoomTypeBadge type={room.type} />
                    </td>
                    <td className="px-4 py-2">{room.building}</td>
                    <td className="px-4 py-2 text-right">{room.capacity}</td>
                    <td className="px-4 py-2">{room.isActive ? 'Active' : <InactiveBadge />}</td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-2">
                        <Link
                          to={`/admin/rooms/${room.id}/edit`}
                          aria-label={`Edit ${room.name}`}
                          className="rounded-md px-3 py-1 text-sm font-medium ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
                        >
                          Edit
                        </Link>
                        <ActiveToggle room={room} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            meta={rooms.data.meta}
            onPageChange={(next) => setSearchParams({ page: String(next) })}
          />
        </>
      )}
    </section>
  );
}
