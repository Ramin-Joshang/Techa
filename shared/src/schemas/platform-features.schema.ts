import { z } from 'zod';
import { ObjectIdSchema } from './primitives.schema';
import { CourseLevel } from '../constants/content.constants';

// =============================================================================
// 1. Kavenegar SMS Admin Schemas, Validators & DTOs
// =============================================================================

export const KAVENEGAR_TEMPLATE_NAME_REGEX = /^[A-Za-z0-9-]+$/;

export const KAVENEGAR_ALLOWED_TOKEN_SUFFIXES = ['', '2', '3', '10', '20'] as const;

export const KAVENEGAR_API_LOGS_MODES = ['justfaults', 'enabled', 'disabled'] as const;
export type KavenegarApiLogsMode = (typeof KAVENEGAR_API_LOGS_MODES)[number];

export const KAVENEGAR_TOGGLE_MODES = ['enabled', 'disabled'] as const;
export type KavenegarToggleMode = (typeof KAVENEGAR_TOGGLE_MODES)[number];

export const KAVENEGAR_APPROVAL_STATUSES = [
  'Approved',
  'PendingReview',
  'Rejected',
  'Unknown',
] as const;
export type KavenegarApprovalStatus = (typeof KAVENEGAR_APPROVAL_STATUSES)[number] | string;

/**
 * Finds any malformed or disallowed Kavenegar token placeholders in a template string.
 * Allowed placeholders: %token, %token2, %token3, %token10, %token20 (and $token... variants for voice).
 */
export function findInvalidKavenegarTokens(text: string): string[] {
  if (!text) return [];
  const invalid: string[] = [];
  const regex = /([%$])token([A-Za-z0-9_]*)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const suffix = match[2] ?? '';
    if (!(KAVENEGAR_ALLOWED_TOKEN_SUFFIXES as readonly string[]).includes(suffix)) {
      invalid.push(match[0]);
    }
  }
  return Array.from(new Set(invalid));
}

export function hasKavenegarSmsPrimaryToken(text: string): boolean {
  return /%token(?![A-Za-z0-9_])/.test(text || '');
}

export function hasKavenegarVoicePrimaryToken(text: string): boolean {
  return /[%$]token(?![A-Za-z0-9_])/.test(text || '');
}

export const AdminUpdateSmsConfigDtoSchema = z
  .object({
    apilogs: z.enum(KAVENEGAR_API_LOGS_MODES).optional(),
    debugmode: z.enum(KAVENEGAR_TOGGLE_MODES).optional(),
    defaultsender: z.string().trim().max(30).optional(),
    mincreditalarm: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    resendfailed: z.enum(KAVENEGAR_TOGGLE_MODES).optional(),
  })
  .strict();

export type AdminUpdateSmsConfigDto = z.infer<typeof AdminUpdateSmsConfigDtoSchema>;

const BaseKavenegarTemplateObjectSchema = z.object({
  sourceType: z.coerce
    .number()
    .int()
    .refine((v) => v === 0 || v === 1, 'Source type must be 0 (website) or 1 (app)'),
  sendMethod: z.coerce
    .number()
    .int()
    .refine((v) => v === 1 || v === 2, 'Send method must be 1 (SMS) or 2 (voice)'),
  sourceUrl: z.string().trim().min(3, 'Source URL is required').max(200),
  sourceName: z.string().trim().min(1, 'Source name is required').max(100),
  fallBackMethod: z.coerce
    .number()
    .int()
    .refine(
      (v) => v === 0 || v === 1 || v === 2 || v === 3,
      'Fallback method must be 0, 1, 2, or 3'
    ),
  primaryLineNumber: z.string().trim().max(30).optional().default(''),
  secondaryLineNumber: z.string().trim().max(30).optional().default(''),
  switchTTL: z.union([z.coerce.number().int().min(1).max(5), z.null(), z.undefined()]).optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Template name must be at least 2 characters')
    .max(60, 'Template name must be at most 60 characters')
    .regex(
      KAVENEGAR_TEMPLATE_NAME_REGEX,
      'Template name may only contain English letters, digits, and hyphens'
    ),
  textMessage: z.string().trim().max(1000).optional().default(''),
  voiceMessage: z.string().trim().max(1000).optional().default(''),
});

function validateKavenegarTemplateRules(
  data: z.infer<typeof BaseKavenegarTemplateObjectSchema>,
  ctx: z.RefinementCtx
): void {
  const usesSms = data.sendMethod === 1 || data.fallBackMethod === 1;
  const usesVoice = data.sendMethod === 2 || data.fallBackMethod === 2;

  if (usesSms) {
    if (!data.textMessage || data.textMessage.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['textMessage'],
        message: 'Text message is required when SMS is selected as primary or fallback method',
      });
    } else if (!hasKavenegarSmsPrimaryToken(data.textMessage)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['textMessage'],
        message: 'SMS text message must contain the %token placeholder',
      });
    }
  }

  if (usesVoice) {
    if (!data.voiceMessage || data.voiceMessage.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['voiceMessage'],
        message: 'Voice message is required when voice call is selected as primary or fallback method',
      });
    } else if (!hasKavenegarVoicePrimaryToken(data.voiceMessage)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['voiceMessage'],
        message: 'Voice message must contain the %token or $token placeholder',
      });
    }
  }

  if (data.textMessage) {
    const invalidSmsTokens = findInvalidKavenegarTokens(data.textMessage);
    if (invalidSmsTokens.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['textMessage'],
        message: `Unsupported Kavenegar tokens: ${invalidSmsTokens.join(', ')}`,
      });
    }
  }

  if (data.voiceMessage) {
    const invalidVoiceTokens = findInvalidKavenegarTokens(data.voiceMessage);
    if (invalidVoiceTokens.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['voiceMessage'],
        message: `Unsupported Kavenegar tokens: ${invalidVoiceTokens.join(', ')}`,
      });
    }
  }

  if (data.fallBackMethod !== 3) {
    if (
      typeof data.switchTTL !== 'number' ||
      !Number.isInteger(data.switchTTL) ||
      data.switchTTL < 1 ||
      data.switchTTL > 5
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['switchTTL'],
        message: 'switchTTL must be an integer between 1 and 5 when fallback is enabled',
      });
    }
  }
}

export const AdminCreateSmsTemplateDtoSchema = BaseKavenegarTemplateObjectSchema.strict().superRefine(
  validateKavenegarTemplateRules
);

export type AdminCreateSmsTemplateDto = z.infer<typeof AdminCreateSmsTemplateDtoSchema>;

export const AdminUpdateSmsTemplateDtoSchema = BaseKavenegarTemplateObjectSchema.strict().superRefine(
  validateKavenegarTemplateRules
);

export type AdminUpdateSmsTemplateDto = z.infer<typeof AdminUpdateSmsTemplateDtoSchema>;

export const AdminCloneSmsTemplateDtoSchema = z
  .object({
    sourceTemplateId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1)]).optional(),
    sourceTemplateName: z.string().trim().min(1).max(60).optional(),
    newTemplateName: z
      .string()
      .trim()
      .min(2, 'New template name must be at least 2 characters')
      .max(60, 'New template name must be at most 60 characters')
      .regex(
        KAVENEGAR_TEMPLATE_NAME_REGEX,
        'Template name may only contain English letters, digits, and hyphens'
      ),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.sourceTemplateId && !data.sourceTemplateName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sourceTemplateId'],
        message: 'Either sourceTemplateId or sourceTemplateName is required',
      });
    }
  });

export type AdminCloneSmsTemplateDto = z.infer<typeof AdminCloneSmsTemplateDtoSchema>;

export interface SmsAccountInfoDto {
  remainCreditRial: number;
  remainCreditToman: number;
  expireDateUnix: number | null;
  expireDateIso: string | null;
  type: 'master' | 'child' | string;
}

export interface SmsAccountConfigDto {
  apilogs: KavenegarApiLogsMode;
  debugmode: KavenegarToggleMode;
  defaultsender: string;
  mincreditalarmRial: number;
  mincreditalarmToman: number;
  resendfailed: KavenegarToggleMode;
}

export interface SmsTemplateItemDto {
  id: number;
  name: string;
  smsMessage: string;
  callMessage: string;
  primaryLineNumber: string;
  secondaryLineNumber: string;
  sendPriority: 'SMS' | 'Call' | number | string | null;
  switchTTL: number | null;
  approvalStatus: KavenegarApprovalStatus;
  rawApprovalStatus?: string;
  sourceType?: number | null;
  sendMethod?: number | null;
  fallBackMethod?: number | null;
  sourceUrl?: string;
  sourceName?: string;
}

export interface SmsTemplateListMetadataDto {
  totalCount: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
}

export interface SmsTemplateListResponseDto {
  entries: SmsTemplateItemDto[];
  metadata: SmsTemplateListMetadataDto;
}

// =============================================================================
// 2. Quick Content Report System Schemas & DTOs
// =============================================================================

export const CONTENT_REPORT_CATEGORIES = [
  'typo',
  'outdated_code',
  'needs_simplification',
  'broken_example',
  'other',
] as const;
export type ContentReportCategory = (typeof CONTENT_REPORT_CATEGORIES)[number];

export const CONTENT_REPORT_STATUSES = [
  'open',
  'in_progress',
  'resolved',
  'dismissed',
] as const;
export type ContentReportStatus = (typeof CONTENT_REPORT_STATUSES)[number];

export const CreateContentReportDtoSchema = z
  .object({
    courseId: ObjectIdSchema,
    lessonId: ObjectIdSchema,
    blockId: z.string().trim().max(120).optional().nullable(),
    pageUrl: z.string().trim().min(1).max(500),
    category: z.enum(CONTENT_REPORT_CATEGORIES),
    description: z
      .string()
      .trim()
      .min(3, 'Description must be at least 3 characters')
      .max(1000, 'Description must be at most 1000 characters'),
    selectedSnippet: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export type CreateContentReportDto = z.infer<typeof CreateContentReportDtoSchema>;

export const AdminContentReportListQuerySchema = z.object({
  status: z.enum(CONTENT_REPORT_STATUSES).optional(),
  category: z.enum(CONTENT_REPORT_CATEGORIES).optional(),
  courseId: ObjectIdSchema.optional(),
  lessonId: ObjectIdSchema.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type AdminContentReportListQuery = z.infer<typeof AdminContentReportListQuerySchema>;

export const AdminUpdateContentReportDtoSchema = z
  .object({
    status: z.enum(CONTENT_REPORT_STATUSES).optional(),
    adminNote: z.string().trim().max(1000).optional().nullable(),
  })
  .strict()
  .refine((v) => v.status !== undefined || v.adminNote !== undefined, {
    message: 'At least one field (status or adminNote) must be provided',
  });

export type AdminUpdateContentReportDto = z.infer<typeof AdminUpdateContentReportDtoSchema>;

export interface ContentReportItemDto {
  id: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  lessonId: string;
  lessonTitle: string;
  lessonSlug: string;
  blockId: string | null;
  pageUrl: string;
  reporterUserId: string | null;
  reporterName: string | null;
  reporterPhoneMasked: string | null;
  category: ContentReportCategory;
  description: string;
  selectedSnippet: string | null;
  status: ContentReportStatus;
  adminNote: string | null;
  resolvedBy: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminContentReportStatsDto {
  total: number;
  openCount: number;
  inProgressCount: number;
  resolvedCount: number;
  dismissedCount: number;
  byCategory: Record<ContentReportCategory, number>;
}

// =============================================================================
// 3. Global Instant Search (Ctrl + K) Schemas & DTOs
// =============================================================================

export const QuickSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(80, 'Search query must be at most 80 characters')
    .optional()
    .default(''),
});

export type QuickSearchQuery = z.infer<typeof QuickSearchQuerySchema>;

export interface QuickSearchCourseItemDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  level: CourseLevel;
  isFree: boolean;
  effectivePrice: number;
  tags: string[];
  url: string;
}

export interface QuickSearchChapterItemDto {
  id: string;
  slug: string;
  title: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  url: string;
}

export interface QuickSearchLessonItemDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  chapterTitle: string;
  isFree: boolean;
  readingTimeMinutes: number;
  url: string;
}

export interface QuickSearchTagItemDto {
  tag: string;
  coursesCount: number;
  url: string;
}

export interface QuickSearchQaItemDto {
  id: string;
  slug: string;
  title: string;
  status: 'open' | 'solved' | 'closed';
  scope: 'lesson' | 'course' | 'general';
  answersCount: number;
  upvotesCount: number;
  hasInstructorReply: boolean;
  courseTitle: string | null;
  url: string;
}

export interface QuickSearchInterviewItemDto {
  id: string;
  slug: string;
  title: string;
  category: string;
  phase: 'phase_1_screening' | 'phase_2_core' | 'phase_3_live_coding' | 'phase_4_mock_senior';
  seniority: 'junior' | 'mid' | 'senior';
  questionType: 'conceptual' | 'output_prediction' | 'coding_challenge';
  isHot: boolean;
  accessPolicy: 'free' | 'login_required' | 'course_buyers' | 'graduates_only';
  url: string;
}

export interface QuickSearchResponseDto {
  query: string;
  isSuggestions: boolean;
  courses: QuickSearchCourseItemDto[];
  chapters: QuickSearchChapterItemDto[];
  lessons: QuickSearchLessonItemDto[];
  tags: QuickSearchTagItemDto[];
  qa: QuickSearchQaItemDto[];
  interviews: QuickSearchInterviewItemDto[];
}
