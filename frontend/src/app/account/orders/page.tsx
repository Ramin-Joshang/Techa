'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { OrderDto, OrderStatus } from '@techa/shared';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../../components/ui/ToastProvider';
import {
  commerceClient,
  formatToman,
  getOrderStatusMeta,
  submitSepGatewayRedirect,
  type PaginationMeta,
} from '../../../lib/commerce-client';
import { formatPersianDate } from '../../../lib/learning-client';
import { formatPersianCount } from '../../../lib/format-duration';

const STATUS_FILTERS: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: 'همه سفارش‌ها' },
  { value: 'paid', label: 'پرداخت‌شده' },
  { value: 'pending', label: 'در انتظار پرداخت' },
  { value: 'failed', label: 'ناموفق' },
  { value: 'under_review', label: 'در حال بررسی' },
  { value: 'cancelled', label: 'لغوشده' },
  { value: 'refunded', label: 'بازگشت وجه' },
];

function OrderStatusIcon({ status }: { status: OrderStatus }) {
  switch (status) {
    case 'paid':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />;
    case 'pending':
    case 'under_review':
      return <Clock className="h-3.5 w-3.5 shrink-0" />;
    case 'refunded':
      return <RotateCcw className="h-3.5 w-3.5 shrink-0" />;
    case 'failed':
    case 'cancelled':
    default:
      return <XCircle className="h-3.5 w-3.5 shrink-0" />;
  }
}

export default function AccountOrdersPage() {
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState<'' | OrderStatus>('');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async (targetPage: number, status: '' | OrderStatus) => {
    setLoading(true);
    setError(null);
    try {
      const res = await commerceClient.listMyOrders({
        page: targetPage,
        limit: 10,
        status: status || undefined,
      });
      setOrders(res.items);
      setPagination(res.pagination);
    } catch (err: any) {
      setError(err?.message || 'خطا در بارگذاری فهرست سفارش‌ها.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(page, statusFilter);
  }, [page, statusFilter, loadOrders]);

  const handleFilterChange = (nextStatus: '' | OrderStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleRetry = async (orderId: string) => {
    if (retryingOrderId) return;
    setRetryingOrderId(orderId);
    try {
      const result = await commerceClient.retryOrderPayment(orderId);
      if (result.mode === 'free') {
        toast.success('سفارش با موفقیت تکمیل شد و دسترسی دوره‌ها فعال گردید.');
        setRetryingOrderId(null);
        await loadOrders(page, statusFilter);
        return;
      }
      if (result.mode === 'gateway' && result.redirect) {
        toast.info('در حال انتقال به درگاه پرداخت سامان...');
        submitSepGatewayRedirect(result.redirect);
        return;
      }
      toast.error('پاسخ نامعتبر از سرویس پرداخت دریافت شد.');
      setRetryingOrderId(null);
    } catch (err: any) {
      setRetryingOrderId(null);
      toast.error(err?.message || 'خطا در اتصال مجدد به درگاه پرداخت.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">
            سفارش‌ها و فاکتورها
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            تاریخچه پرداخت‌ها، فاکتورهای رسمی قابل چاپ و وضعیت سفارش‌های آموزشی شما
          </p>
        </div>
        {pagination && (
          <span className="text-xs font-bold text-slate-500 tabular-nums">
            مجموع: {formatPersianCount(pagination.totalItems)} سفارش
          </span>
        )}
      </header>

      {/* Status Filter Bar */}
      <div
        role="tablist"
        aria-label="فیلتر وضعیت سفارش‌ها"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {STATUS_FILTERS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleFilterChange(tab.value)}
              className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-colors shrink-0 ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200/90 text-slate-600 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 rounded-2xl border border-slate-200/80 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-3">
          <AlertCircle className="h-8 w-8 text-rose-600 mx-auto" />
          <p className="text-sm font-bold text-slate-900">{error}</p>
          <button
            type="button"
            onClick={() => loadOrders(page, statusFilter)}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition-colors"
          >
            تلاش مجدد
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <ReceiptText className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-slate-950">
              {statusFilter ? 'سفارشی با این وضعیت یافت نشد' : 'هنوز سفارشی ثبت نکرده‌اید'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              پس از ثبت‌نام یا خرید دوره‌های تکا، سوابق و فاکتور رسمی سفارش‌های شما در اینجا نمایش
              داده می‌شود.
            </p>
          </div>
          <div className="pt-1">
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
            >
              <BookOpen className="h-4 w-4" />
              <span>مشاهده دوره‌های آموزشی</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const statusMeta = getOrderStatusMeta(order.status);
            const canRetry = order.status === 'pending' || order.status === 'failed';
            const isRetrying = retryingOrderId === order.id;

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-4 transition-colors hover:border-slate-300"
              >
                {/* Top Meta Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                    <span className="font-mono font-extrabold text-slate-950 text-sm" dir="ltr">
                      {order.orderNumber}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500 font-medium">
                      {formatPersianDate(order.createdAt, true)}
                    </span>
                    {order.couponCode && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-emerald-700 font-semibold">
                          کد تخفیف:{' '}
                          <span className="font-mono font-bold" dir="ltr">
                            {order.couponCode}
                          </span>
                        </span>
                      </>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
                  >
                    <OrderStatusIcon status={order.status} />
                    <span>{statusMeta.label}</span>
                  </span>
                </div>

                {/* Courses & Total */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500">
                      دوره‌های سفارش ({formatPersianCount(order.items.length)} مورد)
                    </p>
                    <ul className="space-y-1">
                      {order.items.map((item) => (
                        <li
                          key={item.courseId}
                          className="text-sm font-bold text-slate-900 flex items-center gap-2"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
                          <Link
                            href={`/docs/${item.courseSlug}`}
                            className="hover:text-emerald-700 transition-colors truncate"
                          >
                            {item.courseTitle}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0 tabular-nums">
                    <div className="text-right sm:text-left">
                      <span className="block text-[11px] text-slate-500 font-medium">
                        مبلغ نهایی
                      </span>
                      <span className="text-base font-black text-slate-950">
                        {formatToman(order.finalAmount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {canRetry && (
                        <button
                          type="button"
                          onClick={() => handleRetry(order.id)}
                          disabled={Boolean(retryingOrderId)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold transition-colors disabled:opacity-60 shadow-sm"
                        >
                          {isRetrying ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          <span>پرداخت مجدد</span>
                        </button>
                      )}

                      <Link
                        href={`/account/orders/${order.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-emerald-300 px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors"
                      >
                        <FileText className="h-3.5 w-3.5 text-emerald-700" />
                        <span>مشاهده فاکتور</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <nav
              aria-label="صفحه‌بندی سفارش‌ها"
              className="flex items-center justify-between pt-2 tabular-nums"
            >
              <button
                type="button"
                disabled={!pagination.hasPreviousPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
                <span>صفحه قبلی</span>
              </button>

              <span className="text-xs font-semibold text-slate-500">
                صفحه {formatPersianCount(pagination.page)} از{' '}
                {formatPersianCount(pagination.totalPages)}
              </span>

              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
              >
                <span>صفحه بعدی</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
