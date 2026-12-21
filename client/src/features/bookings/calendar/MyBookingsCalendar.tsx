import type { BookingDto, ScheduleQuery } from '@campusspace/shared';
import { useMemo, useState } from 'react';
import { ErrorState } from '../../../components/ui/States';
import { normalizeError } from '../../../lib/api';
import { useCurrentUser } from '../../auth/hooks';
import { useMyBookings } from '../hooks';
import { LazyBookingCalendar } from './LazyBookingCalendar';
import { BookingQuickView } from './BookingQuickView';
import { myBookingsToEvents } from './events';

/** Largest page the API serves; a person's bookings in a six-week window fit easily. */
const CALENDAR_LIMIT = 100;

export function MyBookingsCalendar({ timezone }: { timezone: string }) {
  const [range, setRange] = useState<ScheduleQuery | null>(null);
  const [selected, setSelected] = useState<BookingDto | null>(null);
  const { data: user } = useCurrentUser();
  const bookings = useMyBookings(
    range && { scope: 'all', from: range.from, to: range.to, page: 1, limit: CALENDAR_LIMIT },
  );
  const events = useMemo(
    () => (bookings.data ? myBookingsToEvents(bookings.data.items) : []),
    [bookings.data],
  );

  return (
    <div className="space-y-3">
      {bookings.isError && (
        <ErrorState
          title="Could not load your bookings"
          message={normalizeError(bookings.error).message}
          onRetry={() => void bookings.refetch()}
        />
      )}
      <LazyBookingCalendar
        timezone={timezone}
        events={events}
        loading={bookings.isFetching}
        onRangeChange={setRange}
        onEventClick={({ booking }) => setSelected(booking)}
      />
      {selected && (
        <BookingQuickView
          booking={selected}
          user={user}
          timezone={timezone}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
