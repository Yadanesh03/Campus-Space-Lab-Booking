import type { BookingDto, UserDto } from '@campusspace/shared';
import { Link } from 'react-router';
import { BookingActions } from '../BookingActions';
import { StatusBadge } from '../components';
import { formatRange } from '../time';

/** Panel under a calendar for the booking that was clicked, with its actions. */
export function BookingQuickView({
  booking,
  user,
  timezone,
  onClose,
}: {
  booking: BookingDto;
  user: UserDto | null | undefined;
  timezone: string;
  onClose: () => void;
}) {
  return (
    <section
      aria-label="Selected booking"
      className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{booking.room.name}</h2>
            <StatusBadge status={booking.status} />
          </div>
          <p className="text-sm text-slate-700">
            {formatRange(booking.start, booking.end, timezone)}
          </p>
          <p className="text-sm text-slate-600">
            {booking.user.id === user?.id ? 'You' : booking.user.name} · {booking.purpose}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
        >
          Close
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <BookingActions booking={booking} user={user} onDone={onClose} />
        <Link to={`/bookings/${booking.id}`} className="text-sm text-indigo-700 underline">
          Details and history
        </Link>
      </div>
    </section>
  );
}
