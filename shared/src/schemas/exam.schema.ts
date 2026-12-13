import { z } from 'zod';
import { ObjectIdSchema } from './primitives.schema';

// ---------------------------------------------------------------------------
// 1. Exam Domain Enums & Constants
// ---------------------------------------------------------------------------

export const EXAM_TYPES = ['chapter', 'final'] as const;
export type ExamType = (typeof EXAM_TYPES)[number];
export const ExamTypeSchema = z.enum(EXAM_TYPES);

export const EXAM_REVIEW_POLICIES = [
  'always',
  'after_pass_or_exhausted',
  'score_only',
] as const;
export type ExamReviewPolicy = (typeof EXAM_REVIEW_POLICIES)[number];
export const ExamReviewPolicySchema = z.enum(EXAM_REVIEW_POLICIES);

export const EXAM_NEGATIVE_MARKING_RATIOS = [0, 0.25, 0.33, 0.5] as const;
export type ExamNegativeMarkingRatio = (typeof EXAM_NEGATIVE_MARKING_RATIOS)[number];
export const ExamNegativeMarkingRatioSchema = z
  .number()
  .refine(
    (val): val is ExamNegativeMarkingRatio =>
      EXAM_NEGATIVE_MARKING_RATIOS.includes(val as ExamNegativeMarkingRatio),
    'ضریب نمره منفی باید یکی از مقادیر 0، 0.25، 0.33 یا 0.5 باشد'
  );

export const EXAM_QUESTION_TYPES = [
  'single_choice',
  'multiple_choice',
  'true_false',
] as const;
export type ExamQuestionType = (typeof EXAM_QUESTION_TYPES)[number];
export const ExamQuestionTypeSchema = z.enum(EXAM_QUESTION_TYPES);

export const EXAM_QUESTION_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type ExamQuestionDifficulty = (typeof EXAM_QUESTION_DIFFICULTIES)[number];
export const ExamQuestionDifficultySchema = z.enum(EXAM_QUESTION_DIFFICULTIES);

export const EXAM_ATTEMPT_STATUSES = [
  'in_progress',
  'grading',
  'submitted',
  'timed_out',
] as const;
export type ExamAttemptStatus = (typeof EXAM_ATTEMPT_STATUSES)[number];
export const ExamAttemptStatusSchema = z.enum(EXAM_ATTEMPT_STATUSES);

export const EXAM_BLOCK_REASONS = [
  'NOT_PUBLISHED',
  'NO_ACTIVE_QUESTIONS',
  'INSUFFICIENT_COURSE_PROGRESS',
  'MAX_ATTEMPTS_REACHED',
  'COOLDOWN_ACTIVE',
] as const;
export type ExamBlockReason = (typeof EXAM_BLOCK_REASONS)[number];

// ---------------------------------------------------------------------------
// 2. Question Option & Code Snippet Schemas
// ---------------------------------------------------------------------------

export const ExamCodeSnippetSchema = z
  .object({
    language: z
      .string()
      .trim()
      .min(1, 'زبان کد الزامی است')
      .max(40, 'نام زبان کد بیش از حد طولانی است'),
    code: z
      .string()
      .min(1, 'متن کد نمی‌تواند خالی باشد')
      .max(20000, 'متن کد نمی‌تواند بیش از ۲۰٬۰۰۰ کاراکتر باشد'),
  })
  .strict();

export type ExamCodeSnippet = z.infer<typeof ExamCodeSnippetSchema>;

export const ExamQuestionOptionSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, 'شناسه گزینه الزامی است')
      .max(40, 'شناسه گزینه بیش از حد طولانی است'),
    text: z
      .string()
      .trim()
      .min(1, 'متن گزینه نمی‌تواند خالی باشد')
      .max(1000, 'متن گزینه بیش از حد طولانی است'),
  })
  .strict();

export type ExamQuestionOption = z.infer<typeof ExamQuestionOptionSchema>;

// ---------------------------------------------------------------------------
// 3. Shared Refinements for Exam & Question Payloads
// ---------------------------------------------------------------------------

function validateQuestionIntegrity(
  data: {
    type?: ExamQuestionType;
    options?: ExamQuestionOption[];
    correctOptionIds?: string[];
  },
  ctx: z.RefinementCtx
): void {
  const { type, options, correctOptionIds } = data;
  if (!options && !correctOptionIds) return;

  if (options) {
    const idSet = new Set<string>();
    for (let idx = 0; idx < options.length; idx++) {
      const optId = options[idx].id;
      if (idSet.has(optId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options', idx, 'id'],
          message: `شناسه گزینه «${optId}» تکراری است`,
        });
      }
      idSet.add(optId);
    }

    if (type === 'true_false' && options.length !== 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['options'],
        message: 'سوال صحیح و غلط باید دقیقاً ۲ گزینه داشته باشد',
      });
    }

    if (correctOptionIds) {
      const uniqueCorrect = new Set(correctOptionIds);
      if (uniqueCorrect.size !== correctOptionIds.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correctOptionIds'],
          message: 'گزینه‌های صحیح نباید تکراری باشند',
        });
      }

      for (const cId of correctOptionIds) {
        if (!idSet.has(cId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctOptionIds'],
            message: `شناسه گزینه صحیح «${cId}» در لیست گزینه‌ها وجود ندارد`,
          });
        }
      }
    }
  }

  if (type && correctOptionIds) {
    if ((type === 'single_choice' || type === 'true_false') && correctOptionIds.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['correctOptionIds'],
        message: 'برای سوال تک‌گزینه‌ای یا صحیح و غلط باید دقیقاً یک گزینه صحیح انتخاب شود',
      });
    } else if (type === 'multiple_choice' && correctOptionIds.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['correctOptionIds'],
        message: 'برای سوال چندگزینه‌ای باید حداقل یک گزینه صحیح انتخاب شود',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Student Request Schemas
// ---------------------------------------------------------------------------

export const ExamIdParamSchema = z.object({
  examId: ObjectIdSchema,
});

export const ExamAttemptIdParamSchema = z.object({
  attemptId: ObjectIdSchema,
});

export const ExamQuestionIdParamSchema = z.object({
  questionId: ObjectIdSchema,
});

export const SaveExamAnswerRequestSchema = z
  .object({
    questionId: ObjectIdSchema,
    selectedOptionIds: z
      .array(z.string().trim().min(1).max(40))
      .max(20, 'تعداد گزینه‌های انتخاب‌شده بیش از حد مجاز است')
      .default([]),
    flagged: z.boolean().optional().default(false),
  })
  .strict();

export const AccountExamsQuerySchema = z.object({
  courseId: ObjectIdSchema.optional(),
  status: z.enum(['all', 'passed', 'failed', 'in_progress', 'not_started']).optional().default('all'),
});

// ---------------------------------------------------------------------------
// 5. Admin Request Schemas
// ---------------------------------------------------------------------------

export const AdminExamListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  courseId: ObjectIdSchema.optional(),
  chapterId: ObjectIdSchema.optional(),
  examType: ExamTypeSchema.optional(),
  isPublished: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
  search: z.string().trim().max(100).optional(),
});

const AdminExamBaseObjectSchema = z
  .object({
    courseId: ObjectIdSchema,
    chapterId: ObjectIdSchema.nullable().optional(),
    examType: ExamTypeSchema,
    title: z
      .string()
      .trim()
      .min(2, 'عنوان آزمون باید حداقل ۲ کاراکتر باشد')
      .max(180, 'عنوان آزمون نمی‌تواند بیش از ۱۸۰ کاراکتر باشد'),
    description: z
      .string()
      .trim()
      .max(2000, 'توضیحات آزمون بیش از حد طولانی است')
      .optional()
      .default(''),
    instructions: z
      .string()
      .trim()
      .max(6000, 'راهنمای شرکت در آزمون بیش از حد طولانی است')
      .optional()
      .default(''),
    order: z.coerce.number().int().min(0).max(9999).optional().default(0),
    isPublished: z.boolean().optional().default(false),
    durationMinutes: z.coerce
      .number()
      .int('مدت زمان آزمون باید عدد صحیح باشد')
      .min(1, 'مدت زمان آزمون حداقل ۱ دقیقه است')
      .max(300, 'مدت زمان آزمون حداکثر ۳۰۰ دقیقه است'),
    passingScorePercent: z.coerce
      .number()
      .min(1, 'حد نصاب قبولی حداقل ۱٪ است')
      .max(100, 'حد نصاب قبولی حداکثر ۱۰۰٪ است')
      .default(70),
    maxAttempts: z.coerce
      .number()
      .int('تعداد مجاز تلاش باید عدد صحیح باشد')
      .min(0, 'تعداد تلاش نمی‌تواند منفی باشد')
      .max(100)
      .default(3),
    cooldownHours: z.coerce.number().min(0).max(720).default(12),
    drawCount: z.coerce.number().int().min(1).max(500).nullable().optional().default(null),
    shuffleQuestions: z.boolean().optional().default(true),
    shuffleOptions: z.boolean().optional().default(true),
    minCourseProgressPercent: z.coerce.number().min(0).max(100).default(0),
    negativeMarkingRatio: ExamNegativeMarkingRatioSchema.default(0),
    reviewPolicy: ExamReviewPolicySchema.default('always'),
  })
  .strict();

export const AdminCreateExamDtoSchema = AdminExamBaseObjectSchema.superRefine((data, ctx) => {
  if (data.examType === 'chapter' && !data.chapterId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['chapterId'],
      message: 'برای آزمون فصلی انتخاب فصل الزامی است',
    });
  }
});

export const AdminUpdateExamDtoSchema = AdminExamBaseObjectSchema.partial()
  .strict()
  .superRefine((data, ctx) => {
    if (data.examType === 'chapter' && data.chapterId === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['chapterId'],
        message: 'برای آزمون فصلی انتخاب فصل الزامی است',
      });
    }
  });

const AdminQuestionBaseObjectSchema = z
  .object({
    lessonId: ObjectIdSchema.nullable().optional().default(null),
    order: z.coerce.number().int().min(0).max(9999).optional().default(0),
    isActive: z.boolean().optional().default(true),
    type: ExamQuestionTypeSchema,
    prompt: z
      .string()
      .trim()
      .min(3, 'متن سوال باید حداقل ۳ کاراکتر باشد')
      .max(5000, 'متن سوال بیش از حد طولانی است'),
    codeSnippet: ExamCodeSnippetSchema.nullable().optional().default(null),
    options: z
      .array(ExamQuestionOptionSchema)
      .min(2, 'هر سوال باید حداقل ۲ گزینه داشته باشد')
      .max(10, 'حداکثر ۱۰ گزینه برای هر سوال مجاز است'),
    correctOptionIds: z
      .array(z.string().trim().min(1).max(40))
      .min(1, 'حداقل یک گزینه صحیح باید مشخص شود')
      .max(10),
    points: z.coerce.number().min(0.5, 'امتیاز سوال حداقل ۰.۵ است').max(100).default(1),
    explanation: z
      .string()
      .trim()
      .max(5000, 'توضیح پاسخ تشریحی بیش از حد طولانی است')
      .nullable()
      .optional()
      .default(null),
    difficulty: ExamQuestionDifficultySchema.nullable().optional().default(null),
  })
  .strict();

export const AdminCreateExamQuestionDtoSchema = AdminQuestionBaseObjectSchema.superRefine(
  (data, ctx) => {
    validateQuestionIntegrity(data, ctx);
  }
);

export const AdminUpdateExamQuestionDtoSchema = AdminQuestionBaseObjectSchema.partial()
  .strict()
  .superRefine((data, ctx) => {
    validateQuestionIntegrity(data, ctx);
  });

export const AdminBulkImportQuestionItemSchema = AdminQuestionBaseObjectSchema.extend({
  lessonSlug: z.string().trim().min(1).max(160).nullable().optional(),
})
  .strict()
  .superRefine((data, ctx) => {
    validateQuestionIntegrity(data, ctx);
  });

export const AdminBulkImportQuestionsDtoSchema = z
  .object({
    questions: z
      .array(z.unknown())
      .min(1, 'لیست سوالات نمی‌تواند خالی باشد')
      .max(200, 'در هر بار ورود گروهی حداکثر ۲۰۰ سوال مجاز است'),
  })
  .strict();

export const AdminExamAnalyticsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  passed: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
});

export const AdminGrantExtraAttemptDtoSchema = z
  .object({
    userId: ObjectIdSchema,
    extraAttempts: z.coerce.number().int().min(0).max(50).default(1),
    resetCooldown: z.boolean().optional().default(false),
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict()
  .refine((data) => data.extraAttempts > 0 || data.resetCooldown, {
    message: 'حداقل باید تعداد فرصت اضافه یا حذف زمان انتظار را مشخص کنید',
    path: ['extraAttempts'],
  });

// ---------------------------------------------------------------------------
// 6. Response DTO Interfaces (Shared across Backend & Frontend)
// ---------------------------------------------------------------------------

export interface CourseExamSummaryItemDto {
  id: string;
  title: string;
  description: string;
  examType: ExamType;
  chapterId: string | null;
  chapterTitle: string | null;
  order: number;
  questionCount: number;
  durationMinutes: number;
  passingScorePercent: number;
  minCourseProgressPercent: number;
  locked: boolean;
  // Buyer-only dynamic status fields (omitted / null for guests & non-buyers)
  bestScorePercent?: number | null;
  passed?: boolean;
  attemptsUsed?: number;
  effectiveMaxAttempts?: number; // 0 = unlimited
  inProgressAttemptId?: string | null;
  isLockedByProgress?: boolean;
  cooldownEndsAt?: string | null;
}

export interface CourseExamsSummaryDto {
  courseId: string;
  courseSlug: string;
  isPurchased: boolean;
  currentCourseProgressPercent: number | null;
  totalCount: number;
  chapterExamsCount: number;
  finalExamsCount: number;
  totalQuestionsCount: number;
  passedCount: number;
  exams: CourseExamSummaryItemDto[];
}

export interface ExamAttemptHistoryItemDto {
  id: string;
  attemptNumber: number;
  status: ExamAttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  timeSpentSeconds: number;
  autoSubmittedByTimeout: boolean;
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
}

export interface ExamBriefingDto {
  exam: {
    id: string;
    courseId: string;
    courseSlug: string;
    courseTitle: string;
    chapterId: string | null;
    chapterTitle: string | null;
    examType: ExamType;
    title: string;
    description: string;
    instructions: string;
    questionCount: number;
    bankQuestionsCount: number;
    durationMinutes: number;
    passingScorePercent: number;
    maxAttempts: number;
    effectiveMaxAttempts: number;
    extraAttemptsGranted: number;
    cooldownHours: number;
    negativeMarkingRatio: ExamNegativeMarkingRatio;
    reviewPolicy: ExamReviewPolicy;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    minCourseProgressPercent: number;
  };
  eligibility: {
    canStart: boolean;
    blockReason: ExamBlockReason | null;
    blockMessage: string | null;
    attemptsUsed: number;
    remainingAttempts: number | null; // null when unlimited
    cooldownEndsAt: string | null;
    currentCourseProgressPercent: number;
    minCourseProgressPercent: number;
    inProgressAttemptId: string | null;
    bestScorePercent: number | null;
    passed: boolean;
  };
  pastAttempts: ExamAttemptHistoryItemDto[];
  serverNow: string;
}

export interface ActiveExamQuestionDto {
  questionId: string;
  order: number;
  type: ExamQuestionType;
  prompt: string;
  codeSnippet: ExamCodeSnippet | null;
  options: ExamQuestionOption[];
  points: number;
}

export interface ExamAttemptAnswerDto {
  questionId: string;
  selectedOptionIds: string[];
  flagged: boolean;
  updatedAt: string;
}

export interface ActiveExamAttemptDto {
  mode: 'in_progress';
  attemptId: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  attemptNumber: number;
  status: 'in_progress';
  startedAt: string;
  expiresAt: string;
  durationMinutes: number;
  passingScorePercent: number;
  negativeMarkingRatio: ExamNegativeMarkingRatio;
  serverNow: string;
  questions: ActiveExamQuestionDto[];
  answers: ExamAttemptAnswerDto[];
}

export interface ExamLessonBreakdownItemDto {
  lessonId: string | null;
  lessonTitle: string;
  lessonSlug: string | null;
  totalQuestions: number;
  correctQuestions: number;
  accuracyPercent: number;
}

export interface ExamQuestionReviewItemDto {
  questionId: string;
  order: number;
  type: ExamQuestionType;
  prompt: string;
  codeSnippet: ExamCodeSnippet | null;
  options: ExamQuestionOption[];
  points: number;
  earnedPoints: number;
  selectedOptionIds: string[];
  correctOptionIds: string[];
  isCorrect: boolean;
  isUnanswered: boolean;
  flagged: boolean;
  explanation: string | null;
  lessonId: string | null;
  lessonTitle: string | null;
  lessonSlug: string | null;
}

export interface FinalizedExamAttemptDto {
  mode: 'finalized';
  attemptId: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  attemptNumber: number;
  status: 'submitted' | 'timed_out';
  startedAt: string;
  expiresAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
  autoSubmittedByTimeout: boolean;
  durationMinutes: number;
  passingScorePercent: number;
  negativeMarkingRatio: ExamNegativeMarkingRatio;
  reviewPolicy: ExamReviewPolicy;
  reviewVisible: boolean;
  reviewLockedReason: string | null;
  canRetake: boolean;
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestionsCount: number;
  lessonBreakdown: ExamLessonBreakdownItemDto[];
  questionReviews: ExamQuestionReviewItemDto[];
  student?: {
    userId: string;
    fullName: string;
    phoneMasked: string;
  };
}

export type ExamAttemptViewDto = ActiveExamAttemptDto | FinalizedExamAttemptDto;

export interface AccountExamItemDto {
  examId: string;
  examTitle: string;
  examType: ExamType;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  chapterId: string | null;
  chapterTitle: string | null;
  questionCount: number;
  durationMinutes: number;
  passingScorePercent: number;
  status: 'passed' | 'failed' | 'in_progress' | 'not_started';
  bestScorePercent: number | null;
  attemptsUsed: number;
  effectiveMaxAttempts: number;
  inProgressAttemptId: string | null;
  latestAttemptId: string | null;
  latestAttemptAt: string | null;
  cooldownEndsAt: string | null;
  attempts: ExamAttemptHistoryItemDto[];
}

export interface AccountExamsResponseDto {
  summary: {
    totalExams: number;
    passedExamsCount: number;
    averageBestScorePercent: number;
    totalAttemptsCount: number;
    inProgressCount: number;
  };
  courses: Array<{
    courseId: string;
    courseTitle: string;
    courseSlug: string;
  }>;
  items: AccountExamItemDto[];
}

export interface AdminExamDto {
  id: string;
  courseId: string;
  courseTitle?: string;
  courseSlug?: string;
  chapterId: string | null;
  chapterTitle?: string | null;
  examType: ExamType;
  title: string;
  description: string;
  instructions: string;
  order: number;
  isPublished: boolean;
  durationMinutes: number;
  passingScorePercent: number;
  maxAttempts: number;
  cooldownHours: number;
  drawCount: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  minCourseProgressPercent: number;
  negativeMarkingRatio: ExamNegativeMarkingRatio;
  reviewPolicy: ExamReviewPolicy;
  questionsCount: number;
  activeQuestionsCount: number;
  attemptsCount: number;
  participantsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminExamQuestionDto {
  id: string;
  examId: string;
  courseId: string;
  lessonId: string | null;
  lessonTitle?: string | null;
  lessonSlug?: string | null;
  order: number;
  isActive: boolean;
  type: ExamQuestionType;
  prompt: string;
  codeSnippet: ExamCodeSnippet | null;
  options: ExamQuestionOption[];
  correctOptionIds: string[];
  points: number;
  explanation: string | null;
  difficulty: ExamQuestionDifficulty | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBulkImportValidationErrorItem {
  row: number; // 1-based index
  field: string;
  message: string;
}

export interface AdminExamHardestQuestionDto {
  questionId: string;
  prompt: string;
  type: ExamQuestionType;
  lessonTitle: string | null;
  totalAnswers: number;
  correctAnswers: number;
  accuracyPercent: number;
}

export interface AdminExamAttemptRowDto {
  attemptId: string;
  userId: string;
  studentName: string;
  studentPhoneMasked: string;
  attemptNumber: number;
  status: ExamAttemptStatus;
  scorePercent: number;
  earnedPoints: number;
  totalPoints: number;
  passed: boolean;
  timeSpentSeconds: number;
  autoSubmittedByTimeout: boolean;
  startedAt: string;
  submittedAt: string | null;
  extraAttemptsGranted: number;
  bypassCooldownUntil: string | null;
}

export interface AdminExamAnalyticsDto {
  exam: {
    id: string;
    title: string;
    courseId: string;
    courseTitle: string;
    examType: ExamType;
    passingScorePercent: number;
    maxAttempts: number;
    cooldownHours: number;
  };
  kpis: {
    uniqueParticipants: number;
    totalSubmittedAttempts: number;
    passRatePercent: number;
    averageScorePercent: number;
    averageTimeSeconds: number;
  };
  hardestQuestions: AdminExamHardestQuestionDto[];
  attempts: {
    items: AdminExamAttemptRowDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface AdminExamOverrideDto {
  id: string;
  userId: string;
  examId: string;
  extraAttempts: number;
  bypassCooldownUntil: string | null;
  note: string;
  updatedAt: string;
}

export type SaveExamAnswerRequest = z.infer<typeof SaveExamAnswerRequestSchema>;
export type AccountExamsQuery = z.infer<typeof AccountExamsQuerySchema>;
export type AdminExamListQuery = z.infer<typeof AdminExamListQuerySchema>;
export type AdminCreateExamDto = z.infer<typeof AdminCreateExamDtoSchema>;
export type AdminUpdateExamDto = z.infer<typeof AdminUpdateExamDtoSchema>;
export type AdminCreateExamQuestionDto = z.infer<typeof AdminCreateExamQuestionDtoSchema>;
export type AdminUpdateExamQuestionDto = z.infer<typeof AdminUpdateExamQuestionDtoSchema>;
export type AdminBulkImportQuestionItemDto = z.infer<typeof AdminBulkImportQuestionItemSchema>;
export type AdminExamAnalyticsQuery = z.infer<typeof AdminExamAnalyticsQuerySchema>;
export type AdminGrantExtraAttemptDto = z.infer<typeof AdminGrantExtraAttemptDtoSchema>;
