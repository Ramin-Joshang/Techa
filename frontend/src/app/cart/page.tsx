'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Loader2,
  LogIn,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../components/ui/ToastProvider';
import CourseCoverMedia from '../../components/docs/CourseCoverMedia';
import SepGatewayBadge from '../../components/commerce/SepGatewayBadge';
import { formatToman } from '../../lib/commerce-client';
import { formatPersianCount } from '../../lib/format-duration';

const LEVEL_LABELS: Record<string, string> = {
  beginner: 'مقدماتی',
  intermediate: 'متوسط',
  advanced: 'پیشرفته',
  all_levels: 'همه سطوح',
};

export default function CartPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { cart, isLoading, pendingCourseId, refreshCart, removeCourse, clearCart } = useCart();
  const toast = useToast();

  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [pendingCoupon, setPendingCoupon] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = new URLSearchParams(window.location.search).get('coupon');
    if (raw && raw.trim()) {
      setPendingCoupon(raw.trim().toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      refreshCart();
    }
  }, [authLoading, isAuthenticated, refreshCart]);

  const handleRemove = async (courseId: string, title: string) => {
    try {
      await removeCourse(courseId);
      toast.info(`دوره «${title}» از سبد خرید حذف شد.`);
    } catch (err: any) {
      toast.error(err?.message || 'خطا در حذف دوره از سبد خرید.');
    }
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await clearCart();
      setClearModalOpen(false);
      toast.info('سبد خرید شما خالی شد.');
    } catch (err: any) {
      toast.error(err?.message || 'خطا در خالی کردن سبد خرید.');
    } finally {
      setClearing(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-[65vh] bg-slate-50/70 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
          <p className="text-sm font-medium">در حال بررسی سبد خرید...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-[65vh] bg-slate-50/70 border-t border-slate-200/80 py-14 px-4">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200/90 bg-white p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-600">
            <ShoppingCart className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black text-slate-950">سبد خرید شما</h1>
            <p className="text-sm text-slate-600 leading-7">
              برای مشاهده و تکمیل سبد خرید، ابتدا وارد حساب کاربری خود در تکا شوید تا دوره‌های انتخابی
              شما به‌صورت امن ذخیره شوند.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href={
                pendingCoupon
                  ? `/login?redirect=${encodeURIComponent(`/cart?coupon=${pendingCoupon}`)}`
                  : '/login?redirect=%2Fcart'
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 text-sm font-extrabold transition-colors shadow-sm"
            >
              <LogIn className="h-4 w-4" />
              <span>ورود به حساب کاربری</span>
            </Link>
            <Link
              href="/docs"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-5 py-3 text-sm font-bold transition-colors"
            >
              <span>مشاهده دوره‌ها</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const items = cart?.items || [];
  const hasEnrolledItems = items.some((item) => item.alreadyEnrolled);
  const purchasableItems = items.filter((item) => !item.alreadyEnrolled);

  return (
    <div className="min-h-[70vh] bg-slate-50/70 border-t border-slate-200/80 py-8 lg:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
              سبد خرید
            </h1>
            <p className="text-sm text-slate-600 tabular-nums">
              {items.length > 0
                ? `${formatPersianCount(items.length)} دوره در سبد خرید شما انتخاب شده است.`
                : 'دوره‌های آموزشی انتخابی خود را پیش از تسویه حساب مرور کنید.'}
            </p>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setClearModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 px-3.5 py-2 text-xs font-bold text-slate-600 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>خالی کردن سبد</span>
            </button>
          )}
        </div>

        {/* Loading Skeleton */}
        {isLoading && !cart ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-32 rounded-2xl border border-slate-200/80 bg-white animate-pulse"
                />
              ))}
            </div>
            <div className="lg:col-span-4 h-64 rounded-2xl border border-slate-200/80 bg-white animate-pulse" />
          </div>
        ) : items.length === 0 ? (
          /* Empty Cart State */
          <div className="rounded-2xl border border-slate-200/90 bg-white p-10 sm:p-14 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <ShoppingCart className="h-8 w-8" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-extrabold text-slate-950">سبد خرید شما خالی است</h2>
              <p className="text-sm text-slate-600 leading-7">
                {pendingCoupon
                  ? `کد تخفیف ${pendingCoupon} آماده استفاده است. یک دوره به سبد خرید اضافه کنید تا در مرحله تسویه حساب به‌صورت خودکار اعمال شود.`
                  : 'هنوز دوره‌ای به سبد خرید اضافه نکرده‌اید. می‌توانید فهرست دوره‌های تخصصی تکا را بررسی کرده و مسیر یادگیری خود را آغاز کنید.'}
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 text-sm font-extrabold transition-colors shadow-sm"
              >
                <BookOpen className="h-4 w-4" />
                <span>مشاهده فهرست دوره‌ها</span>
              </Link>
            </div>
          </div>
        ) : (
          /* Cart Content */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Cart Items Column */}
            <div className="lg:col-span-8 space-y-4">
              {hasEnrolledItems && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-900">
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-6">
                    برخی دوره‌های موجود در سبد خرید قبلاً توسط شما خریداری شده‌اند و در محاسبه
                    تسویه حساب لحاظ نمی‌شوند. می‌توانید آن‌ها را از سبد حذف کنید.
                  </p>
                </div>
              )}

              {items.map((item) => {
                const isRemoving = pendingCourseId === item.courseId;
                const levelLabel = LEVEL_LABELS[item.level] || item.level;

                return (
                  <article
                    key={item.courseId}
                    className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 items-stretch sm:items-center justify-between transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                      <Link
                        href={`/docs/${item.slug}`}
                        className="w-24 h-20 sm:w-32 sm:h-24 rounded-xl overflow-hidden border border-slate-100 shrink-0 block"
                      >
                        <CourseCoverMedia
                          title={item.title}
                          slug={item.slug}
                          coverStorageKey={item.coverStorageKey ?? null}
                          className="h-full w-full"
                        />
                      </Link>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-emerald-800">سطح {levelLabel}</span>
                          {item.alreadyEnrolled && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>قبلاً ثبت‌نام شده‌اید</span>
                              </span>
                            </>
                          )}
                        </div>

                        <Link
                          href={`/docs/${item.slug}`}
                          className="block text-base font-extrabold text-slate-950 hover:text-emerald-700 transition-colors line-clamp-2"
                        >
                          {item.title}
                        </Link>

                        {item.summary && (
                          <p className="text-xs text-slate-500 line-clamp-1">{item.summary}</p>
                        )}
                      </div>
                    </div>

                    {/* Price + Remove Controls */}
                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                      <div className="text-right sm:text-left tabular-nums">
                        {item.isFree ? (
                          <span className="text-base font-black text-emerald-700">رایگان</span>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-base font-black text-slate-950">
                              {formatToman(item.effectivePrice)}
                            </div>
                            {item.discountPrice !== null && item.discountPercent > 0 && (
                              <div className="flex items-center gap-1.5 justify-start sm:justify-end text-xs">
                                <span className="text-slate-400 line-through">
                                  {formatToman(item.price, { showUnit: false })}
                                </span>
                                <span className="font-extrabold text-rose-600">
                                  {formatPersianCount(item.discountPercent)}٪−
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemove(item.courseId, item.title)}
                        disabled={isRemoving}
                        aria-label={`حذف ${item.title} از سبد خرید`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors disabled:opacity-50"
                      >
                        {isRemoving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>حذف</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Sticky Order Summary Sidebar */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border border-slate-200/90 bg-white p-6 space-y-5">
              <h2 className="text-base font-extrabold text-slate-950 pb-3 border-b border-slate-100">
                خلاصه سبد خرید
              </h2>

              <dl className="space-y-3 text-sm tabular-nums">
                <div className="flex items-center justify-between text-slate-600">
                  <dt>تعداد دوره‌ها</dt>
                  <dd className="font-bold text-slate-900">
                    {formatPersianCount(items.length)} دوره
                  </dd>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <dt>جمع قیمت اصلی</dt>
                  <dd className="font-bold text-slate-900">
                    {formatToman(cart?.subtotalAmount ?? 0, { freeLabel: '۰ تومان' })}
                  </dd>
                </div>

                {(cart?.courseDiscountAmount ?? 0) > 0 && (
                  <div className="flex items-center justify-between text-rose-700">
                    <dt>تخفیف دوره‌ها</dt>
                    <dd className="font-bold">
                      {formatToman(cart?.courseDiscountAmount ?? 0, { freeLabel: '' })}−
                    </dd>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200/80 flex items-baseline justify-between">
                  <dt className="font-extrabold text-slate-950">مبلغ قابل پرداخت</dt>
                  <dd className="text-lg font-black text-emerald-700">
                    {formatToman(cart?.payableAmount ?? 0)}
                  </dd>
                </div>
              </dl>

              {pendingCoupon ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 flex items-start gap-2 text-xs text-emerald-900">
                  <Tag className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  <p className="leading-5">
                    کد تخفیف{' '}
                    <code dir="ltr" className="font-mono font-black text-emerald-950">
                      {pendingCoupon}
                    </code>{' '}
                    در مرحله تسویه حساب به‌صورت خودکار اعمال می‌شود.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 leading-6">
                  کد تخفیف را می‌توانید در مرحله بعد (تسویه حساب) وارد و اعمال کنید.
                </p>
              )}

              {purchasableItems.length > 0 ? (
                <Link
                  href={
                    pendingCoupon
                      ? `/checkout?coupon=${encodeURIComponent(pendingCoupon)}`
                      : '/checkout'
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 px-5 text-sm font-extrabold transition-colors shadow-sm"
                >
                  <span>ادامه جهت تسویه حساب</span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              ) : (
                <div className="rounded-xl bg-slate-100 px-4 py-3 text-center text-xs font-semibold text-slate-600">
                  دوره قابل خرید جدیدی در سبد شما وجود ندارد.
                </div>
              )}

              <SepGatewayBadge variant="compact" />

              <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500 leading-5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  پس از تکمیل پرداخت در درگاه بانکی سامان، دسترسی شما به تمام دروس و ثبت پیشرفت
                  به‌صورت خودکار فعال می‌شود.
                </span>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Clear Cart Confirmation Modal (Zero window.confirm) */}
      {clearModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-cart-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 id="clear-cart-title" className="text-base font-extrabold text-slate-950">
                  خالی کردن سبد خرید
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-6">
                  آیا مطمئن هستید که می‌خواهید تمام دوره‌ها را از سبد خرید خود حذف کنید؟
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                disabled={clearing}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="بستن"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                disabled={clearing}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmClear}
                disabled={clearing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {clearing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>بله، خالی شود</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
