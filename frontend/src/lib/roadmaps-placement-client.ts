import {
  type AccountRoadmapOverviewDto,
  type AdminCreatePlacementQuestionDto,
  type AdminCreatePlacementTestDto,
  type AdminCreateRoadmapDto,
  type AdminPlacementAnalyticsDto,
  type AdminPlacementQuestionDto,
  type AdminPlacementTestDto,
  type AdminPlacementTestListQuery,
  type AdminRoadmapDto,
  type AdminRoadmapListQuery,
  type AdminUpdatePlacementQuestionDto,
  type AdminUpdatePlacementTestDto,
  type AdminUpdateRoadmapDto,
  type PlacementAnswerInput,
  type PlacementAttemptResultDto,
  type PlacementGuestLockedResultDto,
  type PublicPlacementTestDetailDto,
  type PublicPlacementTestListItemDto,
  type PublicRoadmapDetailDto,
  type PublicRoadmapListItemDto,
  type RoadmapNodeLevel,
  type RoadmapUserNodeStatus,
  type StartPlacementAttemptResponseDto,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';
const GUEST_TOKEN_PREFIX = 'techa_placement_guest_token:';

// =============================================================================
// 1. UI Metadata & Persian Formatting Helpers
// =============================================================================

export const PLACEMENT_LEVEL_META: Record<
  RoadmapNodeLevel | 'all',
  {
    label: string;
    shortLabel: string;
    description: string;
    accentText: string;
    surfaceClass: string;
  }
> = {
  beginner: {
    label: 'مقدماتی (شروع اصولی)',
    shortLabel: 'مقدماتی',
    description: 'بهترین نقطه شروع برای ساختن پایه‌های مستحکم مهندسی وب بدون سردرگمی.',
    accentText: 'text-emerald-700',
    surfaceClass: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  },
  intermediate: {
    label: 'متوسط (در حال رشد)',
    shortLabel: 'متوسط',
    description: 'با مفاهیم پایه آشنایی دارید و آماده ورود به مباحث عمیق‌تر و معماری پروژه هستید.',
    accentText: 'text-sky-700',
    surfaceClass: 'bg-sky-50 border-sky-200 text-sky-900',
  },
  advanced: {
    label: 'پیشرفته (آماده پروژه‌های صنعتی)',
    shortLabel: 'پیشرفته',
    description: 'تسلط بسیار خوبی بر مباحث اصلی دارید و می‌توانید روی مهارت‌های تخصصی و معماری تمرکز کنید.',
    accentText: 'text-amber-700',
    surfaceClass: 'bg-amber-50 border-amber-200 text-amber-900',
  },
  all: {
    label: 'مقدماتی تا پیشرفته',
    shortLabel: 'جامع',
    description: 'مسیر کامل از صفر تا سطح آمادگی بازار کار.',
    accentText: 'text-emerald-700',
    surfaceClass: 'bg-slate-50 border-slate-200 text-slate-800',
  },
};

export const ROADMAP_NODE_STATUS_META: Record<
  RoadmapUserNodeStatus,
  {
    label: string;
    shortLabel: string;
    ringClass: string;
    cardBorderClass: string;
    textClass: string;
    dotBgClass: string;
  }
> = {
  mastered: {
    label: 'مسلط شده‌اید',
    shortLabel: 'مسلط',
    ringClass: 'ring-emerald-500/30',
    cardBorderClass: 'border-emerald-300 bg-emerald-50/40',
    textClass: 'text-emerald-800',
    dotBgClass: 'bg-emerald-600',
  },
  recommended_start: {
    label: 'نقطه شروع پیشنهادی شما',
    shortLabel: 'شروع پیشنهادی',
    ringClass: 'ring-[#7AE36A]/45',
    cardBorderClass: 'border-[#042A1B] bg-[#042A1B]/[0.03] shadow-md',
    textClass: 'text-[#042A1B]',
    dotBgClass: 'bg-[#042A1B]',
  },
  in_progress: {
    label: 'در حال یادگیری',
    shortLabel: 'در حال یادگیری',
    ringClass: 'ring-sky-500/30',
    cardBorderClass: 'border-sky-300 bg-sky-50/40',
    textClass: 'text-sky-800',
    dotBgClass: 'bg-sky-600',
  },
  upcoming: {
    label: 'گام‌های بعدی مسیر',
    shortLabel: 'پیشِ رو',
    ringClass: 'ring-slate-300/60',
    cardBorderClass: 'border-slate-200 bg-white',
    textClass: 'text-slate-600',
    dotBgClass: 'bg-slate-400',
  },
  coming_soon: {
    label: 'به‌زودی منتشر می‌شود',
    shortLabel: 'به‌زودی',
    ringClass: 'ring-slate-200',
    cardBorderClass: 'border-dashed border-slate-300 bg-slate-50/70',
    textClass: 'text-slate-500',
    dotBgClass: 'bg-slate-300',
  },
};

export function formatPersianInt(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '۰';
  return Math.round(value).toLocaleString('fa-IR');
}

export function formatToman(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 'رایگان';
  return `${Math.round(value).toLocaleString('fa-IR')} تومان`;
}

export function formatCountdownDuration(targetIso: string | null | undefined, nowMs: number): {
  expired: boolean;
  formatted: string;
} {
  if (!targetIso) return { expired: true, formatted: '۰۰:۰۰:۰۰' };
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs) || targetMs <= nowMs) {
    return { expired: true, formatted: '۰۰:۰۰:۰۰' };
  }
  const totalSec = Math.floor((targetMs - nowMs) / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    expired: false,
    formatted: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

// =============================================================================
// 2. Guest Token Storage Helpers (Client-Only, Scoped per Attempt)
// =============================================================================

export function savePlacementGuestToken(attemptId: string, guestToken: string): void {
  if (typeof window === 'undefined' || !attemptId || !guestToken) return;
  const key = `${GUEST_TOKEN_PREFIX}${attemptId}`;
  try {
    window.localStorage.setItem(key, guestToken);
  } catch {
    // Fallback to sessionStorage
  }
  try {
    window.sessionStorage.setItem(key, guestToken);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPlacementGuestToken(attemptId: string): string | null {
  if (typeof window === 'undefined' || !attemptId) return null;
  const key = `${GUEST_TOKEN_PREFIX}${attemptId}`;
  try {
    const val = window.localStorage.getItem(key) || window.sessionStorage.getItem(key);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearPlacementGuestToken(attemptId: string): void {
  if (typeof window === 'undefined' || !attemptId) return;
  const key = `${GUEST_TOKEN_PREFIX}${attemptId}`;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

// =============================================================================
// 3. Low-Level Fetchers (Public/Optional-Auth vs Authenticated)
// =============================================================================

function getCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(^|;\s*)techa_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[2]) : null;
}

async function fetchPublicOrOptionalAuth<T>(
  endpoint: string,
  options: RequestInit = {},
  guestToken?: string | null
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');

  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (guestToken) {
    headers.set('x-placement-guest-token', guestToken);
  }

  // Send CSRF token if user already has one (authenticated mutations); guests proceed without cookie
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    const csrf = getCsrfCookie();
    if (csrf) {
      headers.set('x-csrf-token', csrf);
    }
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const err = new Error(json?.error?.message || `خطای سرور (${res.status})`) as Error & {
      status?: number;
      code?: string;
      details?: unknown;
    };
    err.status = res.status;
    err.code = json?.error?.code;
    err.details = json?.error?.details;
    throw err;
  }

  return json.data as T;
}

let inflightRefresh: Promise<boolean> | null = null;

async function refreshSessionOnce(): Promise<boolean> {
  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        await fetchWithAuth('/api/v1/auth/refresh', { method: 'POST' });
        return true;
      } catch {
        return false;
      } finally {
        inflightRefresh = null;
      }
    })();
  }
  return inflightRefresh;
}

async function fetchAuthSafe<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  try {
    return (await fetchWithAuth(endpoint, options)) as T;
  } catch (err) {
    const status = (err as { status?: number } | undefined)?.status;
    if (status === 401 && typeof window !== 'undefined') {
      const refreshed = await refreshSessionOnce();
      if (refreshed) {
        return (await fetchWithAuth(endpoint, options)) as T;
      }
    }
    throw err;
  }
}

// =============================================================================
// 4. Public & Student Roadmaps + Placement API Client
// =============================================================================

export const roadmapsClient = {
  async listRoadmaps(): Promise<PublicRoadmapListItemDto[]> {
    return fetchPublicOrOptionalAuth<PublicRoadmapListItemDto[]>('/api/v1/roadmaps');
  },

  async getRoadmapBySlug(slug: string): Promise<PublicRoadmapDetailDto> {
    return fetchPublicOrOptionalAuth<PublicRoadmapDetailDto>(
      `/api/v1/roadmaps/${encodeURIComponent(slug)}`
    );
  },

  async getAccountRoadmap(): Promise<AccountRoadmapOverviewDto> {
    return fetchAuthSafe<AccountRoadmapOverviewDto>('/api/v1/account/roadmap', {
      method: 'GET',
    });
  },
};

export const placementClient = {
  async listPlacementTests(): Promise<PublicPlacementTestListItemDto[]> {
    return fetchPublicOrOptionalAuth<PublicPlacementTestListItemDto[]>('/api/v1/placement');
  },

  async getPlacementTestBySlug(slug: string): Promise<PublicPlacementTestDetailDto> {
    return fetchPublicOrOptionalAuth<PublicPlacementTestDetailDto>(
      `/api/v1/placement/${encodeURIComponent(slug)}`
    );
  },

  async startAttempt(
    slug: string,
    payload: { isZeroExperienceFastTrack?: boolean } = {}
  ): Promise<StartPlacementAttemptResponseDto> {
    return fetchPublicOrOptionalAuth<StartPlacementAttemptResponseDto>(
      `/api/v1/placement/${encodeURIComponent(slug)}/start`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async submitAttempt(
    attemptId: string,
    payload: { answers: PlacementAnswerInput[]; guestToken?: string | null }
  ): Promise<PlacementAttemptResultDto | PlacementGuestLockedResultDto> {
    const body: Record<string, unknown> = { answers: payload.answers };
    if (payload.guestToken) {
      body.guestToken = payload.guestToken;
    }
    return fetchPublicOrOptionalAuth<PlacementAttemptResultDto | PlacementGuestLockedResultDto>(
      `/api/v1/placement/attempts/${encodeURIComponent(attemptId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      payload.guestToken
    );
  },

  async claimAttempt(attemptId: string, guestToken: string): Promise<PlacementAttemptResultDto> {
    return fetchAuthSafe<PlacementAttemptResultDto>(
      `/api/v1/placement/attempts/${encodeURIComponent(attemptId)}/claim`,
      {
        method: 'POST',
        body: JSON.stringify({ guestToken }),
      }
    );
  },

  async getAttemptResult(
    attemptId: string,
    guestToken?: string | null
  ): Promise<PlacementAttemptResultDto | PlacementGuestLockedResultDto> {
    return fetchPublicOrOptionalAuth<PlacementAttemptResultDto | PlacementGuestLockedResultDto>(
      `/api/v1/placement/attempts/${encodeURIComponent(attemptId)}`,
      { method: 'GET' },
      guestToken
    );
  },
};

// =============================================================================
// 5. Admin Roadmaps & Placement API Client (Ready for Step 3)
// =============================================================================

export const adminRoadmapsClient = {
  async listRoadmaps(query: Partial<AdminRoadmapListQuery> = {}): Promise<{
    items: AdminRoadmapDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.q) params.set('q', query.q);
    if (query.isPublished !== undefined) params.set('isPublished', String(query.isPublished));
    const qs = params.toString();
    return fetchAuthSafe(`/api/v1/admin/roadmaps${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },

  async getRoadmap(id: string): Promise<AdminRoadmapDto> {
    return fetchAuthSafe(`/api/v1/admin/roadmaps/${encodeURIComponent(id)}`, { method: 'GET' });
  },

  async createRoadmap(payload: AdminCreateRoadmapDto): Promise<AdminRoadmapDto> {
    return fetchAuthSafe('/api/v1/admin/roadmaps', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateRoadmap(id: string, payload: AdminUpdateRoadmapDto): Promise<AdminRoadmapDto> {
    return fetchAuthSafe(`/api/v1/admin/roadmaps/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteRoadmap(id: string): Promise<{ deleted: true; id: string }> {
    return fetchAuthSafe(`/api/v1/admin/roadmaps/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};

export const adminPlacementClient = {
  async listTests(query: Partial<AdminPlacementTestListQuery> = {}): Promise<{
    items: AdminPlacementTestDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.q) params.set('q', query.q);
    if (query.roadmapId) params.set('roadmapId', query.roadmapId);
    if (query.isPublished !== undefined) params.set('isPublished', String(query.isPublished));
    const qs = params.toString();
    return fetchAuthSafe(`/api/v1/admin/placement-tests${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },

  async getTest(testId: string): Promise<AdminPlacementTestDto> {
    return fetchAuthSafe(`/api/v1/admin/placement-tests/${encodeURIComponent(testId)}`, {
      method: 'GET',
    });
  },

  async createTest(payload: AdminCreatePlacementTestDto): Promise<AdminPlacementTestDto> {
    return fetchAuthSafe('/api/v1/admin/placement-tests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateTest(
    testId: string,
    payload: AdminUpdatePlacementTestDto
  ): Promise<AdminPlacementTestDto> {
    return fetchAuthSafe(`/api/v1/admin/placement-tests/${encodeURIComponent(testId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteTest(testId: string): Promise<{ deleted: true; id: string }> {
    return fetchAuthSafe(`/api/v1/admin/placement-tests/${encodeURIComponent(testId)}`, {
      method: 'DELETE',
    });
  },

  async listQuestions(testId: string): Promise<{
    test: AdminPlacementTestDto;
    availableSkills: Array<{ skillKey: string; title: string; phaseTitle: string }>;
    questions: AdminPlacementQuestionDto[];
  }> {
    return fetchAuthSafe(`/api/v1/admin/placement-tests/${encodeURIComponent(testId)}/questions`, {
      method: 'GET',
    });
  },

  async createQuestion(
    testId: string,
    payload: AdminCreatePlacementQuestionDto
  ): Promise<AdminPlacementQuestionDto> {
    return fetchAuthSafe(`/api/v1/admin/placement-tests/${encodeURIComponent(testId)}/questions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateQuestion(
    questionId: string,
    payload: AdminUpdatePlacementQuestionDto
  ): Promise<AdminPlacementQuestionDto> {
    return fetchAuthSafe(`/api/v1/admin/placement-questions/${encodeURIComponent(questionId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteQuestion(questionId: string): Promise<{ deleted: true; id: string }> {
    return fetchAuthSafe(`/api/v1/admin/placement-questions/${encodeURIComponent(questionId)}`, {
      method: 'DELETE',
    });
  },

  async bulkImportQuestions(
    testId: string,
    questions: unknown[]
  ): Promise<{ importedCount: number; questions: AdminPlacementQuestionDto[] }> {
    return fetchAuthSafe(
      `/api/v1/admin/placement-tests/${encodeURIComponent(testId)}/questions/bulk-import`,
      {
        method: 'POST',
        body: JSON.stringify({ questions }),
      }
    );
  },

  async getAnalytics(testId: string): Promise<AdminPlacementAnalyticsDto> {
    return fetchAuthSafe(`/api/v1/admin/placement-tests/${encodeURIComponent(testId)}/analytics`, {
      method: 'GET',
    });
  },
};
