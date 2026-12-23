'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Megaphone,
  ReceiptText,
  RefreshCw,
  ShoppingCart,
  Tag,
  Target,
  Trash2,
} from 'lucide-react';
import type { NotificationDto, NotificationType } from '@techa/shared';
import {
  NOTIFICATION_TYPE_META,
  formatRelativePersianTime,
  getSafeNotificationHref,
  isExternalHttpsUrl,
  notificationsClient,
} from '../../../lib/notifications-client';
import { useToast } from '../../../components/ui/ToastProvider';
import ConfirmModal from '../../../components/ui/ConfirmModal';

type FilterTab = 'all' | 'unread' | NotificationType;

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'unread', label: 'خوانده‌نشده' },
  { id: 'coupon', label: 'کدهای تخفیف' },
  { id: 'exercise_review', label: 'بازخورد تمرین' },
  { id: 'order', label: 'سفارش‌ها' },
  { id: 'placement', label: 'تعیین سطح' },
  { id: 'announcement', label: 'اطلاعیه‌ها' },
];

function NotificationIcon({ type, className }: { type: NotificationType; className?: string }) {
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

export default function AccountNotificationsClient() {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NotificationDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (targetTab: FilterTab, targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await notificationsClient.list({
          page: targetPage,
          limit: 15,
          unreadOnly: targetTab === 'unread',
          type: targetTab !== 'all' && targetTab !== 'unread' ? targetTab : undefined,
        });
        setItems(res.items || []);
        setUnreadCount(res.unreadCount || 0);
        setTotal(res.pagination?.total || 0);
        setTotalPages(res.pagination?.totalPages || 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'دریافت اعلان‌ها ناموفق بود.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadNotifications(activeTab, page);
  }, [activeTab, page, loadNotifications]);

  const handleTabChange = (tab: FilterTab) => {
    setActiveTab(tab);
    setPage(1);
  };

  const handleMarkRead = async (item: NotificationDto) => {
    if (item.isRead || busyId) return;
    setBusyId(item.id);
    try {
      const res = await notificationsClient.markRead(item.id);
      setItems((prev) =>
        activeTab === 'unread'
          ? prev.filter((row) => row.id !== item.id)
          : prev.map((row) =>
              row.id === item.id
                ? { ...row, isRead: true, readAt: res.notification.readAt }
                : row
            )
      );
      setUnreadCount(res.unreadCount);
    } catch {
      toast.error('ثبت وضعیت خوانده‌شدن ناموفق بود.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await notificationsClient.markAllRead();
      setUnreadCount(res.unreadCount);
      if (activeTab === 'unread') {
        setItems([]);
        setTotal(0);
      } else {
        setItems((prev) => prev.map((row) => ({ ...row, isRead: true })));
      }
      toast.success('همه اعلان‌ها به‌عنوان خوانده‌شده ثبت شدند.');
    } catch {
      toast.error('خطا در علامت‌گذاری اعلان‌ها.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await notificationsClient.remove(deleteTarget.id);
      setItems((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      setUnreadCount(res.unreadCount);
      setTotal((prev) => Math.max(0, prev - 1));
      toast.success('اعلان حذف شد.');
      setDeleteTarget(null);
    } catch {
      toast.error('حذف اعلان ناموفق بود.');
    } finally {
      setDeleting(false);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-950 flex items-center gap-2.5">
            <Bell className="h-6 w-6 text-emerald-700 shrink-0" />
            <span>اعلان‌ها و پیام‌ها</span>
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {unreadCount > 0 ? (
              <>
                <span className="font-bold text-emerald-800 tabular-nums">
                  {unreadCount.toLocaleString('fa-IR')}
                </span>{' '}
                اعلان خوانده‌نشده دارید · مجموعاً{' '}
                <span className="tabular-nums">{total.toLocaleString('fa-IR')}</span> پیام
              </>
            ) : (
              'همه اعلان‌های شما خوانده شده‌اند.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadNotifications(activeTab, page)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#042A1B] px-4 py-2 text-xs font-bold text-white hover:bg-[#063c27] transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5 text-[#7AE36A]" />
              )}
              <span>خواندن همه</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="فیلتر اعلان‌ها"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {FILTER_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[#042A1B] text-white border-[#042A1B]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {tab.label}
              {tab.id === 'unread' && unreadCount > 0 && (
                <span
                  className={`mr-1.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-black tabular-nums ${
                    active ? 'bg-[#7AE36A] text-[#042A1B]' : 'bg-rose-600 text-white'
                  }`}
                >
                  {unreadCount.toLocaleString('fa-IR')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
          <span className="text-sm font-medium">در حال بارگذاری اعلان‌ها...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center">
          <p className="text-sm font-bold text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => loadNotifications(activeTab, page)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            تلاش مجدد
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 px-6 text-center">
          <Bell className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-900">اعلانی در این بخش وجود ندارد</h2>
          <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
            وقتی کد تخفیف خوش‌آمدگویی دریافت کنید، تمرین شما بازبینی شود یا سفارشی ثبت شود، پیام آن اینجا نمایش داده می‌شود.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden divide-y divide-slate-100">
          {items.map((item) => {
            const meta = NOTIFICATION_TYPE_META[item.type] || NOTIFICATION_TYPE_META.system;
            const safeHref = getSafeNotificationHref(item.actionUrl);
            const couponCode = item.metadata?.couponCode || null;
            return (
              <article
                key={item.id}
                className={`p-4 sm:p-5 transition-colors ${
                  item.isRead ? 'bg-white' : 'bg-emerald-50/35'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`h-10 w-10 rounded-xl shrink-0 flex items-center justify-center mt-0.5 ${meta.iconBgClass} ${meta.iconTextClass}`}
                  >
                    <NotificationIcon type={item.type} className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2
                            className={`text-sm sm:text-[15px] leading-snug ${
                              item.isRead
                                ? 'font-bold text-slate-800'
                                : 'font-black text-slate-950'
                            }`}
                          >
                            {item.title}
                          </h2>
                          {!item.isRead && (
                            <span
                              title="خوانده‌نشده"
                              className="h-2 w-2 rounded-full bg-emerald-600 shrink-0"
                            />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {meta.label} · {formatRelativePersianTime(item.createdAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!item.isRead && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleMarkRead(item)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100/70 transition-colors disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>خوانده شد</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label="حذف اعلان"
                          className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2.5 text-sm leading-6 text-slate-700 whitespace-pre-line">
                      {item.message}
                    </p>

                    {(couponCode || safeHref) && (
                      <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                        {couponCode && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopyCoupon(couponCode)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition-colors"
                            >
                              {copiedCode === couponCode ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>کپی کد:</span>
                              <span dir="ltr" className="font-mono">
                                {couponCode}
                              </span>
                            </button>
                            <Link
                              href={`/cart?coupon=${encodeURIComponent(couponCode)}`}
                              onClick={() => handleMarkRead(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#042A1B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#063c27] transition-colors"
                            >
                              <ShoppingCart className="h-3.5 w-3.5 text-[#7AE36A]" />
                              <span>استفاده در سبد خرید</span>
                            </Link>
                          </>
                        )}

                        {safeHref &&
                          (isExternalHttpsUrl(safeHref) ? (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleMarkRead(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors"
                            >
                              <span>{item.actionLabel || 'مشاهده جزئیات'}</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : (
                            <Link
                              href={safeHref}
                              onClick={() => handleMarkRead(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors"
                            >
                              <span>{item.actionLabel || 'مشاهده جزئیات'}</span>
                              <ArrowLeft className="h-3.5 w-3.5" />
                            </Link>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
            <span>صفحه قبل</span>
          </button>

          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            صفحه {page.toLocaleString('fa-IR')} از {totalPages.toLocaleString('fa-IR')}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <span>صفحه بعد</span>
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف اعلان"
        description="آیا از حذف این اعلان از صندوق پیام خود مطمئن هستید؟ این عملیات قابل بازگشت نیست."
        confirmLabel="حذف اعلان"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
