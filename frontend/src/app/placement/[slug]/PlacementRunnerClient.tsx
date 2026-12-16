'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Gift,
  HelpCircle,
  Loader2,
  Rocket,
  Send,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  PlacementAnswerInput,
  PublicPlacementTestDetailDto,
  SanitizedPlacementQuestionDto,
} from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  formatPersianInt,
  placementClient,
  savePlacementGuestToken,
} from '../../../lib/roadmaps-placement-client';
import { formatJalaliDateTime } from '../../../lib/exams-client';
import { useToast } from '../../../components/ui/ToastProvider';

interface ActiveAttemptState {
  attemptId: string;
  guestToken: string | null;
  questions: SanitizedPlacementQuestionDto[];
}

interface LocalAnswer {
  selectedOptionId: string | null;
  isDontKnow: boolean;
}

export default function PlacementRunnerClient({ slug }: { slug: string }) {
  const router = useRouter();
  const toast = useToast();

  const [test, setTest] = useState<PublicPlacementTestDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [startingMode, setStartingMode] = useState<'standard' | 'fast_track' | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<ActiveAttemptState | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<string, LocalAnswer>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const loadTest = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await placementClient.getPlacementTestBySlug(slug);
      setTest(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'آزمون تعیین سطح مورد نظر یافت نشد.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTest();
  }, [slug]);

  const handleStart = async (isZeroExperienceFastTrack: boolean) => {
    if (!test || startingMode) return;
    setStartingMode(isZeroExperienceFastTrack ? 'fast_track' : 'standard');
    try {
      const res = await placementClient.startAttempt(test.slug, { isZeroExperienceFastTrack });
      if (res.guestToken) {
        savePlacementGuestToken(res.attemptId, res.guestToken);
      }

      if (res.isZeroExperienceFastTrack) {
        router.push(`/placement/result/${res.attemptId}`);
        return;
      }

      setActiveAttempt({
        attemptId: res.attemptId,
        guestToken: res.guestToken,
        questions: res.questions,
      });
      setCurrentIndex(0);
      setAnswersMap({});
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'خطا در شروع آزمون تعیین سطح');
    } finally {
      setStartingMode(null);
    }
  };

  const selectOption = (questionId: string, optionId: string) => {
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: { selectedOptionId: optionId, isDontKnow: false },
    }));
  };

  const selectDontKnow = (questionId: string) => {
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: { selectedOptionId: null, isDontKnow: true },
    }));
  };

  const executeSubmit = async () => {
    if (!activeAttempt || submitting) return;
    setSubmitting(true);
    setShowConfirmModal(false);
    try {
      const answers: PlacementAnswerInput[] = activeAttempt.questions.map((q) => {
        const entry = answersMap[q.questionId];
        if (!entry || entry.isDontKnow || !entry.selectedOptionId) {
          return {
            questionId: q.questionId,
            selectedOptionId: null,
            isDontKnow: true,
          };
        }
        return {
          questionId: q.questionId,
          selectedOptionId: entry.selectedOptionId,
          isDontKnow: false,
        };
      });

      await placementClient.submitAttempt(activeAttempt.attemptId, {
        answers,
        guestToken: activeAttempt.guestToken,
      });

      router.push(`/placement/result/${activeAttempt.attemptId}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'خطا در ثبت پاسخ‌های آزمون');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال بارگذاری اطلاعات آزمون...</p>
      </div>
    );
  }

  if (error || !test) {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 max-w-md w-full text-center space-y-4">
          <AlertCircle className="h-9 w-9 text-amber-600 mx-auto" />
          <h1 className="text-lg font-black text-slate-950">آزمون یافت نشد</h1>
          <p className="text-xs sm:text-sm text-slate-600">{error}</p>
          <div className="flex justify-center gap-2 pt-2">
            <Link
              href="/placement"
              className="px-4 py-2 rounded-xl bg-[#042A1B] text-[#7AE36A] text-xs font-bold"
            >
              مشاهده آزمون‌های تعیین سطح
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // STAGE 2: ACTIVE DISTRACTION-FREE QUESTION RUNNER
  // ===========================================================================
  if (activeAttempt) {
    const total = activeAttempt.questions.length;
    const currentQ = activeAttempt.questions[currentIndex];
    const currentAnswer = currentQ ? answersMap[currentQ.questionId] : undefined;
    const answeredCount = Object.keys(answersMap).length;
    const unansweredCount = Math.max(0, total - answeredCount);
    const progressPercent = total > 0 ? Math.round(((currentIndex + 1) / total) * 100) : 0;
    const isLastQuestion = currentIndex === total - 1;
    const levelLabel = PLACEMENT_LEVEL_META[currentQ.level]?.shortLabel || currentQ.level;

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
        {/* Top Sticky Assessment Progress Bar */}
        <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-extrabold text-slate-950 truncate">{test.title}</span>
                <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-700 font-semibold hidden sm:inline truncate">
                  {currentQ.skillTitle}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums text-slate-600 font-semibold">
                <span>
                  سوال <strong className="text-slate-950">{formatPersianInt(currentIndex + 1)}</strong> از{' '}
                  {formatPersianInt(total)}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>پاسخ‌داده‌شده: {formatPersianInt(answeredCount)}</span>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#042A1B] transition-all duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Question Card */}
        <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-8 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
            {/* Quiet Question Context Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-bold text-emerald-700">مهارت: {currentQ.skillTitle}</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>سطح {levelLabel}</span>
              </div>
              <span className="text-slate-400">بدون نمره منفی — صادقانه پاسخ دهید</span>
            </div>

            {/* Prompt */}
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 leading-relaxed">
              {currentQ.prompt}
            </h2>

            {/* Optional Code Snippet */}
            {currentQ.codeSnippet && currentQ.codeSnippet.code && (
              <div
                dir="ltr"
                className="rounded-xl bg-[#0d131a] border border-slate-800 overflow-hidden text-left"
              >
                <div className="px-4 py-2 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>{currentQ.codeSnippet.language}</span>
                  <span>Code Snippet</span>
                </div>
                <pre className="p-4 overflow-x-auto text-xs sm:text-[13px] font-mono text-slate-100 leading-relaxed">
                  <code>{currentQ.codeSnippet.code}</code>
                </pre>
              </div>
            )}

            {/* Answer Options */}
            <div className="space-y-2.5" role="radiogroup" aria-label="گزینه‌های پاسخ">
              {currentQ.options.map((opt, idx) => {
                const selected =
                  !currentAnswer?.isDontKnow && currentAnswer?.selectedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectOption(currentQ.questionId, opt.id)}
                    className={`w-full text-right rounded-xl border p-4 transition-all flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      selected
                        ? 'border-[#042A1B] bg-[#042A1B]/[0.04] ring-1 ring-[#042A1B]'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums transition-colors ${
                        selected
                          ? 'bg-[#042A1B] text-[#7AE36A]'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {formatPersianInt(idx + 1)}
                    </span>
                    <span className="text-sm font-medium text-slate-900 leading-relaxed flex-1">
                      {opt.text}
                    </span>
                  </button>
                );
              })}

              {/* Explicit "I Don't Know" Anti-Guessing Option */}
              <div className="pt-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={Boolean(currentAnswer?.isDontKnow)}
                  onClick={() => selectDontKnow(currentQ.questionId)}
                  className={`w-full text-right rounded-xl border border-dashed p-3.5 transition-all flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    currentAnswer?.isDontKnow
                      ? 'border-amber-500 bg-amber-50/70 text-amber-950'
                      : 'border-slate-300 bg-slate-50/60 text-slate-600 hover:border-slate-400 hover:bg-slate-100/70'
                  }`}
                >
                  <HelpCircle
                    className={`h-5 w-5 shrink-0 ${
                      currentAnswer?.isDontKnow ? 'text-amber-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="text-xs sm:text-sm">
                    <span className="font-bold">نمی‌دانم / مطمئن نیستم</span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      انتخاب این گزینه به جای حدس زدن، باعث می‌شود نقشه راه بسیار دقیق‌تری دریافت کنید.
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Question Stepper Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>سوال قبلی</span>
            </button>

            <div className="flex items-center gap-2">
              {!isLastQuestion ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((prev) => Math.min(total - 1, prev + 1))}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#042A1B] text-[#7AE36A] hover:bg-[#053522] text-xs font-extrabold transition-colors"
                >
                  <span>سوال بعدی</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    if (unansweredCount > 0) {
                      setShowConfirmModal(true);
                    } else {
                      void executeSubmit();
                    }
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#7AE36A] text-[#042A1B] hover:bg-[#6acf5a] text-xs sm:text-sm font-black transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{submitting ? 'در حال تحلیل پاسخ‌ها...' : 'پایان و دریافت نقشه راه اختصاصی'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Compact Question Jump Grid */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <p className="text-xs font-bold text-slate-700">دسترسی سریع به سوالات</p>
            <div className="flex flex-wrap gap-1.5">
              {activeAttempt.questions.map((q, idx) => {
                const ans = answersMap[q.questionId];
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`رفتن به سوال ${idx + 1}`}
                    className={`h-8 w-8 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                      isCurrent
                        ? 'bg-[#042A1B] text-[#7AE36A] ring-2 ring-emerald-500/40'
                        : ans?.isDontKnow
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : ans?.selectedOptionId
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {formatPersianInt(idx + 1)}
                  </button>
                );
              })}
            </div>
          </div>
        </main>

        {/* Accessible Unanswered Confirmation Dialog (Never window.confirm) */}
        {showConfirmModal && (
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-submit-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
              <h3 id="confirm-submit-title" className="text-base font-black text-slate-950">
                ثبت نهایی آزمون تعیین سطح
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed tabular-nums">
                شما هنوز به <strong>{formatPersianInt(unansweredCount)}</strong> سوال پاسخ نداده‌اید. سوالات بدون پاسخ به عنوان «نمی‌دانم» ثبت می‌شوند تا تحلیل مهارت شما دقیق بماند. آیا مایل به ثبت نهایی هستید؟
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  بازگشت به سوالات
                </button>
                <button
                  type="button"
                  onClick={() => void executeSubmit()}
                  className="px-5 py-2.5 rounded-xl bg-[#042A1B] text-[#7AE36A] text-xs font-extrabold hover:bg-[#053522]"
                >
                  بله، نتیجه را نمایش بده
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===========================================================================
  // STAGE 1: INTRO BRIEFING & ZERO-EXPERIENCE FAST-TRACK CHOICE
  // ===========================================================================
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <section className="bg-[#042A1B] text-white py-12 sm:py-16 border-b border-[#7AE36A]/20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-6">
          <nav aria-label="مسیر صفحه" className="flex items-center gap-1.5 text-xs text-white/65">
            <Link href="/placement" className="hover:text-[#7AE36A] transition-colors">
              آزمون‌های تعیین سطح
            </Link>
            <ChevronRight className="h-3.5 w-3.5 rotate-180 text-white/40" />
            <span className="text-white font-semibold truncate">{test.title}</span>
          </nav>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-[#7AE36A] tabular-nums">
              <Link href={`/roadmaps/${test.roadmap.slug}`} className="hover:underline">
                نقشه راه: {test.roadmap.title}
              </Link>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span>{formatPersianInt(test.questionsCount)} سوال پلکانی</span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span>حدود {formatPersianInt(test.estimatedMinutes)} دقیقه</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-white leading-tight text-balance">
              {test.title}
            </h1>

            {test.description && (
              <p className="text-sm sm:text-base text-white/80 max-w-3xl leading-relaxed">
                {test.description}
              </p>
            )}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Retake Cooldown Banner if applicable */}
        {!test.canRetakeNow && test.nextRetakeAvailableAt && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-amber-950">
                  شما اخیراً این آزمون را تکمیل کرده‌اید
                </p>
                <p className="text-xs text-amber-900/80">
                  شرکت مجدد از تاریخ {formatJalaliDateTime(test.nextRetakeAvailableAt)} فعال خواهد شد. در این فاصله می‌توانید کارنامه قبلی خود را بررسی کنید.
                </p>
              </div>
            </div>
            {test.userLatestAttempt && (
              <Link
                href={`/placement/result/${test.userLatestAttempt.attemptId}`}
                className="px-4 py-2.5 rounded-xl bg-amber-900 text-white text-xs font-bold whitespace-nowrap shrink-0 text-center"
              >
                مشاهده آخرین کارنامه
              </Link>
            )}
          </div>
        )}

        {/* Dual Starting Options */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Option A: Standard Tiered Assessment */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
                <Target className="h-4 w-4" />
                <span>دارای آشنایی قبلی یا تجربه برنامه‌نویسی</span>
              </div>
              <h2 className="text-lg font-black text-slate-950">
                ارزیابی هوشمند مهارت‌ها
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                سوالات به صورت پلکانی از ساده به پیشرفته نمایش داده می‌شوند. در هر سوال می‌توانید بدون استرس گزینه «نمی‌دانم» را بزنید تا نقاط قوت و ضعف شما دقیق تحلیل شود.
              </p>
              {test.hasWelcomeReward && test.welcomeDiscountPercent && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 font-semibold flex items-center gap-2 tabular-nums">
                  <Gift className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>
                    شامل کد تخفیف خوش‌آمدگویی {formatPersianInt(test.welcomeDiscountPercent)}٪ برای دوره پیشنهادی
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!test.canRetakeNow || startingMode !== null || test.questionsCount === 0}
              onClick={() => void handleStart(false)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#042A1B] text-[#7AE36A] hover:bg-[#053522] text-sm font-extrabold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {startingMode === 'standard' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {startingMode === 'standard' ? 'در حال آماده‌سازی سوالات...' : 'شروع ارزیابی هوشمند'}
              </span>
            </button>
          </div>

          {/* Option B: Zero-Experience Fast-Track */}
          {test.allowZeroExperienceFastTrack && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-6 shadow-xs">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-sky-700">
                  <Rocket className="h-4 w-4" />
                  <span>مسیر سریع ویژه تازه‌واردان</span>
                </div>
                <h2 className="text-lg font-black text-slate-950">
                  کاملاً از صفر شروع می‌کنم
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  اگر تاکنون کدنویسی نکرده‌اید، نیازی به پاسخ دادن به سوالات فنی نیست! با این گزینه بلافاصله نقشه راه اختصاصی شروع از صفر و اولین دوره استاندارد را دریافت می‌کنید.
                </p>
              </div>

              <button
                type="button"
                disabled={!test.canRetakeNow || startingMode !== null}
                onClick={() => void handleStart(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 text-sm font-extrabold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {startingMode === 'fast_track' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Compass className="h-4 w-4 text-emerald-700" />
                )}
                <span>
                  {startingMode === 'fast_track'
                    ? 'در حال ساخت نقشه راه شما...'
                    : 'ساخت فوری نقشه راه از صفر'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Skills Covered */}
        {test.skillTopics && test.skillTopics.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-950">
              مهارت‌هایی که در این ارزیابی سنجیده می‌شوند
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {test.skillTopics.map((topic) => (
                <div
                  key={topic.skillKey}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-bold text-slate-900 truncate">{topic.title}</span>
                  <span className="text-slate-500 tabular-nums shrink-0">
                    {formatPersianInt(topic.questionsCount)} سوال
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* User Past Attempts */}
        {test.userPastAttempts && test.userPastAttempts.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-950">سوابق قبلی شما در این آزمون</h3>
            <div className="divide-y divide-slate-100">
              {test.userPastAttempts.map((att) => (
                <div
                  key={att.attemptId}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-950">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {att.isZeroExperienceFastTrack
                        ? 'شروع از صفر'
                        : `${PLACEMENT_LEVEL_META[att.determinedLevel]?.shortLabel} (${formatPersianInt(att.overallScorePercent)}٪)`}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500">{formatJalaliDateTime(att.completedAt)}</span>
                  </div>
                  <Link
                    href={`/placement/result/${att.attemptId}`}
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                  >
                    <span>مشاهده کارنامه و نقشه راه</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
