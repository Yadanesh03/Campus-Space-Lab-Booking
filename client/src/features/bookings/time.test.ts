import { describe, expect, it } from 'vitest';
import { campusToUtcIso, formatRange, timeOptions } from './time';

describe('booking time helpers', () => {
  it('offers 15-minute steps for start and end times', () => {
    const starts = timeOptions(15, 'start');
    expect(starts.slice(0, 3)).toEqual(['00:00', '00:15', '00:30']);
    expect(starts.at(-1)).toBe('23:45');
    const ends = timeOptions(15, 'end');
    expect(ends[0]).toBe('00:15');
    expect(ends.at(-1)).toBe('24:00');
  });

  it('converts campus wall time to UTC regardless of the browser zone', () => {
    expect(campusToUtcIso('2030-01-16', '10:00', 'Asia/Kolkata')).toBe('2030-01-16T04:30:00.000Z');
    expect(campusToUtcIso('2030-01-16', '24:00', 'Asia/Kolkata')).toBe('2030-01-16T18:30:00.000Z');
    expect(campusToUtcIso('2030-07-01', '09:00', 'Europe/London')).toBe('2030-07-01T08:00:00.000Z');
    expect(campusToUtcIso('not-a-date', '09:00', 'Asia/Kolkata')).toBeNull();
  });

  it('formats ranges in the campus zone', () => {
    expect(
      formatRange('2030-01-16T04:30:00.000Z', '2030-01-16T05:30:00.000Z', 'Asia/Kolkata'),
    ).toBe('Wed 16 Jan 2030, 10:00–11:00');
    expect(
      formatRange('2030-01-16T17:30:00.000Z', '2030-01-16T19:30:00.000Z', 'Asia/Kolkata'),
    ).toBe('Wed 16 Jan 2030, 23:00 – Thu 17 Jan 2030, 01:00');
  });
});
