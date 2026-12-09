'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { QuizAttemptItemDto, QuizBlock } from '@techa/shared';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  Loader2,
  RotateCcw,
  Lock,
  LogIn,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useLessonLearning } from '../LessonLearningContext';
import { quizClient } from '../../../lib/exercises-client';
import { isCourseNotPurchasedError } from '../../../lib/learning-client';

const PERSIAN_LETTERS = ['۱', '۲', '۳', '۴', '۵', '۶'];

// Deduplicate lesson quiz-attempts fetch when multiple quiz blocks appear in the same lesson
const attemptsRequestCache = new Map<string, Promise<QuizAttemptItemDto[]>>();

function fetchLessonAttemptsOnce(lessonId: string): Promise<QuizAttemptItemDto[]> {
  const existing = attemptsRequestCache.get(lessonId);
  if (existing) return existing;
  const promise = quizClient.getLessonAttempts(lessonId).finally(() => {
    setTimeout(() => {
      attemptsRequestCache.delete(lessonId);
    }, 3000);
  });
  attemptsRequestCache.set(lessonId, promise);
  return promise;
}

interface QuizBlockCardProps {
  block: QuizBlock;
  courseSlug?: string;
}

export default function QuizBlockCard({ block, courseSlug }: QuizBlockCardProps) {
  const pathname = usePathname();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const learning = useLessonLearning();

  const lessonId = learning?.lessonId;
  const effectiveCourseSlug = courseSlug || learning?.courseSlug || '';
  const multipleChoice = Boolean(block.data.multipleChoice);

  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [purchaseLocked, setPurchaseLocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    isCorrect: boolean;
    correctOptionIndices: number[];
    explanation: string | null;
    attemptsCount: number;
  } | null>(null);

  // Hydrate previous saved attempt when authenticated
  useEffect(() => {
    if (!lessonId || !isAuthenticated || authLoading) return;
    let cancelled = false;

    fetchLessonAttemptsOnce(lessonId)
      .then((attempts) => {
        if (cancelled) return;
        const found = attempts.find((a) => a.blockId === block.id);
        if (found) {
          const prevSelected =
            found.selectedOptionIndices && found.selectedOptionIndices.length > 0
              ? found.selectedOptionIndices
              : found.selectedOptionIndex !== null
                ? [found.selectedOptionIndex]
                : [];
          setSelectedIndices(prevSelected);
          setResult({
            isCorrect: found.isCorrect,
            correctOptionIndices: found.correctOptionIndices || [],
            explanation: found.explanation ?? null,
            attemptsCount: found.attemptsCount,
          });
        }
      })
      .catch(() => {
        // Silent fallback if attempts cannot be hydrated
      });

    return () => {
      cancelled = true;
    };
  }, [lessonId, block.id, isAuthenticated, authLoading]);

  const handleSelectOption = (idx: number) => {
    if (submitting) return;
    setErrorMsg(null);
    setPurchaseLocked(false);

    if (!isAuthenticated && !authLoading) {
      setShowGuestPrompt(true);
      return;
    }

    // If already graded, selecting a new option resets result so user can retry cleanly
    if (result) {
      setResult(null);
    }

    if (multipleChoice) {
      setSelectedIndices((prev) =>
        prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx].sort((a, b) => a - b)
      );
    } else {
      setSelectedIndices([idx]);
    }
  };

  const handleCheck = async () => {
    if (!isAuthenticated) {
      setShowGuestPrompt(true);
      return;
    }
    if (!lessonId || selectedIndices.length === 0 || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);
    setPurchaseLocked(false);

    try {
      const checked = await quizClient.checkAnswer({
        lessonId,
        blockId: block.id,
        ...(multipleChoice
          ? { selectedOptionIndices: selectedIndices }
          : { selectedOptionIndex: selectedIndices[0] }),
      });

      setResult({
        isCorrect: checked.isCorrect,
        correctOptionIndices: checked.correctOptionIndices || [],
        explanation: checked.explanation ?? null,
        attemptsCount: checked.attemptsCount,
      });
    } catch (err) {
      if (isCourseNotPurchasedError(err)) {
        setPurchaseLocked(true);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'خطا در بررسی پاسخ کوییز. لطفاً دوباره تلاش کنید.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setResult(null);
    setSelectedIndices([]);
    setErrorMsg(null);
  };

  const loginUrl = `/login?redirect=${encodeURIComponent(pathname || '/docs')}`;

  return (
    <section
      aria-label="آزمون کوتاه درس"
      className="my-7 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 sm:p-6 not-prose"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80">
        <div className="flex items-center gap-2 text-xs font-bold text-[#042A1B]">
          <HelpCircle className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>سوال درک مطلب</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="font-medium text-slate-500">
            {multipleChoice ? 'چندگزینه‌ای (بیش از یک پاسخ صحیح)' : 'تک‌گزینه‌ای'}
          </span>
        </div>

        {result && (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              result.isCorrect ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {result.isCorrect ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>پاسخ صحیح</span>
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4" />
                <span>پاسخ نادرست</span>
              </>
            )}
          </span>
        )}
      </div>

      {/* Question */}
      <h3 className="mt-4 text-base sm:text-[17px] font-extrabold text-slate-950 leading-relaxed">
        {block.data.question}
      </h3>

      {/* Options */}
      <div className="mt-4 space-y-2.5" role={multipleChoice ? 'group' : 'radiogroup'}>
        {block.data.options.map((optionText, idx) => {
          const isSelected = selectedIndices.includes(idx);
          const isRevealedCorrect = Boolean(result && result.correctOptionIndices.includes(idx));
          const isSelectedWrong = Boolean(result && isSelected && !isRevealedCorrect);

          let cardClass =
            'border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 text-slate-800';
          let numberClass = 'bg-slate-100 text-slate-700 border-slate-200';

          if (result) {
            if (isRevealedCorrect) {
              cardClass = 'border-emerald-500 bg-emerald-50/80 text-emerald-950';
              numberClass = 'bg-emerald-600 text-white border-emerald-600';
            } else if (isSelectedWrong) {
              cardClass = 'border-rose-400 bg-rose-50/80 text-rose-950';
              numberClass = 'bg-rose-600 text-white border-rose-600';
            } else {
              cardClass = 'border-slate-200/70 bg-white/70 text-slate-500';
            }
          } else if (isSelected) {
            cardClass = 'border-[#042A1B] bg-emerald-50/60 text-slate-950 ring-1 ring-[#042A1B]/20';
            numberClass = 'bg-[#042A1B] text-[#7AE36A] border-[#042A1B]';
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectOption(idx)}
              disabled={submitting}
              className={`w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-right transition-all duration-150 ${cardClass}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-7 h-7 shrink-0 rounded-lg border text-xs font-extrabold flex items-center justify-center tabular-nums transition-colors ${numberClass}`}
                >
                  {PERSIAN_LETTERS[idx] || idx + 1}
                </span>
                <span className="text-sm font-semibold leading-relaxed break-words">
                  {optionText}
                </span>
              </div>

              {result && isRevealedCorrect && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {result && isSelectedWrong && (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Guest Login Prompt */}
      {(!isAuthenticated && !authLoading && showGuestPrompt) || (!isAuthenticated && !authLoading && !lessonId) ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <LogIn className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-slate-900">
                برای پاسخ‌دهی و دیدن تحلیل تشریحی جواب وارد حساب کاربری شوید
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                پاسخ شما ذخیره می‌شود و پس از ورود مستقیماً به همین درس برمی‌گردید.
              </p>
            </div>
          </div>
          <Link
            href={loginUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#042A1B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#063c27] transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 text-[#7AE36A]" />
            <span>ورود / ثبت‌نام</span>
          </Link>
        </div>
      ) : null}

      {/* Paid Course Lock Banner */}
      {purchaseLocked && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-950">
                آزمون‌های این درس ویژه دانشجویان دوره است
              </p>
              <p className="text-xs text-amber-800/90 mt-0.5">
                با ثبت‌نام در دوره می‌توانید به تمام کوییزها و تمرین‌های عملی پاسخ دهید.
              </p>
            </div>
          </div>
          {effectiveCourseSlug && (
            <Link
              href={`/docs/${effectiveCourseSlug}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#042A1B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#063c27] transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#7AE36A]" />
              <span>مشاهده و ثبت‌نام دوره</span>
            </Link>
          )}
        </div>
      )}

      {/* Generic Error */}
      {errorMsg && (
        <p className="mt-3 text-xs font-semibold text-rose-700">{errorMsg}</p>
      )}

      {/* Server Explanation Box */}
      {result && (
        <div
          className={`mt-4 rounded-xl border p-4 transition-all ${
            result.isCorrect
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
              : 'border-rose-200 bg-rose-50/60 text-rose-950'
          }`}
        >
          <p className="text-xs font-extrabold flex items-center gap-1.5">
            {result.isCorrect ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>آفرین! پاسخ شما دقیقاً درست است.</span>
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4 text-rose-700" />
                <span>پاسخ انتخابی نادرست بود — تحلیل پاسخ صحیح:</span>
              </>
            )}
          </p>
          {result.explanation && (
            <p className="mt-2 text-sm leading-7 text-slate-800 whitespace-pre-line">
              {result.explanation}
            </p>
          )}
          <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
            تعداد تلاش ثبت‌شده: {result.attemptsCount.toLocaleString('fa-IR')}
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {!isAuthenticated && !authLoading ? (
          <Link
            href={loginUrl}
            className="inline-flex items-center gap-2 rounded-xl bg-[#042A1B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#063c27] transition-colors"
          >
            <LogIn className="w-3.5 h-3.5 text-[#7AE36A]" />
            <span>برای ثبت پاسخ و دیدن تحلیل وارد شوید</span>
          </Link>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCheck}
              disabled={selectedIndices.length === 0 || submitting || !lessonId}
              className="inline-flex items-center gap-2 rounded-xl bg-[#042A1B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#063c27] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7AE36A]" />
                  <span>در حال بررسی...</span>
                </>
              ) : (
                <span>بررسی پاسخ</span>
              )}
            </button>

            {result && !result.isCorrect && (
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تلاش مجدد</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
