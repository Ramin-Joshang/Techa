import { z } from 'zod';
import { ObjectIdSchema } from './primitives.schema';

// =============================================================================
// 1. Constants & Types
// =============================================================================

export const QA_SCOPES = ['lesson', 'course', 'general'] as const;
export type QaScope = (typeof QA_SCOPES)[number];

export const QA_VISIBILITIES = ['public', 'enrolled_only'] as const;
export type QaVisibility = (typeof QA_VISIBILITIES)[number];

export const QA_STATUSES = ['open', 'solved', 'closed'] as const;
export type QaStatus = (typeof QA_STATUSES)[number];

export const QA_LIST_STATUS_FILTERS = [
  'all',
  'open',
  'solved',
  'closed',
  'unanswered',
  'instructor_replied',
] as const;
export type QaListStatusFilter = (typeof QA_LIST_STATUS_FILTERS)[number];

export const QA_SORTS = ['newest', 'active', 'most_voted', 'unanswered'] as const;
export type QaSort = (typeof QA_SORTS)[number];

export const QA_VOTE_TARGET_TYPES = ['question', 'answer'] as const;
export type QaVoteTargetType = (typeof QA_VOTE_TARGET_TYPES)[number];

export const QA_ADMIN_QUEUES = [
  'all',
  'needs_reply',
  'enrolled_priority',
  'unsolved',
  'hidden',
  'pinned',
] as const;
export type QaAdminQueue = (typeof QA_ADMIN_QUEUES)[number];

export const QA_MAX_ATTACHMENTS = 2;
export const QA_MAX_TAGS = 5;
export const QA_ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const QA_CODE_LANGUAGES = [
  'plaintext',
  'javascript',
  'typescript',
  'jsx',
  'tsx',
  'html',
  'css',
  'scss',
  'json',
  'bash',
  'sql',
  'python',
  'go',
  'java',
  'csharp',
  'php',
  'yaml',
  'markdown',
] as const;
export type QaCodeLanguage = (typeof QA_CODE_LANGUAGES)[number];

const FORBIDDEN_QA_IMAGE_EXT_RE = /\.(svg|svgz|html|htm|xhtml|xml|js|mjs|cjs|php|exe|sh|bat|cmd)(\?|#|$)/i;

/**
 * Validates that a Q&A attachment URL is strictly a safe uploaded image path
 * (`/api/v1/public/qa-images/...`) or an explicit `https://` image URL.
 * Rejects `javascript:`, `data:`, `//`, `http://`, `.svg`, `.html`, etc.
 */
export function isSafeQaImageUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return false;

  // Reject protocol-relative URLs
  if (trimmed.startsWith('//')) return false;

  // Reject dangerous extensions everywhere
  if (FORBIDDEN_QA_IMAGE_EXT_RE.test(trimmed)) return false;

  if (trimmed.startsWith('/api/v1/public/qa-images/')) {
    if (trimmed.includes('..')) return false;
    return /\.(jpg|jpeg|png|webp)$/i.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (FORBIDDEN_QA_IMAGE_EXT_RE.test(parsed.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function normalizeQaTag(raw: string): string {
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

export const QaCodeSnippetSchema = z.object({
  language: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((v) => v.toLowerCase())
    .default('plaintext'),
  code: z
    .string()
    .min(1, 'کد نمی‌تواند خالی باشد')
    .max(12000, 'طول قطعه کد نمی‌تواند بیش از ۱۲٬۰۰۰ کاراکتر باشد'),
  filename: z
    .string()
    .trim()
    .max(100)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const QaAttachmentSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(isSafeQaImageUrl, 'آدرس تصویر پیوست معتبر یا ایمن نیست (فقط JPG، PNG و WebP مجاز است)'),
  alt: z
    .string()
    .trim()
    .max(180)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  width: z.number().int().min(1).max(10000).optional().nullable(),
  height: z.number().int().min(1).max(10000).optional().nullable(),
});

const QaTagsArraySchema = z
  .array(z.string().trim().min(1).max(40))
  .max(QA_MAX_TAGS, `حداکثر ${QA_MAX_TAGS} برچسب مجاز است`)
  .default([])
  .transform((tags) => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of tags) {
      const normalized = normalizeQaTag(raw);
      if (normalized && normalized.length >= 2 && !seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
      if (out.length >= QA_MAX_TAGS) break;
    }
    return out;
  });

const QaAttachmentsArraySchema = z
  .array(QaAttachmentSchema)
  .max(QA_MAX_ATTACHMENTS, `حداکثر ${QA_MAX_ATTACHMENTS} تصویر پیوست مجاز است`)
  .default([]);

// =============================================================================
// 3. Request Validation Schemas
// =============================================================================

export const QaListQuestionsQuerySchema = z.object({
  scope: z.enum(QA_SCOPES).optional(),
  courseId: ObjectIdSchema.optional(),
  courseSlug: z.string().trim().min(1).max(140).optional(),
  lessonId: ObjectIdSchema.optional(),
  lessonSlug: z.string().trim().min(1).max(140).optional(),
  tag: z.string().trim().min(1).max(40).optional(),
  status: z.enum(QA_LIST_STATUS_FILTERS).optional().default('all'),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(QA_SORTS).optional().default('active'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  includeTags: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
});

export const QaSimilarQuestionsQuerySchema = z.object({
  title: z.string().trim().min(2, 'عنوان باید حداقل ۲ کاراکتر باشد').max(200),
  courseId: ObjectIdSchema.optional(),
  lessonId: ObjectIdSchema.optional(),
  scope: z.enum(QA_SCOPES).optional(),
  limit: z.coerce.number().int().min(1).max(10).optional().default(5),
});

export const QaCreateQuestionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(8, 'عنوان سوال باید حداقل ۸ کاراکتر باشد')
      .max(180, 'عنوان سوال نمی‌تواند بیش از ۱۸۰ کاراکتر باشد'),
    body: z
      .string()
      .trim()
      .min(15, 'توضیحات سوال باید حداقل ۱۵ کاراکتر باشد')
      .max(8000, 'توضیحات سوال نمی‌تواند بیش از ۸٬۰۰۰ کاراکتر باشد'),
    scope: z.enum(QA_SCOPES).default('general'),
    courseId: ObjectIdSchema.optional().nullable(),
    lessonId: ObjectIdSchema.optional().nullable(),
    tags: QaTagsArraySchema,
    codeSnippet: QaCodeSnippetSchema.optional().nullable(),
    attachments: QaAttachmentsArraySchema,
  })
  .superRefine((data, ctx) => {
    if (data.scope === 'course' && !data.courseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courseId'],
        message: 'برای سوال مربوط به دوره، انتخاب دوره الزامی است',
      });
    }
    if (data.scope === 'lesson' && (!data.courseId || !data.lessonId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lessonId'],
        message: 'برای سوال مربوط به درس، مشخص بودن دوره و درس الزامی است',
      });
    }
  });

export const QaUpdateQuestionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(8, 'عنوان سوال باید حداقل ۸ کاراکتر باشد')
      .max(180, 'عنوان سوال نمی‌تواند بیش از ۱۸۰ کاراکتر باشد')
      .optional(),
    body: z
      .string()
      .trim()
      .min(15, 'توضیحات سوال باید حداقل ۱۵ کاراکتر باشد')
      .max(8000, 'توضیحات سوال نمی‌تواند بیش از ۸٬۰۰۰ کاراکتر باشد')
      .optional(),
    tags: QaTagsArraySchema.optional(),
    codeSnippet: QaCodeSnippetSchema.optional().nullable(),
    attachments: QaAttachmentsArraySchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'حداقل یک فیلد برای ویرایش ارسال کنید',
  });

export const QaCreateAnswerSchema = z.object({
  body: z
    .string()
    .trim()
    .min(5, 'متن پاسخ باید حداقل ۵ کاراکتر باشد')
    .max(8000, 'متن پاسخ نمی‌تواند بیش از ۸٬۰۰۰ کاراکتر باشد'),
  codeSnippet: QaCodeSnippetSchema.optional().nullable(),
  attachments: QaAttachmentsArraySchema,
});

export const QaToggleVoteSchema = z.object({
  targetType: z.enum(QA_VOTE_TARGET_TYPES),
  targetId: ObjectIdSchema,
});

export const QaAdminModerateQuestionSchema = z
  .object({
    isPinned: z.boolean().optional(),
    isHidden: z.boolean().optional(),
    status: z.enum(QA_STATUSES).optional(),
    needsInstructorReply: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'حداقل یک تغییر مدیریتی ارسال کنید',
  });

export const QaAdminListQuestionsQuerySchema = z.object({
  queue: z.enum(QA_ADMIN_QUEUES).optional().default('all'),
  scope: z.enum(QA_SCOPES).optional(),
  visibility: z.enum(QA_VISIBILITIES).optional(),
  status: z.enum(QA_STATUSES).optional(),
  courseId: ObjectIdSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type QaListQuestionsQuery = z.infer<typeof QaListQuestionsQuerySchema>;
export type QaSimilarQuestionsQuery = z.infer<typeof QaSimilarQuestionsQuerySchema>;
export type QaCreateQuestionInput = z.infer<typeof QaCreateQuestionSchema>;
export type QaUpdateQuestionInput = z.infer<typeof QaUpdateQuestionSchema>;
export type QaCreateAnswerInput = z.infer<typeof QaCreateAnswerSchema>;
export type QaToggleVoteInput = z.infer<typeof QaToggleVoteSchema>;
export type QaAdminModerateQuestionInput = z.infer<typeof QaAdminModerateQuestionSchema>;
export type QaAdminListQuestionsQuery = z.infer<typeof QaAdminListQuestionsQuerySchema>;

// =============================================================================
// 4. Response DTOs
// =============================================================================

export interface QaAuthorDto {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  isStaff: boolean;
}

export interface QaCodeSnippetDto {
  language: string;
  code: string;
  filename: string | null;
}

export interface QaAttachmentDto {
  url: string;
  alt: string | null;
  width: number | null;
  height: number | null;
}

export interface QaCourseRefDto {
  id: string;
  slug: string;
  title: string;
  isFree: boolean;
}

export interface QaLessonRefDto {
  id: string;
  slug: string;
  title: string;
}

export interface QaQuestionListItemDto {
  id: string;
  slug: string;
  title: string;
  bodyExcerpt: string;
  scope: QaScope;
  visibility: QaVisibility;
  status: QaStatus;
  tags: string[];
  hasCodeSnippet: boolean;
  attachmentsCount: number;
  author: QaAuthorDto;
  isEnrolledAuthor: boolean;
  course: QaCourseRefDto | null;
  lesson: QaLessonRefDto | null;
  acceptedAnswerId: string | null;
  viewsCount: number;
  upvotesCount: number;
  answersCount: number;
  isPinned: boolean;
  isHidden: boolean;
  hasInstructorReply: boolean;
  needsInstructorReply: boolean;
  hasUserUpvoted: boolean;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface QaAnswerDto {
  id: string;
  questionId: string;
  body: string;
  codeSnippet: QaCodeSnippetDto | null;
  attachments: QaAttachmentDto[];
  author: QaAuthorDto;
  isInstructorReply: boolean;
  isAccepted: boolean;
  upvotesCount: number;
  hasUserUpvoted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QaQuestionDetailDto {
  id: string;
  slug: string;
  title: string;
  body: string;
  scope: QaScope;
  visibility: QaVisibility;
  status: QaStatus;
  tags: string[];
  codeSnippet: QaCodeSnippetDto | null;
  attachments: QaAttachmentDto[];
  author: QaAuthorDto;
  isEnrolledAuthor: boolean;
  course: QaCourseRefDto | null;
  lesson: QaLessonRefDto | null;
  acceptedAnswerId: string | null;
  viewsCount: number;
  upvotesCount: number;
  answersCount: number;
  isPinned: boolean;
  isHidden: boolean;
  hasInstructorReply: boolean;
  needsInstructorReply: boolean;
  hasUserUpvoted: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canAcceptAnswer: boolean;
  canAnswer: boolean;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
  answers: QaAnswerDto[];
  userVotedIds: {
    question: boolean;
    answerIds: string[];
  };
}

export interface QaPopularTagDto {
  tag: string;
  count: number;
}

export interface QaPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface QaListQuestionsResponseDto {
  items: QaQuestionListItemDto[];
  pagination: QaPaginationDto;
  popularTags?: QaPopularTagDto[];
}

export interface QaSimilarQuestionDto {
  id: string;
  slug: string;
  title: string;
  status: QaStatus;
  scope: QaScope;
  visibility: QaVisibility;
  answersCount: number;
  upvotesCount: number;
  hasInstructorReply: boolean;
  courseTitle: string | null;
  lessonTitle: string | null;
}

export interface QaToggleVoteResponseDto {
  targetType: QaVoteTargetType;
  targetId: string;
  voted: boolean;
  upvotesCount: number;
}

export interface QaUploadImageResponseDto {
  url: string;
  storageKey: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}

export interface AccountQaAnswerItemDto {
  id: string;
  questionId: string;
  questionSlug: string;
  questionTitle: string;
  questionScope: QaScope;
  questionStatus: QaStatus;
  bodyExcerpt: string;
  isAccepted: boolean;
  isInstructorReply: boolean;
  upvotesCount: number;
  createdAt: string;
}

export interface AccountQaStatsDto {
  questionsCount: number;
  solvedQuestionsCount: number;
  answersCount: number;
  acceptedAnswersCount: number;
  totalUpvotesReceived: number;
}

export interface AccountQaResponseDto {
  myQuestions: QaQuestionListItemDto[];
  myAnswers: AccountQaAnswerItemDto[];
  stats: AccountQaStatsDto;
}

export interface AdminQaStatsDto {
  totalQuestions: number;
  openQuestions: number;
  solvedQuestions: number;
  closedQuestions: number;
  unansweredCount: number;
  needsInstructorReplyCount: number;
  enrolledPriorityCount: number;
  hiddenCount: number;
  pinnedCount: number;
  totalAnswers: number;
  todayQuestionsCount: number;
}

export interface AdminQaListQuestionsResponseDto {
  items: QaQuestionListItemDto[];
  pagination: QaPaginationDto;
}
