'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Circle,
  Loader2,
  Lock,
  LogIn,
  StickyNote,
  X,
} from 'lucide-react';
import { useLessonLearning } from './LessonLearningContext';

export default function LessonLearningBar({
  variant = 'toolbar',
}: {
  variant?: 'toolbar' | 'footer';
}) {
  const ctx = useLessonLearning();
  if (!ctx) return null;

  const {
    courseSlug,
    isAuthenticated,
    isResolving,
    isPurchased,
    isCompleted,
    isBookmarked,
    courseProgress,
    togglingComplete,
    togglingBookmark,
    hasSavedNote,
    guestModalReason,
    setGuestModalReason,
    handleToggleComplete,
    handleToggleBookmark,
    handleOpenNotes,
    goToLoginWithRedirect,
  } = ctx;

  if (variant === 'footer') {
    return (
      <section
        aria-label="وضعیت تکمیل و ابزارهای درس"
        className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="min-w-0">
          {isResolving ? (
            <div className="space-y-2">
              <div className="h-4 w-52 rounded-lg bg-slate-200 animate-pulse" />
              <div className="h-3 w-36 rounded-lg bg-slate-200/80 animate-pulse" />
            </div>
          ) : isAuthenticated && isPurchased ? (
            <>
              <p className="text-sm font-bold text-slate-950">
                {isCompleted
                  ? 'این درس با موفقیت تکمیل شده است'
                  : 'مطالعه این درس را به پایان رساندید؟'}
              </p>
              {courseProgress && (
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  پیشرفت کل دوره:{' '}
                  <span className="font-bold text-emerald-700">
                    {courseProgress.progressPercent.toLocaleString('fa-IR')}٪
                  </span>{' '}
                  ({courseProgress.completedCount.toLocaleString('fa-IR')} از{' '}
                  {courseProgress.totalLessonsCount.toLocaleString('fa-IR')} درس)
                </p>
              )}
            </>
          ) : isAuthenticated ? (
            <div className="flex items-start gap-2.5">
              <Lock className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-800">
                  ثبت پیشرفت و تکمیل درس ویژه دانشجویان ثبت‌نام‌شده در این دوره است
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  همچنان می‌توانید به‌صورت رایگان این درس را نشان کنید یا یادداشت شخصی بنویسید.
                </p>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-sm font-bold text-slate-900">
                برای ذخیره نشانک و یادداشت شخصی وارد حساب کاربری شوید
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                ذخیره درس برای مطالعه بعدی و دفترچه یادداشت شخصی برای تمام کاربران رایگان است.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isResolving ? (
            <div className="h-9 w-36 rounded-xl bg-slate-200 animate-pulse" />
          ) : isAuthenticated && isPurchased ? (
            <button
              type="button"
              disabled={togglingComplete}
              onClick={() => void handleToggleComplete()}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                isCompleted
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-[#042A1B] text-white hover:bg-[#053723]'
              }`}
            >
              {togglingComplete ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isCompleted ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Circle className="h-4 w-4" />
              )}
              <span>{isCompleted ? 'تکمیل شد' : 'علامت‌گذاری به عنوان تکمیل‌شده'}</span>
            </button>
          ) : isAuthenticated ? (
            <Link
              href={`/docs/${courseSlug}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-emerald-300 hover:text-emerald-800 transition-colors"
            >
              <span>مشاهده دوره</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          ) : null}

          <button
            type="button"
            disabled={togglingBookmark}
            onClick={() => void handleToggleBookmark()}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isBookmarked
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {togglingBookmark ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            )}
            <span>{isBookmarked ? 'نشان‌شده' : 'نشان کردن'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNotes}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              hasSavedNote
                ? 'border-emerald-300 bg-emerald-50/80 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>{hasSavedNote ? 'مشاهده یادداشت' : 'یادداشت شخصی'}</span>
          </button>
        </div>
      </section>
    );
  }

  // Compact Top Toolbar Variant
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pt-2">
        {/* Complete Lesson Control (ONLY interactive when purchased; clear locked hint if logged in & not purchased) */}
        {isResolving ? (
          <div className="h-[34px] w-28 rounded-xl bg-slate-200/80 animate-pulse" />
        ) : isAuthenticated && isPurchased ? (
          <button
            type="button"
            disabled={togglingComplete}
            onClick={() => void handleToggleComplete()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
              isCompleted
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-[#042A1B] text-[#7AE36A] hover:bg-[#053723]'
            }`}
          >
            {togglingComplete ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isCompleted ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Circle className="h-3.5 w-3.5" />
            )}
            <span>{isCompleted ? 'تکمیل شد' : 'تکمیل درس'}</span>
          </button>
        ) : isAuthenticated ? (
          <Link
            href={`/docs/${courseSlug}`}
            title="ثبت پیشرفت یادگیری ویژه ثبت‌نام‌شدگان این دوره است"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors"
          >
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            <span>پیشرفت ویژه ثبت‌نام‌شدگان دوره</span>
          </Link>
        ) : null}

        {/* FREE Bookmark Toggle */}
        <button
          type="button"
          disabled={togglingBookmark}
          onClick={() => void handleToggleBookmark()}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            isBookmarked
              ? 'border-amber-300 bg-amber-50 text-amber-800'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          {togglingBookmark ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
          )}
          <span>{isBookmarked ? 'نشان‌شده' : 'نشان کردن'}</span>
        </button>

        {/* FREE Personal Notes Drawer Trigger */}
        <button
          type="button"
          onClick={handleOpenNotes}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            hasSavedNote
              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <StickyNote className="h-3.5 w-3.5" />
          <span>{hasSavedNote ? 'یادداشت من' : 'یادداشت شخصی'}</span>
        </button>
      </div>

      {/* Guest Login Prompt Modal (rendered once via toolbar instance) */}
      {guestModalReason && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-learning-modal-title"
          onClick={() => setGuestModalReason(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  {guestModalReason === 'bookmark' ? (
                    <Bookmark className="h-5 w-5" />
                  ) : (
                    <StickyNote className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3
                    id="guest-learning-modal-title"
                    className="text-base font-bold text-slate-950"
                  >
                    {guestModalReason === 'bookmark'
                      ? 'ذخیره درس در نشان‌شده‌ها'
                      : 'دفترچه یادداشت شخصی'}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">
                    این قابلیت برای تمامی کاربران تکا{' '}
                    <span className="font-semibold text-slate-900">کاملاً رایگان</span> است.
                    برای ذخیره‌سازی در حساب کاربری خود، لطفاً وارد شوید؛ پس از ورود دقیقاً به همین درس بازمی‌گردید.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGuestModalReason(null)}
                aria-label="بستن"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setGuestModalReason(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                بعداً
              </button>
              <button
                type="button"
                onClick={goToLoginWithRedirect}
                className="inline-flex items-center gap-2 rounded-xl bg-[#042A1B] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#053723] transition-colors"
              >
                <LogIn className="h-4 w-4 text-[#7AE36A]" />
                <span>ورود / ثبت‌نام</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
