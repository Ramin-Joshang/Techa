import { z } from 'zod';
import { ObjectIdSchema } from './primitives.schema';
import { USER_ROLES, UserRole } from '../constants/content.constants';
import { ROADMAP_NODE_LEVELS, RoadmapNodeLevel } from './roadmap-placement.schema';

// =============================================================================
// 1. Constants & Enums
// =============================================================================

export const NOTIFICATION_TYPES = [
  'announcement',
  'coupon',
  'exercise_review',
  'exam',
  'order',
  'placement',
  'system',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const NotificationTypeSchema = z.enum(NOTIFICATION_TYPES);

export const NOTIFICATION_TARGET_TYPES = [
  'all',
  'specific_users',
  'course_buyers',
  'role',
  'placement_level',
] as const;
export type NotificationTargetType = (typeof NOTIFICATION_TARGET_TYPES)[number];
export const NotificationTargetTypeSchema = z.enum(NOTIFICATION_TARGET_TYPES);

// =============================================================================
// 2. Safe URL Validation (blocks javascript:, data:, protocol-relative //)
// =============================================================================

export function isSafeNotificationActionUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !/[\r\n]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const SafeActionUrlSchema = z
  .string()
  .trim()
  .max(500, 'لینک عملیات نباید بیش از ۵۰۰ کاراکتر باشد')
  .refine(
    (val) => val.length === 0 || isSafeNotificationActionUrl(val),
    'لینک باید یک مسیر داخلی معتبر (شروع با /) یا آدرس امن https:// باشد'
  )
  .transform((val) => (val.length > 0 ? val : null))
  .nullable()
  .optional()
  .default(null);

// =============================================================================
// 3. Params & Query Schemas
// =============================================================================

export const NotificationIdParamSchema = z.object({
  id: ObjectIdSchema,
});

export const AdminBroadcastIdParamSchema = z.object({
  id: ObjectIdSchema,
});

export const NotificationListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional()
    .default(false),
  type: NotificationTypeSchema.optional(),
});

export const AdminBroadcastListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(15),
});

export const AdminDeleteBroadcastQuerySchema = z.object({
  recall: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional()
    .default(false),
});

export const AdminUserSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
});

// =============================================================================
// 4. Admin Broadcast / Preview Request Schemas
// =============================================================================

export const AdminNotificationTargetSchema = z
  .object({
    targetType: NotificationTargetTypeSchema,
    userIds: z.array(ObjectIdSchema).max(500).optional(),
    courseId: ObjectIdSchema.nullable().optional(),
    role: z.enum(USER_ROLES).nullable().optional(),
    placementLevel: z.enum(ROADMAP_NODE_LEVELS).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.targetType === 'specific_users') {
      if (!val.userIds || val.userIds.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['userIds'],
          message: 'برای ارسال به کاربران خاص، انتخاب حداقل یک کاربر الزامی است',
        });
      }
    }
    if (val.targetType === 'course_buyers' && !val.courseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courseId'],
        message: 'انتخاب دوره مورد نظر الزامی است',
      });
    }
    if (val.targetType === 'role' && !val.role) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['role'],
        message: 'انتخاب نقش کاربری الزامی است',
      });
    }
    if (val.targetType === 'placement_level' && !val.placementLevel) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['placementLevel'],
        message: 'انتخاب سطح تعیین سطح الزامی است',
      });
    }
  });

export const AdminPreviewNotificationCountDtoSchema = AdminNotificationTargetSchema;

export const AdminSendNotificationDtoSchema = z
  .object({
    targetType: NotificationTargetTypeSchema,
    userIds: z.array(ObjectIdSchema).max(500).optional(),
    courseId: ObjectIdSchema.nullable().optional(),
    role: z.enum(USER_ROLES).nullable().optional(),
    placementLevel: z.enum(ROADMAP_NODE_LEVELS).nullable().optional(),
    type: NotificationTypeSchema.default('announcement'),
    title: z
      .string()
      .trim()
      .min(2, 'عنوان اعلان باید حداقل ۲ کاراکتر باشد')
      .max(160, 'عنوان اعلان نباید بیش از ۱۶۰ کاراکتر باشد'),
    message: z
      .string()
      .trim()
      .min(3, 'متن اعلان باید حداقل ۳ کاراکتر باشد')
      .max(1000, 'متن اعلان نباید بیش از ۱۰۰۰ کاراکتر باشد'),
    actionUrl: SafeActionUrlSchema,
    actionLabel: z
      .string()
      .trim()
      .max(80, 'متن دکمه نباید بیش از ۸۰ کاراکتر باشد')
      .transform((v) => (v.length > 0 ? v : null))
      .nullable()
      .optional()
      .default(null),
    couponCode: z
      .string()
      .trim()
      .max(40)
      .transform((v) => (v.length > 0 ? v.toUpperCase() : null))
      .nullable()
      .optional()
      .default(null),
  })
  .superRefine((val, ctx) => {
    if (val.targetType === 'specific_users' && (!val.userIds || val.userIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['userIds'],
        message: 'برای ارسال به کاربران خاص، انتخاب حداقل یک کاربر الزامی است',
      });
    }
    if (val.targetType === 'course_buyers' && !val.courseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courseId'],
        message: 'انتخاب دوره مورد نظر الزامی است',
      });
    }
    if (val.targetType === 'role' && !val.role) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['role'],
        message: 'انتخاب نقش کاربری الزامی است',
      });
    }
    if (val.targetType === 'placement_level' && !val.placementLevel) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['placementLevel'],
        message: 'انتخاب سطح تعیین سطح الزامی است',
      });
    }
  });

// =============================================================================
// 5. Response DTO Interfaces
// =============================================================================

export interface NotificationMetadataDto {
  couponCode?: string | null;
  discountPercent?: number | null;
  expiresAt?: string | null;
  courseId?: string | null;
  courseSlug?: string | null;
  attemptId?: string | null;
  orderId?: string | null;
  exerciseId?: string | null;
}

export interface NotificationDto {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl: string | null;
  actionLabel: string | null;
  metadata: NotificationMetadataDto | null;
  isRead: boolean;
  readAt: string | null;
  broadcastId: string | null;
  createdAt: string;
}

export interface NotificationListResponseDto {
  items: NotificationDto[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface NotificationUnreadCountDto {
  unreadCount: number;
}

export interface AdminNotificationUserOptionDto {
  id: string;
  fullName: string;
  maskedPhone: string;
  roles: UserRole[];
  status: string;
}

export interface NotificationBroadcastDto {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  actionUrl: string | null;
  actionLabel: string | null;
  metadata: NotificationMetadataDto | null;
  targetType: NotificationTargetType;
  targetMeta: {
    userIdsCount?: number;
    courseId?: string | null;
    courseTitle?: string | null;
    role?: UserRole | null;
    placementLevel?: RoadmapNodeLevel | null;
  };
  recipientCount: number;
  readCount: number;
  readRatePercent: number;
  createdBy: {
    id: string;
    fullName: string;
  } | null;
  createdAt: string;
}

export interface AdminBroadcastListResponseDto {
  items: NotificationBroadcastDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminSendNotificationResponseDto {
  broadcast: NotificationBroadcastDto;
  recipientCount: number;
}

// =============================================================================
// 6. Inferred Input Types
// =============================================================================

export type NotificationListQuery = z.infer<typeof NotificationListQuerySchema>;
export type AdminBroadcastListQuery = z.infer<typeof AdminBroadcastListQuerySchema>;
export type AdminDeleteBroadcastQuery = z.infer<typeof AdminDeleteBroadcastQuerySchema>;
export type AdminUserSearchQuery = z.infer<typeof AdminUserSearchQuerySchema>;
export type AdminNotificationTargetDto = z.infer<typeof AdminNotificationTargetSchema>;
export type AdminPreviewNotificationCountDto = z.infer<typeof AdminPreviewNotificationCountDtoSchema>;
export type AdminSendNotificationDto = z.infer<typeof AdminSendNotificationDtoSchema>;
