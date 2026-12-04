'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  ShoppingCart,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useCart } from '../../../context/CartContext';
import { useToast } from '../../../components/ui/ToastProvider';
import {
  commerceClient,
  formatToman,
  submitSepGatewayRedirect,
  type StudentOrderDetailDto,
} from '../../../lib/commerce-client';
import { formatPersianDate } from '../../../lib/learning-client';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

type ResultViewState = 'success' | 'canceled' | 'failed' | 'under_review' | 'processing';

function resolveResultState(
  rawStatus: string | null,
  orderStatus?: string | null
): ResultViewState {
  if (orderStatus === 'paid') return 'success';
  if (orderStatus === 'under_review') return 'under_review';
  if (rawStatus === 'success') return 'success';
  if (rawStatus === 'canceled' || rawStatus === 'cancelled') return 'canceled';
  if (rawStatus === 'under_review') return 'under_review';
  if (rawStatus === 'processing') return 'processing';
  return 'failed';
}

function PaymentResultContent() {
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { refreshCart } = useCart();
  const toast = useToast();

  const rawStatus = searchParams.get('status');
  const orderId = searchParams.get('orderId');
  const queryOrderNumber = searchParams.get('orderNumber');
  const queryRefNum = searchParams.get('refNum');
  const queryMessage = searchParams.get('message');
  const isFree = searchParams.get('free') === '1';

  const [detail, setDetail] = useState<StudentOrderDetailDto | null>(null);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const hasValidOrderId = Boolean(orderId && OBJECT_ID_REGEX.test(orderId));

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated || !hasValidOrderId || !orderId) return;

    let cancelled = false;
    setLoadingOrder(true);
    commerceClient
      .getMyOrderDetail(orderId)
      .then((res) => {
        if (!cancelled) {
          setDetail(res);
          if (res.order.status === 'paid' || rawStatus === 'success') {
            refreshCart();
          }
        }
      })
      .catch(() => {
        // Fallback to URL query params gracefully if order fetch fails
      })
      .finally(() => {
        if (!cancelled) setLoadingOrder(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, hasValidOrderId, orderId, rawStatus, refreshCart]);

  const order = detail?.order ?? null;
  const latestPayment = order?.latestPayment ?? detail?.payments?.[0] ?? null;
  const viewState = resolveResultState(rawStatus, order?.status);

  const displayOrderNumber = order?.orderNumber || queryOrderNumber || null;
  const displayRefNum = latestPayment?.refNum || queryRefNum || null;
  const displayTraceNo = latestPayment?.traceNo || null;
  const displayRrn = latestPayment?.rrn || null;
  const displayCard = latestPayment?.maskedCardPan || null;

  const canRetry =
    hasValidOrderId &&
    Boolean(orderId) &&
    isAuthenticated &&
    viewState !== 'success' &&
    viewState !== 'under_review' &&
    (!order || order.status === 'pending' || order.status === 'failed');

  const handleRetryPayment = async () => {
    if (!orderId || retrying) return;
    setRetrying(true);
    try {
      const result = await commerceClient.retryOrderPayment(orderId);
      if (result.mode === 'free') {
        await refreshCart();
        const refreshed = await commerceClient.getMyOrderDetail(orderId).catch(() => null);
        if (refreshed) setDetail(refreshed);
        toast.success('سفارش شما با موفقیت تکمیل شد.');
        setRetrying(false);
        return;
      }
      if (result.mode === 'gateway' && result.redirect) {
        toast.info('در حال انتقال به درگاه پرداخت سامان...');
        submitSepGatewayRedirect(result.redirect);
        return;
      }
      toast.error('امکان اتصال مجدد به درگاه پرداخت وجود ندارد.');
      setRetrying(false);
    } catch (err: any) {
      setRetrying(false);
      toast.error(err?.message || 'خطا در شروع مجدد پرداخت.');
    }
  };

  const stateConfig: Record<
    ResultViewState,
    {
      title: string;
      subtitle: string;
      accentBg: string;
      accentText: string;
      accentBorder: string;
      icon: React.ReactNode;
    }
  > = {
    success: {
      title: isFree
        ? 'ثبت‌نام رایگان با موفقیت انجام شد'
        : 'پرداخت با موفقیت تأیید شد',
      subtitle:
        queryMessage ||
        'دسترسی شما به تمام دوره‌های این سفارش فعال شده است و می‌توانید یادگیری را آغاز کنید.',
      accentBg: 'bg-emerald-50',
      accentText: 'text-emerald-700',
      accentBorder: 'border-emerald-200',
      icon: <CheckCircle2 className="h-9 w-9 text-emerald-600" />,
    },
    canceled: {
      title: 'پرداخت توسط شما لغو شد',
      subtitle:
        queryMessage ||
        'تراکنش در درگاه پرداخت متوقف شد و مبلغی از حساب شما کسر نگردیده است. هر زمان مایل بودید می‌توانید پرداخت را دوباره انجام دهید.',
      accentBg: 'bg-amber-50',
      accentText: 'text-amber-800',
      accentBorder: 'border-amber-200',
      icon: <AlertTriangle className="h-9 w-9 text-amber-600" />,
    },
    under_review: {
      title: 'تراکنش در حال بررسی بانکی است',
      subtitle:
        queryMessage ||
        'نتیجه نهایی تراکنش شما در حال بررسی توسط شبکه بانکی است. در صورت عدم تأیید، مبلغ کسرشده مطابق قوانین بانکی ظرف ۷۲ ساعت به حساب شما بازمی‌گردد.',
      accentBg: 'bg-indigo-50',
      accentText: 'text-indigo-800',
      accentBorder: 'border-indigo-200',
      icon: <Clock className="h-9 w-9 text-indigo-600" />,
    },
    processing: {
      title: 'تراکنش در حال پردازش است',
      subtitle:
        queryMessage ||
        'پاسخ درگاه پرداخت در حال ثبت نهایی است. لطفاً چند لحظه بعد وضعیت سفارش را در حساب کاربری خود بررسی کنید.',
      accentBg: 'bg-sky-50',
      accentText: 'text-sky-800',
      accentBorder: 'border-sky-200',
      icon: <Clock className="h-9 w-9 text-sky-600" />,
    },
    failed: {
      title: 'پرداخت ناموفق بود',
      subtitle:
        queryMessage ||
        'تراکنش بانکی تکمیل یا تأیید نشد. چنانچه مبلغی از حساب شما کسر شده باشد، به‌صورت خودکار توسط بانک به حساب شما بازگردانده خواهد شد.',
      accentBg: 'bg-rose-50',
      accentText: 'text-rose-800',
      accentBorder: 'border-rose-200',
      icon: <XCircle className="h-9 w-9 text-rose-600" />,
    },
  };

  const ui = stateConfig[viewState];

  return (
    <div className="min-h-[70vh] bg-slate-50/70 border-t border-slate-200/80 py-10 lg:py-14 px-4">
      <div className="mx-auto max-w-2xl space-y-6">
        <section className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
          {/* Status Banner */}
          <div className={`p-6 sm:p-8 border-b ${ui.accentBorder} ${ui.accentBg} text-center space-y-3`}>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-xs border border-black/5">
              {ui.icon}
            </div>
            <h1 className={`text-xl sm:text-2xl font-black ${ui.accentText}`}>{ui.title}</h1>
            <p className="text-xs sm:text-sm text-slate-700 leading-7 max-w-xl mx-auto">
              {ui.subtitle}
            </p>
          </div>

          {/* Receipt Summary */}
          <div className="p-6 sm:p-8 space-y-6">
            {loadingOrder ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
                <span>در حال دریافت جزئیات رسمی سفارش از سرور...</span>
              </div>
            ) : (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm tabular-nums">
                {displayOrderNumber && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                    <dt className="text-[11px] font-semibold text-slate-500">شماره سفارش</dt>
                    <dd className="mt-1 font-mono font-extrabold text-slate-950" dir="ltr">
                      {displayOrderNumber}
                    </dd>
                  </div>
                )}

                {order && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                    <dt className="text-[11px] font-semibold text-slate-500">مبلغ سفارش</dt>
                    <dd className="mt-1 font-extrabold text-slate-950">
                      {formatToman(order.finalAmount)}
                    </dd>
                  </div>
                )}

                {displayRefNum && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3 sm:col-span-2">
                    <dt className="text-[11px] font-semibold text-slate-500">
                      شناسه مرجع بانکی (RefNum)
                    </dt>
                    <dd
                      className="mt-1 font-mono text-xs sm:text-sm font-bold text-slate-900 break-all"
                      dir="ltr"
                    >
                      {displayRefNum}
                    </dd>
                  </div>
                )}

                {displayTraceNo && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                    <dt className="text-[11px] font-semibold text-slate-500">شماره پیگیری (TraceNo)</dt>
                    <dd className="mt-1 font-mono font-bold text-slate-900" dir="ltr">
                      {displayTraceNo}
                    </dd>
                  </div>
                )}

                {displayRrn && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                    <dt className="text-[11px] font-semibold text-slate-500">شماره مرجع شاپرک (RRN)</dt>
                    <dd className="mt-1 font-mono font-bold text-slate-900" dir="ltr">
                      {displayRrn}
                    </dd>
                  </div>
                )}

                {displayCard && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                    <dt className="text-[11px] font-semibold text-slate-500">شماره کارت پرداخت‌کننده</dt>
                    <dd className="mt-1 font-mono font-bold text-slate-900" dir="ltr">
                      {displayCard}
                    </dd>
                  </div>
                )}

                {order?.paidAt && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                    <dt className="text-[11px] font-semibold text-slate-500">زمان ثبت پرداخت</dt>
                    <dd className="mt-1 font-bold text-slate-900">
                      {formatPersianDate(order.paidAt, true)}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {/* Purchased Courses Quick Launch (On Success) */}
            {viewState === 'success' && order && order.items.length > 0 && (
              <div className="pt-2 space-y-3">
                <h2 className="text-sm font-extrabold text-slate-950">دوره‌های فعال‌شده شما</h2>
                <div className="space-y-2.5">
                  {order.items.map((item) => (
                    <div
                      key={item.courseId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BookOpen className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {item.courseTitle}
                        </span>
                      </div>
                      <Link
                        href={`/docs/${item.courseSlug}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#042A1B] hover:bg-[#053723] text-white px-3.5 py-1.5 text-xs font-extrabold transition-colors shrink-0"
                      >
                        <span>شروع یادگیری</span>
                        <ArrowLeft className="h-3.5 w-3.5 text-[#7AE36A]" />
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Actions */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center sm:justify-between gap-3">
              {canRetry && (
                <button
                  type="button"
                  onClick={handleRetryPayment}
                  disabled={retrying}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white px-6 py-3 text-sm font-extrabold transition-colors disabled:opacity-60"
                >
                  {retrying ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#7AE36A]" />
                  ) : (
                    <RefreshCw className="h-4 w-4 text-[#7AE36A]" />
                  )}
                  <span>{retrying ? 'در حال انتقال به درگاه...' : 'تلاش مجدد برای پرداخت'}</span>
                </button>
              )}

              {viewState === 'success' && (
                <Link
                  href="/account/courses"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white px-6 py-3 text-sm font-extrabold transition-colors"
                >
                  <BookOpen className="h-4 w-4 text-[#7AE36A]" />
                  <span>مشاهده دوره‌های من</span>
                </Link>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 w-full sm:w-auto">
                {hasValidOrderId && orderId && isAuthenticated && (
                  <Link
                    href={`/account/orders/${orderId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-800 transition-colors"
                  >
                    <FileText className="h-4 w-4 text-emerald-700" />
                    <span>مشاهده و چاپ فاکتور</span>
                  </Link>
                )}

                {viewState !== 'success' && (
                  <Link
                    href="/cart"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 transition-colors"
                  >
                    <ShoppingCart className="h-4 w-4 text-slate-500" />
                    <span>بازگشت به سبد خرید</span>
                  </Link>
                )}

                <Link
                  href="/account/orders"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 transition-colors"
                >
                  <span>همه سفارش‌ها</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[65vh] bg-slate-50/70 flex items-center justify-center px-4">
          <div className="flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
            <p className="text-sm font-medium">در حال بررسی نتیجه پرداخت...</p>
          </div>
        </div>
      }
    >
      <PaymentResultContent />
    </Suspense>
  );
}
