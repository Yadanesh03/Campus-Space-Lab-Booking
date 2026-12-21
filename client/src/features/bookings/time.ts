import { DateTime } from 'luxon';

/**
 * Bookings are stored in UTC but chosen and shown in the campus time zone, whatever the
 * browser's own zone is.
 */

/** "HH:mm" options from 00:00 to 23:45 (start) or 00:15 to 24:00 (end). */
export function timeOptions(slotMinutes: number, kind: 'start' | 'end'): string[] {
  const options: string[] = [];
  const first = kind === 'start' ? 0 : slotMinutes;
  const last = kind === 'start' ? 24 * 60 - slotMinutes : 24 * 60;
  for (let minutes = first; minutes <= last; minutes += slotMinutes) {
    const h = String(Math.floor(minutes / 60)).padStart(2, '0');
    const m = String(minutes % 60).padStart(2, '0');
    options.push(`${h}:${m}`);
  }
  return options;
}

/** Campus date ("2030-01-16") + time ("10:00", or "24:00" for midnight) → UTC ISO string. */
export function campusToUtcIso(date: string, time: string, timezone: string): string | null {
  const [h, m] = time.split(':').map(Number);
  const day = DateTime.fromISO(date, { zone: timezone });
  if (!day.isValid || h === undefined || m === undefined) return null;
  return day.startOf('day').plus({ hours: h, minutes: m }).toUTC().toISO();
}

/** Today's date in the campus zone, for the date input's minimum. */
export function campusToday(timezone: string): string {
  return DateTime.now().setZone(timezone).toISODate() ?? '';
}

export function formatDateTime(iso: string, timezone: string): string {
  return DateTime.fromISO(iso, { zone: timezone }).toFormat('ccc d LLL yyyy, HH:mm');
}

/** "Wed 16 Jan 2030, 10:00–11:30", or both dates when the range crosses midnight. */
export function formatRange(startIso: string, endIso: string, timezone: string): string {
  const start = DateTime.fromISO(startIso, { zone: timezone });
  const end = DateTime.fromISO(endIso, { zone: timezone });
  return start.hasSame(end, 'day')
    ? `${start.toFormat('ccc d LLL yyyy, HH:mm')}–${end.toFormat('HH:mm')}`
    : `${start.toFormat('ccc d LLL yyyy, HH:mm')} – ${end.toFormat('ccc d LLL yyyy, HH:mm')}`;
}

/** `timeOptions` for a select, with midnight labelled. */
export function timeSelectOptions(
  slotMinutes: number,
  kind: 'start' | 'end',
): (string | { value: string; label: string })[] {
  return timeOptions(slotMinutes, kind).map((time) =>
    time === '24:00' ? { value: time, label: '24:00 (midnight)' } : time,
  );
}
