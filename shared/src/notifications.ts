export const NotificationTypes = {
  BOOKING_APPROVED: 'BOOKING_APPROVED',
  BOOKING_REJECTED: 'BOOKING_REJECTED',
  /** An admin cancelled someone else's booking. */
  BOOKING_CANCELLED: 'BOOKING_CANCELLED',
  BOOKING_CANCELLED_BY_BLACKOUT: 'BOOKING_CANCELLED_BY_BLACKOUT',
} as const;

export type NotificationType = (typeof NotificationTypes)[keyof typeof NotificationTypes];

export const NOTIFICATION_TYPES: readonly NotificationType[] = Object.values(NotificationTypes);

export interface NotificationDto {
  id: string;
  type: NotificationType;
  message: string;
  bookingId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsQuery {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

export interface UnreadCountResponse {
  count: number;
}
