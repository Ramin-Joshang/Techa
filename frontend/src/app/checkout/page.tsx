'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CheckoutPreviewDto } from '@techa/shared';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../components/ui/ToastProvider';
import {
  commerceClient,
  formatToman,
  submitSepGatewayRedirect,
} from '../../lib/commerce-client';
import { formatPersianCount } from '../../lib/format-duration';

export default function CheckoutPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { refreshCart } = useCart();
  const toast = useToast();

  const [preview, setPreview] = useState<CheckoutPreviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [redirectingNotice, setRedirectingNotice] = useState(false);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace('/login?redirect=%2Fcheckout');
    }
  }, [authLoading, isAuthenticated, router]);

  const fetchPreview = useCallback(async (couponCode?: string | null) => {
    setLoadError(null);
    const data = await commerceClient.previewCheckout(couponCode);
    setPreview(data);
    return data;
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    let cancelled = false;
    setLoading(true);
    fetchPreview(null)
      .catch((err: any) => {
        if (!cancelled) {
          setLoadError(err?.message || 'خطا در بارگذاری اطلاعات تسویه حساب.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, fetchPreview]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      toast.info('لطفاً کد تخفیف را وارد کنید.');
      return;
    }

    setApplyingCoupon(true);
    try {
      const nextPreview = await fetchPreview(code);
      if (nextPreview.appliedCoupon) {
        setAppliedCode(nextPreview.appliedCoupon.code);
        setCouponInput(nextPreview.appliedCoupon.code);
        toast.success(`کد تخفیف ${nextPreview.appliedCoupon.code} با موفقیت اعمال شد.`);
      } else if (nextPreview.couponError) {
        setAppliedCode(null);
        toast.error(nextPreview.couponError);
      }
    } catch (err: any) {
      toast.error(err?.message || 'خطا در بررسی کد تخفیف.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setApplyingCoupon(true);
    try {
      await fetchPreview(null);
      setAppliedCode(null);
      setCouponInput('');
      toast.info('کد تخفیف حذف شد.');
    } catch (err: any) {
      toast.error(err?.message || 'خطا در حذف کد تخفیف.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleCheckoutSubmit = async () => {
    if (submitting || redirectingNotice || !preview || preview.items.length === 0) return;

    setSubmitting(true);
    try {
      const result = await commerceClient.createCheckout(appliedCode);

      if (result.mode === 'free') {
        await refreshCart();
        toast.success('ثبت‌نام شما با موفقیت انجام شد.');
        const params = new URLSearchParams({
          status: 'success',
          orderId: result.order.id,
          orderNumber: result.order.orderNumber,
          free: '1',
        });
        router.replace(`/payment/result?${params.toString()}`);
        return;
      }

      if (result.mode === 'gateway' && result.redirect) {
        setRedirectingNotice(true);
        toast.info('در حال انتقال امن به درگاه پرداخت سامان...');
        submitSepGatewayRedirect(result.redirect);
        return;
      }

      toast.error('پاسخ نامعتبر از سرویس پرداخت دریافت شد. لطفاً دوباره تلاش کنید.');
      setSubmitting(false);
    } catch (err: any) {
      setRedirectingNotice(false);
      setSubmitting(false);
      toast.error(err?.message || 'خطا در ایجاد سفارش و اتصال به درگاه پرداخت.');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[65vh] bg-slate-50/70 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
          <p className="text-sm font-medium">در حال محاسبه مبلغ و آماده‌سازی تسویه حساب...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (loadError) {
    return (
      <div className="min-h-[65vh] bg-slate-50/70 border-t border-slate-200/80 py-14 px-4">
        <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-4">
          <AlertCircle className="h-10 w-10 text-rose-600 mx-auto" />
          <h1 className="text-lg font-extrabold text-slate-950">امکان بارگذاری تسویه حساب وجود ندارد</h1>
          <p className="text-sm text-slate-600">{loadError}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              href="/cart"
              className="rounded-xl bg-[#042A1B] text-white px-5 py-2.5 text-sm font-bold"
            >
              بازگشت به سبد خرید
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!preview || preview.items.length === 0) {
    return (
      <div className="min-h-[65vh] bg-slate-50/70 border-t border-slate-200/80 py-14 px-4">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200/90 bg-white p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <ShoppingCart className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-slate-950">
              دوره‌ای برای تسویه حساب در سبد شما وجود ندارد
            </h1>
            <p className="text-sm text-slate-600 leading-7">
              سبد خرید شما خالی است یا تمام دوره‌های انتخابی قبلاً برای حساب شما فعال شده‌اند.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            <Link
              href="/docs"
              className="rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white px-6 py-3 text-sm font-extrabold transition-colors"
            >
              مشاهده دوره‌ها
            </Link>
            <Link
              href="/account/orders"
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-5 py-3 text-sm font-bold transition-colors"
            >
              سفارش‌های من
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[70vh] bg-slate-50/70 border-t border-slate-200/80 py-8 lg:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Back Link + Heading */}
        <div className="space-y-2">
          <Link
            href="/cart"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-700 transition-colors"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>بازگشت به سبد خرید</span>
          </Link>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
              تسویه حساب و پرداخت
            </h1>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {formatPersianCount(preview.itemCount)} دوره انتخابی
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right / Main Column: Items + Coupon + Payment Method */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Order Items Review */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-base font-extrabold text-slate-950">دوره‌های سفارش شما</h2>
                <Link
                  href="/cart"
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800"
                >
                  ویرایش سبد
                </Link>
              </div>

              <ul className="divide-y divide-slate-100">
                {preview.items.map((item) => (
                  <li
                    key={item.courseId}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{item.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        دسترسی دائمی + ثبت پیشرفت یادگیری
                      </p>
                    </div>
                    <div className="text-left shrink-0 tabular-nums">
                      {item.isFree ? (
                        <span className="text-sm font-extrabold text-emerald-700">رایگان</span>
                      ) : (
                        <>
                          <div className="text-sm font-extrabold text-slate-950">
                            {formatToman(item.effectivePrice)}
                          </div>
                          {item.discountPrice !== null && item.discountPercent > 0 && (
                            <div className="text-[11px] text-slate-400 line-through">
                              {formatToman(item.price, { showUnit: false })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* 2. Coupon Code Box */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 text-base font-extrabold text-slate-950">
                <Tag className="h-4 w-4 text-emerald-700" />
                <h2>کد تخفیف</h2>
              </div>

              {preview.appliedCoupon ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm text-emerald-950">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold">کد </span>
                      <span className="font-mono font-black tracking-wide" dir="ltr">
                        {preview.appliedCoupon.code}
                      </span>
                      <span className="font-bold"> اعمال شد</span>
                      <p className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                        مبلغ تخفیف: {formatToman(preview.appliedCoupon.discountAmount)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    disabled={applyingCoupon || submitting}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-rose-700 hover:border-rose-200 transition-colors disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>حذف کد</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="مثال: TECHA20"
                      dir="ltr"
                      maxLength={40}
                      disabled={applyingCoupon || submitting}
                      aria-label="کد تخفیف"
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm font-mono font-bold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-600 focus:outline-none text-left uppercase"
                    />
                    <button
                      type="submit"
                      disabled={applyingCoupon || submitting || !couponInput.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 shrink-0"
                    >
                      {applyingCoupon && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>اعمال کد تخفیف</span>
                    </button>
                  </div>

                  {preview.couponError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 text-xs font-semibold text-rose-700 pt-1"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{preview.couponError}</span>
                    </div>
                  )}
                </form>
              )}
            </section>

            {/* 3. Payment Gateway Card */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 text-base font-extrabold text-slate-950">
                <CreditCard className="h-4 w-4 text-emerald-700" />
                <h2>روش پرداخت</h2>
              </div>

              {preview.isFreeCheckout ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
                  <Sparkles className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs sm:text-sm text-emerald-950">
                    <p className="font-extrabold">ثبت‌نام رایگان بدون نیاز به پرداخت بانکی</p>
                    <p className="text-emerald-800 leading-6">
                      مبلغ نهایی این سفارش صفر تومان است. با کلیک روی دکمه تکمیل ثبت‌نام، دسترسی
                      تمامی دوره‌ها بلافاصله برای حساب شما فعال می‌شود.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-[#042A1B] bg-emerald-50/30 p-4 flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#042A1B] text-[#7AE36A] shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-slate-950">
                        درگاه پرداخت اینترنتی سامان (SEP)
                      </p>
                      <span className="text-[11px] font-bold text-emerald-800">
                        · کلیه کارت‌های عضو شتاب
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-6">
                      پرداخت از طریق شبکه رسمی شاپرک و درگاه پرداخت الکترونیک سامان انجام شده و
                      تأیید تراکنش به‌صورت سروربه‌سرور بررسی می‌شود.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Left / Sticky Invoice Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-slate-200/90 bg-white p-6 space-y-5">
            <h2 className="text-base font-extrabold text-slate-950 pb-3 border-b border-slate-100">
              جزئیات مالی سفارش
            </h2>

            <dl className="space-y-3 text-sm tabular-nums">
              <div className="flex items-center justify-between text-slate-600">
                <dt>جمع قیمت اصلی دوره‌ها</dt>
                <dd className="font-bold text-slate-900">
                  {formatToman(preview.subtotalAmount, { freeLabel: '۰ تومان' })}
                </dd>
              </div>

              {preview.courseDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-rose-700">
                  <dt>تخفیف دوره‌ها</dt>
                  <dd className="font-bold">
                    {formatToman(preview.courseDiscountAmount, { freeLabel: '' })}−
                  </dd>
                </div>
              )}

              {preview.couponDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <dt>
                    تخفیف کد{' '}
                    {preview.appliedCoupon && (
                      <span className="font-mono font-bold" dir="ltr">
                        ({preview.appliedCoupon.code})
                      </span>
                    )}
                  </dt>
                  <dd className="font-bold">
                    {formatToman(preview.couponDiscountAmount, { freeLabel: '' })}−
                  </dd>
                </div>
              )}

              <div className="pt-3.5 border-t border-slate-200/80 flex items-baseline justify-between">
                <dt className="font-extrabold text-slate-950">مبلغ نهایی قابل پرداخت</dt>
                <dd className="text-xl font-black text-[#042A1B]">
                  {formatToman(preview.finalAmount)}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={handleCheckoutSubmit}
              disabled={submitting || redirectingNotice}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3.5 px-5 text-sm font-extrabold transition-colors disabled:opacity-60"
            >
              {submitting || redirectingNotice ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#7AE36A]" />
                  <span>
                    {redirectingNotice
                      ? 'در حال انتقال به درگاه سامان...'
                      : 'در حال ثبت سفارش...'}
                  </span>
                </>
              ) : preview.isFreeCheckout ? (
                <>
                  <Sparkles className="h-4 w-4 text-[#7AE36A]" />
                  <span>ثبت‌نام رایگان و فعال‌سازی فوری</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 text-[#7AE36A]" />
                  <span>پرداخت آنلاین از طریق درگاه سامان</span>
                </>
              )}
            </button>

            <div className="pt-2 border-t border-slate-100 space-y-2 text-[11px] text-slate-500 leading-5">
              <div className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  محاسبه نهایی قیمت و تخفیف ۱۰۰٪ در سرور انجام شده و فاکتور رسمی بلافاصله پس از
                  پرداخت در بخش «سفارش‌ها و فاکتورها» در دسترس خواهد بود.
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
