import type { BookingDto, BookingScope } from '@campusspace/shared';
import { Link, useSearchParams } from 'react-router';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { BookingSummary } from './components';
import { isCancellable } from './status';
import { useBookingAction, useBookingPolicy, useMyBookings } from './hooks';
import { MyBookingsCalendar } from './calendar/MyBookingsCalendar';
import { ReasonConfirm } from './ReasonConfirm';

type View = Exclude<BookingScope, 'all'> | 'calendar';

const VIEWS: { value: View; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'calendar', label: 'Calendar' },
];
const PAGE_SIZE = 10;

function CancelButton({ booking }: { booking: BookingDto }) {
  const action = useBookingAction();
  return (
    <ReasonConfirm
      triggerLabel="Cancel booking"
      confirmLabel="Confirm cancel"
      reasonLabel="Reason (optional)"
      pending={action.isPending}
      onConfirm={(reason) => action.mutateAsync({ id: booking.id, action: 'cancel', reason })}
    />
  );
}

export function MyBookingsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('view') ?? params.get('scope');
  const view: View = requested === 'past' || requested === 'calendar' ? requested : 'upcoming';
  const scope: BookingScope = view === 'past' ? 'past' : 'upcoming';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const bookings = useMyBookings(view === 'calendar' ? null : { scope, page, limit: PAGE_SIZE });
  const policy = useBookingPolicy();

  const setView = (value: View) => setParams(value === 'upcoming' ? {} : { view: value });
  const setPage = (value: number) =>
    setParams({ ...(view === 'past' ? { view } : {}), page: String(value) });

  let body;
  if (view === 'calendar') {
    body = policy.isSuccess ? (
      <MyBookingsCalendar timezone={policy.data.timezone} />
    ) : (
      <LoadingState label="Loading…" />
    );
  } else if (bookings.isPending || policy.isPending)
    body = <LoadingState label="Loading bookings…" />;
  else if (bookings.isError || policy.isError) {
    body = (
      <ErrorState
        title="Could not load your bookings"
        message={normalizeError(bookings.error ?? policy.error).message}
        onRetry={() => void bookings.refetch()}
      />
    );
  } else if (bookings.data.items.length === 0) {
    body = (
      <EmptyState title={scope === 'upcoming' ? 'No upcoming bookings' : 'No past bookings'}>
        {scope === 'upcoming' ? 'Find a room and book it from its page.' : 'Nothing here yet.'}
      </EmptyState>
    );
  } else {
    const timezone = policy.data.timezone;
    body = (
      <>
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {bookings.data.items.map((booking) => (
            <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <BookingSummary booking={booking} timezone={timezone} />
              {isCancellable(booking) && <CancelButton booking={booking} />}
            </li>
          ))}
        </ul>
        <Pagination meta={bookings.data.meta} onPageChange={setPage} />
      </>
    );
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">My bookings</h1>
        <Link to="/rooms" className="text-sm text-indigo-700 underline">
          Book a room
        </Link>
      </header>
      <div role="tablist" aria-label="Booking period" className="flex gap-1">
        {VIEWS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={view === option.value}
            onClick={() => setView(option.value)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              view === option.value
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {body}
    </section>
  );
}
