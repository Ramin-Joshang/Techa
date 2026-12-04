import { cookies } from 'next/headers';
import type {
  ContinueLearningItemDto,
  CourseProgressDto,
  CourseProgressSummaryMapDto,
  LessonUserStateDto,
} from '@techa/shared';
import { assertServerOnly, getApiBaseUrl } from './api-config';

const ACCESS_COOKIE_NAME = 'techa_at';
const REFRESH_COOKIE_NAME = 'techa_rt';
const SERVER_LEARNING_TIMEOUT_MS = 2500;

function getInternalV1BaseUrl(): string {
  const publicBase = getApiBaseUrl();
  return publicBase.replace(/\/public\/?$/, '');
}

async function getServerCookieContext(): Promise<{
  hasAccessCookie: boolean;
  hasRefreshCookie: boolean;
  cookieHeader: string;
}> {
  try {
    const cookieStore = await cookies();
    const accessCookie = cookieStore.get(ACCESS_COOKIE_NAME);
    const refreshCookie = cookieStore.get(REFRESH_COOKIE_NAME);
    const hasAccessCookie = Boolean(accessCookie?.value);
    const hasRefreshCookie = Boolean(refreshCookie?.value);
    if (!hasAccessCookie) {
      return { hasAccessCookie: false, hasRefreshCookie, cookieHeader: '' };
    }
    const serialized = cookieStore
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join('; ');
    return { hasAccessCookie: true, hasRefreshCookie, cookieHeader: serialized };
  } catch {
    // Gracefully handle non-request contexts (static generation / unit tests)
    return { hasAccessCookie: false, hasRefreshCookie: false, cookieHeader: '' };
  }
}

async function fetchAuthedServerJson<T>(
  path: string
): Promise<{
  ok: boolean;
  status: number;
  code?: string;
  definitiveGuest?: boolean;
  data: T | null;
}> {
  assertServerOnly();
  const { hasAccessCookie, hasRefreshCookie, cookieHeader } = await getServerCookieContext();
  if (!hasAccessCookie) {
    return {
      ok: false,
      status: 401,
      code: 'NO_ACCESS_COOKIE',
      definitiveGuest: !hasRefreshCookie,
      data: null,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SERVER_LEARNING_TIMEOUT_MS);

  try {
    const url = `${getInternalV1BaseUrl()}${path}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Cookie: cookieHeader,
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: typeof body?.error?.code === 'string' ? body.error.code : undefined,
        definitiveGuest: res.status === 401 && !hasRefreshCookie,
        data: null,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: (body?.data ?? null) as T | null,
    };
  } catch {
    return { ok: false, status: 0, code: 'SERVER_FETCH_ERROR', data: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * SSR-prefetch authenticated user's enrolled course progress map for /docs catalog.
 * Zero network cost for guests (returns immediately when techa_at cookie is absent).
 */
export async function getServerProgressSummary(): Promise<{
  resolved: boolean;
  authenticated: boolean;
  summary: CourseProgressSummaryMapDto;
}> {
  const { hasAccessCookie, hasRefreshCookie } = await getServerCookieContext();
  if (!hasAccessCookie) {
    return {
      resolved: !hasRefreshCookie,
      authenticated: false,
      summary: {},
    };
  }

  const res = await fetchAuthedServerJson<CourseProgressSummaryMapDto>('/progress/my-summary');
  if (res.ok) {
    return {
      resolved: true,
      authenticated: true,
      summary: res.data || {},
    };
  }
  return {
    resolved: Boolean(res.definitiveGuest),
    authenticated: false,
    summary: {},
  };
}

/**
 * SSR-prefetch authenticated user's continue-learning banner item for /docs.
 */
export async function getServerContinueLearning(limit = 1): Promise<{
  resolved: boolean;
  items: ContinueLearningItemDto[];
}> {
  const { hasAccessCookie, hasRefreshCookie } = await getServerCookieContext();
  if (!hasAccessCookie) {
    return { resolved: !hasRefreshCookie, items: [] };
  }

  const safeLimit = Math.max(1, Math.min(10, Math.trunc(limit)));
  const res = await fetchAuthedServerJson<{ items?: ContinueLearningItemDto[] }>(
    `/progress/continue-learning?limit=${safeLimit}`
  );
  if (res.ok) {
    return {
      resolved: true,
      items: Array.isArray(res.data?.items) ? res.data.items : [],
    };
  }
  return { resolved: Boolean(res.definitiveGuest), items: [] };
}

/**
 * SSR-prefetch authenticated user's progress & enrollment status for /docs/[slug].
 * Returns resolved=true for guests (no session cookies), enrolled users (200),
 * and authenticated non-enrolled users (403 COURSE_NOT_PURCHASED),
 * so the course page renders the exact state on the very first SSR paint without any price-to-enrolled flicker.
 */
export async function getServerCourseProgress(courseId: string): Promise<{
  resolved: boolean;
  progress: CourseProgressDto | null;
}> {
  if (!courseId) return { resolved: true, progress: null };

  const { hasAccessCookie, hasRefreshCookie } = await getServerCookieContext();
  if (!hasAccessCookie) {
    return { resolved: !hasRefreshCookie, progress: null };
  }

  const res = await fetchAuthedServerJson<CourseProgressDto>(
    `/progress/courses/${encodeURIComponent(courseId)}`
  );
  if (res.ok) {
    return { resolved: true, progress: res.data };
  }
  if (res.status === 403 && res.code === 'COURSE_NOT_PURCHASED') {
    return { resolved: true, progress: null };
  }
  return { resolved: Boolean(res.definitiveGuest), progress: null };
}

/**
 * SSR-prefetch authenticated user's combined lesson state (isPurchased, isCompleted, isBookmarked, note, courseProgress)
 * for /docs/[slug]/[lessonSlug] so completion button, sidebar progress, and checkmarks render immediately on SSR.
 */
export async function getServerLessonUserState(lessonId: string): Promise<{
  resolved: boolean;
  userState: LessonUserStateDto | null;
}> {
  if (!lessonId) return { resolved: true, userState: null };

  const { hasAccessCookie, hasRefreshCookie } = await getServerCookieContext();
  if (!hasAccessCookie) {
    return { resolved: !hasRefreshCookie, userState: null };
  }

  const res = await fetchAuthedServerJson<LessonUserStateDto>(
    `/lessons/${encodeURIComponent(lessonId)}/user-state`
  );
  if (res.ok && res.data) {
    return { resolved: true, userState: res.data };
  }
  return { resolved: Boolean(res.definitiveGuest), userState: null };
}
