import { Types } from 'mongoose';
import {
  computeCoursePricing,
  INTERVIEW_DEFAULT_GRADUATE_PROGRESS,
  InterviewCourseRefDto,
  InterviewUnlockGuidanceDto,
  UserInterviewAccessDto,
  UserRole,
} from '@techa/shared';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { UserCourseProgressModel } from '../../models/user-course-progress.model';
import { ExamModel } from '../../models/exam.model';
import { ExamAttemptModel } from '../../models/exam-attempt.model';
import { UserModel, UserInterviewAccessRaw } from '../../models/user.model';
import { InterviewQuestionRaw } from '../../models/interview-question.model';

export interface InterviewActorContext {
  userId?: string | null;
  roles?: readonly UserRole[];
}

export interface RequiredInterviewActorContext {
  userId: string;
  roles?: readonly UserRole[];
}

export interface CourseMetadataEntry {
  id: string;
  slug: string;
  title: string;
  isFree: boolean;
  effectivePrice: number;
  thumbnailUrl: string | null;
  hasPublishedFinalExam: boolean;
}

export interface UserInterviewContext {
  isAuthenticated: boolean;
  userId: string | null;
  isStaff: boolean;
  interviewAccess: UserInterviewAccessDto;
  hasGlobalFullAccess: boolean;
  enrolledCourseIds: Set<string>;
  progressByCourseId: Map<string, number>;
  passedFinalExamCourseIds: Set<string>;
  publishedFinalExamCourseIds: Set<string>;
}

export interface QuestionAccessEvaluation {
  hasAccess: boolean;
  locked: boolean;
  unlockGuidance: InterviewUnlockGuidanceDto | null;
}

const STAFF_ROLES = new Set<UserRole>(['super_admin', 'admin', 'content_manager', 'content_editor']);

export function isInterviewStaffRoles(roles?: readonly UserRole[]): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((r) => STAFF_ROLES.has(r));
}

export function serializeUserInterviewAccess(
  raw?: UserInterviewAccessRaw | null
): UserInterviewAccessDto {
  return {
    isInternshipGraduate: Boolean(raw?.isInternshipGraduate),
    fullAccessGranted: Boolean(raw?.fullAccessGranted),
    grantedAt: raw?.grantedAt ? new Date(raw.grantedAt).toISOString() : null,
    grantedBy: raw?.grantedBy ? raw.grantedBy.toString() : null,
    note: raw?.note ?? null,
  };
}

export function buildEmptyUserContext(): UserInterviewContext {
  return {
    isAuthenticated: false,
    userId: null,
    isStaff: false,
    interviewAccess: {
      isInternshipGraduate: false,
      fullAccessGranted: false,
      grantedAt: null,
      grantedBy: null,
      note: null,
    },
    hasGlobalFullAccess: false,
    enrolledCourseIds: new Set(),
    progressByCourseId: new Map(),
    passedFinalExamCourseIds: new Set(),
    publishedFinalExamCourseIds: new Set(),
  };
}

export function buildCourseRefForUser(
  course: CourseMetadataEntry,
  ctx: UserInterviewContext
): InterviewCourseRefDto {
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    isFree: course.isFree,
    effectivePrice: course.effectivePrice,
    thumbnailUrl: course.thumbnailUrl,
    isEnrolled: ctx.isAuthenticated ? ctx.enrolledCourseIds.has(course.id) : false,
    progressPercent: ctx.isAuthenticated ? ctx.progressByCourseId.get(course.id) ?? 0 : 0,
    finalExamPassed: ctx.isAuthenticated ? ctx.passedFinalExamCourseIds.has(course.id) : false,
    hasPublishedFinalExam: ctx.publishedFinalExamCourseIds.has(course.id) || course.hasPublishedFinalExam,
  };
}

/**
 * Pure, deterministic access evaluator (safe for direct unit testing & zero N+1).
 */
export function evaluateQuestionAccessFromContext(
  question: Pick<
    InterviewQuestionRaw,
    'accessPolicy' | 'minCourseProgressPercent' | 'requireFinalExamPass' | 'relatedCourseIds'
  >,
  ctx: UserInterviewContext,
  courseMap: Map<string, CourseMetadataEntry>
): QuestionAccessEvaluation {
  // Staff & explicitly approved graduates/full-access users unlock all questions
  if (ctx.isStaff || ctx.hasGlobalFullAccess) {
    return { hasAccess: true, locked: false, unlockGuidance: null };
  }

  const requiredCourses = (question.relatedCourseIds || [])
    .map((id) => courseMap.get(id.toString()))
    .filter((c): c is CourseMetadataEntry => Boolean(c))
    .map((c) => buildCourseRefForUser(c, ctx));

  if (question.accessPolicy === 'free') {
    return { hasAccess: true, locked: false, unlockGuidance: null };
  }

  if (!ctx.isAuthenticated) {
    return {
      hasAccess: false,
      locked: true,
      unlockGuidance: {
        reason: 'LOGIN_REQUIRED',
        requiredCourses,
        message: 'برای مشاهده پاسخ استاندارد، تحلیل عمیق و اجرای زنده کد، وارد حساب کاربری خود شوید.',
      },
    };
  }

  if (question.accessPolicy === 'login_required') {
    return { hasAccess: true, locked: false, unlockGuidance: null };
  }

  if (question.accessPolicy === 'course_buyers') {
    const linkedIds = (question.relatedCourseIds || []).map((id) => id.toString());
    const minProgress = Math.max(0, Math.min(100, Number(question.minCourseProgressPercent || 0)));

    if (linkedIds.length === 0) {
      // Fallback: if no specific courses linked, any active paid enrollment unlocks it
      if (ctx.enrolledCourseIds.size > 0) {
        return { hasAccess: true, locked: false, unlockGuidance: null };
      }
      return {
        hasAccess: false,
        locked: true,
        unlockGuidance: {
          reason: 'COURSE_REQUIRED',
          requiredCourses: [],
          message: 'برای دسترسی به این سوال، در یکی از دوره‌های تخصصی تکا ثبت‌نام کنید.',
        },
      };
    }

    const enrolledLinkedIds = linkedIds.filter((id) => ctx.enrolledCourseIds.has(id));
    if (enrolledLinkedIds.length === 0) {
      return {
        hasAccess: false,
        locked: true,
        unlockGuidance: {
          reason: 'COURSE_REQUIRED',
          requiredProgressPercent: minProgress > 0 ? minProgress : undefined,
          requiredCourses,
          message:
            minProgress > 0
              ? `با خرید یکی از دوره‌های مرتبط و رسیدن به حداقل ${minProgress.toLocaleString('fa-IR')}٪ پیشرفت، این سوال خودکار برایتان باز می‌شود.`
              : 'با خرید یکی از دوره‌های مرتبط، تمام سوالات فاز ۲ و ۳ این تخصص خودکار برایتان باز می‌شود.',
        },
      };
    }

    // User owns at least one linked course; check optional progress threshold
    const bestProgress = enrolledLinkedIds.reduce(
      (max, id) => Math.max(max, ctx.progressByCourseId.get(id) ?? 0),
      0
    );

    if (minProgress > 0 && bestProgress < minProgress) {
      return {
        hasAccess: false,
        locked: true,
        unlockGuidance: {
          reason: 'PROGRESS_REQUIRED',
          currentProgressPercent: bestProgress,
          requiredProgressPercent: minProgress,
          requiredCourses,
          message: `پیشرفت فعلی شما ${bestProgress.toLocaleString('fa-IR')}٪ است. برای باز شدن این چالش باید حداقل ${minProgress.toLocaleString('fa-IR')}٪ از دوره را تکمیل کنید.`,
        },
      };
    }

    return { hasAccess: true, locked: false, unlockGuidance: null };
  }

  // graduates_only policy
  const linkedIds = (question.relatedCourseIds || []).map((id) => id.toString());
  const requiredProgress =
    question.minCourseProgressPercent && question.minCourseProgressPercent > 0
      ? Math.min(100, question.minCourseProgressPercent)
      : INTERVIEW_DEFAULT_GRADUATE_PROGRESS;
  const requireFinalExam = Boolean(question.requireFinalExamPass);

  if (linkedIds.length === 0) {
    return {
      hasAccess: false,
      locked: true,
      unlockGuidance: {
        reason: 'GRADUATE_REQUIRED',
        requiredProgressPercent: requiredProgress,
        needsFinalExamPass: requireFinalExam,
        requiredCourses: [],
        message:
          'این بخش ویژه فارغ‌التحصیلان دوره‌ها و کارآموزان تاییدشده تکا است. پس از تایید اتمام کارآموزی یا فارغ‌التحصیلی، دسترسی کامل فعال می‌شود.',
      },
    };
  }

  let bestProgress = 0;
  let passedAnyRequiredExam = false;
  let needsExamOnBestCourse = false;

  for (const cid of linkedIds) {
    if (!ctx.enrolledCourseIds.has(cid)) continue;
    const progress = ctx.progressByCourseId.get(cid) ?? 0;
    const courseHasFinalExam =
      ctx.publishedFinalExamCourseIds.has(cid) ||
      Boolean(courseMap.get(cid)?.hasPublishedFinalExam);
    const passedExam = ctx.passedFinalExamCourseIds.has(cid);
    const mustPassExam = requireFinalExam && courseHasFinalExam;

    if (progress >= requiredProgress && (!mustPassExam || passedExam)) {
      return { hasAccess: true, locked: false, unlockGuidance: null };
    }

    if (progress >= bestProgress) {
      bestProgress = progress;
      passedAnyRequiredExam = passedExam;
      needsExamOnBestCourse = mustPassExam;
    }
  }

  return {
    hasAccess: false,
    locked: true,
    unlockGuidance: {
      reason: 'GRADUATE_REQUIRED',
      currentProgressPercent: bestProgress,
      requiredProgressPercent: requiredProgress,
      needsFinalExamPass: needsExamOnBestCourse,
      hasPassedFinalExam: passedAnyRequiredExam,
      requiredCourses,
      message: needsExamOnBestCourse
        ? `این بخش ویژه فارغ‌التحصیلان و کارآموزان تاییدشده است. حداقل ${requiredProgress.toLocaleString('fa-IR')}٪ پیشرفت در دوره + قبولی در آزمون پایانی یا تایید اتمام کارآموزی نیاز است.`
        : `این بخش ویژه فارغ‌التحصیلان و کارآموزان تاییدشده است. حداقل ${requiredProgress.toLocaleString('fa-IR')}٪ پیشرفت در دوره مرتبط یا تایید اتمام کارآموزی نیاز است.`,
    },
  };
}

/**
 * Strips all protected answer fields strictly on the server when a question is locked.
 */
export function stripProtectedAnswerFields<T extends Record<string, unknown>>(obj: T): T {
  const clone = { ...obj };
  delete clone.quickAnswer30s;
  delete clone.deepExplanation;
  delete clone.followUpTraps;
  delete clone.commonMistakes;
  delete clone.expectedOutput;
  delete clone.solutionCode;
  return clone;
}

export class InterviewAccessService {
  /**
   * Batch-loads all user enrollment, progress, final exam pass, and graduate flags in parallel (zero N+1).
   */
  public async loadUserContext(
    actor?: InterviewActorContext | null,
    relevantCourseIds: Types.ObjectId[] = []
  ): Promise<UserInterviewContext> {
    if (!actor?.userId || !Types.ObjectId.isValid(actor.userId)) {
      return buildEmptyUserContext();
    }

    const userObjId = new Types.ObjectId(actor.userId);
    const isStaff = isInterviewStaffRoles(actor.roles);
    const now = new Date();

    const uniqueCourseIdStrings = Array.from(new Set(relevantCourseIds.map((id) => id.toString())));
    const uniqueCourseObjIds = uniqueCourseIdStrings.map((id) => new Types.ObjectId(id));

    const [userDoc, enrollments, progressDocs, finalExams, passedAttempts] = await Promise.all([
      UserModel.findById(userObjId, { interviewAccess: 1 }).lean(),
      CourseEnrollmentModel.find(
        {
          userId: userObjId,
          status: 'active',
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        },
        { courseId: 1 }
      ).lean(),
      UserCourseProgressModel.find(
        { userId: userObjId },
        { courseId: 1, progressPercent: 1 }
      ).lean(),
      uniqueCourseObjIds.length > 0
        ? ExamModel.find(
            {
              courseId: { $in: uniqueCourseObjIds },
              examType: 'final',
              isPublished: true,
            },
            { _id: 1, courseId: 1 }
          ).lean()
        : ExamModel.find({ examType: 'final', isPublished: true }, { _id: 1, courseId: 1 }).lean(),
      ExamAttemptModel.find(
        {
          userId: userObjId,
          passed: true,
          status: 'submitted',
        },
        { examId: 1, courseId: 1 }
      ).lean(),
    ]);

    const interviewAccess = serializeUserInterviewAccess(userDoc?.interviewAccess ?? null);
    const hasGlobalFullAccess =
      interviewAccess.isInternshipGraduate || interviewAccess.fullAccessGranted;

    const enrolledCourseIds = new Set<string>(enrollments.map((e) => e.courseId.toString()));
    const progressByCourseId = new Map<string, number>();
    for (const p of progressDocs) {
      progressByCourseId.set(p.courseId.toString(), Math.min(100, Math.max(0, p.progressPercent || 0)));
    }

    const finalExamIdsById = new Map<string, string>();
    const publishedFinalExamCourseIds = new Set<string>();
    for (const ex of finalExams) {
      finalExamIdsById.set(ex._id.toString(), ex.courseId.toString());
      publishedFinalExamCourseIds.add(ex.courseId.toString());
    }

    const passedFinalExamCourseIds = new Set<string>();
    for (const att of passedAttempts) {
      const courseIdFromFinal = finalExamIdsById.get(att.examId.toString());
      if (courseIdFromFinal) {
        passedFinalExamCourseIds.add(courseIdFromFinal);
      }
    }

    return {
      isAuthenticated: true,
      userId: actor.userId,
      isStaff,
      interviewAccess,
      hasGlobalFullAccess,
      enrolledCourseIds,
      progressByCourseId,
      passedFinalExamCourseIds,
      publishedFinalExamCourseIds,
    };
  }

  /**
   * Batch-loads Course metadata (+ published final exam existence) for a list of course IDs.
   */
  public async loadCourseMetadataMap(
    courseIds: Types.ObjectId[],
    publishedFinalExamCourseIds?: Set<string>
  ): Promise<Map<string, CourseMetadataEntry>> {
    const map = new Map<string, CourseMetadataEntry>();
    if (!courseIds.length) return map;

    const uniqueIds = Array.from(new Set(courseIds.map((id) => id.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [courses, finalExams] = await Promise.all([
      CourseModel.find(
        { _id: { $in: uniqueIds } },
        {
          _id: 1,
          slug: 1,
          title: 1,
          price: 1,
          discountPrice: 1,
          isFree: 1,
          coverStorageKey: 1,
        }
      ).lean<CourseRaw[]>(),
      publishedFinalExamCourseIds
        ? Promise.resolve([])
        : ExamModel.find(
            {
              courseId: { $in: uniqueIds },
              examType: 'final',
              isPublished: true,
            },
            { courseId: 1 }
          ).lean(),
    ]);

    const finalExamSet =
      publishedFinalExamCourseIds ??
      new Set<string>(finalExams.map((e) => e.courseId.toString()));

    for (const c of courses) {
      const pricing = computeCoursePricing({
        price: c.price,
        discountPrice: c.discountPrice,
        isFree: c.isFree,
      });
      const idStr = c._id.toString();
      map.set(idStr, {
        id: idStr,
        slug: c.slug,
        title: c.title,
        isFree: pricing.isFree,
        effectivePrice: pricing.effectivePrice,
        thumbnailUrl: c.coverStorageKey ? `/api/v1/public/media/${c.coverStorageKey}` : null,
        hasPublishedFinalExam: finalExamSet.has(idStr),
      });
    }

    return map;
  }

  /**
   * Primary reusable batch access evaluator for any list of InterviewQuestion documents.
   */
  public async evaluateUserInterviewAccess(
    actor: InterviewActorContext | null | undefined,
    questions: Pick<
      InterviewQuestionRaw,
      '_id' | 'accessPolicy' | 'minCourseProgressPercent' | 'requireFinalExamPass' | 'relatedCourseIds'
    >[]
  ): Promise<{
    context: UserInterviewContext;
    courseMap: Map<string, CourseMetadataEntry>;
    evaluations: Map<string, QuestionAccessEvaluation>;
  }> {
    const allCourseIds: Types.ObjectId[] = [];
    for (const q of questions) {
      for (const cid of q.relatedCourseIds || []) {
        allCourseIds.push(cid);
      }
    }

    const context = await this.loadUserContext(actor, allCourseIds);
    const courseMap = await this.loadCourseMetadataMap(
      allCourseIds,
      context.publishedFinalExamCourseIds
    );

    const evaluations = new Map<string, QuestionAccessEvaluation>();
    for (const q of questions) {
      evaluations.set(q._id.toString(), evaluateQuestionAccessFromContext(q, context, courseMap));
    }

    return { context, courseMap, evaluations };
  }

  /**
   * Checks whether a user qualifies for unlimited Full Mock Interviews (graduate / internship approved / staff).
   */
  public hasCourseGraduation(ctx: UserInterviewContext): boolean {
    if (ctx.isStaff || ctx.hasGlobalFullAccess) return true;
    for (const cid of ctx.enrolledCourseIds) {
      const progress = ctx.progressByCourseId.get(cid) ?? 0;
      const hasFinal = ctx.publishedFinalExamCourseIds.has(cid);
      const passedFinal = ctx.passedFinalExamCourseIds.has(cid);
      if (progress >= INTERVIEW_DEFAULT_GRADUATE_PROGRESS && (!hasFinal || passedFinal)) {
        return true;
      }
    }
    return false;
  }
}

export const interviewAccessService = new InterviewAccessService();
