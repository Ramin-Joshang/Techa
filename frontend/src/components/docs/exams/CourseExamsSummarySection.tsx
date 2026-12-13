'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CourseExamSummaryItemDto, CourseExamsSummaryDto } from '@techa/shared';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Hourglass,
  Lock,
  Play,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  EXAM_TYPE_META,
  examsClient,
  formatCooldownRemaining,
  formatPersianNumber,
} from '../../../lib/exams-client';
import { formatPersianCount } from '../../../lib/format-duration';

interface CourseExamsSummarySectionProps {
  courseSlug: string;
  courseTitle: string;
}

export default function CourseExamsSummarySection({
  courseSlug,
  courseTitle,
}: CourseExamsSummarySectionProps) {
  const { user, isLoading: authLoading } = useAuth();
  const [summary, setSummary] = useState<CourseExamsSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoading(true);
    examsClient
      .getCourseExamsSummary(courseSlug)
      .then((res) => {
        if (!cancelled) setSummary(res);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courseSlug, user?.id, authLoading]);

  if (loading || !summary || summary.totalCount === 0) {
    return null;
  }

  const passedPercent =
    summary.totalCount > 0 ? Math.round((summary.passedCount / summary.totalCount) * 100) : 0;

  return (
    <section
      aria-label={`آزمون‌های دوره ${courseTitle}`}
      className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs"
    >
      {/* Header Banner */}
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-l from-emerald-50/50 via-white to-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#042A1B] text-[#7AE36A] shrink-0">
                <ClipboardCheck className="h-4.5 w-4.5" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-950">آزمون‌های این دوره</h2>
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <Sparkles className="h-3 w-3 text-emerald-600" />
                <span>زمان‌دار + کارنامه تحلیلی</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
              {summary.chapterExamsCount > 0 && (
                <span>{formatPersianCount(summary.chapterExamsCount)} آزمون پایان فصل</span>
              )}
              {summary.chapterExamsCount > 0 && summary.finalExamsCount > 0 && (
                <span className="text-slate-300" aria-hidden="true">·</span>
              )}
              {summary.finalExamsCount > 0 && (
                <span>{formatPersianCount(summary.finalExamsCount)} آزمون جامع</span>
              )}
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>مجموع {formatPersianCount(summary.totalQuestionsCount)} سوال استاندارد</span>
            </div>
          </div>

          {summary.isPurchased ? (
            <div className="sm:w-56 shrink-0 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                <span className="font-semibold text-slate-600">
                  {formatPersianCount(summary.passedCount)} از{' '}
                  {formatPersianCount(summary.totalCount)} آزمون قبول‌شده
                </span>
                <span className="font-extrabold text-emerald-700">
                  {formatPersianCount(passedPercent)}٪
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, passedPercent))}%` }}
                />
              </div>
            </div>
          ) : (
            <a
              href="#course-purchase"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#042A1B] px-4 py-2.5 text-xs font-bold text-[#7AE36A] hover:bg-[#063c27] transition-colors shrink-0 whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>خرید دوره و دسترسی به آزمون‌ها</span>
            </a>
          )}
        </div>
      </div>

      {/* Compact Exam List */}
      <div className="divide-y divide-slate-100">
        {summary.exams.map((exam) => (
          <ExamRow
            key={exam.id}
            exam={exam}
            isPurchased={summary.isPurchased}
          />
        ))}
      </div>
    </section>
  );
}

function ExamRow({
  exam,
  isPurchased,
}: {
  exam: CourseExamSummaryItemDto;
  isPurchased: boolean;
}) {
  const typeMeta = EXAM_TYPE_META[exam.examType];
  const cooldownText = isPurchased ? formatCooldownRemaining(exam.cooldownEndsAt) : null;
  const hasActiveAttempt = Boolean(isPurchased && exam.inProgressAttemptId);

  let statusBadge: React.ReactNode = null;
  if (!isPurchased || exam.locked) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
        <Lock className="h-3 w-3 text-slate-400" />
        <span>مخصوص دانشجویان دوره</span>
      </span>
    );
  } else if (hasActiveAttempt) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
        <Clock className="h-3 w-3 text-amber-600" />
        <span>در حال برگزاری</span>
      </span>
    );
  } else if (exam.passed) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 tabular-nums">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        <span>
          قبول‌شده ({formatPersianNumber(exam.bestScorePercent ?? 0, 1)}٪)
        </span>
      </span>
    );
  } else if (exam.isLockedByProgress) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 tabular-nums">
        <Lock className="h-3 w-3 text-slate-500" />
        <span>قفل تا تکمیل {formatPersianCount(exam.minCourseProgressPercent)}٪ درس</span>
      </span>
    );
  } else if (cooldownText) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 tabular-nums">
        <Hourglass className="h-3 w-3 text-sky-600" />
        <span>انتظار: {cooldownText}</span>
      </span>
    );
  } else if (typeof exam.bestScorePercent === 'number') {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 tabular-nums">
        <Award className="h-3 w-3 text-rose-600" />
        <span>بهترین نمره: {formatPersianNumber(exam.bestScorePercent, 1)}٪</span>
      </span>
    );
  } else {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
        <Play className="h-3 w-3 text-emerald-600" />
        <span>آماده شرکت</span>
      </span>
    );
  }

  return (
    <div className="px-5 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
          >
            {typeMeta.shortLabel}
          </span>
          {exam.chapterTitle && (
            <span className="text-[11px] font-medium text-slate-500 truncate max-w-[240px]">
              فصل: {exam.chapterTitle}
            </span>
          )}
        </div>

        <h3 className="text-sm font-extrabold text-slate-900 leading-snug">{exam.title}</h3>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
          <span>{formatPersianCount(exam.questionCount)} سوال</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>{formatPersianCount(exam.durationMinutes)} دقیقه</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>حد نصاب قبولی: {formatPersianCount(exam.passingScorePercent)}٪</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {statusBadge}

        {isPurchased && !exam.locked ? (
          hasActiveAttempt ? (
            <Link
              href={`/exams/attempts/${exam.inProgressAttemptId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
            >
              <span>ادامه آزمون</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link
              href={`/exams/${exam.id}`}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                exam.passed
                  ? 'border border-slate-200 bg-white text-slate-800 hover:border-emerald-400 hover:text-emerald-800'
                  : 'bg-[#042A1B] text-[#7AE36A] hover:bg-[#053723]'
              }`}
            >
              <span>
                {exam.passed
                  ? 'مشاهده کارنامه'
                  : exam.isLockedByProgress || cooldownText
                    ? 'جزئیات آزمون'
                    : 'شروع آزمون'}
              </span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          )
        ) : (
          <a
            href="#course-purchase"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-800 transition-colors whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            <span>بازگشایی</span>
          </a>
        )}
      </div>
    </div>
  );
}
