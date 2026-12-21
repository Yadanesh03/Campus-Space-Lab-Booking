import { BOOKING_STATUSES, type BookingStatus } from '@campusspace/shared';
import { useId } from 'react';
import { useSearchParams } from 'react-router';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { BookingSummary } from '../bookings/components';
import { STATUS_LABELS } from '../bookings/status';
import { useAllBookings, useBookingPolicy } from '../bookings/hooks';

const PAGE_SIZE = 20;

function parseStatus(value: string | null): BookingStatus | undefined {
  return BOOKING_STATUSES.find((status) => status === value);
}

export function AllBookingsPage() {
  const [params, setParams] = useSearchParams();
  const status = parseStatus(params.get('status'));
  const page = Math.max(1, Number(params.get('page')) || 1);
  const bookings = useAllBookings({ status, page, limit: PAGE_SIZE });
  const policy = useBookingPolicy();
  const statusId = useId();

  const update = (next: { status?: BookingStatus; page?: number }) => {
    const query: Record<string, string> = {};
    if (next.status) query.status = next.status;
    if (next.page && next.page > 1) query.page = String(next.page);
    setParams(query);
  };

  let body;
  if (bookings.isPending || policy.isPending) body = <LoadingState label="Loading bookings…" />;
  else if (bookings.isError || policy.isError) {
    body = (
      <ErrorState
        title="Could not load bookings"
        message={normalizeError(bookings.error ?? policy.error).message}
        onRetry={() => void bookings.refetch()}
      />
    );
  } else if (bookings.data.items.length === 0) {
    body = <EmptyState title="No bookings">Nothing matches this filter.</EmptyState>;
  } else {
    body = (
      <>
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {bookings.data.items.map((booking) => (
            <li key={booking.id} className="p-4">
              <BookingSummary booking={booking} timezone={policy.data.timezone} showUser />
            </li>
          ))}
        </ul>
        <Pagination
          meta={bookings.data.meta}
          onPageChange={(value) => update({ status, page: value })}
        />
      </>
    );
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">All bookings</h1>
        <div>
          <label htmlFor={statusId} className="block text-sm font-medium text-slate-700">
            Status
          </label>
          <select
            id={statusId}
            value={status ?? ''}
            onChange={(e) => update({ status: parseStatus(e.target.value) })}
            className="mt-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {BOOKING_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </header>
      {body}
    </section>
  );
}
