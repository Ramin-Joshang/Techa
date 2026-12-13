import { Types } from 'mongoose';
import {
  CourseProgressDto,
  CourseProgressSummaryItemDto,
  CourseProgressSummaryMapDto,
  ContinueLearningItemDto,
} from '@techa/shared';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { ChapterModel } from '../../models/chapter.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import {
  UserCourseProgressModel,
  UserCourseProgressRaw,
  CompletedLessonEntry,
} from '../../models/user-course-progress.model';
import { NotFoundError } from '../../core/errors/app-error';
import { buildPublicMediaUrl } from '../admin/media/media.service';
import { enrollmentService } from './enrollment.service';

export function computeProgressPercent(completedCount: number, totalLessonsCount: number): number {
  if (totalLessonsCount <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((completedCount / totalLessonsCount) * 100)));
}

function safeIdString(value: unknown): string | null {
  if (!value) return null;
  try {
    const str = String(value);
    return str && str !== 'null' && str !== 'undefined' ? str : null;
  } catch {
    return null;
  }
}

function safeIsoDate(value: unknown): string | null {
  if (!value) return null;
  const d = new Date(value as string | number | Date);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export class ProgressService {
  /**
   * Fetches ordered published lessons for a course (ordered by chapter.order, then lesson.order).
   */
  public async getOrderedPublishedLessonsForCourses(
    courseIds: Types.ObjectId[]
  ): Promise<Map<string, Array<{ _id: Types.ObjectId; slug: string; title: string; chapterId: Types.ObjectId; order: number }>>> {
    const result = new Map<
      string,
      Array<{ _id: Types.ObjectId; slug: string; title: string; chapterId: Types.ObjectId; order: number }>
    >();
    if (courseIds.length === 0) return result;

    const [chapters, lessons] = await Promise.all([
      ChapterModel.find({ courseId: { $in: courseIds }, status: 'published' })
        .select({ _id: 1, courseId: 1, order: 1 })
        .lean(),
      LessonModel.find({ courseId: { $in: courseIds }, status: 'published' })
        .select({ _id: 1, courseId: 1, chapterId: 1, slug: 1, title: 1, order: 1 })
        .lean(),
    ]);

    const chapterOrderMap = new Map<string, number>();
    for (const ch of chapters || []) {
      if (ch?._id) {
        chapterOrderMap.set(ch._id.toString(), ch.order ?? 0);
      }
    }

    for (const lesson of lessons || []) {
      if (!lesson?.courseId || !lesson?._id || !lesson?.chapterId) continue;
      const cId = lesson.courseId.toString();
      const list = result.get(cId) || [];
      list.push({
        _id: lesson._id,
        slug: lesson.slug,
        title: lesson.title,
        chapterId: lesson.chapterId,
        order: lesson.order ?? 0,
      });
      result.set(cId, list);
    }

    for (const [cId, list] of result.entries()) {
      list.sort((a, b) => {
        const chA = chapterOrderMap.get(a.chapterId.toString()) ?? Number.MAX_SAFE_INTEGER;
        const chB = chapterOrderMap.get(b.chapterId.toString()) ?? Number.MAX_SAFE_INTEGER;
        if (chA !== chB) return chA - chB;
        if (a.order !== b.order) return a.order - b.order;
        return a._id.toString().localeCompare(b._id.toString());
      });
      result.set(cId, list);
    }

    return result;
  }

  private async hydrateProgressDto(
    courseId: string,
    progressDoc: UserCourseProgressRaw | null,
    publishedLessonIds: Set<string>,
    lastLessonInfo?: { _id: Types.ObjectId; slug: string; title: string } | null
  ): Promise<CourseProgressDto> {
    const totalLessonsCount = publishedLessonIds.size;

    if (!progressDoc) {
      return {
        courseId,
        completedLessonIds: [],
        completedCount: 0,
        totalLessonsCount,
        progressPercent: 0,
        lastLessonId: null,
        lastLessonSlug: null,
        lastLessonTitle: null,
        lastAccessedAt: null,
        completedAt: null,
      };
    }

    const validCompletedIds = (progressDoc.completedLessonIds || [])
      .map((id) => safeIdString(id))
      .filter((id): id is string => Boolean(id && publishedLessonIds.has(id)));

    const uniqueCompletedIds = Array.from(new Set(validCompletedIds));
    const completedCount = uniqueCompletedIds.length;
    const progressPercent = computeProgressPercent(completedCount, totalLessonsCount);

    let resolvedLastLesson = lastLessonInfo ?? null;
    if (resolvedLastLesson === undefined && progressDoc.lastLessonId) {
      const found = await LessonModel.findOne({
        _id: progressDoc.lastLessonId,
        status: 'published',
      })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean();
      resolvedLastLesson = found || null;
    }

    return {
      courseId,
      completedLessonIds: uniqueCompletedIds,
      completedCount,
      totalLessonsCount,
      progressPercent,
      lastLessonId: resolvedLastLesson ? resolvedLastLesson._id.toString() : null,
      lastLessonSlug: resolvedLastLesson ? resolvedLastLesson.slug : null,
      lastLessonTitle: resolvedLastLesson ? resolvedLastLesson.title : null,
      lastAccessedAt: safeIsoDate(progressDoc.lastAccessedAt),
      completedAt: progressPercent >= 100 ? safeIsoDate(progressDoc.completedAt) : null,
    };
  }

  /**
   * GET /api/v1/progress/courses/:courseId
   * Strictly requires active enrollment / course purchase (403 COURSE_NOT_PURCHASED otherwise).
   */
  public async getCourseProgress(
    userId: string,
    courseId: string
  ): Promise<CourseProgressDto> {
    if (!Types.ObjectId.isValid(courseId)) {
      throw new NotFoundError('دوره مورد نظر یافت نشد');
    }

    const courseObjectId = new Types.ObjectId(courseId);
    const courseExists = await CourseModel.exists({ _id: courseObjectId, status: 'published' });
    if (!courseExists) {
      throw new NotFoundError('دوره مورد نظر یافت نشد');
    }

    await enrollmentService.assertCoursePurchased(userId, courseObjectId);

    const [progressDoc, publishedLessons] = await Promise.all([
      UserCourseProgressModel.findOne({
        userId: new Types.ObjectId(userId),
        courseId: courseObjectId,
      }).lean<UserCourseProgressRaw | null>(),
      LessonModel.find({ courseId: courseObjectId, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean(),
    ]);

    const publishedLessonMap = new Map<string, { _id: Types.ObjectId; slug: string; title: string }>();
    for (const l of publishedLessons || []) {
      publishedLessonMap.set(l._id.toString(), { _id: l._id, slug: l.slug, title: l.title });
    }

    const lastLessonInfo =
      progressDoc?.lastLessonId
        ? publishedLessonMap.get(progressDoc.lastLessonId.toString()) || null
        : null;

    return this.hydrateProgressDto(
      courseId,
      progressDoc,
      new Set(publishedLessonMap.keys()),
      lastLessonInfo
    );
  }

  /**
   * POST /api/v1/progress/lessons/:lessonId/toggle
   * Toggles or explicitly sets completion status of a published lesson for an enrolled user.
   */
  public async toggleLessonCompletion(
    userId: string,
    lessonId: string,
    explicitCompleted?: boolean
  ): Promise<{
    lessonId: string;
    courseId: string;
    isCompleted: boolean;
    courseProgress: CourseProgressDto;
  }> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1, slug: 1, title: 1 })
      .lean<Pick<LessonRaw, '_id' | 'courseId' | 'slug' | 'title'> | null>();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const courseObjectId = lesson.courseId;
    const userObjectId = new Types.ObjectId(userId);

    // Non-negotiable business rule: only buyers/enrolled users may record progress
    await enrollmentService.assertCoursePurchased(userObjectId, courseObjectId);

    const [publishedLessons, existing] = await Promise.all([
      LessonModel.find({ courseId: courseObjectId, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean(),
      UserCourseProgressModel.findOne({
        userId: userObjectId,
        courseId: courseObjectId,
      }),
    ]);

    const publishedIdSet = new Set((publishedLessons || []).map((l) => l._id.toString()));
    const targetLessonIdStr = lesson._id.toString();

    const currentCompletedMap = new Map<string, Date>();
    if (existing) {
      for (const entry of existing.completedLessons || []) {
        const key = safeIdString(entry?.lessonId);
        if (key && publishedIdSet.has(key)) {
          currentCompletedMap.set(key, entry.completedAt || existing.updatedAt || new Date());
        }
      }
      for (const id of existing.completedLessonIds || []) {
        const key = safeIdString(id);
        if (key && publishedIdSet.has(key) && !currentCompletedMap.has(key)) {
          currentCompletedMap.set(key, existing.updatedAt || new Date());
        }
      }
    }

    const wasCompleted = currentCompletedMap.has(targetLessonIdStr);
    const nextCompleted =
      typeof explicitCompleted === 'boolean' ? explicitCompleted : !wasCompleted;

    const now = new Date();
    if (nextCompleted) {
      if (!currentCompletedMap.has(targetLessonIdStr)) {
        currentCompletedMap.set(targetLessonIdStr, now);
      }
    } else {
      currentCompletedMap.delete(targetLessonIdStr);
    }

    const completedLessonIds: Types.ObjectId[] = [];
    const completedLessons: CompletedLessonEntry[] = [];
    for (const [idStr, completedAt] of currentCompletedMap.entries()) {
      const objId = new Types.ObjectId(idStr);
      completedLessonIds.push(objId);
      completedLessons.push({ lessonId: objId, completedAt });
    }

    const totalLessonsCount = publishedIdSet.size;
    const completedCount = completedLessonIds.length;
    const progressPercent = computeProgressPercent(completedCount, totalLessonsCount);
    const completedAt =
      totalLessonsCount > 0 && completedCount >= totalLessonsCount
        ? existing?.completedAt || now
        : null;

    const saved = await UserCourseProgressModel.findOneAndUpdate(
      { userId: userObjectId, courseId: courseObjectId },
      {
        $set: {
          completedLessonIds,
          completedLessons,
          lastLessonId: lesson._id,
          lastAccessedAt: now,
          completedCount,
          totalLessonsCount,
          progressPercent,
          completedAt,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean<UserCourseProgressRaw>();

    const courseProgress = await this.hydrateProgressDto(
      courseObjectId.toString(),
      saved,
      publishedIdSet,
      { _id: lesson._id, slug: lesson.slug, title: lesson.title }
    );

    return {
      lessonId: targetLessonIdStr,
      courseId: courseObjectId.toString(),
      isCompleted: nextCompleted,
      courseProgress,
    };
  }

  /**
   * POST /api/v1/progress/lessons/:lessonId/visit
   * Records last visited lesson & timestamp for enrolled users.
   */
  public async recordLessonVisit(
    userId: string,
    lessonId: string
  ): Promise<CourseProgressDto> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1, slug: 1, title: 1 })
      .lean<Pick<LessonRaw, '_id' | 'courseId' | 'slug' | 'title'> | null>();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const userObjectId = new Types.ObjectId(userId);
    const courseObjectId = lesson.courseId;

    await enrollmentService.assertCoursePurchased(userObjectId, courseObjectId);

    const [publishedLessons, existing] = await Promise.all([
      LessonModel.find({ courseId: courseObjectId, status: 'published' })
        .select({ _id: 1 })
        .lean(),
      UserCourseProgressModel.findOne({
        userId: userObjectId,
        courseId: courseObjectId,
      }).lean<UserCourseProgressRaw | null>(),
    ]);

    const publishedIdSet = new Set((publishedLessons || []).filter((l) => Boolean(l?._id)).map((l) => l._id.toString()));
    const validCompletedCount = (existing?.completedLessonIds || []).filter((id) => {
      const key = safeIdString(id);
      return Boolean(key && publishedIdSet.has(key));
    }).length;

    const totalLessonsCount = publishedIdSet.size;
    const progressPercent = computeProgressPercent(validCompletedCount, totalLessonsCount);
    const now = new Date();

    const saved = await UserCourseProgressModel.findOneAndUpdate(
      { userId: userObjectId, courseId: courseObjectId },
      {
        $set: {
          lastLessonId: lesson._id,
          lastAccessedAt: now,
          completedCount: validCompletedCount,
          totalLessonsCount,
          progressPercent,
        },
        $setOnInsert: {
          completedLessonIds: [],
          completedLessons: [],
          completedAt: null,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean<UserCourseProgressRaw>();

    return this.hydrateProgressDto(
      courseObjectId.toString(),
      saved,
      publishedIdSet,
      { _id: lesson._id, slug: lesson.slug, title: lesson.title }
    );
  }

  /**
   * GET /api/v1/progress/my-summary
   * Batch summary map keyed by courseId for all user's active enrolled courses (zero N+1).
   */
  public async getMyProgressSummary(userId: string): Promise<CourseProgressSummaryMapDto> {
    const enrollments = await enrollmentService.getActiveEnrollments(userId);
    if (enrollments.length === 0) {
      return {};
    }

    const userObjectId = new Types.ObjectId(userId);
    const enrolledCourseIds = enrollments.map((e) => e.courseId);

    const [progressDocs, lessonCountAgg] = await Promise.all([
      UserCourseProgressModel.find({
        userId: userObjectId,
        courseId: { $in: enrolledCourseIds },
      }).lean<UserCourseProgressRaw[]>(),
      LessonModel.aggregate<{ _id: Types.ObjectId; count: number; lessonIds: Types.ObjectId[] }>([
        { $match: { courseId: { $in: enrolledCourseIds }, status: 'published' } },
        {
          $group: {
            _id: '$courseId',
            count: { $sum: 1 },
            lessonIds: { $push: '$_id' },
          },
        },
      ]),
    ]);

    const publishedIdsByCourse = new Map<string, Set<string>>();
    for (const row of lessonCountAgg || []) {
      publishedIdsByCourse.set(
        row._id.toString(),
        new Set((row.lessonIds || []).map((id) => id.toString()))
      );
    }

    const progressByCourse = new Map<string, UserCourseProgressRaw>();
    const lastLessonIds: Types.ObjectId[] = [];
    for (const doc of progressDocs || []) {
      progressByCourse.set(doc.courseId.toString(), doc);
      if (doc.lastLessonId) {
        lastLessonIds.push(doc.lastLessonId);
      }
    }

    const lastLessonMap = new Map<string, { slug: string; title: string }>();
    if (lastLessonIds.length > 0) {
      const lastLessons = await LessonModel.find({
        _id: { $in: lastLessonIds },
        status: 'published',
      })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean();
      for (const l of lastLessons || []) {
        lastLessonMap.set(l._id.toString(), { slug: l.slug, title: l.title });
      }
    }

    const summary: CourseProgressSummaryMapDto = {};

    for (const enrollment of enrollments) {
      const cId = enrollment.courseId.toString();
      const publishedSet = publishedIdsByCourse.get(cId) || new Set<string>();
      const totalLessonsCount = publishedSet.size;
      const doc = progressByCourse.get(cId);

      const completedCount = doc
        ? Array.from(
            new Set(
              (doc.completedLessonIds || [])
                .map((id) => safeIdString(id))
                .filter((id): id is string => Boolean(id && publishedSet.has(id)))
            )
          ).length
        : 0;

      const progressPercent = computeProgressPercent(completedCount, totalLessonsCount);
      const lastLessonKey = safeIdString(doc?.lastLessonId);
      const lastLesson = lastLessonKey ? lastLessonMap.get(lastLessonKey) || null : null;

      const item: CourseProgressSummaryItemDto = {
        courseId: cId,
        progressPercent,
        completedCount,
        totalLessonsCount,
        lastLessonId: lastLesson && lastLessonKey ? lastLessonKey : null,
        lastLessonSlug: lastLesson ? lastLesson.slug : null,
        lastLessonTitle: lastLesson ? lastLesson.title : null,
        lastAccessedAt: safeIsoDate(doc?.lastAccessedAt),
        completedAt: progressPercent >= 100 ? safeIsoDate(doc?.completedAt) : null,
      };
      summary[cId] = item;
    }

    return summary;
  }

  /**
   * GET /api/v1/progress/continue-learning
   * Returns recently accessed enrolled courses sorted by lastAccessedAt desc (zero N+1).
   */
  public async getContinueLearning(
    userId: string,
    limit = 5
  ): Promise<ContinueLearningItemDto[]> {
    const enrollments = await enrollmentService.getActiveEnrollments(userId);
    if (enrollments.length === 0) {
      return [];
    }

    const userObjectId = new Types.ObjectId(userId);
    const enrolledCourseIds = enrollments.map((e) => e.courseId);

    const [courses, progressDocs, orderedLessonsByCourse] = await Promise.all([
      CourseModel.find({ _id: { $in: enrolledCourseIds }, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1, level: 1, coverStorageKey: 1 })
        .lean<Array<Pick<CourseRaw, '_id' | 'slug' | 'title' | 'level' | 'coverStorageKey'>>>(),
      UserCourseProgressModel.find({
        userId: userObjectId,
        courseId: { $in: enrolledCourseIds },
      })
        .sort({ lastAccessedAt: -1 })
        .lean<UserCourseProgressRaw[]>(),
      this.getOrderedPublishedLessonsForCourses(enrolledCourseIds),
    ]);

    const courseMap = new Map<
      string,
      Pick<CourseRaw, '_id' | 'slug' | 'title' | 'level' | 'coverStorageKey'>
    >();
    for (const c of courses || []) {
      courseMap.set(c._id.toString(), c);
    }

    const progressMap = new Map<string, UserCourseProgressRaw>();
    for (const p of progressDocs || []) {
      progressMap.set(p.courseId.toString(), p);
    }

    const items: Array<{ sortTime: number; dto: ContinueLearningItemDto }> = [];

    for (const enrollment of enrollments) {
      const cId = enrollment.courseId.toString();
      const course = courseMap.get(cId);
      if (!course) continue;

      const orderedLessons = orderedLessonsByCourse.get(cId) || [];
      const publishedIdSet = new Set(orderedLessons.map((l) => l._id.toString()));
      const progress = progressMap.get(cId);

      const completedSet = new Set(
        (progress?.completedLessonIds || [])
          .map((id) => safeIdString(id))
          .filter((id): id is string => Boolean(id && publishedIdSet.has(id)))
      );

      const completedCount = completedSet.size;
      const totalLessonsCount = orderedLessons.length;
      const progressPercent = computeProgressPercent(completedCount, totalLessonsCount);

      const lastLessonIdStr = safeIdString(progress?.lastLessonId);
      const matchedLastLesson = lastLessonIdStr
        ? orderedLessons.find((l) => l._id.toString() === lastLessonIdStr) || null
        : null;

      // Determine smart continue target: last visited lesson, or first uncompleted lesson, or first lesson
      const firstUncompleted =
        orderedLessons.find((l) => !completedSet.has(l._id.toString())) || orderedLessons[0] || null;
      const continueLesson = matchedLastLesson || firstUncompleted;

      const continueUrl = continueLesson
        ? `/docs/${course.slug}/${continueLesson.slug}`
        : `/docs/${course.slug}`;

      const rawEffectiveDate = progress?.lastAccessedAt
        ? new Date(progress.lastAccessedAt)
        : new Date(enrollment.enrolledAt);
      const effectiveDate = Number.isNaN(rawEffectiveDate.getTime())
        ? new Date()
        : rawEffectiveDate;

      items.push({
        sortTime: effectiveDate.getTime(),
        dto: {
          courseId: cId,
          courseSlug: course.slug,
          courseTitle: course.title,
          courseCoverUrl: course.coverStorageKey
            ? buildPublicMediaUrl(course.coverStorageKey)
            : null,
          courseLevel: course.level,
          progressPercent,
          completedCount,
          totalLessonsCount,
          lastLessonId: matchedLastLesson ? matchedLastLesson._id.toString() : null,
          lastLessonSlug: matchedLastLesson ? matchedLastLesson.slug : null,
          lastLessonTitle: matchedLastLesson ? matchedLastLesson.title : null,
          continueUrl,
          lastAccessedAt: effectiveDate.toISOString(),
          completedAt: progressPercent >= 100 ? safeIsoDate(progress?.completedAt) : null,
        },
      });
    }

    items.sort((a, b) => b.sortTime - a.sortTime);
    return items.slice(0, limit).map((i) => i.dto);
  }
}

export const progressService = new ProgressService();
