import type { BookingDto, BookingEventDto, BookingStatus } from '@campusspace/shared';
import { Link } from 'react-router';
import { reasonLabel, STATUS_LABELS } from './status';
import { formatDateTime, formatRange } from './time';

const STATUS_STYLES: Record<BookingStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-red-100 text-red-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function BookingSummary({
  booking,
  timezone,
  showUser = false,
}: {
  booking: BookingDto;
  timezone: string;
  showUser?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/bookings/${booking.id}`} className="font-medium text-indigo-700 underline">
          {booking.room.name}
        </Link>
        <span className="text-sm text-slate-500">{booking.room.building}</span>
        <StatusBadge status={booking.status} />
      </div>
      <p className="text-sm text-slate-700">{formatRange(booking.start, booking.end, timezone)}</p>
      <p className="truncate text-sm text-slate-500">
        {showUser && (
          <>
            {booking.user.name} ({booking.user.email}) ·{' '}
          </>
        )}
        {booking.purpose}
      </p>
    </div>
  );
}

function describeEvent(event: BookingEventDto): string {
  if (event.from === null) {
    return event.to === 'PENDING'
      ? 'Requested (awaiting approval)'
      : 'Booked (approved automatically)';
  }
  return `${STATUS_LABELS[event.from]} → ${STATUS_LABELS[event.to]}`;
}

/** Audit history, oldest first. */
export function BookingHistory({
  events,
  timezone,
}: {
  events: BookingEventDto[];
  timezone: string;
}) {
  if (events.length === 0) return <p className="text-sm text-slate-500">No history yet.</p>;
  return (
    <ol aria-label="Booking history" className="space-y-3 border-l-2 border-slate-200 pl-4">
      {events.map((event) => (
        <li key={event.id} className="text-sm">
          <p className="font-medium text-slate-800">{describeEvent(event)}</p>
          <p className="text-slate-500">
            {event.actor?.name ?? 'System'} · {formatDateTime(event.at, timezone)}
          </p>
          {event.reason && <p className="text-slate-700">Reason: {reasonLabel(event.reason)}</p>}
        </li>
      ))}
    </ol>
  );
}
