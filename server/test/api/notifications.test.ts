import type { Types } from 'mongoose';
import type { NotificationDto, Paginated } from '@campusspace/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Notification } from '../../src/models/notification.model';
import { createTestApp } from '../helpers/app';
import { createUser, sessionCookieFor } from '../helpers/auth';

let app: Express;
let user: Awaited<ReturnType<typeof createUser>>;
let cookie: string;

beforeEach(async () => {
  app = createTestApp();
  user = await createUser();
  cookie = sessionCookieFor(user.id);
});

async function notify(userId: Types.ObjectId, message: string, readAt: Date | null = null) {
  return Notification.create({
    user: userId,
    type: 'BOOKING_APPROVED',
    message,
    booking: null,
    readAt,
  });
}

describe('notifications', () => {
  it('requires a session', async () => {
    await request(app).get('/api/notifications/unread-count').expect(401);
  });

  it('lists only my notifications, newest first, with read state', async () => {
    await notify(user._id, 'first');
    await notify(user._id, 'second', new Date());
    await notify((await createUser())._id, 'not mine');

    const res = await request(app).get('/api/notifications').set('Cookie', cookie);
    expect((res.body as Paginated<NotificationDto>).items.map((n) => n.message)).toEqual([
      'second',
      'first',
    ]);
    expect(res.body.items[0]).toEqual({
      id: expect.any(String),
      type: 'BOOKING_APPROVED',
      message: 'second',
      bookingId: null,
      read: true,
      createdAt: expect.any(String),
    });

    const unread = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set('Cookie', cookie);
    expect(unread.body.meta.total).toBe(1);
  });

  it('counts, marks one and marks all as read', async () => {
    const a = await notify(user._id, 'a');
    await notify(user._id, 'b');
    await notify(user._id, 'c');
    const count = () => request(app).get('/api/notifications/unread-count').set('Cookie', cookie);

    expect((await count()).body).toEqual({ count: 3 });
    await request(app).post(`/api/notifications/${a.id}/read`).set('Cookie', cookie).expect(204);
    await request(app).post(`/api/notifications/${a.id}/read`).set('Cookie', cookie).expect(204); // idempotent
    expect((await count()).body.count).toBe(2);

    const all = await request(app).post('/api/notifications/read-all').set('Cookie', cookie);
    expect(all.body).toEqual({ updated: 2 });
    expect((await count()).body.count).toBe(0);
  });

  it('keeps the first read time when marked again', async () => {
    const readAt = new Date('2030-01-01T00:00:00Z');
    const n = await notify(user._id, 'old', readAt);
    await request(app).post(`/api/notifications/${n.id}/read`).set('Cookie', cookie).expect(204);
    expect((await Notification.findById(n.id).lean())!.readAt).toEqual(readAt);
  });

  it("returns 404 for someone else's notification", async () => {
    const theirs = await notify((await createUser())._id, 'private');
    await request(app)
      .post(`/api/notifications/${theirs.id}/read`)
      .set('Cookie', cookie)
      .expect(404);
    expect((await Notification.findById(theirs.id).lean())!.readAt).toBeNull();
  });
});
