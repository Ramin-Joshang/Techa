import {
  AccountStatus,
  AdminChapterDto,
  AdminCourseDto,
  AdminCreateCouponDto,
  AdminDashboardSummaryDto,
  AdminDeleteUserDto,
  AdminLessonDto,
  AdminMediaDto,
  AdminMediaFolderStat,
  AdminMediaOverviewDto,
  AdminSalesStatsDto,
  AdminSitePageDto,
  AdminUpdateCouponDto,
  AdminUpdateMediaLimitsDto,
  AdminUpdateOrderStatusRequest,
  AdminUpdateUserProfileDto,
  AdminUserDto,
  AdminUserSessionDto,
  AuditAction,
  AuditResult,
  ContentBlock,
  CouponDto,
  CouponType,
  CourseLevel,
  EnrollmentSource,
  EnrollmentStatus,
  GrantEnrollmentRequest,
  MediaCategory,
  MediaStatus,
  MediaType,
  MediaUsageItem,
  MediaVisibility,
  OrderDto,
  OrderStatus,
  PaymentAttemptAdminDto,
  PaymentStatus,
  PublicationStatus,
  ReadinessResponse,
  RevisionResourceType,
  SiteSettings,
  UserRole,
} from '@techa/shared';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface AdminCourseOutlineItem {
  id: string;
  title: string;
  slug: string;
  order: number;
  status: PublicationStatus;
  lessons: Array<{
    id: string;
    title: string;
    slug: string;
    order: number;
    status: PublicationStatus;
    readingTimeMinutes: number;
  }>;
}

export interface AdminCoursePreviewDto {
  previewMode: boolean;
  course: AdminCourseDto;
  outline: AdminCourseOutlineItem[];
}

export interface AdminLessonPreviewDto {
  previewMode: boolean;
  lesson: AdminLessonDto;
  parentCourse: {
    id: string;
    title: string;
    slug: string;
    status: PublicationStatus;
  } | null;
  parentChapter: {
    id: string;
    title: string;
    slug: string;
    status: PublicationStatus;
  } | null;
}

export interface AdminCourseStatsDetailDto {
  totalChapters: number;
  totalLessons: number;
  publishedChapters: number;
  publishedLessons: number;
  estimatedReadingTimeMinutes: number;
}

export interface AdminAuditLogDto {
  id: string;
  actorUserId: string | null;
  actorRole: UserRole;
  action: AuditAction;
  resourceType: string;
  resourceId: string;
  result: AuditResult;
  requestId: string;
  changedFields: string[];
  changeSummary: string;
  createdAt: string;
}

export interface AdminContentRevisionDto {
  id: string;
  resourceType: RevisionResourceType;
  resourceId: string;
  revisionNumber: number;
  changeSummary: string;
  contentHash: string;
  snapshot: Record<string, unknown>;
  createdBy: string | null;
  createdAt: string;
}

export interface AdminSiteSettingsDto extends SiteSettings {
  id: string;
  version: number;
}

export interface AdminUserStatsDto {
  enrolledCoursesCount: number;
  totalEnrollmentsCount: number;
  ordersCount: number;
  paidOrdersCount: number;
  totalSpentToman: number;
  bookmarksCount: number;
  notesCount: number;
  completedLessonsCount: number;
}

export interface AdminUserEnrollmentItemDto {
  id: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  courseStatus: PublicationStatus;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  orderId: string | null;
  paidAmount: number | null;
  enrolledAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  completedCount: number;
  totalLessonsCount: number;
  progressPercent: number;
  lastAccessedAt: string | null;
}

export interface AdminUserRecentOrderDto {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  finalAmount: number;
  itemsCount: number;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminUserDetailDto {
  user: AdminUserDto;
  activeSessionsCount: number;
  stats: AdminUserStatsDto;
  enrollments: AdminUserEnrollmentItemDto[];
  recentOrders: AdminUserRecentOrderDto[];
}

export interface AdminMediaUploadResponse {
  media: AdminMediaDto;
}

export interface AdminOrderCustomerDto {
  id: string;
  fullName: string;
  phone: string | null;
  status?: AccountStatus;
}

export interface AdminOrderListItemDto extends OrderDto {
  adminNote: string | null;
  customer: AdminOrderCustomerDto | null;
}

export interface AdminOrderListResponseDto {
  items: AdminOrderListItemDto[];
  stats: AdminSalesStatsDto;
  pagination: PaginationMeta;
}

export interface AdminOrderEnrollmentDto {
  courseId: string;
  status: string;
  source: string;
  enrolledAt: string | null;
}

export interface AdminOrderDetailDto {
  order: OrderDto & { adminNote: string | null };
  customer: AdminOrderCustomerDto | null;
  payments: PaymentAttemptAdminDto[];
  enrollments: AdminOrderEnrollmentDto[];
}

export type {
  AccountStatus,
  AdminChapterDto,
  AdminCourseDto,
  AdminCreateCouponDto,
  AdminDashboardSummaryDto,
  AdminDeleteUserDto,
  AdminLessonDto,
  AdminMediaDto,
  AdminMediaFolderStat,
  AdminMediaOverviewDto,
  AdminSalesStatsDto,
  AdminSitePageDto,
  AdminUpdateCouponDto,
  AdminUpdateMediaLimitsDto,
  AdminUpdateOrderStatusRequest,
  AdminUpdateUserProfileDto,
  AdminUserDto,
  AdminUserSessionDto,
  AuditAction,
  AuditResult,
  ContentBlock,
  CouponDto,
  CouponType,
  CourseLevel,
  EnrollmentSource,
  EnrollmentStatus,
  GrantEnrollmentRequest,
  MediaCategory,
  MediaStatus,
  MediaType,
  MediaUsageItem,
  MediaVisibility,
  OrderDto,
  OrderStatus,
  PaymentAttemptAdminDto,
  PaymentStatus,
  PublicationStatus,
  ReadinessResponse,
  RevisionResourceType,
  SiteSettings,
  UserRole,
};
