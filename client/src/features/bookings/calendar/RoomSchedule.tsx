import type { BookingDto, RoomDto, ScheduleQuery } from '@campusspace/shared';
import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router';
import { ErrorState } from '../../../components/ui/States';
import { normalizeError } from '../../../lib/api';
import { useCurrentUser } from '../../auth/hooks';
import { bookingLink } from '../../rooms/availability';
import { useRoomSchedule } from '../hooks';
import { LazyBookingCalendar } from './LazyBookingCalendar';
import { BookingQuickView } from './BookingQuickView';
import { scheduleToEvents, selectionToWhen } from './events';

/**
 * A room's calendar: drag across free time to book it, click a booking you can see to
 * act on it (admins can approve, reject or cancel from here).
 */
export function RoomSchedule({ room, timezone }: { room: RoomDto; timezone: string }) {
  const [range, setRange] = useState<ScheduleQuery | null>(null);
  const [selected, setSelected] = useState<BookingDto | null>(null);
  const schedule = useRoomSchedule(room.id, range);
  const { data: user } = useCurrentUser();
  const navigate = useNavigate();

  const events = useMemo(
    () =>
      schedule.data && user
        ? scheduleToEvents(schedule.data, { id: user.id, isAdmin: user.role === 'ADMIN' })
        : [],
    [schedule.data, user],
  );

  const onSelect = (start: Date, end: Date) => {
    const when = selectionToWhen(start, end, timezone);
    if (!when) {
      toast.error('Pick a future time range within one day');
      return;
    }
    void navigate(bookingLink(room.id, when));
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Schedule</h2>
        <p className="text-xs text-slate-500">
          {room.isActive ? 'Drag across free time to book it. ' : ''}Times in {timezone}.
        </p>
      </div>
      {schedule.isError && (
        <ErrorState
          title="Could not load the schedule"
          message={normalizeError(schedule.error).message}
          onRetry={() => void schedule.refetch()}
        />
      )}
      <LazyBookingCalendar
        timezone={timezone}
        events={events}
        loading={schedule.isFetching}
        onRangeChange={setRange}
        onEventClick={({ booking }) => setSelected(booking)}
        onSelect={room.isActive ? onSelect : undefined}
      />
      {selected && (
        <BookingQuickView
          booking={selected}
          user={user}
          timezone={timezone}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
