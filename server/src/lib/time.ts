import { DateTime } from 'luxon';

/**
 * Human-readable range in the campus time zone, e.g. "Mon 22 Dec 2026, 10:00–11:30".
 * Ranges crossing midnight show both dates.
 */
export function formatCampusRange(start: Date, end: Date, timezone: string): string {
  const from = DateTime.fromJSDate(start, { zone: timezone });
  const to = DateTime.fromJSDate(end, { zone: timezone });
  const sameDay = from.hasSame(to, 'day');
  return sameDay
    ? `${from.toFormat('ccc d LLL yyyy, HH:mm')}–${to.toFormat('HH:mm')}`
    : `${from.toFormat('ccc d LLL yyyy, HH:mm')} – ${to.toFormat('ccc d LLL yyyy, HH:mm')}`;
}
