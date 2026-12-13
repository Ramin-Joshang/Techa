import { Types } from 'mongoose';
import {
  AdminBulkImportQuestionItemSchema,
  AdminBulkImportValidationErrorItem,
  AdminCreateExamDto,
  AdminCreateExamQuestionDto,
  AdminCreateExamQuestionDtoSchema,
  AdminExamAnalyticsDto,
  AdminExamAnalyticsQuery,
  AdminExamAttemptRowDto,
  AdminExamDto,
  AdminExamHardestQuestionDto,
  AdminExamListQuery,
  AdminExamOverrideDto,
  AdminExamQuestionDto,
  AdminGrantExtraAttemptDto,
  AdminUpdateExamDto,
  AdminUpdateExamQuestionDto,
} from '@techa/shared';
import { ExamModel, ExamRaw } from '../../models/exam.model';
import { ExamQuestionModel, ExamQuestionRaw } from '../../models/exam-question.model';
import { ExamAttemptModel, ExamAttemptRaw } from '../../models/exam-attempt.model';
import {
  ExamAttemptOverrideModel,
  ExamAttemptOverrideRaw,
} from '../../models/exam-attempt-override.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { ChapterModel, ChapterRaw } from '../../models/chapter.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { UserModel } from '../../models/user.model';
import { BadRequestError, NotFoundError, ValidationError } from '../../core/errors/app-error';
import { maskPhoneNumber } from '../auth/auth.security';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';
import { evaluateQuestionAnswer, roundTwoDecimals } from './exam-engine';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function recordExamAudit(params: {
  actor: AuthenticatedAdminActor;
  action: 'create' | 'update' | 'delete';
  resourceType: string;
  resourceId: string;
  changedFields: string[];
  changeSummary: string;
  ctx: RequestAuditContext;
}): Promise<void> {
  await adminAuditService.record({
    actorUserId: params.actor.userId,
    actorRole: params.actor.primaryRole,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    requestId: params.ctx.requestId,
    changedFields: params.changedFields,
    changeSummary: params.changeSummary,
    ipHash: params.ctx.ipHash,
    userAgent: params.ctx.userAgent,
  });
}

function toSafeIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

interface AdminExamEnrichment {
  courseTitle?: string;
  courseSlug?: string;
  chapterTitle?: string | null;
  questionsCount?: number;
  activeQuestionsCount?: number;
  attemptsCount?: number;
  participantsCount?: number;
}

function toAdminExamDto(doc: ExamRaw, meta: AdminExamEnrichment = {}): AdminExamDto {
  return {
    id: doc._id.toString(),
    courseId: doc.courseId.toString(),
    ...(meta.courseTitle !== undefined ? { courseTitle: meta.courseTitle } : {}),
    ...(meta.courseSlug !== undefined ? { courseSlug: meta.courseSlug } : {}),
    chapterId: doc.chapterId ? doc.chapterId.toString() : null,
    ...(meta.chapterTitle !== undefined ? { chapterTitle: meta.chapterTitle } : {}),
    examType: doc.examType,
    title: doc.title,
    description: doc.description || '',
    instructions: doc.instructions || '',
    order: doc.order ?? 0,
    isPublished: Boolean(doc.isPublished),
    durationMinutes: doc.durationMinutes,
    passingScorePercent: doc.passingScorePercent,
    maxAttempts: doc.maxAttempts,
    cooldownHours: doc.cooldownHours,
    drawCount: doc.drawCount ?? null,
    shuffleQuestions: Boolean(doc.shuffleQuestions),
    shuffleOptions: Boolean(doc.shuffleOptions),
    minCourseProgressPercent: doc.minCourseProgressPercent ?? 0,
    negativeMarkingRatio: doc.negativeMarkingRatio ?? 0,
    reviewPolicy: doc.reviewPolicy || 'always',
    questionsCount: meta.questionsCount ?? 0,
    activeQuestionsCount: meta.activeQuestionsCount ?? 0,
    attemptsCount: meta.attemptsCount ?? 0,
    participantsCount: meta.participantsCount ?? 0,
    createdAt: toSafeIso(doc.createdAt),
    updatedAt: toSafeIso(doc.updatedAt),
  };
}

function toAdminQuestionDto(
  doc: ExamQuestionRaw,
  lessonMeta?: { title: string; slug: string } | null
): AdminExamQuestionDto {
  return {
    id: doc._id.toString(),
    examId: doc.examId.toString(),
    courseId: doc.courseId.toString(),
    lessonId: doc.lessonId ? doc.lessonId.toString() : null,
    lessonTitle: lessonMeta?.title ?? null,
    lessonSlug: lessonMeta?.slug ?? null,
    order: doc.order ?? 0,
    isActive: Boolean(doc.isActive),
    type: doc.type,
    prompt: doc.prompt,
    codeSnippet: doc.codeSnippet
      ? { language: doc.codeSnippet.language, code: doc.codeSnippet.code }
      : null,
    options: (doc.options || []).map((o) => ({ id: o.id, text: o.text })),
    correctOptionIds: Array.isArray(doc.correctOptionIds) ? [...doc.correctOptionIds] : [],
    points: doc.points ?? 1,
    explanation: doc.explanation ?? null,
    difficulty: doc.difficulty ?? null,
    createdAt: toSafeIso(doc.createdAt),
    updatedAt: toSafeIso(doc.updatedAt),
  };
}

export class AdminExamsService {
  /**
   * GET /api/admin/exams
   * Paginated list of exams with filters + batched question & attempt stats (zero N+1).
   */
  public async listExams(query: AdminExamListQuery): Promise<{
    items: AdminExamDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (query.courseId) {
      filter.courseId = new Types.ObjectId(query.courseId);
    }
    if (query.chapterId) {
      filter.chapterId = new Types.ObjectId(query.chapterId);
    }
    if (query.examType) {
      filter.examType = query.examType;
    }
    if (typeof query.isPublished === 'boolean') {
      filter.isPublished = query.isPublished;
    }
    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ title: regex }, { description: regex }];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [exams, total] = await Promise.all([
      ExamModel.find(filter)
        .sort({ createdAt: -1, order: 1 })
        .skip(skip)
        .limit(limit)
        .lean<ExamRaw[]>(),
      ExamModel.countDocuments(filter),
    ]);

    if (exams.length === 0) {
      return { items: [], total, page, limit, totalPages: Math.ceil(total / limit) || 0 };
    }

    const examIds = exams.map((e) => e._id);
    const courseIds = Array.from(new Set(exams.map((e) => e.courseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const chapterIds = Array.from(
      new Set(exams.map((e) => e.chapterId?.toString()).filter((id): id is string => Boolean(id)))
    ).map((id) => new Types.ObjectId(id));

    const [courses, chapters, questionAgg, attemptAgg] = await Promise.all([
      CourseModel.find({ _id: { $in: courseIds } })
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<Array<Pick<CourseRaw, '_id' | 'title' | 'slug'>>>(),
      chapterIds.length > 0
        ? ChapterModel.find({ _id: { $in: chapterIds } })
            .select({ _id: 1, title: 1 })
            .lean<Array<Pick<ChapterRaw, '_id' | 'title'>>>()
        : Promise.resolve([]),
      ExamQuestionModel.aggregate<{ _id: Types.ObjectId; total: number; active: number }>([
        { $match: { examId: { $in: examIds } } },
        {
          $group: {
            _id: '$examId',
            total: { $sum: 1 },
            active: { $sum: { $cond: ['$isActive', 1, 0] } },
          },
        },
      ]),
      ExamAttemptModel.aggregate<{
        _id: Types.ObjectId;
        attemptsCount: number;
        uniqueUsers: Types.ObjectId[];
      }>([
        { $match: { examId: { $in: examIds }, status: { $in: ['submitted', 'timed_out'] } } },
        {
          $group: {
            _id: '$examId',
            attemptsCount: { $sum: 1 },
            uniqueUsers: { $addToSet: '$userId' },
          },
        },
      ]),
    ]);

    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));
    const chapterMap = new Map(chapters.map((ch) => [ch._id.toString(), ch.title]));
    const qMap = new Map(questionAgg.map((r) => [r._id.toString(), r]));
    const aMap = new Map(attemptAgg.map((r) => [r._id.toString(), r]));

    const items = exams.map((exam) => {
      const idStr = exam._id.toString();
      const course = courseMap.get(exam.courseId.toString());
      const qStats = qMap.get(idStr);
      const aStats = aMap.get(idStr);

      return toAdminExamDto(exam, {
        courseTitle: course?.title,
        courseSlug: course?.slug,
        chapterTitle: exam.chapterId ? chapterMap.get(exam.chapterId.toString()) ?? null : null,
        questionsCount: qStats?.total ?? 0,
        activeQuestionsCount: qStats?.active ?? 0,
        attemptsCount: aStats?.attemptsCount ?? 0,
        participantsCount: aStats?.uniqueUsers?.length ?? 0,
      });
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 0,
    };
  }

  /**
   * GET /api/admin/exams/:examId
   */
  public async getExam(examId: string): Promise<AdminExamDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const exam = await ExamModel.findById(examId).lean<ExamRaw | null>();
    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const [course, chapter, totalQuestions, activeQuestions, attemptStats] = await Promise.all([
      CourseModel.findById(exam.courseId)
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<Pick<CourseRaw, '_id' | 'title' | 'slug'> | null>(),
      exam.chapterId
        ? ChapterModel.findById(exam.chapterId)
            .select({ _id: 1, title: 1 })
            .lean<Pick<ChapterRaw, '_id' | 'title'> | null>()
        : Promise.resolve(null),
      ExamQuestionModel.countDocuments({ examId: exam._id }),
      ExamQuestionModel.countDocuments({ examId: exam._id, isActive: true }),
      ExamAttemptModel.aggregate<{ attemptsCount: number; uniqueUsers: Types.ObjectId[] }>([
        { $match: { examId: exam._id, status: { $in: ['submitted', 'timed_out'] } } },
        {
          $group: {
            _id: null,
            attemptsCount: { $sum: 1 },
            uniqueUsers: { $addToSet: '$userId' },
          },
        },
      ]),
    ]);

    return toAdminExamDto(exam, {
      courseTitle: course?.title,
      courseSlug: course?.slug,
      chapterTitle: chapter?.title ?? null,
      questionsCount: totalQuestions,
      activeQuestionsCount: activeQuestions,
      attemptsCount: attemptStats[0]?.attemptsCount ?? 0,
      participantsCount: attemptStats[0]?.uniqueUsers?.length ?? 0,
    });
  }

  /**
   * POST /api/admin/exams
   */
  public async createExam(
    dto: AdminCreateExamDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<AdminExamDto> {
    const course = await CourseModel.findById(dto.courseId)
      .select({ _id: 1, title: 1, slug: 1 })
      .lean<Pick<CourseRaw, '_id' | 'title' | 'slug'> | null>();
    if (!course) {
      throw new NotFoundError('دوره انتخاب‌شده یافت نشد');
    }

    let chapterDoc: Pick<ChapterRaw, '_id' | 'title' | 'courseId'> | null = null;
    if (dto.examType === 'chapter') {
      if (!dto.chapterId) {
        throw new BadRequestError('برای آزمون فصلی انتخاب فصل الزامی است');
      }
      chapterDoc = await ChapterModel.findOne({
        _id: new Types.ObjectId(dto.chapterId),
        courseId: course._id,
      })
        .select({ _id: 1, title: 1, courseId: 1 })
        .lean<Pick<ChapterRaw, '_id' | 'title' | 'courseId'> | null>();
      if (!chapterDoc) {
        throw new BadRequestError('فصل انتخاب‌شده متعلق به این دوره نیست');
      }
    }

    const createdDoc = await ExamModel.create({
      courseId: course._id,
      chapterId: dto.examType === 'chapter' && chapterDoc ? chapterDoc._id : null,
      examType: dto.examType,
      title: dto.title,
      description: dto.description || '',
      instructions: dto.instructions || '',
      order: dto.order ?? 0,
      isPublished: Boolean(dto.isPublished),
      durationMinutes: dto.durationMinutes,
      passingScorePercent: dto.passingScorePercent,
      maxAttempts: dto.maxAttempts,
      cooldownHours: dto.cooldownHours,
      drawCount: dto.drawCount ?? null,
      shuffleQuestions: dto.shuffleQuestions ?? true,
      shuffleOptions: dto.shuffleOptions ?? true,
      minCourseProgressPercent: dto.minCourseProgressPercent ?? 0,
      negativeMarkingRatio: dto.negativeMarkingRatio ?? 0,
      reviewPolicy: dto.reviewPolicy || 'always',
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    });

    await recordExamAudit({
      actor,
      action: 'create',
      resourceType: 'exam',
      resourceId: createdDoc._id.toString(),
      changedFields: ['title', 'courseId', 'examType', 'isPublished'],
      changeSummary: `ایجاد آزمون «${dto.title}» برای دوره ${course.title}`,
      ctx: auditCtx,
    });

    return toAdminExamDto(createdDoc.toObject() as ExamRaw, {
      courseTitle: course.title,
      courseSlug: course.slug,
      chapterTitle: chapterDoc?.title ?? null,
    });
  }

  /**
   * PATCH /api/admin/exams/:examId
   */
  public async updateExam(
    examId: string,
    dto: AdminUpdateExamDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<AdminExamDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const existing = await ExamModel.findById(examId);
    if (!existing) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const nextCourseId = dto.courseId ? new Types.ObjectId(dto.courseId) : existing.courseId;
    const course = await CourseModel.findById(nextCourseId)
      .select({ _id: 1, title: 1, slug: 1 })
      .lean<Pick<CourseRaw, '_id' | 'title' | 'slug'> | null>();
    if (!course) {
      throw new NotFoundError('دوره انتخاب‌شده یافت نشد');
    }

    const nextExamType = dto.examType ?? existing.examType;
    let nextChapterId: Types.ObjectId | null =
      dto.chapterId !== undefined
        ? dto.chapterId
          ? new Types.ObjectId(dto.chapterId)
          : null
        : existing.chapterId ?? null;

    if (nextExamType === 'final') {
      nextChapterId = null;
    } else {
      if (!nextChapterId) {
        throw new BadRequestError('برای آزمون فصلی انتخاب فصل الزامی است');
      }
      const chapterValid = await ChapterModel.exists({
        _id: nextChapterId,
        courseId: nextCourseId,
      });
      if (!chapterValid) {
        throw new BadRequestError('فصل انتخاب‌شده متعلق به این دوره نیست');
      }
    }

    const changedFields: string[] = [];
    const assignField = <K extends keyof ExamRaw>(field: K, value: ExamRaw[K]) => {
      if (String(existing[field]) !== String(value)) {
        changedFields.push(String(field));
      }
      (existing as any)[field] = value;
    };

    const courseChanged = existing.courseId.toString() !== nextCourseId.toString();
    assignField('courseId', nextCourseId);
    assignField('chapterId', nextChapterId);
    assignField('examType', nextExamType);
    if (dto.title !== undefined) assignField('title', dto.title);
    if (dto.description !== undefined) assignField('description', dto.description);
    if (dto.instructions !== undefined) assignField('instructions', dto.instructions);
    if (dto.order !== undefined) assignField('order', dto.order);
    if (dto.isPublished !== undefined) assignField('isPublished', dto.isPublished);
    if (dto.durationMinutes !== undefined) assignField('durationMinutes', dto.durationMinutes);
    if (dto.passingScorePercent !== undefined)
      assignField('passingScorePercent', dto.passingScorePercent);
    if (dto.maxAttempts !== undefined) assignField('maxAttempts', dto.maxAttempts);
    if (dto.cooldownHours !== undefined) assignField('cooldownHours', dto.cooldownHours);
    if (dto.drawCount !== undefined) assignField('drawCount', dto.drawCount ?? null);
    if (dto.shuffleQuestions !== undefined) assignField('shuffleQuestions', dto.shuffleQuestions);
    if (dto.shuffleOptions !== undefined) assignField('shuffleOptions', dto.shuffleOptions);
    if (dto.minCourseProgressPercent !== undefined)
      assignField('minCourseProgressPercent', dto.minCourseProgressPercent);
    if (dto.negativeMarkingRatio !== undefined)
      assignField('negativeMarkingRatio', dto.negativeMarkingRatio);
    if (dto.reviewPolicy !== undefined) assignField('reviewPolicy', dto.reviewPolicy);

    existing.updatedBy = new Types.ObjectId(actor.userId);
    await existing.save();

    // Keep questions synced if courseId changed (clear stale cross-course lessonId links)
    if (courseChanged) {
      await ExamQuestionModel.updateMany(
        { examId: existing._id },
        { $set: { courseId: nextCourseId, lessonId: null } }
      );
    }

    await recordExamAudit({
      actor,
      action: 'update',
      resourceType: 'exam',
      resourceId: existing._id.toString(),
      changedFields: changedFields.slice(0, 40),
      changeSummary: `ویرایش آزمون «${existing.title}»`,
      ctx: auditCtx,
    });

    return this.getExam(existing._id.toString());
  }

  /**
   * DELETE /api/admin/exams/:examId
   */
  public async deleteExam(
    examId: string,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<{ deletedExamId: string }> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const existing = await ExamModel.findById(examId).lean<ExamRaw | null>();
    if (!existing) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    await Promise.all([
      ExamModel.deleteOne({ _id: existing._id }),
      ExamQuestionModel.deleteMany({ examId: existing._id }),
      ExamAttemptModel.deleteMany({ examId: existing._id }),
      ExamAttemptOverrideModel.deleteMany({ examId: existing._id }),
    ]);

    await recordExamAudit({
      actor,
      action: 'delete',
      resourceType: 'exam',
      resourceId: existing._id.toString(),
      changedFields: ['deleted'],
      changeSummary: `حذف آزمون «${existing.title}» همراه با سوالات و تاریخچه تلاش‌ها`,
      ctx: auditCtx,
    });

    return { deletedExamId: existing._id.toString() };
  }

  // -------------------------------------------------------------------------
  // Question Bank CRUD + Bulk JSON Import
  // -------------------------------------------------------------------------

  /**
   * GET /api/admin/exams/:examId/questions
   */
  public async listQuestions(examId: string): Promise<{
    exam: AdminExamDto;
    questions: AdminExamQuestionDto[];
    courseLessons: Array<{ id: string; title: string; slug: string; chapterId: string }>;
  }> {
    const exam = await this.getExam(examId);
    const examObjectId = new Types.ObjectId(examId);
    const courseObjectId = new Types.ObjectId(exam.courseId);

    const [questions, lessons] = await Promise.all([
      ExamQuestionModel.find({ examId: examObjectId })
        .sort({ order: 1, createdAt: 1 })
        .lean<ExamQuestionRaw[]>(),
      LessonModel.find({ courseId: courseObjectId })
        .sort({ order: 1, createdAt: 1 })
        .select({ _id: 1, title: 1, slug: 1, chapterId: 1 })
        .lean<Array<Pick<LessonRaw, '_id' | 'title' | 'slug' | 'chapterId'>>>(),
    ]);

    const lessonMap = new Map(
      lessons.map((l) => [l._id.toString(), { title: l.title, slug: l.slug }])
    );

    return {
      exam,
      questions: questions.map((q) =>
        toAdminQuestionDto(q, q.lessonId ? lessonMap.get(q.lessonId.toString()) || null : null)
      ),
      courseLessons: lessons.map((l) => ({
        id: l._id.toString(),
        title: l.title,
        slug: l.slug,
        chapterId: l.chapterId.toString(),
      })),
    };
  }

  /**
   * POST /api/admin/exams/:examId/questions
   */
  public async createQuestion(
    examId: string,
    dto: AdminCreateExamQuestionDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<AdminExamQuestionDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const exam = await ExamModel.findById(examId).lean<ExamRaw | null>();
    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    let lessonMeta: { title: string; slug: string } | null = null;
    let lessonObjectId: Types.ObjectId | null = null;
    if (dto.lessonId) {
      const lesson = await LessonModel.findOne({
        _id: new Types.ObjectId(dto.lessonId),
        courseId: exam.courseId,
      })
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<Pick<LessonRaw, '_id' | 'title' | 'slug'> | null>();

      if (!lesson) {
        throw new BadRequestError('درس انتخاب‌شده متعلق به دوره این آزمون نیست');
      }
      lessonObjectId = lesson._id;
      lessonMeta = { title: lesson.title, slug: lesson.slug };
    }

    let order = dto.order ?? 0;
    if (order === 0) {
      const last = await ExamQuestionModel.findOne({ examId: exam._id })
        .sort({ order: -1 })
        .select({ order: 1 })
        .lean();
      order = (last?.order ?? 0) + 1;
    }

    const createdDoc = await ExamQuestionModel.create({
      examId: exam._id,
      courseId: exam.courseId,
      lessonId: lessonObjectId,
      order,
      isActive: dto.isActive ?? true,
      type: dto.type,
      prompt: dto.prompt,
      codeSnippet: dto.codeSnippet ?? null,
      options: dto.options,
      correctOptionIds: dto.correctOptionIds,
      points: dto.points ?? 1,
      explanation: dto.explanation ?? null,
      difficulty: dto.difficulty ?? null,
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    });

    await recordExamAudit({
      actor,
      action: 'create',
      resourceType: 'exam_question',
      resourceId: createdDoc._id.toString(),
      changedFields: ['type', 'prompt', 'points', 'lessonId'],
      changeSummary: `افزودن سوال جدید به آزمون «${exam.title}»`,
      ctx: auditCtx,
    });

    return toAdminQuestionDto(createdDoc.toObject() as ExamQuestionRaw, lessonMeta);
  }

  /**
   * PATCH /api/admin/exam-questions/:questionId
   */
  public async updateQuestion(
    questionId: string,
    dto: AdminUpdateExamQuestionDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<AdminExamQuestionDto> {
    if (!Types.ObjectId.isValid(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد');
    }

    const existing = await ExamQuestionModel.findById(questionId);
    if (!existing) {
      throw new NotFoundError('سوال مورد نظر یافت نشد');
    }

    // Re-validate merged question integrity so partial updates cannot corrupt options/correctOptionIds
    const mergedForValidation = {
      lessonId:
        dto.lessonId !== undefined
          ? dto.lessonId
          : existing.lessonId
            ? existing.lessonId.toString()
            : null,
      order: dto.order ?? existing.order,
      isActive: dto.isActive ?? existing.isActive,
      type: dto.type ?? existing.type,
      prompt: dto.prompt ?? existing.prompt,
      codeSnippet: dto.codeSnippet !== undefined ? dto.codeSnippet : existing.codeSnippet ?? null,
      options: dto.options ?? existing.options.map((o) => ({ id: o.id, text: o.text })),
      correctOptionIds: dto.correctOptionIds ?? existing.correctOptionIds,
      points: dto.points ?? existing.points,
      explanation: dto.explanation !== undefined ? dto.explanation : existing.explanation ?? null,
      difficulty: dto.difficulty !== undefined ? dto.difficulty : existing.difficulty ?? null,
    };

    const validated = AdminCreateExamQuestionDtoSchema.safeParse(mergedForValidation);
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      throw new ValidationError(
        firstIssue?.message || 'اطلاعات سوال پس از ویرایش معتبر نیست',
        validated.error.issues
      );
    }

    let lessonMeta: { title: string; slug: string } | null = null;
    let nextLessonId: Types.ObjectId | null = null;
    if (validated.data.lessonId) {
      const lesson = await LessonModel.findOne({
        _id: new Types.ObjectId(validated.data.lessonId),
        courseId: existing.courseId,
      })
        .select({ _id: 1, title: 1, slug: 1 })
        .lean<Pick<LessonRaw, '_id' | 'title' | 'slug'> | null>();
      if (!lesson) {
        throw new BadRequestError('درس انتخاب‌شده متعلق به دوره این آزمون نیست');
      }
      nextLessonId = lesson._id;
      lessonMeta = { title: lesson.title, slug: lesson.slug };
    }

    existing.lessonId = nextLessonId;
    existing.order = validated.data.order;
    existing.isActive = validated.data.isActive;
    existing.type = validated.data.type;
    existing.prompt = validated.data.prompt;
    existing.codeSnippet = validated.data.codeSnippet ?? null;
    existing.options = validated.data.options;
    existing.correctOptionIds = validated.data.correctOptionIds;
    existing.points = validated.data.points;
    existing.explanation = validated.data.explanation ?? null;
    existing.difficulty = validated.data.difficulty ?? null;
    existing.updatedBy = new Types.ObjectId(actor.userId);

    await existing.save();

    await recordExamAudit({
      actor,
      action: 'update',
      resourceType: 'exam_question',
      resourceId: existing._id.toString(),
      changedFields: Object.keys(dto),
      changeSummary: `ویرایش سوال آزمون (${existing._id.toString()})`,
      ctx: auditCtx,
    });

    return toAdminQuestionDto(existing.toObject() as ExamQuestionRaw, lessonMeta);
  }

  /**
   * DELETE /api/admin/exam-questions/:questionId
   */
  public async deleteQuestion(
    questionId: string,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<{ deletedQuestionId: string }> {
    if (!Types.ObjectId.isValid(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد');
    }

    const existing = await ExamQuestionModel.findByIdAndDelete(questionId).lean<ExamQuestionRaw | null>();
    if (!existing) {
      throw new NotFoundError('سوال مورد نظر یافت نشد');
    }

    await recordExamAudit({
      actor,
      action: 'delete',
      resourceType: 'exam_question',
      resourceId: existing._id.toString(),
      changedFields: ['deleted'],
      changeSummary: `حذف سوال از بانک سوالات آزمون ${existing.examId.toString()}`,
      ctx: auditCtx,
    });

    return { deletedQuestionId: existing._id.toString() };
  }

  /**
   * POST /api/admin/exams/:examId/questions/bulk-import
   * Strictly validates every item with Zod and maps optional `lessonSlug` or `lessonId` to course lessons.
   * Returns 422 with 1-based row validation errors on any invalid item (atomic all-or-nothing insert).
   */
  public async bulkImportQuestions(
    examId: string,
    rawQuestions: unknown[],
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<{ importedCount: number }> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const exam = await ExamModel.findById(examId).lean<ExamRaw | null>();
    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const [courseLessons, lastQuestion] = await Promise.all([
      LessonModel.find({ courseId: exam.courseId })
        .select({ _id: 1, slug: 1 })
        .lean<Array<Pick<LessonRaw, '_id' | 'slug'>>>(),
      ExamQuestionModel.findOne({ examId: exam._id })
        .sort({ order: -1 })
        .select({ order: 1 })
        .lean(),
    ]);

    const lessonIdSet = new Set(courseLessons.map((l) => l._id.toString()));
    const lessonBySlug = new Map(courseLessons.map((l) => [l.slug.toLowerCase(), l._id]));

    const errors: AdminBulkImportValidationErrorItem[] = [];
    const preparedDocs: Array<Record<string, unknown>> = [];
    let nextOrder = (lastQuestion?.order ?? 0) + 1;
    const actorObjectId = new Types.ObjectId(actor.userId);

    for (let index = 0; index < rawQuestions.length; index++) {
      const rowNum = index + 1;
      const parsed = AdminBulkImportQuestionItemSchema.safeParse(rawQuestions[index]);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push({
            row: rowNum,
            field: issue.path.join('.') || 'question',
            message: issue.message,
          });
        }
        continue;
      }

      const item = parsed.data;
      let resolvedLessonId: Types.ObjectId | null = null;

      if (item.lessonId) {
        if (!lessonIdSet.has(item.lessonId)) {
          errors.push({
            row: rowNum,
            field: 'lessonId',
            message: `شناسه درس «${item.lessonId}» در دوره این آزمون یافت نشد`,
          });
          continue;
        }
        resolvedLessonId = new Types.ObjectId(item.lessonId);
      } else if (item.lessonSlug) {
        const matched = lessonBySlug.get(item.lessonSlug.toLowerCase());
        if (!matched) {
          errors.push({
            row: rowNum,
            field: 'lessonSlug',
            message: `درسی با اسلاگ «${item.lessonSlug}» در دوره این آزمون یافت نشد`,
          });
          continue;
        }
        resolvedLessonId = matched;
      }

      const explicitOrder = typeof item.order === 'number' && item.order > 0 ? item.order : nextOrder++;

      preparedDocs.push({
        examId: exam._id,
        courseId: exam.courseId,
        lessonId: resolvedLessonId,
        order: explicitOrder,
        isActive: item.isActive ?? true,
        type: item.type,
        prompt: item.prompt,
        codeSnippet: item.codeSnippet ?? null,
        options: item.options,
        correctOptionIds: item.correctOptionIds,
        points: item.points ?? 1,
        explanation: item.explanation ?? null,
        difficulty: item.difficulty ?? null,
        createdBy: actorObjectId,
        updatedBy: actorObjectId,
      });
    }

    if (errors.length > 0) {
      throw new ValidationError(
        `ورود گروهی به دلیل ${errors.length} خطای اعتبارسنجی متوقف شد. لطفاً موارد مشخص‌شده را اصلاح کنید.`,
        { errors }
      );
    }

    await ExamQuestionModel.insertMany(preparedDocs, { ordered: true });

    await recordExamAudit({
      actor,
      action: 'create',
      resourceType: 'exam_question',
      resourceId: exam._id.toString(),
      changedFields: ['bulk_import'],
      changeSummary: `ورود گروهی ${preparedDocs.length} سوال برای آزمون «${exam.title}»`,
      ctx: auditCtx,
    });

    return { importedCount: preparedDocs.length };
  }

  // -------------------------------------------------------------------------
  // Exam Analytics, Hardest Questions & Grant Extra Attempt Override
  // -------------------------------------------------------------------------

  /**
   * GET /api/admin/exams/:examId/analytics
   */
  public async getExamAnalytics(
    examId: string,
    query: AdminExamAnalyticsQuery
  ): Promise<AdminExamAnalyticsDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const exam = await ExamModel.findById(examId).lean<ExamRaw | null>();
    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const course = await CourseModel.findById(exam.courseId)
      .select({ _id: 1, title: 1 })
      .lean<Pick<CourseRaw, '_id' | 'title'> | null>();

    // Fetch all finalized attempts for KPIs & Hardest Questions calculation
    const allFinalized = await ExamAttemptModel.find({
      examId: exam._id,
      status: { $in: ['submitted', 'timed_out'] },
    })
      .select({
        _id: 1,
        userId: 1,
        scorePercent: 1,
        passed: 1,
        timeSpentSeconds: 1,
        questionSnapshot: 1,
        answers: 1,
      })
      .lean<ExamAttemptRaw[]>();

    const uniqueUserSet = new Set<string>();
    let passedAttempts = 0;
    let totalScoreSum = 0;
    let totalTimeSum = 0;

    const questionPerfMap = new Map<
      string,
      {
        questionId: string;
        prompt: string;
        type: ExamQuestionRaw['type'];
        lessonTitle: string | null;
        totalAnswers: number;
        correctAnswers: number;
      }
    >();

    for (const att of allFinalized) {
      uniqueUserSet.add(att.userId.toString());
      if (att.passed) passedAttempts += 1;
      totalScoreSum += att.scorePercent ?? 0;
      totalTimeSum += att.timeSpentSeconds ?? 0;

      const ansMap = new Map(
        (att.answers || []).map((a) => [a.questionId.toString(), a.selectedOptionIds || []])
      );

      for (const q of att.questionSnapshot || []) {
        const qId = q.questionId.toString();
        const selected = ansMap.get(qId) || [];
        const validOptionIds = new Set((q.options || []).map((o) => o.id));
        const ev = evaluateQuestionAnswer({
          questionId: qId,
          type: q.type,
          validOptionIds,
          correctOptionIds: q.correctOptionIds || [],
          selectedOptionIds: selected,
          points: q.points,
          negativeMarkingRatio: exam.negativeMarkingRatio,
          flagged: false,
        });

        const existing = questionPerfMap.get(qId);
        if (existing) {
          existing.totalAnswers += 1;
          if (ev.isCorrect) existing.correctAnswers += 1;
        } else {
          questionPerfMap.set(qId, {
            questionId: qId,
            prompt: q.prompt,
            type: q.type,
            lessonTitle: q.lessonTitle ?? null,
            totalAnswers: 1,
            correctAnswers: ev.isCorrect ? 1 : 0,
          });
        }
      }
    }

    const totalSubmittedAttempts = allFinalized.length;
    const kpis = {
      uniqueParticipants: uniqueUserSet.size,
      totalSubmittedAttempts,
      passRatePercent:
        totalSubmittedAttempts > 0
          ? roundTwoDecimals((passedAttempts / totalSubmittedAttempts) * 100)
          : 0,
      averageScorePercent:
        totalSubmittedAttempts > 0
          ? roundTwoDecimals(totalScoreSum / totalSubmittedAttempts)
          : 0,
      averageTimeSeconds:
        totalSubmittedAttempts > 0 ? Math.round(totalTimeSum / totalSubmittedAttempts) : 0,
    };

    const hardestQuestions: AdminExamHardestQuestionDto[] = Array.from(questionPerfMap.values())
      .map((item) => ({
        questionId: item.questionId,
        prompt: item.prompt,
        type: item.type,
        lessonTitle: item.lessonTitle,
        totalAnswers: item.totalAnswers,
        correctAnswers: item.correctAnswers,
        accuracyPercent:
          item.totalAnswers > 0 ? Math.round((item.correctAnswers / item.totalAnswers) * 100) : 0,
      }))
      .sort((a, b) => {
        if (a.accuracyPercent !== b.accuracyPercent) return a.accuracyPercent - b.accuracyPercent;
        return b.totalAnswers - a.totalAnswers;
      })
      .slice(0, 10);

    // Filtered & paginated attempts table
    const attemptsFilter: Record<string, unknown> = {
      examId: exam._id,
      status: { $in: ['submitted', 'timed_out', 'in_progress'] },
    };

    if (typeof query.passed === 'boolean') {
      attemptsFilter.status = { $in: ['submitted', 'timed_out'] };
      attemptsFilter.passed = query.passed;
    }

    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      const matchedUsers = await UserModel.find({
        $or: [{ firstName: regex }, { lastName: regex }, { phoneE164: regex }],
      })
        .select({ _id: 1 })
        .limit(200)
        .lean();

      const matchedIds = matchedUsers.map((u) => u._id);
      if (matchedIds.length === 0) {
        return {
          exam: {
            id: exam._id.toString(),
            title: exam.title,
            courseId: exam.courseId.toString(),
            courseTitle: course?.title || 'دوره تکا',
            examType: exam.examType,
            passingScorePercent: exam.passingScorePercent,
            maxAttempts: exam.maxAttempts,
            cooldownHours: exam.cooldownHours,
          },
          kpis,
          hardestQuestions,
          attempts: {
            items: [],
            total: 0,
            page: query.page || 1,
            limit: query.limit || 20,
            totalPages: 0,
          },
        };
      }
      attemptsFilter.userId = { $in: matchedIds };
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [pageAttempts, totalAttempts] = await Promise.all([
      ExamAttemptModel.find(attemptsFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select({
          _id: 1,
          userId: 1,
          attemptNumber: 1,
          status: 1,
          scorePercent: 1,
          earnedPoints: 1,
          totalPoints: 1,
          passed: 1,
          timeSpentSeconds: 1,
          autoSubmittedByTimeout: 1,
          startedAt: 1,
          submittedAt: 1,
        })
        .lean<ExamAttemptRaw[]>(),
      ExamAttemptModel.countDocuments(attemptsFilter),
    ]);

    const pageUserIds = Array.from(new Set(pageAttempts.map((a) => a.userId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [users, overrides] = await Promise.all([
      pageUserIds.length > 0
        ? UserModel.find({ _id: { $in: pageUserIds } })
            .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1 })
            .lean()
        : Promise.resolve([]),
      pageUserIds.length > 0
        ? ExamAttemptOverrideModel.find({
            examId: exam._id,
            userId: { $in: pageUserIds },
          }).lean<ExamAttemptOverrideRaw[]>()
        : Promise.resolve([]),
    ]);

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const overrideMap = new Map(overrides.map((o) => [o.userId.toString(), o]));

    const attemptRows: AdminExamAttemptRowDto[] = pageAttempts.map((att) => {
      const uId = att.userId.toString();
      const user = userMap.get(uId);
      const ov = overrideMap.get(uId);
      const fullName = user
        ? [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'کاربر تکا'
        : 'کاربر حذف‌شده';

      return {
        attemptId: att._id.toString(),
        userId: uId,
        studentName: fullName,
        studentPhoneMasked: maskPhoneNumber(user?.phoneE164 || ''),
        attemptNumber: att.attemptNumber,
        status: att.status,
        scorePercent: att.scorePercent ?? 0,
        earnedPoints: att.earnedPoints ?? 0,
        totalPoints: att.totalPoints ?? 0,
        passed: Boolean(att.passed),
        timeSpentSeconds: att.timeSpentSeconds ?? 0,
        autoSubmittedByTimeout: Boolean(att.autoSubmittedByTimeout),
        startedAt: toSafeIso(att.startedAt),
        submittedAt: att.submittedAt ? toSafeIso(att.submittedAt) : null,
        extraAttemptsGranted: ov?.extraAttempts ?? 0,
        bypassCooldownUntil: ov?.bypassCooldownUntil ? toSafeIso(ov.bypassCooldownUntil) : null,
      };
    });

    return {
      exam: {
        id: exam._id.toString(),
        title: exam.title,
        courseId: exam.courseId.toString(),
        courseTitle: course?.title || 'دوره تکا',
        examType: exam.examType,
        passingScorePercent: exam.passingScorePercent,
        maxAttempts: exam.maxAttempts,
        cooldownHours: exam.cooldownHours,
      },
      kpis,
      hardestQuestions,
      attempts: {
        items: attemptRows,
        total: totalAttempts,
        page,
        limit,
        totalPages: Math.ceil(totalAttempts / limit) || 0,
      },
    };
  }

  /**
   * POST /api/admin/exams/:examId/grant-attempt
   * Atomically upserts ExamAttemptOverride to grant extra retries and/or clear cooldown.
   */
  public async grantExtraAttempt(
    examId: string,
    dto: AdminGrantExtraAttemptDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<AdminExamOverrideDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const [exam, userExists] = await Promise.all([
      ExamModel.findById(examId).lean<ExamRaw | null>(),
      UserModel.exists({ _id: new Types.ObjectId(dto.userId) }),
    ]);

    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }
    if (!userExists) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد');
    }

    const now = new Date();
    const updateSet: Record<string, unknown> = {
      grantedBy: new Types.ObjectId(actor.userId),
      note: dto.note || '',
    };

    if (dto.resetCooldown) {
      const bypassHours = Math.max(exam.cooldownHours || 0, 24);
      updateSet.bypassCooldownUntil = new Date(now.getTime() + bypassHours * 3600_000);
    }

    const updateOp: Record<string, unknown> = {
      $set: updateSet,
    };

    if (dto.extraAttempts > 0) {
      updateOp.$inc = { extraAttempts: dto.extraAttempts };
    } else {
      updateOp.$setOnInsert = { extraAttempts: 0 };
    }

    const updated = await ExamAttemptOverrideModel.findOneAndUpdate(
      {
        userId: new Types.ObjectId(dto.userId),
        examId: exam._id,
      },
      updateOp,
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      }
    ).lean<ExamAttemptOverrideRaw | null>();

    if (!updated) {
      throw new BadRequestError('خطا در ثبت مجوز فرصت مجدد آزمون');
    }

    await recordExamAudit({
      actor,
      action: 'update',
      resourceType: 'exam_attempt_override',
      resourceId: updated._id.toString(),
      changedFields: ['extraAttempts', ...(dto.resetCooldown ? ['bypassCooldownUntil'] : [])],
      changeSummary: `اعطای ${dto.extraAttempts} فرصت اضافه${dto.resetCooldown ? ' و حذف زمان انتظار' : ''} در آزمون «${exam.title}» برای کاربر ${dto.userId}`,
      ctx: auditCtx,
    });

    return {
      id: updated._id.toString(),
      userId: updated.userId.toString(),
      examId: updated.examId.toString(),
      extraAttempts: updated.extraAttempts,
      bypassCooldownUntil: updated.bypassCooldownUntil
        ? toSafeIso(updated.bypassCooldownUntil)
        : null,
      note: updated.note || '',
      updatedAt: toSafeIso(updated.updatedAt),
    };
  }
}

export const adminExamsService = new AdminExamsService();
