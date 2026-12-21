import { Link, useParams } from 'react-router';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { useCurrentUser } from '../auth/hooks';
import { RoomSchedule } from '../bookings/calendar/RoomSchedule';
import { useBookingPolicy } from '../bookings/hooks';
import { useRoom } from './hooks';
import { FeatureList, InactiveBadge, RoomTypeBadge } from './RoomBadges';

export function RoomDetailPage() {
  const { id = '' } = useParams();
  const room = useRoom(id);
  const { data: user } = useCurrentUser();
  const policy = useBookingPolicy();

  if (room.isPending) return <LoadingState label="Loading room…" />;
  if (room.isError) {
    const error = normalizeError(room.error);
    return (
      <ErrorState
        title={error.status === 404 ? 'Room not found' : 'Could not load this room'}
        message={error.status === 404 ? 'It may have been removed.' : error.message}
        onRetry={error.status === 404 ? undefined : () => void room.refetch()}
      />
    );
  }

  const data = room.data;
  return (
    <article className="space-y-6">
      <Link to="/rooms" className="text-sm text-indigo-700 underline">
        ← All rooms
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{data.name}</h1>
          <RoomTypeBadge type={data.type} />
          {!data.isActive && <InactiveBadge />}
        </div>
        <div className="flex gap-2">
          {data.isActive && (
            <Link
              to={`/bookings/new?roomId=${data.id}`}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Book this room
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link
              to={`/admin/rooms/${data.id}/edit`}
              className="rounded-md px-3 py-1.5 text-sm font-medium ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
            >
              Edit room
            </Link>
          )}
        </div>
      </header>

      <dl className="grid max-w-md grid-cols-2 gap-y-2 text-sm">
        <dt className="text-slate-500">Building</dt>
        <dd>{data.building}</dd>
        <dt className="text-slate-500">Capacity</dt>
        <dd>{data.capacity} seats</dd>
      </dl>

      <section>
        <h2 className="mb-2 text-sm font-medium text-slate-700">Features</h2>
        {data.features.length > 0 ? (
          <FeatureList features={data.features} />
        ) : (
          <p className="text-sm text-slate-500">No listed features.</p>
        )}
      </section>

      {data.type === 'LAB' && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-slate-700">Equipment</h2>
          {data.equipment.length > 0 ? (
            <ul className="list-inside list-disc text-sm text-slate-700">
              {data.equipment.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No listed equipment.</p>
          )}
        </section>
      )}

      {policy.isSuccess && <RoomSchedule room={data} timezone={policy.data.timezone} />}
    </article>
  );
}
