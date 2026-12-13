import { Types } from 'mongoose';
import {
  AccountExamItemDto,
  AccountExamsQuery,
  AccountExamsResponseDto,
  ActiveExamAttemptDto,
  CourseExamSummaryItemDto,
  CourseExamsSummaryDto,
  ExamAttemptHistoryItemDto,
  ExamAttemptViewDto,
  ExamBriefingDto,
  ExamQuestionReviewItemDto,
  FinalizedExamAttemptDto,
  SaveExamAnswerRequest,
  UserRole,
  hasAdminPermission,
} from '@techa/shared';
import { ExamModel, ExamRaw } from '../../models/exam.model';
import { ExamQuestionModel, ExamQuestionRaw } from '../../models/exam-question.model';
import { ExamAttemptModel, ExamAttemptRaw } from '../../models/exam-attempt.model';
import { ExamAttemptOverrideModel, ExamAttemptOverrideRaw } from '../../models/exam-attempt-override.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { ChapterModel, ChapterRaw } from '../../models/chapter.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { UserCourseProgressModel, UserCourseProgressRaw } from '../../models/user-course-progress.model';
import { UserModel } from '../../models/user.model';
import {
  AppError,
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/app-error';
import { enrollmentService, CourseNotPurchasedError } from '../learning/enrollment.service';
import { maskPhoneNumber } from '../auth/auth.security';
import {
  EXAM_ANSWER_GRACE_MS,
  LessonMetaLookup,
  buildQuestionSnapshot,
  evaluateExamEligibility,
  evaluateReviewVisibility,
  gradeExamAttemptSnapshot,
} from './exam-engine';

function toSafeIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function computeEffectiveQuestionCount(
  activeBankCount: number,
  drawCount?: number | null
): number {
  if (activeBankCount <= 0) return 0;
  if (typeof drawCount === 'number' && drawCount > 0 && drawCount < activeBankCount) {
    return drawCount;
  }
  return activeBankCount;
}

function mapAttemptHistoryItem(att: ExamAttemptRaw): ExamAttemptHistoryItemDto {
  return {
    id: att._id.toString(),
    attemptNumber: att.attemptNumber,
    status: att.status,
    startedAt: toSafeIso(att.startedAt),
    submittedAt: att.submittedAt ? toSafeIso(att.submittedAt) : null,
    timeSpentSeconds: att.timeSpentSeconds ?? 0,
    autoSubmittedByTimeout: Boolean(att.autoSubmittedByTimeout),
    earnedPoints: att.earnedPoints ?? 0,
    totalPoints: att.totalPoints ?? 0,
    scorePercent: att.scorePercent ?? 0,
    passed: Boolean(att.passed),
    correctCount: att.correctCount ?? 0,
    wrongCount: att.wrongCount ?? 0,
    unansweredCount: att.unansweredCount ?? 0,
  };
}

function mapActiveAttemptDto(
  attempt: ExamAttemptRaw,
  exam: ExamRaw,
  course: Pick<CourseRaw, '_id' | 'slug' | 'title'>,
  now: Date
): ActiveExamAttemptDto {
  // CRITICAL SECURITY INVARIANT: NEVER emit correctOptionIds, isCorrect, or explanation while in_progress!
  return {
    mode: 'in_progress',
    attemptId: attempt._id.toString(),
    examId: exam._id.toString(),
    examTitle: exam.title,
    examType: exam.examType,
    courseId: course._id.toString(),
    courseSlug: course.slug,
    courseTitle: course.title,
    attemptNumber: attempt.attemptNumber,
    status: 'in_progress',
    startedAt: toSafeIso(attempt.startedAt),
    expiresAt: toSafeIso(attempt.expiresAt),
    durationMinutes: exam.durationMinutes,
    passingScorePercent: exam.passingScorePercent,
    negativeMarkingRatio: exam.negativeMarkingRatio,
    serverNow: now.toISOString(),
    questions: (attempt.questionSnapshot || []).map((q) => ({
      questionId: q.questionId.toString(),
      order: q.order,
      type: q.type,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet
        ? { language: q.codeSnippet.language, code: q.codeSnippet.code }
        : null,
      options: (q.options || []).map((opt) => ({ id: opt.id, text: opt.text })),
      points: q.points,
    })),
    answers: (attempt.answers || []).map((ans) => ({
      questionId: ans.questionId.toString(),
      selectedOptionIds: Array.isArray(ans.selectedOptionIds) ? [...ans.selectedOptionIds] : [],
      flagged: Boolean(ans.flagged),
      updatedAt: toSafeIso(ans.updatedAt),
    })),
  };
}

export class StudentExamsService {
  /**
   * Atomically transitions an `in_progress` attempt to `'grading'` and then to
   * `'submitted'` or `'timed_out'`. Idempotent against double-submit race conditions.
   */
  public async finalizeAttemptAtomically(
    attemptId: string | Types.ObjectId,
    ownerUserId: string | Types.ObjectId,
    options: { timedOut: boolean }
  ): Promise<ExamAttemptRaw> {
    const attemptObjectId =
      typeof attemptId === 'string' ? new Types.ObjectId(attemptId) : attemptId;
    const userObjectId =
      typeof ownerUserId === 'string' ? new Types.ObjectId(ownerUserId) : ownerUserId;

    const lockedAttempt = await ExamAttemptModel.findOneAndUpdate(
      {
        _id: attemptObjectId,
        userId: userObjectId,
        status: 'in_progress',
      },
      {
        $set: { status: 'grading' },
      },
      { returnDocument: 'after' }
    ).lean<ExamAttemptRaw | null>();

    if (!lockedAttempt) {
      // Another concurrent call already transitioned it out of in_progress; wait/fetch finalized doc
      let existing = await ExamAttemptModel.findOne({
        _id: attemptObjectId,
        userId: userObjectId,
      }).lean<ExamAttemptRaw | null>();

      if (!existing) {
        throw new NotFoundError('آزمون درخواستی یافت نشد');
      }

      if (existing.status === 'grading') {
        // Brief poll for concurrent grader to finish committing (max ~500ms)
        for (let i = 0; i < 5; i++) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          const refreshed = await ExamAttemptModel.findOne({
            _id: attemptObjectId,
            userId: userObjectId,
          }).lean<ExamAttemptRaw | null>();
          if (refreshed && refreshed.status !== 'grading') {
            existing = refreshed;
            break;
          }
        }
      }

      return existing;
    }

    const exam = await ExamModel.findById(lockedAttempt.examId)
      .select({ passingScorePercent: 1, negativeMarkingRatio: 1, durationMinutes: 1 })
      .lean<Pick<ExamRaw, 'passingScorePercent' | 'negativeMarkingRatio' | 'durationMinutes'> | null>();

    const passingScorePercent = exam?.passingScorePercent ?? 70;
    const negativeMarkingRatio = exam?.negativeMarkingRatio ?? 0;

    const graded = gradeExamAttemptSnapshot({
      questionSnapshot: lockedAttempt.questionSnapshot || [],
      answers: lockedAttempt.answers || [],
      passingScorePercent,
      negativeMarkingRatio,
    });

    const now = new Date();
    const startedMs = new Date(lockedAttempt.startedAt).getTime();
    const expiresMs = new Date(lockedAttempt.expiresAt).getTime();
    const effectiveSubmittedAt = options.timedOut
      ? new Date(Math.min(now.getTime(), expiresMs))
      : now;
    const maxDurationSeconds = Math.max(1, Math.round((expiresMs - startedMs) / 1000));
    const elapsedSeconds = Math.max(
      0,
      Math.min(maxDurationSeconds, Math.round((effectiveSubmittedAt.getTime() - startedMs) / 1000))
    );

    const finalStatus: 'submitted' | 'timed_out' = options.timedOut ? 'timed_out' : 'submitted';

    const finalized = await ExamAttemptModel.findOneAndUpdate(
      { _id: attemptObjectId, userId: userObjectId },
      {
        $set: {
          status: finalStatus,
          submittedAt: effectiveSubmittedAt,
          timeSpentSeconds: elapsedSeconds,
          autoSubmittedByTimeout: options.timedOut,
          earnedPoints: graded.earnedPoints,
          totalPoints: graded.totalPoints,
          scorePercent: graded.scorePercent,
          passed: graded.passed,
          correctCount: graded.correctCount,
          wrongCount: graded.wrongCount,
          unansweredCount: graded.unansweredCount,
          lessonBreakdown: graded.lessonBreakdown,
        },
      },
      { returnDocument: 'after' }
    ).lean<ExamAttemptRaw | null>();

    if (!finalized) {
      throw new NotFoundError('خطا در نهایی‌سازی آزمون');
    }

    return finalized;
  }

  /**
   * Auto-finalizes any expired `in_progress` attempts in a pre-fetched list and returns updated list.
   */
  private async autoFinalizeExpiredAttempts(
    attempts: ExamAttemptRaw[],
    userId: string,
    now: Date
  ): Promise<ExamAttemptRaw[]> {
    const result: ExamAttemptRaw[] = [];
    for (const att of attempts) {
      if (att.status === 'in_progress' && new Date(att.expiresAt).getTime() <= now.getTime()) {
        const finalized = await this.finalizeAttemptAtomically(att._id, userId, { timedOut: true });
        result.push(finalized);
      } else {
        result.push(att);
      }
    }
    return result;
  }

  /**
   * Helper: computes student's course progress percent independently from exam state.
   */
  private async getUserCourseProgressPercent(
    userId: string,
    courseId: Types.ObjectId
  ): Promise<number> {
    const progress = await UserCourseProgressModel.findOne({
      userId: new Types.ObjectId(userId),
      courseId,
    })
      .select({ progressPercent: 1 })
      .lean<Pick<UserCourseProgressRaw, 'progressPercent'> | null>();

    const pct = Number(progress?.progressPercent ?? 0);
    if (!Number.isFinite(pct) || pct < 0) return 0;
    return Math.min(100, Math.round(pct));
  }

  /**
   * Helper: batch active question counts per examId.
   */
  private async getActiveQuestionCountsByExamIds(
    examIds: Types.ObjectId[]
  ): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (examIds.length === 0) return map;

    const rows = await ExamQuestionModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      {
        $match: {
          examId: { $in: examIds },
          isActive: true,
        },
      },
      {
        $group: {
          _id: '$examId',
          count: { $sum: 1 },
        },
      },
    ]);

    for (const row of rows) {
      if (row?._id) {
        map.set(row._id.toString(), row.count ?? 0);
      }
    }
    return map;
  }

  /**
   * GET /api/courses/:slug/exams-summary (optionalAuth)
   * Guests and non-buyers ONLY receive safe metadata (`locked: true`).
   * Enrolled buyers receive full per-exam status and passed counts.
   */
  public async getCourseExamsSummary(
    courseSlug: string,
    userId?: string
  ): Promise<CourseExamsSummaryDto> {
    const course = await CourseModel.findOne({ slug: courseSlug, status: 'published' })
      .select({ _id: 1, slug: 1, title: 1 })
      .lean<Pick<CourseRaw, '_id' | 'slug' | 'title'> | null>();

    if (!course) {
      throw new NotFoundError('دوره مورد نظر یافت نشد');
    }

    const exams = await ExamModel.find({
      courseId: course._id,
      isPublished: true,
    })
      .sort({ examType: 1, order: 1, createdAt: 1 })
      .lean<ExamRaw[]>();

    // Ensure chapter exams come before final exams cleanly
    exams.sort((a, b) => {
      if (a.examType !== b.examType) return a.examType === 'chapter' ? -1 : 1;
      if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const examIds = exams.map((e) => e._id);
    const chapterIds = Array.from(
      new Set(exams.map((e) => e.chapterId?.toString()).filter((id): id is string => Boolean(id)))
    ).map((id) => new Types.ObjectId(id));

    const [questionCountsMap, chapters, isPurchased] = await Promise.all([
      this.getActiveQuestionCountsByExamIds(examIds),
      chapterIds.length > 0
        ? ChapterModel.find({ _id: { $in: chapterIds } })
            .select({ _id: 1, title: 1 })
            .lean<Array<Pick<ChapterRaw, '_id' | 'title'>>>()
        : Promise.resolve([]),
      userId ? enrollmentService.hasActiveCoursePurchase(userId, course._id) : Promise.resolve(false),
    ]);

    const chapterTitleMap = new Map(chapters.map((ch) => [ch._id.toString(), ch.title]));
    const now = new Date();

    let currentCourseProgressPercent: number | null = null;
    const attemptsByExam = new Map<string, ExamAttemptRaw[]>();
    const overrideByExam = new Map<string, ExamAttemptOverrideRaw>();

    if (userId && isPurchased && examIds.length > 0) {
      const [progressPct, rawAttempts, overrides] = await Promise.all([
        this.getUserCourseProgressPercent(userId, course._id),
        ExamAttemptModel.find({
          userId: new Types.ObjectId(userId),
          examId: { $in: examIds },
        })
          .sort({ attemptNumber: -1 })
          .lean<ExamAttemptRaw[]>(),
        ExamAttemptOverrideModel.find({
          userId: new Types.ObjectId(userId),
          examId: { $in: examIds },
        }).lean<ExamAttemptOverrideRaw[]>(),
      ]);

      currentCourseProgressPercent = progressPct;
      const syncedAttempts = await this.autoFinalizeExpiredAttempts(rawAttempts, userId, now);

      for (const att of syncedAttempts) {
        const key = att.examId.toString();
        const list = attemptsByExam.get(key) || [];
        list.push(att);
        attemptsByExam.set(key, list);
      }

      for (const ov of overrides) {
        overrideByExam.set(ov.examId.toString(), ov);
      }
    } else if (userId && isPurchased) {
      currentCourseProgressPercent = await this.getUserCourseProgressPercent(userId, course._id);
    }

    let chapterExamsCount = 0;
    let finalExamsCount = 0;
    let totalQuestionsCount = 0;
    let passedCount = 0;

    const items: CourseExamSummaryItemDto[] = exams.map((exam) => {
      if (exam.examType === 'chapter') chapterExamsCount += 1;
      else finalExamsCount += 1;

      const bankCount = questionCountsMap.get(exam._id.toString()) ?? 0;
      const questionCount = computeEffectiveQuestionCount(bankCount, exam.drawCount);
      totalQuestionsCount += questionCount;

      const baseItem: CourseExamSummaryItemDto = {
        id: exam._id.toString(),
        title: exam.title,
        description: exam.description || '',
        examType: exam.examType,
        chapterId: exam.chapterId ? exam.chapterId.toString() : null,
        chapterTitle: exam.chapterId ? chapterTitleMap.get(exam.chapterId.toString()) ?? null : null,
        order: exam.order ?? 0,
        questionCount,
        durationMinutes: exam.durationMinutes,
        passingScorePercent: exam.passingScorePercent,
        minCourseProgressPercent: exam.minCourseProgressPercent ?? 0,
        locked: !isPurchased,
      };

      if (!isPurchased) {
        return baseItem;
      }

      const evalResult = evaluateExamEligibility({
        exam,
        activeQuestionsCount: bankCount,
        currentCourseProgressPercent: currentCourseProgressPercent ?? 0,
        attempts: attemptsByExam.get(exam._id.toString()) || [],
        override: overrideByExam.get(exam._id.toString()) || null,
        now,
      });

      if (evalResult.passed) {
        passedCount += 1;
      }

      return {
        ...baseItem,
        bestScorePercent: evalResult.bestScorePercent,
        passed: evalResult.passed,
        attemptsUsed: evalResult.attemptsUsed,
        effectiveMaxAttempts: evalResult.effectiveMaxAttempts,
        inProgressAttemptId: evalResult.inProgressAttemptId,
        isLockedByProgress:
          !evalResult.inProgressAttemptId &&
          (currentCourseProgressPercent ?? 0) < (exam.minCourseProgressPercent ?? 0),
        cooldownEndsAt: evalResult.cooldownEndsAt ? evalResult.cooldownEndsAt.toISOString() : null,
      };
    });

    return {
      courseId: course._id.toString(),
      courseSlug: course.slug,
      isPurchased,
      currentCourseProgressPercent,
      totalCount: exams.length,
      chapterExamsCount,
      finalExamsCount,
      totalQuestionsCount,
      passedCount,
      exams: items,
    };
  }

  /**
   * GET /api/exams/:examId/briefing (authenticate + active enrollment)
   */
  public async getExamBriefing(userId: string, examId: string): Promise<ExamBriefingDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const exam = await ExamModel.findOne({
      _id: new Types.ObjectId(examId),
      isPublished: true,
    }).lean<ExamRaw | null>();

    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد یا هنوز منتشر نشده است');
    }

    const course = await CourseModel.findOne({ _id: exam.courseId, status: 'published' })
      .select({ _id: 1, slug: 1, title: 1 })
      .lean<Pick<CourseRaw, '_id' | 'slug' | 'title'> | null>();

    if (!course) {
      throw new NotFoundError('دوره مرتبط با این آزمون در دسترس نیست');
    }

    const isPurchased = await enrollmentService.hasActiveCoursePurchase(userId, course._id);
    if (!isPurchased) {
      throw new CourseNotPurchasedError(
        'برای شرکت در آزمون‌های تخصصی و دریافت کارنامه تحلیلی، ابتدا باید در این دوره ثبت‌نام کنید.'
      );
    }

    const now = new Date();
    const [chapter, activeBankCount, currentProgress, rawAttempts, override] = await Promise.all([
      exam.chapterId
        ? ChapterModel.findById(exam.chapterId)
            .select({ _id: 1, title: 1 })
            .lean<Pick<ChapterRaw, '_id' | 'title'> | null>()
        : Promise.resolve(null),
      ExamQuestionModel.countDocuments({ examId: exam._id, isActive: true }),
      this.getUserCourseProgressPercent(userId, course._id),
      ExamAttemptModel.find({
        userId: new Types.ObjectId(userId),
        examId: exam._id,
      })
        .sort({ attemptNumber: -1 })
        .lean<ExamAttemptRaw[]>(),
      ExamAttemptOverrideModel.findOne({
        userId: new Types.ObjectId(userId),
        examId: exam._id,
      }).lean<ExamAttemptOverrideRaw | null>(),
    ]);

    const syncedAttempts = await this.autoFinalizeExpiredAttempts(rawAttempts, userId, now);

    const eligibility = evaluateExamEligibility({
      exam,
      activeQuestionsCount: activeBankCount,
      currentCourseProgressPercent: currentProgress,
      attempts: syncedAttempts,
      override,
      now,
    });

    const effectiveQuestionCount = computeEffectiveQuestionCount(activeBankCount, exam.drawCount);

    return {
      exam: {
        id: exam._id.toString(),
        courseId: course._id.toString(),
        courseSlug: course.slug,
        courseTitle: course.title,
        chapterId: exam.chapterId ? exam.chapterId.toString() : null,
        chapterTitle: chapter?.title ?? null,
        examType: exam.examType,
        title: exam.title,
        description: exam.description || '',
        instructions: exam.instructions || '',
        questionCount: effectiveQuestionCount,
        bankQuestionsCount: activeBankCount,
        durationMinutes: exam.durationMinutes,
        passingScorePercent: exam.passingScorePercent,
        maxAttempts: exam.maxAttempts,
        effectiveMaxAttempts: eligibility.effectiveMaxAttempts,
        extraAttemptsGranted: eligibility.extraAttemptsGranted,
        cooldownHours: exam.cooldownHours,
        negativeMarkingRatio: exam.negativeMarkingRatio,
        reviewPolicy: exam.reviewPolicy,
        shuffleQuestions: Boolean(exam.shuffleQuestions),
        shuffleOptions: Boolean(exam.shuffleOptions),
        minCourseProgressPercent: exam.minCourseProgressPercent ?? 0,
      },
      eligibility: {
        canStart: eligibility.canStart,
        blockReason: eligibility.blockReason,
        blockMessage: eligibility.blockMessage,
        attemptsUsed: eligibility.attemptsUsed,
        remainingAttempts: eligibility.remainingAttempts,
        cooldownEndsAt: eligibility.cooldownEndsAt ? eligibility.cooldownEndsAt.toISOString() : null,
        currentCourseProgressPercent: currentProgress,
        minCourseProgressPercent: exam.minCourseProgressPercent ?? 0,
        inProgressAttemptId: eligibility.inProgressAttemptId,
        bestScorePercent: eligibility.bestScorePercent,
        passed: eligibility.passed,
      },
      pastAttempts: syncedAttempts
        .filter((a) => a.status === 'submitted' || a.status === 'timed_out')
        .map(mapAttemptHistoryItem),
      serverNow: now.toISOString(),
    };
  }

  /**
   * POST /api/exams/:examId/start (authenticate + active enrollment)
   * Resumes unexpired `in_progress` attempt, or auto-finalizes expired one and creates a fresh shuffled snapshot.
   */
  public async startExamAttempt(userId: string, examId: string): Promise<ActiveExamAttemptDto> {
    if (!Types.ObjectId.isValid(examId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد');
    }

    const exam = await ExamModel.findOne({
      _id: new Types.ObjectId(examId),
      isPublished: true,
    }).lean<ExamRaw | null>();

    if (!exam) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد یا هنوز منتشر نشده است');
    }

    const course = await CourseModel.findOne({ _id: exam.courseId, status: 'published' })
      .select({ _id: 1, slug: 1, title: 1 })
      .lean<Pick<CourseRaw, '_id' | 'slug' | 'title'> | null>();

    if (!course) {
      throw new NotFoundError('دوره مرتبط با این آزمون در دسترس نیست');
    }

    const isPurchased = await enrollmentService.hasActiveCoursePurchase(userId, course._id);
    if (!isPurchased) {
      throw new CourseNotPurchasedError(
        'برای شرکت در این آزمون ابتدا باید در دوره مربوطه ثبت‌نام کنید.'
      );
    }

    const userObjectId = new Types.ObjectId(userId);
    const now = new Date();

    const [rawAttempts, override, bankQuestions, currentProgress] = await Promise.all([
      ExamAttemptModel.find({
        userId: userObjectId,
        examId: exam._id,
      })
        .sort({ attemptNumber: -1 })
        .lean<ExamAttemptRaw[]>(),
      ExamAttemptOverrideModel.findOne({
        userId: userObjectId,
        examId: exam._id,
      }).lean<ExamAttemptOverrideRaw | null>(),
      ExamQuestionModel.find({
        examId: exam._id,
        isActive: true,
      }).lean<ExamQuestionRaw[]>(),
      this.getUserCourseProgressPercent(userId, course._id),
    ]);

    const syncedAttempts = await this.autoFinalizeExpiredAttempts(rawAttempts, userId, now);

    // Resume existing active unexpired attempt if one exists
    const existingActive = syncedAttempts.find(
      (a) => a.status === 'in_progress' && new Date(a.expiresAt).getTime() > now.getTime()
    );
    if (existingActive) {
      return mapActiveAttemptDto(existingActive, exam, course, now);
    }

    const eligibility = evaluateExamEligibility({
      exam,
      activeQuestionsCount: bankQuestions.length,
      currentCourseProgressPercent: currentProgress,
      attempts: syncedAttempts,
      override,
      now,
    });

    if (!eligibility.canStart) {
      const statusCode =
        eligibility.blockReason === 'NO_ACTIVE_QUESTIONS' ||
        eligibility.blockReason === 'NOT_PUBLISHED'
          ? 400
          : 403;
      throw new AppError(
        eligibility.blockMessage || 'در حال حاضر امکان شروع این آزمون وجود ندارد.',
        statusCode,
        eligibility.blockReason || 'EXAM_START_BLOCKED',
        true,
        {
          blockReason: eligibility.blockReason,
          cooldownEndsAt: eligibility.cooldownEndsAt?.toISOString() ?? null,
          currentCourseProgressPercent: currentProgress,
          minCourseProgressPercent: exam.minCourseProgressPercent ?? 0,
        }
      );
    }

    // Load linked lesson metadata for immutable snapshot
    const lessonIds = Array.from(
      new Set(
        bankQuestions
          .map((q) => q.lessonId?.toString())
          .filter((id): id is string => Boolean(id && Types.ObjectId.isValid(id)))
      )
    ).map((id) => new Types.ObjectId(id));

    const lessons =
      lessonIds.length > 0
        ? await LessonModel.find({ _id: { $in: lessonIds } })
            .select({ _id: 1, title: 1, slug: 1 })
            .lean<Array<Pick<LessonRaw, '_id' | 'title' | 'slug'>>>()
        : [];

    const lessonMetaMap = new Map<string, LessonMetaLookup>(
      lessons.map((l) => [l._id.toString(), { id: l._id.toString(), title: l.title, slug: l.slug }])
    );

    const questionSnapshot = buildQuestionSnapshot({
      bankQuestions,
      drawCount: exam.drawCount,
      shuffleQuestions: Boolean(exam.shuffleQuestions),
      shuffleOptions: Boolean(exam.shuffleOptions),
      lessonMetaMap,
    });

    const totalPoints = questionSnapshot.reduce((sum, q) => sum + (q.points || 1), 0);
    const highestAttemptNumber = syncedAttempts.reduce(
      (max, a) => (a.attemptNumber > max ? a.attemptNumber : max),
      0
    );
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + exam.durationMinutes * 60_000);

    const createdDoc = await ExamAttemptModel.create({
      examId: exam._id,
      courseId: course._id,
      userId: userObjectId,
      attemptNumber: highestAttemptNumber + 1,
      status: 'in_progress',
      startedAt,
      expiresAt,
      submittedAt: null,
      timeSpentSeconds: 0,
      autoSubmittedByTimeout: false,
      questionSnapshot,
      answers: [],
      earnedPoints: 0,
      totalPoints,
      scorePercent: 0,
      passed: false,
      correctCount: 0,
      wrongCount: 0,
      unansweredCount: questionSnapshot.length,
      lessonBreakdown: [],
    });

    const created = createdDoc.toObject() as ExamAttemptRaw;
    return mapActiveAttemptDto(created, exam, course, startedAt);
  }

  /**
   * PUT /api/exams/attempts/:attemptId/answer (authenticate, owner only + active enrollment)
   * Enforces server timer with 10s network grace and sanitizes option IDs against snapshot.
   */
  public async saveAttemptAnswer(
    userId: string,
    attemptId: string,
    dto: SaveExamAnswerRequest
  ): Promise<{
    questionId: string;
    selectedOptionIds: string[];
    flagged: boolean;
    updatedAt: string;
    serverNow: string;
  }> {
    if (!Types.ObjectId.isValid(attemptId)) {
      throw new NotFoundError('تلاش آزمون مورد نظر یافت نشد');
    }

    const attempt = await ExamAttemptModel.findById(attemptId).lean<ExamAttemptRaw | null>();
    if (!attempt) {
      throw new NotFoundError('تلاش آزمون مورد نظر یافت نشد');
    }

    if (attempt.userId.toString() !== userId) {
      throw new ForbiddenError('شما اجازه ویرایش پاسخ این آزمون را ندارید');
    }

    const isPurchased = await enrollmentService.hasActiveCoursePurchase(userId, attempt.courseId);
    if (!isPurchased) {
      throw new CourseNotPurchasedError('دسترسی فعال به این دوره یافت نشد.');
    }

    if (attempt.status !== 'in_progress') {
      throw new AppError(
        'این آزمون قبلاً نهایی شده است و امکان تغییر پاسخ وجود ندارد.',
        409,
        'EXAM_ALREADY_SUBMITTED',
        true
      );
    }

    const now = new Date();
    const expiresMs = new Date(attempt.expiresAt).getTime();
    if (now.getTime() > expiresMs + EXAM_ANSWER_GRACE_MS) {
      await this.finalizeAttemptAtomically(attempt._id, userId, { timedOut: true });
      throw new AppError(
        'مهلت زمانی آزمون به پایان رسیده و آزمون به‌صورت خودکار ثبت شده است.',
        409,
        'EXAM_TIME_EXPIRED',
        true
      );
    }

    const snapshotQuestion = (attempt.questionSnapshot || []).find(
      (q) => q.questionId.toString() === dto.questionId
    );
    if (!snapshotQuestion) {
      throw new BadRequestError('سوال انتخاب‌شده متعلق به این آزمون نیست');
    }

    const validOptionIds = new Set((snapshotQuestion.options || []).map((o) => o.id));
    let sanitizedSelected = Array.from(
      new Set(dto.selectedOptionIds.filter((id) => validOptionIds.has(id)))
    );

    if (
      (snapshotQuestion.type === 'single_choice' || snapshotQuestion.type === 'true_false') &&
      sanitizedSelected.length > 1
    ) {
      sanitizedSelected = [sanitizedSelected[sanitizedSelected.length - 1]];
    }

    const qObjectId = new Types.ObjectId(dto.questionId);
    const updatedAt = now;

    // First try updating existing answer entry atomically
    const updatedExisting = await ExamAttemptModel.findOneAndUpdate(
      {
        _id: attempt._id,
        userId: new Types.ObjectId(userId),
        status: 'in_progress',
        'answers.questionId': qObjectId,
      },
      {
        $set: {
          'answers.$.selectedOptionIds': sanitizedSelected,
          'answers.$.flagged': Boolean(dto.flagged),
          'answers.$.updatedAt': updatedAt,
        },
      },
      { returnDocument: 'after' }
    ).lean();

    if (!updatedExisting) {
      // Push new answer entry if not yet present and still in_progress
      const pushed = await ExamAttemptModel.findOneAndUpdate(
        {
          _id: attempt._id,
          userId: new Types.ObjectId(userId),
          status: 'in_progress',
        },
        {
          $push: {
            answers: {
              questionId: qObjectId,
              selectedOptionIds: sanitizedSelected,
              flagged: Boolean(dto.flagged),
              updatedAt,
            },
          },
        },
        { returnDocument: 'after' }
      ).lean();

      if (!pushed) {
        throw new AppError(
          'این آزمون قبلاً نهایی شده است و امکان ذخیره پاسخ وجود ندارد.',
          409,
          'EXAM_ALREADY_SUBMITTED',
          true
        );
      }
    }

    return {
      questionId: dto.questionId,
      selectedOptionIds: sanitizedSelected,
      flagged: Boolean(dto.flagged),
      updatedAt: updatedAt.toISOString(),
      serverNow: now.toISOString(),
    };
  }

  /**
   * POST /api/exams/attempts/:attemptId/submit (authenticate, owner only + active enrollment)
   */
  public async submitExamAttempt(
    userId: string,
    attemptId: string
  ): Promise<FinalizedExamAttemptDto> {
    if (!Types.ObjectId.isValid(attemptId)) {
      throw new NotFoundError('تلاش آزمون مورد نظر یافت نشد');
    }

    const attempt = await ExamAttemptModel.findById(attemptId).lean<ExamAttemptRaw | null>();
    if (!attempt) {
      throw new NotFoundError('تلاش آزمون مورد نظر یافت نشد');
    }

    if (attempt.userId.toString() !== userId) {
      throw new ForbiddenError('شما اجازه ثبت این آزمون را ندارید');
    }

    const isPurchased = await enrollmentService.hasActiveCoursePurchase(userId, attempt.courseId);
    if (!isPurchased) {
      throw new CourseNotPurchasedError('دسترسی فعال به این دوره یافت نشد.');
    }

    const now = new Date();
    const timedOut = now.getTime() > new Date(attempt.expiresAt).getTime() + EXAM_ANSWER_GRACE_MS;
    const finalized = await this.finalizeAttemptAtomically(attempt._id, userId, { timedOut });

    return this.buildFinalizedAttemptDto(finalized, false);
  }

  /**
   * GET /api/exams/attempts/:attemptId (authenticate, owner or admin)
   */
  public async getExamAttempt(
    viewerUserId: string,
    viewerRoles: UserRole[],
    attemptId: string
  ): Promise<ExamAttemptViewDto> {
    if (!Types.ObjectId.isValid(attemptId)) {
      throw new NotFoundError('تلاش آزمون مورد نظر یافت نشد');
    }

    const attempt = await ExamAttemptModel.findById(attemptId).lean<ExamAttemptRaw | null>();
    if (!attempt) {
      throw new NotFoundError('تلاش آزمون مورد نظر یافت نشد');
    }

    const isOwner = attempt.userId.toString() === viewerUserId;
    const isAdminViewer = hasAdminPermission(viewerRoles, 'exams:read');

    if (!isOwner && !isAdminViewer) {
      throw new ForbiddenError('شما اجازه مشاهده این کارنامه را ندارید');
    }

    if (isOwner && !isAdminViewer) {
      const isPurchased = await enrollmentService.hasActiveCoursePurchase(
        viewerUserId,
        attempt.courseId
      );
      if (!isPurchased) {
        throw new CourseNotPurchasedError('دسترسی فعال به این دوره یافت نشد.');
      }
    }

    const now = new Date();
    if (attempt.status === 'in_progress') {
      if (now.getTime() >= new Date(attempt.expiresAt).getTime()) {
        const finalized = await this.finalizeAttemptAtomically(attempt._id, attempt.userId, {
          timedOut: true,
        });
        return this.buildFinalizedAttemptDto(finalized, isAdminViewer);
      }

      const [exam, course] = await Promise.all([
        ExamModel.findById(attempt.examId).lean<ExamRaw | null>(),
        CourseModel.findById(attempt.courseId)
          .select({ _id: 1, slug: 1, title: 1 })
          .lean<Pick<CourseRaw, '_id' | 'slug' | 'title'> | null>(),
      ]);

      if (!exam || !course) {
        throw new NotFoundError('اطلاعات آزمون یا دوره یافت نشد');
      }

      return mapActiveAttemptDto(attempt, exam, course, now);
    }

    // If concurrently grading, refresh briefly
    let finalAttempt = attempt;
    if (finalAttempt.status === 'grading') {
      for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const refreshed = await ExamAttemptModel.findById(attemptId).lean<ExamAttemptRaw | null>();
        if (refreshed && refreshed.status !== 'grading') {
          finalAttempt = refreshed;
          break;
        }
      }
    }

    return this.buildFinalizedAttemptDto(finalAttempt, isAdminViewer);
  }

  /**
   * Builds the analytical scorecard DTO while strictly enforcing `exam.reviewPolicy`.
   */
  private async buildFinalizedAttemptDto(
    attempt: ExamAttemptRaw,
    isAdminViewer: boolean
  ): Promise<FinalizedExamAttemptDto> {
    const [exam, course, userAttempts, override, studentDoc, activeQuestionsCount, progressPct] =
      await Promise.all([
        ExamModel.findById(attempt.examId).lean<ExamRaw | null>(),
        CourseModel.findById(attempt.courseId)
          .select({ _id: 1, slug: 1, title: 1 })
          .lean<Pick<CourseRaw, '_id' | 'slug' | 'title'> | null>(),
        ExamAttemptModel.find({
          userId: attempt.userId,
          examId: attempt.examId,
        })
          .select({ _id: 1, status: 1, scorePercent: 1, passed: 1, submittedAt: 1, expiresAt: 1, startedAt: 1 })
          .lean<ExamAttemptRaw[]>(),
        ExamAttemptOverrideModel.findOne({
          userId: attempt.userId,
          examId: attempt.examId,
        }).lean<ExamAttemptOverrideRaw | null>(),
        isAdminViewer
          ? UserModel.findById(attempt.userId)
              .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1 })
              .lean()
          : Promise.resolve(null),
        ExamQuestionModel.countDocuments({ examId: attempt.examId, isActive: true }),
        this.getUserCourseProgressPercent(attempt.userId.toString(), attempt.courseId),
      ]);

    const reviewPolicy = exam?.reviewPolicy ?? 'always';
    const passingScorePercent = exam?.passingScorePercent ?? 70;
    const negativeMarkingRatio = exam?.negativeMarkingRatio ?? 0;

    const eligibility = exam
      ? evaluateExamEligibility({
          exam,
          activeQuestionsCount,
          currentCourseProgressPercent: progressPct,
          attempts: userAttempts,
          override,
        })
      : {
          canStart: false,
          attemptsUsed: userAttempts.filter((a) => a.status === 'submitted' || a.status === 'timed_out').length,
          effectiveMaxAttempts: 0,
          passed: Boolean(attempt.passed),
        };

    const { reviewVisible, reviewLockedReason } = evaluateReviewVisibility({
      reviewPolicy,
      isAdminViewer,
      userHasPassedExam: eligibility.passed,
      attemptsUsed: eligibility.attemptsUsed,
      effectiveMaxAttempts: eligibility.effectiveMaxAttempts,
    });

    let questionReviews: ExamQuestionReviewItemDto[] = [];
    if (reviewVisible) {
      const graded = gradeExamAttemptSnapshot({
        questionSnapshot: attempt.questionSnapshot || [],
        answers: attempt.answers || [],
        passingScorePercent,
        negativeMarkingRatio,
      });

      const evalByQId = new Map(graded.evaluatedQuestions.map((ev) => [ev.questionId, ev]));

      questionReviews = (attempt.questionSnapshot || []).map((q) => {
        const qId = q.questionId.toString();
        const ev = evalByQId.get(qId);
        return {
          questionId: qId,
          order: q.order,
          type: q.type,
          prompt: q.prompt,
          codeSnippet: q.codeSnippet
            ? { language: q.codeSnippet.language, code: q.codeSnippet.code }
            : null,
          options: (q.options || []).map((o) => ({ id: o.id, text: o.text })),
          points: q.points,
          earnedPoints: ev?.earnedPoints ?? 0,
          selectedOptionIds: ev?.selectedOptionIds ?? [],
          correctOptionIds: q.correctOptionIds || [],
          isCorrect: ev?.isCorrect ?? false,
          isUnanswered: ev?.isUnanswered ?? true,
          flagged: ev?.flagged ?? false,
          explanation: q.explanation ?? null,
          lessonId: q.lessonId ? q.lessonId.toString() : null,
          lessonTitle: q.lessonTitle ?? null,
          lessonSlug: q.lessonSlug ?? null,
        };
      });
    }

    const studentInfo =
      isAdminViewer && studentDoc
        ? {
            userId: studentDoc._id.toString(),
            fullName:
              [studentDoc.firstName, studentDoc.lastName].filter(Boolean).join(' ').trim() ||
              'کاربر تکا',
            phoneMasked: maskPhoneNumber(studentDoc.phoneE164 || ''),
          }
        : undefined;

    return {
      mode: 'finalized',
      attemptId: attempt._id.toString(),
      examId: attempt.examId.toString(),
      examTitle: exam?.title || 'آزمون دوره',
      examType: exam?.examType || 'chapter',
      courseId: attempt.courseId.toString(),
      courseSlug: course?.slug || '',
      courseTitle: course?.title || 'دوره تکا',
      attemptNumber: attempt.attemptNumber,
      status: attempt.status === 'timed_out' ? 'timed_out' : 'submitted',
      startedAt: toSafeIso(attempt.startedAt),
      expiresAt: toSafeIso(attempt.expiresAt),
      submittedAt: toSafeIso(attempt.submittedAt || attempt.updatedAt),
      timeSpentSeconds: attempt.timeSpentSeconds ?? 0,
      autoSubmittedByTimeout: Boolean(attempt.autoSubmittedByTimeout),
      durationMinutes: exam?.durationMinutes ?? 0,
      passingScorePercent,
      negativeMarkingRatio,
      reviewPolicy,
      reviewVisible,
      reviewLockedReason,
      canRetake: Boolean(eligibility.canStart),
      earnedPoints: attempt.earnedPoints ?? 0,
      totalPoints: attempt.totalPoints ?? 0,
      scorePercent: attempt.scorePercent ?? 0,
      passed: Boolean(attempt.passed),
      correctCount: attempt.correctCount ?? 0,
      wrongCount: attempt.wrongCount ?? 0,
      unansweredCount: attempt.unansweredCount ?? 0,
      totalQuestionsCount: (attempt.questionSnapshot || []).length,
      lessonBreakdown: (attempt.lessonBreakdown || []).map((lb) => ({
        lessonId: lb.lessonId ? lb.lessonId.toString() : null,
        lessonTitle: lb.lessonTitle,
        lessonSlug: lb.lessonSlug ?? null,
        totalQuestions: lb.totalQuestions,
        correctQuestions: lb.correctQuestions,
        accuracyPercent: lb.accuracyPercent,
      })),
      questionReviews,
      ...(studentInfo ? { student: studentInfo } : {}),
    };
  }

  /**
   * GET /api/account/exams (authenticate)
   * Student's exams & attempt history across all actively enrolled courses (zero N+1).
   */
  public async getAccountExams(
    userId: string,
    query: AccountExamsQuery
  ): Promise<AccountExamsResponseDto> {
    const enrollments = await enrollmentService.getActiveEnrollments(userId);
    if (enrollments.length === 0) {
      return {
        summary: {
          totalExams: 0,
          passedExamsCount: 0,
          averageBestScorePercent: 0,
          totalAttemptsCount: 0,
          inProgressCount: 0,
        },
        courses: [],
        items: [],
      };
    }

    const userObjectId = new Types.ObjectId(userId);
    const enrolledCourseIds = enrollments.map((e) => e.courseId);

    const courses = await CourseModel.find({
      _id: { $in: enrolledCourseIds },
      status: 'published',
    })
      .select({ _id: 1, title: 1, slug: 1 })
      .lean<Array<Pick<CourseRaw, '_id' | 'title' | 'slug'>>>();

    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));
    const activeCourseIds = courses.map((c) => c._id);

    const examFilter: Record<string, unknown> = {
      courseId: { $in: activeCourseIds },
      isPublished: true,
    };

    const exams = await ExamModel.find(examFilter)
      .sort({ order: 1, createdAt: 1 })
      .lean<ExamRaw[]>();

    const examIds = exams.map((e) => e._id);
    const chapterIds = Array.from(
      new Set(exams.map((e) => e.chapterId?.toString()).filter((id): id is string => Boolean(id)))
    ).map((id) => new Types.ObjectId(id));

    const now = new Date();
    const [questionCountsMap, chapters, rawAttempts, overrides, progressDocs] = await Promise.all([
      this.getActiveQuestionCountsByExamIds(examIds),
      chapterIds.length > 0
        ? ChapterModel.find({ _id: { $in: chapterIds } })
            .select({ _id: 1, title: 1 })
            .lean<Array<Pick<ChapterRaw, '_id' | 'title'>>>()
        : Promise.resolve([]),
      examIds.length > 0
        ? ExamAttemptModel.find({
            userId: userObjectId,
            examId: { $in: examIds },
          })
            .sort({ attemptNumber: -1 })
            .lean<ExamAttemptRaw[]>()
        : Promise.resolve([]),
      examIds.length > 0
        ? ExamAttemptOverrideModel.find({
            userId: userObjectId,
            examId: { $in: examIds },
          }).lean<ExamAttemptOverrideRaw[]>()
        : Promise.resolve([]),
      UserCourseProgressModel.find({
        userId: userObjectId,
        courseId: { $in: activeCourseIds },
      })
        .select({ courseId: 1, progressPercent: 1 })
        .lean<Array<Pick<UserCourseProgressRaw, 'courseId' | 'progressPercent'>>>(),
    ]);

    const syncedAttempts = await this.autoFinalizeExpiredAttempts(rawAttempts, userId, now);
    const chapterMap = new Map(chapters.map((ch) => [ch._id.toString(), ch.title]));
    const overrideMap = new Map(overrides.map((ov) => [ov.examId.toString(), ov]));
    const progressMap = new Map(
      progressDocs.map((p) => [p.courseId.toString(), Math.round(Number(p.progressPercent || 0))])
    );
    const attemptsByExam = new Map<string, ExamAttemptRaw[]>();
    for (const att of syncedAttempts) {
      const key = att.examId.toString();
      const list = attemptsByExam.get(key) || [];
      list.push(att);
      attemptsByExam.set(key, list);
    }

    let passedExamsCount = 0;
    let bestScoreSum = 0;
    let scoredExamsCount = 0;
    let totalAttemptsCount = 0;
    let inProgressCount = 0;

    const allItems: AccountExamItemDto[] = [];

    for (const exam of exams) {
      const cId = exam.courseId.toString();
      const course = courseMap.get(cId);
      if (!course) continue;

      const examAttempts = attemptsByExam.get(exam._id.toString()) || [];
      const bankCount = questionCountsMap.get(exam._id.toString()) ?? 0;
      const questionCount = computeEffectiveQuestionCount(bankCount, exam.drawCount);

      const evalRes = evaluateExamEligibility({
        exam,
        activeQuestionsCount: bankCount,
        currentCourseProgressPercent: progressMap.get(cId) ?? 0,
        attempts: examAttempts,
        override: overrideMap.get(exam._id.toString()) || null,
        now,
      });

      const finalizedAttempts = examAttempts.filter(
        (a) => a.status === 'submitted' || a.status === 'timed_out'
      );

      totalAttemptsCount += finalizedAttempts.length;
      if (evalRes.passed) passedExamsCount += 1;
      if (evalRes.inProgressAttemptId) inProgressCount += 1;
      if (evalRes.bestScorePercent !== null) {
        bestScoreSum += evalRes.bestScorePercent;
        scoredExamsCount += 1;
      }

      let derivedStatus: AccountExamItemDto['status'] = 'not_started';
      if (evalRes.inProgressAttemptId) {
        derivedStatus = 'in_progress';
      } else if (evalRes.passed) {
        derivedStatus = 'passed';
      } else if (finalizedAttempts.length > 0) {
        derivedStatus = 'failed';
      }

      const latestAttempt = finalizedAttempts[0] || examAttempts[0] || null;

      allItems.push({
        examId: exam._id.toString(),
        examTitle: exam.title,
        examType: exam.examType,
        courseId: cId,
        courseSlug: course.slug,
        courseTitle: course.title,
        chapterId: exam.chapterId ? exam.chapterId.toString() : null,
        chapterTitle: exam.chapterId ? chapterMap.get(exam.chapterId.toString()) ?? null : null,
        questionCount,
        durationMinutes: exam.durationMinutes,
        passingScorePercent: exam.passingScorePercent,
        status: derivedStatus,
        bestScorePercent: evalRes.bestScorePercent,
        attemptsUsed: evalRes.attemptsUsed,
        effectiveMaxAttempts: evalRes.effectiveMaxAttempts,
        inProgressAttemptId: evalRes.inProgressAttemptId,
        latestAttemptId: latestAttempt ? latestAttempt._id.toString() : null,
        latestAttemptAt: latestAttempt
          ? toSafeIso(latestAttempt.submittedAt || latestAttempt.startedAt)
          : null,
        cooldownEndsAt: evalRes.cooldownEndsAt ? evalRes.cooldownEndsAt.toISOString() : null,
        attempts: finalizedAttempts.map(mapAttemptHistoryItem),
      });
    }

    const filteredItems = allItems.filter((item) => {
      if (query.courseId && item.courseId !== query.courseId) return false;
      if (query.status && query.status !== 'all' && item.status !== query.status) return false;
      return true;
    });

    // Sort: in_progress first, then most recent attempt, then course/order
    filteredItems.sort((a, b) => {
      if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
      if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
      const tA = a.latestAttemptAt ? new Date(a.latestAttemptAt).getTime() : 0;
      const tB = b.latestAttemptAt ? new Date(b.latestAttemptAt).getTime() : 0;
      return tB - tA;
    });

    const coursesWithExams = Array.from(
      new Map(
        allItems.map((it) => [
          it.courseId,
          { courseId: it.courseId, courseTitle: it.courseTitle, courseSlug: it.courseSlug },
        ])
      ).values()
    );

    return {
      summary: {
        totalExams: allItems.length,
        passedExamsCount,
        averageBestScorePercent:
          scoredExamsCount > 0 ? Math.round((bestScoreSum / scoredExamsCount) * 10) / 10 : 0,
        totalAttemptsCount,
        inProgressCount,
      },
      courses: coursesWithExams,
      items: filteredItems,
    };
  }
}

export const studentExamsService = new StudentExamsService();
