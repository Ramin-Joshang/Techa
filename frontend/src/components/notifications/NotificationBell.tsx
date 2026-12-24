'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Check,
  CheckCheck,
  ClipboardCheck,
  Code2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Megaphone,
  ReceiptText,
  Tag,
  Target,
} from 'lucide-react';
import type { NotificationDto, NotificationType } from '@techa/shared';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  NOTIFICATION_TYPE_META,
  formatRelativePersianTime,
  getSafeNotificationHref,
  isExternalHttpsUrl,
  notificationsClient,
} from '../../lib/notifications-client';
import { useToast } from '../ui/ToastProvider';

function TypeIcon({ type, className }: { type: NotificationType; className?: string }) {
  switch (type) {
    case 'coupon':
      return <Tag className={className} />;
    case 'exercise_review':
      return <Code2 className={className} />;
    case 'order':
      return <ReceiptText className={className} />;
    case 'exam':
      return <ClipboardCheck className={className} />;
    case 'placement':
      return <Target className={className} />;
    case 'announcement':
      return <Megaphone className={className} />;
    case 'system':
    default:
      return <Info className={className} />;
  }
}

export default function NotificationBell({
  variant = 'light',
}: {
  variant?: 'dark' | 'light';
}) {
  const pathname = usePathname();
  const toast = useToast();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await notificationsClient.getUnreadCount();
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Quietly ignore transient network/auth issues for header badge
    }
  }, []);

  const loadLatest = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationsClient.list({ page: 1, limit: 8 });
      setItems(res.items || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      toast.error('دریافت اعلان‌ها ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    refreshUnreadCount();
  }, [pathname, refreshUnreadCount]);

  useEffect(() => {
    const handleUpdated = () => {
      refreshUnreadCount();
      if (open) {
        loadLatest();
      }
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshUnreadCount();
      }
    }, 60_000);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
      window.clearInterval(intervalId);
    };
  }, [open, refreshUnreadCount, loadLatest]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        loadLatest();
      }
      return next;
    });
  };

  const handleMarkRead = async (item: NotificationDto) => {
    if (item.isRead) return;
    try {
      const res = await notificationsClient.markRead(item.id);
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, isRead: true, readAt: res.notification.readAt } : row))
      );
      setUnreadCount(res.unreadCount);
    } catch {
      toast.error('ثبت وضعیت خوانده‌شدن ناموفق بود.');
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await notificationsClient.markAllRead();
      setItems((prev) => prev.map((row) => ({ ...row, isRead: true })));
      setUnreadCount(res.unreadCount);
      toast.success('همه اعلان‌ها خوانده شدند.');
    } catch {
      toast.error('خطا در علامت‌گذاری اعلان‌ها.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success('کد تخفیف کپی شد.');
      window.setTimeout(() => setCopiedCode((curr) => (curr === code ? null : curr)), 2200);
    } catch {
      toast.error('کپی کد تخفیف ناموفق بود.');
    }
  };

  const triggerClass =
    variant === 'dark'
      ? open
        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
        : 'bg-slate-800 border-slate-700 text-slate-200 hover:text-emerald-300 hover:border-emerald-400/40'
      : open
        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-emerald-700';

  const badgeClass =
    variant === 'dark'
      ? 'bg-emerald-500 text-white ring-2 ring-slate-900'
      : 'bg-emerald-600 text-white ring-2 ring-white';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `اعلان‌ها (${unreadCount.toLocaleString('fa-IR')} خوانده‌نشده)`
            : 'اعلان‌ها'
        }
        className={`relative inline-flex items-center justify-center h-9 w-9 rounded-xl border transition-colors shrink-0 ${triggerClass}`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className={`absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums ${badgeClass}`}
          >
            {unreadCount > 9 ? '۹+' : unreadCount.toLocaleString('fa-IR')}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="مرکز اعلان‌ها"
          className="absolute left-0 top-full mt-2 w-[340px] sm:w-[380px] max-w-[92vw] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden z-50"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50/90">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-bold text-slate-950 whitespace-nowrap">اعلان‌ها</span>
              {unreadCount > 0 && (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-md tabular-nums whitespace-nowrap">
                  {unreadCount.toLocaleString('fa-IR')} جدید
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {markingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" />
                )}
                <span>خواندن همه</span>
              </button>
            )}
          </div>

          <div className="max-h-[400px] overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
                <span className="text-xs">در حال دریافت اعلان‌ها...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <Bell className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">اعلانی برای نمایش نیست</p>
                <p className="text-xs text-slate-500 mt-1">
                  بازخورد تمرین‌ها، کدهای تخفیف و اطلاعیه‌های مهم اینجا نمایش داده می‌شوند.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const meta = NOTIFICATION_TYPE_META[item.type] || NOTIFICATION_TYPE_META.system;
                const safeHref = getSafeNotificationHref(item.actionUrl);
                const couponCode = item.metadata?.couponCode || null;
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3.5 transition-colors ${
                      item.isRead ? 'bg-white hover:bg-slate-50/70' : 'bg-emerald-50/35 hover:bg-emerald-50/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-8 w-8 rounded-xl shrink-0 flex items-center justify-center mt-0.5 ${meta.iconBgClass} ${meta.iconTextClass}`}
                      >
                        <TypeIcon type={item.type} className="h-4 w-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs leading-5 ${
                              item.isRead ? 'font-semibold text-slate-800' : 'font-extrabold text-slate-950'
                            }`}
                          >
                            {item.title}
                          </p>
                          {!item.isRead && (
                            <span
                              title="خوانده‌نشده"
                              className="h-2 w-2 rounded-full bg-emerald-600 shrink-0 mt-1.5"
                            />
                          )}
                        </div>

                        <p className="mt-1 text-xs leading-5 text-slate-600 line-clamp-2">
                          {item.message}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">
                            {meta.shortLabel} · {formatRelativePersianTime(item.createdAt)}
                          </span>

                          <div className="flex items-center gap-1.5">
                            {couponCode && (
                              <button
                                type="button"
                                onClick={() => handleCopyCoupon(couponCode)}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
                              >
                                {copiedCode === couponCode ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span dir="ltr" className="font-mono">
                                  {couponCode}
                                </span>
                              </button>
                            )}

                            {safeHref &&
                              (isExternalHttpsUrl(safeHref) ? (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => handleMarkRead(item)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900"
                                >
                                  <span>{item.actionLabel || 'مشاهده'}</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                <Link
                                  href={safeHref}
                                  onClick={() => {
                                    handleMarkRead(item);
                                    setOpen(false);
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900"
                                >
                                  <span>{item.actionLabel || 'مشاهده'}</span>
                                </Link>
                              ))}

                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={() => handleMarkRead(item)}
                                className="text-[11px] font-medium text-slate-400 hover:text-slate-700"
                                title="علامت‌گذاری به‌عنوان خوانده‌شده"
                              >
                                خوانده شد
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70">
            <Link
              href="/account/notifications"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center w-full py-1.5 rounded-xl text-xs font-bold text-emerald-700 hover:bg-emerald-50 transition-colors"
            >
              مشاهده همه اعلان‌ها در پنل کاربری
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
