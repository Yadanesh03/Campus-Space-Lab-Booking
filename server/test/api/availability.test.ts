import { Roles, type Paginated, type RoomDto } from '@campusspace/shared';
import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Blackout } from '../../src/models/blackout.model';
import { Booking } from '../../src/models/booking.model';
import { Room } from '../../src/models/room.model';
import { availableRoomsFilter, busyBookingsFilter } from '../../src/services/availability.service';
import { overlapping } from '../../src/services/booking.service';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';
import { insertBooking } from '../helpers/bookings';
import { createRoom } from '../helpers/rooms';
import { campus, freezeClock, iso } from '../helpers/time';

let app: Express;
let admin: Awaited<ReturnType<typeof createUser>>;
let cookie: string;

// Searched slot throughout: Wed 16 Jan 2030, 10:00–11:00 campus time.
const SLOT = { start: '2030-01-16T10:00', end: '2030-01-16T11:00' };

beforeEach(async () => {
  freezeClock(); // Tue 15 Jan 2030, 09:00 campus time
  app = createTestApp();
  admin = await createUser({ role: Roles.ADMIN });
  cookie = sessionCookieFor(admin.id);
});

async function search(params: Record<string, string | string[]> = {}, as = cookie) {
  const query = new URLSearchParams();
  query.set('start', iso(SLOT.start));
  query.set('end', iso(SLOT.end));
  for (const [key, value] of Object.entries(params)) {
    query.delete(key);
    for (const v of [value].flat()) query.append(key, v);
  }
  return request(app).get(`/api/rooms/available?${query.toString()}`).set('Cookie', as);
}

const names = (body: Paginated<RoomDto>) => body.items.map((room) => room.name);

describe('GET /api/rooms/available: validation', () => {
  it('requires a session', async () => {
    await request(app).get('/api/rooms/available').expect(401);
  });

  it('requires start and end as ISO date-times', async () => {
    const res = await request(app).get('/api/rooms/available?start=tomorrow').set('Cookie', cookie);
    expect(res.status).toBe(400);
    expect((res.body.error.details as { path: string }[]).map((d) => d.path).sort()).toEqual([
      'end',
      'start',
    ]);
  });

  it.each([
    ['off the 15-minute grid', { start: iso('2030-01-16T10:05') }, 'start'],
    ['in the past', { start: iso('2030-01-14T10:00'), end: iso('2030-01-14T11:00') }, 'start'],
    ['ending before it starts', { end: iso('2030-01-16T09:00') }, 'end'],
    ['longer than a booking may last', { end: iso('2030-01-16T14:15') }, 'end'],
  ])('rejects a range %s', async (_label, params, path) => {
    const res = await search(params);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe(path);
  });

  it("applies the caller's advance window", async () => {
    const student = sessionCookieFor((await createUser({ role: Roles.STUDENT })).id);
    const far = { start: iso('2030-02-20T10:00'), end: iso('2030-02-20T11:00') };
    const res = await search(far, student);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ADVANCE_LIMIT_EXCEEDED');
    expect((await search(far)).status).toBe(200); // admins have no window
  });
});

describe('overlap rules', () => {
  it('returns only rooms free for the whole range', async () => {
    const rooms = Object.fromEntries(
      await Promise.all(
        [
          'Free',
          'Exact',
          'Overlaps start',
          'Overlaps end',
          'Inside',
          'Contains',
          'Touches before',
          'Touches after',
          'Pending',
          'Cancelled',
          'Rejected',
          'Other day',
        ].map(async (name) => [name, await createRoom({ name })] as const),
      ),
    );
    const book = (
      room: string,
      start: string,
      end: string,
      status?: 'PENDING' | 'CANCELLED' | 'REJECTED',
    ) => insertBooking({ room: rooms[room]!._id, user: admin._id, start, end, status });

    await book('Exact', '2030-01-16T10:00', '2030-01-16T11:00');
    await book('Overlaps start', '2030-01-16T09:30', '2030-01-16T10:15');
    await book('Overlaps end', '2030-01-16T10:45', '2030-01-16T11:30');
    await book('Inside', '2030-01-16T10:15', '2030-01-16T10:30');
    await book('Contains', '2030-01-16T09:00', '2030-01-16T12:00');
    await book('Touches before', '2030-01-16T09:00', '2030-01-16T10:00');
    await book('Touches after', '2030-01-16T11:00', '2030-01-16T12:00');
    await book('Pending', '2030-01-16T10:00', '2030-01-16T11:00', 'PENDING');
    await book('Cancelled', '2030-01-16T10:00', '2030-01-16T11:00', 'CANCELLED');
    await book('Rejected', '2030-01-16T10:00', '2030-01-16T11:00', 'REJECTED');
    await book('Other day', '2030-01-17T10:00', '2030-01-17T11:00');

    const res = await search({ limit: '50' });
    expect(res.status).toBe(200);
    expect(names(res.body).sort()).toEqual(
      ['Cancelled', 'Free', 'Other day', 'Rejected', 'Touches after', 'Touches before'].sort(),
    );
  });

  it('never lists inactive rooms', async () => {
    await createRoom({ name: 'Open' });
    await createRoom({ name: 'Closed', isActive: false });
    expect(names((await search()).body)).toEqual(['Open']);
  });
});

describe('catalogue filters', () => {
  beforeEach(async () => {
    const busy = await createRoom({ name: 'Busy Hall', building: 'Main Block', capacity: 200 });
    await insertBooking({ room: busy._id, user: admin._id, ...SLOT });
    await createRoom({
      name: 'Small Room',
      building: 'Main Block',
      capacity: 10,
      features: ['WHITEBOARD'],
    });
    await createRoom({
      name: 'Big Room',
      building: 'Main Block',
      capacity: 80,
      features: ['PROJECTOR', 'AC'],
    });
    await createRoom({
      name: 'Chem Lab',
      type: 'LAB',
      building: 'Science Block',
      capacity: 40,
      features: ['AC'],
    });
  });

  it.each([
    [{}, ['Big Room', 'Small Room', 'Chem Lab']],
    [{ type: 'LAB' }, ['Chem Lab']],
    [{ building: 'Main Block' }, ['Big Room', 'Small Room']],
    [{ minCapacity: '40' }, ['Big Room', 'Chem Lab']],
    [{ features: ['AC'] }, ['Big Room', 'Chem Lab']],
    [{ features: 'PROJECTOR,AC' }, ['Big Room']],
    [{ q: 'room' }, ['Big Room', 'Small Room']],
    [{ type: 'ROOM', minCapacity: '100' }, []],
  ])('%j → %j (sorted by building, then name)', async (params, expected) => {
    const res = await search(params);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual(expected);
  });

  it('paginates the free rooms', async () => {
    const res = await search({ limit: '2', page: '2' });
    expect(names(res.body)).toEqual(['Chem Lab']);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });
});

describe('blackouts', () => {
  let seminar: Awaited<ReturnType<typeof createRoom>>;

  beforeEach(async () => {
    seminar = await createRoom({ name: 'Seminar', building: 'Main Block' });
    await createRoom({ name: 'Annex Room', building: 'Annex' });
    await createRoom({ name: 'Main Hall', building: 'Main Block' });
  });

  const blackout = (fields: {
    room?: mongoose.Types.ObjectId;
    building: string;
    start: string;
    end: string;
  }) =>
    Blackout.create({
      scope: fields.room ? 'ROOM' : 'BUILDING',
      room: fields.room ?? null,
      building: fields.building,
      start: campus(fields.start),
      end: campus(fields.end),
      reason: 'Closed',
      createdBy: admin._id,
    });

  it('hides a blacked-out room', async () => {
    await blackout({
      room: seminar._id,
      building: 'Main Block',
      start: '2030-01-16T08:00',
      end: '2030-01-16T10:30',
    });
    expect(names((await search()).body)).toEqual(['Annex Room', 'Main Hall']);
  });

  it('hides every room in a blacked-out building', async () => {
    await blackout({ building: 'Main Block', start: '2030-01-16T10:30', end: '2030-01-17T00:00' });
    expect(names((await search()).body)).toEqual(['Annex Room']);
    expect(names((await search({ building: 'Main Block' })).body)).toEqual([]);
  });

  it('ignores blackouts that only touch the range', async () => {
    await blackout({ building: 'Main Block', start: '2030-01-16T11:00', end: '2030-01-16T12:00' });
    await blackout({
      room: seminar._id,
      building: 'Main Block',
      start: '2030-01-16T08:00',
      end: '2030-01-16T10:00',
    });
    expect(names((await search()).body)).toEqual(['Annex Room', 'Main Hall', 'Seminar']);
  });

  it('agrees with booking: a listed room can be booked, an unlisted one cannot', async () => {
    await blackout({ building: 'Annex', start: SLOT.start, end: SLOT.end });
    const listed = (await search()).body as Paginated<RoomDto>;
    const annex = await Room.findOne({ name: 'Annex Room' }).lean();
    const body = (roomId: string) => ({
      roomId,
      start: iso(SLOT.start),
      end: iso(SLOT.end),
      purpose: 'Meet',
    });

    for (const room of listed.items) {
      await request(app)
        .post('/api/bookings')
        .set('Cookie', cookie)
        .send(body(room.id))
        .expect(201);
    }
    const refused = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send(body(annex!._id.toString()));
    expect(refused.body.error.code).toBe('ROOM_BLACKED_OUT');
  });
});

/** Every stage name and index name in an explain() plan tree. */
function planStages(plan: unknown): { stages: string[]; indexes: string[] } {
  const stages: string[] = [];
  const indexes: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    if (typeof record.stage === 'string') stages.push(record.stage);
    if (typeof record.indexName === 'string') indexes.push(record.indexName);
    Object.values(record).forEach(walk);
  };
  walk(plan);
  return { stages, indexes };
}

async function winningPlan(command: Record<string, unknown>) {
  const result = await mongoose.connection.db!.command({
    explain: command,
    verbosity: 'queryPlanner',
  });
  return planStages(
    (result as { queryPlanner: { winningPlan: unknown } }).queryPlanner.winningPlan,
  );
}

describe('index usage (explain)', () => {
  const start = campus(SLOT.start);
  const end = campus(SLOT.end);

  beforeEach(async () => {
    // Enough data that a collection scan would be a real choice for the planner.
    const rooms = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        createRoom({
          name: `Room ${i}`,
          building: i % 2 ? 'Main Block' : 'Annex',
          type: i % 3 ? 'ROOM' : 'LAB',
        }),
      ),
    );
    await Booking.insertMany(
      rooms.flatMap((room, i) =>
        Array.from({ length: 10 }, (_, d) => ({
          room: room._id,
          user: admin._id,
          start: campus(
            `2030-01-${String(16 + d).padStart(2, '0')}T${String(8 + (i % 8)).padStart(2, '0')}:00`,
          ),
          end: campus(
            `2030-01-${String(16 + d).padStart(2, '0')}T${String(9 + (i % 8)).padStart(2, '0')}:00`,
          ),
          purpose: 'Load',
          status: d % 4 === 0 ? 'CANCELLED' : 'APPROVED',
          statusReason: null,
        })),
      ),
    );
  });

  it('finds busy rooms through the { status, start, end } index', async () => {
    const plan = await winningPlan({
      distinct: 'bookings',
      key: 'room',
      query: busyBookingsFilter(start, end),
    });
    expect(plan.stages).not.toContain('COLLSCAN');
    expect(plan.indexes).toContain('status_1_start_1_end_1');
  });

  it('finds overlapping blackouts through the { end, start } index', async () => {
    const plan = await winningPlan({ find: 'blackouts', filter: overlapping(start, end) });
    expect(plan.stages).not.toContain('COLLSCAN');
    expect(plan.indexes).toContain('end_1_start_1');
  });

  it('filters the catalogue through a room index', async () => {
    await Blackout.create({
      scope: 'BUILDING',
      room: null,
      building: 'Annex',
      start,
      end,
      reason: 'x',
      createdBy: admin._id,
    });
    const filter = await availableRoomsFilter({ start, end, page: 1, limit: 20, type: 'ROOM' });
    const plan = await winningPlan({ find: 'rooms', filter });
    expect(plan.stages).not.toContain('COLLSCAN');
    expect(plan.stages).toContain('IXSCAN');
  });

  it('checks a booking conflict through the { room, status, start, end } index', async () => {
    const room = await Room.findOne().lean();
    const plan = await winningPlan({
      find: 'bookings',
      filter: {
        room: room!._id,
        status: { $in: ['PENDING', 'APPROVED'] },
        ...overlapping(start, end),
      },
    });
    expect(plan.indexes).toContain('room_1_status_1_start_1_end_1');
  });
});
