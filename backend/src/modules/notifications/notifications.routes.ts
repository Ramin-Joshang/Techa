import { Router } from 'express';
import { asyncHandler } from '../../core/utils/async-handler';
import { requireAuth, validateCsrf } from '../auth/auth.middleware';
import { notificationsController } from './notifications.controller';

export const notificationRoutes = Router();

// All user notification endpoints strictly require authenticated user (anti-IDOR)
notificationRoutes.use(requireAuth);

notificationRoutes.get('/', asyncHandler(notificationsController.listMine));
notificationRoutes.get('/unread-count', asyncHandler(notificationsController.getUnreadCount));
notificationRoutes.patch('/read-all', validateCsrf, asyncHandler(notificationsController.markAllRead));
notificationRoutes.patch('/:id/read', validateCsrf, asyncHandler(notificationsController.markRead));
notificationRoutes.delete('/:id', validateCsrf, asyncHandler(notificationsController.deleteMine));
