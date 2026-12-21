import type { BlackoutDto } from '@campusspace/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Pagination } from '../../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../../components/ui/States';
import { normalizeError } from '../../../lib/api';
import { useBookingPolicy } from '../../bookings/hooks';
import { formatRange } from '../../bookings/time';
import { BlackoutForm } from './BlackoutForm';
import { useBlackouts, useDeleteBlackout } from './hooks';

function where(blackout: BlackoutDto): string {
  return blackout.room
    ? `${blackout.room.name} (${blackout.room.building})`
    : `All of ${blackout.building}`;
}

function LiftButton({ blackout }: { blackout: BlackoutDto }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteBlackout();
  if (!confirming) {
    return (
      <Button variant="secondary" className="px-3 py-1.5" onClick={() => setConfirming(true)}>
        Lift
      </Button>
    );
  }
  return (
    <div className="flex gap-2">
      <Button
        variant="danger"
        className="px-3 py-1.5"
        aria-label={`Confirm lifting the blackout for ${where(blackout)}`}
        loading={remove.isPending}
        onClick={() => remove.mutate(blackout.id)}
      >
        Confirm lift
      </Button>
      <Button variant="secondary" className="px-3 py-1.5" onClick={() => setConfirming(false)}>
        Keep
      </Button>
    </div>
  );
}

export function BlackoutsPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const blackouts = useBlackouts(page);
  const policy = useBookingPolicy();

  if (policy.isPending) return <LoadingState label="Loading…" />;
  if (policy.isError) return <ErrorState message={normalizeError(policy.error).message} />;
  const timezone = policy.data.timezone;

  let list;
  if (blackouts.isPending) list = <LoadingState label="Loading blackouts…" />;
  else if (blackouts.isError) {
    list = (
      <ErrorState
        title="Could not load blackouts"
        message={normalizeError(blackouts.error).message}
        onRetry={() => void blackouts.refetch()}
      />
    );
  } else if (blackouts.data.items.length === 0) {
    list = <EmptyState title="No upcoming blackouts">Every room is open as usual.</EmptyState>;
  } else {
    list = (
      <>
        <ul
          aria-label="Upcoming blackouts"
          className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white"
        >
          {blackouts.data.items.map((blackout) => (
            <li key={blackout.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="space-y-1 text-sm">
                <p className="font-medium text-slate-900">{where(blackout)}</p>
                <p className="text-slate-700">
                  {formatRange(blackout.start, blackout.end, timezone)}
                </p>
                <p className="text-slate-500">
                  {blackout.reason}
                  {blackout.createdBy && <> · by {blackout.createdBy.name}</>}
                </p>
              </div>
              <LiftButton blackout={blackout} />
            </li>
          ))}
        </ul>
        <Pagination
          meta={blackouts.data.meta}
          onPageChange={(value) => setParams({ page: String(value) })}
        />
      </>
    );
  }

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Blackouts</h1>
        <p className="text-sm text-slate-600">
          Close a room or a whole building for maintenance, exams or events. Bookings in that time
          are cancelled and their owners notified. Lifting a blackout reopens the slot but does not
          restore cancelled bookings.
        </p>
      </header>
      <BlackoutForm timezone={timezone} />
      <h2 className="text-lg font-semibold">Upcoming</h2>
      {list}
    </section>
  );
}
