import type { RoomDto } from '@campusspace/shared';
import { Link, useSearchParams } from 'react-router';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import {
  filtersFromSearchParams,
  pageFromSearchParams,
  toRoomListQuery,
  toSearchParams,
} from './filters';
import { useRooms } from './hooks';
import { FeatureList, RoomTypeBadge } from './RoomBadges';
import { RoomFiltersForm } from './RoomFiltersForm';

function RoomCard({ room }: { room: RoomDto }) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold">
          <Link to={`/rooms/${room.id}`} className="hover:text-indigo-700 hover:underline">
            {room.name}
          </Link>
        </h2>
        <RoomTypeBadge type={room.type} />
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {room.building} · {room.capacity} seats
      </p>
      <div className="mt-3">
        <FeatureList features={room.features} />
      </div>
    </li>
  );
}

export function RoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = filtersFromSearchParams(searchParams);
  const page = pageFromSearchParams(searchParams);
  const rooms = useRooms(toRoomListQuery(filters, page));

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Rooms &amp; labs</h1>

      {/* Re-mount on URL change so the draft resets after back/forward navigation. */}
      <RoomFiltersForm
        key={searchParams.toString()}
        value={filters}
        onApply={(next) => setSearchParams(toSearchParams(next))}
      />

      {rooms.isPending && <LoadingState label="Loading rooms…" />}
      {rooms.isError && (
        <ErrorState
          title="Could not load rooms"
          message={normalizeError(rooms.error).message}
          onRetry={() => void rooms.refetch()}
        />
      )}
      {rooms.isSuccess && rooms.data.items.length === 0 && (
        <EmptyState title="No rooms match these filters">
          Try removing a filter or lowering the minimum capacity.
        </EmptyState>
      )}
      {rooms.isSuccess && rooms.data.items.length > 0 && (
        <div aria-busy={rooms.isPlaceholderData || undefined}>
          <ul aria-label="Rooms" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.data.items.map((room) => (
              <RoomCard key={room.id} room={room} />
            ))}
          </ul>
          <Pagination
            meta={rooms.data.meta}
            onPageChange={(next) => setSearchParams(toSearchParams(filters, next))}
          />
        </div>
      )}
    </section>
  );
}
