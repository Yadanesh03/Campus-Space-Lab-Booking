import { useSearchParams } from 'react-router';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { BookingSummary } from '../bookings/components';
import { useAllBookings, useBookingAction, useBookingPolicy } from '../bookings/hooks';
import { ReasonConfirm } from '../bookings/ReasonConfirm';

const PAGE_SIZE = 10;

function Decision({ id }: { id: string }) {
  const action = useBookingAction();
  return (
    <div className="flex flex-wrap gap-2">
      <ReasonConfirm
        triggerLabel="Approve"
        confirmLabel="Confirm approval"
        variant="primary"
        reasonLabel="Note (optional)"
        pending={action.isPending}
        onConfirm={(reason) => action.mutateAsync({ id, action: 'approve', reason })}
      />
      <ReasonConfirm
        triggerLabel="Reject"
        confirmLabel="Confirm rejection"
        variant="danger"
        reasonLabel="Reason (required)"
        reasonRequired
        pending={action.isPending}
        onConfirm={(reason) => action.mutateAsync({ id, action: 'reject', reason })}
      />
    </div>
  );
}

/** Pending requests, soonest first, so the most urgent decisions are on top. */
export function ApprovalsPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pending = useAllBookings({ status: 'PENDING', page, limit: PAGE_SIZE });
  const policy = useBookingPolicy();

  let body;
  if (pending.isPending || policy.isPending) body = <LoadingState label="Loading requests…" />;
  else if (pending.isError || policy.isError) {
    body = (
      <ErrorState
        title="Could not load pending requests"
        message={normalizeError(pending.error ?? policy.error).message}
        onRetry={() => void pending.refetch()}
      />
    );
  } else if (pending.data.items.length === 0) {
    body = <EmptyState title="No pending requests">New lab requests will appear here.</EmptyState>;
  } else {
    body = (
      <>
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {pending.data.items.map((booking) => (
            <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <BookingSummary booking={booking} timezone={policy.data.timezone} showUser />
              <Decision id={booking.id} />
            </li>
          ))}
        </ul>
        <Pagination
          meta={pending.data.meta}
          onPageChange={(value) => setParams({ page: String(value) })}
        />
      </>
    );
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Approvals</h1>
      {body}
    </section>
  );
}
