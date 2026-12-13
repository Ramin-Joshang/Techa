'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { computeCoursePricing } from '@techa/shared';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../ui/ToastProvider';
import { commerceClient, formatToman } from '../../lib/commerce-client';
import { formatPersianCount } from '../../lib/format-duration';
import { useCourseProgress } from './CourseProgressClient';

interface CoursePurchaseCardProps {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  price?: number | null;
  discountPrice?: number | null;
  isFree?: boolean | null;
  firstLessonSlug?: string | null;
  embedded?: boolean;
}

export default function CoursePurchaseCard({
  courseId,
  courseSlug,
  courseTitle,
  price,
  discountPrice,
  isFree,
  firstLessonSlug,
  embedded = false,
}: CoursePurchaseCardProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { cart, isInCart, addCourse, refreshCart, pendingCourseId } = useCart();
  const { progress, isLoading: progressLoading, hasResolved, refreshProgress } = useCourseProgress();
  const toast = useToast();

  const [submitting, setSubmitting] = useState(false);

  const pricing = computeCoursePricing({ price, discountPrice, isFree });
  const isEnrolled = Boolean(progress);
  const isCompleted = Boolean(progress && progress.progressPercent >= 100);
  const isCheckingStatus = !hasResolved && (authLoading || progressLoading);
  const inCart = isInCart(courseId);
  const isBusy = submitting || pendingCourseId === courseId;

  const targetLessonSlug = progress?.lastLessonSlug || firstLessonSlug || null;
  const continueHref = targetLessonSlug
    ? `/docs/${courseSlug}/${targetLessonSlug}`
    : `/docs/${courseSlug}`;

  const enrolledCtaLabel = isCompleted
    ? 'مرور دوره'
    : progress?.lastLessonSlug
      ? 'ادامه یادگیری'
      : 'شروع یادگیری از درس اول';

  const handlePrimaryAction = async () => {
    if (isBusy) return;

    if (!isAuthenticated) {
      toast.info('برای ثبت‌نام یا افزودن دوره به سبد خرید، ابتدا وارد حساب کاربری شوید.');
      router.push(`/login?redirect=${encodeURIComponent(`/docs/${courseSlug}`)}`);
      return;
    }

    setSubmitting(true);
    try {
      // Free course instant enrollment (ONLY when cart has no other unpaid courses)
      if (pricing.isFree) {
        const otherCartItems = (cart?.items || []).filter((item) => item.courseId !== courseId);
        await addCourse(courseId);

        if (otherCartItems.length === 0) {
          const checkoutRes = await commerceClient.createCheckout();
          if (checkoutRes.mode === 'free') {
            await Promise.all([refreshCart(), refreshProgress()]);
            toast.success(`ثبت‌نام شما در دوره «${courseTitle}» با موفقیت انجام شد.`);
            return;
          }
        }

        toast.success('دوره رایگان به سبد خرید اضافه شد.');
        router.push('/cart');
        return;
      }

      // Paid course: add to cart
      await addCourse(courseId);
      toast.success(`دوره «${courseTitle}» به سبد خرید اضافه شد.`);
    } catch (err: unknown) {
      const apiErr = err as { code?: string; message?: string };
      if (apiErr?.code === 'ALREADY_ENROLLED') {
        await refreshProgress();
        toast.info('شما قبلاً در این دوره ثبت‌نام کرده‌اید.');
      } else {
        toast.error(apiErr?.message || 'خطا در افزودن دوره به سبد خرید.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const containerClass = embedded
    ? 'bg-white text-slate-900 p-5 space-y-4'
    : 'rounded-2xl bg-white text-slate-900 border border-slate-200/90 shadow-lg p-5 space-y-4';

  // Loading Skeleton
  if (isCheckingStatus) {
    return (
      <div className={containerClass}>
        <div className="space-y-2 py-0.5">
          <div className="h-3 w-24 rounded bg-slate-200/80 animate-pulse" />
          <div className="h-6 w-40 rounded-lg bg-slate-200 animate-pulse" />
        </div>
        <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  // Enrolled Student Learning Hub State (NO pricing, NO bank/payment copy, ONE clear CTA)
  if (isEnrolled && progress) {
    const safePercent = Math.min(100, Math.max(0, progress.progressPercent));
    return (
      <div className={containerClass}>
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
            <span>{isCompleted ? 'دوره را تکمیل کرده‌اید' : 'شما دانشجوی این دوره هستید'}</span>
          </div>
          <span className="text-sm font-black text-slate-950 tabular-nums">
            {formatPersianCount(safePercent)}٪
          </span>
        </div>

        {/* Integrated Course Progress Meter */}
        <div className="space-y-2">
          <div
            role="progressbar"
            aria-valuenow={safePercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="پیشرفت شما در این دوره"
            className="h-2 w-full rounded-full bg-slate-100 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isCompleted ? 'bg-emerald-600' : 'bg-[#042A1B]'
              }`}
              style={{ width: `${safePercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
            <span>
              {formatPersianCount(progress.completedCount)} از{' '}
              {formatPersianCount(progress.totalLessonsCount)} درس تکمیل‌شده
            </span>
          </div>

          {progress.lastLessonTitle && (
            <p className="text-xs text-slate-500 truncate pt-0.5">
              آخرین درس:{' '}
              <span className="font-semibold text-slate-800">{progress.lastLessonTitle}</span>
            </p>
          )}
        </div>

        {/* Single Authoritative Enrolled CTA */}
        {targetLessonSlug ? (
          <Link
            href={continueHref}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3 px-4 text-sm font-extrabold transition-colors shadow-xs"
          >
            <span>{enrolledCtaLabel}</span>
            <ArrowLeft className="h-4 w-4 text-[#7AE36A]" />
          </Link>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-600">
            <AlertCircle className="h-4 w-4 text-slate-400 shrink-0" />
            <span>درس‌های این دوره به‌زودی منتشر می‌شوند</span>
          </div>
        )}

        {/* Calm Enrolled Access Note (zero payment/checkout copy) */}
        <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-[11.5px] text-slate-500">
          <BookOpen className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span>دسترسی کامل به تمامی درس‌ها، تمرین‌ها و آزمون‌های دوره فعال است</span>
        </div>
      </div>
    );
  }

  // Non-Enrolled Pricing & Purchase State
  return (
    <div className={containerClass}>
      {/* Pricing Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <span className="block text-[11px] font-semibold text-slate-500">شهریه دوره</span>

          {pricing.isFree ? (
            <div className="mt-1">
              <span className="text-2xl font-black text-emerald-700">رایگان</span>
            </div>
          ) : (
            <div className="mt-1 space-y-0.5 tabular-nums">
              <div className="text-2xl font-black text-slate-950 tracking-tight">
                {formatToman(pricing.effectivePrice)}
              </div>
              {pricing.discountPrice !== null && pricing.discountPercent > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 line-through font-medium">
                    {formatToman(pricing.price)}
                  </span>
                  <span className="font-extrabold text-rose-600">
                    {formatPersianCount(pricing.discountPercent)}٪ تخفیف
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {!pricing.isFree && pricing.discountPercent > 0 && (
          <span className="shrink-0 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-xs font-extrabold text-rose-700 tabular-nums">
            {formatPersianCount(pricing.discountPercent)}٪−
          </span>
        )}
      </div>

      {/* Single Dominant Purchase / Enroll CTA */}
      {inCart ? (
        <div className="space-y-2">
          <Link
            href="/cart"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3 px-4 text-sm font-extrabold transition-colors shadow-xs"
          >
            <ShoppingCart className="h-4 w-4 text-[#7AE36A]" />
            <span>مشاهده سبد خرید و تکمیل ثبت‌نام</span>
          </Link>
          <p className="text-[11px] text-center font-semibold text-emerald-700">
            این دوره در سبد خرید شما قرار دارد
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryAction}
          disabled={isBusy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3 px-4 text-sm font-extrabold transition-colors shadow-xs disabled:opacity-60"
        >
          {isBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#7AE36A]" />
              <span>{pricing.isFree ? 'در حال ثبت‌نام...' : 'در حال افزودن...'}</span>
            </>
          ) : pricing.isFree ? (
            <>
              <Sparkles className="h-4 w-4 text-[#7AE36A]" />
              <span>ثبت‌نام رایگان در دوره</span>
            </>
          ) : (
            <>
              <ShoppingCart className="h-4 w-4 text-[#7AE36A]" />
              <span>افزودن به سبد خرید</span>
            </>
          )}
        </button>
      )}

      {/* Payment / Enrollment Trust Strip (ONLY for non-enrolled users) */}
      <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-[11.5px] text-slate-500">
        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
        <span>
          {pricing.isFree
            ? 'دسترسی فوری به ثبت پیشرفت یادگیری و پیگیری دروس'
            : 'پرداخت امن از طریق درگاه بانکی سامان و فعال‌سازی آنی دوره'}
        </span>
      </div>
    </div>
  );
}
