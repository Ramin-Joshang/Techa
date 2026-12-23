import {
  isSafeNotificationActionUrl,
  type AdminBroadcastListResponseDto,
  type AdminNotificationUserOptionDto,
  type AdminPreviewNotificationCountDto,
  type AdminSendNotificationDto,
  type AdminSendNotificationResponseDto,
  type NotificationDto,
  type NotificationListResponseDto,
  type NotificationTargetType,
  type NotificationType,
  type NotificationUnreadCountDto,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';

export const NOTIFICATIONS_UPDATED_EVENT = 'techa:notifications-updated';

export function dispatchNotificationsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export function getSafeNotificationHref(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || !isSafeNotificationActionUrl(trimmed)) return null;
  return trimmed;
}

export function isExternalHttpsUrl(url: string): boolean {
  return url.startsWith('https://');
}

export const NOTIFICATION_TYPE_META: Record<
  NotificationType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    iconBgClass: string;
    iconTextClass: string;
  }
> = {
  coupon: {
    label: 'کد تخفیف',
    shortLabel: 'تخفیف',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    iconBgClass: 'bg-emerald-100',
    iconTextClass: 'text-emerald-700',
  },
  exercise_review: {
    label: 'بازخورد تمرین',
    shortLabel: 'تمرین',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    iconBgClass: 'bg-sky-100',
    iconTextClass: 'text-sky-700',
  },
  order: {
    label: 'سفارش و پرداخت',
    shortLabel: 'سفارش',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    iconBgClass: 'bg-indigo-100',
    iconTextClass: 'text-indigo-700',
  },
  exam: {
    label: 'آزمون',
    shortLabel: 'آزمون',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    iconBgClass: 'bg-amber-100',
    iconTextClass: 'text-amber-700',
  },
  placement: {
    label: 'تعیین سطح',
    shortLabel: 'تعیین سطح',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    iconBgClass: 'bg-teal-100',
    iconTextClass: 'text-teal-700',
  },
  announcement: {
    label: 'اطلاعیه',
    shortLabel: 'اطلاعیه',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    iconBgClass: 'bg-slate-200/80',
    iconTextClass: 'text-slate-700',
  },
  system: {
    label: 'سیستمی',
    shortLabel: 'سیستم',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    iconBgClass: 'bg-slate-100',
    iconTextClass: 'text-slate-600',
  },
};

export const NOTIFICATION_TARGET_LABELS: Record<NotificationTargetType, string> = {
  all: 'همه کاربران فعال',
  specific_users: 'کاربران انتخاب‌شده',
  course_buyers: 'خریداران یک دوره',
  role: 'کاربران با نقش مشخص',
  placement_level: 'کاربران بر اساس سطح تعیین سطح',
};

export function formatRelativePersianTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'همین الان';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin.toLocaleString('fa-IR')} دقیقه پیش`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour.toLocaleString('fa-IR')} ساعت پیش`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay.toLocaleString('fa-IR')} روز پیش`;
  return date.toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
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

export const notificationsClient = {
  async list(params: {
    page?: number;
    limit?: number;
    unreadOnly?: boolean;
    type?: NotificationType;
  } = {}): Promise<NotificationListResponseDto> {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.unreadOnly) qs.set('unreadOnly', 'true');
    if (params.type) qs.set('type', params.type);
    const suffix = qs.toString();
    return fetchAuthSafe<NotificationListResponseDto>(
      `/api/v1/notifications${suffix ? `?${suffix}` : ''}`,
      { method: 'GET' }
    );
  },

  async getUnreadCount(): Promise<NotificationUnreadCountDto> {
    return fetchAuthSafe<NotificationUnreadCountDto>('/api/v1/notifications/unread-count', {
      method: 'GET',
    });
  },

  async markRead(id: string): Promise<{ notification: NotificationDto; unreadCount: number }> {
    const res = await fetchAuthSafe<{ notification: NotificationDto; unreadCount: number }>(
      `/api/v1/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' }
    );
    dispatchNotificationsUpdated();
    return res;
  },

  async markAllRead(): Promise<{ modifiedCount: number; unreadCount: number }> {
    const res = await fetchAuthSafe<{ modifiedCount: number; unreadCount: number }>(
      '/api/v1/notifications/read-all',
      { method: 'PATCH' }
    );
    dispatchNotificationsUpdated();
    return res;
  },

  async remove(id: string): Promise<{ deleted: true; id: string; unreadCount: number }> {
    const res = await fetchAuthSafe<{ deleted: true; id: string; unreadCount: number }>(
      `/api/v1/notifications/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    dispatchNotificationsUpdated();
    return res;
  },
};

export const adminNotificationsClient = {
  async searchUsers(q: string): Promise<AdminNotificationUserOptionDto[]> {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    const suffix = qs.toString();
    return fetchAuthSafe<AdminNotificationUserOptionDto[]>(
      `/api/v1/admin/notifications/users-search${suffix ? `?${suffix}` : ''}`,
      { method: 'GET' }
    );
  },

  async previewCount(payload: AdminPreviewNotificationCountDto): Promise<{ recipientCount: number }> {
    return fetchAuthSafe<{ recipientCount: number }>(
      '/api/v1/admin/notifications/preview-count',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async send(payload: AdminSendNotificationDto): Promise<AdminSendNotificationResponseDto> {
    return fetchAuthSafe<AdminSendNotificationResponseDto>('/api/v1/admin/notifications/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async listBroadcasts(params: { page?: number; limit?: number } = {}): Promise<AdminBroadcastListResponseDto> {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return fetchAuthSafe<AdminBroadcastListResponseDto>(
      `/api/v1/admin/notifications/broadcasts${suffix ? `?${suffix}` : ''}`,
      { method: 'GET' }
    );
  },

  async deleteBroadcast(
    id: string,
    recall = true
  ): Promise<{ deleted: true; id: string; recalledCount: number }> {
    return fetchAuthSafe<{ deleted: true; id: string; recalledCount: number }>(
      `/api/v1/admin/notifications/broadcasts/${encodeURIComponent(id)}?recall=${recall ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
  },
};
