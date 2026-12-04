import { Types } from 'mongoose';
import { BookmarkItemDto, BookmarksQuery } from '@techa/shared';
import { LessonBookmarkModel, LessonBookmarkRaw } from '../../models/lesson-bookmark.model';
import { LessonModel } from '../../models/lesson.model';
import { CourseModel } from '../../models/course.model';
import { NotFoundError } from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';

export class BookmarksService {
  /**
   * POST /api/v1/bookmarks/lessons/:lessonId/toggle
   * FREE for all authenticated users (does NOT require course purchase).
   */
  public async toggleBookmark(
    userId: string,
    lessonId: string
  ): Promise<{ bookmarked: boolean; lessonId: string; courseId: string }> {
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
    const existing = await LessonBookmarkModel.findOneAndDelete({
      userId: userObjectId,
      lessonId: lesson._id,
    }).lean();

    if (existing) {
      return {
        bookmarked: false,
        lessonId: lesson._id.toString(),
        courseId: lesson.courseId.toString(),
      };
    }

    await LessonBookmarkModel.create({
      userId: userObjectId,
      courseId: lesson.courseId,
      lessonId: lesson._id,
    });

    return {
      bookmarked: true,
      lessonId: lesson._id.toString(),
      courseId: lesson.courseId.toString(),
    };
  }

  /**
   * GET /api/v1/bookmarks
   * Lists authenticated user's bookmarked lessons with course/lesson metadata (zero N+1).
   */
  public async listBookmarks(
    userId: string,
    query: Partial<BookmarksQuery> = {},
    limit?: number
  ): Promise<BookmarkItemDto[]> {
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };
    if (query.courseId && Types.ObjectId.isValid(query.courseId)) {
      filter.courseId = new Types.ObjectId(query.courseId);
    }

    const bookmarks = await LessonBookmarkModel.find(filter)
      .sort({ createdAt: -1 })
      .lean<LessonBookmarkRaw[]>();

    if (!bookmarks || bookmarks.length === 0) {
      return [];
    }

    const lessonIds = Array.from(new Set(bookmarks.map((b) => b.lessonId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const courseIds = Array.from(new Set(bookmarks.map((b) => b.courseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [lessons, courses] = await Promise.all([
      LessonModel.find({ _id: { $in: lessonIds }, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1, readingTimeMinutes: 1 })
        .lean(),
      CourseModel.find({ _id: { $in: courseIds }, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean(),
    ]);

    const lessonMap = new Map(lessons.map((l) => [l._id.toString(), l]));
    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

    const searchRegex = query.q?.trim()
      ? new RegExp(escapeRegex(query.q.trim()), 'i')
      : null;

    const items: BookmarkItemDto[] = [];
    for (const bm of bookmarks) {
      const lesson = lessonMap.get(bm.lessonId.toString());
      const course = courseMap.get(bm.courseId.toString());
      if (!lesson || !course) continue;

      if (
        searchRegex &&
        !searchRegex.test(lesson.title) &&
        !searchRegex.test(course.title)
      ) {
        continue;
      }

      items.push({
        id: bm._id.toString(),
        lessonId: lesson._id.toString(),
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
        courseId: course._id.toString(),
        courseSlug: course.slug,
        courseTitle: course.title,
        readingTimeMinutes: lesson.readingTimeMinutes || 1,
        lessonUrl: `/docs/${course.slug}/${lesson.slug}`,
        createdAt: new Date(bm.createdAt).toISOString(),
      });
    }

    return typeof limit === 'number' ? items.slice(0, limit) : items;
  }
}

export const bookmarksService = new BookmarksService();
