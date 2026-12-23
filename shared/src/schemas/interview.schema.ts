import { z } from 'zod';
import { ObjectIdSchema } from './primitives.schema';

// =============================================================================
// 1. Constants & Enums
// =============================================================================

export const INTERVIEW_CATEGORIES = [
  'javascript',
  'html-css',
  'typescript',
  'react',
  'nextjs',
  'nodejs',
  'git',
  'web-network',
  'algorithms',
] as const;
export type InterviewCategory = (typeof INTERVIEW_CATEGORIES)[number];

export const INTERVIEW_PHASES = [
  'phase_1_screening',
  'phase_2_core',
  'phase_3_live_coding',
  'phase_4_mock_senior',
] as const;
export type InterviewPhase = (typeof INTERVIEW_PHASES)[number];

export const INTERVIEW_SENIORITIES = ['junior', 'mid', 'senior'] as const;
export type InterviewSeniority = (typeof INTERVIEW_SENIORITIES)[number];

export const INTERVIEW_QUESTION_TYPES = [
  'conceptual',
  'output_prediction',
  'coding_challenge',
] as const;
export type InterviewQuestionType = (typeof INTERVIEW_QUESTION_TYPES)[number];

export const INTERVIEW_ACCESS_POLICIES = [
  'free',
  'login_required',
  'course_buyers',
  'graduates_only',
] as const;
export type InterviewAccessPolicy = (typeof INTERVIEW_ACCESS_POLICIES)[number];

export const INTERVIEW_PROGRESS_STATUSES = ['unseen', 'mastered', 'needs_review'] as const;
export type InterviewProgressStatus = (typeof INTERVIEW_PROGRESS_STATUSES)[number];

export const INTERVIEW_MOCK_SESSION_STATUSES = ['in_progress', 'completed', 'abandoned'] as const;
export type InterviewMockSessionStatus = (typeof INTERVIEW_MOCK_SESSION_STATUSES)[number];

export const INTERVIEW_MOCK_RATINGS = ['unrated', 'mastered', 'partial', 'missed'] as const;
export type InterviewMockRating = (typeof INTERVIEW_MOCK_RATINGS)[number];

export const INTERVIEW_UNLOCK_REASONS = [
  'LOGIN_REQUIRED',
  'COURSE_REQUIRED',
  'PROGRESS_REQUIRED',
  'GRADUATE_REQUIRED',
] as const;
export type InterviewUnlockReason = (typeof INTERVIEW_UNLOCK_REASONS)[number];

export const INTERVIEW_SORT_OPTIONS = ['recommended', 'hot', 'latest', 'popular'] as const;
export type InterviewSortOption = (typeof INTERVIEW_SORT_OPTIONS)[number];

export const INTERVIEW_USER_STATUS_FILTERS = [
  'all',
  'unseen',
  'mastered',
  'needs_review',
  'bookmarked',
] as const;
export type InterviewUserStatusFilter = (typeof INTERVIEW_USER_STATUS_FILTERS)[number];

export const INTERVIEW_MAX_TAGS = 6;
export const INTERVIEW_DEFAULT_GRADUATE_PROGRESS = 80;
export const INTERVIEW_DEMO_QUESTION_COUNT = 5;

export function normalizeInterviewTag(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u0600-\u06ff\u200c._+-]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

// =============================================================================
// 2. Shared Sub-Schemas
// =============================================================================

export const InterviewCodeSnippetSchema = z.object({
  language: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((v) => v.toLowerCase())
    .default('javascript'),
  code: z
    .string()
    .min(1, 'کد نمی‌تواند خالی باشد')
    .max(15000, 'طول کد نمی‌تواند بیش از ۱۵٬۰۰۰ کاراکتر باشد'),
});

export const InterviewSandboxCodeSchema = z.object({
  html: z.string().max(20000).optional().default(''),
  css: z.string().max(20000).optional().default(''),
  js: z.string().max(25000).optional().default(''),
});

export const InterviewFollowUpTrapSchema = z.object({
  question: z.string().trim().min(3, 'متن سوال پیگیری خیلی کوتاه است').max(600),
  idealAnswer: z.string().trim().min(3, 'پاسخ ایده‌آل سوال پیگیری الزامی است').max(4000),
});

const InterviewTagsArraySchema = z
  .array(z.string().trim().min(1).max(40))
  .max(INTERVIEW_MAX_TAGS, `حداکثر ${INTERVIEW_MAX_TAGS} برچسب مجاز است`)
  .default([])
  .transform((tags) => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of tags) {
      const normalized = normalizeInterviewTag(raw);
      if (normalized && normalized.length >= 2 && !seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
      if (out.length >= INTERVIEW_MAX_TAGS) break;
    }
    return out;
  });

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// =============================================================================
// 3. Request Validation Schemas (Public, Student, Mock, Admin)
// =============================================================================

export const InterviewListQuestionsQuerySchema = z.object({
  category: z.union([z.enum(INTERVIEW_CATEGORIES), z.literal('all')]).optional(),
  phase: z.union([z.enum(INTERVIEW_PHASES), z.literal('all')]).optional(),
  seniority: z.union([z.enum(INTERVIEW_SENIORITIES), z.literal('all')]).optional(),
  questionType: z.union([z.enum(INTERVIEW_QUESTION_TYPES), z.literal('all')]).optional(),
  isHot: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true' || v === '1')),
  accessPolicy: z.union([z.enum(INTERVIEW_ACCESS_POLICIES), z.literal('all')]).optional(),
  relatedCourseId: ObjectIdSchema.optional(),
  userStatus: z.enum(INTERVIEW_USER_STATUS_FILTERS).optional().default('all'),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(INTERVIEW_SORT_OPTIONS).optional().default('recommended'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const InterviewUpdateProgressSchema = z
  .object({
    status: z.enum(INTERVIEW_PROGRESS_STATUSES).optional(),
    isBookmarked: z.boolean().optional(),
    personalNote: z.string().max(3000).optional().nullable(),
    lastDraftCode: InterviewSandboxCodeSchema.optional().nullable(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'حداقل یک فیلد برای به‌روزرسانی پیشرفت ارسال کنید',
  });

export const MockInterviewStartSchema = z.object({
  category: z.union([z.enum(INTERVIEW_CATEGORIES), z.literal('all')]).optional().default('all'),
  seniority: z
    .union([z.enum(INTERVIEW_SENIORITIES), z.literal('mixed')])
    .optional()
    .default('mixed'),
  phase: z.union([z.enum(INTERVIEW_PHASES), z.literal('all')]).optional().default('all'),
  questionCount: z.coerce.number().int().min(3).max(20).optional().default(10),
  durationMinutes: z.coerce.number().int().min(5).max(120).optional(),
});

export const MockInterviewRateSchema = z.object({
  questionId: ObjectIdSchema,
  selfRating: z.enum(['mastered', 'partial', 'missed']),
  userNote: z.string().max(1500).optional().nullable(),
});

export const AdminInterviewListQuerySchema = z.object({
  category: z.union([z.enum(INTERVIEW_CATEGORIES), z.literal('all')]).optional(),
  phase: z.union([z.enum(INTERVIEW_PHASES), z.literal('all')]).optional(),
  seniority: z.union([z.enum(INTERVIEW_SENIORITIES), z.literal('all')]).optional(),
  questionType: z.union([z.enum(INTERVIEW_QUESTION_TYPES), z.literal('all')]).optional(),
  accessPolicy: z.union([z.enum(INTERVIEW_ACCESS_POLICIES), z.literal('all')]).optional(),
  isHot: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true' || v === '1')),
  isPublished: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true' || v === '1')),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const AdminInterviewQuestionBaseSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'اسلاگ باید حداقل ۳ کاراکتر باشد')
    .max(140, 'اسلاگ نمی‌تواند بیش از ۱۴۰ کاراکتر باشد')
    .regex(SLUG_PATTERN, 'اسلاگ فقط می‌تواند شامل حروف کوچک انگلیسی، عدد و خط تیره باشد')
    .optional(),
  title: z
    .string()
    .trim()
    .min(5, 'عنوان سوال باید حداقل ۵ کاراکتر باشد')
    .max(200, 'عنوان سوال نمی‌تواند بیش از ۲۰۰ کاراکتر باشد'),
  summary: z
    .string()
    .trim()
    .max(400, 'خلاصه سئو نمی‌تواند بیش از ۴۰۰ کاراکتر باشد')
    .optional()
    .default(''),
  category: z.enum(INTERVIEW_CATEGORIES),
  phase: z.enum(INTERVIEW_PHASES),
  seniority: z.enum(INTERVIEW_SENIORITIES),
  questionType: z.enum(INTERVIEW_QUESTION_TYPES).default('conceptual'),
  accessPolicy: z.enum(INTERVIEW_ACCESS_POLICIES).default('free'),
  minCourseProgressPercent: z.coerce.number().min(0).max(100).default(0),
  requireFinalExamPass: z.boolean().default(false),
  relatedCourseIds: z.array(ObjectIdSchema).max(10).default([]),
  relatedLessonId: ObjectIdSchema.optional().nullable().default(null),
  tags: InterviewTagsArraySchema,
  isHot: z.boolean().default(false),
  isPublished: z.boolean().default(false),
  order: z.coerce.number().int().min(0).max(100000).default(0),
  prompt: z
    .string()
    .trim()
    .min(8, 'صورت سوال باید حداقل ۸ کاراکتر باشد')
    .max(8000, 'صورت سوال نمی‌تواند بیش از ۸٬۰۰۰ کاراکتر باشد'),
  codeSnippet: InterviewCodeSnippetSchema.optional().nullable().default(null),
  starterCode: InterviewSandboxCodeSchema.optional().nullable().default(null),
  quickAnswer30s: z.string().trim().max(2500).optional().default(''),
  deepExplanation: z.string().trim().max(20000).optional().default(''),
  followUpTraps: z.array(InterviewFollowUpTrapSchema).max(10).default([]),
  commonMistakes: z.array(z.string().trim().min(2).max(600)).max(12).default([]),
  expectedOutput: z.string().max(4000).optional().nullable().default(null),
  solutionCode: InterviewSandboxCodeSchema.optional().nullable().default(null),
});

export const AdminCreateInterviewQuestionSchema = AdminInterviewQuestionBaseSchema;

export const AdminUpdateInterviewQuestionSchema = AdminInterviewQuestionBaseSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  {
    message: 'حداقل یک فیلد برای ویرایش ارسال کنید',
  }
);

export const AdminBulkImportItemSchema = AdminInterviewQuestionBaseSchema.extend({
  relatedCourseIds: z.array(ObjectIdSchema).max(10).optional().default([]),
  relatedCourseSlugs: z.array(z.string().trim().min(1).max(140)).max(10).optional().default([]),
  relatedLessonId: ObjectIdSchema.optional().nullable().default(null),
  relatedLessonSlug: z.string().trim().min(1).max(140).optional().nullable().default(null),
});

export const AdminBulkImportInterviewsSchema = z.object({
  questions: z
    .array(z.unknown())
    .min(1, 'حداقل یک سوال برای ورود گروهی لازم است')
    .max(200, 'در هر درخواست حداکثر ۲۰۰ سوال قابل ورود گروهی است'),
});

export const AdminUpdateUserInterviewAccessSchema = z.object({
  isInternshipGraduate: z.boolean(),
  fullAccessGranted: z.boolean(),
  note: z.string().trim().max(500).optional().nullable().default(null),
});

export const AdminGraduatesListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  onlyApproved: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type InterviewListQuestionsQuery = z.infer<typeof InterviewListQuestionsQuerySchema>;
export type InterviewUpdateProgressInput = z.infer<typeof InterviewUpdateProgressSchema>;
export type MockInterviewStartInput = z.infer<typeof MockInterviewStartSchema>;
export type MockInterviewRateInput = z.infer<typeof MockInterviewRateSchema>;
export type AdminInterviewListQuery = z.infer<typeof AdminInterviewListQuerySchema>;
export type AdminCreateInterviewQuestionInput = z.infer<typeof AdminCreateInterviewQuestionSchema>;
export type AdminUpdateInterviewQuestionInput = z.infer<typeof AdminUpdateInterviewQuestionSchema>;
export type AdminBulkImportItemInput = z.infer<typeof AdminBulkImportItemSchema>;
export type AdminUpdateUserInterviewAccessInput = z.infer<typeof AdminUpdateUserInterviewAccessSchema>;
export type AdminGraduatesListQuery = z.infer<typeof AdminGraduatesListQuerySchema>;

// =============================================================================
// 4. Response DTOs
// =============================================================================

export interface InterviewCodeSnippetDto {
  language: string;
  code: string;
}

export interface InterviewSandboxCodeDto {
  html: string;
  css: string;
  js: string;
}

export interface InterviewFollowUpTrapDto {
  question: string;
  idealAnswer: string;
}

export interface InterviewCourseRefDto {
  id: string;
  slug: string;
  title: string;
  isFree: boolean;
  effectivePrice: number;
  thumbnailUrl: string | null;
  progressPercent?: number;
  isEnrolled?: boolean;
  finalExamPassed?: boolean;
  hasPublishedFinalExam?: boolean;
}

export interface InterviewLessonRefDto {
  id: string;
  slug: string;
  title: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
}

export interface InterviewUnlockGuidanceDto {
  reason: InterviewUnlockReason;
  currentProgressPercent?: number;
  requiredProgressPercent?: number;
  needsFinalExamPass?: boolean;
  hasPassedFinalExam?: boolean;
  requiredCourses: InterviewCourseRefDto[];
  message: string;
}

export interface UserInterviewProgressDto {
  status: InterviewProgressStatus;
  isBookmarked: boolean;
  personalNote: string | null;
  lastDraftCode: InterviewSandboxCodeDto | null;
  reviewedAt: string | null;
}

export interface UserInterviewAccessDto {
  isInternshipGraduate: boolean;
  fullAccessGranted: boolean;
  grantedAt: string | null;
  grantedBy: string | null;
  note: string | null;
}

export interface InterviewQuestionListItemDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  accessPolicy: InterviewAccessPolicy;
  minCourseProgressPercent: number;
  requireFinalExamPass: boolean;
  tags: string[];
  isHot: boolean;
  prompt: string;
  codeSnippet: InterviewCodeSnippetDto | null;
  quickAnswer30sPreview: string | null;
  relatedCourses: InterviewCourseRefDto[];
  viewsCount: number;
  masteredCount: number;
  needsReviewCount: number;
  locked: boolean;
  unlockGuidance: InterviewUnlockGuidanceDto | null;
  userProgress: {
    status: InterviewProgressStatus;
    isBookmarked: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface InterviewQuestionNeighborDto {
  slug: string;
  title: string;
  phase: InterviewPhase;
  locked: boolean;
}

export interface InterviewQuestionDetailDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  accessPolicy: InterviewAccessPolicy;
  minCourseProgressPercent: number;
  requireFinalExamPass: boolean;
  tags: string[];
  isHot: boolean;
  order: number;
  prompt: string;
  codeSnippet: InterviewCodeSnippetDto | null;
  starterCode: InterviewSandboxCodeDto | null;
  relatedCourses: InterviewCourseRefDto[];
  relatedLesson: InterviewLessonRefDto | null;
  viewsCount: number;
  masteredCount: number;
  needsReviewCount: number;
  locked: boolean;
  unlockGuidance: InterviewUnlockGuidanceDto | null;
  userProgress: UserInterviewProgressDto | null;
  // Protected fields strictly omitted/undefined when locked === true
  quickAnswer30s?: string;
  deepExplanation?: string;
  followUpTraps?: InterviewFollowUpTrapDto[];
  commonMistakes?: string[];
  expectedOutput?: string | null;
  solutionCode?: InterviewSandboxCodeDto | null;
  prevQuestion: InterviewQuestionNeighborDto | null;
  nextQuestion: InterviewQuestionNeighborDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface InterviewPhaseSummaryDto {
  phase: InterviewPhase;
  totalCount: number;
  unlockedCount: number;
  masteredCount: number;
  needsReviewCount: number;
}

export interface InterviewCategorySummaryDto {
  category: InterviewCategory;
  totalCount: number;
  masteredCount: number;
}

export interface InterviewPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface InterviewListQuestionsResponseDto {
  items: InterviewQuestionListItemDto[];
  pagination: InterviewPaginationDto;
  phaseSummary: InterviewPhaseSummaryDto[];
  categorySummary: InterviewCategorySummaryDto[];
  userSummary: {
    isAuthenticated: boolean;
    hasFullAccess: boolean;
    isInternshipGraduate: boolean;
    totalQuestions: number;
    unlockedCount: number;
    masteredCount: number;
    needsReviewCount: number;
    bookmarkedCount: number;
    readinessPercent: number;
  };
}

export interface CourseInterviewsSummaryDto {
  courseId: string;
  courseSlug: string;
  totalCount: number;
  countsByPhase: Record<InterviewPhase, number>;
  freeSampleQuestions: Array<{
    id: string;
    slug: string;
    title: string;
    phase: InterviewPhase;
    seniority: InterviewSeniority;
    questionType: InterviewQuestionType;
    isHot: boolean;
  }>;
  unlockedCountForUser: number;
  masteredCountForUser: number;
}

export interface LessonInterviewItemDto {
  id: string;
  slug: string;
  title: string;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  isHot: boolean;
  locked: boolean;
  userStatus: InterviewProgressStatus;
}

export interface MockInterviewEligibilityDto {
  canRunFullMock: boolean;
  canRunDemoMock: boolean;
  demoUsed: boolean;
  completedSessionsCount: number;
  inProgressSessionId: string | null;
  isInternshipGraduate: boolean;
  fullAccessGranted: boolean;
  unlockHint: string;
}

export interface MockInterviewItemQuestionDto {
  id: string;
  slug: string;
  title: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  isHot: boolean;
  prompt: string;
  codeSnippet: InterviewCodeSnippetDto | null;
  starterCode: InterviewSandboxCodeDto | null;
  quickAnswer30s: string;
  deepExplanation: string;
  followUpTraps: InterviewFollowUpTrapDto[];
  commonMistakes: string[];
  expectedOutput: string | null;
  solutionCode: InterviewSandboxCodeDto | null;
  relatedCourse: {
    id: string;
    slug: string;
    title: string;
  } | null;
  relatedLesson: {
    id: string;
    slug: string;
    title: string;
    courseSlug: string;
  } | null;
}

export interface MockInterviewSessionItemDto {
  questionId: string;
  order: number;
  title: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  relatedCourseId: string | null;
  relatedLessonId: string | null;
  selfRating: InterviewMockRating;
  userNote: string | null;
  ratedAt: string | null;
  question?: MockInterviewItemQuestionDto | null;
}

export interface MockWeakCategoryDto {
  category: InterviewCategory;
  scorePercent: number;
  missedCount: number;
  totalCount: number;
  recommendedCourses: Array<{
    id: string;
    slug: string;
    title: string;
  }>;
}

export interface MockInterviewSessionDto {
  id: string;
  isDemoMode: boolean;
  config: {
    category: InterviewCategory | 'all';
    seniority: InterviewSeniority | 'mixed';
    phase: InterviewPhase | 'all';
    questionCount: number;
    durationMinutes: number;
  };
  status: InterviewMockSessionStatus;
  startedAt: string;
  expiresAt: string;
  completedAt: string | null;
  timeSpentSeconds: number;
  readinessScorePercent: number;
  masteredCount: number;
  partialCount: number;
  missedCount: number;
  weakCategories: MockWeakCategoryDto[];
  items: MockInterviewSessionItemDto[];
}

export interface AccountInterviewsResponseDto {
  interviewAccess: UserInterviewAccessDto;
  hasFullAccess: boolean;
  overall: {
    totalQuestions: number;
    unlockedCount: number;
    masteredCount: number;
    needsReviewCount: number;
    bookmarkedCount: number;
    readinessPercent: number;
    completedMocksCount: number;
    avgMockScorePercent: number;
  };
  byCategory: Array<{
    category: InterviewCategory;
    totalCount: number;
    masteredCount: number;
    needsReviewCount: number;
    readinessPercent: number;
  }>;
  byPhase: InterviewPhaseSummaryDto[];
  needsReviewItems: Array<{
    id: string;
    slug: string;
    title: string;
    category: InterviewCategory;
    phase: InterviewPhase;
    seniority: InterviewSeniority;
    questionType: InterviewQuestionType;
    isHot: boolean;
    reviewedAt: string | null;
    personalNote: string | null;
  }>;
  bookmarkedItems: Array<{
    id: string;
    slug: string;
    title: string;
    category: InterviewCategory;
    phase: InterviewPhase;
    seniority: InterviewSeniority;
    questionType: InterviewQuestionType;
    status: InterviewProgressStatus;
  }>;
  mockSessions: Array<{
    id: string;
    isDemoMode: boolean;
    status: InterviewMockSessionStatus;
    config: MockInterviewSessionDto['config'];
    readinessScorePercent: number;
    masteredCount: number;
    partialCount: number;
    missedCount: number;
    startedAt: string;
    completedAt: string | null;
  }>;
}

export interface AdminInterviewQuestionDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  accessPolicy: InterviewAccessPolicy;
  minCourseProgressPercent: number;
  requireFinalExamPass: boolean;
  relatedCourseIds: string[];
  relatedCourses: Array<{ id: string; slug: string; title: string }>;
  relatedLessonId: string | null;
  relatedLesson: { id: string; slug: string; title: string; courseId: string } | null;
  tags: string[];
  isHot: boolean;
  isPublished: boolean;
  order: number;
  prompt: string;
  codeSnippet: InterviewCodeSnippetDto | null;
  starterCode: InterviewSandboxCodeDto | null;
  quickAnswer30s: string;
  deepExplanation: string;
  followUpTraps: InterviewFollowUpTrapDto[];
  commonMistakes: string[];
  expectedOutput: string | null;
  solutionCode: InterviewSandboxCodeDto | null;
  viewsCount: number;
  masteredCount: number;
  needsReviewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminInterviewListResponseDto {
  items: AdminInterviewQuestionDto[];
  pagination: InterviewPaginationDto;
}

export interface AdminBulkImportResultDto {
  importedCount: number;
  items: Array<{ id: string; slug: string; title: string }>;
}

export interface AdminInterviewAnalyticsDto {
  totalQuestions: number;
  publishedQuestions: number;
  draftQuestions: number;
  hotQuestionsCount: number;
  totalViews: number;
  totalMasteredSignals: number;
  totalNeedsReviewSignals: number;
  totalMockSessions: number;
  completedMockSessions: number;
  avgMockScorePercent: number;
  approvedGraduatesCount: number;
  byPhase: Array<{
    phase: InterviewPhase;
    total: number;
    published: number;
  }>;
  byCategory: Array<{
    category: InterviewCategory;
    total: number;
    published: number;
  }>;
  topViewedQuestions: Array<{
    id: string;
    slug: string;
    title: string;
    category: InterviewCategory;
    phase: InterviewPhase;
    accessPolicy: InterviewAccessPolicy;
    viewsCount: number;
    masteredCount: number;
    needsReviewCount: number;
  }>;
  topBottleneckQuestions: Array<{
    id: string;
    slug: string;
    title: string;
    category: InterviewCategory;
    phase: InterviewPhase;
    accessPolicy: InterviewAccessPolicy;
    viewsCount: number;
    masteredCount: number;
    needsReviewCount: number;
  }>;
}

export interface AdminInterviewGraduateDto {
  userId: string;
  fullName: string;
  phoneMasked: string;
  roles: string[];
  interviewAccess: UserInterviewAccessDto;
  enrolledCoursesCount: number;
  completedMockSessionsCount: number;
}

export interface AdminGraduatesListResponseDto {
  items: AdminInterviewGraduateDto[];
  pagination: InterviewPaginationDto;
}
