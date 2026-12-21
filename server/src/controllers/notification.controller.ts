import type { NotificationDto, Paginated, UnreadCountResponse } from '@campusspace/shared';
import type { Request } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { currentUser } from '../middleware/auth';
import type { NotificationsQueryInput } from '../schemas/booking.schema';
import * as notifications from '../services/notification.service';

type NoParams = Request['params'];

export const list = asyncHandler<
  NoParams,
  Paginated<NotificationDto>,
  unknown,
  NotificationsQueryInput
>(async (req, res) => {
  res.json(await notifications.listNotifications(currentUser(req).id, req.query));
});

export const unreadCount = asyncHandler<NoParams, UnreadCountResponse>(async (req, res) => {
  res.json({ count: await notifications.countUnread(currentUser(req).id) });
});

export const markRead = asyncHandler<{ id: string }>(async (req, res) => {
  await notifications.markRead(currentUser(req).id, req.params.id);
  res.status(204).end();
});

export const markAllRead = asyncHandler<NoParams, { updated: number }>(async (req, res) => {
  res.json({ updated: await notifications.markAllRead(currentUser(req).id) });
});
