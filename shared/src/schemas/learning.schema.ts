import { z } from 'zod';
import { ObjectIdSchema, CourseLevelSchema, isSafeHttpUrl } from './primitives.schema';

export const ENROLLMENT_STATUSES = ['active', 'expired', 'revoked'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const ENROLLMENT_SOURCES = [
  'purchase',
  'admin_grant',
  'scholarship',
  'free_enrollment',
] as const;
export type EnrollmentSource = (typeof ENROLLMENT_SOURCES)[number];

export const EnrollmentStatusSchema = z.enum(ENROLLMENT_STATUSES);
export const EnrollmentSourceSchema = z.enum(ENROLLMENT_SOURCES);

/**
 * Validates that an avatarUrl is either a safe relative TECHA avatar route
 * or a safe http(s) URL (blocks javascript:, data:, vbscript:, file:).
 */
export function isSafeAvatarUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/v1/public/avatars/') || trimmed.startsWith('/api/v1/public/media/')) {
    return !trimmed.includes('..') && !trimmed.includes('\\') && !trimmed.includes('\0');
  }
  return isSafeHttpUrl(trimmed);
}

// ---------------------------------------------------------------------------
// 1. Account Profile & Security DTOs
// ---------------------------------------------------------------------------

export const UpdateProfileRequestSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, 'نام باید حداقل ۲ کاراکتر باشد')
      .max(50, 'نام نمی‌تواند بیش از ۵۰ کاراکتر باشد')
      .optional(),
    lastName: z
      .string()
      .trim()
      .max(50, 'نام خانوادگی نمی‌تواند بیش از ۵۰ کاراکتر باشد')
      .optional()
      .nullable(),
    bio: z
      .string()
      .trim()
      .max(500, 'بیوگرافی نمی‌تواند بیش از ۵۰۰ کاراکتر باشد')
      .optional()
      .nullable(),
    avatarUrl: z
      .string()
      .trim()
      .max(300, 'نشانی تصویر پروفایل بیش از حد طولانی است')
      .refine(isSafeAvatarUrl, 'نشانی تصویر پروفایل نامعتبر است')
      .optional()
      .nullable(),
  })
  .strict();

export const StrongAccountPasswordSchema = z
  .string()
  .min(12, 'رمز عبور جدید باید حداقل ۱۲ کاراکتر باشد')
  .max(128, 'رمز عبور جدید نمی‌تواند بیش از ۱۲۸ کاراکتر باشد')
  .refine(
    (val) => /[A-Za-z\u0600-\u06FF]/.test(val) && /[0-9]/.test(val),
    'رمز عبور جدید باید ترکیبی از حروف و اعداد باشد'
  );

export const AccountChangePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1, 'رمز عبور فعلی الزامی است').max(128),
    newPassword: StrongAccountPasswordSchema,
    confirmNewPassword: z.string().optional(),
  })
  .refine((data) => !data.confirmNewPassword || data.newPassword === data.confirmNewPassword, {
    message: 'رمز عبور جدید و تکرار آن یکسان نیستند',
    path: ['confirmNewPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'رمز عبور جدید نمی‌تواند مشابه رمز عبور فعلی باشد',
    path: ['newPassword'],
  });

export const AccountCoursesQuerySchema = z.object({
  status: z.enum(['all', 'in_progress', 'completed']).optional().default('all'),
  q: z.string().trim().max(120).optional(),
});

// ---------------------------------------------------------------------------
// 2. Learning Progress DTOs
// ---------------------------------------------------------------------------

export const ToggleLessonProgressRequestSchema = z
  .object({
    completed: z.boolean().optional(),
  })
  .strict();

export const ContinueLearningQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).optional().default(5),
});

export const GrantEnrollmentRequestSchema = z
  .object({
    courseId: ObjectIdSchema,
    source: EnrollmentSourceSchema.optional().default('admin_grant'),
    orderId: z.string().trim().max(120).optional().nullable(),
    paidAmount: z.number().nonnegative().optional().nullable(),
    expiresAt: z.string().datetime().optional().nullable(),
  })
  .strict();

// ---------------------------------------------------------------------------
// 3. Bookmarks & Personal Notes DTOs
// ---------------------------------------------------------------------------

export const BookmarksQuerySchema = z.object({
  courseId: ObjectIdSchema.optional(),
  q: z.string().trim().max(120).optional(),
});

export const NotesQuerySchema = z.object({
  courseId: ObjectIdSchema.optional(),
  q: z.string().trim().max(120).optional(),
});

export const UpsertLessonNoteRequestSchema = z
  .object({
    title: z
      .string()
      .trim()
      .max(150, 'عنوان یادداشت نمی‌تواند بیش از ۱۵۰ کاراکتر باشد')
      .optional()
      .nullable(),
    content: z
      .string()
      .max(10000, 'متن یادداشت نمی‌تواند بیش از ۱۰٬۰۰۰ کاراکتر باشد'),
  })
  .strict();

// ---------------------------------------------------------------------------
// 4. Response DTO TypeScript Interfaces (shared across Backend & Frontend)
// ---------------------------------------------------------------------------

export interface AccountProfileDto {
  id: string;
  phoneE164: string;
  phoneMasked: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  roles: string[];
  status: string;
  phoneVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
}

export interface AccountSessionDto {
  id: string;
  deviceName: string;
  browser: string;
  os: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastActiveAt: string | null;
  lastUsedAt: string | null;
  expiresAt: string;
  isCurrent: boolean;
}

export interface CourseProgressDto {
  courseId: string;
  completedLessonIds: string[];
  completedCount: number;
  totalLessonsCount: number;
  progressPercent: number;
  lastLessonId: string | null;
  lastLessonSlug: string | null;
  lastLessonTitle: string | null;
  lastAccessedAt: string | null;
  completedAt: string | null;
}

export interface CourseProgressSummaryItemDto {
  courseId: string;
  progressPercent: number;
  completedCount: number;
  totalLessonsCount: number;
  lastLessonId: string | null;
  lastLessonSlug: string | null;
  lastLessonTitle: string | null;
  lastAccessedAt: string | null;
  completedAt: string | null;
}

export type CourseProgressSummaryMapDto = Record<string, CourseProgressSummaryItemDto>;

export interface ContinueLearningItemDto {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  courseCoverUrl: string | null;
  courseLevel: z.infer<typeof CourseLevelSchema>;
  progressPercent: number;
  completedCount: number;
  totalLessonsCount: number;
  lastLessonId: string | null;
  lastLessonSlug: string | null;
  lastLessonTitle: string | null;
  continueUrl: string;
  lastAccessedAt: string;
  completedAt: string | null;
}

export interface AccountCourseItemDto {
  enrollmentId: string;
  enrolledAt: string;
  source: EnrollmentSource;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  courseSummary: string;
  courseLevel: z.infer<typeof CourseLevelSchema>;
  courseCoverUrl: string | null;
  progressPercent: number;
  completedCount: number;
  totalLessonsCount: number;
  exercisesCount?: number;
  examsCount?: number;
  status: 'in_progress' | 'completed';
  lastLessonId: string | null;
  lastLessonSlug: string | null;
  lastLessonTitle: string | null;
  continueUrl: string;
  lastAccessedAt: string | null;
  completedAt: string | null;
}

export interface BookmarkItemDto {
  id: string;
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  readingTimeMinutes: number;
  lessonUrl: string;
  createdAt: string;
}

export interface LessonNoteDto {
  id: string;
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  title: string | null;
  content: string;
  lessonUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonUserStateDto {
  lessonId: string;
  courseId: string;
  isPurchased: boolean;
  isCompleted: boolean;
  isBookmarked: boolean;
  note: {
    id: string;
    title: string | null;
    content: string;
    updatedAt: string;
  } | null;
  courseProgress: {
    completedCount: number;
    totalLessonsCount: number;
    progressPercent: number;
    completedLessonIds: string[];
    completedAt: string | null;
  } | null;
}

export interface AccountOverviewDto {
  profile: AccountProfileDto;
  stats: {
    enrolledCoursesCount: number;
    completedCoursesCount: number;
    completedLessonsCount: number;
    bookmarksCount: number;
    notesCount: number;
    activeSessionsCount: number;
  };
  continueLearning: ContinueLearningItemDto | null;
  recentCourses: ContinueLearningItemDto[];
  recentBookmarks: BookmarkItemDto[];
  recentNotes: LessonNoteDto[];
}

export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;
export type AccountChangePasswordRequest = z.infer<typeof AccountChangePasswordRequestSchema>;
export type AccountCoursesQuery = z.infer<typeof AccountCoursesQuerySchema>;
export type ToggleLessonProgressRequest = z.infer<typeof ToggleLessonProgressRequestSchema>;
export type ContinueLearningQuery = z.infer<typeof ContinueLearningQuerySchema>;
export type GrantEnrollmentRequest = z.infer<typeof GrantEnrollmentRequestSchema>;
export type BookmarksQuery = z.infer<typeof BookmarksQuerySchema>;
export type NotesQuery = z.infer<typeof NotesQuerySchema>;
export type UpsertLessonNoteRequest = z.infer<typeof UpsertLessonNoteRequestSchema>;
