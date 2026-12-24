'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type {
  ActiveExamAttemptDto,
  ExamAttemptViewDto,
  FinalizedExamAttemptDto,
} from '@techa/shared';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Eraser,
  FileWarning,
  Flag,
  LayoutGrid,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../ui/ToastProvider';
import CodeSyntaxHighlighter from '../content/CodeSyntaxHighlighter';
import ExamScorecardView from './ExamScorecardView';
import {
  EXAM_QUESTION_TYPE_LABELS,
  examsClient,
  formatCountdownMs,
  formatPersianNumber,
} from '../../../lib/exams-client';
import { formatPersianCount } from '../../../lib/format-duration';

interface ExamAttemptWorkspaceProps {
  attemptId: string;
}

interface LocalAnswerState {
  selectedOptionIds: string[];
  flagged: boolean;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export default function ExamAttemptWorkspace({ attemptId }: ExamAttemptWorkspaceProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const toast = useToast();

  const [attemptData, setAttemptData] = useState<ExamAttemptViewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);

  // Active room state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<string, LocalAnswerState>>({});
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [lastFailedQuestionId, setLastFailedQuestionId] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [mobileNavigatorOpen, setMobileNavigatorOpen] = useState(false);

  const saveSeqRef = useRef<Record<string, number>>({});
  const autoSubmitTriggeredRef = useRef(false);

  const hydrateAttempt = useCallback((data: ExamAttemptViewDto) => {
    setAttemptData(data);
    if (data.mode === 'in_progress') {
      const nextMap: Record<string, LocalAnswerState> = {};
      for (const q of data.questions) {
        nextMap[q.questionId] = { selectedOptionIds: [], flagged: false };
      }
      for (const ans of data.answers) {
        nextMap[ans.questionId] = {
          selectedOptionIds: [...(ans.selectedOptionIds || [])],
          flagged: Boolean(ans.flagged),
        };
      }
      setAnswersMap(nextMap);
      setCurrentIndex(0);
      autoSubmitTriggeredRef.current = false;

      const serverMs = new Date(data.serverNow).getTime();
      const offset = Number.isNaN(serverMs) ? 0 : serverMs - Date.now();
      setClockOffsetMs(offset);
      const expiresMs = new Date(data.expiresAt).getTime();
      setRemainingMs(Number.isNaN(expiresMs) ? 0 : Math.max(0, expiresMs - (Date.now() + offset)));
    }
  }, []);

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await examsClient.getExamAttempt(attemptId);
      hydrateAttempt(data);
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      setError({
        message: apiErr?.message || 'امکان دریافت اطلاعات این تلاش آزمون وجود ندارد.',
        status: apiErr?.status,
      });
      setAttemptData(null);
    } finally {
      setLoading(false);
    }
  }, [attemptId, hydrateAttempt]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void loadAttempt();
  }, [authLoading, isAuthenticated, loadAttempt]);

  const handleFinalizeSubmit = useCallback(
    async (isAutoTimeout = false) => {
      if (submitting) return;
      setSubmitting(true);
      setConfirmModalOpen(false);
      setMobileNavigatorOpen(false);
      try {
        const finalized: FinalizedExamAttemptDto = await examsClient.submitExamAttempt(attemptId);
        setAttemptData(finalized);
        if (isAutoTimeout) {
          toast.info('زمان آزمون به پایان رسید و پاسخ‌های شما به‌صورت خودکار ثبت و تصحیح شد.');
        } else {
          toast.success('آزمون با موفقیت ثبت شد. کارنامه تحلیلی شما آماده است.');
        }
      } catch (err) {
        const apiErr = err as Error & { message?: string };
        toast.error(apiErr?.message || 'خطا در ثبت نهایی آزمون. در حال همگام‌سازی وضعیت...');
        await loadAttempt();
      } finally {
        setSubmitting(false);
      }
    },
    [attemptId, loadAttempt, submitting, toast]
  );

  // Live server-synced countdown timer for active attempts
  useEffect(() => {
    if (!attemptData || attemptData.mode !== 'in_progress') return;
    const expiresMs = new Date(attemptData.expiresAt).getTime();
    if (Number.isNaN(expiresMs)) return;

    const tick = () => {
      const left = Math.max(0, expiresMs - (Date.now() + clockOffsetMs));
      setRemainingMs(left);
      if (left <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        void handleFinalizeSubmit(true);
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [attemptData, clockOffsetMs, handleFinalizeSubmit]);

  // Escape handler for confirmation modal & mobile drawer
  useEffect(() => {
    if (!confirmModalOpen && !mobileNavigatorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmModalOpen(false);
        setMobileNavigatorOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmModalOpen, mobileNavigatorOpen]);

  const persistAnswer = useCallback(
    async (questionId: string, nextState: LocalAnswerState) => {
      const nextSeq = (saveSeqRef.current[questionId] || 0) + 1;
      saveSeqRef.current[questionId] = nextSeq;
      setSaveStatus('saving');
      setLastFailedQuestionId(null);

      try {
        await examsClient.saveAttemptAnswer(attemptId, {
          questionId,
          selectedOptionIds: nextState.selectedOptionIds,
          flagged: nextState.flagged,
        });
        if (saveSeqRef.current[questionId] === nextSeq) {
          setSaveStatus('saved');
        }
      } catch (err) {
        const apiErr = err as Error & { code?: string; status?: number };
        if (apiErr?.code === 'EXAM_TIME_EXPIRED' || apiErr?.code === 'ATTEMPT_ALREADY_SUBMITTED') {
          await loadAttempt();
          return;
        }
        if (saveSeqRef.current[questionId] === nextSeq) {
          setSaveStatus('error');
          setLastFailedQuestionId(questionId);
          toast.error('ذخیره پاسخ با خطا مواجه شد. لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
        }
      }
    },
    [attemptId, loadAttempt, toast]
  );

  const activeAttempt: ActiveExamAttemptDto | null =
    attemptData && attemptData.mode === 'in_progress' ? attemptData : null;

  const stats = useMemo(() => {
    if (!activeAttempt) {
      return { total: 0, answered: 0, unanswered: 0, flagged: 0 };
    }
    let answered = 0;
    let flagged = 0;
    for (const q of activeAttempt.questions) {
      const st = answersMap[q.questionId];
      if (st && st.selectedOptionIds.length > 0) answered += 1;
      if (st && st.flagged) flagged += 1;
    }
    const total = activeAttempt.questions.length;
    return { total, answered, unanswered: Math.max(0, total - answered), flagged };
  }, [activeAttempt, answersMap]);

  if (authLoading || loading) {
    return (
      <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center gap-3 px-4 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال بارگذاری جلسه آزمون...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-950">ورود به حساب کاربری الزامی است</h1>
          <p className="text-sm text-slate-600">
            برای ادامه آزمون یا مشاهده کارنامه، لطفاً وارد حساب کاربری خود شوید.
          </p>
          <Link
            href={`/login?redirect=${encodeURIComponent(`/exams/attempts/${attemptId}`)}`}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
          >
            <span>ورود به حساب</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  if (error || !attemptData) {
    return (
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 border border-rose-200">
            <FileWarning className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-950">امکان نمایش آزمون وجود ندارد</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {error?.message || 'این تلاش آزمون پیدا نشد یا به حساب کاربری شما تعلق ندارد.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void loadAttempt()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>تلاش مجدد</span>
            </button>
            <Link
              href="/account/exams"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>آزمون‌های من</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Finalized attempt -> render Analytical Scorecard directly
  if (attemptData.mode === 'finalized') {
    return <ExamScorecardView data={attemptData} />;
  }

  // Active Exam Room (mode === 'in_progress')
  const questions = attemptData.questions || [];
  const currentQuestion = questions[currentIndex] || questions[0];

  if (!currentQuestion) {
    return (
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <p className="text-sm font-bold text-slate-800">سوالی برای این آزمون یافت نشد.</p>
          <Link
            href={`/exams/${attemptData.examId}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700"
          >
            <span>بازگشت به جزئیات آزمون</span>
          </Link>
        </div>
      </div>
    );
  }

  const currentAnswer = answersMap[currentQuestion.questionId] || {
    selectedOptionIds: [],
    flagged: false,
  };
  const isMultiple = currentQuestion.type === 'multiple_choice';
  const isTimerWarning = remainingMs <= 5 * 60 * 1000;
  const isTimerCritical = remainingMs <= 60 * 1000;

  const handleOptionToggle = (optionId: string) => {
    if (submitting) return;
    const prevSelected = currentAnswer.selectedOptionIds;
    let nextSelected: string[];

    if (isMultiple) {
      nextSelected = prevSelected.includes(optionId)
        ? prevSelected.filter((id) => id !== optionId)
        : [...prevSelected, optionId];
    } else {
      nextSelected = [optionId];
    }

    const nextState: LocalAnswerState = {
      selectedOptionIds: nextSelected,
      flagged: currentAnswer.flagged,
    };

    setAnswersMap((prev) => ({ ...prev, [currentQuestion.questionId]: nextState }));
    void persistAnswer(currentQuestion.questionId, nextState);
  };

  const handleClearSelection = () => {
    if (submitting || currentAnswer.selectedOptionIds.length === 0) return;
    const nextState: LocalAnswerState = {
      selectedOptionIds: [],
      flagged: currentAnswer.flagged,
    };
    setAnswersMap((prev) => ({ ...prev, [currentQuestion.questionId]: nextState }));
    void persistAnswer(currentQuestion.questionId, nextState);
  };

  const handleToggleFlag = () => {
    if (submitting) return;
    const nextState: LocalAnswerState = {
      selectedOptionIds: currentAnswer.selectedOptionIds,
      flagged: !currentAnswer.flagged,
    };
    setAnswersMap((prev) => ({ ...prev, [currentQuestion.questionId]: nextState }));
    void persistAnswer(currentQuestion.questionId, nextState);
  };

  const handleRetrySave = () => {
    const qId = lastFailedQuestionId || currentQuestion.questionId;
    const state = answersMap[qId];
    if (state) {
      void persistAnswer(qId, state);
    }
  };

  const renderQuestionNavigatorGrid = (onSelect?: () => void) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-extrabold text-slate-900">نقشه سوالات</span>
        <span className="font-semibold text-slate-500 tabular-nums">
          {formatPersianCount(stats.answered)} از {formatPersianCount(stats.total)} پاسخ‌داده
        </span>
      </div>

      {/* Legend */}
      <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-600 shrink-0" />
          <span>پاسخ‌داده‌شده</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-slate-300 bg-white shrink-0" />
          <span>بی‌پاسخ</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-amber-400 shrink-0" />
          <span>نشان‌گذاری‌شده</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-indigo-600 ring-2 ring-indigo-200 shrink-0" />
          <span>سوال فعلی</span>
        </span>
      </div>

      {/* Numbered Tiles */}
      <div className="grid grid-cols-5 gap-2 tabular-nums">
        {questions.map((q, idx) => {
          const st = answersMap[q.questionId];
          const isCurrent = idx === currentIndex;
          const isAnswered = Boolean(st && st.selectedOptionIds.length > 0);
          const isFlagged = Boolean(st && st.flagged);

          let tileClass =
            'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50';
          if (isCurrent) {
            tileClass = 'border-indigo-600 bg-indigo-600 text-white ring-2 ring-indigo-200';
          } else if (isFlagged) {
            tileClass =
              'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100';
          } else if (isAnswered) {
            tileClass =
              'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700';
          }

          return (
            <button
              key={q.questionId}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                if (onSelect) onSelect();
              }}
              aria-label={`سوال ${idx + 1}${isAnswered ? ' پاسخ‌داده‌شده' : ' بی‌پاسخ'}${isFlagged ? ' نشان‌گذاری‌شده' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative h-10 rounded-xl border text-xs font-extrabold flex items-center justify-center transition-colors ${tileClass}`}
            >
              <span>{formatPersianCount(idx + 1)}</span>
              {isFlagged && (
                <Flag
                  className={`h-2.5 w-2.5 absolute top-1 left-1 ${
                    isCurrent ? 'text-amber-300' : 'text-amber-600'
                  }`}
                />
              )}
              {isAnswered && !isCurrent && !isFlagged && (
                <Check className="h-2.5 w-2.5 absolute bottom-1 left-1 text-white/90" />
              )}
            </button>
          );
        })}
      </div>

      {/* Progress Summary */}
      <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
        <div className="flex items-center justify-between text-slate-600 tabular-nums">
          <span>بی‌پاسخ باقی‌مانده:</span>
          <strong className="text-slate-900">{formatPersianCount(stats.unanswered)}</strong>
        </div>
        <div className="flex items-center justify-between text-slate-600 tabular-nums">
          <span>نشان‌گذاری برای مرور:</span>
          <strong className="text-amber-700">{formatPersianCount(stats.flagged)}</strong>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          setMobileNavigatorOpen(false);
          setConfirmModalOpen(true);
        }}
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60"
      >
        <Send className="h-3.5 w-3.5" />
        <span>ثبت نهایی آزمون</span>
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col">
      {/* Sticky Distraction-Free Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md text-slate-900 border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Exam Title & Course */}
          <div className="min-w-0 flex items-center gap-3">
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                {attemptData.examTitle}
              </h1>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                {attemptData.courseTitle} · تلاش {formatPersianCount(attemptData.attemptNumber)}
              </p>
            </div>
          </div>

          {/* Live Server-Synced Timer + Answered Counter + Submit */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Answered Counter (desktop/tablet) */}
            <div className="hidden md:flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 tabular-nums">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                {formatPersianCount(stats.answered)} از {formatPersianCount(stats.total)}
              </span>
            </div>

            {/* Countdown Timer */}
            <div
              role="timer"
              aria-live={isTimerCritical ? 'assertive' : 'off'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-black font-mono tabular-nums border transition-colors ${
                isTimerCritical
                  ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
                  : isTimerWarning
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
              dir="ltr"
            >
              {isTimerWarning ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 shrink-0" />
              )}
              <span>{formatCountdownMs(remainingMs)}</span>
            </div>

            {/* Mobile Navigator Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileNavigatorOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="باز کردن نقشه سوالات"
            >
              <LayoutGrid className="h-4 w-4 text-indigo-600" />
              <span className="hidden sm:inline tabular-nums">
                {formatPersianCount(stats.answered)}/{formatPersianCount(stats.total)}
              </span>
            </button>

            {/* Final Submit Button */}
            <button
              type="button"
              onClick={() => setConfirmModalOpen(true)}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-extrabold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>ثبت نهایی</span>
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Body: Main Question Canvas + Fixed Desktop Side Navigator */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 lg:py-8">
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* Active Question Card */}
          <div className="flex-1 min-w-0 w-full space-y-5">
            <article className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              {/* Card Header */}
              <div className="px-5 sm:px-6 py-4 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center rounded-lg bg-indigo-600 px-2.5 py-1 font-extrabold text-white tabular-nums">
                    سوال {formatPersianCount(currentIndex + 1)} از{' '}
                    {formatPersianCount(questions.length)}
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600">
                    {EXAM_QUESTION_TYPE_LABELS[currentQuestion.type]}
                  </span>
                  <span className="text-slate-500 font-medium tabular-nums">
                    ({formatPersianNumber(currentQuestion.points, 2)} امتیاز)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Auto-save indicator */}
                  <div className="text-[11px] font-semibold flex items-center gap-1">
                    {saveStatus === 'saving' && (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>در حال ذخیره...</span>
                      </span>
                    )}
                    {saveStatus === 'saved' && (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>ذخیره شد</span>
                      </span>
                    )}
                    {saveStatus === 'error' && (
                      <button
                        type="button"
                        onClick={handleRetrySave}
                        className="inline-flex items-center gap-1 text-rose-700 hover:underline"
                      >
                        <CloudOff className="h-3.5 w-3.5" />
                        <span>خطا — تلاش مجدد</span>
                      </button>
                    )}
                  </div>

                  {/* Flag Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleFlag}
                    aria-pressed={currentAnswer.flagged}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      currentAnswer.flagged
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:text-amber-800'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>{currentAnswer.flagged ? 'نشان‌گذاری‌شده' : 'نشان‌گذاری برای مرور'}</span>
                  </button>
                </div>
              </div>

              {/* Prompt & Optional Code Snippet */}
              <div className="p-5 sm:p-7 space-y-5">
                <div className="text-base sm:text-lg font-bold text-slate-950 leading-8 whitespace-pre-line">
                  {currentQuestion.prompt}
                </div>

                {currentQuestion.codeSnippet && currentQuestion.codeSnippet.code && (
                  <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d131a]">
                    <div
                      className="px-3.5 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400"
                      dir="ltr"
                    >
                      <span>{currentQuestion.codeSnippet.language}</span>
                    </div>
                    <CodeSyntaxHighlighter
                      code={currentQuestion.codeSnippet.code}
                      language={currentQuestion.codeSnippet.language}
                      maxHeightClass="max-h-[380px] overflow-auto techa-dark-scrollbar"
                    />
                  </div>
                )}

                {isMultiple && (
                  <p className="text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200/80 rounded-xl px-3.5 py-2">
                    این سوال چندگزینه‌ای است؛ می‌توانید بیش از یک گزینه صحیح را انتخاب کنید.
                  </p>
                )}

                {/* Interactive Options */}
                <fieldset className="space-y-2.5">
                  <legend className="sr-only">گزینه‌های سوال {currentIndex + 1}</legend>
                  {currentQuestion.options.map((option, optIdx) => {
                    const checked = currentAnswer.selectedOptionIds.includes(option.id);
                    const inputId = `q-${currentQuestion.questionId}-opt-${optIdx}`;
                    return (
                      <label
                        key={option.id}
                        htmlFor={inputId}
                        className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-all ${
                          checked
                            ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600 text-slate-950'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <input
                          id={inputId}
                          type={isMultiple ? 'checkbox' : 'radio'}
                          name={`question-${currentQuestion.questionId}`}
                          checked={checked}
                          onChange={() => handleOptionToggle(option.id)}
                          disabled={submitting}
                          className="mt-1 h-4 w-4 accent-indigo-600 shrink-0 cursor-pointer"
                        />
                        <span className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-line font-medium flex-1">
                          {option.text}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>

                {/* Clear Selection Helper (useful especially with negative marking) */}
                {currentAnswer.selectedOptionIds.length > 0 && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-700 transition-colors"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      <span>پاک کردن پاسخ این سوال</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Prev / Next Footer Controls */}
              <div className="px-5 sm:px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>سوال قبلی</span>
                </button>

                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((idx) => Math.min(questions.length - 1, idx + 1))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-slate-800 transition-colors"
                  >
                    <span>سوال بعدی</span>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmModalOpen(true)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
                  >
                    <Send className="h-4 w-4" />
                    <span>ثبت نهایی آزمون</span>
                  </button>
                )}
              </div>
            </article>

            {attemptData.negativeMarkingRatio > 0 && (
              <p className="text-xs text-slate-500 px-1">
                توجه: این آزمون دارای نمره منفی است (ضریب{' '}
                {formatPersianNumber(attemptData.negativeMarkingRatio, 2)}). سوالات بی‌پاسخ بدون
                کسر امتیاز محاسبه می‌شوند.
              </p>
            )}
          </div>

          {/* Desktop Fixed Side Question Navigator */}
          <aside
            aria-label="ناوبری سوالات آزمون"
            className="hidden lg:block w-72 shrink-0 sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            {renderQuestionNavigatorGrid()}
          </aside>
        </div>
      </main>

      {/* Mobile Collapsible Bottom Drawer Navigator */}
      {mobileNavigatorOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="نقشه سوالات آزمون"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileNavigatorOpen(false)}
          />
          <div className="relative z-10 max-h-[82dvh] overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl border-t border-slate-200">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <span className="text-sm font-extrabold text-slate-950">نقشه سوالات آزمون</span>
              <button
                type="button"
                onClick={() => setMobileNavigatorOpen(false)}
                aria-label="بستن نقشه سوالات"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderQuestionNavigatorGrid(() => setMobileNavigatorOpen(false))}
          </div>
        </div>
      )}

      {/* Custom Submit Confirmation Modal (Zero window.confirm) */}
      {confirmModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-submit-confirm-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => !submitting && setConfirmModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h2
                  id="exam-submit-confirm-title"
                  className="text-base font-extrabold text-slate-950"
                >
                  تایید ثبت نهایی آزمون
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setConfirmModalOpen(false)}
                aria-label="بستن"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <p>
                پس از ثبت نهایی، امکان ویرایش پاسخ‌ها وجود نخواهد داشت و کارنامه تحلیلی شما بلافاصله
                محاسبه می‌شود.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">سوالات پاسخ‌داده‌شده:</span>
                  <strong className="text-emerald-700">
                    {formatPersianCount(stats.answered)} از {formatPersianCount(stats.total)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">سوالات بی‌پاسخ:</span>
                  <strong className={stats.unanswered > 0 ? 'text-rose-700' : 'text-slate-900'}>
                    {formatPersianCount(stats.unanswered)} سوال
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">سوالات نشان‌گذاری‌شده برای مرور:</span>
                  <strong className={stats.flagged > 0 ? 'text-amber-700' : 'text-slate-900'}>
                    {formatPersianCount(stats.flagged)} سوال
                  </strong>
                </div>
              </div>

              {(stats.unanswered > 0 || stats.flagged > 0) && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  شما هنوز{' '}
                  {stats.unanswered > 0
                    ? `${formatPersianCount(stats.unanswered)} سوال بی‌پاسخ`
                    : ''}
                  {stats.unanswered > 0 && stats.flagged > 0 ? ' و ' : ''}
                  {stats.flagged > 0
                    ? `${formatPersianCount(stats.flagged)} سوال نشان‌گذاری‌شده`
                    : ''}{' '}
                  دارید. آیا از ثبت نهایی اطمینان دارید؟
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmModalOpen(false)}
                disabled={submitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                بازگشت به آزمون
              </button>
              <button
                type="button"
                onClick={() => void handleFinalizeSubmit(false)}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>در حال تصحیح...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>بله، ثبت نهایی شود</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
