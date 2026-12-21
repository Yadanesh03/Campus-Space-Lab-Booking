import type {
  NotificationDto,
  NotificationType,
  NotificationsQuery,
  Paginated,
} from '@campusspace/shared';
import type { ClientSession, QueryFilter, Types } from 'mongoose';
import { NotFoundError } from '../errors/AppError';
import { clock } from '../lib/clock';
import { paginate } from '../lib/pagination';
import {
  Notification,
  toNotificationDto,
  type NotificationFields,
} from '../models/notification.model';

export interface NewNotification {
  user: Types.ObjectId | string;
  type: NotificationType;
  message: string;
  booking: Types.ObjectId | null;
}

/**
 * Written inside the caller's transaction, so a notification exists exactly when the
 * status change it describes was committed.
 */
export async function createNotifications(
  notifications: NewNotification[],
  session: ClientSession,
): Promise<void> {
  if (notifications.length === 0) return;
  await Notification.insertMany(notifications, { session });
}

export async function listNotifications(
  userId: string,
  query: Required<Pick<NotificationsQuery, 'page' | 'limit'>> & { unreadOnly?: boolean },
): Promise<Paginated<NotificationDto>> {
  const filter: QueryFilter<NotificationFields> = { user: userId };
  if (query.unreadOnly) filter.readAt = null;
  return paginate(Notification, filter, query, { sort: { createdAt: -1 } }, toNotificationDto);
}

export async function countUnread(userId: string): Promise<number> {
  return Notification.countDocuments({ user: userId, readAt: null });
}

/** Idempotent. Another user's notification is reported as not found. */
export async function markRead(userId: string, notificationId: string): Promise<void> {
  const result = await Notification.updateOne(
    { _id: notificationId, user: userId, readAt: null },
    { readAt: clock.now() },
  );
  if (result.matchedCount > 0) return;
  // Already read (keep the first read time) or not ours / not there.
  const exists = await Notification.exists({ _id: notificationId, user: userId });
  if (!exists) throw new NotFoundError('Notification not found');
}

export async function markAllRead(userId: string): Promise<number> {
  const result = await Notification.updateMany(
    { user: userId, readAt: null },
    { readAt: clock.now() },
  );
  return result.modifiedCount;
}
