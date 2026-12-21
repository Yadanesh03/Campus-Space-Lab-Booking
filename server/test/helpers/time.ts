import { DateTime } from 'luxon';
import { vi } from 'vitest';
import { clock } from '../../src/lib/clock';

export const CAMPUS_TZ = 'Asia/Kolkata';

/** A campus-local wall time ("2030-01-15T10:00") as a UTC Date. */
export function campus(local: string): Date {
  const dt = DateTime.fromISO(local, { zone: CAMPUS_TZ });
  if (!dt.isValid) throw new Error(`Bad test time: ${local}`);
  return dt.toJSDate();
}

export const iso = (local: string): string => campus(local).toISOString();

/**
 * Freezes the application clock. Default: Tue 15 Jan 2030, 09:00 campus time, so
 * fixtures can use readable absolute times on the following days.
 */
export function freezeClock(local = '2030-01-15T09:00'): Date {
  const now = campus(local);
  vi.spyOn(clock, 'now').mockReturnValue(now);
  return now;
}
