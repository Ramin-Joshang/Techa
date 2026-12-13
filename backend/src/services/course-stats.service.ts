import { Types } from 'mongoose';
import { CourseModel } from '../models/course.model';
import { ChapterModel } from '../models/chapter.model';
import { LessonModel } from '../models/lesson.model';
import { ExerciseModel } from '../models/exercise.model';
import { ExamModel } from '../models/exam.model';
import { NotFoundError } from '../core/errors/app-error';
import { isDatabaseConnected } from '../core/database/database-status';

export interface CalculatedCourseStats {
  totalChapters: number;
  totalLessons: number;
  estimatedReadingTimeMinutes: number;
}

function toNonNegativeInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

export class CourseStatsService {
  /**
   * Recalculates course statistics:
   * 1. Counts published chapters for the course.
   * 2. Counts published lessons whose parent chapter is also published.
   * 3. Sums readingTimeMinutes for those eligible published lessons.
   * 4. Updates and persists stats onto the Course document.
   */
  public async recalculateCourseStats(
    courseId: string | Types.ObjectId
  ): Promise<CalculatedCourseStats> {
    const courseObjectId = typeof courseId === 'string' ? new Types.ObjectId(courseId) : courseId;

    const course = await CourseModel.findById(courseObjectId);
    if (!course) {
      throw new NotFoundError(`Course with id ${courseId} not found`);
    }

    // 1. Fetch all published chapters for this course
    const publishedChapters = await ChapterModel.find(
      { courseId: courseObjectId, status: 'published' },
      { _id: 1 }
    ).lean();

    const publishedChapterIds = publishedChapters.map((c) => c._id);
    const totalChapters = publishedChapters.length;

    let totalLessons = 0;
    let estimatedReadingTimeMinutes = 0;

    // 2. Aggregate lessons belonging strictly to published chapters
    if (publishedChapterIds.length > 0) {
      const lessonAggregation = await LessonModel.aggregate([
        {
          $match: {
            courseId: courseObjectId,
            chapterId: { $in: publishedChapterIds },
            status: 'published',
          },
        },
        {
          $group: {
            _id: null,
            totalLessons: { $sum: 1 },
            totalReadingTime: { $sum: '$readingTimeMinutes' },
          },
        },
      ]);

      if (lessonAggregation.length > 0) {
        totalLessons = toNonNegativeInt(lessonAggregation[0].totalLessons);
        estimatedReadingTimeMinutes = toNonNegativeInt(lessonAggregation[0].totalReadingTime);
      }
    }

    const calculatedStats: CalculatedCourseStats = {
      totalChapters,
      totalLessons,
      estimatedReadingTimeMinutes,
    };

    // 3. Persist updated stats on Course document
    course.stats = calculatedStats;
    await course.save();

    return calculatedStats;
  }

  /**
   * Retrieves public statistics for a course.
   * If the course is not published, public stats are guaranteed to be zero.
   */
  public async getPublicCourseStats(
    courseId: string | Types.ObjectId
  ): Promise<CalculatedCourseStats> {
    const queryOrDoc = CourseModel.findById(courseId) as any;
    const course =
      queryOrDoc && typeof queryOrDoc.select === 'function'
        ? await queryOrDoc.select({ status: 1, stats: 1 }).lean()
        : await queryOrDoc;
    if (!course || course.status !== 'published') {
      return {
        totalChapters: 0,
        totalLessons: 0,
        estimatedReadingTimeMinutes: 0,
      };
    }

    return {
      totalChapters: toNonNegativeInt(course.stats?.totalChapters),
      totalLessons: toNonNegativeInt(course.stats?.totalLessons),
      estimatedReadingTimeMinutes: toNonNegativeInt(course.stats?.estimatedReadingTimeMinutes),
    };
  }

  /**
   * Batched count of published exercises belonging to published lessons for multiple courses.
   * Zero N+1: executes at most two indexed queries regardless of course list length.
   */
  public async getPublishedExerciseCountsByCourseIds(
    courseIds: Array<string | Types.ObjectId>
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (!courseIds || courseIds.length === 0 || !isDatabaseConnected()) {
      return counts;
    }

    const objectIds = courseIds
      .filter((id) => Boolean(id) && Types.ObjectId.isValid(id))
      .map((id) => (typeof id === 'string' ? new Types.ObjectId(id) : id));

    if (objectIds.length === 0) {
      return counts;
    }

    try {
      const publishedLessons = await LessonModel.find(
        { courseId: { $in: objectIds }, status: 'published' },
        { _id: 1 }
      ).lean();

      if (!publishedLessons || publishedLessons.length === 0) {
        return counts;
      }

      const publishedLessonIds = publishedLessons.map((lesson) => lesson._id);

      const rows = await ExerciseModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        {
          $match: {
            courseId: { $in: objectIds },
            lessonId: { $in: publishedLessonIds },
            isPublished: true,
          },
        },
        {
          $group: {
            _id: '$courseId',
            count: { $sum: 1 },
          },
        },
      ]);

      for (const row of rows || []) {
        if (row?._id) {
          counts.set(row._id.toString(), toNonNegativeInt(row.count));
        }
      }
    } catch {
      // Fail safely with empty map so course listing/detail never crashes if exercise aggregation fails
    }

    return counts;
  }

  /**
   * Batched count of published exams for multiple courses using a single $group aggregation.
   * Zero N+1: executes one indexed aggregation regardless of course list length.
   */
  public async getPublishedExamCountsByCourseIds(
    courseIds: Array<string | Types.ObjectId>
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (!courseIds || courseIds.length === 0 || !isDatabaseConnected()) {
      return counts;
    }

    const objectIds = courseIds
      .filter((id) => Boolean(id) && Types.ObjectId.isValid(id))
      .map((id) => (typeof id === 'string' ? new Types.ObjectId(id) : id));

    if (objectIds.length === 0) {
      return counts;
    }

    try {
      const rows = await ExamModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        {
          $match: {
            courseId: { $in: objectIds },
            isPublished: true,
          },
        },
        {
          $group: {
            _id: '$courseId',
            count: { $sum: 1 },
          },
        },
      ]);

      for (const row of rows || []) {
        if (row?._id) {
          counts.set(row._id.toString(), toNonNegativeInt(row.count));
        }
      }
    } catch {
      // Fail safely with empty map so course listing/detail never crashes if exam aggregation fails
    }

    return counts;
  }
}

export const courseStatsService = new CourseStatsService();
