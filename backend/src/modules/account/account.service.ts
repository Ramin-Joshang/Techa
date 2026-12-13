import { Request } from 'express';
import { Types } from 'mongoose';
import {
  AccountChangePasswordRequest,
  AccountCourseItemDto,
  AccountCoursesQuery,
  AccountOverviewDto,
  AccountProfileDto,
  AccountSessionDto,
  UpdateProfileRequest,
} from '@techa/shared';
import { UserModel, IUserDocument } from '../../models/user.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { UserCourseProgressModel, UserCourseProgressRaw } from '../../models/user-course-progress.model';
import { LessonBookmarkModel } from '../../models/lesson-bookmark.model';
import { LessonNoteModel } from '../../models/lesson-note.model';
import { AuthSessionModel } from '../../models/auth-session.model';
import { BadRequestError, NotFoundError } from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { maskPhoneNumber } from '../auth/auth.security';
import { authService } from '../auth/auth.service';
import { buildPublicMediaUrl } from '../admin/media/media.service';
import { enrollmentService } from '../learning/enrollment.service';
import { computeProgressPercent, progressService } from '../learning/progress.service';
import { bookmarksService } from '../learning/bookmarks.service';
import { notesService } from '../learning/notes.service';
import { avatarStorageService } from './avatar-storage.service';
import { courseStatsService } from '../../services/course-stats.service';

export class AccountService {
  private mapProfile(user: IUserDocument | any): AccountProfileDto {
    return {
      id: user._id.toString(),
      phoneE164: user.phoneE164,
      phoneMasked: maskPhoneNumber(user.phoneE164),
      firstName: user.firstName || null,
      lastName: user.lastName || null,
      bio: user.bio || null,
      avatarUrl: user.avatarUrl || null,
      roles: user.roles || ['student'],
      status: user.status,
      phoneVerified: Boolean(user.phoneVerifiedAt),
      createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString(),
      lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : null,
      passwordChangedAt: user.passwordChangedAt
        ? new Date(user.passwordChangedAt).toISOString()
        : null,
    };
  }

  /**
   * GET /api/v1/account/profile
   */
  public async getProfile(userId: string): Promise<AccountProfileDto> {
    const user = await UserModel.findById(userId).lean();
    if (!user) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }
    return this.mapProfile(user);
  }

  /**
   * PATCH /api/v1/account/profile
   * Allowlisted profile fields only (prevents mass assignment of roles/status/phone).
   */
  public async updateProfile(
    userId: string,
    dto: UpdateProfileRequest
  ): Promise<AccountProfileDto> {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    let previousAvatarKeyToDelete: string | null = null;

    if (dto.firstName !== undefined) {
      user.firstName = dto.firstName.trim();
    }
    if (dto.lastName !== undefined) {
      user.lastName = dto.lastName && dto.lastName.trim() ? dto.lastName.trim() : null;
    }
    if (dto.bio !== undefined) {
      user.bio = dto.bio && dto.bio.trim() ? dto.bio.trim() : null;
    }
    if (dto.avatarUrl !== undefined) {
      if (dto.avatarUrl === null) {
        previousAvatarKeyToDelete = user.avatarStorageKey || null;
        user.avatarStorageKey = null;
        user.avatarUrl = null;
      } else {
        const nextUrl = dto.avatarUrl.trim();
        if (nextUrl !== user.avatarUrl && user.avatarStorageKey) {
          previousAvatarKeyToDelete = user.avatarStorageKey;
          user.avatarStorageKey = null;
        }
        user.avatarUrl = nextUrl;
      }
    }

    await user.save();

    if (previousAvatarKeyToDelete) {
      await avatarStorageService.deleteAvatarSafely(previousAvatarKeyToDelete);
    }

    return this.mapProfile(user);
  }

  /**
   * POST /api/v1/account/avatar
   */
  public async uploadAvatar(
    req: Request,
    userId: string
  ): Promise<{ avatarUrl: string; profile: AccountProfileDto }> {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const stored = await avatarStorageService.storeFromMultipartRequest(req);
    const oldStorageKey = user.avatarStorageKey;

    try {
      user.avatarStorageKey = stored.storageKey;
      user.avatarUrl = stored.avatarUrl;
      await user.save();
    } catch (err) {
      await avatarStorageService.deleteAvatarSafely(stored.storageKey);
      throw err;
    }

    if (oldStorageKey && oldStorageKey !== stored.storageKey) {
      await avatarStorageService.deleteAvatarSafely(oldStorageKey);
    }

    return {
      avatarUrl: stored.avatarUrl,
      profile: this.mapProfile(user),
    };
  }

  /**
   * POST /api/v1/account/change-password
   * Keeps the current session active while revoking all other devices.
   */
  public async changePassword(
    userId: string,
    currentSessionId: string,
    dto: AccountChangePasswordRequest
  ): Promise<{ revokedOtherSessionsCount: number }> {
    try {
      return await authService.changePasswordKeepingCurrentSession(userId, currentSessionId, {
        currentPassword: dto.currentPassword,
        newPassword: dto.newPassword,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'خطا در تغییر رمز عبور';
      throw new BadRequestError(message);
    }
  }

  /**
   * GET /api/v1/account/sessions
   */
  public async listSessions(
    userId: string,
    currentSessionId: string
  ): Promise<AccountSessionDto[]> {
    const items = await authService.getActiveSessions(userId, currentSessionId);
    return items.map((s) => ({
      id: s.id,
      deviceName: s.deviceName || 'دستگاه ناشناس',
      browser: s.browser || 'مرورگر ناشناس',
      os: s.os || 'سیستم‌عامل ناشناس',
      deviceType: s.deviceType || 'unknown',
      ipAddress: s.ipAddress || null,
      userAgent: s.userAgent || null,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt || s.lastUsedAt || s.createdAt,
      lastUsedAt: s.lastUsedAt || null,
      expiresAt: s.expiresAt,
      isCurrent: s.isCurrent,
    }));
  }

  /**
   * DELETE /api/v1/account/sessions/:sessionId
   */
  public async revokeSession(
    userId: string,
    sessionId: string,
    currentSessionId: string
  ): Promise<{ revokedSessionId: string; revokedCurrentSession: boolean }> {
    if (!Types.ObjectId.isValid(sessionId)) {
      throw new NotFoundError('نشست مورد نظر یافت نشد');
    }
    try {
      await authService.revokeSession(userId, sessionId);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'نشست مورد نظر یافت نشد';
      throw new NotFoundError(message);
    }
    return {
      revokedSessionId: sessionId,
      revokedCurrentSession: sessionId === currentSessionId,
    };
  }

  /**
   * DELETE /api/v1/account/sessions
   * Revokes all active sessions EXCEPT the current session.
   */
  public async revokeOtherSessions(
    userId: string,
    currentSessionId: string
  ): Promise<{ revokedCount: number }> {
    return authService.revokeOtherSessions(userId, currentSessionId);
  }

  /**
   * GET /api/v1/account/overview
   * Student dashboard summary with batch queries (zero N+1).
   */
  public async getOverview(userId: string): Promise<AccountOverviewDto> {
    const userObjectId = new Types.ObjectId(userId);
    const now = new Date();

    const [
      profile,
      enrollments,
      recentCourses,
      recentBookmarks,
      recentNotes,
      bookmarksCount,
      notesCount,
      activeSessionsCount,
      progressSummary,
    ] = await Promise.all([
      this.getProfile(userId),
      enrollmentService.getActiveEnrollments(userId),
      progressService.getContinueLearning(userId, 4),
      bookmarksService.listBookmarks(userId, {}, 4),
      notesService.listNotes(userId, {}, 4),
      LessonBookmarkModel.countDocuments({ userId: userObjectId }),
      LessonNoteModel.countDocuments({ userId: userObjectId }),
      AuthSessionModel.countDocuments({
        userId: userObjectId,
        revokedAt: null,
        expiresAt: { $gt: now },
      }),
      progressService.getMyProgressSummary(userId),
    ]);

    let completedCoursesCount = 0;
    let completedLessonsCount = 0;

    for (const item of Object.values(progressSummary)) {
      completedLessonsCount += item.completedCount;
      if (item.totalLessonsCount > 0 && item.progressPercent >= 100) {
        completedCoursesCount += 1;
      }
    }

    return {
      profile,
      stats: {
        enrolledCoursesCount: enrollments.length,
        completedCoursesCount,
        completedLessonsCount,
        bookmarksCount,
        notesCount,
        activeSessionsCount,
      },
      continueLearning: recentCourses[0] || null,
      recentCourses,
      recentBookmarks,
      recentNotes,
    };
  }

  /**
   * GET /api/v1/account/courses
   * Enrolled courses with progress %, completed/total counts, and direct continue link.
   */
  public async getMyCourses(
    userId: string,
    query: AccountCoursesQuery
  ): Promise<AccountCourseItemDto[]> {
    const enrollments = await enrollmentService.getActiveEnrollments(userId);
    if (enrollments.length === 0) {
      return [];
    }

    const userObjectId = new Types.ObjectId(userId);
    const courseIds = enrollments.map((e) => e.courseId);

    const [courses, progressDocs, orderedLessonsByCourse, exerciseCountsMap, examCountsMap] =
      await Promise.all([
        CourseModel.find({ _id: { $in: courseIds }, status: 'published' })
          .select({ _id: 1, slug: 1, title: 1, summary: 1, level: 1, coverStorageKey: 1 })
          .lean<
            Array<Pick<CourseRaw, '_id' | 'slug' | 'title' | 'summary' | 'level' | 'coverStorageKey'>>
          >(),
        UserCourseProgressModel.find({
          userId: userObjectId,
          courseId: { $in: courseIds },
        }).lean<UserCourseProgressRaw[]>(),
        progressService.getOrderedPublishedLessonsForCourses(courseIds),
        courseStatsService.getPublishedExerciseCountsByCourseIds(courseIds),
        courseStatsService.getPublishedExamCountsByCourseIds(courseIds),
      ]);

    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));
    const progressMap = new Map(progressDocs.map((p) => [p.courseId.toString(), p]));
    const searchRegex = query.q?.trim() ? new RegExp(escapeRegex(query.q.trim()), 'i') : null;

    const items: AccountCourseItemDto[] = [];

    for (const enrollment of enrollments) {
      const cId = enrollment.courseId.toString();
      const course = courseMap.get(cId);
      if (!course) continue;

      if (
        searchRegex &&
        !searchRegex.test(course.title) &&
        !searchRegex.test(course.summary || '')
      ) {
        continue;
      }

      const orderedLessons = orderedLessonsByCourse.get(cId) || [];
      const publishedIdSet = new Set(orderedLessons.map((l) => l._id.toString()));
      const progress = progressMap.get(cId);

      const completedSet = new Set(
        (progress?.completedLessonIds || [])
          .filter(Boolean)
          .map((id) => id.toString())
          .filter((id) => publishedIdSet.has(id))
      );

      const completedCount = completedSet.size;
      const totalLessonsCount = orderedLessons.length;
      const progressPercent = computeProgressPercent(completedCount, totalLessonsCount);
      const courseStatus: 'completed' | 'in_progress' =
        totalLessonsCount > 0 && progressPercent >= 100 ? 'completed' : 'in_progress';

      if (query.status === 'completed' && courseStatus !== 'completed') continue;
      if (query.status === 'in_progress' && courseStatus !== 'in_progress') continue;

      const lastLessonIdStr = progress?.lastLessonId ? progress.lastLessonId.toString() : null;
      const matchedLastLesson = lastLessonIdStr
        ? orderedLessons.find((l) => l._id.toString() === lastLessonIdStr) || null
        : null;

      const firstUncompleted =
        orderedLessons.find((l) => !completedSet.has(l._id.toString())) || orderedLessons[0] || null;
      const continueLesson = matchedLastLesson || firstUncompleted;

      items.push({
        enrollmentId: enrollment._id.toString(),
        enrolledAt: new Date(enrollment.enrolledAt).toISOString(),
        source: enrollment.source,
        courseId: cId,
        courseSlug: course.slug,
        courseTitle: course.title,
        courseSummary: course.summary,
        courseLevel: course.level,
        courseCoverUrl: course.coverStorageKey
          ? buildPublicMediaUrl(course.coverStorageKey)
          : null,
        progressPercent,
        completedCount,
        totalLessonsCount,
        exercisesCount: exerciseCountsMap.get(cId) ?? 0,
        examsCount: examCountsMap.get(cId) ?? 0,
        status: courseStatus,
        lastLessonId: matchedLastLesson ? matchedLastLesson._id.toString() : null,
        lastLessonSlug: matchedLastLesson ? matchedLastLesson.slug : null,
        lastLessonTitle: matchedLastLesson ? matchedLastLesson.title : null,
        continueUrl: continueLesson
          ? `/docs/${course.slug}/${continueLesson.slug}`
          : `/docs/${course.slug}`,
        lastAccessedAt: progress?.lastAccessedAt
          ? new Date(progress.lastAccessedAt).toISOString()
          : null,
        completedAt:
          courseStatus === 'completed' && progress?.completedAt
            ? new Date(progress.completedAt).toISOString()
            : null,
      });
    }

    // Sort by most recently accessed first, then most recently enrolled
    items.sort((a, b) => {
      const timeA = new Date(a.lastAccessedAt || a.enrolledAt).getTime();
      const timeB = new Date(b.lastAccessedAt || b.enrolledAt).getTime();
      return timeB - timeA;
    });

    return items;
  }
}

export const accountService = new AccountService();
