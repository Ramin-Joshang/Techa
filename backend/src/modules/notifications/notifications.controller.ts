import { Request, Response } from 'express';
import {
  AdminBroadcastIdParamSchema,
  AdminBroadcastListQuerySchema,
  AdminDeleteBroadcastQuerySchema,
  AdminPreviewNotificationCountDtoSchema,
  AdminSendNotificationDtoSchema,
  AdminUserSearchQuerySchema,
  NotificationIdParamSchema,
  NotificationListQuerySchema,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { hashIpAddress } from '../auth/auth.security';
import { extractAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { notificationService } from './notification.service';

function getAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

export class NotificationsController {
  // ---------------------------------------------------------------------------
  // User Notification Center Endpoints
  // ---------------------------------------------------------------------------

  public listMine = async (req: Request, res: Response): Promise<void> => {
    const query = NotificationListQuerySchema.parse(req.query);
    const data = await notificationService.listForUser(req.user._id.toString(), query);
    sendSuccess(res, data, 200);
  };

  public getUnreadCount = async (req: Request, res: Response): Promise<void> => {
    const data = await notificationService.getUnreadCount(req.user._id.toString());
    sendSuccess(res, data, 200);
  };

  public markRead = async (req: Request, res: Response): Promise<void> => {
    const { id } = NotificationIdParamSchema.parse(req.params);
    const data = await notificationService.markRead(req.user._id.toString(), id);
    sendSuccess(res, data, 200);
  };

  public markAllRead = async (req: Request, res: Response): Promise<void> => {
    const data = await notificationService.markAllRead(req.user._id.toString());
    sendSuccess(res, data, 200, 'همه اعلان‌ها به‌عنوان خوانده‌شده علامت‌گذاری شدند.');
  };

  public deleteMine = async (req: Request, res: Response): Promise<void> => {
    const { id } = NotificationIdParamSchema.parse(req.params);
    const data = await notificationService.deleteForUser(req.user._id.toString(), id);
    sendSuccess(res, data, 200);
  };

  // ---------------------------------------------------------------------------
  // Admin Notification Broadcaster Endpoints
  // ---------------------------------------------------------------------------

  public searchAdminUsers = async (req: Request, res: Response): Promise<void> => {
    const { q } = AdminUserSearchQuerySchema.parse(req.query);
    const items = await notificationService.searchUsersForTarget(q);
    sendSuccess(res, { items }, 200);
  };

  public previewAdminCount = async (req: Request, res: Response): Promise<void> => {
    const target = AdminPreviewNotificationCountDtoSchema.parse(req.body);
    const data = await notificationService.previewRecipientCount(target);
    sendSuccess(res, data, 200);
  };

  public sendAdminBroadcast = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminSendNotificationDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await notificationService.sendBroadcast(dto, actor, getAuditContext(req));
    sendSuccess(res, data, 201, `اعلان با موفقیت برای ${data.recipientCount} کاربر ارسال شد.`);
  };

  public listAdminBroadcasts = async (req: Request, res: Response): Promise<void> => {
    const query = AdminBroadcastListQuerySchema.parse(req.query);
    const data = await notificationService.listBroadcasts(query);
    sendSuccess(res, data, 200);
  };

  public deleteAdminBroadcast = async (req: Request, res: Response): Promise<void> => {
    const { id } = AdminBroadcastIdParamSchema.parse(req.params);
    const { recall } = AdminDeleteBroadcastQuerySchema.parse(req.query);
    const actor = extractAdminActor(req);
    const data = await notificationService.deleteBroadcast(id, recall, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };
}

export const notificationsController = new NotificationsController();
