import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import {
  AdminBulkImportItemSchema,
  AdminCreateInterviewQuestionSchema,
  hasAdminPermission,
  normalizeInterviewTag,
} from '@techa/shared';
import {
  buildEmptyUserContext,
  CourseMetadataEntry,
  evaluateQuestionAccessFromContext,
  stripProtectedAnswerFields,
  UserInterviewContext,
} from '../../src/modules/interviews/interview-access.service';

const COURSE_ID = new Types.ObjectId('64b000000000000000000001');
const COURSE_MAP = new Map<string, CourseMetadataEntry>([
  [
    COURSE_ID.toString(),
    {
      id: COURSE_ID.toString(),
      slug: 'react-pro',
      title: 'دوره تخصصی React',
      isFree: false,
      effectivePrice: 1500000,
      thumbnailUrl: null,
      hasPublishedFinalExam: true,
    },
  ],
]);

function makeUserCtx(overrides: Partial<UserInterviewContext> = {}): UserInterviewContext {
  return {
    ...buildEmptyUserContext(),
    isAuthenticated: true,
    userId: '64b000000000000000000099',
    ...overrides,
  };
}

describe('InterviewAccessService — 4-Phase Access Engine', () => {
  it('allows guests on free questions and locks login_required questions', () => {
    const guest = buildEmptyUserContext();

    const freeEval = evaluateQuestionAccessFromContext(
      {
        accessPolicy: 'free',
        minCourseProgressPercent: 0,
        requireFinalExamPass: false,
        relatedCourseIds: [],
      },
      guest,
      COURSE_MAP
    );
    expect(freeEval.hasAccess).toBe(true);
    expect(freeEval.locked).toBe(false);
    expect(freeEval.unlockGuidance).toBeNull();

    const loginEval = evaluateQuestionAccessFromContext(
      {
        accessPolicy: 'login_required',
        minCourseProgressPercent: 0,
        requireFinalExamPass: false,
        relatedCourseIds: [],
      },
      guest,
      COURSE_MAP
    );
    expect(loginEval.hasAccess).toBe(false);
    expect(loginEval.locked).toBe(true);
    expect(loginEval.unlockGuidance?.reason).toBe('LOGIN_REQUIRED');
  });

  it('unlocks login_required for any authenticated user', () => {
    const user = makeUserCtx();
    const res = evaluateQuestionAccessFromContext(
      {
        accessPolicy: 'login_required',
        minCourseProgressPercent: 0,
        requireFinalExamPass: false,
        relatedCourseIds: [],
      },
      user,
      COURSE_MAP
    );
    expect(res.hasAccess).toBe(true);
    expect(res.locked).toBe(false);
  });

  it('enforces COURSE_REQUIRED and PROGRESS_REQUIRED on course_buyers questions', () => {
    const nonBuyer = makeUserCtx();
    const lockedByCourse = evaluateQuestionAccessFromContext(
      {
        accessPolicy: 'course_buyers',
        minCourseProgressPercent: 50,
        requireFinalExamPass: false,
        relatedCourseIds: [COURSE_ID],
      },
      nonBuyer,
      COURSE_MAP
    );
    expect(lockedByCourse.hasAccess).toBe(false);
    expect(lockedByCourse.unlockGuidance?.reason).toBe('COURSE_REQUIRED');
    expect(lockedByCourse.unlockGuidance?.requiredCourses).toHaveLength(1);

    const partialBuyer = makeUserCtx({
      enrolledCourseIds: new Set([COURSE_ID.toString()]),
      progressByCourseId: new Map([[COURSE_ID.toString(), 35]]),
    });
    const lockedByProgress = evaluateQuestionAccessFromContext(
      {
        accessPolicy: 'course_buyers',
        minCourseProgressPercent: 50,
        requireFinalExamPass: false,
        relatedCourseIds: [COURSE_ID],
      },
      partialBuyer,
      COURSE_MAP
    );
    expect(lockedByProgress.hasAccess).toBe(false);
    expect(lockedByProgress.unlockGuidance?.reason).toBe('PROGRESS_REQUIRED');
    expect(lockedByProgress.unlockGuidance?.currentProgressPercent).toBe(35);
    expect(lockedByProgress.unlockGuidance?.requiredProgressPercent).toBe(50);

    const readyBuyer = makeUserCtx({
      enrolledCourseIds: new Set([COURSE_ID.toString()]),
      progressByCourseId: new Map([[COURSE_ID.toString(), 55]]),
    });
    const unlocked = evaluateQuestionAccessFromContext(
      {
        accessPolicy: 'course_buyers',
        minCourseProgressPercent: 50,
        requireFinalExamPass: false,
        relatedCourseIds: [COURSE_ID],
      },
      readyBuyer,
      COURSE_MAP
    );
    expect(unlocked.hasAccess).toBe(true);
    expect(unlocked.locked).toBe(false);
  });

  it('enforces graduation progress + final exam on graduates_only unless internship/admin grant is set', () => {
    const q = {
      accessPolicy: 'graduates_only' as const,
      minCourseProgressPercent: 80,
      requireFinalExamPass: true,
      relatedCourseIds: [COURSE_ID],
    };

    const enrolledNoExam = makeUserCtx({
      enrolledCourseIds: new Set([COURSE_ID.toString()]),
      progressByCourseId: new Map([[COURSE_ID.toString(), 90]]),
      publishedFinalExamCourseIds: new Set([COURSE_ID.toString()]),
      passedFinalExamCourseIds: new Set(),
    });
    const denied = evaluateQuestionAccessFromContext(q, enrolledNoExam, COURSE_MAP);
    expect(denied.hasAccess).toBe(false);
    expect(denied.unlockGuidance?.reason).toBe('GRADUATE_REQUIRED');
    expect(denied.unlockGuidance?.needsFinalExamPass).toBe(true);
    expect(denied.unlockGuidance?.hasPassedFinalExam).toBe(false);

    const graduate = makeUserCtx({
      enrolledCourseIds: new Set([COURSE_ID.toString()]),
      progressByCourseId: new Map([[COURSE_ID.toString(), 85]]),
      publishedFinalExamCourseIds: new Set([COURSE_ID.toString()]),
      passedFinalExamCourseIds: new Set([COURSE_ID.toString()]),
    });
    expect(evaluateQuestionAccessFromContext(q, graduate, COURSE_MAP).hasAccess).toBe(true);

    const internApproved = makeUserCtx({
      hasGlobalFullAccess: true,
      interviewAccess: {
        isInternshipGraduate: true,
        fullAccessGranted: true,
        grantedAt: new Date().toISOString(),
        grantedBy: null,
        note: 'تایید کارآموزی',
      },
    });
    expect(evaluateQuestionAccessFromContext(q, internApproved, COURSE_MAP).hasAccess).toBe(true);
  });

  it('strictly strips all 6 protected answer fields from locked payloads', () => {
    const raw = {
      id: '123',
      title: 'Closure در جاوااسکریپت',
      prompt: 'خروجی کد چیست؟',
      quickAnswer30s: 'SECRET 30s',
      deepExplanation: 'SECRET deep',
      followUpTraps: [{ question: 'trap', idealAnswer: 'SECRET trap' }],
      commonMistakes: ['SECRET mistake'],
      expectedOutput: 'SECRET output',
      solutionCode: { html: '', css: '', js: 'console.log(1)' },
    };

    const stripped = stripProtectedAnswerFields(raw);
    expect(stripped.title).toBe(raw.title);
    expect(stripped.prompt).toBe(raw.prompt);
    expect('quickAnswer30s' in stripped).toBe(false);
    expect('deepExplanation' in stripped).toBe(false);
    expect('followUpTraps' in stripped).toBe(false);
    expect('commonMistakes' in stripped).toBe(false);
    expect('expectedOutput' in stripped).toBe(false);
    expect('solutionCode' in stripped).toBe(false);
  });
});

describe('Interview Schemas & RBAC', () => {
  it('validates create and bulk import payloads and normalizes tags', () => {
    expect(normalizeInterviewTag('  Event Loop! ')).toBe('event-loop');

    const created = AdminCreateInterviewQuestionSchema.safeParse({
      title: 'تفاوت var و let و const در جاوااسکریپت',
      category: 'javascript',
      phase: 'phase_1_screening',
      seniority: 'junior',
      questionType: 'conceptual',
      accessPolicy: 'free',
      tags: ['Hoisting', 'Scope', 'hoisting'],
      prompt: 'تفاوت اصلی scope و hoisting در var و let و const را توضیح دهید.',
      quickAnswer30s: 'var دارای function scope است...',
    });
    expect(created.success).toBe(true);
    if (created.success) {
      expect(created.data.tags).toEqual(['hoisting', 'scope']);
    }

    const bulkItem = AdminBulkImportItemSchema.safeParse({
      title: 'خروجی setTimeout داخل حلقه for با var',
      category: 'javascript',
      phase: 'phase_3_live_coding',
      seniority: 'mid',
      questionType: 'output_prediction',
      accessPolicy: 'course_buyers',
      relatedCourseSlugs: ['javascript-mastery'],
      prompt: 'خروجی قطعه کد زیر چیست؟',
      expectedOutput: '3 3 3',
    });
    expect(bulkItem.success).toBe(true);
  });

  it('restricts graduate access management permission to admin and super_admin only', () => {
    expect(hasAdminPermission(['content_editor'], 'interviews:read')).toBe(true);
    expect(hasAdminPermission(['content_editor'], 'interviews:manage')).toBe(true);
    expect(hasAdminPermission(['content_editor'], 'interviews:manage_access')).toBe(false);
    expect(hasAdminPermission(['content_manager'], 'interviews:manage_access')).toBe(false);
    expect(hasAdminPermission(['admin'], 'interviews:manage_access')).toBe(true);
    expect(hasAdminPermission(['super_admin'], 'interviews:manage_access')).toBe(true);
  });
});
