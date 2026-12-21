import { Link, useParams } from 'react-router';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { useCurrentUser } from '../auth/hooks';
import { RoomTypeBadge } from '../rooms/RoomBadges';
import { BookingHistory, StatusBadge } from './components';
import { isCancellable, reasonLabel } from './status';
import { useBooking, useBookingAction, useBookingPolicy } from './hooks';
import { ReasonConfirm } from './ReasonConfirm';
import { formatRange } from './time';

export function BookingDetailPage() {
  const { id = '' } = useParams();
  const detail = useBooking(id);
  const policy = useBookingPolicy();
  const { data: user } = useCurrentUser();
  const action = useBookingAction();

  if (detail.isPending || policy.isPending) return <LoadingState label="Loading booking…" />;
  if (detail.isError || policy.isError) {
    const error = normalizeError(detail.error ?? policy.error);
    return (
      <ErrorState
        title={error.status === 404 ? 'Booking not found' : 'Could not load this booking'}
        message={error.status === 404 ? 'It may not exist, or it is not yours.' : error.message}
        onRetry={error.status === 404 ? undefined : () => void detail.refetch()}
      />
    );
  }

  const { booking, events } = detail.data;
  const timezone = policy.data.timezone;
  const isOwner = user?.id === booking.user.id;
  const isAdmin = user?.role === 'ADMIN';
  const decide = (kind: 'approve' | 'reject') => (reason: string | undefined) =>
    action.mutateAsync({ id: booking.id, action: kind, reason });

  return (
    <article className="space-y-6">
      <Link
        to={isOwner ? '/bookings' : '/admin/bookings'}
        className="text-sm text-indigo-700 underline"
      >
        ← {isOwner ? 'My bookings' : 'All bookings'}
      </Link>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{booking.room.name}</h1>
          <RoomTypeBadge type={booking.room.type} />
          <StatusBadge status={booking.status} />
        </div>
        <p className="text-slate-700">{formatRange(booking.start, booking.end, timezone)}</p>
      </header>

      <dl className="grid max-w-lg grid-cols-[8rem_1fr] gap-y-2 text-sm">
        <dt className="text-slate-500">Building</dt>
        <dd>{booking.room.building}</dd>
        <dt className="text-slate-500">Booked by</dt>
        <dd>
          {booking.user.name} ({booking.user.email})
        </dd>
        <dt className="text-slate-500">Purpose</dt>
        <dd>{booking.purpose}</dd>
        {booking.statusReason && (
          <>
            <dt className="text-slate-500">Reason</dt>
            <dd>{reasonLabel(booking.statusReason)}</dd>
          </>
        )}
      </dl>

      <div className="flex flex-wrap gap-3">
        {isAdmin && booking.status === 'PENDING' && (
          <>
            <ReasonConfirm
              triggerLabel="Approve"
              confirmLabel="Confirm approval"
              variant="primary"
              reasonLabel="Note (optional)"
              pending={action.isPending}
              onConfirm={decide('approve')}
            />
            <ReasonConfirm
              triggerLabel="Reject"
              confirmLabel="Confirm rejection"
              variant="danger"
              reasonLabel="Reason (required)"
              reasonRequired
              pending={action.isPending}
              onConfirm={decide('reject')}
            />
          </>
        )}
        {(isOwner || isAdmin) && isCancellable(booking) && (
          <ReasonConfirm
            triggerLabel="Cancel booking"
            confirmLabel="Confirm cancel"
            reasonLabel={isOwner ? 'Reason (optional)' : 'Reason (required, sent to the owner)'}
            reasonRequired={!isOwner}
            pending={action.isPending}
            onConfirm={(reason) => action.mutateAsync({ id: booking.id, action: 'cancel', reason })}
          />
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">History</h2>
        <BookingHistory events={events} timezone={timezone} />
      </section>
    </article>
  );
}
