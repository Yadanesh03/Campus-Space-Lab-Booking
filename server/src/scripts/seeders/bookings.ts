import { BookingStatuses, type BookingStatus } from '@campusspace/shared';
import { DateTime } from 'luxon';
import { config } from '../../config/env';
import { Booking } from '../../models/booking.model';
import { BookingEvent } from '../../models/bookingEvent.model';
// Imported so the seed's reset also clears these collections.
import '../../models/blackout.model';
import '../../models/notification.model';
import { Room } from '../../models/room.model';
import { User } from '../../models/user.model';
import type { Seeder } from './index';

interface SeedBooking {
  email: string;
  room: string;
  /** Campus-local days from today. */
  dayOffset: number;
  from: string;
  to: string;
  purpose: string;
  status: BookingStatus;
}

/**
 * A few bookings relative to "now" so the demo always has something upcoming,
 * including a pending lab request waiting in the admin approvals queue.
 */
const DEMO_BOOKINGS: SeedBooking[] = [
  {
    email: 'student@campus.test',
    room: 'Chemistry Lab',
    dayOffset: 1,
    from: '10:00',
    to: '11:30',
    purpose: 'Titration practice',
    status: BookingStatuses.PENDING,
  },
  {
    email: 'student@campus.test',
    room: 'Seminar Room 101',
    dayOffset: 2,
    from: '14:00',
    to: '15:00',
    purpose: 'Project group meeting',
    status: BookingStatuses.APPROVED,
  },
  {
    email: 'student2@campus.test',
    room: 'Computer Lab 1',
    dayOffset: 3,
    from: '09:00',
    to: '10:00',
    purpose: 'Coding club',
    status: BookingStatuses.PENDING,
  },
  {
    email: 'faculty@campus.test',
    room: 'Lecture Hall A',
    dayOffset: 1,
    from: '09:00',
    to: '11:00',
    purpose: 'Guest lecture',
    status: BookingStatuses.APPROVED,
  },
];

function at(dayOffset: number, time: string): Date {
  const [hour, minute] = time.split(':').map(Number);
  return DateTime.now()
    .setZone(config.CAMPUS_TIMEZONE)
    .startOf('day')
    .plus({ days: dayOffset })
    .set({ hour, minute })
    .toJSDate();
}

export const bookingsSeeder: Seeder = {
  name: 'bookings',
  run: async () => {
    const [users, rooms] = await Promise.all([User.find().lean(), Room.find().lean()]);
    const userId = (email: string) => users.find((u) => u.email === email)?._id;
    const roomId = (name: string) => rooms.find((r) => r.name === name)?._id;

    let count = 0;
    for (const seed of DEMO_BOOKINGS) {
      const user = userId(seed.email);
      const room = roomId(seed.room);
      if (!user || !room)
        throw new Error(`Seed booking refers to unknown ${seed.email} / ${seed.room}`);
      const booking = await Booking.create({
        user,
        room,
        start: at(seed.dayOffset, seed.from),
        end: at(seed.dayOffset, seed.to),
        purpose: seed.purpose,
        status: seed.status,
        statusReason: null,
      });
      await BookingEvent.create({
        booking: booking._id,
        actor: user,
        from: null,
        to: seed.status,
        reason: null,
      });
      count += 1;
    }
    return count;
  },
};
