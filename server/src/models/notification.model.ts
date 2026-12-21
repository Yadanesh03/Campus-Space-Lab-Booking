import {
  NOTIFICATION_TYPES,
  type NotificationDto,
  type NotificationType,
} from '@campusspace/shared';
import mongoose, { type Types } from 'mongoose';

export interface NotificationFields {
  user: Types.ObjectId;
  type: NotificationType;
  message: string;
  booking: Types.ObjectId | null;
  readAt: Date | null;
  createdAt: Date;
}

const notificationSchema = new mongoose.Schema<NotificationFields>(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true, maxlength: 500 },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Newest-first listing and the unread count, per user.
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });

export const Notification = mongoose.model<NotificationFields>('Notification', notificationSchema);

export function toNotificationDto(
  notification: NotificationFields & { _id: Types.ObjectId },
): NotificationDto {
  return {
    id: notification._id.toString(),
    type: notification.type,
    message: notification.message,
    bookingId: notification.booking?.toString() ?? null,
    read: notification.readAt !== null,
    createdAt: notification.createdAt.toISOString(),
  };
}
