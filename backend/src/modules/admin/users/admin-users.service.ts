import { Types } from 'mongoose';
import {
  AdminUserListQuery,
  AdminUpdateUserStatusDto,
  AdminUpdateUserRolesDto,
  AdminUpdateUserProfileDto,
  AdminDeleteUserDto,
  AdminUserDto,
  AdminUserSessionDto,
  UserRole,
} from '@techa/shared';
import { UserModel, IUserDocument } from '../../../models/user.model';
import { AuthSessionModel } from '../../../models/auth-session.model';
import { CourseEnrollmentModel } from '../../../models/course-enrollment.model';
import { CourseModel } from '../../../models/course.model';
import { UserCourseProgressModel } from '../../../models/user-course-progress.model';
import { OrderModel } from '../../../models/order.model';
import { CartModel } from '../../../models/cart.model';
import { LessonBookmarkModel } from '../../../models/lesson-bookmark.model';
import { LessonNoteModel } from '../../../models/lesson-note.model';
import { OtpChallengeModel } from '../../../models/otp-challenge.model';
import { QuizAttemptModel } from '../../../models/quiz-attempt.model';
import { ExerciseSubmissionModel } from '../../../models/exercise-submission.model';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../core/errors/app-error';
import { escapeRegex } from '../../../core/utils/regex';
import {
  hashPassword,
  maskPhoneNumber,
  normalizePhoneE164,
} from '../../auth/auth.security';
import { AuthenticatedAdminActor } from '../authz/permissions.middleware';
import { adminAuditService } from '../audit/audit.service';
import { withOptionalTransaction } from '../revisions/revision.service';
import { RequestAuditContext } from '../media/media.service';

export function toAdminUserDto(
  doc: IUserDocument | any,
  options: { includeSensitive?: boolean } = {}
): AdminUserDto {
  const includeSensitive = Boolean(options.includeSensitive);
  return {
    id: doc._id.toString(),
    maskedPhone: maskPhoneNumber(doc.phoneE164 || ''),
    phoneE164: includeSensitive ? (doc.phoneE164 || null) : null,
    firstName: doc.firstName ?? null,
    lastName: doc.lastName ?? null,
    bio: doc.bio ?? null,
    avatarUrl: doc.avatarUrl ?? null,
    roles: Array.isArray(doc.roles) ? doc.roles : ['student'],
    status: doc.status,
    phoneVerifiedAt: doc.phoneVerifiedAt ? new Date(doc.phoneVerifiedAt).toISOString() : null,
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
    credentialsUpdatedAt: doc.passwordChangedAt
      ? new Date(doc.passwordChangedAt).toISOString()
      : null,
    hasPassword: Boolean(doc.passwordHash),
    failedLoginCount: typeof doc.failedLoginCount === 'number' ? doc.failedLoginCount : 0,
    lockedUntil: doc.lockedUntil ? new Date(doc.lockedUntil).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toAdminUserSessionDto(doc: any): AdminUserSessionDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    issuedAt: doc.issuedAt ? new Date(doc.issuedAt).toISOString() : new Date().toISOString(),
    lastUsedAt: doc.lastUsedAt ? new Date(doc.lastUsedAt).toISOString() : new Date().toISOString(),
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : new Date().toISOString(),
    revokedAt: doc.revokedAt ? new Date(doc.revokedAt).toISOString() : null,
    revokeReason: doc.revokeReason ?? null,
    userAgent: doc.userAgent ?? null,
  };
}

export class AdminUsersService {
  public async listUsers(query: AdminUserListQuery, actor?: AuthenticatedAdminActor) {
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.role) filter.roles = query.role;
    if (query.q) {
      const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [
        { firstName: { $regex: regex } },
        { lastName: { $regex: regex } },
        { phoneE164: { $regex: regex } },
      ];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;
    const sortDir = query.order === 'asc' ? 1 : -1;
    const sortField = query.sort || 'createdAt';
    const includeSensitive = Boolean(actor?.roles?.includes('super_admin'));

    const [total, docs] = await Promise.all([
      UserModel.countDocuments(filter),
      UserModel.find(filter)
        .select({ passwordHash: 0 })
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      items: (docs || []).map((doc) => toAdminUserDto(doc, { includeSensitive })),
      total: total || 0,
      page,
      limit,
      totalPages: Math.ceil((total || 0) / limit) || 1,
    };
  }

  public async getUserDetail(userId: string, actor?: AuthenticatedAdminActor) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const userObjectId = new Types.ObjectId(userId);
    const includeSensitive = Boolean(actor?.roles?.includes('super_admin'));

    const [
      user,
      activeSessionsCount,
      rawEnrollments,
      rawProgressList,
      rawOrders,
      bookmarksCount,
      notesCount,
    ] = await Promise.all([
      UserModel.findById(userObjectId).lean(),
      AuthSessionModel.countDocuments({
        userId: userObjectId,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }),
      CourseEnrollmentModel.find({ userId: userObjectId })
        .sort({ enrolledAt: -1, createdAt: -1 })
        .lean(),
      UserCourseProgressModel.find({ userId: userObjectId }).lean(),
      OrderModel.find({ userId: userObjectId })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      LessonBookmarkModel.countDocuments({ userId: userObjectId }),
      LessonNoteModel.countDocuments({ userId: userObjectId }),
    ]);

    if (!user) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const courseIds = Array.from(
      new Set((rawEnrollments || []).map((enr: any) => enr.courseId.toString()))
    ).map((id) => new Types.ObjectId(id));

    const courses = courseIds.length
      ? await CourseModel.find({ _id: { $in: courseIds } })
          .select({ title: 1, slug: 1, status: 1, stats: 1 })
          .lean()
      : [];

    const courseById = new Map<string, any>();
    for (const c of courses) {
      courseById.set(c._id.toString(), c);
    }

    const progressByCourseId = new Map<string, any>();
    let completedLessonsCount = 0;
    for (const p of rawProgressList || []) {
      progressByCourseId.set(p.courseId.toString(), p);
      completedLessonsCount += Array.isArray(p.completedLessonIds)
        ? p.completedLessonIds.length
        : 0;
    }

    const enrollments = (rawEnrollments || []).map((enr: any) => {
      const cId = enr.courseId.toString();
      const course = courseById.get(cId);
      const prog = progressByCourseId.get(cId);
      const totalLessonsCount =
        prog?.totalLessonsCount ?? course?.stats?.publishedLessons ?? course?.stats?.totalLessons ?? 0;
      const completedCount = Array.isArray(prog?.completedLessonIds)
        ? prog.completedLessonIds.length
        : 0;
      const progressPercent =
        typeof prog?.progressPercent === 'number'
          ? prog.progressPercent
          : totalLessonsCount > 0
            ? Math.min(100, Math.round((completedCount / totalLessonsCount) * 100))
            : 0;

      return {
        id: enr._id.toString(),
        courseId: cId,
        courseTitle: course?.title || 'دوره حذف‌شده یا نامشخص',
        courseSlug: course?.slug || '',
        courseStatus: course?.status || 'draft',
        status: enr.status,
        source: enr.source,
        orderId: enr.orderId ?? null,
        paidAmount: enr.paidAmount ?? null,
        enrolledAt: enr.enrolledAt ? new Date(enr.enrolledAt).toISOString() : null,
        expiresAt: enr.expiresAt ? new Date(enr.expiresAt).toISOString() : null,
        revokedAt: enr.revokedAt ? new Date(enr.revokedAt).toISOString() : null,
        completedCount,
        totalLessonsCount,
        progressPercent,
        lastAccessedAt: prog?.lastAccessedAt ? new Date(prog.lastAccessedAt).toISOString() : null,
      };
    });

    const paidOrders = (rawOrders || []).filter((o: any) => o.status === 'paid');
    const totalSpentToman = paidOrders.reduce(
      (sum: number, o: any) => sum + (Number(o.finalAmount) || 0),
      0
    );

    const recentOrders = (rawOrders || []).map((o: any) => ({
      id: o._id.toString(),
      orderNumber: o.orderNumber,
      status: o.status,
      finalAmount: o.finalAmount ?? 0,
      itemsCount: Array.isArray(o.items) ? o.items.length : 0,
      paidAt: o.paidAt ? new Date(o.paidAt).toISOString() : null,
      createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
    }));

    const activeEnrollmentsCount = enrollments.filter((e) => e.status === 'active').length;

    return {
      user: toAdminUserDto(user, { includeSensitive }),
      activeSessionsCount: activeSessionsCount || 0,
      stats: {
        enrolledCoursesCount: activeEnrollmentsCount,
        totalEnrollmentsCount: enrollments.length,
        ordersCount: rawOrders.length,
        paidOrdersCount: paidOrders.length,
        totalSpentToman,
        bookmarksCount: bookmarksCount || 0,
        notesCount: notesCount || 0,
        completedLessonsCount,
      },
      enrollments,
      recentOrders,
    };
  }

  public async updateUserProfile(
    targetUserId: string,
    dto: AdminUpdateUserProfileDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminUserDto> {
    if (!actor.roles.includes('super_admin')) {
      throw new ForbiddenError('فقط مدیر ارشد سیستم (super_admin) مجاز به ویرایش کامل اطلاعات کاربران است');
    }
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const targetUser = await UserModel.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const changedFields: string[] = [];
    let shouldRevokeSessions = false;

    if (dto.firstName !== undefined) {
      const next = dto.firstName === null ? null : dto.firstName.trim() || null;
      if (next !== (targetUser.firstName ?? null)) {
        targetUser.firstName = next ?? undefined;
        changedFields.push('firstName');
      }
    }

    if (dto.lastName !== undefined) {
      const next = dto.lastName === null ? null : dto.lastName.trim() || null;
      if (next !== (targetUser.lastName ?? null)) {
        targetUser.lastName = next ?? undefined;
        changedFields.push('lastName');
      }
    }

    if (dto.bio !== undefined) {
      const next = dto.bio === null ? null : dto.bio.trim() || null;
      if (next !== (targetUser.bio ?? null)) {
        targetUser.bio = next ?? undefined;
        changedFields.push('bio');
      }
    }

    if (dto.phone !== undefined) {
      let normalizedPhone: string;
      try {
        normalizedPhone = normalizePhoneE164(dto.phone);
      } catch {
        throw new BadRequestError('فرمت شماره موبایل معتبر نیست (مثال: 09123456789 یا +989123456789)');
      }

      if (normalizedPhone !== targetUser.phoneE164) {
        const duplicate = await UserModel.findOne({
          phoneE164: normalizedPhone,
          _id: { $ne: targetUser._id },
        })
          .select({ _id: 1 })
          .lean();
        if (duplicate) {
          throw new ConflictError('این شماره موبایل قبلاً برای کاربر دیگری ثبت شده است');
        }
        targetUser.phoneE164 = normalizedPhone;
        changedFields.push('phoneE164');
      }
    }

    if (dto.phoneVerified !== undefined) {
      if (dto.phoneVerified && !targetUser.phoneVerifiedAt) {
        targetUser.phoneVerifiedAt = new Date();
        changedFields.push('phoneVerifiedAt');
      } else if (!dto.phoneVerified && targetUser.phoneVerifiedAt) {
        targetUser.phoneVerifiedAt = undefined;
        changedFields.push('phoneVerifiedAt');
      }
    }

    if (dto.unlockAccount) {
      if ((targetUser.failedLoginCount || 0) > 0 || targetUser.lockedUntil) {
        targetUser.failedLoginCount = 0;
        targetUser.lockedUntil = undefined;
        changedFields.push('failedLoginCount', 'lockedUntil');
      }
    }

    if (dto.newPassword) {
      targetUser.passwordHash = await hashPassword(dto.newPassword);
      targetUser.passwordChangedAt = new Date();
      targetUser.failedLoginCount = 0;
      targetUser.lockedUntil = undefined;
      targetUser.authVersion = (targetUser.authVersion || 1) + 1;
      shouldRevokeSessions = true;
      changedFields.push('passwordHash', 'passwordChangedAt');
    }

    if (changedFields.length === 0) {
      return toAdminUserDto(targetUser, { includeSensitive: true });
    }

    const updated = await withOptionalTransaction(async (session) => {
      await targetUser.save({ session });

      if (shouldRevokeSessions) {
        await AuthSessionModel.updateMany(
          { userId: targetUser._id, revokedAt: null },
          {
            $set: {
              revokedAt: new Date(),
              revokeReason: 'admin_password_reset',
            },
          },
          { session }
        );
      }

      const reasonSuffix = dto.reason?.trim() ? ` - دلیل: ${dto.reason.trim()}` : '';
      await adminAuditService.record(
        {
          actorUserId: actor.objectId,
          actorRole: actor.primaryRole,
          action: 'update',
          resourceType: 'user',
          resourceId: targetUser._id.toString(),
          result: 'success',
          requestId: ctx.requestId,
          changedFields,
          changeSummary: `ویرایش اطلاعات کاربر (${changedFields.join(', ')})${reasonSuffix}`,
          ipHash: ctx.ipHash,
          userAgent: ctx.userAgent,
        },
        session
      );

      return targetUser;
    });

    return toAdminUserDto(updated, { includeSensitive: true });
  }

  public async deleteUser(
    targetUserId: string,
    dto: AdminDeleteUserDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deleted: true; userId: string }> {
    if (!actor.roles.includes('super_admin')) {
      throw new ForbiddenError('فقط مدیر ارشد سیستم (super_admin) مجاز به حذف کاربران است');
    }
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }
    if (targetUserId === actor.userId) {
      throw new BadRequestError('امکان حذف حساب کاربری خودتان وجود ندارد');
    }

    const targetUser = await UserModel.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    if (targetUser.roles.includes('super_admin') && targetUser.status === 'active') {
      const activeSuperAdmins = await UserModel.countDocuments({
        roles: 'super_admin',
        status: 'active',
      });
      if (activeSuperAdmins <= 1) {
        throw new ConflictError('امکان حذف آخرین مدیر ارشد فعال سیستم (super_admin) وجود ندارد');
      }
    }

    const targetObjectId = targetUser._id;
    const maskedPhone = maskPhoneNumber(targetUser.phoneE164 || '');

    await withOptionalTransaction(async (session) => {
      await Promise.all([
        AuthSessionModel.deleteMany({ userId: targetObjectId }, { session }),
        CartModel.deleteMany({ userId: targetObjectId }, { session }),
        LessonBookmarkModel.deleteMany({ userId: targetObjectId }, { session }),
        LessonNoteModel.deleteMany({ userId: targetObjectId }, { session }),
        UserCourseProgressModel.deleteMany({ userId: targetObjectId }, { session }),
        CourseEnrollmentModel.deleteMany({ userId: targetObjectId }, { session }),
        QuizAttemptModel.deleteMany({ userId: targetObjectId }, { session }),
        ExerciseSubmissionModel.deleteMany({ userId: targetObjectId }, { session }),
        targetUser.phoneE164
          ? OtpChallengeModel.deleteMany({ phoneE164: targetUser.phoneE164 }, { session })
          : Promise.resolve(),
      ]);

      await UserModel.deleteOne({ _id: targetObjectId }, { session });

      await adminAuditService.record(
        {
          actorUserId: actor.objectId,
          actorRole: actor.primaryRole,
          action: 'delete',
          resourceType: 'user',
          resourceId: targetObjectId.toString(),
          result: 'success',
          requestId: ctx.requestId,
          changedFields: ['deleted'],
          changeSummary: `حذف کامل حساب کاربر (${maskedPhone}) - دلیل: ${dto.reason}`,
          ipHash: ctx.ipHash,
          userAgent: ctx.userAgent,
        },
        session
      );
    });

    return { deleted: true, userId: targetObjectId.toString() };
  }

  public async updateUserStatus(
    targetUserId: string,
    dto: AdminUpdateUserStatusDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminUserDto> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }
    const targetUser = await UserModel.findById(targetUserId).select({ passwordHash: 0 });
    if (!targetUser) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const isTargetSuperAdmin = targetUser.roles.includes('super_admin');
    const isDeactivating = dto.status !== 'active';

    // Only super_admin can change status of an admin or super_admin
    if (
      (isTargetSuperAdmin || targetUser.roles.includes('admin')) &&
      !actor.roles.includes('super_admin')
    ) {
      throw new ForbiddenError('فقط مدیر ارشد سیستم (super_admin) مجاز به تغییر وضعیت مدیران است');
    }

    if (targetUser._id.toString() === actor.userId && isDeactivating) {
      throw new BadRequestError('امکان غیرفعال‌سازی یا تعلیق حساب کاربری خودتان وجود ندارد');
    }

    // Protect last active super_admin
    if (isTargetSuperAdmin && targetUser.status === 'active' && isDeactivating) {
      const activeSuperAdmins = await UserModel.countDocuments({
        roles: 'super_admin',
        status: 'active',
      });
      if (activeSuperAdmins <= 1) {
        throw new ConflictError('آخرین مدیر ارشد فعال سیستم (super_admin) را نمی‌توان غیرفعال یا تعلیق کرد');
      }
    }

    const updated = await withOptionalTransaction(async (session) => {
      targetUser.status = dto.status;
      if (isDeactivating) {
        targetUser.authVersion = (targetUser.authVersion || 1) + 1;
      }
      await targetUser.save({ session });

      if (isDeactivating) {
        await AuthSessionModel.updateMany(
          { userId: targetUser._id, revokedAt: null },
          {
            $set: {
              revokedAt: new Date(),
              revokeReason: `admin_status_change:${dto.status}`,
            },
          },
          { session }
        );
      }

      await adminAuditService.record(
        {
          actorUserId: actor.objectId,
          actorRole: actor.primaryRole,
          action: 'security_action',
          resourceType: 'user',
          resourceId: targetUser._id.toString(),
          result: 'success',
          requestId: ctx.requestId,
          changedFields: ['status'],
          changeSummary: `تغییر وضعیت کاربر به ${dto.status} - دلیل: ${dto.reason}`,
          ipHash: ctx.ipHash,
          userAgent: ctx.userAgent,
        },
        session
      );

      return targetUser;
    });

    return toAdminUserDto(updated, {
      includeSensitive: actor.roles.includes('super_admin'),
    });
  }

  public async updateUserRoles(
    targetUserId: string,
    dto: AdminUpdateUserRolesDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminUserDto> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }
    const targetUser = await UserModel.findById(targetUserId).select({ passwordHash: 0 });
    if (!targetUser) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const uniqueRoles: UserRole[] = Array.from(new Set(dto.roles));
    const actorIsSuperAdmin = actor.roles.includes('super_admin');
    const oldRoles = targetUser.roles || [];

    const touchesHighPrivilege =
      oldRoles.includes('super_admin') ||
      oldRoles.includes('admin') ||
      uniqueRoles.includes('super_admin') ||
      uniqueRoles.includes('admin');

    if (touchesHighPrivilege && !actorIsSuperAdmin) {
      throw new ForbiddenError(
        'اعطا یا سلب نقش‌های admin و super_admin فقط توسط مدیر ارشد سیستم (super_admin) مجاز است'
      );
    }

    // Protect last active super_admin from losing super_admin role
    const wasSuperAdmin = oldRoles.includes('super_admin');
    const willBeSuperAdmin = uniqueRoles.includes('super_admin');
    if (wasSuperAdmin && !willBeSuperAdmin && targetUser.status === 'active') {
      const activeSuperAdmins = await UserModel.countDocuments({
        roles: 'super_admin',
        status: 'active',
      });
      if (activeSuperAdmins <= 1) {
        throw new ConflictError('امکان حذف نقش super_admin از آخرین مدیر ارشد فعال وجود ندارد');
      }
    }

    const updated = await withOptionalTransaction(async (session) => {
      targetUser.roles = uniqueRoles;
      targetUser.authVersion = (targetUser.authVersion || 1) + 1;
      await targetUser.save({ session });

      await adminAuditService.record(
        {
          actorUserId: actor.objectId,
          actorRole: actor.primaryRole,
          action: 'role_change',
          resourceType: 'user',
          resourceId: targetUser._id.toString(),
          result: 'success',
          requestId: ctx.requestId,
          changedFields: ['roles'],
          changeSummary: `تغییر نقش‌های کاربر به [${uniqueRoles.join(', ')}] - دلیل: ${dto.reason}`,
          ipHash: ctx.ipHash,
          userAgent: ctx.userAgent,
        },
        session
      );

      return targetUser;
    });

    return toAdminUserDto(updated, { includeSensitive: actorIsSuperAdmin });
  }

  public async getUserSessions(targetUserId: string): Promise<AdminUserSessionDto[]> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }
    const exists = await UserModel.exists({ _id: targetUserId });
    if (!exists) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const sessions = await AuthSessionModel.find({
      userId: new Types.ObjectId(targetUserId),
    })
      .select({ tokenHash: 0, ipHash: 0 })
      .sort({ issuedAt: -1 })
      .limit(50)
      .lean();

    return (sessions || []).map(toAdminUserSessionDto);
  }

  public async revokeSingleUserSession(
    targetUserId: string,
    sessionId: string,
    reason: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ revoked: boolean }> {
    if (!Types.ObjectId.isValid(targetUserId) || !Types.ObjectId.isValid(sessionId)) {
      throw new NotFoundError('نشست یا کاربر مورد نظر یافت نشد');
    }

    const targetUser = await UserModel.findById(targetUserId).select({ _id: 1, roles: 1 });
    if (!targetUser) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    if (
      (targetUser.roles.includes('super_admin') || targetUser.roles.includes('admin')) &&
      !actor.roles.includes('super_admin') &&
      targetUser._id.toString() !== actor.userId
    ) {
      throw new ForbiddenError('فقط مدیر ارشد سیستم مجاز به لغو نشست‌های مدیران است');
    }

    const revoked = await withOptionalTransaction(async (session) => {
      const updated = await AuthSessionModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(sessionId),
          userId: targetUser._id,
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: new Date(),
            revokeReason: reason || 'admin_single_session_revocation',
          },
        },
        { new: true, session }
      );

      if (!updated) {
        return false;
      }

      await adminAuditService.record(
        {
          actorUserId: actor.objectId,
          actorRole: actor.primaryRole,
          action: 'security_action',
          resourceType: 'user_sessions',
          resourceId: `${targetUser._id.toString()}:${sessionId}`,
          result: 'success',
          requestId: ctx.requestId,
          changedFields: ['revokedAt'],
          changeSummary: `ابطال نشست مشخص کاربر - دلیل: ${reason || 'admin_single_session_revocation'}`,
          ipHash: ctx.ipHash,
          userAgent: ctx.userAgent,
        },
        session
      );

      return true;
    });

    return { revoked };
  }

  public async revokeAllUserSessions(
    targetUserId: string,
    reason: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ revokedCount: number }> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }
    const targetUser = await UserModel.findById(targetUserId).select({ _id: 1, roles: 1, authVersion: 1 });
    if (!targetUser) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    if (
      (targetUser.roles.includes('super_admin') || targetUser.roles.includes('admin')) &&
      !actor.roles.includes('super_admin') &&
      targetUser._id.toString() !== actor.userId
    ) {
      throw new ForbiddenError('فقط مدیر ارشد سیستم مجاز به لغو نشست‌های مدیران است');
    }

    const revokedCount = await withOptionalTransaction(async (session) => {
      const res = await AuthSessionModel.updateMany(
        { userId: targetUser._id, revokedAt: null },
        {
          $set: {
            revokedAt: new Date(),
            revokeReason: reason || 'admin_session_revocation',
          },
        },
        { session }
      );

      await UserModel.updateOne(
        { _id: targetUser._id },
        { $inc: { authVersion: 1 } },
        { session }
      );

      await adminAuditService.record(
        {
          actorUserId: actor.objectId,
          actorRole: actor.primaryRole,
          action: 'security_action',
          resourceType: 'user_sessions',
          resourceId: targetUser._id.toString(),
          result: 'success',
          requestId: ctx.requestId,
          changedFields: ['revokedAt', 'authVersion'],
          changeSummary: `ابطال تمام نشست‌های فعال کاربر - دلیل: ${reason}`,
          ipHash: ctx.ipHash,
          userAgent: ctx.userAgent,
        },
        session
      );

      return res.modifiedCount || 0;
    });

    return { revokedCount };
  }
}

export const adminUsersService = new AdminUsersService();
