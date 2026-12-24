'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ExamBriefingDto } from '@techa/shared';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  Eye,
  FileWarning,
  HelpCircle,
  Hourglass,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Target,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../ui/ToastProvider';
import {
  EXAM_REVIEW_POLICY_META,
  EXAM_TYPE_META,
  examsClient,
  formatCooldownRemaining,
  formatExamDurationSeconds,
  formatJalaliDateTime,
  formatNegativeMarkingLabel,
  formatPersianNumber,
} from '../../../lib/exams-client';
import { formatPersianCount } from '../../../lib/format-duration';

interface ExamBriefingViewProps {
  examId: string;
}

interface FetchErrorState {
  message: string;
  code?: string;
  status?: number;
}

export default function ExamBriefingView({ examId }: ExamBriefingViewProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const toast = useToast();

  const [briefing, setBriefing] = useState<ExamBriefingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FetchErrorState | null>(null);
  const [starting, setStarting] = useState(false);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  const loadBriefing = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await examsClient.getExamBriefing(examId);
      setBriefing(data);
      const serverMs = new Date(data.serverNow).getTime();
      if (!Number.isNaN(serverMs)) {
        setClockOffsetMs(serverMs - Date.now());
      }
      setNowTickMs(Date.now());
    } catch (err) {
      const apiErr = err as Error & { code?: string; status?: number };
      setError({
        message: apiErr?.message || 'امکان دریافت اطلاعات آزمون وجود ندارد.',
        code: apiErr?.code,
        status: apiErr?.status,
      });
      setBriefing(null);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void loadBriefing();
  }, [authLoading, isAuthenticated, loadBriefing]);

  // Live cooldown ticker; refreshes briefing once cooldown completes
  useEffect(() => {
    const cooldownEndsAt = briefing?.eligibility.cooldownEndsAt;
    if (!cooldownEndsAt) return;

    const endMs = new Date(cooldownEndsAt).getTime();
    if (Number.isNaN(endMs)) return;

    const interval = setInterval(() => {
      const adjustedNow = Date.now() + clockOffsetMs;
      setNowTickMs(Date.now());
      if (adjustedNow >= endMs) {
        clearInterval(interval);
        void loadBriefing();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [briefing?.eligibility.cooldownEndsAt, clockOffsetMs, loadBriefing]);

  const handleStartExam = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const attempt = await examsClient.startExamAttempt(examId);
      toast.success('آزمون با موفقیت شروع شد. موفق باشید!');
      router.push(`/exams/attempts/${attempt.attemptId}`);
    } catch (err) {
      const apiErr = err as Error & { message?: string };
      toast.error(apiErr?.message || 'امکان شروع آزمون وجود ندارد.');
      await loadBriefing();
      setStarting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال دریافت اطلاعات آزمون...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-950">ورود به حساب کاربری الزامی است</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            برای مشاهده جزئیات و شرکت در آزمون‌های تخصصی تکا، لطفاً ابتدا وارد حساب کاربری خود شوید.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`/login?redirect=${encodeURIComponent(`/exams/${examId}`)}`}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
            >
              <span>ورود / ثبت‌نام</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>بازگشت به دوره‌ها</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !briefing) {
    const isPaywall = error?.status === 403 || error?.code === 'COURSE_NOT_PURCHASED';
    const isNotFound = error?.status === 404;

    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
              isPaywall
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {isPaywall ? <Lock className="h-6 w-6" /> : <FileWarning className="h-6 w-6" />}
          </div>
          <h1 className="text-xl font-extrabold text-slate-950">
            {isPaywall
              ? 'دسترسی به این آزمون مخصوص دانشجویان دوره است'
              : isNotFound
                ? 'آزمون موردنظر پیدا نشد'
                : 'خطا در دریافت اطلاعات آزمون'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {error?.message || 'امکان بارگذاری صفحه آزمون وجود ندارد.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {!isPaywall && !isNotFound && (
              <button
                type="button"
                onClick={() => void loadBriefing()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                <span>تلاش مجدد</span>
              </button>
            )}
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>مشاهده دوره‌ها</span>
            </Link>
            <Link
              href="/account/exams"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>آزمون‌های من</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { exam, eligibility, pastAttempts } = briefing;
  const typeMeta = EXAM_TYPE_META[exam.examType];
  const reviewMeta = EXAM_REVIEW_POLICY_META[exam.reviewPolicy];
  const adjustedNowMs = nowTickMs + clockOffsetMs;
  const liveCooldownText = formatCooldownRemaining(eligibility.cooldownEndsAt, adjustedNowMs);
  const attemptsLabel =
    exam.effectiveMaxAttempts === 0
      ? `${formatPersianCount(eligibility.attemptsUsed)} تلاش (نامحدود)`
      : `${formatPersianCount(eligibility.attemptsUsed)} از ${formatPersianCount(exam.effectiveMaxAttempts)} فرصت`;

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Breadcrumbs */}
      <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link href="/docs" className="hover:text-emerald-700 transition-colors">
          دوره‌ها
        </Link>
        <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
        <Link
          href={`/docs/${exam.courseSlug}`}
          className="hover:text-emerald-700 transition-colors truncate max-w-[200px]"
        >
          {exam.courseTitle}
        </Link>
        <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
        <span className="text-slate-900 font-semibold truncate max-w-xs">{exam.title}</span>
      </nav>

      {/* Hero Overview Card */}
      <section className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-l from-indigo-50/75 via-white to-slate-50 text-slate-900 p-6 sm:p-8 border-b border-slate-200/80">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-bold text-indigo-700">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>{typeMeta.label}</span>
                </span>
                {exam.chapterTitle && (
                  <span className="text-slate-500 font-medium">فصل: {exam.chapterTitle}</span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-snug text-balance text-slate-900">
                {exam.title}
              </h1>

              {exam.description && (
                <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                  {exam.description}
                </p>
              )}
            </div>

            {eligibility.passed && typeof eligibility.bestScorePercent === 'number' && (
              <div className="shrink-0 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-right">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>قبول‌شده در این آزمون</span>
                </div>
                <p className="mt-1 text-2xl font-black text-emerald-950 tabular-nums">
                  {formatPersianNumber(eligibility.bestScorePercent, 1)}٪
                </p>
                <p className="text-[11px] text-emerald-800/75">بهترین نمره ثبت‌شده</p>
              </div>
            )}
          </div>
        </div>

        {/* Rules Grid */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <HelpCircle className="h-4 w-4 text-indigo-600" />
                <span>تعداد سوالات</span>
              </div>
              <p className="text-base font-extrabold text-slate-950 tabular-nums">
                {formatPersianCount(exam.questionCount)} سوال
              </p>
              {exam.bankQuestionsCount > exam.questionCount && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  انتخاب تصادفی از بانک {formatPersianCount(exam.bankQuestionsCount)} سوالی
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Clock className="h-4 w-4 text-indigo-600" />
                <span>مدت زمان آزمون</span>
              </div>
              <p className="text-base font-extrabold text-slate-950 tabular-nums">
                {formatPersianCount(exam.durationMinutes)} دقیقه
              </p>
              <p className="text-[11px] text-slate-500">ثبت خودکار هنگام اتمام زمان</p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Target className="h-4 w-4 text-emerald-600" />
                <span>حد نصاب قبولی</span>
              </div>
              <p className="text-base font-extrabold text-slate-950 tabular-nums">
                {formatPersianCount(exam.passingScorePercent)}٪
              </p>
              <p className="text-[11px] text-slate-500">حداقل نمره برای دریافت وضعیت قبول</p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                <span>نمره منفی</span>
              </div>
              <p className="text-sm font-extrabold text-slate-950">
                {formatNegativeMarkingLabel(exam.negativeMarkingRatio)}
              </p>
              <p className="text-[11px] text-slate-500">
                {exam.negativeMarkingRatio > 0
                  ? 'سوالات بی‌پاسخ نمره منفی ندارند'
                  : 'پاسخ اشتباه امتیازی کسر نمی‌کند'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <RotateCcw className="h-4 w-4 text-indigo-600" />
                <span>تعداد فرصت‌های شرکت</span>
              </div>
              <p className="text-sm font-extrabold text-slate-950 tabular-nums">{attemptsLabel}</p>
              {exam.extraAttemptsGranted > 0 ? (
                <p className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                  شامل +{formatPersianCount(exam.extraAttemptsGranted)} فرصت اضافه از سوی استاد
                </p>
              ) : exam.cooldownHours > 0 ? (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  فاصله مجاز بین تلاش‌ها: {formatPersianCount(exam.cooldownHours)} ساعت
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">بدون محدودیت زمان انتظار</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Eye className="h-4 w-4 text-indigo-600" />
                <span>سیاست پاسخ‌نامه</span>
              </div>
              <p className="text-xs font-extrabold text-slate-950 leading-snug">{reviewMeta.label}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">{reviewMeta.description}</p>
            </div>
          </div>

          {/* Instructions Box */}
          {exam.instructions && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 space-y-2">
              <h2 className="text-sm font-extrabold text-slate-900">راهنما و نکات پیش از شروع</h2>
              <p className="text-xs sm:text-sm text-slate-700 leading-7 whitespace-pre-line">
                {exam.instructions}
              </p>
            </div>
          )}

          {/* Eligibility & Action Banner */}
          {eligibility.inProgressAttemptId ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-extrabold text-amber-950">
                  <Clock className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>شما یک آزمون ناتمام در حال برگزاری دارید</span>
                </div>
                <p className="text-xs text-amber-900/80 leading-relaxed">
                  زمان آزمون بر اساس سرور در حال سپری شدن است. همین حالا به جلسه آزمون برگردید تا
                  پاسخ‌های خود را تکمیل و ثبت کنید.
                </p>
              </div>
              <Link
                href={`/exams/attempts/${eligibility.inProgressAttemptId}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-sm font-extrabold text-white hover:bg-amber-700 transition-colors shrink-0 whitespace-nowrap"
              >
                <span>ادامه آزمون ناتمام</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          ) : eligibility.canStart ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-950">
                  <Play className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>آماده شروع آزمون هستید؟</span>
                </div>
                <p className="text-xs text-emerald-900/80 leading-relaxed">
                  بلافاصله پس از کلیک روی «شروع آزمون»، تایمر {formatPersianCount(exam.durationMinutes)}{' '}
                  دقیقه‌ای آغاز می‌شود و پاسخ‌های شما به‌صورت خودکار روی سرور ذخیره خواهند شد.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartExam}
                disabled={starting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 shadow-sm transition-colors disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>در حال آماده‌سازی...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>{pastAttempts.length > 0 ? 'شروع تلاش جدید' : 'شروع آزمون'}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  {eligibility.blockReason === 'COOLDOWN_ACTIVE' ? (
                    <Hourglass className="h-[18px] w-[18px]" />
                  ) : eligibility.blockReason === 'INSUFFICIENT_COURSE_PROGRESS' ? (
                    <Lock className="h-[18px] w-[18px]" />
                  ) : (
                    <AlertTriangle className="h-[18px] w-[18px]" />
                  )}
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    در حال حاضر امکان شروع تلاش جدید وجود ندارد
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {eligibility.blockMessage || 'شرایط شروع آزمون هنوز تکمیل نشده است.'}
                  </p>
                </div>
              </div>

              {eligibility.blockReason === 'INSUFFICIENT_COURSE_PROGRESS' && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-slate-700">
                      پیشرفت فعلی شما در دوره: {formatPersianCount(eligibility.currentCourseProgressPercent)}٪
                    </span>
                    <span className="font-bold text-emerald-700">
                      حد نصاب بازگشایی: {formatPersianCount(eligibility.minCourseProgressPercent)}٪
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(0, eligibility.currentCourseProgressPercent))}%`,
                      }}
                    />
                  </div>
                  <div className="pt-1">
                    <Link
                      href={`/docs/${exam.courseSlug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                    >
                      <span>ادامه مطالعه درس‌های دوره</span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}

              {eligibility.blockReason === 'COOLDOWN_ACTIVE' && liveCooldownText && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-indigo-900">
                    زمان باقی‌مانده تا بازگشایی تلاش بعدی:
                  </span>
                  <span className="font-extrabold text-indigo-800 tabular-nums">{liveCooldownText}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Past Attempts History */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <Award className="h-[18px] w-[18px] text-indigo-600" />
            <span>تاریخچه تلاش‌های شما</span>
          </h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {formatPersianCount(pastAttempts.length)} تلاش ثبت‌شده
          </span>
        </div>

        {pastAttempts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            هنوز در این آزمون شرکت نکرده‌اید. پس از ثبت اولین تلاش، کارنامه تحلیلی شما در اینجا
            ذخیره می‌شود.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">تلاش</th>
                  <th className="py-3 px-4">تاریخ</th>
                  <th className="py-3 px-4">نمره</th>
                  <th className="py-3 px-4">پاسخ‌ها</th>
                  <th className="py-3 px-4">زمان صرف‌شده</th>
                  <th className="py-3 px-4">وضعیت</th>
                  <th className="py-3 px-4 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {pastAttempts.map((attempt) => {
                  const isInProgress = attempt.status === 'in_progress';
                  return (
                    <tr key={attempt.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        تلاش {formatPersianCount(attempt.attemptNumber)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {formatJalaliDateTime(attempt.submittedAt || attempt.startedAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        {isInProgress ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <div>
                            <span
                              className={`font-extrabold ${
                                attempt.passed ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {formatPersianNumber(attempt.scorePercent, 1)}٪
                            </span>
                            <span className="block text-[11px] text-slate-400">
                              {formatPersianNumber(attempt.earnedPoints, 2)} از{' '}
                              {formatPersianNumber(attempt.totalPoints, 2)} امتیاز
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {isInProgress ? (
                          '—'
                        ) : (
                          <span>
                            {formatPersianCount(attempt.correctCount)} درست ·{' '}
                            {formatPersianCount(attempt.wrongCount)} غلط ·{' '}
                            {formatPersianCount(attempt.unansweredCount)} نزده
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {isInProgress ? 'در حال ثبت...' : formatExamDurationSeconds(attempt.timeSpentSeconds)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isInProgress ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                            <Clock className="h-3 w-3" />
                            <span>در حال برگزاری</span>
                          </span>
                        ) : attempt.passed ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>قبول‌شده</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800">
                            <XCircle className="h-3 w-3" />
                            <span>
                              {attempt.autoSubmittedByTimeout ? 'مردود (اتمام زمان)' : 'مردود'}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-left whitespace-nowrap">
                        <Link
                          href={`/exams/attempts/${attempt.id}`}
                          className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                            isInProgress
                              ? 'bg-amber-600 text-white hover:bg-amber-700'
                              : 'border border-slate-200 bg-white text-slate-800 hover:border-emerald-500 hover:text-emerald-800'
                          }`}
                        >
                          <span>{isInProgress ? 'ادامه آزمون' : 'مشاهده کارنامه'}</span>
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Footer Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
        <Link
          href={`/docs/${exam.courseSlug}`}
          className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-emerald-700 transition-colors"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>بازگشت به صفحه دوره «{exam.courseTitle}»</span>
        </Link>
        <Link
          href="/account/exams"
          className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-emerald-700 transition-colors"
        >
          <span>مشاهده همه آزمون‌ها و کارنامه‌های من</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
