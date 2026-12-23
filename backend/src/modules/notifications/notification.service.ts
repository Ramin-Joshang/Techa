import { Types } from 'mongoose';
import {
  AdminBroadcastListQuery,
  AdminBroadcastListResponseDto,
  AdminNotificationTargetDto,
  AdminNotificationUserOptionDto,
  AdminSendNotificationDto,
  AdminSendNotificationResponseDto,
  NotificationBroadcastDto,
  NotificationDto,
  NotificationListQuery,
  NotificationListResponseDto,
  NotificationMetadataDto,
  NotificationType,
  isSafeNotificationActionUrl,
} from '@techa/shared';
import { NotificationModel, NotificationRaw } from '../../models/notification.model';
import {
  NotificationBroadcastModel,
  NotificationBroadcastRaw,
  NotificationMetadataRaw,
} from '../../models/notification-broadcast.model';
import { UserModel } from '../../models/user.model';
import { CourseModel } from '../../models/course.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { PlacementAttemptModel } from '../../models/placement-attempt.model';
import { BadRequestError, NotFoundError } from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { logger } from '../../core/logger/logger';
import { maskPhoneNumber } from '../auth/auth.security';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';

const BULK_INSERT_CHUNK_SIZE = 500;

export interface CreateUserNotificationInput {
  userId: string | Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string | null;
  metadata?: {
    couponCode?: string | null;
    discountPercent?: number | null;
    expiresAt?: Date | string | null;
    courseId?: string | Types.ObjectId | null;
    courseSlug?: string | null;
    attemptId?: string | Types.ObjectId | null;
    orderId?: string | Types.ObjectId | null;
    exerciseId?: string | Types.ObjectId | null;
  } | null;
}

function serializeMetadata(raw?: NotificationMetadataRaw | null): NotificationMetadataDto | null {
  if (!raw) return null;
  const out: NotificationMetadataDto = {};
  let hasAny = false;

  if (raw.couponCode) {
    out.couponCode = raw.couponCode;
    hasAny = true;
  }
  if (typeof raw.discountPercent === 'number') {
    out.discountPercent = raw.discountPercent;
    hasAny = true;
  }
  if (raw.expiresAt) {
    out.expiresAt = new Date(raw.expiresAt).toISOString();
    hasAny = true;
  }
  if (raw.courseId) {
    out.courseId = raw.courseId.toString();
    hasAny = true;
  }
  if (raw.courseSlug) {
    out.courseSlug = raw.courseSlug;
    hasAny = true;
  }
  if (raw.attemptId) {
    out.attemptId = raw.attemptId.toString();
    hasAny = true;
  }
  if (raw.orderId) {
    out.orderId = raw.orderId.toString();
    hasAny = true;
  }
  if (raw.exerciseId) {
    out.exerciseId = raw.exerciseId.toString();
    hasAny = true;
  }

  return hasAny ? out : null;
}

function toNotificationDto(doc: NotificationRaw): NotificationDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    actionUrl: doc.actionUrl ?? null,
    actionLabel: doc.actionLabel ?? null,
    metadata: serializeMetadata(doc.metadata),
    isRead: Boolean(doc.isRead),
    readAt: doc.readAt ? new Date(doc.readAt).toISOString() : null,
    broadcastId: doc.broadcastId ? doc.broadcastId.toString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

function sanitizeOptionalActionUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim().slice(0, 500);
  return isSafeNotificationActionUrl(trimmed) ? trimmed : null;
}

function formatUserDisplayName(user: {
  firstName?: string | null;
  lastName?: string | null;
  phoneE164?: string | null;
}): string {
  const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  return user.phoneE164 ? maskPhoneNumber(user.phoneE164) : 'کاربر تکا';
}

function toObjectIdOrNull(val?: string | Types.ObjectId | null): Types.ObjectId | null {
  if (!val) return null;
  if (val instanceof Types.ObjectId) return val;
  return Types.ObjectId.isValid(val) ? new Types.ObjectId(val) : null;
}

function roundRatePercent(readCount: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((readCount / total) * 100)));
}

export class NotificationService {
  // ===========================================================================
  // 1. Safe Event Hook for Automatic System Notifications
  // ===========================================================================

  public async createForUser(input: CreateUserNotificationInput): Promise<NotificationDto | null> {
    try {
      const userObjId = toObjectIdOrNull(input.userId);
      if (!userObjId) {
        logger.warn({ userId: input.userId }, '[NotificationService] Skipped invalid userId');
        return null;
      }

      const safeTitle = input.title.trim().slice(0, 160);
      const safeMessage = input.message.trim().slice(0, 1000);
      if (!safeTitle || !safeMessage) {
        return null;
      }

      const metaInput = input.metadata || null;
      const metadata: NotificationMetadataRaw | null = metaInput
        ? {
            couponCode: metaInput.couponCode ? metaInput.couponCode.trim().toUpperCase().slice(0, 40) : null,
            discountPercent:
              typeof metaInput.discountPercent === 'number'
                ? Math.min(100, Math.max(1, Math.round(metaInput.discountPercent)))
                : null,
            expiresAt: metaInput.expiresAt ? new Date(metaInput.expiresAt) : null,
            courseId: toObjectIdOrNull(metaInput.courseId),
            courseSlug: metaInput.courseSlug ? metaInput.courseSlug.trim().slice(0, 140) : null,
            attemptId: toObjectIdOrNull(metaInput.attemptId),
            orderId: toObjectIdOrNull(metaInput.orderId),
            exerciseId: toObjectIdOrNull(metaInput.exerciseId),
          }
        : null;

      const created = await NotificationModel.create({
        userId: userObjId,
        type: input.type,
        title: safeTitle,
        message: safeMessage,
        actionUrl: sanitizeOptionalActionUrl(input.actionUrl),
        actionLabel: input.actionLabel ? input.actionLabel.trim().slice(0, 80) : null,
        metadata,
        isRead: false,
        readAt: null,
        broadcastId: null,
        createdAt: new Date(),
      });

      return toNotificationDto(created.toObject());
    } catch (err) {
      logger.warn({ err, type: input.type }, '[NotificationService] Non-fatal error creating notification');
      return null;
    }
  }

  // ===========================================================================
  // 2. User-Facing Notification Center (Strictly scoped to req.user._id)
  // ===========================================================================

  public async listForUser(
    userId: string,
    query: NotificationListQuery
  ): Promise<NotificationListResponseDto> {
    const userObjId = new Types.ObjectId(userId);
    const filter: Record<string, unknown> = { userId: userObjId };
    if (query.unreadOnly) {
      filter.isRead = false;
    }
    if (query.type) {
      filter.type = query.type;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, unreadCount, docs] = await Promise.all([
      NotificationModel.countDocuments(filter),
      NotificationModel.countDocuments({ userId: userObjId, isRead: false }),
      NotificationModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<NotificationRaw[]>(),
    ]);

    const safeTotal = total || 0;
    return {
      items: (docs || []).map(toNotificationDto),
      unreadCount: unreadCount || 0,
      pagination: {
        page,
        limit,
        total: safeTotal,
        totalPages: Math.ceil(safeTotal / limit) || 1,
      },
    };
  }

  public async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const unreadCount = await NotificationModel.countDocuments({
      userId: new Types.ObjectId(userId),
      isRead: false,
    });
    return { unreadCount: unreadCount || 0 };
  }

  public async markRead(
    userId: string,
    notificationId: string
  ): Promise<{ notification: NotificationDto; unreadCount: number }> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundError('اعلان مورد نظر یافت نشد.');
    }

    const userObjId = new Types.ObjectId(userId);
    const existing = await NotificationModel.findOne({
      _id: new Types.ObjectId(notificationId),
      userId: userObjId,
    });

    if (!existing) {
      throw new NotFoundError('اعلان مورد نظر یافت نشد.');
    }

    if (!existing.isRead) {
      existing.isRead = true;
      existing.readAt = new Date();
      await existing.save();
    }

    const unreadCount = await NotificationModel.countDocuments({
      userId: userObjId,
      isRead: false,
    });

    return {
      notification: toNotificationDto(existing.toObject()),
      unreadCount: unreadCount || 0,
    };
  }

  public async markAllRead(userId: string): Promise<{ modifiedCount: number; unreadCount: number }> {
    const userObjId = new Types.ObjectId(userId);
    const result = await NotificationModel.updateMany(
      { userId: userObjId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return {
      modifiedCount: result.modifiedCount || 0,
      unreadCount: 0,
    };
  }

  public async deleteForUser(
    userId: string,
    notificationId: string
  ): Promise<{ deletedId: string; unreadCount: number }> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundError('اعلان مورد نظر یافت نشد.');
    }

    const userObjId = new Types.ObjectId(userId);
    const deleted = await NotificationModel.findOneAndDelete({
      _id: new Types.ObjectId(notificationId),
      userId: userObjId,
    }).lean<NotificationRaw>();

    if (!deleted) {
      throw new NotFoundError('اعلان مورد نظر یافت نشد.');
    }

    const unreadCount = await NotificationModel.countDocuments({
      userId: userObjId,
      isRead: false,
    });

    return {
      deletedId: deleted._id.toString(),
      unreadCount: unreadCount || 0,
    };
  }

  // ===========================================================================
  // 3. Admin Targeted Notification Broadcaster & Read-Rate Analytics
  // ===========================================================================

  public async searchUsersForTarget(q: string): Promise<AdminNotificationUserOptionDto[]> {
    const filter: Record<string, unknown> = {
      status: { $ne: 'deleted' },
    };

    const trimmed = (q || '').trim();
    if (trimmed.length > 0) {
      const safeRegex = new RegExp(escapeRegex(trimmed), 'i');
      const digitsOnly = trimmed.replace(/\D/g, '');
      const e164Search =
        digitsOnly.startsWith('09') && digitsOnly.length >= 4
          ? `+98${digitsOnly.slice(1)}`
          : null;

      const orConds: Record<string, unknown>[] = [
        { firstName: { $regex: safeRegex } },
        { lastName: { $regex: safeRegex } },
        { phoneE164: { $regex: safeRegex } },
      ];
      if (e164Search) {
        orConds.push({ phoneE164: { $regex: new RegExp(escapeRegex(e164Search), 'i') } });
      }
      filter.$or = orConds;
    }

    const users = await UserModel.find(filter)
      .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1, roles: 1, status: 1 })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    return (users || []).map((u) => ({
      id: u._id.toString(),
      fullName: formatUserDisplayName(u),
      maskedPhone: u.phoneE164 ? maskPhoneNumber(u.phoneE164) : '',
      roles: Array.isArray(u.roles) ? u.roles : ['student'],
      status: u.status,
    }));
  }

  public async resolveTargetUserIds(target: AdminNotificationTargetDto): Promise<{
    userIds: Types.ObjectId[];
    courseTitle: string | null;
  }> {
    let courseTitle: string | null = null;

    if (target.targetType === 'all') {
      const users = await UserModel.find({ status: 'active' }).select({ _id: 1 }).lean();
      return {
        userIds: (users || []).map((u) => u._id),
        courseTitle: null,
      };
    }

    if (target.targetType === 'specific_users') {
      const uniqueIds = Array.from(new Set(target.userIds || [])).filter((id) =>
        Types.ObjectId.isValid(id)
      );
      if (uniqueIds.length === 0) return { userIds: [], courseTitle: null };
      const users = await UserModel.find({
        _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
      })
        .select({ _id: 1 })
        .lean();
      return {
        userIds: (users || []).map((u) => u._id),
        courseTitle: null,
      };
    }

    if (target.targetType === 'course_buyers') {
      if (!target.courseId || !Types.ObjectId.isValid(target.courseId)) {
        throw new BadRequestError('شناسه دوره انتخاب‌شده معتبر نیست.');
      }
      const course = await CourseModel.findById(target.courseId)
        .select({ _id: 1, title: 1 })
        .lean();
      if (!course) {
        throw new NotFoundError('دوره انتخاب‌شده یافت نشد.');
      }
      courseTitle = course.title;

      const buyerIds = await CourseEnrollmentModel.distinct('userId', {
        courseId: course._id,
        status: 'active',
      });
      return {
        userIds: (buyerIds || []).map((id) => new Types.ObjectId(id.toString())),
        courseTitle,
      };
    }

    if (target.targetType === 'role') {
      if (!target.role) {
        throw new BadRequestError('نقش کاربری انتخاب نشده است.');
      }
      const users = await UserModel.find({
        status: 'active',
        roles: target.role,
      })
        .select({ _id: 1 })
        .lean();
      return {
        userIds: (users || []).map((u) => u._id),
        courseTitle: null,
      };
    }

    if (target.targetType === 'placement_level') {
      if (!target.placementLevel) {
        throw new BadRequestError('سطح تعیین سطح انتخاب نشده است.');
      }
      const latestLevels = await PlacementAttemptModel.aggregate<{
        _id: Types.ObjectId;
        determinedLevel: string;
      }>([
        {
          $match: {
            status: 'completed',
            userId: { $ne: null },
          },
        },
        { $sort: { completedAt: -1, createdAt: -1 } },
        {
          $group: {
            _id: '$userId',
            determinedLevel: { $first: '$determinedLevel' },
          },
        },
        { $match: { determinedLevel: target.placementLevel } },
      ]);
      return {
        userIds: (latestLevels || []).map((row) => row._id),
        courseTitle: null,
      };
    }

    return { userIds: [], courseTitle: null };
  }

  public async previewRecipientCount(
    target: AdminNotificationTargetDto
  ): Promise<{ recipientCount: number }> {
    const { userIds } = await this.resolveTargetUserIds(target);
    return { recipientCount: userIds.length };
  }

  public async sendBroadcast(
    dto: AdminSendNotificationDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminSendNotificationResponseDto> {
    const { userIds, courseTitle } = await this.resolveTargetUserIds({
      targetType: dto.targetType,
      userIds: dto.userIds,
      courseId: dto.courseId,
      role: dto.role,
      placementLevel: dto.placementLevel,
    });

    if (userIds.length === 0) {
      throw new BadRequestError('هیچ کاربری مطابق با فیلتر انتخاب‌شده یافت نشد.');
    }

    const now = new Date();
    const metadata: NotificationMetadataRaw | null = dto.couponCode
      ? { couponCode: dto.couponCode.trim().toUpperCase() }
      : null;

    const broadcast = await NotificationBroadcastModel.create({
      title: dto.title.trim(),
      message: dto.message.trim(),
      type: dto.type,
      actionUrl: dto.actionUrl ?? null,
      actionLabel: dto.actionLabel ?? null,
      metadata,
      targetType: dto.targetType,
      targetMeta: {
        userIds: dto.targetType === 'specific_users' ? userIds : [],
        courseId: dto.targetType === 'course_buyers' ? toObjectIdOrNull(dto.courseId) : null,
        courseTitle: dto.targetType === 'course_buyers' ? courseTitle : null,
        role: dto.targetType === 'role' ? dto.role ?? null : null,
        placementLevel:
          dto.targetType === 'placement_level' ? dto.placementLevel ?? null : null,
      },
      recipientCount: userIds.length,
      createdBy: actor.objectId,
      createdAt: now,
    });

    // Bulk-insert user notifications in safe chunks of 500
    for (let i = 0; i < userIds.length; i += BULK_INSERT_CHUNK_SIZE) {
      const chunk = userIds.slice(i, i + BULK_INSERT_CHUNK_SIZE);
      const docs = chunk.map((recipientId) => ({
        userId: recipientId,
        type: dto.type,
        title: broadcast.title,
        message: broadcast.message,
        actionUrl: broadcast.actionUrl ?? null,
        actionLabel: broadcast.actionLabel ?? null,
        metadata,
        isRead: false,
        readAt: null,
        broadcastId: broadcast._id,
        createdAt: now,
      }));
      await NotificationModel.insertMany(docs, { ordered: false });
    }

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'create',
      resourceType: 'notification_broadcast',
      resourceId: broadcast._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['title', 'type', 'targetType', 'recipientCount'],
      changeSummary: `ارسال اعلان گروهی «${broadcast.title}» به ${userIds.length} کاربر (${dto.targetType})`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    const creator = await UserModel.findById(actor.objectId)
      .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1 })
      .lean();

    const broadcastDto: NotificationBroadcastDto = {
      id: broadcast._id.toString(),
      title: broadcast.title,
      message: broadcast.message,
      type: broadcast.type,
      actionUrl: broadcast.actionUrl ?? null,
      actionLabel: broadcast.actionLabel ?? null,
      metadata: serializeMetadata(broadcast.metadata),
      targetType: broadcast.targetType,
      targetMeta: {
        userIdsCount:
          broadcast.targetType === 'specific_users' ? (broadcast.targetMeta?.userIds?.length || 0) : 0,
        courseId: broadcast.targetMeta?.courseId ? broadcast.targetMeta.courseId.toString() : null,
        courseTitle: broadcast.targetMeta?.courseTitle ?? null,
        role: broadcast.targetMeta?.role ?? null,
        placementLevel: broadcast.targetMeta?.placementLevel ?? null,
      },
      recipientCount: broadcast.recipientCount,
      readCount: 0,
      readRatePercent: 0,
      createdBy: creator
        ? {
            id: creator._id.toString(),
            fullName: formatUserDisplayName(creator),
          }
        : null,
      createdAt: broadcast.createdAt.toISOString(),
    };

    return {
      broadcast: broadcastDto,
      recipientCount: userIds.length,
    };
  }

  public async listBroadcasts(query: AdminBroadcastListQuery): Promise<AdminBroadcastListResponseDto> {
    const page = query.page || 1;
    const limit = query.limit || 15;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      NotificationBroadcastModel.countDocuments({}),
      NotificationBroadcastModel.find({})
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<NotificationBroadcastRaw[]>(),
    ]);

    if (!docs || docs.length === 0) {
      return {
        items: [],
        pagination: {
          page,
          limit,
          total: total || 0,
          totalPages: Math.ceil((total || 0) / limit) || 1,
        },
      };
    }

    const broadcastIds = docs.map((d) => d._id);
    const creatorIds = Array.from(new Set(docs.map((d) => d.createdBy.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [readAgg, creators] = await Promise.all([
      NotificationModel.aggregate<{ _id: Types.ObjectId; readCount: number }>([
        { $match: { broadcastId: { $in: broadcastIds }, isRead: true } },
        { $group: { _id: '$broadcastId', readCount: { $sum: 1 } } },
      ]),
      UserModel.find({ _id: { $in: creatorIds } })
        .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1 })
        .lean(),
    ]);

    const readCountByBroadcastId = new Map<string, number>();
    for (const row of readAgg || []) {
      readCountByBroadcastId.set(row._id.toString(), row.readCount || 0);
    }

    const creatorById = new Map((creators || []).map((c) => [c._id.toString(), c]));

    const items: NotificationBroadcastDto[] = docs.map((b) => {
      const bId = b._id.toString();
      const readCount = readCountByBroadcastId.get(bId) ?? 0;
      const creator = creatorById.get(b.createdBy.toString());
      return {
        id: bId,
        title: b.title,
        message: b.message,
        type: b.type,
        actionUrl: b.actionUrl ?? null,
        actionLabel: b.actionLabel ?? null,
        metadata: serializeMetadata(b.metadata),
        targetType: b.targetType,
        targetMeta: {
          userIdsCount:
            b.targetType === 'specific_users' ? (b.targetMeta?.userIds?.length || 0) : 0,
          courseId: b.targetMeta?.courseId ? b.targetMeta.courseId.toString() : null,
          courseTitle: b.targetMeta?.courseTitle ?? null,
          role: b.targetMeta?.role ?? null,
          placementLevel: b.targetMeta?.placementLevel ?? null,
        },
        recipientCount: b.recipientCount,
        readCount,
        readRatePercent: roundRatePercent(readCount, b.recipientCount),
        createdBy: creator
          ? {
              id: creator._id.toString(),
              fullName: formatUserDisplayName(creator),
            }
          : null,
        createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
      };
    });

    const safeTotal = total || 0;
    return {
      items,
      pagination: {
        page,
        limit,
        total: safeTotal,
        totalPages: Math.ceil(safeTotal / limit) || 1,
      },
    };
  }

  public async deleteBroadcast(
    broadcastId: string,
    recall: boolean,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deletedId: string; recalledCount: number }> {
    if (!Types.ObjectId.isValid(broadcastId)) {
      throw new NotFoundError('اعلان گروهی مورد نظر یافت نشد.');
    }

    const existing = await NotificationBroadcastModel.findById(broadcastId).lean<NotificationBroadcastRaw>();
    if (!existing) {
      throw new NotFoundError('اعلان گروهی مورد نظر یافت نشد.');
    }

    let recalledCount = 0;
    if (recall) {
      const recallRes = await NotificationModel.deleteMany({ broadcastId: existing._id });
      recalledCount = recallRes.deletedCount || 0;
    }

    await NotificationBroadcastModel.deleteOne({ _id: existing._id });

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'delete',
      resourceType: 'notification_broadcast',
      resourceId: existing._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['deleted', ...(recall ? ['recalled'] : [])],
      changeSummary: `حذف تاریخچه اعلان «${existing.title}»${recall ? ` و بازپس‌گیری ${recalledCount} اعلان` : ''}`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return {
      deletedId: existing._id.toString(),
      recalledCount,
    };
  }
}

export const notificationService = new NotificationService();
