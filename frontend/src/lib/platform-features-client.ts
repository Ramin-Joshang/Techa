import type { CreateContentReportDto, QuickSearchResponseDto } from '@techa/shared';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

export const RECENT_SEARCHES_STORAGE_KEY = 'techa_recent_quick_searches_v1';
const MAX_RECENT_SEARCHES = 5;

export interface HighlightSegment {
  text: string;
  match: boolean;
}

function escapeRegExpClient(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Safely splits text into matched / unmatched segments for React rendering.
 * Never returns HTML strings (zero XSS risk).
 */
export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const safeText = text || '';
  const cleanQuery = (query || '').trim();
  if (!safeText || cleanQuery.length < 2) {
    return [{ text: safeText, match: false }];
  }

  const regex = new RegExp(`(${escapeRegExpClient(cleanQuery)})`, 'gi');
  const parts = safeText.split(regex);
  const lowerQuery = cleanQuery.toLowerCase();

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: part.toLowerCase() === lowerQuery,
    }));
}

export function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  const clean = (term || '').trim().slice(0, 80);
  if (clean.length < 2 || typeof window === 'undefined') {
    return readRecentSearches();
  }
  const existing = readRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...existing].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeRecentSearch(term: string): string[] {
  if (typeof window === 'undefined') return [];
  const next = readRecentSearches().filter((item) => item !== term);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export async function fetchQuickSearch(
  query: string,
  signal?: AbortSignal
): Promise<QuickSearchResponseDto> {
  const trimmed = (query || '').trim().slice(0, 80);
  const qs = trimmed ? `?q=${encodeURIComponent(trimmed)}` : '';
  const response = await fetch(`${API_BASE_URL}/api/v1/search/quick${qs}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error?.message || 'خطا در جستجوی سریع');
  }
  return payload.data as QuickSearchResponseDto;
}

export async function submitContentReport(
  dto: CreateContentReportDto
): Promise<{ id: string; status: 'open'; createdAt: string; message?: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/content-reports`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(dto),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const errMsg =
      payload?.error?.message ||
      (response.status === 429
        ? 'تعداد گزارش‌های شما به سقف مجاز رسید. لطفاً چند دقیقه دیگر تلاش کنید.'
        : 'ثبت گزارش ناموفق بود. لطفاً دوباره تلاش کنید.');
    throw new Error(errMsg);
  }

  return {
    ...(payload.data as { id: string; status: 'open'; createdAt: string }),
    message: payload.message,
  };
}
