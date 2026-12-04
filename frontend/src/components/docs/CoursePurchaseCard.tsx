'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { computeCoursePricing } from '@techa/shared';
import {
  ArrowLeft,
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
}

export default function CoursePurchaseCard({
  courseId,
  courseSlug,
  courseTitle,
  price,
  discountPrice,
  isFree,
  firstLessonSlug,
}: CoursePurchaseCardProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { cart, isInCart, addCourse, refreshCart, pendingCourseId } = useCart();
  const { progress, isLoading: progressLoading, hasResolved, refreshProgress } = useCourseProgress();
  const toast = useToast();

  const [submitting, setSubmitting] = useState(false);

  const pricing = computeCoursePricing({ price, discountPrice, isFree });
  const isEnrolled = Boolean(progress);
  const isCheckingStatus = !hasResolved && (authLoading || progressLoading);
  const inCart = isInCart(courseId);
  const isBusy = submitting || pendingCourseId === courseId;

  const continueHref = progress?.lastLessonSlug
    ? `/docs/${courseSlug}/${progress.lastLessonSlug}`
    : firstLessonSlug
      ? `/docs/${courseSlug}/${firstLessonSlug}`
      : `/docs/${courseSlug}`;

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
    } catch (err: any) {
      const code = err?.code;
      if (code === 'ALREADY_ENROLLED') {
        await refreshProgress();
        toast.info('شما قبلاً در این دوره ثبت‌نام کرده‌اید.');
      } else {
        toast.error(err?.message || 'خطا در افزودن دوره به سبد خرید.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white text-slate-900 border border-white/15 shadow-lg p-5 space-y-4">
      {/* Pricing Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          {isCheckingStatus ? (
            <div className="space-y-2 py-0.5">
              <div className="h-3 w-20 rounded bg-slate-200/80 animate-pulse" />
              <div className="h-6 w-40 rounded-lg bg-slate-200 animate-pulse" />
            </div>
          ) : (
            <>
              <span className="block text-[11px] font-semibold text-slate-500">
                {isEnrolled ? 'وضعیت دسترسی' : 'شهریه دوره'}
              </span>

              {isEnrolled ? (
                <div className="mt-1 inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>شما دانشجوی این دوره هستید</span>
                </div>
              ) : pricing.isFree ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="text-xl font-black text-emerald-700">رایگان</span>
                </div>
              ) : (
                <div className="mt-1 space-y-0.5 tabular-nums">
                  <div className="text-xl font-black text-slate-950">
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
            </>
          )}
        </div>

        {!isCheckingStatus && !isEnrolled && !pricing.isFree && pricing.discountPercent > 0 && (
          <span className="shrink-0 rounded-lg bg-rose-50 border border-rose-200 px-2 py-1 text-[11px] font-extrabold text-rose-700 tabular-nums">
            {formatPersianCount(pricing.discountPercent)}٪−
          </span>
        )}
      </div>

      {/* Action Button */}
      {isCheckingStatus ? (
        <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
      ) : isEnrolled ? (
        <Link
          href={continueHref}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3 px-4 text-sm font-extrabold transition-colors"
        >
          <span>{progress?.lastLessonSlug ? 'ادامه یادگیری' : 'ورود به محیط یادگیری'}</span>
          <ArrowLeft className="h-4 w-4 text-[#7AE36A]" />
        </Link>
      ) : inCart ? (
        <div className="space-y-2">
          <Link
            href="/cart"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3 px-4 text-sm font-extrabold transition-colors"
          >
            <ShoppingCart className="h-4 w-4 text-[#7AE36A]" />
            <span>مشاهده سبد خرید و تکمیل ثبت‌نام</span>
          </Link>
          <p className="text-[11px] text-center font-medium text-emerald-700">
            این دوره هم‌اکنون در سبد خرید شما قرار دارد
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryAction}
          disabled={isBusy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-white py-3 px-4 text-sm font-extrabold transition-colors disabled:opacity-60"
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

      {/* Trust Strip */}
      <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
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
