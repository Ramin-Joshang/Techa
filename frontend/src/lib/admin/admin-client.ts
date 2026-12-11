import {
  AdminCloneSmsTemplateDto,
  AdminContentReportStatsDto,
  AdminCreateChapterDto,
  AdminCreateCouponDto,
  AdminCreateCourseDto,
  AdminCreateExerciseDto,
  AdminCreateStandaloneExerciseDto,
  AdminCreateLessonDto,
  AdminCreateSitePageDto,
  AdminCreateSmsTemplateDto,
  AdminDeleteUserDto,
  AdminExerciseDto,
  AdminExerciseReviewDetailDto,
  AdminExerciseReviewQueueItemDto,
  AdminExerciseReviewStatsDto,
  AdminReorderChaptersDto,
  AdminReorderExercisesDto,
  AdminReorderLessonsDto,
  AdminRestoreRevisionDto,
  AdminSalesStatsDto,
  AdminSubmitExerciseReviewDto,
  AdminUpdateChapterDto,
  AdminUpdateContentReportDto,
  AdminUpdateCouponDto,
  AdminUpdateCourseDto,
  AdminUpdateExerciseDto,
  AdminUpdateLessonDto,
  AdminUpdateMediaDto,
  AdminUpdateMediaLimitsDto,
  AdminUpdateOrderStatusRequest,
  AdminUpdateSitePageDto,
  AdminUpdateSiteSettingsDto,
  AdminUpdateSmsConfigDto,
  AdminUpdateSmsTemplateDto,
  AdminUpdateUserProfileDto,
  AdminUpdateUserRolesDto,
  AdminUpdateUserStatusDto,
  AuthUser,
  ContentReportItemDto,
  CouponDto,
  GrantEnrollmentRequest,
  LoginRequest,
  MediaCategory,
  MediaVisibility,
  OtpChallengeResponse,
  RevisionResourceType,
  SmsAccountConfigDto,
  SmsAccountInfoDto,
  SmsTemplateItemDto,
  SmsTemplateListResponseDto,
} from '@techa/shared';
import {
  AdminAuditLogDto,
  AdminChapterDto,
  AdminContentRevisionDto,
  AdminCourseDto,
  AdminCourseOutlineItem,
  AdminCoursePreviewDto,
  AdminCourseStatsDetailDto,
  AdminDashboardSummaryDto,
  AdminLessonDto,
  AdminLessonPreviewDto,
  AdminMediaDto,
  AdminMediaOverviewDto,
  AdminOrderDetailDto,
  AdminOrderListItemDto,
  AdminOrderListResponseDto,
  AdminSitePageDto,
  AdminSiteSettingsDto,
  AdminUserDetailDto,
  AdminUserDto,
  AdminUserSessionDto,
  MediaUsageItem,
  PaginatedResponse,
  PaginationMeta,
  ReadinessResponse,
} from './admin-types';

export function getAdminErrorMessage(
  err: unknown,
  fallback = 'خطا در برقراری ارتباط با سرور'
): string {
  if (err instanceof AdminApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export class AdminApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  public isUnauthorized(): boolean {
    return this.status === 401;
  }

  public isForbidden(): boolean {
    return this.status === 403;
  }

  public isConflict(): boolean {
    return this.status === 409;
  }

  public isValidationError(): boolean {
    return this.status === 400 || this.status === 422;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(^|;\\s*)(${name})=([^;]*)`));
  return match ? decodeURIComponent(match[3]) : null;
}

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  limit: 20,
  totalItems: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

let inflightRefreshPromise: Promise<boolean> | null = null;
let inflightCsrfPromise: Promise<string> | null = null;

async function ensureCsrfToken(): Promise<string | null> {
  const existing = getCookie('techa_csrf');
  if (existing) return existing;

  if (!inflightCsrfPromise) {
    inflightCsrfPromise = (async () => {
      try {
        const res = await fetch('/api/v1/auth/csrf', {
          method: 'GET',
          credentials: 'include',
        });
        const body = await res.json().catch(() => null);
        return (body?.data?.csrfToken as string) || getCookie('techa_csrf') || '';
      } catch {
        return '';
      } finally {
        inflightCsrfPromise = null;
      }
    })();
  }

  const token = await inflightCsrfPromise;
  return token || null;
}

async function refreshSessionSingleFlight(): Promise<boolean> {
  if (!inflightRefreshPromise) {
    inflightRefreshPromise = (async () => {
      try {
        const csrfToken = await ensureCsrfToken();
        const headers = new Headers();
        if (csrfToken) {
          headers.set('x-csrf-token', csrfToken);
        }
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers,
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        inflightRefreshPromise = null;
      }
    })();
  }
  return inflightRefreshPromise;
}

function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

interface InternalRequestOptions extends RequestInit {
  skipRefresh?: boolean;
}

async function rawAdminRequest<T>(
  path: string,
  options: InternalRequestOptions = {},
  attempt = 0
): Promise<{ data: T; meta?: { pagination?: PaginationMeta }; message?: string }> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  const isWriteMethod = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method);

  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isWriteMethod) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set('x-csrf-token', csrfToken);
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new AdminApiError(
      0,
      'NETWORK_ERROR',
      'امکان برقراری ارتباط با سرور وجود ندارد. اتصال شبکه یا وضعیت سرویس را بررسی کنید.'
    );
  }

  if (response.status === 401 && attempt === 0 && !options.skipRefresh) {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed) {
      return rawAdminRequest<T>(path, options, 1);
    }
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const errObj = payload?.error || {};
    const status = response.status;
    const code = typeof errObj.code === 'string' ? errObj.code : `HTTP_${status}`;
    const fallbackMessage =
      status === 401
        ? 'نشست کاربری شما منقضی شده یا وارد نشده‌اید.'
        : status === 403
          ? 'شما دسترسی لازم برای انجام این عملیات را ندارید.'
          : status === 409
            ? 'این منبع همزمان تغییر کرده است یا تداخل وجود دارد.'
            : `خطای سرور (${status})`;
    const message =
      typeof errObj.message === 'string' && errObj.message.trim().length > 0
        ? errObj.message
        : fallbackMessage;

    throw new AdminApiError(status, code, message, errObj.details);
  }

  return {
    data: payload?.data as T,
    meta: payload?.meta,
    message: payload?.message,
  };
}

async function requestData<T>(path: string, options?: InternalRequestOptions): Promise<T> {
  const res = await rawAdminRequest<T>(path, options);
  return res.data;
}

async function requestPaginated<T>(
  path: string,
  options?: InternalRequestOptions
): Promise<PaginatedResponse<T>> {
  const res = await rawAdminRequest<T[]>(path, options);
  return {
    items: Array.isArray(res.data) ? res.data : [],
    pagination: res.meta?.pagination || DEFAULT_PAGINATION,
  };
}

export interface UploadProgressTelemetry {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  phase: 'uploading' | 'processing' | 'done';
}

export interface UploadMediaOptions {
  file: File;
  category: MediaCategory;
  visibility?: MediaVisibility;
  altText?: string;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
  onProgressDetails?: (telemetry: UploadProgressTelemetry) => void;
}

function sendMediaXhr(
  options: UploadMediaOptions,
  csrfToken: string | null
): Promise<AdminMediaDto> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new AdminApiError(0, 'UPLOAD_ABORTED', 'آپلود فایل لغو شد.'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/admin/media/upload', true);
    xhr.withCredentials = true;

    if (csrfToken) {
      xhr.setRequestHeader('x-csrf-token', csrfToken);
    }

    const startTime = performance.now();
    let lastSampleTime = startTime;
    let lastSampleBytes = 0;
    let smoothedSpeed = 0;

    const cleanupSignal = () => {
      if (options.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      xhr.abort();
    };

    if (options.signal) {
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const now = performance.now();
      const totalBytes = event.total || options.file.size;
      const loadedBytes = event.loaded;
      const percent = Math.min(100, Math.round((loadedBytes / Math.max(1, totalBytes)) * 100));

      const dtSec = (now - lastSampleTime) / 1000;
      if (dtSec >= 0.25 || loadedBytes === totalBytes) {
        const deltaBytes = loadedBytes - lastSampleBytes;
        const instantSpeed = dtSec > 0 ? deltaBytes / dtSec : 0;
        smoothedSpeed =
          smoothedSpeed > 0 ? smoothedSpeed * 0.65 + instantSpeed * 0.35 : instantSpeed;
        lastSampleTime = now;
        lastSampleBytes = loadedBytes;
      }

      const elapsedSec = Math.max(0.1, (now - startTime) / 1000);
      const effectiveSpeed = smoothedSpeed > 0 ? smoothedSpeed : loadedBytes / elapsedSec;
      const remainingBytes = Math.max(0, totalBytes - loadedBytes);
      const etaSeconds =
        effectiveSpeed > 0 && remainingBytes > 0 ? remainingBytes / effectiveSpeed : 0;

      if (options.onProgress) {
        options.onProgress(percent);
      }
      if (options.onProgressDetails) {
        options.onProgressDetails({
          percent,
          loadedBytes,
          totalBytes,
          speedBytesPerSec: Math.max(0, effectiveSpeed),
          etaSeconds: loadedBytes >= totalBytes ? 0 : etaSeconds,
          phase: loadedBytes >= totalBytes ? 'processing' : 'uploading',
        });
      }
    };

    xhr.upload.onload = () => {
      if (options.onProgressDetails) {
        const elapsedSec = Math.max(0.1, (performance.now() - startTime) / 1000);
        options.onProgressDetails({
          percent: 100,
          loadedBytes: options.file.size,
          totalBytes: options.file.size,
          speedBytesPerSec: smoothedSpeed || options.file.size / elapsedSec,
          etaSeconds: 0,
          phase: 'processing',
        });
      }
    };

    xhr.onabort = () => {
      cleanupSignal();
      reject(new AdminApiError(0, 'UPLOAD_ABORTED', 'آپلود فایل توسط کاربر لغو شد.'));
    };

    xhr.onerror = () => {
      cleanupSignal();
      reject(
        new AdminApiError(
          0,
          'NETWORK_ERROR',
          'خطای شبکه هنگام بارگذاری فایل رخ داد.'
        )
      );
    };

    xhr.onload = () => {
      cleanupSignal();
      let parsed: any = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (options.onProgress) options.onProgress(100);
        if (options.onProgressDetails) {
          options.onProgressDetails({
            percent: 100,
            loadedBytes: options.file.size,
            totalBytes: options.file.size,
            speedBytesPerSec: smoothedSpeed,
            etaSeconds: 0,
            phase: 'done',
          });
        }
        resolve(parsed?.data as AdminMediaDto);
        return;
      }

      const errObj = parsed?.error || {};
      const message =
        typeof errObj.message === 'string' && errObj.message
          ? errObj.message
          : `خطا در بارگذاری فایل (${xhr.status})`;
      const code = typeof errObj.code === 'string' ? errObj.code : `HTTP_${xhr.status}`;
      reject(new AdminApiError(xhr.status, code, message, errObj.details));
    };

    const formData = new FormData();
    // Append metadata fields BEFORE binary file so Busboy knows target category folder immediately
    formData.append('category', options.category);
    if (options.visibility) formData.append('visibility', options.visibility);
    if (options.altText) formData.append('altText', options.altText);
    formData.append('file', options.file);

    xhr.send(formData);
  });
}

export const adminClient = {
  // ---------------------------------------------------------------------------
  // Auth & Health
  // ---------------------------------------------------------------------------
  initCsrf: async (): Promise<string> => {
    const res = await requestData<{ csrfToken: string }>('/api/v1/auth/csrf', {
      method: 'GET',
      skipRefresh: true,
    });
    return res?.csrfToken || '';
  },

  getMe: async (): Promise<{ user: AuthUser }> => {
    return requestData<{ user: AuthUser }>('/api/v1/auth/me', { method: 'GET' });
  },

  login: async (input: LoginRequest): Promise<{ user: AuthUser; csrfToken: string }> => {
    return requestData<{ user: AuthUser; csrfToken: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      skipRefresh: true,
    });
  },

  requestLoginOtp: async (phone: string): Promise<OtpChallengeResponse> => {
    return requestData<OtpChallengeResponse>('/api/v1/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone, purpose: 'login' }),
      skipRefresh: true,
    });
  },

  verifyLoginOtp: async (input: {
    challengeId: string;
    code: string;
  }): Promise<{ user: AuthUser; csrfToken: string; message: string }> => {
    return requestData<{ user: AuthUser; csrfToken: string; message: string }>(
      '/api/v1/auth/otp/verify',
      {
        method: 'POST',
        body: JSON.stringify(input),
        skipRefresh: true,
      }
    );
  },

  resendOtp: async (challengeId: string): Promise<OtpChallengeResponse> => {
    return requestData<OtpChallengeResponse>('/api/v1/auth/otp/resend', {
      method: 'POST',
      body: JSON.stringify({ challengeId }),
      skipRefresh: true,
    });
  },

  logout: async (): Promise<void> => {
    await requestData<unknown>('/api/v1/auth/logout', {
      method: 'POST',
      skipRefresh: true,
    });
  },

  getReadiness: async (): Promise<ReadinessResponse> => {
    try {
      const response = await fetch('/api/v1/health/readiness', {
        method: 'GET',
        cache: 'no-store',
      });
      const json = await response.json().catch(() => null);
      if (response.ok && json?.data) {
        return json.data as ReadinessResponse;
      }
      const details = json?.error?.details;
      if (details && typeof details.status === 'string') {
        return details as ReadinessResponse;
      }
      return {
        status: 'not_ready',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        status: 'not_ready',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      };
    }
  },

  // ---------------------------------------------------------------------------
  // 1. Dashboard & Preview
  // ---------------------------------------------------------------------------
  getDashboardSummary: () =>
    requestData<AdminDashboardSummaryDto>('/api/v1/admin/dashboard/summary'),

  previewCourse: (courseId: string) =>
    requestData<AdminCoursePreviewDto>(`/api/v1/admin/preview/courses/${courseId}`),

  previewLesson: (lessonId: string) =>
    requestData<AdminLessonPreviewDto>(`/api/v1/admin/preview/lessons/${lessonId}`),

  // ---------------------------------------------------------------------------
  // 2. Courses
  // ---------------------------------------------------------------------------
  listCourses: (query: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    level?: string;
    sort?: string;
    order?: string;
  } = {}) => requestPaginated<AdminCourseDto>(`/api/v1/admin/courses${buildQueryString(query)}`),

  getCourse: (courseId: string) =>
    requestData<AdminCourseDto>(`/api/v1/admin/courses/${courseId}`),

  createCourse: (dto: AdminCreateCourseDto) =>
    requestData<AdminCourseDto>('/api/v1/admin/courses', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  updateCourse: (courseId: string, dto: AdminUpdateCourseDto) =>
    requestData<AdminCourseDto>(`/api/v1/admin/courses/${courseId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  publishCourse: (courseId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminCourseDto>(`/api/v1/admin/courses/${courseId}/publish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  unpublishCourse: (courseId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminCourseDto>(`/api/v1/admin/courses/${courseId}/unpublish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  archiveCourse: (courseId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminCourseDto>(`/api/v1/admin/courses/${courseId}/archive`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  getCourseStats: (courseId: string) =>
    requestData<AdminCourseStatsDetailDto>(`/api/v1/admin/courses/${courseId}/stats`),

  getCourseOutline: async (courseId: string): Promise<AdminCourseOutlineItem[]> => {
    const res = await requestData<
      AdminCourseOutlineItem[] | { chapters?: AdminCourseOutlineItem[] }
    >(`/api/v1/admin/courses/${courseId}/outline`);
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.chapters)) return res.chapters;
    return [];
  },

  // ---------------------------------------------------------------------------
  // 3. Chapters
  // ---------------------------------------------------------------------------
  listChapters: (courseId: string, query: { status?: string } = {}) =>
    requestData<AdminChapterDto[]>(
      `/api/v1/admin/courses/${courseId}/chapters${buildQueryString(query)}`
    ),

  createChapter: (courseId: string, dto: AdminCreateChapterDto) =>
    requestData<AdminChapterDto>(`/api/v1/admin/courses/${courseId}/chapters`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  reorderChapters: (courseId: string, dto: AdminReorderChaptersDto) =>
    requestData<AdminChapterDto[]>(`/api/v1/admin/courses/${courseId}/chapters/reorder`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  getChapter: (chapterId: string) =>
    requestData<AdminChapterDto>(`/api/v1/admin/chapters/${chapterId}`),

  updateChapter: (chapterId: string, dto: AdminUpdateChapterDto) =>
    requestData<AdminChapterDto>(`/api/v1/admin/chapters/${chapterId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  publishChapter: (chapterId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminChapterDto>(`/api/v1/admin/chapters/${chapterId}/publish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  unpublishChapter: (chapterId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminChapterDto>(`/api/v1/admin/chapters/${chapterId}/unpublish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  archiveChapter: (chapterId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminChapterDto>(`/api/v1/admin/chapters/${chapterId}/archive`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  // ---------------------------------------------------------------------------
  // 4. Lessons
  // ---------------------------------------------------------------------------
  listLessons: (chapterId: string, query: { status?: string } = {}) =>
    requestData<AdminLessonDto[]>(
      `/api/v1/admin/chapters/${chapterId}/lessons${buildQueryString(query)}`
    ),

  createLesson: (chapterId: string, dto: AdminCreateLessonDto) =>
    requestData<AdminLessonDto>(`/api/v1/admin/chapters/${chapterId}/lessons`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  reorderLessons: (chapterId: string, dto: AdminReorderLessonsDto) =>
    requestData<AdminLessonDto[]>(`/api/v1/admin/chapters/${chapterId}/lessons/reorder`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  getLesson: (lessonId: string) =>
    requestData<AdminLessonDto>(`/api/v1/admin/lessons/${lessonId}`),

  updateLesson: (lessonId: string, dto: AdminUpdateLessonDto) =>
    requestData<AdminLessonDto>(`/api/v1/admin/lessons/${lessonId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  publishLesson: (lessonId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminLessonDto>(`/api/v1/admin/lessons/${lessonId}/publish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  unpublishLesson: (lessonId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminLessonDto>(`/api/v1/admin/lessons/${lessonId}/unpublish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  archiveLesson: (lessonId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminLessonDto>(`/api/v1/admin/lessons/${lessonId}/archive`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  // ---------------------------------------------------------------------------
  // 5. Media
  // ---------------------------------------------------------------------------
  listMedia: (query: {
    page?: number;
    limit?: number;
    q?: string;
    category?: string;
    mediaType?: string;
    status?: string;
    sort?: string;
    order?: string;
  } = {}) => requestPaginated<AdminMediaDto>(`/api/v1/admin/media${buildQueryString(query)}`),

  getMediaOverview: () =>
    requestData<AdminMediaOverviewDto>('/api/v1/admin/media/overview'),

  updateMediaLimits: (dto: AdminUpdateMediaLimitsDto) =>
    requestData<AdminMediaOverviewDto>('/api/v1/admin/media/limits', {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  getMedia: (mediaId: string) =>
    requestData<AdminMediaDto>(`/api/v1/admin/media/${mediaId}`),

  uploadMediaFile: async (options: UploadMediaOptions): Promise<AdminMediaDto> => {
    const csrfToken = await ensureCsrfToken();
    try {
      return await sendMediaXhr(options, csrfToken);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        const refreshed = await refreshSessionSingleFlight();
        if (refreshed) {
          const newCsrf = await ensureCsrfToken();
          return sendMediaXhr(options, newCsrf);
        }
      }
      throw err;
    }
  },

  updateMedia: (mediaId: string, dto: AdminUpdateMediaDto) =>
    requestData<AdminMediaDto>(`/api/v1/admin/media/${mediaId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  deleteMedia: (mediaId: string) =>
    requestData<{ deleted: boolean; id: string }>(`/api/v1/admin/media/${mediaId}`, {
      method: 'DELETE',
    }),

  getMediaUsage: async (mediaId: string): Promise<MediaUsageItem[]> => {
    const res = await requestData<
      MediaUsageItem[] | { usages?: MediaUsageItem[] }
    >(`/api/v1/admin/media/${mediaId}/usage`);
    return Array.isArray(res) ? res : Array.isArray(res?.usages) ? res.usages : [];
  },

  // ---------------------------------------------------------------------------
  // 6. Site Pages & Settings
  // ---------------------------------------------------------------------------
  listPages: (query: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    sort?: string;
    order?: string;
  } = {}) => requestPaginated<AdminSitePageDto>(`/api/v1/admin/pages${buildQueryString(query)}`),

  createPage: (dto: AdminCreateSitePageDto) =>
    requestData<AdminSitePageDto>('/api/v1/admin/pages', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  getPage: (pageId: string) =>
    requestData<AdminSitePageDto>(`/api/v1/admin/pages/${pageId}`),

  updatePage: (pageId: string, dto: AdminUpdateSitePageDto) =>
    requestData<AdminSitePageDto>(`/api/v1/admin/pages/${pageId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  publishPage: (pageId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminSitePageDto>(`/api/v1/admin/pages/${pageId}/publish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  unpublishPage: (pageId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminSitePageDto>(`/api/v1/admin/pages/${pageId}/unpublish`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  archivePage: (pageId: string, body?: { expectedVersion?: number; changeSummary?: string }) =>
    requestData<AdminSitePageDto>(`/api/v1/admin/pages/${pageId}/archive`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  getSettings: () =>
    requestData<AdminSiteSettingsDto>('/api/v1/admin/settings'),

  updateSettings: (dto: AdminUpdateSiteSettingsDto) =>
    requestData<AdminSiteSettingsDto>('/api/v1/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  // ---------------------------------------------------------------------------
  // 7. Users
  // ---------------------------------------------------------------------------
  listUsers: (query: {
    page?: number;
    limit?: number;
    q?: string;
    role?: string;
    status?: string;
    sort?: string;
    order?: string;
  } = {}) => requestPaginated<AdminUserDto>(`/api/v1/admin/users${buildQueryString(query)}`),

  getUserDetail: async (userId: string): Promise<AdminUserDetailDto> => {
    const res = await requestData<
      AdminUserDetailDto | (AdminUserDto & { activeSessionsCount?: number })
    >(`/api/v1/admin/users/${userId}`);
    const emptyStats = {
      enrolledCoursesCount: 0,
      totalEnrollmentsCount: 0,
      ordersCount: 0,
      paidOrdersCount: 0,
      totalSpentToman: 0,
      bookmarksCount: 0,
      notesCount: 0,
      completedLessonsCount: 0,
    };
    if (res && 'user' in res && res.user) {
      return {
        user: res.user,
        activeSessionsCount: res.activeSessionsCount ?? 0,
        stats: res.stats ?? emptyStats,
        enrollments: Array.isArray(res.enrollments) ? res.enrollments : [],
        recentOrders: Array.isArray(res.recentOrders) ? res.recentOrders : [],
      };
    }
    const { activeSessionsCount = 0, ...userFields } = res as AdminUserDto & {
      activeSessionsCount?: number;
    };
    return {
      user: userFields as AdminUserDto,
      activeSessionsCount,
      stats: emptyStats,
      enrollments: [],
      recentOrders: [],
    };
  },

  updateUserProfile: (userId: string, dto: AdminUpdateUserProfileDto) =>
    requestData<AdminUserDto>(`/api/v1/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  deleteUser: (userId: string, dto: AdminDeleteUserDto) =>
    requestData<{ deleted: boolean; userId: string }>(`/api/v1/admin/users/${userId}`, {
      method: 'DELETE',
      body: JSON.stringify(dto),
    }),

  updateUserStatus: (userId: string, dto: AdminUpdateUserStatusDto) =>
    requestData<AdminUserDto>(`/api/v1/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  updateUserRoles: (userId: string, dto: AdminUpdateUserRolesDto) =>
    requestData<AdminUserDto>(`/api/v1/admin/users/${userId}/roles`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  getUserSessions: (userId: string) =>
    requestData<AdminUserSessionDto[]>(`/api/v1/admin/users/${userId}/sessions`),

  revokeSingleUserSession: (userId: string, sessionId: string, reason = 'admin_single_session_revocation') =>
    requestData<{ revoked: boolean }>(`/api/v1/admin/users/${userId}/sessions/${sessionId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),

  revokeUserSessions: (userId: string, reason: string) =>
    requestData<{ revokedCount: number }>(`/api/v1/admin/users/${userId}/revoke-sessions`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  grantUserEnrollment: (userId: string, dto: Partial<GrantEnrollmentRequest> & { courseId: string }) =>
    requestData<unknown>(`/api/v1/admin/users/${userId}/enrollments`, {
      method: 'POST',
      body: JSON.stringify({
        source: 'admin_grant',
        ...dto,
      }),
    }),

  revokeUserEnrollment: (userId: string, courseId: string) =>
    requestData<{ revoked: boolean }>(`/api/v1/admin/users/${userId}/enrollments/${courseId}`, {
      method: 'DELETE',
    }),

  // ---------------------------------------------------------------------------
  // 8. Revisions & Audit Logs
  // ---------------------------------------------------------------------------
  listAllRevisions: (query: {
    page?: number;
    limit?: number;
    q?: string;
    resourceType?: RevisionResourceType;
    resourceId?: string;
  } = {}) =>
    requestPaginated<AdminContentRevisionDto>(
      `/api/v1/admin/revisions${buildQueryString(query)}`
    ),

  listResourceRevisions: (
    resourceType: RevisionResourceType,
    resourceId: string,
    query: { page?: number; limit?: number } = {}
  ) =>
    requestPaginated<AdminContentRevisionDto>(
      `/api/v1/admin/revisions/${resourceType}/${resourceId}${buildQueryString(query)}`
    ),

  getRevision: (revisionId: string) =>
    requestData<AdminContentRevisionDto>(`/api/v1/admin/revisions/${revisionId}`),

  restoreRevision: (
    revisionId: string,
    body?: { expectedVersion?: number; changeSummary?: string }
  ) =>
    requestData<{ resourceType: RevisionResourceType; resource: unknown }>(
      `/api/v1/admin/revisions/${revisionId}/restore`,
      {
        method: 'POST',
        body: JSON.stringify(body || {}),
      }
    ),

  listAuditLogs: (query: {
    page?: number;
    limit?: number;
    q?: string;
    actorUserId?: string;
    action?: string;
    resourceType?: string;
    resourceId?: string;
    result?: string;
    from?: string;
    to?: string;
    order?: string;
  } = {}) =>
    requestPaginated<AdminAuditLogDto>(`/api/v1/admin/audit-logs${buildQueryString(query)}`),

  // ---------------------------------------------------------------------------
  // 9. Commerce: Coupons & Orders
  // ---------------------------------------------------------------------------
  listCoupons: (query: {
    page?: number;
    limit?: number;
    q?: string;
    isActive?: boolean;
    type?: string;
  } = {}) => requestPaginated<CouponDto>(`/api/v1/admin/coupons${buildQueryString(query)}`),

  getCoupon: (couponId: string) =>
    requestData<CouponDto>(`/api/v1/admin/coupons/${couponId}`),

  createCoupon: (dto: AdminCreateCouponDto) =>
    requestData<CouponDto>('/api/v1/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  updateCoupon: (couponId: string, dto: AdminUpdateCouponDto) =>
    requestData<CouponDto>(`/api/v1/admin/coupons/${couponId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  toggleCoupon: (couponId: string, isActive?: boolean) =>
    requestData<CouponDto>(`/api/v1/admin/coupons/${couponId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify(typeof isActive === 'boolean' ? { isActive } : {}),
    }),

  deleteCoupon: (couponId: string) =>
    requestData<{ deleted: boolean; id: string }>(`/api/v1/admin/coupons/${couponId}`, {
      method: 'DELETE',
    }),

  getOrderStats: () =>
    requestData<AdminSalesStatsDto>('/api/v1/admin/orders/stats'),

  listOrders: async (query: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {}): Promise<AdminOrderListResponseDto> => {
    const res = await rawAdminRequest<{
      items: AdminOrderListItemDto[];
      stats: AdminSalesStatsDto;
    }>(`/api/v1/admin/orders${buildQueryString(query)}`);
    return {
      items: Array.isArray(res.data?.items) ? res.data.items : [],
      stats: res.data?.stats || {
        totalRevenueToman: 0,
        currentMonthRevenueToman: 0,
        paidOrdersCount: 0,
        pendingOrdersCount: 0,
        failedOrdersCount: 0,
        underReviewOrdersCount: 0,
        totalDiscountToman: 0,
        totalCouponDiscountToman: 0,
      },
      pagination: res.meta?.pagination || DEFAULT_PAGINATION,
    };
  },

  getOrderDetail: (orderId: string) =>
    requestData<AdminOrderDetailDto>(`/api/v1/admin/orders/${orderId}`),

  updateOrderStatus: (orderId: string, dto: AdminUpdateOrderStatusRequest) =>
    requestData<AdminOrderDetailDto>(`/api/v1/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  // ---------------------------------------------------------------------------
  // 10. Lesson Exercises & Mentor Code Review Queue
  // ---------------------------------------------------------------------------
  listAllExercises: (query: {
    courseId?: string;
    lessonId?: string;
    difficulty?: string;
    reviewMode?: string;
    isFreePreview?: string;
    isPublished?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {}) =>
    requestPaginated<AdminExerciseDto>(`/api/v1/admin/exercises${buildQueryString(query)}`),

  createStandaloneExercise: (dto: AdminCreateStandaloneExerciseDto) =>
    requestData<AdminExerciseDto>('/api/v1/admin/exercises', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  listLessonExercises: (lessonId: string) =>
    requestData<AdminExerciseDto[]>(`/api/v1/admin/lessons/${lessonId}/exercises`),

  getExercise: (exerciseId: string) =>
    requestData<AdminExerciseDto>(`/api/v1/admin/exercises/${exerciseId}`),

  createExercise: (lessonId: string, dto: AdminCreateExerciseDto) =>
    requestData<AdminExerciseDto>(`/api/v1/admin/lessons/${lessonId}/exercises`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  updateExercise: (exerciseId: string, dto: AdminUpdateExerciseDto) =>
    requestData<AdminExerciseDto>(`/api/v1/admin/exercises/${exerciseId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  reorderLessonExercises: (lessonId: string, dto: AdminReorderExercisesDto) =>
    requestData<AdminExerciseDto[]>(`/api/v1/admin/lessons/${lessonId}/exercises/reorder`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  deleteExercise: (exerciseId: string) =>
    requestData<{ deleted: boolean; exerciseId: string }>(`/api/v1/admin/exercises/${exerciseId}`, {
      method: 'DELETE',
    }),

  getExerciseReviewStats: () =>
    requestData<AdminExerciseReviewStatsDto>('/api/v1/admin/exercise-reviews/stats'),

  listExerciseReviews: (query: {
    status?: string;
    courseId?: string;
    lessonId?: string;
    difficulty?: string;
    q?: string;
    page?: number;
    limit?: number;
    sort?: string;
    order?: string;
  } = {}) =>
    requestPaginated<AdminExerciseReviewQueueItemDto>(
      `/api/v1/admin/exercise-reviews${buildQueryString(query)}`
    ),

  getExerciseReviewDetail: (submissionId: string) =>
    requestData<AdminExerciseReviewDetailDto>(`/api/v1/admin/exercise-reviews/${submissionId}`),

  submitExerciseReview: (submissionId: string, dto: AdminSubmitExerciseReviewDto) =>
    requestData<AdminExerciseReviewDetailDto>(
      `/api/v1/admin/exercise-reviews/${submissionId}/review`,
      {
        method: 'POST',
        body: JSON.stringify(dto),
      }
    ),

  // ---------------------------------------------------------------------------
  // 11. Content Reports Review Queue
  // ---------------------------------------------------------------------------
  getContentReportStats: () =>
    requestData<AdminContentReportStatsDto>('/api/v1/admin/content-reports/stats'),

  listContentReports: (query: {
    status?: string;
    category?: string;
    courseId?: string;
    lessonId?: string;
    q?: string;
    page?: number;
    limit?: number;
  } = {}) =>
    requestPaginated<ContentReportItemDto>(
      `/api/v1/admin/content-reports${buildQueryString(query)}`
    ),

  updateContentReport: (reportId: string, dto: AdminUpdateContentReportDto) =>
    requestData<ContentReportItemDto>(`/api/v1/admin/content-reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),

  deleteContentReport: (reportId: string) =>
    requestData<{ deleted: boolean; id: string }>(`/api/v1/admin/content-reports/${reportId}`, {
      method: 'DELETE',
    }),

  // ---------------------------------------------------------------------------
  // 12. Kavenegar SMS Management
  // ---------------------------------------------------------------------------
  getSmsAccountInfo: () =>
    requestData<SmsAccountInfoDto>('/api/v1/admin/sms/account-info'),

  getSmsConfig: () =>
    requestData<SmsAccountConfigDto>('/api/v1/admin/sms/config'),

  updateSmsConfig: (dto: AdminUpdateSmsConfigDto) =>
    requestData<SmsAccountConfigDto>('/api/v1/admin/sms/config', {
      method: 'PUT',
      body: JSON.stringify(dto),
    }),

  listSmsTemplates: (page = 1) =>
    requestData<SmsTemplateListResponseDto>(`/api/v1/admin/sms/templates${buildQueryString({ page })}`),

  getSmsTemplate: (id: number) =>
    requestData<SmsTemplateItemDto>(`/api/v1/admin/sms/templates/${id}`),

  createSmsTemplate: (dto: AdminCreateSmsTemplateDto) =>
    requestData<SmsTemplateItemDto>('/api/v1/admin/sms/templates', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  updateSmsTemplate: (id: number, dto: AdminUpdateSmsTemplateDto) =>
    requestData<SmsTemplateItemDto>(`/api/v1/admin/sms/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    }),

  cloneSmsTemplate: (dto: AdminCloneSmsTemplateDto) =>
    requestData<SmsTemplateItemDto>('/api/v1/admin/sms/templates/clone', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),

  deleteSmsTemplate: (id: number) =>
    requestData<{ deleted: boolean; id: number }>(`/api/v1/admin/sms/templates/${id}`, {
      method: 'DELETE',
    }),
};
