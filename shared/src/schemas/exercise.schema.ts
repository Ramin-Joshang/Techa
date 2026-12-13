import { z } from 'zod';
import { ObjectIdSchema, StorageKeySchema, isSafeHttpUrl } from './primitives.schema';
import { BlockIdSchema } from './content-blocks.schema';
import { getUtf8ByteLength } from './interactive-example.schema';

// ---------------------------------------------------------------------------
// 1. Constants & Enums
// ---------------------------------------------------------------------------

export const EXERCISE_DIFFICULTIES = ['easy', 'medium', 'hard', 'challenge'] as const;
export type ExerciseDifficulty = (typeof EXERCISE_DIFFICULTIES)[number];

export const EXERCISE_REVIEW_MODES = ['self_guided', 'mentor_review'] as const;
export type ExerciseReviewMode = (typeof EXERCISE_REVIEW_MODES)[number];

export const EXERCISE_SUBMISSION_TYPES = ['sandbox', 'link', 'both'] as const;
export type ExerciseSubmissionType = (typeof EXERCISE_SUBMISSION_TYPES)[number];

export const EXERCISE_SUBMISSION_STATUSES = [
  'not_started',
  'in_progress',
  'submitted',
  'needs_revision',
  'approved',
  'completed',
] as const;
export type ExerciseSubmissionStatus = (typeof EXERCISE_SUBMISSION_STATUSES)[number];

export const EXERCISE_REVIEW_VERDICTS = ['approved', 'needs_revision'] as const;
export type ExerciseReviewVerdict = (typeof EXERCISE_REVIEW_VERDICTS)[number];

export const ExerciseDifficultySchema = z.enum(EXERCISE_DIFFICULTIES);
export const ExerciseReviewModeSchema = z.enum(EXERCISE_REVIEW_MODES);
export const ExerciseSubmissionTypeSchema = z.enum(EXERCISE_SUBMISSION_TYPES);
export const ExerciseSubmissionStatusSchema = z.enum(EXERCISE_SUBMISSION_STATUSES);
export const ExerciseReviewVerdictSchema = z.enum(EXERCISE_REVIEW_VERDICTS);

// ---------------------------------------------------------------------------
// 2. Shared Code Bundle & URL Validation Helpers
// ---------------------------------------------------------------------------

const MAX_CODE_FIELD_BYTES = 50 * 1024; // 50 KB per file

function codeFieldSchema(label: string) {
  return z
    .string()
    .max(50000, `${label} cannot exceed 50,000 characters`)
    .superRefine((val, ctx) => {
      const bytes = getUtf8ByteLength(val);
      if (bytes > MAX_CODE_FIELD_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} exceeds 50 KB UTF-8 limit (${bytes} bytes)`,
        });
      }
    });
}

export const ExerciseCodeBundleSchema = z
  .object({
    html: codeFieldSchema('HTML').default(''),
    css: codeFieldSchema('CSS').default(''),
    js: codeFieldSchema('JavaScript').default(''),
  })
  .strict();

export type ExerciseCodeBundle = z.infer<typeof ExerciseCodeBundleSchema>;

export function isSafeExerciseImageUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/v1/public/media/') || trimmed.startsWith('/api/public/media/')) {
    return !trimmed.includes('..') && !trimmed.includes('\\') && !trimmed.includes('\0');
  }
  if (StorageKeySchema.safeParse(trimmed).success) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

const SafeOptionalHttpUrlSchema = z
  .union([
    z.literal(''),
    z
      .string()
      .trim()
      .max(500, 'URL cannot exceed 500 characters')
      .refine(isSafeHttpUrl, 'URL must use a valid http or https protocol'),
  ])
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const SafeOptionalImageUrlSchema = z
  .union([
    z.literal(''),
    z
      .string()
      .trim()
      .max(500, 'Image URL cannot exceed 500 characters')
      .refine(isSafeExerciseImageUrl, 'Image URL must be a valid http(s) URL or media storage key'),
  ])
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

export const ExerciseHintInputSchema = z
  .object({
    order: z.number().int().min(1).max(20),
    title: z.string().trim().min(1, 'Hint title is required').max(150),
    content: z.string().trim().min(1, 'Hint content is required').max(4000),
  })
  .strict();

export type ExerciseHintInput = z.infer<typeof ExerciseHintInputSchema>;

// ---------------------------------------------------------------------------
// 3. Quiz Attempt Schemas & DTOs
// ---------------------------------------------------------------------------

export const QuizCheckRequestSchema = z
  .object({
    lessonId: ObjectIdSchema,
    blockId: BlockIdSchema,
    selectedOptionIndex: z.number().int().min(0).max(5).optional(),
    selectedOptionIndices: z.array(z.number().int().min(0).max(5)).min(1).max(6).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.selectedOptionIndex === undefined &&
      (!data.selectedOptionIndices || data.selectedOptionIndices.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['selectedOptionIndex'],
        message: 'Either selectedOptionIndex or selectedOptionIndices is required',
      });
    }
  });

export type QuizCheckRequest = z.infer<typeof QuizCheckRequestSchema>;

export interface QuizCheckResultDto {
  blockId: string;
  isCorrect: boolean;
  selectedOptionIndex: number | null;
  selectedOptionIndices: number[];
  correctOptionIndex: number | null;
  correctOptionIndices: number[];
  explanation: string | null;
  attemptsCount: number;
  answeredAt: string;
}

export interface QuizAttemptItemDto {
  blockId: string;
  selectedOptionIndex: number | null;
  selectedOptionIndices: number[];
  isCorrect: boolean;
  correctOptionIndex: number | null;
  correctOptionIndices: number[];
  explanation: string | null;
  attemptsCount: number;
  answeredAt: string;
}

// ---------------------------------------------------------------------------
// 4. Student Exercise Request Schemas
// ---------------------------------------------------------------------------

export const ExerciseIdParamSchema = z.object({
  exerciseId: ObjectIdSchema,
});

export const HintIndexParamSchema = z.object({
  exerciseId: ObjectIdSchema,
  hintIndex: z.coerce.number().int().min(0).max(20),
});

export const SaveExerciseDraftRequestSchema = z
  .object({
    draftCode: ExerciseCodeBundleSchema.optional(),
    draftLink: SafeOptionalHttpUrlSchema,
    draftNote: z
      .string()
      .trim()
      .max(2000, 'Student note cannot exceed 2000 characters')
      .optional()
      .nullable(),
  })
  .strict();

export const SubmitExerciseRequestSchema = z
  .object({
    code: ExerciseCodeBundleSchema.optional(),
    externalLink: SafeOptionalHttpUrlSchema,
    studentNote: z
      .string()
      .trim()
      .max(2000, 'Student note cannot exceed 2000 characters')
      .optional()
      .nullable(),
    checkedRubricItems: z
      .array(z.string().trim().min(1).max(300))
      .max(30)
      .optional()
      .default([]),
  })
  .strict();

export const AccountExercisesQuerySchema = z.object({
  courseId: ObjectIdSchema.optional(),
  status: z
    .enum(['all', ...EXERCISE_SUBMISSION_STATUSES])
    .optional()
    .default('all'),
  difficulty: z
    .enum(['all', ...EXERCISE_DIFFICULTIES])
    .optional()
    .default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export type SaveExerciseDraftRequest = z.infer<typeof SaveExerciseDraftRequestSchema>;
export type SubmitExerciseRequest = z.infer<typeof SubmitExerciseRequestSchema>;
export type AccountExercisesQuery = z.infer<typeof AccountExercisesQuerySchema>;

// ---------------------------------------------------------------------------
// 5. Admin Exercise & Review Queue Request Schemas
// ---------------------------------------------------------------------------

export const AdminCreateExerciseDtoSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
    summary: z.string().trim().min(2, 'Summary must be at least 2 characters').max(400),
    description: z.string().trim().min(5, 'Description must be at least 5 characters').max(15000),
    order: z.number().int().min(0).max(500).optional().default(0),
    isPublished: z.boolean().optional().default(true),
    difficulty: ExerciseDifficultySchema,
    reviewMode: ExerciseReviewModeSchema,
    submissionType: ExerciseSubmissionTypeSchema.optional().default('sandbox'),
    isFreePreview: z.boolean().optional().default(false),
    expectedOutputImage: SafeOptionalImageUrlSchema,
    expectedOutputNote: z.string().trim().max(2000).optional().nullable(),
    starterCode: ExerciseCodeBundleSchema.optional().default({ html: '', css: '', js: '' }),
    hints: z.array(ExerciseHintInputSchema).max(15).optional().default([]),
    checklist: z
      .array(z.string().trim().min(1).max(300))
      .max(20)
      .optional()
      .default([]),
    solutionCode: ExerciseCodeBundleSchema.optional().default({ html: '', css: '', js: '' }),
    solutionExplanation: z.string().trim().max(15000).optional().nullable(),
  })
  .strict();

export const AdminCreateStandaloneExerciseDtoSchema = AdminCreateExerciseDtoSchema.extend({
  lessonId: ObjectIdSchema,
  courseId: ObjectIdSchema.optional(),
}).strict();

export const AdminUpdateExerciseDtoSchema = z
  .object({
    lessonId: ObjectIdSchema.optional(),
    title: z.string().trim().min(2).max(180).optional(),
    summary: z.string().trim().min(2).max(400).optional(),
    description: z.string().trim().min(5).max(15000).optional(),
    order: z.number().int().min(0).max(500).optional(),
    isPublished: z.boolean().optional(),
    difficulty: ExerciseDifficultySchema.optional(),
    reviewMode: ExerciseReviewModeSchema.optional(),
    submissionType: ExerciseSubmissionTypeSchema.optional(),
    isFreePreview: z.boolean().optional(),
    expectedOutputImage: SafeOptionalImageUrlSchema,
    expectedOutputNote: z.string().trim().max(2000).optional().nullable(),
    starterCode: ExerciseCodeBundleSchema.optional(),
    hints: z.array(ExerciseHintInputSchema).max(15).optional(),
    checklist: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
    solutionCode: ExerciseCodeBundleSchema.optional(),
    solutionExplanation: z.string().trim().max(15000).optional().nullable(),
  })
  .strict();

export const AdminExerciseListQuerySchema = z.object({
  courseId: ObjectIdSchema.optional(),
  lessonId: ObjectIdSchema.optional(),
  difficulty: z.enum(['all', ...EXERCISE_DIFFICULTIES]).optional().default('all'),
  reviewMode: z.enum(['all', ...EXERCISE_REVIEW_MODES]).optional().default('all'),
  isFreePreview: z.enum(['all', 'true', 'false']).optional().default('all'),
  isPublished: z.enum(['all', 'true', 'false']).optional().default('all'),
  search: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const AdminReorderExercisesDtoSchema = z
  .object({
    orderedExerciseIds: z.array(ObjectIdSchema).min(1).max(100),
  })
  .strict();

export const AdminExerciseReviewListQuerySchema = z.object({
  status: z
    .enum(['all', 'submitted', 'needs_revision', 'approved'])
    .optional()
    .default('submitted'),
  courseId: ObjectIdSchema.optional(),
  lessonId: ObjectIdSchema.optional(),
  difficulty: z.enum(['all', ...EXERCISE_DIFFICULTIES]).optional().default('all'),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: z.enum(['latestSubmittedAt', 'latestReviewedAt', 'updatedAt']).optional().default('latestSubmittedAt'),
  order: z.enum(['asc', 'desc']).optional().default('asc'),
});

export const SubmissionIdParamSchema = z.object({
  submissionId: ObjectIdSchema,
});

export const AdminSubmitExerciseReviewDtoSchema = z
  .object({
    verdict: ExerciseReviewVerdictSchema,
    score: z.number().int().min(0).max(100).optional().nullable(),
    rating: z.number().int().min(1).max(5).optional().nullable(),
    feedback: z
      .string()
      .trim()
      .min(2, 'Feedback text must be at least 2 characters')
      .max(5000, 'Feedback text cannot exceed 5000 characters'),
    suggestedCode: z
      .string()
      .max(30000, 'Suggested code cannot exceed 30,000 characters')
      .optional()
      .nullable(),
    quickTags: z
      .array(z.string().trim().min(1).max(120))
      .max(15)
      .optional()
      .default([]),
  })
  .strict();

export type AdminCreateExerciseDto = z.infer<typeof AdminCreateExerciseDtoSchema>;
export type AdminCreateStandaloneExerciseDto = z.infer<typeof AdminCreateStandaloneExerciseDtoSchema>;
export type AdminUpdateExerciseDto = z.infer<typeof AdminUpdateExerciseDtoSchema>;
export type AdminExerciseListQuery = z.infer<typeof AdminExerciseListQuerySchema>;
export type AdminReorderExercisesDto = z.infer<typeof AdminReorderExercisesDtoSchema>;
export type AdminExerciseReviewListQuery = z.infer<typeof AdminExerciseReviewListQuerySchema>;
export type AdminSubmitExerciseReviewDto = z.infer<typeof AdminSubmitExerciseReviewDtoSchema>;

// ---------------------------------------------------------------------------
// 6. Shared Response DTO Interfaces
// ---------------------------------------------------------------------------

export interface ExerciseRevisionReviewDto {
  reviewerId: string;
  reviewerName: string | null;
  reviewedAt: string;
  verdict: ExerciseReviewVerdict;
  score: number | null;
  rating: number | null;
  feedback: string;
  suggestedCode: string | null;
  quickTags: string[];
}

export interface ExerciseRevisionDto {
  revisionNumber: number;
  submittedAt: string;
  code: ExerciseCodeBundle;
  externalLink: string | null;
  studentNote: string | null;
  checkedRubricItems: string[];
  review: ExerciseRevisionReviewDto | null;
}

export interface LessonExerciseListItemDto {
  id: string;
  courseId: string;
  lessonId: string;
  order: number;
  title: string;
  summary: string;
  difficulty: ExerciseDifficulty;
  reviewMode: ExerciseReviewMode;
  submissionType: ExerciseSubmissionType;
  isFreePreview: boolean;
  locked: boolean;
  hintsCount: number;
  checklistCount: number;
  submission: {
    status: ExerciseSubmissionStatus;
    currentRevision: number;
    hasUnreadFeedback: boolean;
    latestSubmittedAt: string | null;
    latestReviewedAt: string | null;
    latestScore: number | null;
    latestRating: number | null;
  } | null;
}

export interface LessonExercisesResponseDto {
  lessonId: string;
  courseId: string;
  courseSlug: string;
  isPurchased: boolean;
  isAuthenticated: boolean;
  totalCount: number;
  exercises: LessonExerciseListItemDto[];
}

export interface StudentExerciseHintDto {
  index: number;
  order: number;
  title: string;
  unlocked: boolean;
  content: string | null;
}

export interface StudentExerciseWorkspaceDto {
  exercise: {
    id: string;
    courseId: string;
    courseSlug: string;
    courseTitle: string;
    lessonId: string;
    lessonSlug: string;
    lessonTitle: string;
    order: number;
    title: string;
    summary: string;
    description: string;
    difficulty: ExerciseDifficulty;
    reviewMode: ExerciseReviewMode;
    submissionType: ExerciseSubmissionType;
    isFreePreview: boolean;
    expectedOutputImage: string | null;
    expectedOutputNote: string | null;
    starterCode: ExerciseCodeBundle;
    checklist: string[];
    hintsCount: number;
    hints: StudentExerciseHintDto[];
    hasSolution: boolean;
    canViewSolution: boolean;
  };
  submission: {
    id: string | null;
    status: ExerciseSubmissionStatus;
    draftCode: ExerciseCodeBundle;
    draftLink: string | null;
    draftNote: string | null;
    unlockedHintsCount: number;
    currentRevision: number;
    revisions: ExerciseRevisionDto[];
    latestSubmittedAt: string | null;
    latestReviewedAt: string | null;
    hasUnreadFeedback: boolean;
  };
}

export interface ExerciseSolutionDto {
  exerciseId: string;
  solutionCode: ExerciseCodeBundle;
  solutionExplanation: string | null;
}

export interface CourseExerciseSampleItemDto {
  id: string;
  title: string;
  summary: string;
  difficulty: ExerciseDifficulty;
  reviewMode: ExerciseReviewMode;
  isFreePreview: boolean;
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
}

export interface CourseExercisesSummaryDto {
  courseId: string;
  courseSlug: string;
  totalCount: number;
  freePreviewCount: number;
  freeCount?: number;
  byDifficulty: {
    easy: number;
    medium: number;
    hard: number;
    challenge: number;
  };
  countsByDifficulty?: {
    easy: number;
    medium: number;
    hard: number;
    challenge: number;
  };
  sampleExercises: CourseExerciseSampleItemDto[];
  isPurchased: boolean;
  completedCount: number;
  solvedCount?: number;
  progressPercent?: number;
}

export interface AccountExerciseItemDto {
  submissionId: string;
  exerciseId: string;
  exerciseTitle: string;
  exerciseSummary: string;
  difficulty: ExerciseDifficulty;
  reviewMode: ExerciseReviewMode;
  isFreePreview?: boolean;
  isCoursePurchased?: boolean;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  lessonUrl: string;
  status: ExerciseSubmissionStatus;
  currentRevision: number;
  hasUnreadFeedback: boolean;
  latestSubmittedAt: string | null;
  latestReviewedAt: string | null;
  latestScore: number | null;
  latestRating: number | null;
  latestFeedbackPreview: string | null;
  updatedAt: string;
}

export interface AccountExercisesResponseDto {
  items: AccountExerciseItemDto[];
  unreadFeedbackCount: number;
  summary: {
    total: number;
    completedCount: number;
    approvedCount: number;
    submittedCount: number;
    needsRevisionCount: number;
    inProgressCount: number;
  };
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface AdminExerciseDto {
  id: string;
  courseId: string;
  courseTitle?: string;
  courseSlug?: string;
  lessonId: string;
  lessonTitle?: string;
  lessonSlug?: string;
  order: number;
  isPublished: boolean;
  title: string;
  summary: string;
  description: string;
  difficulty: ExerciseDifficulty;
  reviewMode: ExerciseReviewMode;
  submissionType: ExerciseSubmissionType;
  isFreePreview: boolean;
  expectedOutputImage: string | null;
  expectedOutputNote: string | null;
  starterCode: ExerciseCodeBundle;
  hints: ExerciseHintInput[];
  checklist: string[];
  solutionCode: ExerciseCodeBundle;
  solutionExplanation: string | null;
  submissionsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminExerciseReviewStatsDto {
  pendingCount: number;
  needsRevisionCount: number;
  approvedTodayCount: number;
  approvedThisMonthCount: number;
  totalReviewedCount: number;
}

export interface AdminExerciseReviewQueueItemDto {
  submissionId: string;
  status: ExerciseSubmissionStatus;
  currentRevision: number;
  latestSubmittedAt: string | null;
  latestReviewedAt: string | null;
  latestScore: number | null;
  latestRating: number | null;
  student: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    maskedPhone: string;
    avatarUrl: string | null;
  };
  course: {
    id: string;
    slug: string;
    title: string;
  };
  lesson: {
    id: string;
    slug: string;
    title: string;
  };
  exercise: {
    id: string;
    title: string;
    difficulty: ExerciseDifficulty;
    reviewMode: ExerciseReviewMode;
    submissionType: ExerciseSubmissionType;
  };
}

export interface AdminExerciseReviewDetailDto {
  submissionId: string;
  status: ExerciseSubmissionStatus;
  currentRevision: number;
  latestSubmittedAt: string | null;
  latestReviewedAt: string | null;
  draftCode: ExerciseCodeBundle;
  draftLink: string | null;
  draftNote: string | null;
  revisions: ExerciseRevisionDto[];
  student: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    maskedPhone: string;
    avatarUrl: string | null;
  };
  course: {
    id: string;
    slug: string;
    title: string;
  };
  lesson: {
    id: string;
    slug: string;
    title: string;
  };
  exercise: AdminExerciseDto;
  nextPendingSubmissionId: string | null;
}
