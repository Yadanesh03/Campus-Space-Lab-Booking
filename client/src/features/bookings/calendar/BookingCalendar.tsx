import type { DateSelectArg, DatesSetArg, EventClickArg, EventInput } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import luxonPlugin from '@fullcalendar/luxon3';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import type { CalendarEventProps } from './events';
import './calendar.css';

export interface CalendarRange {
  from: string;
  to: string;
}

function isNarrowScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
}

/**
 * FullCalendar set up for campus bookings: shown in the campus time zone (via Luxon),
 * week view with 15-minute snapping, Monday first. Data comes in through `events`; the
 * visible range goes out through `onRangeChange` so the caller can fetch it.
 */
export function BookingCalendar({
  timezone,
  events,
  onRangeChange,
  onEventClick,
  onSelect,
  loading = false,
}: {
  timezone: string;
  events: EventInput[];
  onRangeChange: (range: CalendarRange) => void;
  onEventClick?: (props: CalendarEventProps) => void;
  /** Enables drag-to-select; receives the selected range. */
  onSelect?: (start: Date, end: Date) => void;
  loading?: boolean;
}) {
  const narrow = isNarrowScreen();
  return (
    <div
      className="cs-calendar rounded-lg border border-slate-200 bg-white p-2 sm:p-4"
      aria-busy={loading || undefined}
    >
      <FullCalendar
        plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin, luxonPlugin]}
        timeZone={timezone}
        initialView={narrow ? 'timeGridDay' : 'timeGridWeek'}
        headerToolbar={
          narrow
            ? { left: 'prev,next', center: 'title', right: 'today' }
            : {
                left: 'prev,next today',
                center: 'title',
                right: 'timeGridDay,timeGridWeek,dayGridMonth',
              }
        }
        buttonText={{ today: 'Today', day: 'Day', week: 'Week', month: 'Month' }}
        firstDay={1}
        allDaySlot={false}
        nowIndicator
        height={narrow ? 560 : 680}
        slotDuration="00:30:00"
        snapDuration="00:15:00"
        scrollTime="08:00:00"
        slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        events={events}
        datesSet={(arg: DatesSetArg) => onRangeChange({ from: arg.startStr, to: arg.endStr })}
        eventClick={(arg: EventClickArg) => {
          arg.jsEvent.preventDefault();
          onEventClick?.(arg.event.extendedProps as CalendarEventProps);
        }}
        selectable={Boolean(onSelect)}
        selectMirror
        unselectAuto
        selectOverlap={false}
        select={(arg: DateSelectArg) => {
          arg.view.calendar.unselect();
          onSelect?.(arg.start, arg.end);
        }}
      />
    </div>
  );
}
