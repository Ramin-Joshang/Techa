import crypto from 'crypto';
import { Types } from 'mongoose';
import {
  AccountInterviewsResponseDto,
  AdminBulkImportItemSchema,
  AdminBulkImportResultDto,
  AdminCreateInterviewQuestionInput,
  AdminGraduatesListQuery,
  AdminGraduatesListResponseDto,
  AdminInterviewAnalyticsDto,
  AdminInterviewListQuery,
  AdminInterviewListResponseDto,
  AdminInterviewQuestionDto,
  AdminUpdateInterviewQuestionInput,
  AdminUpdateUserInterviewAccessInput,
  CourseInterviewsSummaryDto,
  INTERVIEW_CATEGORIES,
  INTERVIEW_DEMO_QUESTION_COUNT,
  INTERVIEW_PHASES,
  InterviewCategory,
  InterviewCategorySummaryDto,
  InterviewListQuestionsQuery,
  InterviewListQuestionsResponseDto,
  InterviewPhase,
  InterviewPhaseSummaryDto,
  InterviewQuestionDetailDto,
  InterviewQuestionListItemDto,
  InterviewQuestionNeighborDto,
  InterviewSandboxCodeDto,
  InterviewUpdateProgressInput,
  LessonInterviewItemDto,
  MockInterviewEligibilityDto,
  MockInterviewItemQuestionDto,
  MockInterviewRateInput,
  MockInterviewSessionDto,
  MockInterviewSessionItemDto,
  MockInterviewStartInput,
  MockWeakCategoryDto,
  UserInterviewAccessDto,
  UserInterviewProgressDto,
} from '@techa/shared';
import {
  InterviewQuestionModel,
  InterviewQuestionRaw,
  InterviewSandboxCodeRaw,
} from '../../models/interview-question.model';
import {
  UserInterviewProgressModel,
  UserInterviewProgressRaw,
} from '../../models/user-interview-progress.model';
import {
  MockInterviewSessionModel,
  MockInterviewSessionRaw,
} from '../../models/mock-interview-session.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { UserModel } from '../../models/user.model';
import { escapeRegex } from '../../core/utils/regex';
import { isDatabaseConnected } from '../../core/database/database-status';
import {
  BadRequestError,
  ConflictError,
  DatabaseUnavailableError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/app-error';
import { maskPhoneNumber } from '../auth/auth.security';
import { notificationService } from '../notifications/notification.service';
import {
  buildCourseRefForUser,
  CourseMetadataEntry,
  evaluateQuestionAccessFromContext,
  InterviewActorContext,
  RequiredInterviewActorContext,
  interviewAccessService,
  isInterviewStaffRoles,
  serializeUserInterviewAccess,
  UserInterviewContext,
} from './interview-access.service';

function ensureDbConnected(): void {
  if (!isDatabaseConnected()) {
    throw new DatabaseUnavailableError('پایگاه داده در حال حاضر در دسترس نیست.');
  }
}

function isValidObjectIdString(id: string): boolean {
  return typeof id === 'string' && Types.ObjectId.isValid(id) && new Types.ObjectId(id).toString() === id;
}

function normalizeSandboxCode(
  code?: InterviewSandboxCodeRaw | null
): InterviewSandboxCodeDto | null {
  if (!code) return null;
  const html = typeof code.html === 'string' ? code.html : '';
  const css = typeof code.css === 'string' ? code.css : '';
  const js = typeof code.js === 'string' ? code.js : '';
  if (!html && !css && !js) return null;
  return { html, css, js };
}

function slugifyTitle(title: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72)
    .replace(/^-+|-+$/g, '');
  const suffix = crypto.randomBytes(3).toString('hex');
  return ascii && ascii.length >= 3 ? `${ascii}-${suffix}` : `interview-${suffix}`;
}

function truncateExcerpt(text: string | null | undefined, maxLen = 140): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function serializeProgress(raw?: UserInterviewProgressRaw | null): UserInterviewProgressDto {
  if (!raw) {
    return {
      status: 'unseen',
      isBookmarked: false,
      personalNote: null,
      lastDraftCode: null,
      reviewedAt: null,
    };
  }
  return {
    status: raw.status || 'unseen',
    isBookmarked: Boolean(raw.isBookmarked),
    personalNote: raw.personalNote ?? null,
    lastDraftCode: normalizeSandboxCode(raw.lastDraftCode),
    reviewedAt: raw.reviewedAt ? new Date(raw.reviewedAt).toISOString() : null,
  };
}

function formatUserDisplayName(user: {
  firstName?: string | null;
  lastName?: string | null;
  phoneE164?: string | null;
}): string {
  const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  return user.phoneE164 ? maskPhoneNumber(user.phoneE164) : 'کاربر تکا';
}

export class InterviewService {
  private async generateUniqueSlug(title: string, requestedSlug?: string): Promise<string> {
    if (requestedSlug) {
      const normalized = requestedSlug.trim().toLowerCase();
      const exists = await InterviewQuestionModel.exists({ slug: normalized });
      if (exists) {
        throw new ConflictError('این اسلاگ قبلاً برای سوال دیگری ثبت شده است.');
      }
      return normalized;
    }

    for (let i = 0; i < 6; i++) {
      const candidate = slugifyTitle(title);
      const exists = await InterviewQuestionModel.exists({ slug: candidate });
      if (!exists) return candidate;
    }
    return `interview-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  }

  private mapQuestionToListItem(
    q: InterviewQuestionRaw,
    ctx: UserInterviewContext,
    courseMap: Map<string, CourseMetadataEntry>,
    progressMap: Map<string, UserInterviewProgressRaw>
  ): InterviewQuestionListItemDto {
    const evalRes = evaluateQuestionAccessFromContext(q, ctx, courseMap);
    const relatedCourses = (q.relatedCourseIds || [])
      .map((cid) => courseMap.get(cid.toString()))
      .filter((c): c is CourseMetadataEntry => Boolean(c))
      .map((c) => buildCourseRefForUser(c, ctx));

    const prog = progressMap.get(q._id.toString());

    return {
      id: q._id.toString(),
      slug: q.slug,
      title: q.title,
      summary: q.summary || '',
      category: q.category,
      phase: q.phase,
      seniority: q.seniority,
      questionType: q.questionType,
      accessPolicy: q.accessPolicy,
      minCourseProgressPercent: q.minCourseProgressPercent || 0,
      requireFinalExamPass: Boolean(q.requireFinalExamPass),
      tags: q.tags || [],
      isHot: Boolean(q.isHot),
      prompt: q.prompt,
      codeSnippet: q.codeSnippet ? { language: q.codeSnippet.language, code: q.codeSnippet.code } : null,
      // Strict zero-leak: never return quickAnswer30s preview when locked
      quickAnswer30sPreview: evalRes.hasAccess ? truncateExcerpt(q.quickAnswer30s, 140) : null,
      relatedCourses,
      viewsCount: q.viewsCount || 0,
      masteredCount: q.masteredCount || 0,
      needsReviewCount: q.needsReviewCount || 0,
      locked: evalRes.locked,
      unlockGuidance: evalRes.unlockGuidance,
      userProgress: ctx.isAuthenticated
        ? {
            status: prog?.status || 'unseen',
            isBookmarked: Boolean(prog?.isBookmarked),
          }
        : null,
      createdAt: new Date(q.createdAt).toISOString(),
      updatedAt: new Date(q.updatedAt).toISOString(),
    };
  }

  // ===========================================================================
  // 1. Public & Student Question Bank Listing / Detail / Progress
  // ===========================================================================

  public async listQuestions(
    query: InterviewListQuestionsQuery,
    actor?: InterviewActorContext | null
  ): Promise<InterviewListQuestionsResponseDto> {
    ensureDbConnected();

    // Load all published question skeletons once for summary counts + access evaluation (zero N+1)
    const allPublished = await InterviewQuestionModel.find(
      { isPublished: true },
      {
        _id: 1,
        slug: 1,
        category: 1,
        phase: 1,
        accessPolicy: 1,
        minCourseProgressPercent: 1,
        requireFinalExamPass: 1,
        relatedCourseIds: 1,
      }
    ).lean<InterviewQuestionRaw[]>();

    const allCourseIds: Types.ObjectId[] = [];
    for (const q of allPublished) {
      for (const cid of q.relatedCourseIds || []) {
        allCourseIds.push(cid);
      }
    }

    const ctx = await interviewAccessService.loadUserContext(actor, allCourseIds);
    const courseMap = await interviewAccessService.loadCourseMetadataMap(
      allCourseIds,
      ctx.publishedFinalExamCourseIds
    );

    const progressMap = new Map<string, UserInterviewProgressRaw>();
    if (ctx.isAuthenticated && ctx.userId) {
      const progressDocs = await UserInterviewProgressModel.find({
        userId: new Types.ObjectId(ctx.userId),
      }).lean<UserInterviewProgressRaw[]>();
      for (const p of progressDocs) {
        progressMap.set(p.questionId.toString(), p);
      }
    }

    // Build phase & category summaries + user overall summary
    const phaseCounts = new Map<InterviewPhase, InterviewPhaseSummaryDto>();
    for (const ph of INTERVIEW_PHASES) {
      phaseCounts.set(ph, {
        phase: ph,
        totalCount: 0,
        unlockedCount: 0,
        masteredCount: 0,
        needsReviewCount: 0,
      });
    }

    const categoryCounts = new Map<InterviewCategory, InterviewCategorySummaryDto>();
    for (const cat of INTERVIEW_CATEGORIES) {
      categoryCounts.set(cat, { category: cat, totalCount: 0, masteredCount: 0 });
    }

    let totalUnlocked = 0;
    let totalMastered = 0;
    let totalNeedsReview = 0;
    let totalBookmarked = 0;

    for (const q of allPublished) {
      const evalRes = evaluateQuestionAccessFromContext(q, ctx, courseMap);
      const prog = progressMap.get(q._id.toString());
      const pEntry = phaseCounts.get(q.phase);
      if (pEntry) {
        pEntry.totalCount += 1;
        if (evalRes.hasAccess) pEntry.unlockedCount += 1;
        if (prog?.status === 'mastered') pEntry.masteredCount += 1;
        if (prog?.status === 'needs_review') pEntry.needsReviewCount += 1;
      }
      const cEntry = categoryCounts.get(q.category);
      if (cEntry) {
        cEntry.totalCount += 1;
        if (prog?.status === 'mastered') cEntry.masteredCount += 1;
      }
      if (evalRes.hasAccess) totalUnlocked += 1;
      if (prog?.status === 'mastered') totalMastered += 1;
      if (prog?.status === 'needs_review') totalNeedsReview += 1;
      if (prog?.isBookmarked) totalBookmarked += 1;
    }

    // Build filtered query
    const filter: Record<string, unknown> = { isPublished: true };
    if (query.category && query.category !== 'all') filter.category = query.category;
    if (query.phase && query.phase !== 'all') filter.phase = query.phase;
    if (query.seniority && query.seniority !== 'all') filter.seniority = query.seniority;
    if (query.questionType && query.questionType !== 'all') filter.questionType = query.questionType;
    if (query.accessPolicy && query.accessPolicy !== 'all') filter.accessPolicy = query.accessPolicy;
    if (query.isHot !== undefined) filter.isHot = query.isHot;
    if (query.relatedCourseId) filter.relatedCourseIds = new Types.ObjectId(query.relatedCourseId);

    if (query.search && query.search.trim().length > 0) {
      const rx = new RegExp(escapeRegex(query.search.trim().slice(0, 80)), 'i');
      filter.$or = [
        { title: { $regex: rx } },
        { summary: { $regex: rx } },
        { prompt: { $regex: rx } },
        { tags: { $in: [rx] } },
      ];
    }

    if (query.userStatus && query.userStatus !== 'all') {
      if (!ctx.isAuthenticated) {
        // Guests have no personal statuses
        return {
          items: [],
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0, hasMore: false },
          phaseSummary: INTERVIEW_PHASES.map((ph) => phaseCounts.get(ph)!),
          categorySummary: INTERVIEW_CATEGORIES.map((c) => categoryCounts.get(c)!).filter(
            (c) => c.totalCount > 0
          ),
          userSummary: {
            isAuthenticated: false,
            hasFullAccess: false,
            isInternshipGraduate: false,
            totalQuestions: allPublished.length,
            unlockedCount: totalUnlocked,
            masteredCount: 0,
            needsReviewCount: 0,
            bookmarkedCount: 0,
            readinessPercent: 0,
          },
        };
      }

      if (query.userStatus === 'bookmarked') {
        const ids = Array.from(progressMap.values())
          .filter((p) => p.isBookmarked)
          .map((p) => p.questionId);
        filter._id = { $in: ids };
      } else if (query.userStatus === 'mastered') {
        const ids = Array.from(progressMap.values())
          .filter((p) => p.status === 'mastered')
          .map((p) => p.questionId);
        filter._id = { $in: ids };
      } else if (query.userStatus === 'needs_review') {
        const ids = Array.from(progressMap.values())
          .filter((p) => p.status === 'needs_review')
          .map((p) => p.questionId);
        filter._id = { $in: ids };
      } else if (query.userStatus === 'unseen') {
        const touchedIds = Array.from(progressMap.values())
          .filter((p) => p.status === 'mastered' || p.status === 'needs_review')
          .map((p) => p.questionId);
        if (touchedIds.length > 0) {
          filter._id = { $nin: touchedIds };
        }
      }
    }

    let sortObj: Record<string, 1 | -1>;
    switch (query.sort) {
      case 'hot':
        sortObj = { isHot: -1, viewsCount: -1, order: 1 };
        break;
      case 'latest':
        sortObj = { createdAt: -1 };
        break;
      case 'popular':
        sortObj = { viewsCount: -1, masteredCount: -1 };
        break;
      case 'recommended':
      default:
        sortObj = { phase: 1, order: 1, isHot: -1, createdAt: -1 };
        break;
    }

    const skip = (query.page - 1) * query.limit;
    const [itemsRaw, total] = await Promise.all([
      InterviewQuestionModel.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(query.limit)
        .lean<InterviewQuestionRaw[]>(),
      InterviewQuestionModel.countDocuments(filter),
    ]);

    const items = itemsRaw.map((q) => this.mapQuestionToListItem(q, ctx, courseMap, progressMap));
    const totalPages = Math.ceil(total / query.limit);
    const readinessPercent =
      allPublished.length > 0 ? Math.round((totalMastered / allPublished.length) * 100) : 0;

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasMore: query.page < totalPages,
      },
      phaseSummary: INTERVIEW_PHASES.map((ph) => phaseCounts.get(ph)!),
      categorySummary: INTERVIEW_CATEGORIES.map((c) => categoryCounts.get(c)!).filter(
        (c) => c.totalCount > 0
      ),
      userSummary: {
        isAuthenticated: ctx.isAuthenticated,
        hasFullAccess: ctx.isStaff || ctx.hasGlobalFullAccess,
        isInternshipGraduate: ctx.interviewAccess.isInternshipGraduate,
        totalQuestions: allPublished.length,
        unlockedCount: totalUnlocked,
        masteredCount: totalMastered,
        needsReviewCount: totalNeedsReview,
        bookmarkedCount: totalBookmarked,
        readinessPercent,
      },
    };
  }

  public async getQuestionBySlug(
    slugOrId: string,
    actor?: InterviewActorContext | null
  ): Promise<InterviewQuestionDetailDto> {
    ensureDbConnected();

    const staff = isInterviewStaffRoles(actor?.roles);
    const filter: Record<string, unknown> = isValidObjectIdString(slugOrId)
      ? { _id: new Types.ObjectId(slugOrId) }
      : { slug: slugOrId.trim().toLowerCase() };

    if (!staff) {
      filter.isPublished = true;
    }

    const question = await InterviewQuestionModel.findOne(filter).lean<InterviewQuestionRaw | null>();
    if (!question) {
      throw new NotFoundError('سوال مصاحبه مورد نظر یافت نشد.');
    }

    const { context: ctx, courseMap, evaluations } =
      await interviewAccessService.evaluateUserInterviewAccess(actor, [question]);
    const evalRes = evaluations.get(question._id.toString())!;

    // Increment view counter asynchronously (non-blocking)
    void InterviewQuestionModel.updateOne({ _id: question._id }, { $inc: { viewsCount: 1 } }).catch(
      () => undefined
    );

    const [progressDoc, relatedLessonRaw, neighborsRaw] = await Promise.all([
      ctx.isAuthenticated && ctx.userId
        ? UserInterviewProgressModel.findOne({
            userId: new Types.ObjectId(ctx.userId),
            questionId: question._id,
          }).lean<UserInterviewProgressRaw | null>()
        : Promise.resolve(null),
      question.relatedLessonId
        ? LessonModel.findById(question.relatedLessonId, {
            _id: 1,
            slug: 1,
            title: 1,
            courseId: 1,
          }).lean<LessonRaw | null>()
        : Promise.resolve(null),
      InterviewQuestionModel.find(
        {
          isPublished: true,
          phase: question.phase,
          category: question.category,
        },
        {
          _id: 1,
          slug: 1,
          title: 1,
          phase: 1,
          accessPolicy: 1,
          minCourseProgressPercent: 1,
          requireFinalExamPass: 1,
          relatedCourseIds: 1,
          order: 1,
          createdAt: 1,
        }
      )
        .sort({ order: 1, createdAt: 1 })
        .limit(100)
        .lean<InterviewQuestionRaw[]>(),
    ]);

    let relatedLesson: InterviewQuestionDetailDto['relatedLesson'] = null;
    if (relatedLessonRaw) {
      let lessonCourse = courseMap.get(relatedLessonRaw.courseId.toString());
      if (!lessonCourse) {
        const extraCourse = await CourseModel.findById(relatedLessonRaw.courseId, {
          _id: 1,
          slug: 1,
          title: 1,
        }).lean<CourseRaw | null>();
        if (extraCourse) {
          lessonCourse = {
            id: extraCourse._id.toString(),
            slug: extraCourse.slug,
            title: extraCourse.title,
            isFree: true,
            effectivePrice: 0,
            thumbnailUrl: null,
            hasPublishedFinalExam: false,
          };
        }
      }
      if (lessonCourse) {
        relatedLesson = {
          id: relatedLessonRaw._id.toString(),
          slug: relatedLessonRaw.slug,
          title: relatedLessonRaw.title,
          courseId: lessonCourse.id,
          courseSlug: lessonCourse.slug,
          courseTitle: lessonCourse.title,
        };
      }
    }

    const neighborIndex = neighborsRaw.findIndex((n) => n._id.toString() === question._id.toString());
    const mapNeighbor = (n?: InterviewQuestionRaw): InterviewQuestionNeighborDto | null => {
      if (!n) return null;
      const nEval = evaluateQuestionAccessFromContext(n, ctx, courseMap);
      return {
        slug: n.slug,
        title: n.title,
        phase: n.phase,
        locked: nEval.locked,
      };
    };

    const relatedCourses = (question.relatedCourseIds || [])
      .map((cid) => courseMap.get(cid.toString()))
      .filter((c): c is CourseMetadataEntry => Boolean(c))
      .map((c) => buildCourseRefForUser(c, ctx));

    const baseDto: InterviewQuestionDetailDto = {
      id: question._id.toString(),
      slug: question.slug,
      title: question.title,
      summary: question.summary || '',
      category: question.category,
      phase: question.phase,
      seniority: question.seniority,
      questionType: question.questionType,
      accessPolicy: question.accessPolicy,
      minCourseProgressPercent: question.minCourseProgressPercent || 0,
      requireFinalExamPass: Boolean(question.requireFinalExamPass),
      tags: question.tags || [],
      isHot: Boolean(question.isHot),
      order: question.order || 0,
      prompt: question.prompt,
      codeSnippet: question.codeSnippet
        ? { language: question.codeSnippet.language, code: question.codeSnippet.code }
        : null,
      starterCode: normalizeSandboxCode(question.starterCode),
      relatedCourses,
      relatedLesson,
      viewsCount: (question.viewsCount || 0) + 1,
      masteredCount: question.masteredCount || 0,
      needsReviewCount: question.needsReviewCount || 0,
      locked: evalRes.locked,
      unlockGuidance: evalRes.unlockGuidance,
      userProgress: ctx.isAuthenticated ? serializeProgress(progressDoc) : null,
      prevQuestion: neighborIndex > 0 ? mapNeighbor(neighborsRaw[neighborIndex - 1]) : null,
      nextQuestion:
        neighborIndex >= 0 && neighborIndex < neighborsRaw.length - 1
          ? mapNeighbor(neighborsRaw[neighborIndex + 1])
          : null,
      createdAt: new Date(question.createdAt).toISOString(),
      updatedAt: new Date(question.updatedAt).toISOString(),
    };

    // Strict Server-Side Paywall: attach protected 4-part answer fields ONLY when unlocked
    if (evalRes.hasAccess) {
      baseDto.quickAnswer30s = question.quickAnswer30s || '';
      baseDto.deepExplanation = question.deepExplanation || '';
      baseDto.followUpTraps = (question.followUpTraps || []).map((t) => ({
        question: t.question,
        idealAnswer: t.idealAnswer,
      }));
      baseDto.commonMistakes = question.commonMistakes || [];
      baseDto.expectedOutput = question.expectedOutput ?? null;
      baseDto.solutionCode = normalizeSandboxCode(question.solutionCode);
    }

    return baseDto;
  }

  public async updateQuestionProgress(
    questionId: string,
    input: InterviewUpdateProgressInput,
    actor: RequiredInterviewActorContext
  ): Promise<{
    progress: UserInterviewProgressDto;
    masteredCount: number;
    needsReviewCount: number;
  }> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId)) {
      throw new NotFoundError('سوال مصاحبه مورد نظر یافت نشد.');
    }

    const question = await InterviewQuestionModel.findById(questionId).lean<InterviewQuestionRaw | null>();
    if (!question || (!isInterviewStaffRoles(actor.roles) && !question.isPublished)) {
      throw new NotFoundError('سوال مصاحبه مورد نظر یافت نشد.');
    }

    // Ensure user has access to track progress / save drafts on locked paid items
    const { evaluations } = await interviewAccessService.evaluateUserInterviewAccess(actor, [
      question,
    ]);
    const evalRes = evaluations.get(question._id.toString())!;
    if (!evalRes.hasAccess && (input.status !== undefined || input.lastDraftCode !== undefined)) {
      throw new ForbiddenError(
        'برای ثبت تسلط یا ذخیره کد تمرین روی این سوال، ابتدا باید دسترسی آن را باز کنید.'
      );
    }

    const userObjId = new Types.ObjectId(actor.userId);
    const existing = await UserInterviewProgressModel.findOne({
      userId: userObjId,
      questionId: question._id,
    });

    const prevStatus = existing?.status || 'unseen';
    const nextStatus = input.status ?? prevStatus;
    const now = new Date();

    const updated = await UserInterviewProgressModel.findOneAndUpdate(
      { userId: userObjId, questionId: question._id },
      {
        $set: {
          status: nextStatus,
          ...(input.isBookmarked !== undefined ? { isBookmarked: input.isBookmarked } : {}),
          ...(input.personalNote !== undefined ? { personalNote: input.personalNote } : {}),
          ...(input.lastDraftCode !== undefined
            ? {
                lastDraftCode: input.lastDraftCode
                  ? {
                      html: input.lastDraftCode.html || '',
                      css: input.lastDraftCode.css || '',
                      js: input.lastDraftCode.js || '',
                    }
                  : null,
              }
            : {}),
          ...(input.status !== undefined ? { reviewedAt: now } : {}),
        },
        $setOnInsert: {
          userId: userObjId,
          questionId: question._id,
        },
      },
      { upsert: true, new: true }
    ).lean<UserInterviewProgressRaw>();

    // Atomically adjust denormalized counters if status changed
    let masteredDelta = 0;
    let needsReviewDelta = 0;
    if (prevStatus !== nextStatus) {
      if (prevStatus === 'mastered') masteredDelta -= 1;
      if (prevStatus === 'needs_review') needsReviewDelta -= 1;
      if (nextStatus === 'mastered') masteredDelta += 1;
      if (nextStatus === 'needs_review') needsReviewDelta += 1;
    }

    let masteredCount = question.masteredCount || 0;
    let needsReviewCount = question.needsReviewCount || 0;

    if (masteredDelta !== 0 || needsReviewDelta !== 0) {
      const updatedQ = await InterviewQuestionModel.findByIdAndUpdate(
        question._id,
        {
          $inc: {
            masteredCount: masteredDelta,
            needsReviewCount: needsReviewDelta,
          },
        },
        { new: true, projection: { masteredCount: 1, needsReviewCount: 1 } }
      ).lean();

      if (updatedQ) {
        masteredCount = Math.max(0, updatedQ.masteredCount || 0);
        needsReviewCount = Math.max(0, updatedQ.needsReviewCount || 0);
        if ((updatedQ.masteredCount || 0) < 0 || (updatedQ.needsReviewCount || 0) < 0) {
          await InterviewQuestionModel.updateOne(
            { _id: question._id },
            { $set: { masteredCount, needsReviewCount } }
          );
        }
      }
    }

    return {
      progress: serializeProgress(updated),
      masteredCount,
      needsReviewCount,
    };
  }

  // ===========================================================================
  // 2. Course Detail & Lesson Page Integration Endpoints
  // ===========================================================================

  public async getCourseInterviewsSummary(
    courseSlug: string,
    actor?: InterviewActorContext | null
  ): Promise<CourseInterviewsSummaryDto> {
    ensureDbConnected();

    const course = await CourseModel.findOne(
      { slug: courseSlug.trim().toLowerCase() },
      { _id: 1, slug: 1 }
    ).lean<CourseRaw | null>();

    if (!course) {
      throw new NotFoundError('دوره مورد نظر یافت نشد.');
    }

    const questions = await InterviewQuestionModel.find(
      {
        relatedCourseIds: course._id,
        isPublished: true,
      },
      {
        _id: 1,
        slug: 1,
        title: 1,
        phase: 1,
        seniority: 1,
        questionType: 1,
        isHot: 1,
        accessPolicy: 1,
        minCourseProgressPercent: 1,
        requireFinalExamPass: 1,
        relatedCourseIds: 1,
      }
    )
      .sort({ isHot: -1, phase: 1, order: 1 })
      .lean<InterviewQuestionRaw[]>();

    const countsByPhase: Record<InterviewPhase, number> = {
      phase_1_screening: 0,
      phase_2_core: 0,
      phase_3_live_coding: 0,
      phase_4_mock_senior: 0,
    };

    const { context: ctx, evaluations } =
      await interviewAccessService.evaluateUserInterviewAccess(actor, questions);

    let unlockedCountForUser = 0;
    for (const q of questions) {
      countsByPhase[q.phase] += 1;
      if (evaluations.get(q._id.toString())?.hasAccess) {
        unlockedCountForUser += 1;
      }
    }

    let masteredCountForUser = 0;
    if (ctx.isAuthenticated && ctx.userId && questions.length > 0) {
      masteredCountForUser = await UserInterviewProgressModel.countDocuments({
        userId: new Types.ObjectId(ctx.userId),
        questionId: { $in: questions.map((q) => q._id) },
        status: 'mastered',
      });
    }

    const freeSampleQuestions = questions
      .filter((q) => q.accessPolicy === 'free')
      .slice(0, 2)
      .map((q) => ({
        id: q._id.toString(),
        slug: q.slug,
        title: q.title,
        phase: q.phase,
        seniority: q.seniority,
        questionType: q.questionType,
        isHot: Boolean(q.isHot),
      }));

    return {
      courseId: course._id.toString(),
      courseSlug: course.slug,
      totalCount: questions.length,
      countsByPhase,
      freeSampleQuestions,
      unlockedCountForUser,
      masteredCountForUser,
    };
  }

  public async getLessonInterviews(
    lessonId: string,
    actor?: InterviewActorContext | null
  ): Promise<{ items: LessonInterviewItemDto[] }> {
    ensureDbConnected();

    if (!isValidObjectIdString(lessonId)) {
      return { items: [] };
    }

    const questions = await InterviewQuestionModel.find(
      {
        relatedLessonId: new Types.ObjectId(lessonId),
        isPublished: true,
      },
      {
        _id: 1,
        slug: 1,
        title: 1,
        phase: 1,
        seniority: 1,
        questionType: 1,
        isHot: 1,
        accessPolicy: 1,
        minCourseProgressPercent: 1,
        requireFinalExamPass: 1,
        relatedCourseIds: 1,
      }
    )
      .sort({ isHot: -1, phase: 1, order: 1 })
      .limit(6)
      .lean<InterviewQuestionRaw[]>();

    if (questions.length === 0) {
      return { items: [] };
    }

    const { context: ctx, evaluations } =
      await interviewAccessService.evaluateUserInterviewAccess(actor, questions);

    const statusByQid = new Map<string, UserInterviewProgressRaw['status']>();
    if (ctx.isAuthenticated && ctx.userId) {
      const progressDocs = await UserInterviewProgressModel.find(
        {
          userId: new Types.ObjectId(ctx.userId),
          questionId: { $in: questions.map((q) => q._id) },
        },
        { questionId: 1, status: 1 }
      ).lean();
      for (const p of progressDocs) {
        statusByQid.set(p.questionId.toString(), p.status);
      }
    }

    return {
      items: questions.map((q) => ({
        id: q._id.toString(),
        slug: q.slug,
        title: q.title,
        phase: q.phase,
        seniority: q.seniority,
        questionType: q.questionType,
        isHot: Boolean(q.isHot),
        locked: evaluations.get(q._id.toString())?.locked ?? true,
        userStatus: statusByQid.get(q._id.toString()) || 'unseen',
      })),
    };
  }

  // ===========================================================================
  // 3. Mock Interview Simulator
  // ===========================================================================

  public async getMockEligibility(
    actor: RequiredInterviewActorContext
  ): Promise<MockInterviewEligibilityDto> {
    ensureDbConnected();

    const userObjId = new Types.ObjectId(actor.userId);
    const [ctx, sessions] = await Promise.all([
      interviewAccessService.loadUserContext(actor),
      MockInterviewSessionModel.find(
        { userId: userObjId },
        { isDemoMode: 1, status: 1 }
      )
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const canRunFullMock = interviewAccessService.hasCourseGraduation(ctx);
    const demoUsed = sessions.some((s) => s.isDemoMode);
    const completedSessionsCount = sessions.filter((s) => s.status === 'completed').length;
    const inProgress = sessions.find((s) => s.status === 'in_progress');

    return {
      canRunFullMock,
      canRunDemoMock: !canRunFullMock && !demoUsed,
      demoUsed,
      completedSessionsCount,
      inProgressSessionId: inProgress ? inProgress._id.toString() : null,
      isInternshipGraduate: ctx.interviewAccess.isInternshipGraduate,
      fullAccessGranted: ctx.interviewAccess.fullAccessGranted,
      unlockHint: canRunFullMock
        ? 'شما دسترسی کامل و نامحدود به شبیه‌ساز مصاحبه استخدامی دارید.'
        : demoUsed
          ? 'شما از جلسه دمو رایگان خود استفاده کرده‌اید. برای دسترسی نامحدود، حداقل یکی از دوره‌ها را تا ۸۰٪ تکمیل و آزمون پایانی را پاس کنید یا تایید اتمام کارآموزی دریافت نمایید.'
          : 'شما می‌توانید ۱ جلسه دمو رایگان (۵ سوالی) را تجربه کنید. با فارغ‌التحصیلی از دوره‌ها یا تایید کارآموزی، شبیه‌ساز نامحدود فعال می‌شود.',
    };
  }

  private async hydrateMockSessionDto(
    session: MockInterviewSessionRaw,
    includeQuestions = true
  ): Promise<MockInterviewSessionDto> {
    const qIds = session.items.map((it) => it.questionId);
    const relatedCourseIds = session.items
      .map((it) => it.relatedCourseId)
      .filter((id): id is Types.ObjectId => Boolean(id));
    const relatedLessonIds = session.items
      .map((it) => it.relatedLessonId)
      .filter((id): id is Types.ObjectId => Boolean(id));

    const weakCats = session.weakCategories.map((w) => w.category);

    const [questionsRaw, coursesRaw, lessonsRaw, recommendedCoursesByCat] = await Promise.all([
      includeQuestions && qIds.length > 0
        ? InterviewQuestionModel.find({ _id: { $in: qIds } }).lean<InterviewQuestionRaw[]>()
        : Promise.resolve([]),
      relatedCourseIds.length > 0
        ? CourseModel.find({ _id: { $in: relatedCourseIds } }, { _id: 1, slug: 1, title: 1 }).lean<
            CourseRaw[]
          >()
        : Promise.resolve([]),
      relatedLessonIds.length > 0
        ? LessonModel.find(
            { _id: { $in: relatedLessonIds } },
            { _id: 1, slug: 1, title: 1, courseId: 1 }
          ).lean<LessonRaw[]>()
        : Promise.resolve([]),
      weakCats.length > 0
        ? InterviewQuestionModel.aggregate<{ _id: InterviewCategory; courseIds: Types.ObjectId[] }>([
            { $match: { isPublished: true, category: { $in: weakCats } } },
            { $unwind: '$relatedCourseIds' },
            { $group: { _id: '$category', courseIds: { $addToSet: '$relatedCourseIds' } } },
          ])
        : Promise.resolve([]),
    ]);

    const questionMap = new Map<string, InterviewQuestionRaw>();
    for (const q of questionsRaw) questionMap.set(q._id.toString(), q);

    const courseMap = new Map<string, { id: string; slug: string; title: string }>();
    for (const c of coursesRaw) {
      courseMap.set(c._id.toString(), { id: c._id.toString(), slug: c.slug, title: c.title });
    }

    // Load any extra recommended course metadata for weak categories
    const extraCourseIds: Types.ObjectId[] = [];
    for (const group of recommendedCoursesByCat) {
      for (const cid of group.courseIds || []) {
        if (!courseMap.has(cid.toString())) {
          extraCourseIds.push(cid);
        }
      }
    }
    if (extraCourseIds.length > 0) {
      const extraCourses = await CourseModel.find(
        { _id: { $in: extraCourseIds }, status: 'published' },
        { _id: 1, slug: 1, title: 1 }
      ).lean<CourseRaw[]>();
      for (const c of extraCourses) {
        courseMap.set(c._id.toString(), { id: c._id.toString(), slug: c.slug, title: c.title });
      }
    }

    const lessonMap = new Map<string, LessonRaw>();
    for (const l of lessonsRaw) lessonMap.set(l._id.toString(), l);

    const items: MockInterviewSessionItemDto[] = session.items
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((it) => {
        const qDoc = questionMap.get(it.questionId.toString());
        const rCourse = it.relatedCourseId ? courseMap.get(it.relatedCourseId.toString()) ?? null : null;
        const rLessonRaw = it.relatedLessonId ? lessonMap.get(it.relatedLessonId.toString()) : undefined;
        const rLessonCourse = rLessonRaw ? courseMap.get(rLessonRaw.courseId.toString()) : undefined;

        let questionPayload: MockInterviewItemQuestionDto | null = null;
        if (includeQuestions && qDoc) {
          questionPayload = {
            id: qDoc._id.toString(),
            slug: qDoc.slug,
            title: qDoc.title,
            category: qDoc.category,
            phase: qDoc.phase,
            seniority: qDoc.seniority,
            questionType: qDoc.questionType,
            isHot: Boolean(qDoc.isHot),
            prompt: qDoc.prompt,
            codeSnippet: qDoc.codeSnippet
              ? { language: qDoc.codeSnippet.language, code: qDoc.codeSnippet.code }
              : null,
            starterCode: normalizeSandboxCode(qDoc.starterCode),
            quickAnswer30s: qDoc.quickAnswer30s || '',
            deepExplanation: qDoc.deepExplanation || '',
            followUpTraps: (qDoc.followUpTraps || []).map((t) => ({
              question: t.question,
              idealAnswer: t.idealAnswer,
            })),
            commonMistakes: qDoc.commonMistakes || [],
            expectedOutput: qDoc.expectedOutput ?? null,
            solutionCode: normalizeSandboxCode(qDoc.solutionCode),
            relatedCourse: rCourse,
            relatedLesson:
              rLessonRaw && rLessonCourse
                ? {
                    id: rLessonRaw._id.toString(),
                    slug: rLessonRaw.slug,
                    title: rLessonRaw.title,
                    courseSlug: rLessonCourse.slug,
                  }
                : null,
          };
        }

        return {
          questionId: it.questionId.toString(),
          order: it.order,
          title: it.title,
          category: it.category,
          phase: it.phase,
          seniority: it.seniority,
          questionType: it.questionType,
          relatedCourseId: it.relatedCourseId ? it.relatedCourseId.toString() : null,
          relatedLessonId: it.relatedLessonId ? it.relatedLessonId.toString() : null,
          selfRating: it.selfRating,
          userNote: it.userNote ?? null,
          ratedAt: it.ratedAt ? new Date(it.ratedAt).toISOString() : null,
          question: questionPayload,
        };
      });

    const recMap = new Map<InterviewCategory, Types.ObjectId[]>();
    for (const g of recommendedCoursesByCat) {
      recMap.set(g._id, g.courseIds || []);
    }

    const weakCategories: MockWeakCategoryDto[] = (session.weakCategories || []).map((w) => ({
      category: w.category,
      scorePercent: w.scorePercent,
      missedCount: w.missedCount,
      totalCount: w.totalCount,
      recommendedCourses: (recMap.get(w.category) || [])
        .map((cid) => courseMap.get(cid.toString()))
        .filter((c): c is { id: string; slug: string; title: string } => Boolean(c))
        .slice(0, 3),
    }));

    return {
      id: session._id.toString(),
      isDemoMode: Boolean(session.isDemoMode),
      config: {
        category: session.config.category,
        seniority: session.config.seniority,
        phase: session.config.phase,
        questionCount: session.config.questionCount,
        durationMinutes: session.config.durationMinutes,
      },
      status: session.status,
      startedAt: new Date(session.startedAt).toISOString(),
      expiresAt: new Date(session.expiresAt).toISOString(),
      completedAt: session.completedAt ? new Date(session.completedAt).toISOString() : null,
      timeSpentSeconds: session.timeSpentSeconds || 0,
      readinessScorePercent: session.readinessScorePercent || 0,
      masteredCount: session.masteredCount || 0,
      partialCount: session.partialCount || 0,
      missedCount: session.missedCount || 0,
      weakCategories,
      items,
    };
  }

  public async startMockSession(
    input: MockInterviewStartInput,
    actor: RequiredInterviewActorContext
  ): Promise<MockInterviewSessionDto> {
    ensureDbConnected();

    const eligibility = await this.getMockEligibility(actor);
    if (!eligibility.canRunFullMock && !eligibility.canRunDemoMock) {
      throw new ForbiddenError(eligibility.unlockHint);
    }

    const isDemoMode = !eligibility.canRunFullMock;
    const requestedCount = isDemoMode
      ? INTERVIEW_DEMO_QUESTION_COUNT
      : Math.min(20, Math.max(3, input.questionCount || 10));

    const durationMinutes =
      input.durationMinutes && !isDemoMode
        ? Math.min(120, Math.max(5, input.durationMinutes))
        : Math.max(10, requestedCount * 3);

    const filter: Record<string, unknown> = { isPublished: true };
    if (input.category && input.category !== 'all') filter.category = input.category;
    if (input.seniority && input.seniority !== 'mixed') filter.seniority = input.seniority;
    if (input.phase && input.phase !== 'all') filter.phase = input.phase;

    const candidates = await InterviewQuestionModel.find(filter).lean<InterviewQuestionRaw[]>();
    const { context: ctx, courseMap, evaluations } =
      await interviewAccessService.evaluateUserInterviewAccess(actor, candidates);

    // Filter to questions the user is allowed to practice (in demo mode allow free/login_required, falling back to any published free if filter is too narrow)
    let eligiblePool = candidates.filter((q) => {
      if (isDemoMode) {
        return q.accessPolicy === 'free' || q.accessPolicy === 'login_required';
      }
      return evaluations.get(q._id.toString())?.hasAccess === true;
    });

    if (eligiblePool.length < requestedCount && isDemoMode) {
      const extraFree = await InterviewQuestionModel.find({
        isPublished: true,
        accessPolicy: { $in: ['free', 'login_required'] },
        _id: { $nin: eligiblePool.map((q) => q._id) },
      })
        .sort({ isHot: -1, order: 1 })
        .limit(requestedCount - eligiblePool.length)
        .lean<InterviewQuestionRaw[]>();
      eligiblePool = [...eligiblePool, ...extraFree];
    }

    if (eligiblePool.length === 0) {
      throw new BadRequestError(
        'با فیلترهای انتخاب‌شده، سوال قابل دسترسی برای شروع شبیه‌ساز یافت نشد. فیلترها را گسترده‌تر کنید.'
      );
    }

    // Load user progress to prioritize unmastered / needs_review / hot questions
    const progressDocs = await UserInterviewProgressModel.find(
      { userId: new Types.ObjectId(actor.userId) },
      { questionId: 1, status: 1 }
    ).lean();
    const statusMap = new Map<string, string>();
    for (const p of progressDocs) statusMap.set(p.questionId.toString(), p.status);

    // Deterministic weighted shuffle prioritizing needs_review -> unseen -> mastered, and hot questions
    const scored = eligiblePool.map((q) => {
      const st = statusMap.get(q._id.toString()) || 'unseen';
      const statusWeight = st === 'needs_review' ? 30 : st === 'unseen' ? 20 : 5;
      const hotWeight = q.isHot ? 8 : 0;
      const jitter = Math.random() * 10;
      return { q, score: statusWeight + hotWeight + jitter };
    });

    scored.sort((a, b) => b.score - a.score);
    const selected = scored.slice(0, Math.min(requestedCount, scored.length)).map((x) => x.q);

    // Ensure course metadata exists for selected items
    const missingCourseIds = selected
      .flatMap((q) => q.relatedCourseIds || [])
      .filter((cid) => !courseMap.has(cid.toString()));
    if (missingCourseIds.length > 0) {
      const extraMap = await interviewAccessService.loadCourseMetadataMap(
        missingCourseIds,
        ctx.publishedFinalExamCourseIds
      );
      extraMap.forEach((v, k) => courseMap.set(k, v));
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000);

    const session = await MockInterviewSessionModel.create({
      userId: new Types.ObjectId(actor.userId),
      isDemoMode,
      config: {
        category: input.category || 'all',
        seniority: input.seniority || 'mixed',
        phase: input.phase || 'all',
        questionCount: selected.length,
        durationMinutes,
      },
      status: 'in_progress',
      startedAt: now,
      expiresAt,
      completedAt: null,
      timeSpentSeconds: 0,
      items: selected.map((q, idx) => ({
        questionId: q._id,
        order: idx,
        title: q.title,
        category: q.category,
        phase: q.phase,
        seniority: q.seniority,
        questionType: q.questionType,
        relatedCourseId: q.relatedCourseIds?.[0] ?? null,
        relatedLessonId: q.relatedLessonId ?? null,
        selfRating: 'unrated',
        userNote: null,
        ratedAt: null,
      })),
      readinessScorePercent: 0,
      masteredCount: 0,
      partialCount: 0,
      missedCount: 0,
      weakCategories: [],
    });

    return this.hydrateMockSessionDto(session.toObject() as MockInterviewSessionRaw, true);
  }

  public async getMockSession(
    sessionId: string,
    actor: RequiredInterviewActorContext
  ): Promise<MockInterviewSessionDto> {
    ensureDbConnected();

    if (!isValidObjectIdString(sessionId)) {
      throw new NotFoundError('جلسه شبیه‌ساز مصاحبه یافت نشد.');
    }

    const session = await MockInterviewSessionModel.findById(sessionId).lean<MockInterviewSessionRaw | null>();
    if (!session) {
      throw new NotFoundError('جلسه شبیه‌ساز مصاحبه یافت نشد.');
    }

    const staff = isInterviewStaffRoles(actor.roles);
    if (!staff && session.userId.toString() !== actor.userId) {
      throw new ForbiddenError('شما اجازه مشاهده این جلسه مصاحبه را ندارید.');
    }

    return this.hydrateMockSessionDto(session, true);
  }

  public async rateMockItem(
    sessionId: string,
    input: MockInterviewRateInput,
    actor: RequiredInterviewActorContext
  ): Promise<{
    sessionId: string;
    questionId: string;
    selfRating: MockInterviewRateInput['selfRating'];
    ratedCount: number;
    totalCount: number;
  }> {
    ensureDbConnected();

    if (!isValidObjectIdString(sessionId)) {
      throw new NotFoundError('جلسه شبیه‌ساز مصاحبه یافت نشد.');
    }

    const session = await MockInterviewSessionModel.findById(sessionId);
    if (!session) {
      throw new NotFoundError('جلسه شبیه‌ساز مصاحبه یافت نشد.');
    }
    if (session.userId.toString() !== actor.userId) {
      throw new ForbiddenError('شما اجازه تغییر این جلسه مصاحبه را ندارید.');
    }
    if (session.status !== 'in_progress') {
      throw new BadRequestError('این جلسه مصاحبه قبلاً به پایان رسیده است.');
    }

    const item = session.items.find((it) => it.questionId.toString() === input.questionId);
    if (!item) {
      throw new NotFoundError('این سوال در این جلسه مصاحبه وجود ندارد.');
    }

    item.selfRating = input.selfRating;
    if (input.userNote !== undefined) {
      item.userNote = input.userNote ? input.userNote.trim().slice(0, 1500) : null;
    }
    item.ratedAt = new Date();
    await session.save();

    const ratedCount = session.items.filter((it) => it.selfRating !== 'unrated').length;
    return {
      sessionId: session._id.toString(),
      questionId: input.questionId,
      selfRating: input.selfRating,
      ratedCount,
      totalCount: session.items.length,
    };
  }

  public async completeMockSession(
    sessionId: string,
    actor: RequiredInterviewActorContext
  ): Promise<MockInterviewSessionDto> {
    ensureDbConnected();

    if (!isValidObjectIdString(sessionId)) {
      throw new NotFoundError('جلسه شبیه‌ساز مصاحبه یافت نشد.');
    }

    const session = await MockInterviewSessionModel.findById(sessionId);
    if (!session) {
      throw new NotFoundError('جلسه شبیه‌ساز مصاحبه یافت نشد.');
    }
    if (session.userId.toString() !== actor.userId) {
      throw new ForbiddenError('شما اجازه پایان دادن به این جلسه را ندارید.');
    }

    if (session.status === 'completed') {
      return this.hydrateMockSessionDto(session.toObject() as MockInterviewSessionRaw, true);
    }

    let masteredCount = 0;
    let partialCount = 0;
    let missedCount = 0;
    let points = 0;

    const categoryBuckets = new Map<
      InterviewCategory,
      { total: number; points: number; missed: number }
    >();

    for (const it of session.items) {
      const bucket = categoryBuckets.get(it.category) || { total: 0, points: 0, missed: 0 };
      bucket.total += 1;

      if (it.selfRating === 'mastered') {
        masteredCount += 1;
        points += 1;
        bucket.points += 1;
      } else if (it.selfRating === 'partial') {
        partialCount += 1;
        points += 0.5;
        bucket.points += 0.5;
        bucket.missed += 1;
      } else {
        missedCount += 1;
        bucket.missed += 1;
      }
      categoryBuckets.set(it.category, bucket);
    }

    const totalItems = session.items.length || 1;
    const readinessScorePercent = Math.round((points / totalItems) * 100);

    const weakCategories = Array.from(categoryBuckets.entries())
      .map(([category, b]) => ({
        category,
        scorePercent: Math.round((b.points / b.total) * 100),
        missedCount: b.missed,
        totalCount: b.total,
      }))
      .filter((w) => w.scorePercent < 80)
      .sort((a, b) => a.scorePercent - b.scorePercent || b.missedCount - a.missedCount);

    const now = new Date();
    const timeSpentSeconds = Math.max(
      1,
      Math.round((now.getTime() - new Date(session.startedAt).getTime()) / 1000)
    );

    session.status = 'completed';
    session.completedAt = now;
    session.timeSpentSeconds = timeSpentSeconds;
    session.readinessScorePercent = readinessScorePercent;
    session.masteredCount = masteredCount;
    session.partialCount = partialCount;
    session.missedCount = missedCount;
    session.weakCategories = weakCategories;
    await session.save();

    // Sync mastered / missed signals back into UserInterviewProgress seamlessly
    const bulkOps = session.items
      .filter((it) => it.selfRating !== 'unrated')
      .map((it) => ({
        updateOne: {
          filter: { userId: session.userId, questionId: it.questionId },
          update: {
            $set: {
              status: it.selfRating === 'mastered' ? ('mastered' as const) : ('needs_review' as const),
              reviewedAt: now,
            },
            $setOnInsert: {
              userId: session.userId,
              questionId: it.questionId,
              isBookmarked: false,
            },
          },
          upsert: true,
        },
      }));

    if (bulkOps.length > 0) {
      await UserInterviewProgressModel.bulkWrite(bulkOps).catch(() => undefined);
    }

    return this.hydrateMockSessionDto(session.toObject() as MockInterviewSessionRaw, true);
  }

  // ===========================================================================
  // 4. Student Account Dashboard (/api/account/interviews)
  // ===========================================================================

  public async getAccountInterviews(
    actor: RequiredInterviewActorContext
  ): Promise<AccountInterviewsResponseDto> {
    ensureDbConnected();

    const userObjId = new Types.ObjectId(actor.userId);
    const [allPublished, progressDocs, mockSessions] = await Promise.all([
      InterviewQuestionModel.find(
        { isPublished: true },
        {
          _id: 1,
          slug: 1,
          title: 1,
          category: 1,
          phase: 1,
          seniority: 1,
          questionType: 1,
          isHot: 1,
          accessPolicy: 1,
          minCourseProgressPercent: 1,
          requireFinalExamPass: 1,
          relatedCourseIds: 1,
        }
      ).lean<InterviewQuestionRaw[]>(),
      UserInterviewProgressModel.find({ userId: userObjId })
        .sort({ reviewedAt: -1, updatedAt: -1 })
        .lean<UserInterviewProgressRaw[]>(),
      MockInterviewSessionModel.find({ userId: userObjId })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean<MockInterviewSessionRaw[]>(),
    ]);

    const allCourseIds = allPublished.flatMap((q) => q.relatedCourseIds || []);
    const ctx = await interviewAccessService.loadUserContext(actor, allCourseIds);
    const courseMap = await interviewAccessService.loadCourseMetadataMap(
      allCourseIds,
      ctx.publishedFinalExamCourseIds
    );

    const progressMap = new Map<string, UserInterviewProgressRaw>();
    for (const p of progressDocs) progressMap.set(p.questionId.toString(), p);

    const phaseMap = new Map<InterviewPhase, InterviewPhaseSummaryDto>();
    for (const ph of INTERVIEW_PHASES) {
      phaseMap.set(ph, {
        phase: ph,
        totalCount: 0,
        unlockedCount: 0,
        masteredCount: 0,
        needsReviewCount: 0,
      });
    }

    const catMap = new Map<
      InterviewCategory,
      { totalCount: number; masteredCount: number; needsReviewCount: number }
    >();
    for (const cat of INTERVIEW_CATEGORIES) {
      catMap.set(cat, { totalCount: 0, masteredCount: 0, needsReviewCount: 0 });
    }

    const questionById = new Map<string, InterviewQuestionRaw>();
    let unlockedCount = 0;
    let masteredCount = 0;
    let needsReviewCount = 0;
    let bookmarkedCount = 0;

    for (const q of allPublished) {
      const qid = q._id.toString();
      questionById.set(qid, q);
      const evalRes = evaluateQuestionAccessFromContext(q, ctx, courseMap);
      const prog = progressMap.get(qid);

      const pEntry = phaseMap.get(q.phase)!;
      pEntry.totalCount += 1;
      if (evalRes.hasAccess) {
        pEntry.unlockedCount += 1;
        unlockedCount += 1;
      }

      const cEntry = catMap.get(q.category)!;
      cEntry.totalCount += 1;

      if (prog?.status === 'mastered') {
        pEntry.masteredCount += 1;
        cEntry.masteredCount += 1;
        masteredCount += 1;
      } else if (prog?.status === 'needs_review') {
        pEntry.needsReviewCount += 1;
        cEntry.needsReviewCount += 1;
        needsReviewCount += 1;
      }
      if (prog?.isBookmarked) bookmarkedCount += 1;
    }

    const needsReviewItems: AccountInterviewsResponseDto['needsReviewItems'] = [];
    const bookmarkedItems: AccountInterviewsResponseDto['bookmarkedItems'] = [];

    for (const prog of progressDocs) {
      const q = questionById.get(prog.questionId.toString());
      if (!q) continue;
      if (prog.status === 'needs_review' && needsReviewItems.length < 30) {
        needsReviewItems.push({
          id: q._id.toString(),
          slug: q.slug,
          title: q.title,
          category: q.category,
          phase: q.phase,
          seniority: q.seniority,
          questionType: q.questionType,
          isHot: Boolean(q.isHot),
          reviewedAt: prog.reviewedAt ? new Date(prog.reviewedAt).toISOString() : null,
          personalNote: prog.personalNote ?? null,
        });
      }
      if (prog.isBookmarked && bookmarkedItems.length < 30) {
        bookmarkedItems.push({
          id: q._id.toString(),
          slug: q.slug,
          title: q.title,
          category: q.category,
          phase: q.phase,
          seniority: q.seniority,
          questionType: q.questionType,
          status: prog.status,
        });
      }
    }

    const completedMocks = mockSessions.filter((s) => s.status === 'completed');
    const avgMockScorePercent =
      completedMocks.length > 0
        ? Math.round(
            completedMocks.reduce((sum, s) => sum + (s.readinessScorePercent || 0), 0) /
              completedMocks.length
          )
        : 0;

    return {
      interviewAccess: ctx.interviewAccess,
      hasFullAccess: interviewAccessService.hasCourseGraduation(ctx),
      overall: {
        totalQuestions: allPublished.length,
        unlockedCount,
        masteredCount,
        needsReviewCount,
        bookmarkedCount,
        readinessPercent:
          allPublished.length > 0 ? Math.round((masteredCount / allPublished.length) * 100) : 0,
        completedMocksCount: completedMocks.length,
        avgMockScorePercent,
      },
      byCategory: INTERVIEW_CATEGORIES.map((category) => {
        const entry = catMap.get(category)!;
        return {
          category,
          totalCount: entry.totalCount,
          masteredCount: entry.masteredCount,
          needsReviewCount: entry.needsReviewCount,
          readinessPercent:
            entry.totalCount > 0 ? Math.round((entry.masteredCount / entry.totalCount) * 100) : 0,
        };
      }).filter((c) => c.totalCount > 0),
      byPhase: INTERVIEW_PHASES.map((ph) => phaseMap.get(ph)!),
      needsReviewItems,
      bookmarkedItems,
      mockSessions: mockSessions.map((s) => ({
        id: s._id.toString(),
        isDemoMode: Boolean(s.isDemoMode),
        status: s.status,
        config: {
          category: s.config.category,
          seniority: s.config.seniority,
          phase: s.config.phase,
          questionCount: s.config.questionCount,
          durationMinutes: s.config.durationMinutes,
        },
        readinessScorePercent: s.readinessScorePercent || 0,
        masteredCount: s.masteredCount || 0,
        partialCount: s.partialCount || 0,
        missedCount: s.missedCount || 0,
        startedAt: new Date(s.startedAt).toISOString(),
        completedAt: s.completedAt ? new Date(s.completedAt).toISOString() : null,
      })),
    };
  }

  // ===========================================================================
  // 5. Admin CRUD, Bulk JSON Import, Analytics & Graduate Access Management
  // ===========================================================================

  private async mapAdminQuestionDtos(
    questions: InterviewQuestionRaw[]
  ): Promise<AdminInterviewQuestionDto[]> {
    const courseIds = Array.from(
      new Set(questions.flatMap((q) => (q.relatedCourseIds || []).map((id) => id.toString())))
    ).map((id) => new Types.ObjectId(id));
    const lessonIds = Array.from(
      new Set(
        questions
          .map((q) => (q.relatedLessonId ? q.relatedLessonId.toString() : null))
          .filter((id): id is string => Boolean(id))
      )
    ).map((id) => new Types.ObjectId(id));

    const [coursesRaw, lessonsRaw] = await Promise.all([
      courseIds.length > 0
        ? CourseModel.find({ _id: { $in: courseIds } }, { _id: 1, slug: 1, title: 1 }).lean<
            CourseRaw[]
          >()
        : Promise.resolve([]),
      lessonIds.length > 0
        ? LessonModel.find(
            { _id: { $in: lessonIds } },
            { _id: 1, slug: 1, title: 1, courseId: 1 }
          ).lean<LessonRaw[]>()
        : Promise.resolve([]),
    ]);

    const cMap = new Map<string, { id: string; slug: string; title: string }>();
    for (const c of coursesRaw) {
      cMap.set(c._id.toString(), { id: c._id.toString(), slug: c.slug, title: c.title });
    }
    const lMap = new Map<string, { id: string; slug: string; title: string; courseId: string }>();
    for (const l of lessonsRaw) {
      lMap.set(l._id.toString(), {
        id: l._id.toString(),
        slug: l.slug,
        title: l.title,
        courseId: l.courseId.toString(),
      });
    }

    return questions.map((q) => ({
      id: q._id.toString(),
      slug: q.slug,
      title: q.title,
      summary: q.summary || '',
      category: q.category,
      phase: q.phase,
      seniority: q.seniority,
      questionType: q.questionType,
      accessPolicy: q.accessPolicy,
      minCourseProgressPercent: q.minCourseProgressPercent || 0,
      requireFinalExamPass: Boolean(q.requireFinalExamPass),
      relatedCourseIds: (q.relatedCourseIds || []).map((id) => id.toString()),
      relatedCourses: (q.relatedCourseIds || [])
        .map((id) => cMap.get(id.toString()))
        .filter((c): c is { id: string; slug: string; title: string } => Boolean(c)),
      relatedLessonId: q.relatedLessonId ? q.relatedLessonId.toString() : null,
      relatedLesson: q.relatedLessonId ? lMap.get(q.relatedLessonId.toString()) ?? null : null,
      tags: q.tags || [],
      isHot: Boolean(q.isHot),
      isPublished: Boolean(q.isPublished),
      order: q.order || 0,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet ? { language: q.codeSnippet.language, code: q.codeSnippet.code } : null,
      starterCode: normalizeSandboxCode(q.starterCode),
      quickAnswer30s: q.quickAnswer30s || '',
      deepExplanation: q.deepExplanation || '',
      followUpTraps: (q.followUpTraps || []).map((t) => ({
        question: t.question,
        idealAnswer: t.idealAnswer,
      })),
      commonMistakes: q.commonMistakes || [],
      expectedOutput: q.expectedOutput ?? null,
      solutionCode: normalizeSandboxCode(q.solutionCode),
      viewsCount: q.viewsCount || 0,
      masteredCount: q.masteredCount || 0,
      needsReviewCount: q.needsReviewCount || 0,
      createdAt: new Date(q.createdAt).toISOString(),
      updatedAt: new Date(q.updatedAt).toISOString(),
    }));
  }

  public async listAdminQuestions(
    query: AdminInterviewListQuery
  ): Promise<AdminInterviewListResponseDto> {
    ensureDbConnected();

    const filter: Record<string, unknown> = {};
    if (query.category && query.category !== 'all') filter.category = query.category;
    if (query.phase && query.phase !== 'all') filter.phase = query.phase;
    if (query.seniority && query.seniority !== 'all') filter.seniority = query.seniority;
    if (query.questionType && query.questionType !== 'all') filter.questionType = query.questionType;
    if (query.accessPolicy && query.accessPolicy !== 'all') filter.accessPolicy = query.accessPolicy;
    if (query.isHot !== undefined) filter.isHot = query.isHot;
    if (query.isPublished !== undefined) filter.isPublished = query.isPublished;

    if (query.search && query.search.trim().length > 0) {
      const rx = new RegExp(escapeRegex(query.search.trim().slice(0, 80)), 'i');
      filter.$or = [
        { title: { $regex: rx } },
        { slug: { $regex: rx } },
        { prompt: { $regex: rx } },
        { tags: { $in: [rx] } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [itemsRaw, total] = await Promise.all([
      InterviewQuestionModel.find(filter)
        .sort({ phase: 1, order: 1, createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<InterviewQuestionRaw[]>(),
      InterviewQuestionModel.countDocuments(filter),
    ]);

    const items = await this.mapAdminQuestionDtos(itemsRaw);
    const totalPages = Math.ceil(total / query.limit);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasMore: query.page < totalPages,
      },
    };
  }

  public async getAdminQuestion(id: string): Promise<AdminInterviewQuestionDto> {
    ensureDbConnected();
    if (!isValidObjectIdString(id)) {
      throw new NotFoundError('سوال مصاحبه یافت نشد.');
    }
    const doc = await InterviewQuestionModel.findById(id).lean<InterviewQuestionRaw | null>();
    if (!doc) {
      throw new NotFoundError('سوال مصاحبه یافت نشد.');
    }
    const [dto] = await this.mapAdminQuestionDtos([doc]);
    return dto;
  }

  public async createAdminQuestion(
    input: AdminCreateInterviewQuestionInput,
    actorId: string
  ): Promise<AdminInterviewQuestionDto> {
    ensureDbConnected();

    const slug = await this.generateUniqueSlug(input.title, input.slug);
    const created = await InterviewQuestionModel.create({
      slug,
      title: input.title.trim(),
      summary: (input.summary || '').trim(),
      category: input.category,
      phase: input.phase,
      seniority: input.seniority,
      questionType: input.questionType,
      accessPolicy: input.accessPolicy,
      minCourseProgressPercent: input.minCourseProgressPercent || 0,
      requireFinalExamPass: Boolean(input.requireFinalExamPass),
      relatedCourseIds: (input.relatedCourseIds || []).map((id) => new Types.ObjectId(id)),
      relatedLessonId: input.relatedLessonId ? new Types.ObjectId(input.relatedLessonId) : null,
      tags: input.tags || [],
      isHot: Boolean(input.isHot),
      isPublished: Boolean(input.isPublished),
      order: input.order || 0,
      prompt: input.prompt.trim(),
      codeSnippet: input.codeSnippet || null,
      starterCode: input.starterCode || null,
      quickAnswer30s: (input.quickAnswer30s || '').trim(),
      deepExplanation: (input.deepExplanation || '').trim(),
      followUpTraps: input.followUpTraps || [],
      commonMistakes: input.commonMistakes || [],
      expectedOutput: input.expectedOutput ?? null,
      solutionCode: input.solutionCode || null,
      createdBy: Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : null,
      updatedBy: Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : null,
    });

    const [dto] = await this.mapAdminQuestionDtos([created.toObject() as InterviewQuestionRaw]);
    return dto;
  }

  public async updateAdminQuestion(
    id: string,
    input: AdminUpdateInterviewQuestionInput,
    actorId: string
  ): Promise<AdminInterviewQuestionDto> {
    ensureDbConnected();

    if (!isValidObjectIdString(id)) {
      throw new NotFoundError('سوال مصاحبه یافت نشد.');
    }

    const question = await InterviewQuestionModel.findById(id);
    if (!question) {
      throw new NotFoundError('سوال مصاحبه یافت نشد.');
    }

    if (input.slug !== undefined && input.slug.trim().toLowerCase() !== question.slug) {
      const nextSlug = input.slug.trim().toLowerCase();
      const conflict = await InterviewQuestionModel.exists({ slug: nextSlug, _id: { $ne: question._id } });
      if (conflict) {
        throw new ConflictError('این اسلاگ قبلاً برای سوال دیگری ثبت شده است.');
      }
      question.slug = nextSlug;
    }

    if (input.title !== undefined) question.title = input.title.trim();
    if (input.summary !== undefined) question.summary = input.summary.trim();
    if (input.category !== undefined) question.category = input.category;
    if (input.phase !== undefined) question.phase = input.phase;
    if (input.seniority !== undefined) question.seniority = input.seniority;
    if (input.questionType !== undefined) question.questionType = input.questionType;
    if (input.accessPolicy !== undefined) question.accessPolicy = input.accessPolicy;
    if (input.minCourseProgressPercent !== undefined) {
      question.minCourseProgressPercent = input.minCourseProgressPercent;
    }
    if (input.requireFinalExamPass !== undefined) {
      question.requireFinalExamPass = input.requireFinalExamPass;
    }
    if (input.relatedCourseIds !== undefined) {
      question.relatedCourseIds = input.relatedCourseIds.map((cid) => new Types.ObjectId(cid));
    }
    if (input.relatedLessonId !== undefined) {
      question.relatedLessonId = input.relatedLessonId
        ? new Types.ObjectId(input.relatedLessonId)
        : null;
    }
    if (input.tags !== undefined) question.tags = input.tags;
    if (input.isHot !== undefined) question.isHot = input.isHot;
    if (input.isPublished !== undefined) question.isPublished = input.isPublished;
    if (input.order !== undefined) question.order = input.order;
    if (input.prompt !== undefined) question.prompt = input.prompt.trim();
    if (input.codeSnippet !== undefined) question.codeSnippet = input.codeSnippet;
    if (input.starterCode !== undefined) question.starterCode = input.starterCode;
    if (input.quickAnswer30s !== undefined) question.quickAnswer30s = input.quickAnswer30s.trim();
    if (input.deepExplanation !== undefined) question.deepExplanation = input.deepExplanation.trim();
    if (input.followUpTraps !== undefined) question.followUpTraps = input.followUpTraps;
    if (input.commonMistakes !== undefined) question.commonMistakes = input.commonMistakes;
    if (input.expectedOutput !== undefined) question.expectedOutput = input.expectedOutput;
    if (input.solutionCode !== undefined) question.solutionCode = input.solutionCode;
    if (Types.ObjectId.isValid(actorId)) {
      question.updatedBy = new Types.ObjectId(actorId);
    }

    await question.save();
    const [dto] = await this.mapAdminQuestionDtos([question.toObject() as InterviewQuestionRaw]);
    return dto;
  }

  public async deleteAdminQuestion(id: string): Promise<{ deleted: true }> {
    ensureDbConnected();

    if (!isValidObjectIdString(id)) {
      throw new NotFoundError('سوال مصاحبه یافت نشد.');
    }

    const deleted = await InterviewQuestionModel.findByIdAndDelete(id);
    if (!deleted) {
      throw new NotFoundError('سوال مصاحبه یافت نشد.');
    }

    await UserInterviewProgressModel.deleteMany({ questionId: deleted._id });
    return { deleted: true };
  }

  public async bulkImportAdminQuestions(
    rawItems: unknown[],
    actorId: string
  ): Promise<AdminBulkImportResultDto> {
    ensureDbConnected();

    const parsedItems: Array<ReturnType<typeof AdminBulkImportItemSchema.parse>> = [];
    const rowErrors: Array<{ row: number; errors: string[] }> = [];

    for (let i = 0; i < rawItems.length; i++) {
      const result = AdminBulkImportItemSchema.safeParse(rawItems[i]);
      if (!result.success) {
        rowErrors.push({
          row: i + 1,
          errors: result.error.issues.map((issue) => `${issue.path.join('.') || 'row'}: ${issue.message}`),
        });
      } else {
        parsedItems.push(result.data);
      }
    }

    if (rowErrors.length > 0) {
      throw new ValidationError('برخی از ردیف‌های JSON معتبر نیستند.', { rowErrors });
    }

    // Batch resolve relatedCourseSlugs and relatedLessonSlug
    const courseSlugs = Array.from(
      new Set(parsedItems.flatMap((it) => (it.relatedCourseSlugs || []).map((s) => s.toLowerCase())))
    );
    const lessonSlugs = Array.from(
      new Set(
        parsedItems
          .map((it) => (it.relatedLessonSlug ? it.relatedLessonSlug.toLowerCase() : null))
          .filter((s): s is string => Boolean(s))
      )
    );

    const [coursesRaw, lessonsRaw] = await Promise.all([
      courseSlugs.length > 0
        ? CourseModel.find({ slug: { $in: courseSlugs } }, { _id: 1, slug: 1 }).lean<CourseRaw[]>()
        : Promise.resolve([]),
      lessonSlugs.length > 0
        ? LessonModel.find({ slug: { $in: lessonSlugs } }, { _id: 1, slug: 1 }).lean<LessonRaw[]>()
        : Promise.resolve([]),
    ]);

    const courseIdBySlug = new Map<string, Types.ObjectId>();
    for (const c of coursesRaw) courseIdBySlug.set(c.slug.toLowerCase(), c._id);

    const lessonIdBySlug = new Map<string, Types.ObjectId>();
    for (const l of lessonsRaw) lessonIdBySlug.set(l.slug.toLowerCase(), l._id);

    // Ensure unique slugs across batch & DB
    const reservedSlugs = new Set<string>();
    const requestedSlugs = parsedItems
      .map((it) => it.slug?.toLowerCase())
      .filter((s): s is string => Boolean(s));
    const existingSlugsDocs =
      requestedSlugs.length > 0
        ? await InterviewQuestionModel.find({ slug: { $in: requestedSlugs } }, { slug: 1 }).lean()
        : [];
    for (const doc of existingSlugsDocs) reservedSlugs.add(doc.slug.toLowerCase());

    const actorObjId = Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : null;
    const docsToInsert: Array<Record<string, unknown>> = [];

    for (let i = 0; i < parsedItems.length; i++) {
      const it = parsedItems[i];
      let slug = it.slug ? it.slug.trim().toLowerCase() : slugifyTitle(it.title);
      if (reservedSlugs.has(slug)) {
        if (it.slug) {
          rowErrors.push({ row: i + 1, errors: [`slug: اسلاگ «${slug}» تکراری است`] });
          continue;
        }
        slug = slugifyTitle(it.title);
      }
      reservedSlugs.add(slug);

      const courseIdStrings = new Set<string>((it.relatedCourseIds || []).map((id) => id.toString()));
      for (const cSlug of it.relatedCourseSlugs || []) {
        const resolved = courseIdBySlug.get(cSlug.toLowerCase());
        if (resolved) courseIdStrings.add(resolved.toString());
      }

      let resolvedLessonId: Types.ObjectId | null = it.relatedLessonId
        ? new Types.ObjectId(it.relatedLessonId)
        : null;
      if (!resolvedLessonId && it.relatedLessonSlug) {
        resolvedLessonId = lessonIdBySlug.get(it.relatedLessonSlug.toLowerCase()) ?? null;
      }

      docsToInsert.push({
        slug,
        title: it.title.trim(),
        summary: (it.summary || '').trim(),
        category: it.category,
        phase: it.phase,
        seniority: it.seniority,
        questionType: it.questionType,
        accessPolicy: it.accessPolicy,
        minCourseProgressPercent: it.minCourseProgressPercent || 0,
        requireFinalExamPass: Boolean(it.requireFinalExamPass),
        relatedCourseIds: Array.from(courseIdStrings).map((id) => new Types.ObjectId(id)),
        relatedLessonId: resolvedLessonId,
        tags: it.tags || [],
        isHot: Boolean(it.isHot),
        isPublished: Boolean(it.isPublished),
        order: it.order ?? i,
        prompt: it.prompt.trim(),
        codeSnippet: it.codeSnippet || null,
        starterCode: it.starterCode || null,
        quickAnswer30s: (it.quickAnswer30s || '').trim(),
        deepExplanation: (it.deepExplanation || '').trim(),
        followUpTraps: it.followUpTraps || [],
        commonMistakes: it.commonMistakes || [],
        expectedOutput: it.expectedOutput ?? null,
        solutionCode: it.solutionCode || null,
        viewsCount: 0,
        masteredCount: 0,
        needsReviewCount: 0,
        createdBy: actorObjId,
        updatedBy: actorObjId,
      });
    }

    if (rowErrors.length > 0) {
      throw new ValidationError('برخی از ردیف‌ها دارای اسلاگ تکراری هستند.', { rowErrors });
    }

    const inserted = await InterviewQuestionModel.insertMany(docsToInsert, { ordered: true });
    return {
      importedCount: inserted.length,
      items: inserted.map((doc) => ({
        id: doc._id.toString(),
        slug: doc.slug,
        title: doc.title,
      })),
    };
  }

  public async getAdminAnalytics(): Promise<AdminInterviewAnalyticsDto> {
    ensureDbConnected();

    const [
      totalsAgg,
      phaseAgg,
      categoryAgg,
      mockAgg,
      approvedGraduatesCount,
      topViewed,
      topBottlenecks,
    ] = await Promise.all([
      InterviewQuestionModel.aggregate<{
        totalQuestions: number;
        publishedQuestions: number;
        draftQuestions: number;
        hotQuestionsCount: number;
        totalViews: number;
        totalMasteredSignals: number;
        totalNeedsReviewSignals: number;
      }>([
        {
          $group: {
            _id: null,
            totalQuestions: { $sum: 1 },
            publishedQuestions: { $sum: { $cond: ['$isPublished', 1, 0] } },
            draftQuestions: { $sum: { $cond: ['$isPublished', 0, 1] } },
            hotQuestionsCount: { $sum: { $cond: ['$isHot', 1, 0] } },
            totalViews: { $sum: '$viewsCount' },
            totalMasteredSignals: { $sum: '$masteredCount' },
            totalNeedsReviewSignals: { $sum: '$needsReviewCount' },
          },
        },
      ]),
      InterviewQuestionModel.aggregate<{ _id: InterviewPhase; total: number; published: number }>([
        {
          $group: {
            _id: '$phase',
            total: { $sum: 1 },
            published: { $sum: { $cond: ['$isPublished', 1, 0] } },
          },
        },
      ]),
      InterviewQuestionModel.aggregate<{ _id: InterviewCategory; total: number; published: number }>([
        {
          $group: {
            _id: '$category',
            total: { $sum: 1 },
            published: { $sum: { $cond: ['$isPublished', 1, 0] } },
          },
        },
      ]),
      MockInterviewSessionModel.aggregate<{
        totalMockSessions: number;
        completedMockSessions: number;
        avgScore: number;
      }>([
        {
          $group: {
            _id: null,
            totalMockSessions: { $sum: 1 },
            completedMockSessions: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
            avgScore: {
              $avg: {
                $cond: [{ $eq: ['$status', 'completed'] }, '$readinessScorePercent', null],
              },
            },
          },
        },
      ]),
      UserModel.countDocuments({
        $or: [
          { 'interviewAccess.isInternshipGraduate': true },
          { 'interviewAccess.fullAccessGranted': true },
        ],
      }),
      InterviewQuestionModel.find(
        {},
        {
          _id: 1,
          slug: 1,
          title: 1,
          category: 1,
          phase: 1,
          accessPolicy: 1,
          viewsCount: 1,
          masteredCount: 1,
          needsReviewCount: 1,
        }
      )
        .sort({ viewsCount: -1 })
        .limit(10)
        .lean<InterviewQuestionRaw[]>(),
      InterviewQuestionModel.find(
        { needsReviewCount: { $gt: 0 } },
        {
          _id: 1,
          slug: 1,
          title: 1,
          category: 1,
          phase: 1,
          accessPolicy: 1,
          viewsCount: 1,
          masteredCount: 1,
          needsReviewCount: 1,
        }
      )
        .sort({ needsReviewCount: -1, viewsCount: -1 })
        .limit(10)
        .lean<InterviewQuestionRaw[]>(),
    ]);

    const totals = totalsAgg[0] || {
      totalQuestions: 0,
      publishedQuestions: 0,
      draftQuestions: 0,
      hotQuestionsCount: 0,
      totalViews: 0,
      totalMasteredSignals: 0,
      totalNeedsReviewSignals: 0,
    };
    const mockStats = mockAgg[0] || {
      totalMockSessions: 0,
      completedMockSessions: 0,
      avgScore: 0,
    };

    const phaseByKey = new Map(phaseAgg.map((p) => [p._id, p]));
    const catByKey = new Map(categoryAgg.map((c) => [c._id, c]));

    const mapRankRow = (q: InterviewQuestionRaw) => ({
      id: q._id.toString(),
      slug: q.slug,
      title: q.title,
      category: q.category,
      phase: q.phase,
      accessPolicy: q.accessPolicy,
      viewsCount: q.viewsCount || 0,
      masteredCount: q.masteredCount || 0,
      needsReviewCount: q.needsReviewCount || 0,
    });

    return {
      totalQuestions: totals.totalQuestions,
      publishedQuestions: totals.publishedQuestions,
      draftQuestions: totals.draftQuestions,
      hotQuestionsCount: totals.hotQuestionsCount,
      totalViews: totals.totalViews,
      totalMasteredSignals: totals.totalMasteredSignals,
      totalNeedsReviewSignals: totals.totalNeedsReviewSignals,
      totalMockSessions: mockStats.totalMockSessions,
      completedMockSessions: mockStats.completedMockSessions,
      avgMockScorePercent: Math.round(mockStats.avgScore || 0),
      approvedGraduatesCount,
      byPhase: INTERVIEW_PHASES.map((phase) => ({
        phase,
        total: phaseByKey.get(phase)?.total ?? 0,
        published: phaseByKey.get(phase)?.published ?? 0,
      })),
      byCategory: INTERVIEW_CATEGORIES.map((category) => ({
        category,
        total: catByKey.get(category)?.total ?? 0,
        published: catByKey.get(category)?.published ?? 0,
      })).filter((c) => c.total > 0),
      topViewedQuestions: topViewed.map(mapRankRow),
      topBottleneckQuestions: topBottlenecks.map(mapRankRow),
    };
  }

  public async listAdminGraduates(
    query: AdminGraduatesListQuery
  ): Promise<AdminGraduatesListResponseDto> {
    ensureDbConnected();

    const andConditions: Record<string, unknown>[] = [];
    if (query.onlyApproved) {
      andConditions.push({
        $or: [
          { 'interviewAccess.isInternshipGraduate': true },
          { 'interviewAccess.fullAccessGranted': true },
        ],
      });
    }

    if (query.q && query.q.trim().length > 0) {
      const rx = new RegExp(escapeRegex(query.q.trim().slice(0, 80)), 'i');
      andConditions.push({
        $or: [
          { firstName: { $regex: rx } },
          { lastName: { $regex: rx } },
          { phoneE164: { $regex: rx } },
        ],
      });
    }

    const filter: Record<string, unknown> =
      andConditions.length === 0
        ? {}
        : andConditions.length === 1
          ? andConditions[0]
          : { $and: andConditions };

    const skip = (query.page - 1) * query.limit;
    const [users, total] = await Promise.all([
      UserModel.find(filter, {
        _id: 1,
        firstName: 1,
        lastName: 1,
        phoneE164: 1,
        roles: 1,
        interviewAccess: 1,
        createdAt: 1,
      })
        .sort({
          'interviewAccess.isInternshipGraduate': -1,
          'interviewAccess.fullAccessGranted': -1,
          createdAt: -1,
        })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      UserModel.countDocuments(filter),
    ]);

    const userIds = users.map((u) => u._id);
    const [enrollCounts, mockCounts] = await Promise.all([
      userIds.length > 0
        ? CourseEnrollmentModel.aggregate<{ _id: Types.ObjectId; count: number }>([
            { $match: { userId: { $in: userIds }, status: 'active' } },
            { $group: { _id: '$userId', count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      userIds.length > 0
        ? MockInterviewSessionModel.aggregate<{ _id: Types.ObjectId; count: number }>([
            { $match: { userId: { $in: userIds }, status: 'completed' } },
            { $group: { _id: '$userId', count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
    ]);

    const enrollCountMap = new Map(enrollCounts.map((e) => [e._id.toString(), e.count]));
    const mockCountMap = new Map(mockCounts.map((m) => [m._id.toString(), m.count]));

    const totalPages = Math.ceil(total / query.limit);
    return {
      items: users.map((u) => ({
        userId: u._id.toString(),
        fullName: formatUserDisplayName(u),
        phoneMasked: maskPhoneNumber(u.phoneE164),
        roles: u.roles || [],
        interviewAccess: serializeUserInterviewAccess(u.interviewAccess ?? null),
        enrolledCoursesCount: enrollCountMap.get(u._id.toString()) ?? 0,
        completedMockSessionsCount: mockCountMap.get(u._id.toString()) ?? 0,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasMore: query.page < totalPages,
      },
    };
  }

  public async updateUserInterviewAccess(
    targetUserId: string,
    input: AdminUpdateUserInterviewAccessInput,
    adminActorId: string
  ): Promise<{ userId: string; interviewAccess: UserInterviewAccessDto }> {
    ensureDbConnected();

    if (!isValidObjectIdString(targetUserId)) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد.');
    }

    const user = await UserModel.findById(targetUserId);
    if (!user) {
      throw new NotFoundError('کاربر مورد نظر یافت نشد.');
    }

    const wasGranted = Boolean(
      user.interviewAccess?.isInternshipGraduate || user.interviewAccess?.fullAccessGranted
    );
    const nowGranted = Boolean(input.isInternshipGraduate || input.fullAccessGranted);

    user.interviewAccess = {
      isInternshipGraduate: Boolean(input.isInternshipGraduate),
      fullAccessGranted: Boolean(input.fullAccessGranted),
      grantedAt: nowGranted ? new Date() : null,
      grantedBy:
        nowGranted && Types.ObjectId.isValid(adminActorId) ? new Types.ObjectId(adminActorId) : null,
      note: input.note ? input.note.trim().slice(0, 500) : null,
    };

    await user.save();

    // Dispatch celebratory in-app notification when newly granting full interview access
    if (!wasGranted && nowGranted) {
      void notificationService.createForUser({
        userId: user._id,
        type: 'system',
        title: 'دسترسی کامل بانک سوالات استخدامی فعال شد!',
        message: input.isInternshipGraduate
          ? 'تبریک! وضعیت کارآموزی/فارغ‌التحصیلی شما تایید شد و دسترسی کامل به تمام ۴ فاز بانک سوالات مصاحبه و شبیه‌ساز نامحدود برایتان فعال گردید.'
          : 'دسترسی کامل به تمام ۴ فاز بانک سوالات مصاحبه و شبیه‌ساز نامحدود توسط تیم تکا برای حساب شما فعال شد.',
        actionUrl: '/interview-bank',
        actionLabel: 'ورود به بانک مصاحبه',
      });
    }

    return {
      userId: user._id.toString(),
      interviewAccess: serializeUserInterviewAccess(user.interviewAccess),
    };
  }
}

export const interviewService = new InterviewService();
