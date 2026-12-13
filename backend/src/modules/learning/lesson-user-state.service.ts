import { Types } from 'mongoose';
import { LessonUserStateDto } from '@techa/shared';
import { LessonModel } from '../../models/lesson.model';
import { LessonBookmarkModel } from '../../models/lesson-bookmark.model';
import { LessonNoteModel, LessonNoteRaw } from '../../models/lesson-note.model';
import {
  UserCourseProgressModel,
  UserCourseProgressRaw,
} from '../../models/user-course-progress.model';
import { NotFoundError } from '../../core/errors/app-error';
import { enrollmentService } from './enrollment.service';
import { computeProgressPercent } from './progress.service';

export class LessonUserStateService {
  /**
   * GET /api/v1/lessons/:lessonId/user-state
   * Single-call aggregated lesson state for the authenticated user:
   * - `isBookmarked` and `note` are ALWAYS returned for any authenticated user.
   * - `isCompleted` and `courseProgress` are ONLY populated when `isPurchased === true`.
   */
  public async getLessonUserState(
    userId: string,
    lessonId: string
  ): Promise<LessonUserStateDto> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1 })
      .lean();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const userObjectId = new Types.ObjectId(userId);
    const courseObjectId = lesson.courseId;

    const [isPurchased, bookmarkExists, noteDoc] = await Promise.all([
      enrollmentService.hasActiveCoursePurchase(userObjectId, courseObjectId),
      LessonBookmarkModel.exists({ userId: userObjectId, lessonId: lesson._id }),
      LessonNoteModel.findOne({ userId: userObjectId, lessonId: lesson._id }).lean<LessonNoteRaw | null>(),
    ]);

    let isCompleted = false;
    let courseProgress: LessonUserStateDto['courseProgress'] = null;

    if (isPurchased) {
      const [progressDoc, publishedLessons] = await Promise.all([
        UserCourseProgressModel.findOne({
          userId: userObjectId,
          courseId: courseObjectId,
        }).lean<UserCourseProgressRaw | null>(),
        LessonModel.find({ courseId: courseObjectId, status: 'published' })
          .select({ _id: 1 })
          .lean(),
      ]);

      const publishedIdSet = new Set(
        (publishedLessons || []).filter((l) => Boolean(l?._id)).map((l) => l._id.toString())
      );
      const completedLessonIds = Array.from(
        new Set(
          (progressDoc?.completedLessonIds || [])
            .filter(Boolean)
            .map((id) => id.toString())
            .filter((id) => publishedIdSet.has(id))
        )
      );

      const completedCount = completedLessonIds.length;
      const totalLessonsCount = publishedIdSet.size;
      const progressPercent = computeProgressPercent(completedCount, totalLessonsCount);
      const completedAtDate = progressDoc?.completedAt ? new Date(progressDoc.completedAt) : null;

      isCompleted = completedLessonIds.includes(lesson._id.toString());
      courseProgress = {
        completedCount,
        totalLessonsCount,
        progressPercent,
        completedLessonIds,
        completedAt:
          progressPercent >= 100 && completedAtDate && !Number.isNaN(completedAtDate.getTime())
            ? completedAtDate.toISOString()
            : null,
      };
    }

    const noteUpdatedAt = noteDoc?.updatedAt ? new Date(noteDoc.updatedAt) : null;

    return {
      lessonId: lesson._id.toString(),
      courseId: courseObjectId.toString(),
      isPurchased,
      isCompleted,
      isBookmarked: Boolean(bookmarkExists),
      note: noteDoc
        ? {
            id: noteDoc._id.toString(),
            title: noteDoc.title || null,
            content: noteDoc.content,
            updatedAt:
              noteUpdatedAt && !Number.isNaN(noteUpdatedAt.getTime())
                ? noteUpdatedAt.toISOString()
                : new Date().toISOString(),
          }
        : null,
      courseProgress,
    };
  }
}

export const lessonUserStateService = new LessonUserStateService();
