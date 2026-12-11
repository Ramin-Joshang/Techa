import { Types } from 'mongoose';
import {
  ExerciseCodeBundle,
  SaveExerciseDraftRequest,
  SubmitExerciseRequest,
  AccountExercisesQuery,
  LessonExercisesResponseDto,
  LessonExerciseListItemDto,
  CourseExercisesSummaryDto,
  CourseExerciseSampleItemDto,
  StudentExerciseWorkspaceDto,
  ExerciseSolutionDto,
  AccountExercisesResponseDto,
  AccountExerciseItemDto,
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
import { AppError, BadRequestError, NotFoundError } from '../../core/errors/app-error';
import { enrollmentService, CourseNotPurchasedError } from '../learning/enrollment.service';

function cloneCodeBundle(bundle?: Partial<ExerciseCodeBundle> | null): ExerciseCodeBundle {
  return {
    html: typeof bundle?.html === 'string' ? bundle.html : '',
    css: typeof bundle?.css === 'string' ? bundle.css : '',
    js: typeof bundle?.js === 'string' ? bundle.js : '',
  };
}

function hasAnyCodeContent(bundle?: Partial<ExerciseCodeBundle> | null): boolean {
  if (!bundle) return false;
  return Boolean(
    (bundle.html && bundle.html.trim().length > 0) ||
      (bundle.css && bundle.css.trim().length > 0) ||
      (bundle.js && bundle.js.trim().length > 0)
  );
}

function hasSolutionContent(ex: ExerciseRaw): boolean {
  return (
    hasAnyCodeContent(ex.solutionCode) ||
    Boolean(ex.solutionExplanation && ex.solutionExplanation.trim().length > 0)
  );
}

function getLatestReviewMeta(revisions: ExerciseRevisionRaw[] = []): {
  score: number | null;
  rating: number | null;
  feedbackPreview: string | null;
} {
  for (let i = revisions.length - 1; i >= 0; i--) {
    const rev = revisions[i];
    if (rev?.review) {
      return {
        score: typeof rev.review.score === 'number' ? rev.review.score : null,
        rating: typeof rev.review.rating === 'number' ? rev.review.rating : null,
        feedbackPreview: rev.review.feedback
          ? rev.review.feedback.slice(0, 160)
          : null,
      };
    }
  }
  return { score: null, rating: null, feedbackPreview: null };
}

async function mapRevisionsWithReviewers(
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

export class StudentExercisesService {
  /**
   * Verifies that an authenticated user is allowed to work on a specific published exercise:
   * requires active course enrollment (`Enrollment.status === 'active'`) OR `exercise.isFreePreview === true`.
   */
  private async loadAuthorizedExercise(
    userId: string,
    exerciseId: string
  ): Promise<{
    exercise: ExerciseRaw;
    lesson: LessonRaw;
    course: CourseRaw;
    isPurchased: boolean;
  }> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(exerciseId)) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }

    const exercise = await ExerciseModel.findOne({
      _id: new Types.ObjectId(exerciseId),
      isPublished: true,
    }).lean<ExerciseRaw | null>();

    if (!exercise) {
      throw new NotFoundError('تمرین مورد نظر یافت نشد');
    }

    const [lesson, course] = await Promise.all([
      LessonModel.findOne({ _id: exercise.lessonId, status: 'published' })
        .select({ _id: 1, courseId: 1, slug: 1, title: 1 })
        .lean<LessonRaw | null>(),
      CourseModel.findOne({ _id: exercise.courseId, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean<CourseRaw | null>(),
    ]);

    if (!lesson || !course) {
      throw new NotFoundError('درس یا دوره مرتبط با این تمرین در دسترس نیست');
    }

    const isPurchased = await enrollmentService.hasActiveCoursePurchase(userId, course._id);
    if (!isPurchased && !exercise.isFreePreview) {
      throw new CourseNotPurchasedError(
        'برای دسترسی به فضای حل تمرین و دریافت بازخورد استاد، ابتدا باید در این دوره ثبت‌نام کنید.'
      );
    }

    return { exercise, lesson, course, isPurchased };
  }

  /**
   * GET /api/lessons/:lessonId/exercises (optionalAuth)
   * - Guests & non-purchasers receive ONLY safe teaser metadata (`locked: true`), NEVER starterCode/hints/solutionCode.
   * - Signed-in users get `locked: false` on exercises where `isFreePreview === true`.
   * - Active course purchasers get full access + their submission statuses (still NEVER solutionCode).
   */
  public async getLessonExercises(
    lessonId: string,
    userId?: string
  ): Promise<LessonExercisesResponseDto> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1 })
      .lean<LessonRaw | null>();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const course = await CourseModel.findOne({
      _id: lesson.courseId,
      status: 'published',
    })
      .select({ _id: 1, slug: 1 })
      .lean<CourseRaw | null>();

    if (!course) {
      throw new NotFoundError('دوره مرتبط با این درس یافت نشد');
    }

    const isAuthenticated = Boolean(userId && Types.ObjectId.isValid(userId));
    const isPurchased = isAuthenticated
      ? await enrollmentService.hasActiveCoursePurchase(userId!, course._id)
      : false;

    const exercises = await ExerciseModel.find({
      lessonId: lesson._id,
      isPublished: true,
    })
      .select({
        _id: 1,
        courseId: 1,
        lessonId: 1,
        order: 1,
        title: 1,
        summary: 1,
        difficulty: 1,
        reviewMode: 1,
        submissionType: 1,
        isFreePreview: 1,
        hints: 1,
        checklist: 1,
      })
      .sort({ order: 1, _id: 1 })
      .lean<ExerciseRaw[]>();

    const submissionMap = new Map<string, ExerciseSubmissionRaw>();
    if (isAuthenticated && exercises.length > 0) {
      const subs = await ExerciseSubmissionModel.find({
        userId: new Types.ObjectId(userId!),
        exerciseId: { $in: exercises.map((e) => e._id) },
      }).lean<ExerciseSubmissionRaw[]>();

      for (const s of subs) {
        submissionMap.set(s.exerciseId.toString(), s);
      }
    }

    const items: LessonExerciseListItemDto[] = exercises.map((ex) => {
      const isFreePreview = Boolean(ex.isFreePreview);
      const isUnlocked = isPurchased || isFreePreview;
      const sub = isAuthenticated && isUnlocked ? submissionMap.get(ex._id.toString()) : undefined;
      const latestMeta = sub ? getLatestReviewMeta(sub.revisions) : null;

      return {
        id: ex._id.toString(),
        courseId: ex.courseId.toString(),
        lessonId: ex.lessonId.toString(),
        order: ex.order,
        title: ex.title,
        summary: ex.summary,
        difficulty: ex.difficulty,
        reviewMode: ex.reviewMode,
        submissionType: ex.submissionType,
        isFreePreview,
        locked: !isUnlocked,
        hintsCount: Array.isArray(ex.hints) ? ex.hints.length : 0,
        checklistCount: Array.isArray(ex.checklist) ? ex.checklist.length : 0,
        submission: sub
          ? {
              status: sub.status,
              currentRevision: sub.currentRevision ?? 0,
              hasUnreadFeedback: Boolean(sub.hasUnreadFeedback),
              latestSubmittedAt: sub.latestSubmittedAt
                ? new Date(sub.latestSubmittedAt).toISOString()
                : null,
              latestReviewedAt: sub.latestReviewedAt
                ? new Date(sub.latestReviewedAt).toISOString()
                : null,
              latestScore: latestMeta?.score ?? null,
              latestRating: latestMeta?.rating ?? null,
            }
          : null,
      };
    });

    return {
      lessonId: lesson._id.toString(),
      courseId: course._id.toString(),
      courseSlug: course.slug,
      isPurchased,
      isAuthenticated,
      totalCount: items.length,
      exercises: items,
    };
  }

  /**
   * GET /api/v1/public/courses/:courseSlug/exercises-summary (optionalAuth)
   * Returns aggregate exercise counts across a course, breakdown by difficulty,
   * up to 6 sample exercises (prioritizing free previews), and completion count for enrolled buyers.
   */
  public async getCourseExercisesSummary(
    courseSlug: string,
    userId?: string
  ): Promise<CourseExercisesSummaryDto> {
    const cleanSlug = (courseSlug || '').trim().toLowerCase();
    if (!cleanSlug) {
      throw new NotFoundError('دوره مورد نظر یافت نشد');
    }

    const course = await CourseModel.findOne({
      slug: cleanSlug,
      status: 'published',
    })
      .select({ _id: 1, slug: 1 })
      .lean<CourseRaw | null>();

    if (!course) {
      throw new NotFoundError('دوره مورد نظر یافت نشد');
    }

    const publishedLessons = await LessonModel.find({
      courseId: course._id,
      status: 'published',
    })
      .select({ _id: 1, slug: 1, title: 1 })
      .lean<LessonRaw[]>();

    const lessonMap = new Map(publishedLessons.map((l) => [l._id.toString(), l]));
    const publishedLessonIds = publishedLessons.map((l) => l._id);

    const exercises =
      publishedLessonIds.length > 0
        ? await ExerciseModel.find({
            courseId: course._id,
            lessonId: { $in: publishedLessonIds },
            isPublished: true,
          })
            .select({
              _id: 1,
              lessonId: 1,
              order: 1,
              title: 1,
              summary: 1,
              difficulty: 1,
              reviewMode: 1,
              isFreePreview: 1,
            })
            .sort({ isFreePreview: -1, order: 1, _id: 1 })
            .lean<ExerciseRaw[]>()
        : [];

    const byDifficulty = {
      easy: 0,
      medium: 0,
      hard: 0,
      challenge: 0,
    };
    let freePreviewCount = 0;

    for (const ex of exercises) {
      if (ex.isFreePreview) freePreviewCount++;
      if (ex.difficulty === 'easy') byDifficulty.easy++;
      else if (ex.difficulty === 'medium') byDifficulty.medium++;
      else if (ex.difficulty === 'hard') byDifficulty.hard++;
      else if (ex.difficulty === 'challenge') byDifficulty.challenge++;
    }

    const sampleExercises: CourseExerciseSampleItemDto[] = [];
    for (const ex of exercises.slice(0, 6)) {
      const lesson = lessonMap.get(ex.lessonId.toString());
      if (!lesson) continue;
      sampleExercises.push({
        id: ex._id.toString(),
        title: ex.title,
        summary: ex.summary,
        difficulty: ex.difficulty,
        reviewMode: ex.reviewMode,
        isFreePreview: Boolean(ex.isFreePreview),
        lessonId: lesson._id.toString(),
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
      });
    }

    const isAuthenticated = Boolean(userId && Types.ObjectId.isValid(userId));
    const isPurchased = isAuthenticated
      ? await enrollmentService.hasActiveCoursePurchase(userId!, course._id)
      : false;

    let completedCount = 0;
    if (isPurchased && exercises.length > 0) {
      completedCount = await ExerciseSubmissionModel.countDocuments({
        userId: new Types.ObjectId(userId!),
        exerciseId: { $in: exercises.map((e) => e._id) },
        status: { $in: ['completed', 'approved'] },
      });
    }

    return {
      courseId: course._id.toString(),
      courseSlug: course.slug,
      totalCount: exercises.length,
      freePreviewCount,
      byDifficulty,
      sampleExercises,
      isPurchased,
      completedCount,
    };
  }

  /**
   * GET /api/exercises/:exerciseId
   * Full workspace payload (NEVER includes solutionCode or solutionExplanation).
   * Marks `hasUnreadFeedback = false` when opened by the student.
   */
  public async getExerciseWorkspace(
    userId: string,
    exerciseId: string
  ): Promise<StudentExerciseWorkspaceDto> {
    const { exercise, lesson, course } = await this.loadAuthorizedExercise(userId, exerciseId);

    const userObjectId = new Types.ObjectId(userId);
    const submission = await ExerciseSubmissionModel.findOne({
      userId: userObjectId,
      exerciseId: exercise._id,
    }).lean<ExerciseSubmissionRaw | null>();

    if (submission && submission.hasUnreadFeedback) {
      await ExerciseSubmissionModel.updateOne(
        { _id: submission._id, userId: userObjectId },
        { $set: { hasUnreadFeedback: false } }
      );
    }

    const sortedHints = [...(exercise.hints || [])].sort((a, b) => a.order - b.order);
    const unlockedCount = Math.min(submission?.unlockedHintsCount ?? 0, sortedHints.length);

    const hints = sortedHints.map((hint, idx) => ({
      index: idx,
      order: hint.order,
      title: hint.title,
      unlocked: idx < unlockedCount,
      content: idx < unlockedCount ? hint.content : null,
    }));

    const currentRevision = submission?.currentRevision ?? 0;
    const status = submission?.status ?? 'not_started';
    const hasSolution = hasSolutionContent(exercise);
    const canViewSolution =
      hasSolution &&
      (exercise.reviewMode === 'self_guided' ||
        currentRevision >= 1 ||
        status === 'submitted' ||
        status === 'needs_revision' ||
        status === 'approved' ||
        status === 'completed');

    const revisions = await mapRevisionsWithReviewers(submission?.revisions || []);

    return {
      exercise: {
        id: exercise._id.toString(),
        courseId: course._id.toString(),
        courseSlug: course.slug,
        courseTitle: course.title,
        lessonId: lesson._id.toString(),
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
        order: exercise.order,
        title: exercise.title,
        summary: exercise.summary,
        description: exercise.description,
        difficulty: exercise.difficulty,
        reviewMode: exercise.reviewMode,
        submissionType: exercise.submissionType,
        isFreePreview: Boolean(exercise.isFreePreview),
        expectedOutputImage: exercise.expectedOutputImage ?? null,
        expectedOutputNote: exercise.expectedOutputNote ?? null,
        starterCode: cloneCodeBundle(exercise.starterCode),
        checklist: Array.isArray(exercise.checklist) ? exercise.checklist : [],
        hintsCount: sortedHints.length,
        hints,
        hasSolution,
        canViewSolution,
      },
      submission: {
        id: submission ? submission._id.toString() : null,
        status,
        draftCode: submission
          ? cloneCodeBundle(submission.draftCode)
          : cloneCodeBundle(exercise.starterCode),
        draftLink: submission?.draftLink ?? null,
        draftNote: submission?.draftNote ?? null,
        unlockedHintsCount: unlockedCount,
        currentRevision,
        revisions,
        latestSubmittedAt: submission?.latestSubmittedAt
          ? new Date(submission.latestSubmittedAt).toISOString()
          : null,
        latestReviewedAt: submission?.latestReviewedAt
          ? new Date(submission.latestReviewedAt).toISOString()
          : null,
        hasUnreadFeedback: false,
      },
    };
  }

  /**
   * POST /api/exercises/:exerciseId/hints/:hintIndex/unlock
   * Progressive hint unlocking (must unlock sequentially: index <= currentUnlockedCount).
   */
  public async unlockHint(
    userId: string,
    exerciseId: string,
    hintIndex: number
  ): Promise<{
    index: number;
    order: number;
    title: string;
    unlocked: true;
    content: string;
    unlockedHintsCount: number;
  }> {
    const { exercise } = await this.loadAuthorizedExercise(userId, exerciseId);
    const sortedHints = [...(exercise.hints || [])].sort((a, b) => a.order - b.order);

    if (hintIndex < 0 || hintIndex >= sortedHints.length) {
      throw new NotFoundError('راهنمای درخواستی برای این تمرین وجود ندارد');
    }

    const userObjectId = new Types.ObjectId(userId);
    const existing = await ExerciseSubmissionModel.findOne({
      userId: userObjectId,
      exerciseId: exercise._id,
    }).lean<ExerciseSubmissionRaw | null>();

    const currentUnlocked = existing?.unlockedHintsCount ?? 0;
    if (hintIndex > currentUnlocked) {
      throw new BadRequestError('لطفاً راهنماها را به ترتیب از راهنمای قبلی باز کنید');
    }

    const nextUnlockedCount = Math.max(currentUnlocked, hintIndex + 1);
    const nextStatus =
      !existing || existing.status === 'not_started' ? 'in_progress' : existing.status;

    await ExerciseSubmissionModel.findOneAndUpdate(
      { userId: userObjectId, exerciseId: exercise._id },
      {
        $set: {
          courseId: exercise.courseId,
          lessonId: exercise.lessonId,
          unlockedHintsCount: nextUnlockedCount,
          status: nextStatus,
        },
        $setOnInsert: {
          draftCode: cloneCodeBundle(exercise.starterCode),
          currentRevision: 0,
          revisions: [],
          hasUnreadFeedback: false,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );

    const hint = sortedHints[hintIndex];
    return {
      index: hintIndex,
      order: hint.order,
      title: hint.title,
      unlocked: true,
      content: hint.content,
      unlockedHintsCount: nextUnlockedCount,
    };
  }

  /**
   * PUT /api/exercises/:exerciseId/draft
   * Auto-save student sandbox code, optional link, and note.
   * Transitions `not_started` -> `in_progress`.
   */
  public async saveDraft(
    userId: string,
    exerciseId: string,
    dto: SaveExerciseDraftRequest
  ): Promise<{
    status: ExerciseSubmissionRaw['status'];
    draftCode: ExerciseCodeBundle;
    draftLink: string | null;
    draftNote: string | null;
    savedAt: string;
  }> {
    const { exercise } = await this.loadAuthorizedExercise(userId, exerciseId);
    const userObjectId = new Types.ObjectId(userId);

    const existing = await ExerciseSubmissionModel.findOne({
      userId: userObjectId,
      exerciseId: exercise._id,
    }).lean<ExerciseSubmissionRaw | null>();

    const nextStatus =
      !existing || existing.status === 'not_started' ? 'in_progress' : existing.status;

    const nextDraftCode =
      dto.draftCode !== undefined
        ? cloneCodeBundle(dto.draftCode)
        : existing
          ? cloneCodeBundle(existing.draftCode)
          : cloneCodeBundle(exercise.starterCode);

    const setFields: Record<string, unknown> = {
      courseId: exercise.courseId,
      lessonId: exercise.lessonId,
      status: nextStatus,
      draftCode: nextDraftCode,
    };

    if (dto.draftLink !== undefined) {
      setFields.draftLink = dto.draftLink;
    }
    if (dto.draftNote !== undefined) {
      setFields.draftNote = dto.draftNote;
    }

    const updated = await ExerciseSubmissionModel.findOneAndUpdate(
      { userId: userObjectId, exerciseId: exercise._id },
      {
        $set: setFields,
        $setOnInsert: {
          unlockedHintsCount: 0,
          currentRevision: 0,
          revisions: [],
          hasUnreadFeedback: false,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean<ExerciseSubmissionRaw>();

    return {
      status: updated!.status,
      draftCode: cloneCodeBundle(updated!.draftCode),
      draftLink: updated!.draftLink ?? null,
      draftNote: updated!.draftNote ?? null,
      savedAt: new Date(updated!.updatedAt || Date.now()).toISOString(),
    };
  }

  /**
   * POST /api/exercises/:exerciseId/reset-draft
   * Resets `draftCode` back to the exercise's `starterCode`.
   */
  public async resetDraft(
    userId: string,
    exerciseId: string
  ): Promise<{ draftCode: ExerciseCodeBundle; resetAt: string }> {
    const { exercise } = await this.loadAuthorizedExercise(userId, exerciseId);
    const userObjectId = new Types.ObjectId(userId);
    const starter = cloneCodeBundle(exercise.starterCode);

    const updated = await ExerciseSubmissionModel.findOneAndUpdate(
      { userId: userObjectId, exerciseId: exercise._id },
      {
        $set: {
          courseId: exercise.courseId,
          lessonId: exercise.lessonId,
          draftCode: starter,
        },
        $setOnInsert: {
          status: 'in_progress',
          unlockedHintsCount: 0,
          currentRevision: 0,
          revisions: [],
          hasUnreadFeedback: false,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean<ExerciseSubmissionRaw>();

    return {
      draftCode: cloneCodeBundle(updated?.draftCode || starter),
      resetAt: new Date().toISOString(),
    };
  }

  /**
   * POST /api/exercises/:exerciseId/complete (self_guided ONLY)
   * Marks or toggles a self-guided exercise as completed.
   */
  public async completeSelfGuided(
    userId: string,
    exerciseId: string,
    completed = true
  ): Promise<{ status: ExerciseSubmissionRaw['status']; updatedAt: string }> {
    const { exercise } = await this.loadAuthorizedExercise(userId, exerciseId);

    if (exercise.reviewMode !== 'self_guided') {
      throw new BadRequestError(
        'این تمرین از نوع بازبینی توسط استاد است و باید برای بررسی ارسال شود.'
      );
    }

    const userObjectId = new Types.ObjectId(userId);
    const nextStatus = completed ? 'completed' : 'in_progress';

    const updated = await ExerciseSubmissionModel.findOneAndUpdate(
      { userId: userObjectId, exerciseId: exercise._id },
      {
        $set: {
          courseId: exercise.courseId,
          lessonId: exercise.lessonId,
          status: nextStatus,
        },
        $setOnInsert: {
          draftCode: cloneCodeBundle(exercise.starterCode),
          unlockedHintsCount: 0,
          currentRevision: 0,
          revisions: [],
          hasUnreadFeedback: false,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean<ExerciseSubmissionRaw>();

    return {
      status: updated!.status,
      updatedAt: new Date(updated!.updatedAt || Date.now()).toISOString(),
    };
  }

  /**
   * POST /api/exercises/:exerciseId/submit (mentor_review ONLY)
   * Validates required checklist items and submission content, appends a new immutable revision,
   * increments `currentRevision`, sets status to `submitted`, and records `latestSubmittedAt`.
   */
  public async submitForMentorReview(
    userId: string,
    exerciseId: string,
    dto: SubmitExerciseRequest
  ): Promise<{
    status: 'submitted';
    currentRevision: number;
    latestSubmittedAt: string;
    revision: ExerciseRevisionDto;
  }> {
    const { exercise } = await this.loadAuthorizedExercise(userId, exerciseId);

    if (exercise.reviewMode !== 'mentor_review') {
      throw new BadRequestError(
        'این تمرین از نوع خودآموز است و نیازی به ارسال برای استاد ندارد.'
      );
    }

    const requiredChecklist = (exercise.checklist || []).map((c) => c.trim()).filter(Boolean);
    if (requiredChecklist.length > 0) {
      const checkedSet = new Set((dto.checkedRubricItems || []).map((item) => item.trim()));
      const missing = requiredChecklist.filter((item) => !checkedSet.has(item));
      if (missing.length > 0) {
        throw new BadRequestError(
          'لطفاً پیش از ارسال تمرین، تمام موارد چک‌لیست بررسی نهایی را تیک بزنید.',
          { missingChecklistItems: missing }
        );
      }
    }

    const userObjectId = new Types.ObjectId(userId);
    const existing = await ExerciseSubmissionModel.findOne({
      userId: userObjectId,
      exerciseId: exercise._id,
    }).lean<ExerciseSubmissionRaw | null>();

    const finalCode =
      dto.code !== undefined
        ? cloneCodeBundle(dto.code)
        : existing
          ? cloneCodeBundle(existing.draftCode)
          : cloneCodeBundle(exercise.starterCode);

    const finalLink =
      dto.externalLink !== undefined ? dto.externalLink : (existing?.draftLink ?? null);
    const finalNote =
      dto.studentNote !== undefined ? dto.studentNote : (existing?.draftNote ?? null);

    if (exercise.submissionType === 'sandbox' && !hasAnyCodeContent(finalCode)) {
      throw new BadRequestError('لطفاً پیش از ارسال، کد پاسخ خود را در ویرایشگر وارد کنید.');
    }
    if (exercise.submissionType === 'link' && !finalLink) {
      throw new BadRequestError('لطفاً لینک گیت‌هاب یا دمو را پیش از ارسال وارد کنید.');
    }
    if (exercise.submissionType === 'both' && !hasAnyCodeContent(finalCode) && !finalLink) {
      throw new BadRequestError('لطفاً کد پاسخ یا لینک پروژه را پیش از ارسال وارد کنید.');
    }

    const nextRevisionNumber = (existing?.currentRevision ?? 0) + 1;
    const now = new Date();

    const newRevision: ExerciseRevisionRaw = {
      revisionNumber: nextRevisionNumber,
      submittedAt: now,
      code: finalCode,
      externalLink: finalLink,
      studentNote: finalNote,
      checkedRubricItems: requiredChecklist,
      review: null,
    };

    await ExerciseSubmissionModel.findOneAndUpdate(
      { userId: userObjectId, exerciseId: exercise._id },
      {
        $set: {
          courseId: exercise.courseId,
          lessonId: exercise.lessonId,
          status: 'submitted',
          draftCode: finalCode,
          draftLink: finalLink,
          draftNote: finalNote,
          currentRevision: nextRevisionNumber,
          latestSubmittedAt: now,
          hasUnreadFeedback: false,
        },
        $push: {
          revisions: newRevision,
        },
        $setOnInsert: {
          unlockedHintsCount: 0,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );

    return {
      status: 'submitted',
      currentRevision: nextRevisionNumber,
      latestSubmittedAt: now.toISOString(),
      revision: {
        revisionNumber: nextRevisionNumber,
        submittedAt: now.toISOString(),
        code: finalCode,
        externalLink: finalLink,
        studentNote: finalNote,
        checkedRubricItems: requiredChecklist,
        review: null,
      },
    };
  }

  /**
   * GET /api/exercises/:exerciseId/solution
   * Dedicated protected endpoint for standard solution code & explanation.
   * - self_guided: available to authorized users at any time.
   * - mentor_review: strictly locked until the student submits at least 1 revision.
   */
  public async getSolution(userId: string, exerciseId: string): Promise<ExerciseSolutionDto> {
    const { exercise } = await this.loadAuthorizedExercise(userId, exerciseId);

    if (exercise.reviewMode === 'mentor_review') {
      const submission = await ExerciseSubmissionModel.findOne({
        userId: new Types.ObjectId(userId),
        exerciseId: exercise._id,
      })
        .select({ currentRevision: 1, status: 1 })
        .lean<ExerciseSubmissionRaw | null>();

      const unlocked =
        submission &&
        (submission.currentRevision >= 1 ||
          submission.status === 'submitted' ||
          submission.status === 'needs_revision' ||
          submission.status === 'approved' ||
          submission.status === 'completed');

      if (!unlocked) {
        throw new AppError(
          'در تمرین‌های با بازبینی استاد، مشاهده راه‌حل استاندارد پس از اولین ارسال پاسخ فعال می‌شود.',
          403,
          'SOLUTION_LOCKED',
          true
        );
      }
    }

    return {
      exerciseId: exercise._id.toString(),
      solutionCode: cloneCodeBundle(exercise.solutionCode),
      solutionExplanation: exercise.solutionExplanation ?? null,
    };
  }

  /**
   * GET /api/account/exercises
   * Lists the student's started/submitted/reviewed exercises across purchased courses
   * (and any started free-preview exercises), along with unreadFeedbackCount and summary counts.
   */
  public async getAccountExercises(
    userId: string,
    query: AccountExercisesQuery
  ): Promise<AccountExercisesResponseDto> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new NotFoundError('کاربر یافت نشد');
    }

    const userObjectId = new Types.ObjectId(userId);
    const activeEnrollments = await enrollmentService.getActiveEnrollments(userObjectId);
    const enrolledCourseIds = new Set(activeEnrollments.map((e) => e.courseId.toString()));

    const allSubmissions = await ExerciseSubmissionModel.find({
      userId: userObjectId,
    })
      .sort({ hasUnreadFeedback: -1, updatedAt: -1 })
      .lean<ExerciseSubmissionRaw[]>();

    if (allSubmissions.length === 0) {
      return {
        items: [],
        unreadFeedbackCount: 0,
        summary: {
          total: 0,
          completedCount: 0,
          approvedCount: 0,
          submittedCount: 0,
          needsRevisionCount: 0,
          inProgressCount: 0,
        },
        pagination: {
          page: query.page,
          limit: query.limit,
          totalItems: 0,
          totalPages: 0,
        },
      };
    }

    const exerciseIds = Array.from(new Set(allSubmissions.map((s) => s.exerciseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const lessonIds = Array.from(new Set(allSubmissions.map((s) => s.lessonId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const courseIds = Array.from(new Set(allSubmissions.map((s) => s.courseId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [exercises, lessons, courses] = await Promise.all([
      ExerciseModel.find({ _id: { $in: exerciseIds }, isPublished: true })
        .select({ _id: 1, title: 1, summary: 1, difficulty: 1, reviewMode: 1, isFreePreview: 1 })
        .lean<ExerciseRaw[]>(),
      LessonModel.find({ _id: { $in: lessonIds }, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean<LessonRaw[]>(),
      CourseModel.find({ _id: { $in: courseIds }, status: 'published' })
        .select({ _id: 1, slug: 1, title: 1 })
        .lean<CourseRaw[]>(),
    ]);

    const exerciseMap = new Map(exercises.map((e) => [e._id.toString(), e]));
    const lessonMap = new Map(lessons.map((l) => [l._id.toString(), l]));
    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

    const accessibleSubmissions: Array<{
      sub: ExerciseSubmissionRaw;
      ex: ExerciseRaw;
      lesson: LessonRaw;
      course: CourseRaw;
    }> = [];

    for (const sub of allSubmissions) {
      const ex = exerciseMap.get(sub.exerciseId.toString());
      const lesson = lessonMap.get(sub.lessonId.toString());
      const course = courseMap.get(sub.courseId.toString());
      if (!ex || !lesson || !course) continue;
      if (!enrolledCourseIds.has(course._id.toString()) && !ex.isFreePreview) continue;
      accessibleSubmissions.push({ sub, ex, lesson, course });
    }

    const summary = {
      total: accessibleSubmissions.length,
      completedCount: 0,
      approvedCount: 0,
      submittedCount: 0,
      needsRevisionCount: 0,
      inProgressCount: 0,
    };
    let unreadFeedbackCount = 0;

    for (const entry of accessibleSubmissions) {
      if (entry.sub.hasUnreadFeedback) unreadFeedbackCount++;
      if (entry.sub.status === 'completed') summary.completedCount++;
      else if (entry.sub.status === 'approved') summary.approvedCount++;
      else if (entry.sub.status === 'submitted') summary.submittedCount++;
      else if (entry.sub.status === 'needs_revision') summary.needsRevisionCount++;
      else if (entry.sub.status === 'in_progress') summary.inProgressCount++;
    }

    const filtered = accessibleSubmissions.filter(({ sub, ex, course }) => {
      if (query.courseId && course._id.toString() !== query.courseId) return false;
      if (query.status !== 'all' && sub.status !== query.status) return false;
      if (query.difficulty !== 'all' && ex.difficulty !== query.difficulty) return false;
      return true;
    });

    const totalItems = filtered.length;
    const totalPages = Math.ceil(totalItems / query.limit) || 0;
    const start = (query.page - 1) * query.limit;
    const pageSlice = filtered.slice(start, start + query.limit);

    const items: AccountExerciseItemDto[] = pageSlice.map(({ sub, ex, lesson, course }) => {
      const latestMeta = getLatestReviewMeta(sub.revisions);
      return {
        submissionId: sub._id.toString(),
        exerciseId: ex._id.toString(),
        exerciseTitle: ex.title,
        exerciseSummary: ex.summary,
        difficulty: ex.difficulty,
        reviewMode: ex.reviewMode,
        isFreePreview: Boolean(ex.isFreePreview),
        isCoursePurchased: enrolledCourseIds.has(course._id.toString()),
        courseId: course._id.toString(),
        courseSlug: course.slug,
        courseTitle: course.title,
        lessonId: lesson._id.toString(),
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
        lessonUrl: `/docs/${course.slug}/${lesson.slug}?exercise=${ex._id.toString()}`,
        status: sub.status,
        currentRevision: sub.currentRevision ?? 0,
        hasUnreadFeedback: Boolean(sub.hasUnreadFeedback),
        latestSubmittedAt: sub.latestSubmittedAt
          ? new Date(sub.latestSubmittedAt).toISOString()
          : null,
        latestReviewedAt: sub.latestReviewedAt
          ? new Date(sub.latestReviewedAt).toISOString()
          : null,
        latestScore: latestMeta.score,
        latestRating: latestMeta.rating,
        latestFeedbackPreview: latestMeta.feedbackPreview,
        updatedAt: new Date(sub.updatedAt).toISOString(),
      };
    });

    return {
      items,
      unreadFeedbackCount,
      summary,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages,
      },
    };
  }
}

export const studentExercisesService = new StudentExercisesService();
