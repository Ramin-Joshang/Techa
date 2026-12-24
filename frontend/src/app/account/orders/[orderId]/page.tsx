'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../../../components/ui/ToastProvider';
import {
  commerceClient,
  formatRial,
  formatToman,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  submitSepGatewayRedirect,
  type StudentOrderDetailDto,
} from '../../../../lib/commerce-client';
import { formatPersianDate } from '../../../../lib/learning-client';
import { formatPersianCount } from '../../../../lib/format-duration';

export default function AccountOrderInvoicePage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId || '';
  const toast = useToast();

  const [detail, setDetail] = useState<StudentOrderDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await commerceClient.getMyOrderDetail(orderId);
      setDetail(res);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت اطلاعات فاکتور سفارش.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleRetry = async () => {
    if (!orderId || retrying) return;
    setRetrying(true);
    try {
      const result = await commerceClient.retryOrderPayment(orderId);
      if (result.mode === 'free') {
        toast.success('سفارش با موفقیت تکمیل شد.');
        setRetrying(false);
        await loadOrder();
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

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/90 bg-white p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال بارگذاری فاکتور رسمی سفارش...</p>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-rose-600 mx-auto" />
        <h1 className="text-lg font-extrabold text-slate-950">فاکتور مورد نظر یافت نشد</h1>
        <p className="text-sm text-slate-600">{error || 'این سفارش وجود ندارد یا متعلق به حساب شما نیست.'}</p>
        <div className="pt-2">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 text-xs font-bold transition-colors"
          >
            <ArrowRight className="h-4 w-4" />
            <span>بازگشت به فهرست سفارش‌ها</span>
          </Link>
        </div>
      </div>
    );
  }

  const { order, payments, buyer } = detail;
  const statusMeta = getOrderStatusMeta(order.status);
  const canRetry = order.status === 'pending' || order.status === 'failed';

  const renderStatusIcon = () => {
    if (order.status === 'paid') return <CheckCircle2 className="h-4 w-4 shrink-0" />;
    if (order.status === 'pending' || order.status === 'under_review') {
      return <Clock className="h-4 w-4 shrink-0" />;
    }
    if (order.status === 'refunded') return <RotateCcw className="h-4 w-4 shrink-0" />;
    return <XCircle className="h-4 w-4 shrink-0" />;
  };

  return (
    <div className="space-y-5">
      {/* Screen-only Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-600 hover:text-emerald-700 transition-colors"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به سفارش‌ها و فاکتورها</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          {canRetry && (
            <button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-extrabold transition-colors disabled:opacity-60 shadow-sm"
            >
              {retrying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>تلاش مجدد برای پرداخت</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 transition-colors"
          >
            <Printer className="h-4 w-4 text-emerald-700" />
            <span>چاپ / ذخیره PDF فاکتور</span>
          </button>
        </div>
      </div>

      {/* Printable Official Invoice Sheet */}
      <article className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden print:rounded-none print:border-0">
        {/* Invoice Brand Header */}
        <div className="bg-gradient-to-l from-emerald-50/90 via-white to-white border-b border-emerald-200/80 text-slate-900 p-6 sm:p-8 print:bg-white print:text-slate-950 print:border-b-2 print:border-slate-900 print:px-0">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold tracking-wide text-emerald-700 print:text-slate-600">
                آکادمی آموزش برنامه‌نویسی تکا (TECHA)
              </p>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950">صورت‌حساب سفارش آموزشی</h1>
            </div>

            <div className="text-right sm:text-left space-y-1.5 tabular-nums">
              <div className="font-mono text-sm sm:text-base font-black" dir="ltr">
                {order.orderNumber}
              </div>
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
                >
                  {renderStatusIcon()}
                  <span>{statusMeta.label}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Invoice Body */}
        <div className="p-6 sm:p-8 space-y-8 print:px-0">
          {/* Seller & Buyer Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-1.5 text-xs">
              <h2 className="font-extrabold text-slate-900 text-sm mb-2">مشخصات فروشنده</h2>
              <p className="text-slate-700">
                <span className="text-slate-500">نام مجموعه:</span> آکادمی و پلتفرم آموزشی تکا
                (TECHA)
              </p>
              <p className="text-slate-700">
                <span className="text-slate-500">وب‌سایت:</span>{' '}
                <span className="font-mono" dir="ltr">
                  techa.ir
                </span>
              </p>
              <p className="text-slate-700">
                <span className="text-slate-500">پشتیبانی:</span>{' '}
                <span className="font-mono" dir="ltr">
                  021-82800003
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-1.5 text-xs tabular-nums">
              <h2 className="font-extrabold text-slate-900 text-sm mb-2">مشخصات خریدار و سفارش</h2>
              <p className="text-slate-700">
                <span className="text-slate-500">نام دانشجو:</span>{' '}
                <span className="font-bold text-slate-900">{buyer?.fullName || 'دانشجوی تکا'}</span>
              </p>
              {buyer?.phone && (
                <p className="text-slate-700">
                  <span className="text-slate-500">شماره تماس:</span>{' '}
                  <span className="font-mono font-semibold" dir="ltr">
                    {buyer.phone}
                  </span>
                </p>
              )}
              <p className="text-slate-700">
                <span className="text-slate-500">تاریخ ثبت سفارش:</span>{' '}
                {formatPersianDate(order.createdAt, true)}
              </p>
              {order.paidAt && (
                <p className="text-emerald-800 font-semibold">
                  <span className="text-slate-500 font-normal">تاریخ تسویه:</span>{' '}
                  {formatPersianDate(order.paidAt, true)}
                </p>
              )}
            </div>
          </div>

          {/* Itemized Courses Table */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-950">شرح دوره‌های خریداری‌شده</h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200/90">
              <table className="w-full text-right text-xs sm:text-sm border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-bold w-12">ردیف</th>
                    <th className="py-3 px-4 font-bold">عنوان دوره آموزشی</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">مبلغ اصلی</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">مبلغ پرداختی</th>
                    {order.status === 'paid' && (
                      <th className="py-3 px-4 font-bold whitespace-nowrap print:hidden">دسترسی</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items.map((item, idx) => (
                    <tr key={item.courseId} className="bg-white">
                      <td className="py-3.5 px-4 text-slate-500 font-semibold">
                        {formatPersianCount(idx + 1)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">{item.courseTitle}</td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatToman(item.originalPrice)}
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-slate-950 whitespace-nowrap">
                        {formatToman(item.paidPrice)}
                      </td>
                      {order.status === 'paid' && (
                        <td className="py-3.5 px-4 whitespace-nowrap print:hidden">
                          <Link
                            href={`/docs/${item.courseSlug}`}
                            className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 hover:text-emerald-800"
                          >
                            <span>ورود به دوره</span>
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Financial Totals Summary */}
          <div className="flex justify-end">
            <dl className="w-full sm:w-80 rounded-xl border border-slate-200/80 bg-slate-50/60 p-5 space-y-2.5 text-sm tabular-nums">
              <div className="flex items-center justify-between text-slate-600">
                <dt>جمع قیمت اصلی</dt>
                <dd className="font-bold text-slate-900">
                  {formatToman(order.subtotalAmount, { freeLabel: '۰ تومان' })}
                </dd>
              </div>

              {order.courseDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-rose-700">
                  <dt>تخفیف دوره‌ها</dt>
                  <dd className="font-bold">
                    {formatToman(order.courseDiscountAmount, { freeLabel: '' })}−
                  </dd>
                </div>
              )}

              {order.couponDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <dt>
                    کد تخفیف{' '}
                    {order.couponCode && (
                      <span className="font-mono font-bold" dir="ltr">
                        ({order.couponCode})
                      </span>
                    )}
                  </dt>
                  <dd className="font-bold">
                    {formatToman(order.couponDiscountAmount, { freeLabel: '' })}−
                  </dd>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                <dt className="font-extrabold text-slate-950">مبلغ نهایی فاکتور</dt>
                <dd className="text-lg font-black text-emerald-700">
                  {formatToman(order.finalAmount)}
                </dd>
              </div>

              {order.finalAmount > 0 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <dt>معادل بانکی (ریال)</dt>
                  <dd className="font-semibold">{formatRial(order.finalAmount * 10)}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Bank / SEP Payment Attempts Receipt */}
          {payments.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200/80">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
                <CreditCard className="h-4 w-4 text-emerald-700" />
                <h2>اطلاعات تراکنش‌های درگاه بانکی سامان (SEP)</h2>
              </div>

              <div className="space-y-3">
                {payments.map((payment) => {
                  const pMeta = getPaymentStatusMeta(payment.status);
                  return (
                    <div
                      key={payment.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3 text-xs tabular-nums"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">
                          تراکنش درگاه سامان · {formatPersianDate(payment.createdAt, true)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-bold ${pMeta.bgClass} ${pMeta.textClass} ${pMeta.borderClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${pMeta.dotClass}`} />
                          <span>{pMeta.label}</span>
                        </span>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-slate-600">
                        <div>
                          <dt className="text-[11px] text-slate-400">شناسه تراکنش (ResNum)</dt>
                          <dd className="font-mono font-bold text-slate-900 mt-0.5" dir="ltr">
                            {payment.resNum}
                          </dd>
                        </div>

                        {payment.refNum && (
                          <div className="sm:col-span-2">
                            <dt className="text-[11px] text-slate-400">رسید دیجیتال بانکی (RefNum)</dt>
                            <dd
                              className="font-mono font-bold text-slate-900 mt-0.5 break-all"
                              dir="ltr"
                            >
                              {payment.refNum}
                            </dd>
                          </div>
                        )}

                        {payment.traceNo && (
                          <div>
                            <dt className="text-[11px] text-slate-400">شماره پیگیری (TraceNo)</dt>
                            <dd className="font-mono font-bold text-slate-900 mt-0.5" dir="ltr">
                              {payment.traceNo}
                            </dd>
                          </div>
                        )}

                        {payment.rrn && (
                          <div>
                            <dt className="text-[11px] text-slate-400">شماره مرجع (RRN)</dt>
                            <dd className="font-mono font-bold text-slate-900 mt-0.5" dir="ltr">
                              {payment.rrn}
                            </dd>
                          </div>
                        )}

                        {payment.maskedCardPan && (
                          <div>
                            <dt className="text-[11px] text-slate-400">کارت پرداخت‌کننده</dt>
                            <dd className="font-mono font-bold text-slate-900 mt-0.5" dir="ltr">
                              {payment.maskedCardPan}
                            </dd>
                          </div>
                        )}
                      </dl>

                      {payment.gatewayMessage && (
                        <p className="text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                          پیام درگاه: {payment.gatewayMessage}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Printable Footer Stamp */}
          <footer className="pt-4 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>این صورت‌حساب به‌صورت سیستمی توسط پلتفرم آموزشی تکا صادر شده و معتبر است.</span>
            <span className="font-mono" dir="ltr">
              techa.ir
            </span>
          </footer>
        </div>
      </article>
    </div>
  );
}
