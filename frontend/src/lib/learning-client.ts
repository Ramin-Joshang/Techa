import type {
  AccountChangePasswordRequest,
  AccountCourseItemDto,
  AccountCoursesQuery,
  AccountOverviewDto,
  AccountProfileDto,
  AccountSessionDto,
  BookmarkItemDto,
  BookmarksQuery,
  ContinueLearningItemDto,
  CourseProgressDto,
  CourseProgressSummaryMapDto,
  LessonNoteDto,
  LessonUserStateDto,
  NotesQuery,
  UpdateProfileRequest,
  UpsertLessonNoteRequest,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export function isCourseNotPurchasedError(err: unknown): boolean {
  const apiErr = err as ApiError | undefined;
  return apiErr?.status === 403 && apiErr?.code === 'COURSE_NOT_PURCHASED';
}

export function isUnauthorizedError(err: unknown): boolean {
  const apiErr = err as ApiError | undefined;
  return apiErr?.status === 401;
}

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

export interface AvatarUploadResult {
  avatarUrl: string;
  profile: AccountProfileDto;
}

export interface ChangePasswordResult {
  revokedOtherSessionsCount: number;
  passwordChangedAt: string;
  message?: string;
}

export interface RevokeSessionResult {
  sessionId: string;
  revokedCurrentSession: boolean;
}

export interface RevokeOtherSessionsResult {
  revokedCount: number;
  message?: string;
}

export interface ToggleLessonProgressResult {
  lessonId: string;
  courseId: string;
  isCompleted: boolean;
  courseProgress: CourseProgressDto;
  progress?: CourseProgressDto;
}

export interface ToggleBookmarkResult {
  lessonId: string;
  bookmarked: boolean;
  bookmark: BookmarkItemDto | null;
}

export interface UpsertNoteResult {
  deleted: boolean;
  note: LessonNoteDto | null;
}

// ---------------------------------------------------------------------------
// Student Account API Client (/api/v1/account/*)
// Note: fetchWithAuth already unwraps `response.json().data`!
// ---------------------------------------------------------------------------

export const accountClient = {
  async getOverview(): Promise<AccountOverviewDto> {
    return (await fetchWithAuth('/api/v1/account/overview', {
      method: 'GET',
    })) as AccountOverviewDto;
  },

  async getMyCourses(query?: Partial<AccountCoursesQuery>): Promise<{
    items: AccountCourseItemDto[];
    total: number;
  }> {
    const qs = buildQueryString({
      status: query?.status,
      q: query?.q,
    });
    return (await fetchWithAuth(`/api/v1/account/courses${qs}`, {
      method: 'GET',
    })) as { items: AccountCourseItemDto[]; total: number };
  },

  async getProfile(): Promise<AccountProfileDto> {
    const data = await fetchWithAuth('/api/v1/account/profile', { method: 'GET' });
    return (data?.profile ?? data) as AccountProfileDto;
  },

  async updateProfile(payload: UpdateProfileRequest): Promise<AccountProfileDto> {
    const data = await fetchWithAuth('/api/v1/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return (data?.profile ?? data) as AccountProfileDto;
  },

  async uploadAvatar(file: File): Promise<AvatarUploadResult> {
    const formData = new FormData();
    formData.append('avatar', file);
    return (await fetchWithAuth('/api/v1/account/avatar', {
      method: 'POST',
      body: formData,
    })) as AvatarUploadResult;
  },

  async changePassword(payload: AccountChangePasswordRequest): Promise<ChangePasswordResult> {
    const data = (await fetchWithAuth('/api/v1/account/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as ChangePasswordResult;
    return {
      ...data,
      message:
        data.revokedOtherSessionsCount > 0
          ? `رمز عبور با موفقیت تغییر یافت و ${data.revokedOtherSessionsCount.toLocaleString('fa-IR')} نشست دیگر در سایر دستگاه‌ها خارج شدند.`
          : 'رمز عبور با موفقیت تغییر یافت.',
    };
  },

  async listSessions(): Promise<{ sessions: AccountSessionDto[]; total: number }> {
    return (await fetchWithAuth('/api/v1/account/sessions', {
      method: 'GET',
    })) as { sessions: AccountSessionDto[]; total: number };
  },

  async revokeSession(sessionId: string): Promise<RevokeSessionResult> {
    return (await fetchWithAuth(
      `/api/v1/account/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' }
    )) as RevokeSessionResult;
  },

  async revokeOtherSessions(): Promise<RevokeOtherSessionsResult> {
    const data = (await fetchWithAuth('/api/v1/account/sessions', {
      method: 'DELETE',
    })) as RevokeOtherSessionsResult;
    return {
      ...data,
      message:
        data.revokedCount > 0
          ? `${data.revokedCount.toLocaleString('fa-IR')} نشست فعال در سایر دستگاه‌ها خارج شدند.`
          : 'نشست فعال دیگری برای خروج وجود نداشت.',
    };
  },
};

// ---------------------------------------------------------------------------
// Learning API Client (Progress, Bookmarks, Personal Notes, Lesson User State)
// ---------------------------------------------------------------------------

export const learningClient = {
  // Progress (Enrolled/Purchased Users ONLY — returns 403 COURSE_NOT_PURCHASED otherwise)
  async getMyProgressSummary(): Promise<CourseProgressSummaryMapDto> {
    const data = await fetchWithAuth('/api/v1/progress/my-summary', { method: 'GET' });
    return (data || {}) as CourseProgressSummaryMapDto;
  },

  async getContinueLearning(limit = 5): Promise<ContinueLearningItemDto[]> {
    const qs = buildQueryString({ limit });
    const data = await fetchWithAuth(`/api/v1/progress/continue-learning${qs}`, {
      method: 'GET',
    });
    return (data?.items || []) as ContinueLearningItemDto[];
  },

  async getCourseProgress(courseId: string): Promise<CourseProgressDto> {
    return (await fetchWithAuth(
      `/api/v1/progress/courses/${encodeURIComponent(courseId)}`,
      { method: 'GET' }
    )) as CourseProgressDto;
  },

  async toggleLessonProgress(
    lessonId: string,
    completed?: boolean
  ): Promise<ToggleLessonProgressResult> {
    const payload = typeof completed === 'boolean' ? { completed } : {};
    return (await fetchWithAuth(
      `/api/v1/progress/lessons/${encodeURIComponent(lessonId)}/toggle`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )) as ToggleLessonProgressResult;
  },

  async recordLessonVisit(lessonId: string): Promise<CourseProgressDto> {
    return (await fetchWithAuth(
      `/api/v1/progress/lessons/${encodeURIComponent(lessonId)}/visit`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    )) as CourseProgressDto;
  },

  // Combined Lesson User State (works for ALL authenticated users, sets isPurchased flag)
  async getLessonUserState(lessonId: string): Promise<LessonUserStateDto> {
    return (await fetchWithAuth(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/user-state`,
      { method: 'GET' }
    )) as LessonUserStateDto;
  },

  // Bookmarks (FREE for ALL authenticated users)
  async listBookmarks(query?: Partial<BookmarksQuery>): Promise<{
    items: BookmarkItemDto[];
    total: number;
  }> {
    const qs = buildQueryString({
      courseId: query?.courseId,
      q: query?.q,
    });
    return (await fetchWithAuth(`/api/v1/bookmarks${qs}`, { method: 'GET' })) as {
      items: BookmarkItemDto[];
      total: number;
    };
  },

  async toggleBookmark(lessonId: string): Promise<ToggleBookmarkResult> {
    return (await fetchWithAuth(
      `/api/v1/bookmarks/lessons/${encodeURIComponent(lessonId)}/toggle`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    )) as ToggleBookmarkResult;
  },

  // Personal Notes (FREE for ALL authenticated users)
  async listNotes(query?: Partial<NotesQuery>): Promise<{
    items: LessonNoteDto[];
    total: number;
  }> {
    const qs = buildQueryString({
      courseId: query?.courseId,
      q: query?.q,
    });
    return (await fetchWithAuth(`/api/v1/notes${qs}`, { method: 'GET' })) as {
      items: LessonNoteDto[];
      total: number;
    };
  },

  async getLessonNote(lessonId: string): Promise<LessonNoteDto | null> {
    const data = await fetchWithAuth(
      `/api/v1/notes/lessons/${encodeURIComponent(lessonId)}`,
      { method: 'GET' }
    );
    return (data?.note ?? null) as LessonNoteDto | null;
  },

  async upsertLessonNote(
    lessonId: string,
    payload: UpsertLessonNoteRequest
  ): Promise<UpsertNoteResult> {
    return (await fetchWithAuth(
      `/api/v1/notes/lessons/${encodeURIComponent(lessonId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    )) as UpsertNoteResult;
  },

  async deleteLessonNote(lessonId: string): Promise<{ deleted: boolean }> {
    return (await fetchWithAuth(
      `/api/v1/notes/lessons/${encodeURIComponent(lessonId)}`,
      { method: 'DELETE' }
    )) as { deleted: boolean };
  },

  async deleteNoteById(noteId: string): Promise<{ deleted: boolean }> {
    return (await fetchWithAuth(`/api/v1/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
    })) as { deleted: boolean };
  },
};

export function formatPersianDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    }).format(date);
  } catch {
    return '—';
  }
}

export function formatPersianRelative(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const date = new Date(iso);
    const diffMs = Date.now() - date.getTime();
    if (Number.isNaN(diffMs)) return '—';
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'لحظاتی پیش';
    if (mins < 60) return `${mins} دقیقه پیش`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} ساعت پیش`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} روز پیش`;
    return formatPersianDate(iso);
  } catch {
    return '—';
  }
}
