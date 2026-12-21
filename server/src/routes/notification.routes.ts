import { Router } from 'express';
import * as notifications from '../controllers/notification.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { NotificationsQuery } from '../schemas/booking.schema';
import { IdParams } from '../schemas/common.schema';

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

notificationRouter.get('/', validate({ query: NotificationsQuery }), notifications.list);
notificationRouter.get('/unread-count', notifications.unreadCount);
notificationRouter.post('/read-all', notifications.markAllRead);
notificationRouter.post('/:id/read', validate({ params: IdParams }), notifications.markRead);
