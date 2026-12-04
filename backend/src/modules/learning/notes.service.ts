import { Types } from 'mongoose';
import { LessonNoteDto, NotesQuery, UpsertLessonNoteRequest } from '@techa/shared';
import { LessonNoteModel, LessonNoteRaw } from '../../models/lesson-note.model';
import { LessonModel } from '../../models/lesson.model';
import { CourseModel } from '../../models/course.model';
import { NotFoundError } from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';

export class NotesService {
  /**
   * GET /api/v1/notes/lessons/:lessonId
   * FREE for all authenticated users (does NOT require course purchase).
   */
  public async getLessonNote(
    userId: string,
    lessonId: string
  ): Promise<LessonNoteDto | null> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1, slug: 1, title: 1 })
      .lean();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const [note, course] = await Promise.all([
      LessonNoteModel.findOne({
        userId: new Types.ObjectId(userId),
        lessonId: lesson._id,
      }).lean<LessonNoteRaw | null>(),
      CourseModel.findOne({ _id: lesson.courseId, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean(),
    ]);

    if (!note || !course) return null;

    return {
      id: note._id.toString(),
      lessonId: lesson._id.toString(),
      lessonSlug: lesson.slug,
      lessonTitle: lesson.title,
      courseId: course._id.toString(),
      courseSlug: course.slug,
      courseTitle: course.title,
      title: note.title || null,
      content: note.content,
      lessonUrl: `/docs/${course.slug}/${lesson.slug}`,
      createdAt: new Date(note.createdAt).toISOString(),
      updatedAt: new Date(note.updatedAt).toISOString(),
    };
  }

  /**
   * PUT /api/v1/notes/lessons/:lessonId
   * Upserts the user's personal note for a lesson. If trimmed content is empty, removes the note.
   * FREE for all authenticated users (does NOT require course purchase).
   */
  public async upsertLessonNote(
    userId: string,
    lessonId: string,
    dto: UpsertLessonNoteRequest
  ): Promise<{ deleted: boolean; note: LessonNoteDto | null }> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1, slug: 1, title: 1 })
      .lean();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const course = await CourseModel.findOne({ _id: lesson.courseId, status: 'published' })
      .select({ _id: 1, slug: 1, title: 1 })
      .lean();

    if (!course) {
      throw new NotFoundError('دوره مربوط به این درس یافت نشد');
    }

    const userObjectId = new Types.ObjectId(userId);
    const trimmedContent = dto.content.trim();

    if (trimmedContent.length === 0) {
      await LessonNoteModel.deleteOne({
        userId: userObjectId,
        lessonId: lesson._id,
      });
      return { deleted: true, note: null };
    }

    const trimmedTitle = dto.title?.trim() ? dto.title.trim().slice(0, 150) : null;

    const saved = await LessonNoteModel.findOneAndUpdate(
      { userId: userObjectId, lessonId: lesson._id },
      {
        $set: {
          courseId: lesson.courseId,
          title: trimmedTitle,
          content: trimmedContent,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean<LessonNoteRaw>();

    return {
      deleted: false,
      note: {
        id: saved._id.toString(),
        lessonId: lesson._id.toString(),
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
        courseId: course._id.toString(),
        courseSlug: course.slug,
        courseTitle: course.title,
        title: saved.title || null,
        content: saved.content,
        lessonUrl: `/docs/${course.slug}/${lesson.slug}`,
        createdAt: new Date(saved.createdAt).toISOString(),
        updatedAt: new Date(saved.updatedAt).toISOString(),
      },
    };
  }

  /**
   * DELETE /api/v1/notes/lessons/:lessonId
   */
  public async deleteLessonNote(userId: string, lessonId: string): Promise<{ deleted: boolean }> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const res = await LessonNoteModel.deleteOne({
      userId: new Types.ObjectId(userId),
      lessonId: new Types.ObjectId(lessonId),
    });

    return { deleted: (res.deletedCount || 0) > 0 };
  }

  /**
   * DELETE /api/v1/notes/:noteId
   * Enforces strict ownership (`userId`) to prevent IDOR.
   */
  public async deleteNoteById(userId: string, noteId: string): Promise<{ deleted: boolean }> {
    if (!Types.ObjectId.isValid(noteId)) {
      throw new NotFoundError('یادداشت مورد نظر یافت نشد');
    }

    const res = await LessonNoteModel.findOneAndDelete({
      _id: new Types.ObjectId(noteId),
      userId: new Types.ObjectId(userId),
    }).lean();

    if (!res) {
      throw new NotFoundError('یادداشت مورد نظر یافت نشد');
    }

    return { deleted: true };
  }

  /**
   * GET /api/v1/notes
   * Lists user's personal notes with batch hydration of courses & lessons (zero N+1).
   */
  public async listNotes(
    userId: string,
    query: Partial<NotesQuery> = {},
    limit?: number
  ): Promise<LessonNoteDto[]> {
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };
    if (query.courseId && Types.ObjectId.isValid(query.courseId)) {
      filter.courseId = new Types.ObjectId(query.courseId);
    }

    const notes = await LessonNoteModel.find(filter)
      .sort({ updatedAt: -1 })
      .lean<LessonNoteRaw[]>();

    if (!notes || notes.length === 0) {
      return [];
    }

    const lessonIds = Array.from(new Set(notes.map((n) => n.lessonId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const courseIds = Array.from(new Set(notes.map((n) => n.courseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [lessons, courses] = await Promise.all([
      LessonModel.find({ _id: { $in: lessonIds }, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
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

    const items: LessonNoteDto[] = [];
    for (const note of notes) {
      const lesson = lessonMap.get(note.lessonId.toString());
      const course = courseMap.get(note.courseId.toString());
      if (!lesson || !course) continue;

      if (
        searchRegex &&
        !searchRegex.test(note.content) &&
        !(note.title && searchRegex.test(note.title)) &&
        !searchRegex.test(lesson.title) &&
        !searchRegex.test(course.title)
      ) {
        continue;
      }

      items.push({
        id: note._id.toString(),
        lessonId: lesson._id.toString(),
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
        courseId: course._id.toString(),
        courseSlug: course.slug,
        courseTitle: course.title,
        title: note.title || null,
        content: note.content,
        lessonUrl: `/docs/${course.slug}/${lesson.slug}`,
        createdAt: new Date(note.createdAt).toISOString(),
        updatedAt: new Date(note.updatedAt).toISOString(),
      });
    }

    return typeof limit === 'number' ? items.slice(0, limit) : items;
  }
}

export const notesService = new NotesService();
