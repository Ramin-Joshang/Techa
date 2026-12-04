'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  CalendarRange,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Filter,
  Loader2,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Tag,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react';
import { ORDER_STATUSES } from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import {
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminModal,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import {
  AdminField,
  AdminInput,
  AdminSelect,
  AdminTextarea,
} from '../../../components/admin/ui/AdminFormFields';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient, AdminApiError } from '../../../lib/admin/admin-client';
import {
  formatPersianDateTime,
  formatPersianNumber,
} from '../../../lib/admin/admin-formatters';
import {
  AdminOrderDetailDto,
  AdminOrderListItemDto,
  AdminSalesStatsDto,
  OrderStatus,
  PaginationMeta,
} from '../../../lib/admin/admin-types';
import {
  formatRial,
  formatToman,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from '../../../lib/commerce-client';

const DEFAULT_STATS: AdminSalesStatsDto = {
  totalRevenueToman: 0,
  currentMonthRevenueToman: 0,
  paidOrdersCount: 0,
  pendingOrdersCount: 0,
  failedOrdersCount: 0,
  underReviewOrdersCount: 0,
  totalDiscountToman: 0,
  totalCouponDiscountToman: 0,
};

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  limit: 20,
  totalItems: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

function OrderStatusDot({ status }: { status: OrderStatus | string }) {
  const meta = getOrderStatusMeta(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
      <span>{meta.label}</span>
    </span>
  );
}

function PaymentStatusDot({ status }: { status: string }) {
  const meta = getPaymentStatusMeta(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
      <span>{meta.label}</span>
    </span>
  );
}

function formatEnrollmentStatusLabel(status: string | undefined): {
  label: string;
  dotClass: string;
  textClass: string;
} {
  if (status === 'active') {
    return {
      label: 'دسترسی فعال',
      dotClass: 'bg-emerald-600',
      textClass: 'text-emerald-800',
    };
  }
  if (status === 'revoked') {
    return {
      label: 'دسترسی لغو شده',
      dotClass: 'bg-rose-600',
      textClass: 'text-rose-800',
    };
  }
  return {
    label: 'ثبت‌نام نشده',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
  };
}

function AdminOrdersContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('orders:manage');
  const canViewUsers = hasPermission('users:read');

  // List & KPI state
  const [orders, setOrders] = useState<AdminOrderListItemDto[]>([]);
  const [stats, setStats] = useState<AdminSalesStatsDto>(DEFAULT_STATS);
  const [pagination, setPagination] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter draft & applied state
  const [page, setPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  // Detail & status management modal state
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<AdminOrderDetailDto | null>(null);

  const [nextStatus, setNextStatus] = useState<OrderStatus>('pending');
  const [adminNote, setAdminNote] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listOrders({
        page,
        limit: 20,
        q: appliedSearch || undefined,
        status: statusFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setOrders(res.items);
      setStats(res.stats);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت فهرست سفارش‌ها');
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const loadOrderDetail = useCallback(async (orderId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await adminClient.getOrderDetail(orderId);
      setOrderDetail(data);
      setNextStatus(data.order.status);
      setAdminNote(data.order.adminNote || '');
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'خطا در دریافت جزئیات سفارش');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openOrderModal = (orderId: string) => {
    setSelectedOrderId(orderId);
    setOrderDetail(null);
    void loadOrderDetail(orderId);
  };

  const closeOrderModal = () => {
    if (savingStatus) return;
    setSelectedOrderId(null);
    setOrderDetail(null);
    setDetailError(null);
  };

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchDraft.trim());
  };

  const handleResetFilters = () => {
    setSearchDraft('');
    setAppliedSearch('');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(appliedSearch || statusFilter || dateFrom || dateTo);

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || !canManage) return;

    setSavingStatus(true);
    try {
      const updated = await adminClient.updateOrderStatus(orderDetail.order.id, {
        status: nextStatus,
        adminNote: adminNote.trim() || undefined,
      });
      setOrderDetail(updated);
      setNextStatus(updated.order.status);
      setAdminNote(updated.order.adminNote || '');
      toast.success(
        `وضعیت سفارش ${updated.order.orderNumber} با موفقیت به «${getOrderStatusMeta(updated.order.status).label}» تغییر یافت.`
      );
      void loadOrders();
    } catch (err) {
      const msg =
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'خطا در به‌روزرسانی وضعیت سفارش';
      toast.error(msg);
    } finally {
      setSavingStatus(false);
    }
  };

  const enrollmentByCourseId = useMemo(() => {
    const map = new Map<string, AdminOrderDetailDto['enrollments'][number]>();
    if (orderDetail?.enrollments) {
      for (const enr of orderDetail.enrollments) {
        map.set(enr.courseId, enr);
      }
    }
    return map;
  }, [orderDetail]);

  const statusChangeImpact = useMemo(() => {
    if (!orderDetail) return null;
    if (nextStatus === orderDetail.order.status) return null;
    if (nextStatus === 'paid') {
      return {
        tone: 'emerald' as const,
        text: 'با تغییر وضعیت به «پرداخت‌شده»، دسترسی دانشجو به تمام دوره‌های این سفارش به‌صورت خودکار فعال می‌شود.',
      };
    }
    if (nextStatus === 'cancelled' || nextStatus === 'refunded') {
      return {
        tone: 'amber' as const,
        text: 'با تغییر وضعیت به «لغوشده» یا «بازگشت وجه»، دسترسی ثبت‌نام‌های ایجادشده از این سفارش به‌صورت خودکار لغو (Revoke) می‌شود.',
      };
    }
    return null;
  }, [nextStatus, orderDetail]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="سفارش‌ها و پرداخت‌ها"
        description="مدیریت سفارش‌های فروش دوره، استعلام و لاگ تراکنش‌های درگاه پرداخت سامان (SEP) و همگام‌سازی دسترسی دانشجویان"
        breadcrumbs={[{ label: 'داشبورد', href: '/admin' }, { label: 'سفارش‌ها و پرداخت‌ها' }]}
        actions={
          <>
            {hasPermission('coupons:read') && (
              <Link
                href="/admin/coupons"
                className="inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
              >
                <Tag className="w-4 h-4 text-slate-500" />
                <span>کدهای تخفیف</span>
              </Link>
            )}
            <AdminButton
              variant="outline"
              size="sm"
              onClick={loadOrders}
              isLoading={loading}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              به‌روزرسانی
            </AdminButton>
          </>
        }
      />

      {/* Sales KPI Grid (4 high-signal cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">کل فروش تأییدشده</span>
            <Banknote className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatToman(stats.totalRevenueToman, { freeLabel: '۰ تومان' })}
          </div>
          <div className="mt-2.5 flex items-center gap-2 text-xs text-emerald-700 font-medium tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{formatPersianNumber(stats.paidOrdersCount)} سفارش پرداخت‌شده</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">فروش ماه جاری</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatToman(stats.currentMonthRevenueToman, { freeLabel: '۰ تومان' })}
          </div>
          <div className="mt-2.5 text-xs text-slate-500 tabular-nums">
            معادل{' '}
            <span className="font-medium text-slate-700">
              {formatRial(stats.currentMonthRevenueToman * 10)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">در انتظار و نیاز به بررسی</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatPersianNumber(stats.pendingOrdersCount + stats.underReviewOrdersCount)} سفارش
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
            <span className="text-amber-700 font-medium">
              {formatPersianNumber(stats.pendingOrdersCount)} در انتظار
            </span>
            <span className="text-indigo-700 font-medium">
              {formatPersianNumber(stats.underReviewOrdersCount)} بررسی بانکی
            </span>
            <span className="text-rose-700">
              {formatPersianNumber(stats.failedOrdersCount)} ناموفق
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">مجموع تخفیف‌های داده‌شده</span>
            <Tag className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatToman(stats.totalDiscountToman, { freeLabel: '۰ تومان' })}
          </div>
          <div className="mt-2.5 text-xs text-slate-600 tabular-nums">
            سهم کدهای تخفیف:{' '}
            <span className="font-semibold text-slate-800">
              {formatToman(stats.totalCouponDiscountToman, { freeLabel: '۰ تومان' })}
            </span>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <form
        onSubmit={handleApplySearch}
        className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1">
            <label htmlFor="order-search" className="block text-xs font-semibold text-slate-700">
              جستجو در سفارش‌ها
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <AdminInput
                id="order-search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="شماره سفارش، نام/موبایل، کد تخفیف یا نام دوره..."
                className="pr-9"
              />
            </div>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label htmlFor="order-status-filter" className="block text-xs font-semibold text-slate-700">
              وضعیت سفارش
            </label>
            <AdminSelect
              id="order-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه وضعیت‌ها</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {getOrderStatusMeta(st).label}
                </option>
              ))}
            </AdminSelect>
          </div>

          <div className="md:col-span-2 space-y-1">
            <label htmlFor="order-date-from" className="block text-xs font-semibold text-slate-700">
              از تاریخ
            </label>
            <AdminInput
              id="order-date-from"
              type="date"
              dir="ltr"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label htmlFor="order-date-to" className="block text-xs font-semibold text-slate-700">
              تا تاریخ
            </label>
            <AdminInput
              id="order-date-to"
              type="date"
              dir="ltr"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="md:col-span-1 flex items-center gap-1.5">
            <AdminButton
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              icon={<Filter className="w-4 h-4" />}
              aria-label="اعمال فیلتر"
            >
              فیلتر
            </AdminButton>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarRange className="w-3.5 h-3.5 text-slate-400" />
              <span>فیلترهای فعال روی فهرست اعمال شده است.</span>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>پاک‌سازی فیلترها</span>
            </button>
          </div>
        )}
      </form>

      {/* Orders Table */}
      {error ? (
        <AdminErrorState message={error} onRetry={loadOrders} />
      ) : loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
          <span className="text-sm">در حال دریافت فهرست سفارش‌ها...</span>
        </div>
      ) : orders.length === 0 ? (
        <AdminEmptyState
          title="سفارشی یافت نشد"
          description={
            hasActiveFilters
              ? 'با فیلترهای انتخاب‌شده سفارشی وجود ندارد. فیلترها را تغییر دهید یا پاک کنید.'
              : 'هنوز هیچ سفارشی در پلتفرم ثبت نشده است.'
          }
          icon={<ReceiptText className="w-6 h-6" />}
          action={
            hasActiveFilters ? (
              <AdminButton variant="outline" onClick={handleResetFilters}>
                نمایش همه سفارش‌ها
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">شماره سفارش</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">خریدار</th>
                  <th className="px-4 py-3 font-semibold">دوره‌ها</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">مبلغ نهایی</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">مرجع بانکی (SEP)</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">وضعیت</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">تاریخ ثبت</th>
                  <th className="px-4 py-3 font-semibold text-left whitespace-nowrap">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const firstCourse = order.items[0];
                  const extraCoursesCount = Math.max(0, order.items.length - 1);
                  const latestPayment = order.latestPayment;
                  const totalSaved = order.courseDiscountAmount + order.couponDiscountAmount;

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openOrderModal(order.id)}
                          dir="ltr"
                          className="font-mono text-xs font-semibold text-slate-900 hover:text-emerald-700 transition-colors"
                        >
                          {order.orderNumber}
                        </button>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {order.customer ? (
                          <div className="space-y-0.5">
                            <div className="font-medium text-slate-900">
                              {canViewUsers ? (
                                <Link
                                  href={`/admin/users/${order.customer.id}`}
                                  className="hover:text-emerald-700 hover:underline"
                                >
                                  {order.customer.fullName || 'کاربر بدون نام'}
                                </Link>
                              ) : (
                                order.customer.fullName || 'کاربر بدون نام'
                              )}
                            </div>
                            {order.customer.phone && (
                              <div dir="ltr" className="text-[11px] font-mono text-slate-500 text-right">
                                {order.customer.phone}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">نامشخص</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 max-w-[260px]">
                        {firstCourse ? (
                          <div className="space-y-0.5">
                            <div className="font-medium text-slate-800 truncate" title={firstCourse.courseTitle}>
                              {firstCourse.courseTitle}
                            </div>
                            {extraCoursesCount > 0 && (
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                + {formatPersianNumber(extraCoursesCount)} دوره دیگر
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatToman(order.finalAmount)}
                        </div>
                        {(totalSaved > 0 || order.couponCode) && (
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            {order.couponCode && (
                              <span dir="ltr" className="font-mono text-emerald-700 font-semibold">
                                {order.couponCode}
                              </span>
                            )}
                            {totalSaved > 0 && (
                              <span>
                                ({formatToman(totalSaved, { freeLabel: '۰' })} تخفیف)
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {latestPayment ? (
                          <div className="space-y-0.5">
                            <div dir="ltr" className="font-mono text-[11px] text-slate-800 text-right">
                              {latestPayment.refNum
                                ? `Ref: ${latestPayment.refNum.slice(0, 16)}${latestPayment.refNum.length > 16 ? '…' : ''}`
                                : latestPayment.traceNo
                                  ? `Trace: ${latestPayment.traceNo}`
                                  : `Res: ${latestPayment.resNum.slice(0, 14)}…`}
                            </div>
                            <PaymentStatusDot status={latestPayment.status} />
                          </div>
                        ) : (
                          <span className="text-slate-400">
                            {order.finalAmount === 0 ? 'تسویه رایگان' : 'بدون تراکنش'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <OrderStatusDot status={order.status} />
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 tabular-nums">
                        {formatPersianDateTime(order.createdAt)}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-left">
                        <AdminButton
                          variant="outline"
                          size="sm"
                          onClick={() => openOrderModal(order.id)}
                          icon={<Eye className="w-3.5 h-3.5" />}
                        >
                          جزئیات
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 pb-4">
            <AdminPagination pagination={pagination} onPageChange={(nextPage) => setPage(nextPage)} />
          </div>
        </div>
      )}

      {/* Order Detail & Management Modal */}
      <AdminModal
        open={Boolean(selectedOrderId)}
        onClose={closeOrderModal}
        title={
          orderDetail
            ? `جزئیات سفارش ${orderDetail.order.orderNumber}`
            : 'جزئیات سفارش و تراکنش‌ها'
        }
        description="بررسی اقلام سفارش، وضعیت دسترسی دوره‌ها، لاگ کامل درگاه پرداخت سامان (SEP) و مدیریت وضعیت"
        maxWidthClass="max-w-3xl"
        footer={
          <AdminButton variant="outline" onClick={closeOrderModal} disabled={savingStatus}>
            بستن
          </AdminButton>
        }
      >
        {detailLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
            <span className="text-sm">در حال دریافت اطلاعات کامل سفارش...</span>
          </div>
        ) : detailError || !orderDetail ? (
          <AdminErrorState
            message={detailError || 'اطلاعات سفارش در دسترس نیست.'}
            onRetry={() => selectedOrderId && void loadOrderDetail(selectedOrderId)}
          />
        ) : (
          <div className="space-y-6 text-sm">
            {/* Order & Customer Meta */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">اطلاعات سفارش</span>
                  <OrderStatusDot status={orderDetail.order.status} />
                </div>
                <dl className="grid grid-cols-2 gap-y-2 text-xs">
                  <dt className="text-slate-500">شماره سفارش:</dt>
                  <dd dir="ltr" className="font-mono font-semibold text-slate-900 text-left">
                    {orderDetail.order.orderNumber}
                  </dd>
                  <dt className="text-slate-500">تاریخ ثبت:</dt>
                  <dd className="text-slate-800 text-left tabular-nums">
                    {formatPersianDateTime(orderDetail.order.createdAt)}
                  </dd>
                  {orderDetail.order.paidAt && (
                    <>
                      <dt className="text-slate-500">زمان پرداخت:</dt>
                      <dd className="text-emerald-800 font-medium text-left tabular-nums">
                        {formatPersianDateTime(orderDetail.order.paidAt)}
                      </dd>
                    </>
                  )}
                  {orderDetail.order.cancelledAt && (
                    <>
                      <dt className="text-slate-500">زمان لغو:</dt>
                      <dd className="text-slate-700 text-left tabular-nums">
                        {formatPersianDateTime(orderDetail.order.cancelledAt)}
                      </dd>
                    </>
                  )}
                  {orderDetail.order.refundedAt && (
                    <>
                      <dt className="text-slate-500">زمان بازگشت وجه:</dt>
                      <dd className="text-sky-800 font-medium text-left tabular-nums">
                        {formatPersianDateTime(orderDetail.order.refundedAt)}
                      </dd>
                    </>
                  )}
                </dl>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">خریدار</span>
                  <UserIcon className="w-4 h-4 text-slate-400" />
                </div>
                {orderDetail.customer ? (
                  <dl className="grid grid-cols-2 gap-y-2 text-xs">
                    <dt className="text-slate-500">نام و نام خانوادگی:</dt>
                    <dd className="font-semibold text-slate-900 text-left">
                      {canViewUsers ? (
                        <Link
                          href={`/admin/users/${orderDetail.customer.id}`}
                          className="text-emerald-700 hover:underline"
                        >
                          {orderDetail.customer.fullName || 'کاربر بدون نام'}
                        </Link>
                      ) : (
                        orderDetail.customer.fullName || 'کاربر بدون نام'
                      )}
                    </dd>
                    <dt className="text-slate-500">شماره موبایل:</dt>
                    <dd dir="ltr" className="font-mono text-slate-800 text-left">
                      {orderDetail.customer.phone || '—'}
                    </dd>
                    <dt className="text-slate-500">شناسه کاربر:</dt>
                    <dd dir="ltr" className="font-mono text-[11px] text-slate-500 text-left truncate">
                      {orderDetail.customer.id}
                    </dd>
                  </dl>
                ) : (
                  <p className="text-xs text-slate-500">اطلاعات کاربر در دسترس نیست.</p>
                )}
              </div>
            </div>

            {/* Courses & Enrollment Status */}
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900">
                دوره‌های سفارش و وضعیت دسترسی دانشجو
              </h3>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="px-3.5 py-2.5 font-semibold">عنوان دوره</th>
                      <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">قیمت پایه</th>
                      <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">مبلغ پرداختی</th>
                      <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">وضعیت دسترسی</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orderDetail.order.items.map((item) => {
                      const enrollment = enrollmentByCourseId.get(item.courseId);
                      const enrMeta = formatEnrollmentStatusLabel(enrollment?.status);
                      return (
                        <tr key={item.courseId}>
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-slate-900">{item.courseTitle}</div>
                            <div dir="ltr" className="text-[11px] font-mono text-slate-400 text-right">
                              /docs/{item.courseSlug}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums text-slate-600">
                            {formatToman(item.originalPrice)}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums font-semibold text-slate-900">
                            {formatToman(item.paidPrice)}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${enrMeta.textClass}`}
                            >
                              <span className={`w-2 h-2 rounded-full shrink-0 ${enrMeta.dotClass}`} />
                              <span>{enrMeta.label}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Financial Breakdown */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between text-slate-600">
                  <span>جمع قیمت پایه دوره‌ها</span>
                  <span>{formatToman(orderDetail.order.subtotalAmount, { freeLabel: '۰ تومان' })}</span>
                </div>
                {orderDetail.order.courseDiscountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>تخفیف دوره‌ها</span>
                    <span>
                      - {formatToman(orderDetail.order.courseDiscountAmount, { freeLabel: '۰ تومان' })}
                    </span>
                  </div>
                )}
                {orderDetail.order.couponDiscountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>
                      تخفیف کد{' '}
                      {orderDetail.order.couponCode && (
                        <strong dir="ltr" className="font-mono mx-1">
                          {orderDetail.order.couponCode}
                        </strong>
                      )}
                    </span>
                    <span>
                      - {formatToman(orderDetail.order.couponDiscountAmount, { freeLabel: '۰ تومان' })}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>مبلغ نهایی سفارش</span>
                  <div className="text-left">
                    <div>{formatToman(orderDetail.order.finalAmount)}</div>
                    <div className="text-[11px] font-normal text-slate-500">
                      معادل {formatRial(orderDetail.order.finalAmount * 10)}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* SEP Payment Attempts Log */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-slate-500" />
                  <span>تراکنش‌های درگاه پرداخت سامان (SEP)</span>
                </h3>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {formatPersianNumber(orderDetail.payments.length)} تلاش پرداخت
                </span>
              </div>

              {orderDetail.payments.length === 0 ? (
                <div className="border border-slate-200 rounded-lg p-4 text-xs text-slate-500 bg-slate-50">
                  هیچ تراکنش بانکی برای این سفارش ثبت نشده است
                  {orderDetail.order.finalAmount === 0 ? ' (سفارش رایگان بدون نیاز به درگاه).' : '.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {orderDetail.payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <PaymentStatusDot status={payment.status} />
                          <span className="text-[11px] text-slate-400">·</span>
                          <span className="text-xs font-semibold text-slate-800 tabular-nums">
                            {formatToman(payment.amountToman, { freeLabel: '۰ تومان' })} (
                            {formatRial(payment.amountRial)})
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {formatPersianDateTime(payment.createdAt)}
                        </span>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 shrink-0">شماره خرید (ResNum):</dt>
                          <dd dir="ltr" className="font-mono text-slate-800 truncate">
                            {payment.resNum}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 shrink-0">رسید دیجیتال (RefNum):</dt>
                          <dd dir="ltr" className="font-mono text-slate-800 truncate">
                            {payment.refNum || '—'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 shrink-0">شماره پیگیری (TraceNo):</dt>
                          <dd dir="ltr" className="font-mono text-slate-800">
                            {payment.traceNo || '—'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 shrink-0">شماره مرجع شاپرک (RRN):</dt>
                          <dd dir="ltr" className="font-mono text-slate-800">
                            {payment.rrn || '—'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 shrink-0">شماره کارت ماسک‌شده:</dt>
                          <dd dir="ltr" className="font-mono text-slate-800">
                            {payment.maskedCardPan || '—'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 shrink-0">وضعیت درگاه / کد:</dt>
                          <dd dir="ltr" className="font-mono text-slate-800">
                            {payment.gatewayState || '—'}
                            {payment.gatewayStatusCode ? ` (${payment.gatewayStatusCode})` : ''}
                          </dd>
                        </div>
                        {payment.verifiedAt && (
                          <div className="flex items-center justify-between gap-2">
                            <dt className="text-slate-500 shrink-0">زمان تأیید بانکی:</dt>
                            <dd className="text-emerald-700 font-medium tabular-nums">
                              {formatPersianDateTime(payment.verifiedAt)}
                            </dd>
                          </div>
                        )}
                        {payment.reversedAt && (
                          <div className="flex items-center justify-between gap-2">
                            <dt className="text-slate-500 shrink-0">زمان برگشت خودکار:</dt>
                            <dd className="text-sky-700 font-medium tabular-nums">
                              {formatPersianDateTime(payment.reversedAt)}
                            </dd>
                          </div>
                        )}
                      </dl>

                      {payment.gatewayMessage && (
                        <div className="text-xs bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-slate-700">
                          <span className="font-semibold text-slate-900">پیام درگاه: </span>
                          {payment.gatewayMessage}
                        </div>
                      )}

                      {(payment.rawCallbackPayload ||
                        payment.rawVerifyResponse ||
                        payment.rawReverseResponse) && (
                        <details className="text-xs border-t border-slate-100 pt-2">
                          <summary className="cursor-pointer font-medium text-emerald-700 hover:text-emerald-800 select-none">
                            مشاهده لاگ فنی پاسخ‌های درگاه (Callback / Verify / Reverse)
                          </summary>
                          <div className="mt-2.5 space-y-2">
                            {payment.rawCallbackPayload && (
                              <div>
                                <div className="text-[11px] font-semibold text-slate-600 mb-1">
                                  Callback Payload
                                </div>
                                <pre
                                  dir="ltr"
                                  className="bg-slate-900 text-slate-100 p-3 rounded-lg text-[11px] overflow-x-auto max-h-40"
                                >
                                  {JSON.stringify(payment.rawCallbackPayload, null, 2)}
                                </pre>
                              </div>
                            )}
                            {payment.rawVerifyResponse && (
                              <div>
                                <div className="text-[11px] font-semibold text-slate-600 mb-1">
                                  Verify Response
                                </div>
                                <pre
                                  dir="ltr"
                                  className="bg-slate-900 text-slate-100 p-3 rounded-lg text-[11px] overflow-x-auto max-h-40"
                                >
                                  {JSON.stringify(payment.rawVerifyResponse, null, 2)}
                                </pre>
                              </div>
                            )}
                            {payment.rawReverseResponse && (
                              <div>
                                <div className="text-[11px] font-semibold text-slate-600 mb-1">
                                  Reverse Response
                                </div>
                                <pre
                                  dir="ltr"
                                  className="bg-slate-900 text-slate-100 p-3 rounded-lg text-[11px] overflow-x-auto max-h-40"
                                >
                                  {JSON.stringify(payment.rawReverseResponse, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Manual Order Status Update (RBAC: orders:manage) */}
            {canManage ? (
              <form
                onSubmit={handleUpdateStatus}
                className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-emerald-700" />
                    <span>تغییر وضعیت دستی سفارش و همگام‌سازی دسترسی‌ها</span>
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <AdminField label="وضعیت جدید سفارش" htmlFor="modal-order-status" required>
                    <AdminSelect
                      id="modal-order-status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                      disabled={savingStatus}
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {getOrderStatusMeta(st).label}
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>

                  <div className="text-xs text-slate-600 flex items-end pb-1 leading-relaxed">
                    تغییر وضعیت در گزارش ممیزی (Audit Log) ثبت شده و وضعیت ثبت‌نام دوره‌های این سفارش را
                    به‌صورت خودکار به‌روزرسانی می‌کند.
                  </div>
                </div>

                <AdminField
                  label="یادداشت داخلی مدیریت (اختیاری)"
                  htmlFor="modal-order-note"
                  hint="دلیل تغییر دستی وضعیت، شماره پیگیری بانکی یا توضیحات پشتیبانی (حداکثر ۱۰۰۰ کاراکتر)"
                >
                  <AdminTextarea
                    id="modal-order-note"
                    rows={3}
                    maxLength={1000}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    disabled={savingStatus}
                    placeholder="مثال: تایید دستی پس از تطبیق صورت‌حساب شاپرک با شماره پیگیری..."
                  />
                </AdminField>

                {statusChangeImpact && (
                  <div
                    className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs leading-relaxed ${
                      statusChangeImpact.tone === 'emerald'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    {statusChangeImpact.tone === 'emerald' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    )}
                    <span>{statusChangeImpact.text}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <AdminButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={savingStatus}
                    disabled={
                      nextStatus === orderDetail.order.status &&
                      (adminNote.trim() || '') === (orderDetail.order.adminNote || '')
                    }
                  >
                    ذخیره وضعیت و همگام‌سازی دسترسی
                  </AdminButton>
                </div>
              </form>
            ) : (
              orderDetail.order.adminNote && (
                <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 text-xs space-y-1">
                  <div className="font-semibold text-slate-800">یادداشت مدیریت:</div>
                  <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {orderDetail.order.adminNote}
                  </p>
                </div>
              )
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <AdminGuard requiredPermission="orders:read">
      <AdminOrdersContent />
    </AdminGuard>
  );
}
