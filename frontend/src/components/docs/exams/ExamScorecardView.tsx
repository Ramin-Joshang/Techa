'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ExamQuestionReviewItemDto, FinalizedExamAttemptDto } from '@techa/shared';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  HelpCircle,
  Lock,
  MinusCircle,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import CodeSyntaxHighlighter from '../content/CodeSyntaxHighlighter';
import {
  EXAM_QUESTION_TYPE_LABELS,
  EXAM_REVIEW_POLICY_META,
  EXAM_TYPE_META,
  formatExamDurationSeconds,
  formatJalaliDateTime,
  formatPersianNumber,
} from '../../../lib/exams-client';
import { formatPersianCount } from '../../../lib/format-duration';

interface ExamScorecardViewProps {
  data: FinalizedExamAttemptDto;
}

type ReviewFilter = 'all' | 'wrong' | 'unanswered' | 'flagged';

export default function ExamScorecardView({ data }: ExamScorecardViewProps) {
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');

  const typeMeta = EXAM_TYPE_META[data.examType];
  const reviewMeta = EXAM_REVIEW_POLICY_META[data.reviewPolicy];

  const reviewCounts = useMemo(() => {
    const items = data.questionReviews || [];
    return {
      all: items.length,
      wrong: items.filter((q) => !q.isCorrect && !q.isUnanswered).length,
      unanswered: items.filter((q) => q.isUnanswered).length,
      flagged: items.filter((q) => q.flagged).length,
    };
  }, [data.questionReviews]);

  const filteredReviews = useMemo(() => {
    const items = data.questionReviews || [];
    if (reviewFilter === 'wrong') return items.filter((q) => !q.isCorrect && !q.isUnanswered);
    if (reviewFilter === 'unanswered') return items.filter((q) => q.isUnanswered);
    if (reviewFilter === 'flagged') return items.filter((q) => q.flagged);
    return items;
  }, [data.questionReviews, reviewFilter]);

  return (
    <div className="min-h-dvh bg-slate-50">
      {/* Top Compact Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href={`/docs/${data.courseSlug}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-800 transition-colors shrink-0"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>بازگشت به دوره</span>
            </Link>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
              کارنامه تحلیلی: {data.examTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/account/exams"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>همه کارنامه‌ها</span>
            </Link>
            {data.canRetake && !data.student && (
              <Link
                href={`/exams/${data.examId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>تلاش مجدد</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Admin Inspection Banner (shown only when an admin opens a student's scorecard) */}
        {data.student && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
              <UserCheck className="h-[18px] w-[18px] text-emerald-700 shrink-0" />
              <span className="font-bold">نمای مدیریت — کارنامه دانشجو:</span>
              <span className="font-extrabold">{data.student.fullName}</span>
              <span className="font-mono text-xs text-emerald-800" dir="ltr">
                ({data.student.phoneMasked})
              </span>
            </div>
            <Link
              href={`/admin/exams/${data.examId}/analytics`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>بازگشت به تحلیل‌های آزمون</span>
            </Link>
          </div>
        )}

        {/* Pass / Fail Hero Banner */}
        <section
          className={`rounded-2xl overflow-hidden border shadow-sm ${
            data.passed
              ? 'border-emerald-200 bg-gradient-to-l from-emerald-50/85 via-white to-slate-50 text-slate-900'
              : 'border-rose-200 bg-gradient-to-l from-rose-50/85 via-white to-slate-50 text-slate-900'
          }`}
        >
          <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-bold text-indigo-700">
                  <span>{typeMeta.shortLabel}</span>
                </span>
                <span className="text-slate-500 tabular-nums">
                  تلاش {formatPersianCount(data.attemptNumber)}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500 tabular-nums">
                  ثبت: {formatJalaliDateTime(data.submittedAt)}
                </span>
                {data.autoSubmittedByTimeout && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    <Clock className="h-3 w-3" />
                    <span>ثبت خودکار با اتمام زمان</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {data.passed ? (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 border border-emerald-200 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 border border-rose-200 text-rose-700">
                    <XCircle className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <h1 className="text-xl sm:text-2xl font-black leading-snug text-slate-900">
                    {data.passed
                      ? 'تبریک! شما در این آزمون قبول شدید'
                      : 'نمره شما به حد نصاب قبولی نرسید'}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    {data.examTitle} — دوره {data.courseTitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {data.canRetake && !data.student && (
                  <Link
                    href={`/exams/${data.examId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-700 shadow-sm transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>شرکت مجدد در آزمون</span>
                  </Link>
                )}
                <Link
                  href={`/docs/${data.courseSlug}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 transition-colors"
                >
                  <BookOpen className="h-4 w-4 text-slate-500" />
                  <span>مرور سرفصل‌های دوره</span>
                </Link>
              </div>
            </div>

            {/* Score Summary Box */}
            <div className="lg:w-72 shrink-0 rounded-2xl border border-slate-200 bg-white shadow-sm p-5 space-y-3 tabular-nums">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">نمره نهایی شما</span>
                <span
                  className={`text-4xl font-black tracking-tight ${
                    data.passed ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {formatPersianNumber(data.scorePercent, 1)}٪
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    data.passed ? 'bg-emerald-600' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, data.scorePercent))}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-700">
                <div>
                  <span className="block text-slate-400">امتیاز کسب‌شده</span>
                  <span className="font-bold">
                    {formatPersianNumber(data.earnedPoints, 2)} از{' '}
                    {formatPersianNumber(data.totalPoints, 2)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-400">حد نصاب قبولی</span>
                  <span className="font-bold">{formatPersianCount(data.passingScorePercent)}٪</span>
                </div>
                <div className="col-span-2 pt-1 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-slate-500">مدت زمان صرف‌شده</span>
                  <span className="font-bold">{formatExamDurationSeconds(data.timeSpentSeconds)}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Breakdown Stat Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
          <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>پاسخ‌های صحیح</span>
            </div>
            <p className="text-2xl font-black text-slate-950">
              {formatPersianCount(data.correctCount)}
            </p>
          </div>

          <div className="rounded-2xl border border-rose-200/80 bg-white p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>پاسخ‌های اشتباه</span>
            </div>
            <p className="text-2xl font-black text-slate-950">
              {formatPersianCount(data.wrongCount)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <MinusCircle className="h-4 w-4 shrink-0 text-slate-400" />
              <span>بی‌پاسخ (نزده)</span>
            </div>
            <p className="text-2xl font-black text-slate-950">
              {formatPersianCount(data.unansweredCount)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <HelpCircle className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>مجموع سوالات</span>
            </div>
            <p className="text-2xl font-black text-slate-950">
              {formatPersianCount(data.totalQuestionsCount)}
            </p>
          </div>
        </section>

        {/* Analytical Topic / Lesson Breakdown Card */}
        {data.lessonBreakdown && data.lessonBreakdown.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                  <BarChart3 className="h-[18px] w-[18px] text-indigo-600" />
                  <span>تحلیل عملکرد بر اساس درس و مبحث</span>
                </h2>
                <p className="text-xs text-slate-500">
                  مباحث از ضعیف‌ترین به قوی‌ترین مرتب شده‌اند تا سریع‌تر نقاط نیاز به مرور را بشناسید.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {data.lessonBreakdown.map((item, idx) => {
                const isWeak = item.accuracyPercent < 60;
                const isMid = item.accuracyPercent >= 60 && item.accuracyPercent < 80;
                const barClass = isWeak
                  ? 'bg-rose-500'
                  : isMid
                    ? 'bg-amber-500'
                    : 'bg-emerald-600';
                const textClass = isWeak
                  ? 'text-rose-700'
                  : isMid
                    ? 'text-amber-700'
                    : 'text-emerald-700';

                return (
                  <div
                    key={item.lessonId || `general-${idx}`}
                    className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {item.lessonTitle}
                          </span>
                          {isWeak && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700 shrink-0">
                              <AlertTriangle className="h-3 w-3" />
                              <span>نیاز به مرور</span>
                            </span>
                          )}
                        </div>
                        <span className={`text-xs font-extrabold tabular-nums shrink-0 ${textClass}`}>
                          {formatPersianNumber(item.accuracyPercent, 0)}٪ (
                          {formatPersianCount(item.correctQuestions)} از{' '}
                          {formatPersianCount(item.totalQuestions)})
                        </span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
                          style={{ width: `${Math.min(100, Math.max(0, item.accuracyPercent))}%` }}
                        />
                      </div>
                    </div>

                    {item.lessonSlug && (
                      <Link
                        href={`/docs/${data.courseSlug}/${item.lessonSlug}`}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors shrink-0 whitespace-nowrap ${
                          isWeak
                            ? 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                            : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-800'
                        }`}
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>مرور این درس</span>
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Question-by-Question Review Section */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <Award className="h-5 w-5 text-emerald-700" />
              <span>بررسی سوال‌به‌سوال و پاسخ‌نامه تشریحی</span>
            </h2>

            {data.reviewVisible && data.questionReviews.length > 0 && (
              <div
                role="tablist"
                aria-label="فیلتر مرور سوالات"
                className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 bg-white p-1 self-start tabular-nums"
              >
                {(
                  [
                    { key: 'all', label: `همه (${formatPersianCount(reviewCounts.all)})` },
                    { key: 'wrong', label: `اشتباه (${formatPersianCount(reviewCounts.wrong)})` },
                    {
                      key: 'unanswered',
                      label: `بی‌پاسخ (${formatPersianCount(reviewCounts.unanswered)})`,
                    },
                    {
                      key: 'flagged',
                      label: `نشان‌دار (${formatPersianCount(reviewCounts.flagged)})`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = reviewFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setReviewFilter(tab.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!data.reviewVisible ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3 shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                <Lock className="h-[22px] w-[22px]" />
              </div>
              <h3 className="text-base font-extrabold text-slate-950">{reviewMeta.label}</h3>
              <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                {data.reviewLockedReason || reviewMeta.description}
              </p>
              {data.canRetake && !data.student && (
                <div className="pt-2">
                  <Link
                    href={`/exams/${data.examId}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>بازگشت به صفحه آزمون برای تلاش مجدد</span>
                  </Link>
                </div>
              )}
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              هیچ سوالی با این فیلتر وجود ندارد.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReviews.map((question) => (
                <QuestionReviewCard
                  key={question.questionId}
                  question={question}
                  courseSlug={data.courseSlug}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function QuestionReviewCard({
  question,
  courseSlug,
}: {
  question: ExamQuestionReviewItemDto;
  courseSlug: string;
}) {
  const selectedSet = new Set(question.selectedOptionIds || []);
  const correctSet = new Set(question.correctOptionIds || []);

  const statusMeta = question.isCorrect
    ? {
        label: 'پاسخ صحیح',
        icon: CheckCircle2,
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      }
    : question.isUnanswered
      ? {
          label: 'بی‌پاسخ',
          icon: MinusCircle,
          className: 'bg-slate-100 text-slate-700 border-slate-200',
        }
      : {
          label: 'پاسخ اشتباه',
          icon: XCircle,
          className: 'bg-rose-50 text-rose-800 border-rose-200',
        };
  const StatusIcon = statusMeta.icon;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      {/* Question Header */}
      <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-2.5 py-1 font-extrabold text-white tabular-nums">
            سوال {formatPersianCount(question.order)}
          </span>
          <span className="text-slate-500 font-medium">
            {EXAM_QUESTION_TYPE_LABELS[question.type]}
          </span>
          {question.flagged && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              <Flag className="h-3 w-3" />
              <span>نشان‌گذاری‌شده</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span className="text-xs font-bold text-slate-600">
            امتیاز: {formatPersianNumber(question.earnedPoints, 2)} از{' '}
            {formatPersianNumber(question.points, 2)}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${statusMeta.className}`}
          >
            <StatusIcon className="h-3.5 w-3.5" />
            <span>{statusMeta.label}</span>
          </span>
        </div>
      </div>

      {/* Question Body */}
      <div className="p-5 space-y-4">
        <p className="text-sm sm:text-[15px] font-bold text-slate-950 leading-7 whitespace-pre-line">
          {question.prompt}
        </p>

        {question.codeSnippet && question.codeSnippet.code && (
          <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d131a]">
            <div
              className="px-3.5 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400"
              dir="ltr"
            >
              <span>{question.codeSnippet.language}</span>
            </div>
            <CodeSyntaxHighlighter
              code={question.codeSnippet.code}
              language={question.codeSnippet.language}
              maxHeightClass="max-h-[360px] overflow-auto techa-dark-scrollbar"
            />
          </div>
        )}

        {/* Options Review */}
        <div className="space-y-2">
          {question.options.map((opt) => {
            const isSelected = selectedSet.has(opt.id);
            const isCorrect = correctSet.has(opt.id);

            let rowClass = 'border-slate-200 bg-white text-slate-700';
            if (isCorrect) {
              rowClass = 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-semibold';
            } else if (isSelected && !isCorrect) {
              rowClass = 'border-rose-300 bg-rose-50/70 text-rose-950 font-semibold';
            }

            return (
              <div
                key={opt.id}
                className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 ${rowClass}`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : isSelected ? (
                    <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-300 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed whitespace-pre-line">{opt.text}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-bold">
                  {isSelected && (
                    <span
                      className={`rounded-md px-2 py-0.5 ${
                        isCorrect
                          ? 'bg-emerald-700 text-white'
                          : 'bg-rose-700 text-white'
                      }`}
                    >
                      انتخاب شما
                    </span>
                  )}
                  {isCorrect && (
                    <span className="rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 px-2 py-0.5">
                      پاسخ صحیح
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Explanation & Linked Lesson */}
        {(question.explanation || question.lessonSlug) && (
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 space-y-2.5">
            {question.explanation && (
              <div className="space-y-1">
                <p className="text-xs font-extrabold text-slate-900">پاسخ تشریحی:</p>
                <p className="text-xs sm:text-[13px] text-slate-700 leading-7 whitespace-pre-line">
                  {question.explanation}
                </p>
              </div>
            )}

            {question.lessonSlug && (
              <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-200/70 text-xs">
                <span className="text-slate-500">
                  درس مرتبط:{' '}
                  <strong className="text-slate-800">{question.lessonTitle || 'مشاهده درس'}</strong>
                </span>
                <Link
                  href={`/docs/${courseSlug}/${question.lessonSlug}`}
                  className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-800 shrink-0"
                >
                  <span>مرور این درس</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
