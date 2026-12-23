import { Types } from 'mongoose';
import {
  AdminCreateExerciseDto,
  AdminUpdateExerciseDto,
  AdminExerciseListQuery,
  AdminReorderExercisesDto,
  AdminExerciseDto,
  AdminExerciseReviewStatsDto,
  AdminExerciseReviewListQuery,
  AdminExerciseReviewQueueItemDto,
  AdminExerciseReviewDetailDto,
  AdminSubmitExerciseReviewDto,
  ExerciseCodeBundle,
  ExerciseRevisionDto,
} from '@techa/shared';
import { ExerciseModel, ExerciseRaw } from '../../models/exercise.model';
import {
  ExerciseSubmissionModel,
  ExerciseSubmissionRaw,
  ExerciseRevisionRaw,
} from '../../models/exercise-submission.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { UserModel } from '../../models/user.model';
import { BadRequestError, NotFoundError } from '../../core/errors/app-error';
import { maskPhoneNumber } from '../auth/auth.security';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';
import { notificationService } from '../notifications/notification.service';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cloneCodeBundle(bundle?: Partial<ExerciseCodeBundle> | null): ExerciseCodeBundle {
  return {
    html: typeof bundle?.html === 'string' ? bundle.html : '',
    css: typeof bundle?.css === 'string' ? bundle.css : '',
    js: typeof bundle?.js === 'string' ? bundle.js : '',
  };
}

interface AdminExerciseEnrichment {
  submissionsCount?: number;
  courseTitle?: string;
  courseSlug?: string;
  lessonTitle?: string;
  lessonSlug?: string;
}

function toAdminExerciseDto(
  doc: ExerciseRaw,
  enrichment?: number | AdminExerciseEnrichment
): AdminExerciseDto {
  const meta: AdminExerciseEnrichment =
    typeof enrichment === 'number' ? { submissionsCount: enrichment } : enrichment || {};

  return {
    id: doc._id.toString(),
    courseId: doc.courseId.toString(),
    ...(meta.courseTitle !== undefined ? { courseTitle: meta.courseTitle } : {}),
    ...(meta.courseSlug !== undefined ? { courseSlug: meta.courseSlug } : {}),
    lessonId: doc.lessonId.toString(),
    ...(meta.lessonTitle !== undefined ? { lessonTitle: meta.lessonTitle } : {}),
    ...(meta.lessonSlug !== undefined ? { lessonSlug: meta.lessonSlug } : {}),
    order: doc.order ?? 0,
    isPublished: Boolean(doc.isPublished),
    title: doc.title,
    summary: doc.summary,
    description: doc.description,
    difficulty: doc.difficulty,
    reviewMode: doc.reviewMode,
    submissionType: doc.submissionType,
    isFreePreview: Boolean(doc.isFreePreview),
    expectedOutputImage: doc.expectedOutputImage ?? null,
    expectedOutputNote: doc.expectedOutputNote ?? null,
    starterCode: cloneCodeBundle(doc.starterCode),
    hints: Array.isArray(doc.hints)
      ? [...doc.hints].sort((a, b) => a.order - b.order).map((h, idx) => ({
          order: h.order || idx + 1,
          title: h.title,
          content: h.content,
        }))
      : [],
    checklist: Array.isArray(doc.checklist) ? doc.checklist : [],
    solutionCode: cloneCodeBundle(doc.solutionCode),
    solutionExplanation: doc.solutionExplanation ?? null,
    ...(meta.submissionsCount !== undefined ? { submissionsCount: meta.submissionsCount } : {}),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

async function mapRevisionsForAdmin(
  revisions: ExerciseRevisionRaw[] = []
): Promise<ExerciseRevisionDto[]> {
  const reviewerIds = Array.from(
    new Set(
      revisions
        .map((r) => r.review?.reviewerId?.toString())
        .filter((id): id is string => Boolean(id && Types.ObjectId.isValid(id)))
    )
  );

  const reviewerMap = new Map<string, string>();
  if (reviewerIds.length > 0) {
    const reviewers = await UserModel.find({
      _id: { $in: reviewerIds.map((id) => new Types.ObjectId(id)) },
    })
      .select({ _id: 1, firstName: 1, lastName: 1 })
      .lean();
    for (const r of reviewers) {
      const fullName = [r.firstName, r.lastName].filter(Boolean).join(' ').trim();
      reviewerMap.set(r._id.toString(), fullName || 'استاد تکا');
    }
  }

  return revisions.map((rev) => ({
    revisionNumber: rev.revisionNumber,
    submittedAt: new Date(rev.submittedAt).toISOString(),
    code: cloneCodeBundle(rev.code),
    externalLink: rev.externalLink ?? null,
    studentNote: rev.studentNote ?? null,
    checkedRubricItems: Array.isArray(rev.checkedRubricItems) ? rev.checkedRubricItems : [],
    review: rev.review
      ? {
          reviewerId: rev.review.reviewerId.toString(),
          reviewerName: reviewerMap.get(rev.review.reviewerId.toString()) || 'استاد تکا',
          reviewedAt: new Date(rev.review.reviewedAt).toISOString(),
          verdict: rev.review.verdict,
          score: typeof rev.review.score === 'number' ? rev.review.score : null,
          rating: typeof rev.review.rating === 'number' ? rev.review.rating : null,
          feedback: rev.review.feedback,
          suggestedCode: rev.review.suggestedCode ?? null,
          quickTags: Array.isArray(rev.review.quickTags) ? rev.review.quickTags : [],
        }
      : null,
  }));
}

export class AdminExercisesService {
  // -------------------------------------------------------------------------
  // 1. Exercise CRUD (per lesson)
  // -------------------------------------------------------------------------

  public async listAllExercises(query: AdminExerciseListQuery): Promise<{
    items: AdminExerciseDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};

    if (query.courseId) {
      filter.courseId = new Types.ObjectId(query.courseId);
    }
    if (query.lessonId) {
      filter.lessonId = new Types.ObjectId(query.lessonId);
    }
    if (query.difficulty && query.difficulty !== 'all') {
      filter.difficulty = query.difficulty;
    }
    if (query.reviewMode && query.reviewMode !== 'all') {
      filter.reviewMode = query.reviewMode;
    }
    if (query.isFreePreview === 'true') {
      filter.isFreePreview = true;
    } else if (query.isFreePreview === 'false') {
      filter.isFreePreview = false;
    }
    if (query.isPublished === 'true') {
      filter.isPublished = true;
    } else if (query.isPublished === 'false') {
      filter.isPublished = false;
    }

    const searchText = (query.search || query.q || '').trim().slice(0, 100);
    if (searchText.length > 0) {
      const safeRegex = new RegExp(escapeRegex(searchText), 'i');
      filter.$or = [{ title: safeRegex }, { summary: safeRegex }];
    }

    const skip = (query.page - 1) * query.limit;
    const [total, docs] = await Promise.all([
      ExerciseModel.countDocuments(filter),
      ExerciseModel.find(filter)
        .sort({ updatedAt: -1, order: 1, _id: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<ExerciseRaw[]>(),
    ]);

    if (docs.length === 0) {
      return {
        items: [],
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit) || 0,
      };
    }

    const courseIds = Array.from(new Set(docs.map((d) => d.courseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const lessonIds = Array.from(new Set(docs.map((d) => d.lessonId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [courses, lessons, counts] = await Promise.all([
      CourseModel.find({ _id: { $in: courseIds } })
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<CourseRaw[]>(),
      LessonModel.find({ _id: { $in: lessonIds } })
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<LessonRaw[]>(),
      ExerciseSubmissionModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { exerciseId: { $in: docs.map((d) => d._id) } } },
        { $group: { _id: '$exerciseId', count: { $sum: 1 } } },
      ]),
    ]);

    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));
    const lessonMap = new Map(lessons.map((l) => [l._id.toString(), l]));
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    const items = docs.map((doc) => {
      const course = courseMap.get(doc.courseId.toString());
      const lesson = lessonMap.get(doc.lessonId.toString());
      return toAdminExerciseDto(doc, {
        submissionsCount: countMap.get(doc._id.toString()) ?? 0,
        courseTitle: course?.title,
        courseSlug: course?.slug,
        lessonTitle: lesson?.title,
        lessonSlug: lesson?.slug,
      });
    });

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit) || 0,
    };
  }

  public async listLessonExercises(lessonId: string): Promise<AdminExerciseDto[]> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }
    const lesson = await LessonModel.findById(lessonId)
      .select({ _id: 1, courseId: 1, title: 1, slug: 1 })
      .lean<LessonRaw | null>();
    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const docs = await ExerciseModel.find({ lessonId: new Types.ObjectId(lessonId) })
      .sort({ order: 1, _id: 1 })
      .lean<ExerciseRaw[]>();

    if (docs.length === 0) return [];

    const [course, counts] = await Promise.all([
      CourseModel.findById(lesson.courseId)
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<CourseRaw | null>(),
      ExerciseSubmissionModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { exerciseId: { $in: docs.map((d) => d._id) } } },
        { $group: { _id: '$exerciseId', count: { $sum: 1 } } },
      ]),
    ]);
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    return docs.map((doc) =>
      toAdminExerciseDto(doc, {
        submissionsCount: countMap.get(doc._id.toString()) ?? 0,
        courseTitle: course?.title,
        courseSlug: course?.slug,
        lessonTitle: lesson.title,
        lessonSlug: lesson.slug,
      })
    );
  }

  public async getExerciseById(exerciseId: string): Promise<AdminExerciseDto> {
    if (!Types.ObjectId.isValid(exerciseId)) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }
    const doc = await ExerciseModel.findById(exerciseId).lean<ExerciseRaw | null>();
    if (!doc) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }
    const [course, lesson, submissionsCount] = await Promise.all([
      CourseModel.findById(doc.courseId)
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<CourseRaw | null>(),
      LessonModel.findById(doc.lessonId)
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<LessonRaw | null>(),
      ExerciseSubmissionModel.countDocuments({
        exerciseId: doc._id,
      }),
    ]);
    return toAdminExerciseDto(doc, {
      submissionsCount,
      courseTitle: course?.title,
      courseSlug: course?.slug,
      lessonTitle: lesson?.title,
      lessonSlug: lesson?.slug,
    });
  }

  public async createExercise(
    lessonId: string,
    dto: AdminCreateExerciseDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminExerciseDto> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }
    const lesson = await LessonModel.findById(lessonId)
      .select({ _id: 1, courseId: 1, title: 1 })
      .lean<LessonRaw | null>();
    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const existingCount = await ExerciseModel.countDocuments({ lessonId: lesson._id });
    const normalizedHints = (dto.hints || []).map((h, idx) => ({
      order: h.order || idx + 1,
      title: h.title.trim(),
      content: h.content.trim(),
    }));
    const normalizedChecklist = (dto.checklist || [])
      .map((item) => item.trim())
      .filter(Boolean);

    const created = await ExerciseModel.create({
      courseId: lesson.courseId,
      lessonId: lesson._id,
      order: dto.order > 0 ? dto.order : existingCount + 1,
      isPublished: dto.isPublished,
      title: dto.title,
      summary: dto.summary,
      description: dto.description,
      difficulty: dto.difficulty,
      reviewMode: dto.reviewMode,
      submissionType: dto.submissionType,
      isFreePreview: dto.isFreePreview,
      expectedOutputImage: dto.expectedOutputImage ?? null,
      expectedOutputNote: dto.expectedOutputNote ?? null,
      starterCode: cloneCodeBundle(dto.starterCode),
      hints: normalizedHints,
      checklist: normalizedChecklist,
      solutionCode: cloneCodeBundle(dto.solutionCode),
      solutionExplanation: dto.solutionExplanation ?? null,
      createdBy: actor.objectId,
      updatedBy: actor.objectId,
    });

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'create',
      resourceType: 'exercise',
      resourceId: created._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['title', 'difficulty', 'reviewMode', 'lessonId'],
      changeSummary: `ایجاد تمرین "${created.title}" برای درس "${lesson.title}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return toAdminExerciseDto(created.toObject() as ExerciseRaw, 0);
  }

  public async updateExercise(
    exerciseId: string,
    dto: AdminUpdateExerciseDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminExerciseDto> {
    if (!Types.ObjectId.isValid(exerciseId)) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }
    const existing = await ExerciseModel.findById(exerciseId).lean<ExerciseRaw | null>();
    if (!existing) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }

    const updateSet: Record<string, unknown> = {
      updatedBy: actor.objectId,
    };
    const changedFields: string[] = [];

    const directFields = [
      'title',
      'summary',
      'description',
      'order',
      'isPublished',
      'difficulty',
      'reviewMode',
      'submissionType',
      'isFreePreview',
      'expectedOutputImage',
      'expectedOutputNote',
      'solutionExplanation',
    ] as const;

    for (const field of directFields) {
      if (dto[field] !== undefined) {
        updateSet[field] = dto[field];
        changedFields.push(field);
      }
    }

    if (dto.starterCode !== undefined) {
      updateSet.starterCode = cloneCodeBundle(dto.starterCode);
      changedFields.push('starterCode');
    }
    if (dto.solutionCode !== undefined) {
      updateSet.solutionCode = cloneCodeBundle(dto.solutionCode);
      changedFields.push('solutionCode');
    }
    if (dto.hints !== undefined) {
      updateSet.hints = dto.hints.map((h, idx) => ({
        order: h.order || idx + 1,
        title: h.title.trim(),
        content: h.content.trim(),
      }));
      changedFields.push('hints');
    }
    if (dto.checklist !== undefined) {
      updateSet.checklist = dto.checklist.map((c) => c.trim()).filter(Boolean);
      changedFields.push('checklist');
    }

    if (dto.lessonId && dto.lessonId !== existing.lessonId.toString()) {
      const nextLesson = await LessonModel.findById(dto.lessonId)
        .select({ _id: 1, courseId: 1 })
        .lean<LessonRaw | null>();
      if (!nextLesson) {
        throw new NotFoundError('درس انتخاب‌شده یافت نشد');
      }
      updateSet.lessonId = nextLesson._id;
      updateSet.courseId = nextLesson.courseId;
      changedFields.push('lessonId', 'courseId');
    }

    const updated = await ExerciseModel.findByIdAndUpdate(
      existing._id,
      { $set: updateSet },
      { returnDocument: 'after', runValidators: true }
    ).lean<ExerciseRaw | null>();

    if (!updated) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }

    if (
      dto.lessonId &&
      (updated.lessonId.toString() !== existing.lessonId.toString() ||
        updated.courseId.toString() !== existing.courseId.toString())
    ) {
      await ExerciseSubmissionModel.updateMany(
        { exerciseId: updated._id },
        { $set: { lessonId: updated.lessonId, courseId: updated.courseId } }
      );
    }

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'update',
      resourceType: 'exercise',
      resourceId: updated._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields,
      changeSummary: `ویرایش تمرین "${updated.title}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    const [course, lesson, submissionsCount] = await Promise.all([
      CourseModel.findById(updated.courseId)
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<CourseRaw | null>(),
      LessonModel.findById(updated.lessonId)
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<LessonRaw | null>(),
      ExerciseSubmissionModel.countDocuments({
        exerciseId: updated._id,
      }),
    ]);

    return toAdminExerciseDto(updated, {
      submissionsCount,
      courseTitle: course?.title,
      courseSlug: course?.slug,
      lessonTitle: lesson?.title,
      lessonSlug: lesson?.slug,
    });
  }

  public async reorderLessonExercises(
    lessonId: string,
    dto: AdminReorderExercisesDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminExerciseDto[]> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const existing = await ExerciseModel.find({ lessonId: new Types.ObjectId(lessonId) })
      .select({ _id: 1 })
      .lean();
    const existingSet = new Set(existing.map((e) => e._id.toString()));

    const uniqueIds = Array.from(new Set(dto.orderedExerciseIds));
    if (uniqueIds.length !== dto.orderedExerciseIds.length) {
      throw new BadRequestError('فهرست شناسه‌های تمرین دارای مقدار تکراری است');
    }

    for (const id of uniqueIds) {
      if (!existingSet.has(id)) {
        throw new BadRequestError(`تمرین "${id}" متعلق به این درس نیست`);
      }
    }

    for (let idx = 0; idx < uniqueIds.length; idx++) {
      await ExerciseModel.updateOne(
        { _id: new Types.ObjectId(uniqueIds[idx]), lessonId: new Types.ObjectId(lessonId) },
        { $set: { order: idx + 1, updatedBy: actor.objectId } }
      );
    }

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'update',
      resourceType: 'lesson_exercises_order',
      resourceId: lessonId,
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['order'],
      changeSummary: `تغییر ترتیب ${uniqueIds.length} تمرین درس`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return this.listLessonExercises(lessonId);
  }

  public async deleteExercise(
    exerciseId: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deletedId: string }> {
    if (!Types.ObjectId.isValid(exerciseId)) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }
    const existing = await ExerciseModel.findById(exerciseId).lean<ExerciseRaw | null>();
    if (!existing) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }

    await Promise.all([
      ExerciseSubmissionModel.deleteMany({ exerciseId: existing._id }),
      ExerciseModel.deleteOne({ _id: existing._id }),
    ]);

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'delete',
      resourceType: 'exercise',
      resourceId: existing._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['deleted'],
      changeSummary: `حذف تمرین "${existing.title}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return { deletedId: existing._id.toString() };
  }

  // -------------------------------------------------------------------------
  // 2. Mentor Review Queue & 30-Second Code Review Studio
  // -------------------------------------------------------------------------

  public async getReviewStats(): Promise<AdminExerciseReviewStatsDto> {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      pendingCount,
      needsRevisionCount,
      approvedTodayCount,
      approvedThisMonthCount,
      totalReviewedCount,
    ] = await Promise.all([
      ExerciseSubmissionModel.countDocuments({ status: 'submitted' }),
      ExerciseSubmissionModel.countDocuments({ status: 'needs_revision' }),
      ExerciseSubmissionModel.countDocuments({
        status: 'approved',
        latestReviewedAt: { $gte: startOfToday },
      }),
      ExerciseSubmissionModel.countDocuments({
        status: 'approved',
        latestReviewedAt: { $gte: startOfMonth },
      }),
      ExerciseSubmissionModel.countDocuments({
        status: { $in: ['approved', 'needs_revision'] },
      }),
    ]);

    return {
      pendingCount,
      needsRevisionCount,
      approvedTodayCount,
      approvedThisMonthCount,
      totalReviewedCount,
    };
  }

  public async listReviewQueue(query: AdminExerciseReviewListQuery): Promise<{
    items: AdminExerciseReviewQueueItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};

    if (query.status === 'all') {
      filter.status = { $in: ['submitted', 'needs_revision', 'approved'] };
    } else {
      filter.status = query.status;
    }

    if (query.courseId) {
      filter.courseId = new Types.ObjectId(query.courseId);
    }
    if (query.lessonId) {
      filter.lessonId = new Types.ObjectId(query.lessonId);
    }

    if (query.difficulty && query.difficulty !== 'all') {
      const matchingExercises = await ExerciseModel.find({
        difficulty: query.difficulty,
        ...(query.courseId ? { courseId: new Types.ObjectId(query.courseId) } : {}),
        ...(query.lessonId ? { lessonId: new Types.ObjectId(query.lessonId) } : {}),
      })
        .select({ _id: 1 })
        .lean();

      const matchingIds = matchingExercises.map((e) => e._id);
      if (matchingIds.length === 0) {
        return { items: [], total: 0, page: query.page, limit: query.limit, totalPages: 0 };
      }
      filter.exerciseId = { $in: matchingIds };
    }

    if (query.q && query.q.trim().length > 0) {
      const safeRegex = new RegExp(escapeRegex(query.q.trim()), 'i');
      const matchingUsers = await UserModel.find({
        $or: [
          { firstName: safeRegex },
          { lastName: safeRegex },
          { phoneE164: safeRegex },
        ],
      })
        .select({ _id: 1 })
        .limit(200)
        .lean();

      const userIds = matchingUsers.map((u) => u._id);
      if (userIds.length === 0) {
        return { items: [], total: 0, page: query.page, limit: query.limit, totalPages: 0 };
      }
      filter.userId = { $in: userIds };
    }

    const sortDir = query.order === 'desc' ? -1 : 1;
    const sortSpec: Record<string, 1 | -1> = {
      [query.sort]: sortDir,
      _id: sortDir,
    };

    const skip = (query.page - 1) * query.limit;
    const [total, submissions] = await Promise.all([
      ExerciseSubmissionModel.countDocuments(filter),
      ExerciseSubmissionModel.find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(query.limit)
        .lean<ExerciseSubmissionRaw[]>(),
    ]);

    if (submissions.length === 0) {
      return {
        items: [],
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit) || 0,
      };
    }

    const userIds = Array.from(new Set(submissions.map((s) => s.userId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const courseIds = Array.from(new Set(submissions.map((s) => s.courseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const lessonIds = Array.from(new Set(submissions.map((s) => s.lessonId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const exerciseIds = Array.from(new Set(submissions.map((s) => s.exerciseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [users, courses, lessons, exercises] = await Promise.all([
      UserModel.find({ _id: { $in: userIds } })
        .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1, avatarUrl: 1 })
        .lean(),
      CourseModel.find({ _id: { $in: courseIds } })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean<CourseRaw[]>(),
      LessonModel.find({ _id: { $in: lessonIds } })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean<LessonRaw[]>(),
      ExerciseModel.find({ _id: { $in: exerciseIds } })
        .select({ _id: 1, title: 1, difficulty: 1, reviewMode: 1, submissionType: 1 })
        .lean<ExerciseRaw[]>(),
    ]);

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));
    const lessonMap = new Map(lessons.map((l) => [l._id.toString(), l]));
    const exerciseMap = new Map(exercises.map((e) => [e._id.toString(), e]));

    const items: AdminExerciseReviewQueueItemDto[] = [];
    for (const sub of submissions) {
      const student = userMap.get(sub.userId.toString());
      const course = courseMap.get(sub.courseId.toString());
      const lesson = lessonMap.get(sub.lessonId.toString());
      const exercise = exerciseMap.get(sub.exerciseId.toString());
      if (!student || !course || !lesson || !exercise) continue;

      let latestScore: number | null = null;
      let latestRating: number | null = null;
      for (let i = (sub.revisions || []).length - 1; i >= 0; i--) {
        const rev = sub.revisions[i];
        if (rev?.review) {
          latestScore = typeof rev.review.score === 'number' ? rev.review.score : null;
          latestRating = typeof rev.review.rating === 'number' ? rev.review.rating : null;
          break;
        }
      }

      items.push({
        submissionId: sub._id.toString(),
        status: sub.status,
        currentRevision: sub.currentRevision ?? 0,
        latestSubmittedAt: sub.latestSubmittedAt
          ? new Date(sub.latestSubmittedAt).toISOString()
          : null,
        latestReviewedAt: sub.latestReviewedAt
          ? new Date(sub.latestReviewedAt).toISOString()
          : null,
        latestScore,
        latestRating,
        student: {
          id: student._id.toString(),
          firstName: student.firstName ?? null,
          lastName: student.lastName ?? null,
          maskedPhone: maskPhoneNumber(student.phoneE164 || ''),
          avatarUrl: student.avatarUrl ?? null,
        },
        course: {
          id: course._id.toString(),
          slug: course.slug,
          title: course.title,
        },
        lesson: {
          id: lesson._id.toString(),
          slug: lesson.slug,
          title: lesson.title,
        },
        exercise: {
          id: exercise._id.toString(),
          title: exercise.title,
          difficulty: exercise.difficulty,
          reviewMode: exercise.reviewMode,
          submissionType: exercise.submissionType,
        },
      });
    }

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit) || 0,
    };
  }

  public async getReviewDetail(submissionId: string): Promise<AdminExerciseReviewDetailDto> {
    if (!Types.ObjectId.isValid(submissionId)) {
      throw new NotFoundError('ارسال تمرین مورد نظر یافت نشد');
    }

    const sub = await ExerciseSubmissionModel.findById(
      submissionId
    ).lean<ExerciseSubmissionRaw | null>();
    if (!sub) {
      throw new NotFoundError('ارسال تمرین مورد نظر یافت نشد');
    }

    const [student, course, lesson, exercise, nextPending] = await Promise.all([
      UserModel.findById(sub.userId)
        .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1, avatarUrl: 1 })
        .lean(),
      CourseModel.findById(sub.courseId).select({ _id: 1, slug: 1, title: 1 }).lean<CourseRaw | null>(),
      LessonModel.findById(sub.lessonId).select({ _id: 1, slug: 1, title: 1 }).lean<LessonRaw | null>(),
      ExerciseModel.findById(sub.exerciseId).lean<ExerciseRaw | null>(),
      ExerciseSubmissionModel.findOne({
        status: 'submitted',
        _id: { $ne: sub._id },
      })
        .sort({ latestSubmittedAt: 1, _id: 1 })
        .select({ _id: 1 })
        .lean(),
    ]);

    if (!student || !course || !lesson || !exercise) {
      throw new NotFoundError('اطلاعات مرتبط با این تمرین یافت نشد');
    }

    const revisions = await mapRevisionsForAdmin(sub.revisions || []);

    return {
      submissionId: sub._id.toString(),
      status: sub.status,
      currentRevision: sub.currentRevision ?? 0,
      latestSubmittedAt: sub.latestSubmittedAt
        ? new Date(sub.latestSubmittedAt).toISOString()
        : null,
      latestReviewedAt: sub.latestReviewedAt
        ? new Date(sub.latestReviewedAt).toISOString()
        : null,
      draftCode: cloneCodeBundle(sub.draftCode),
      draftLink: sub.draftLink ?? null,
      draftNote: sub.draftNote ?? null,
      revisions,
      student: {
        id: student._id.toString(),
        firstName: student.firstName ?? null,
        lastName: student.lastName ?? null,
        maskedPhone: maskPhoneNumber(student.phoneE164 || ''),
        avatarUrl: student.avatarUrl ?? null,
      },
      course: {
        id: course._id.toString(),
        slug: course.slug,
        title: course.title,
      },
      lesson: {
        id: lesson._id.toString(),
        slug: lesson.slug,
        title: lesson.title,
      },
      exercise: toAdminExerciseDto(exercise),
      nextPendingSubmissionId: nextPending ? nextPending._id.toString() : null,
    };
  }

  public async submitReview(
    submissionId: string,
    dto: AdminSubmitExerciseReviewDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminExerciseReviewDetailDto> {
    if (!Types.ObjectId.isValid(submissionId)) {
      throw new NotFoundError('ارسال تمرین مورد نظر یافت نشد');
    }

    const sub = await ExerciseSubmissionModel.findById(submissionId);
    if (!sub) {
      throw new NotFoundError('ارسال تمرین مورد نظر یافت نشد');
    }

    if (!Array.isArray(sub.revisions) || sub.revisions.length === 0) {
      throw new BadRequestError('دانشجو هنوز هیچ نسخه‌ای برای این تمرین ارسال نکرده است');
    }

    const now = new Date();
    const lastIdx = sub.revisions.length - 1;
    sub.revisions[lastIdx].review = {
      reviewerId: actor.objectId,
      reviewedAt: now,
      verdict: dto.verdict,
      score: dto.score ?? null,
      rating: dto.rating ?? null,
      feedback: dto.feedback.trim(),
      suggestedCode:
        typeof dto.suggestedCode === 'string' && dto.suggestedCode.trim().length > 0
          ? dto.suggestedCode
          : null,
      quickTags: Array.isArray(dto.quickTags) ? dto.quickTags : [],
    };
    sub.status = dto.verdict;
    sub.latestReviewedAt = now;
    sub.hasUnreadFeedback = true;
    sub.markModified('revisions');

    await sub.save();

    const exerciseMeta = await ExerciseModel.findById(sub.exerciseId)
      .select({ title: 1 })
      .lean<{ title?: string } | null>();
    const exerciseTitle = exerciseMeta?.title || 'تمرین';
    const feedbackPreview = dto.feedback.trim().slice(0, 120);
    const isApproved = dto.verdict === 'approved';
    await notificationService.createForUser({
      userId: sub.userId,
      type: 'exercise_review',
      title: isApproved
        ? `تمرین «${exerciseTitle}» تایید شد`
        : `بازخورد جدید برای تمرین «${exerciseTitle}»`,
      message: isApproved
        ? feedbackPreview
          ? `منتور تکا پاسخ شما را تایید کرد. نظر منتور: ${feedbackPreview}${dto.feedback.trim().length > 120 ? '…' : ''}`
          : 'منتور تکا پاسخ تمرین شما را بررسی و تایید نهایی کرد.'
        : feedbackPreview
          ? `تمرین شما نیاز به اصلاح دارد. بازخورد منتور: ${feedbackPreview}${dto.feedback.trim().length > 120 ? '…' : ''}`
          : 'تمرین شما توسط منتور بررسی شد و نیاز به اصلاح دارد.',
      actionUrl: `/exercises/${sub.exerciseId.toString()}`,
      actionLabel: 'مشاهده بازخورد',
      metadata: {
        exerciseId: sub.exerciseId,
        courseId: sub.courseId,
      },
    });

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'update',
      resourceType: 'exercise_submission_review',
      resourceId: sub._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['status', 'revisions.review', 'latestReviewedAt', 'hasUnreadFeedback'],
      changeSummary: `ثبت بازبینی تمرین (${dto.verdict === 'approved' ? 'تایید نهایی' : 'نیازمند اصلاح'}) برای نسخه ${sub.revisions[lastIdx].revisionNumber}`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return this.getReviewDetail(submissionId);
  }
}

export const adminExercisesService = new AdminExercisesService();
