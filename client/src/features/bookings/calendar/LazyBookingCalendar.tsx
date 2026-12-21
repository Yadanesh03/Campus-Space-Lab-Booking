import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingState } from '../../../components/ui/States';
import type { BookingCalendar as BookingCalendarImpl } from './BookingCalendar';

// FullCalendar is most of the client bundle; load it only on pages that show a calendar.
const BookingCalendar = lazy(() =>
  import('./BookingCalendar').then((module) => ({ default: module.BookingCalendar })),
);

export function LazyBookingCalendar(props: ComponentProps<typeof BookingCalendarImpl>) {
  return (
    <Suspense fallback={<LoadingState label="Loading calendar…" />}>
      <BookingCalendar {...props} />
    </Suspense>
  );
}
