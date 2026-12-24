'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AccountExamItemDto, AccountExamsResponseDto } from '@techa/shared';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Hourglass,
  Play,
  RefreshCw,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import {
  EXAM_TYPE_META,
  examsClient,
  formatCooldownRemaining,
  formatExamDurationSeconds,
  formatJalaliDateTime,
  formatPersianNumber,
} from '../../../lib/exams-client';
import { formatPersianCount } from '../../../lib/format-duration';

type StatusFilter = 'all' | 'passed' | 'failed' | 'in_progress' | 'not_started';

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'همه' },
  { key: 'passed', label: 'قبول‌شده' },
  { key: 'failed', label: 'مردود' },
  { key: 'in_progress', label: 'در حال برگزاری' },
  { key: 'not_started', label: 'شروع‌نشده' },
];

export default function AccountExamsPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [courseFilter, setCourseFilter] = useState<string>('');
  const [data, setData] = useState<AccountExamsResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null);

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await examsClient.getAccountExams({
        courseId: courseFilter || undefined,
        status: statusFilter,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'امکان دریافت لیست آزمون‌ها وجود ندارد.');
    } finally {
      setLoading(false);
    }
  }, [courseFilter, statusFilter]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const summary = data?.summary;
  const items = data?.items || [];
  const courses = data?.courses || [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          آزمون‌ها و کارنامه‌ها
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          آزمون‌های فصلی و جامع دوره‌های ثبت‌نام‌شده، نتایج تلاش‌ها و دسترسی سریع به کارنامه تحلیلی.
        </p>
      </header>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>آزمون‌های قبول‌شده</span>
          </div>
          <p className="text-2xl font-black text-slate-950">
            {loading || !summary
              ? '—'
              : `${formatPersianCount(summary.passedExamsCount)} از ${formatPersianCount(summary.totalExams)}`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-700">
            <Target className="h-4 w-4 shrink-0" />
            <span>میانگین بهترین نمره</span>
          </div>
          <p className="text-2xl font-black text-slate-950">
            {loading || !summary
              ? '—'
              : `${formatPersianNumber(summary.averageBestScorePercent, 1)}٪`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Award className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>کل تلاش‌های ثبت‌شده</span>
          </div>
          <p className="text-2xl font-black text-slate-950">
            {loading || !summary ? '—' : formatPersianCount(summary.totalAttemptsCount)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
            <Clock className="h-4 w-4 shrink-0" />
            <span>آزمون‌های در حال برگزاری</span>
          </div>
          <p className="text-2xl font-black text-slate-950">
            {loading || !summary ? '—' : formatPersianCount(summary.inProgressCount)}
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="فیلتر وضعیت آزمون"
          className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 bg-white p-1 self-start"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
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

        {courses.length > 0 && (
          <div className="w-full md:w-64">
            <label htmlFor="account-exams-course-filter" className="sr-only">
              فیلتر بر اساس دوره
            </label>
            <select
              id="account-exams-course-filter"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            >
              <option value="">همه دوره‌های من</option>
              {courses.map((course) => (
                <option key={course.courseId} value={course.courseId}>
                  {course.courseTitle}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Exam List Content */}
      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadExams()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center">
          <ClipboardCheck className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {statusFilter !== 'all' || courseFilter
              ? 'آزمونی با این فیلتر پیدا نشد'
              : 'هنوز آزمونی در دوره‌های ثبت‌نام‌شده شما منتشر نشده است'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {statusFilter !== 'all' || courseFilter
              ? 'فیلتر وضعیت یا دوره را تغییر دهید.'
              : 'پس از ثبت‌نام در دوره‌های دارای آزمون، فهرست آزمون‌ها و کارنامه‌های شما در اینجا نمایش داده می‌شود.'}
          </p>
          {statusFilter === 'all' && !courseFilter && (
            <Link
              href="/account/courses"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <span>مشاهده دوره‌های من</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <AccountExamCard
              key={item.examId}
              item={item}
              expanded={expandedExamId === item.examId}
              onToggleExpand={() =>
                setExpandedExamId((prev) => (prev === item.examId ? null : item.examId))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AccountExamCard({
  item,
  expanded,
  onToggleExpand,
}: {
  item: AccountExamItemDto;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const typeMeta = EXAM_TYPE_META[item.examType];
  const cooldownText = formatCooldownRemaining(item.cooldownEndsAt);

  let statusBadge: React.ReactNode;
  if (item.status === 'in_progress') {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
        <Clock className="h-3.5 w-3.5" />
        <span>در حال برگزاری</span>
      </span>
    );
  } else if (item.status === 'passed') {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 tabular-nums">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>قبول‌شده ({formatPersianNumber(item.bestScorePercent ?? 0, 1)}٪)</span>
      </span>
    );
  } else if (item.status === 'failed') {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800 tabular-nums">
        <XCircle className="h-3.5 w-3.5" />
        <span>مردود (بهترین: {formatPersianNumber(item.bestScorePercent ?? 0, 1)}٪)</span>
      </span>
    );
  } else {
    statusBadge = (
      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
        <Play className="h-3 w-3 text-slate-400" />
        <span>شروع‌نشده</span>
      </span>
    );
  }

  return (
    <article className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-sm">
      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
            >
              {typeMeta.shortLabel}
            </span>
            <Link
              href={`/docs/${item.courseSlug}`}
              className="font-semibold text-slate-500 hover:text-emerald-700 transition-colors truncate max-w-[240px]"
            >
              {item.courseTitle}
            </Link>
            {item.chapterTitle && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500 truncate max-w-[200px]">{item.chapterTitle}</span>
              </>
            )}
          </div>

          <h2 className="text-base font-extrabold text-slate-950 leading-snug">
            {item.examTitle}
          </h2>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>{formatPersianCount(item.questionCount)} سوال</span>
            <span className="text-slate-300">·</span>
            <span>{formatPersianCount(item.durationMinutes)} دقیقه</span>
            <span className="text-slate-300">·</span>
            <span>حد نصاب: {formatPersianCount(item.passingScorePercent)}٪</span>
            <span className="text-slate-300">·</span>
            <span>
              تلاش‌ها:{' '}
              {item.effectiveMaxAttempts === 0
                ? `${formatPersianCount(item.attemptsUsed)} (نامحدود)`
                : `${formatPersianCount(item.attemptsUsed)} از ${formatPersianCount(item.effectiveMaxAttempts)}`}
            </span>
          </div>

          {cooldownText && (
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 tabular-nums pt-0.5">
              <Hourglass className="h-3.5 w-3.5" />
              <span>زمان انتظار تا تلاش بعدی: {cooldownText}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {statusBadge}

          {item.inProgressAttemptId ? (
            <Link
              href={`/exams/attempts/${item.inProgressAttemptId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
            >
              <span>ادامه آزمون</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              {item.latestAttemptId && (
                <Link
                  href={`/exams/attempts/${item.latestAttemptId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-emerald-500 hover:text-emerald-800 transition-colors whitespace-nowrap"
                >
                  <span>آخرین کارنامه</span>
                </Link>
              )}
              <Link
                href={`/exams/${item.examId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shadow-sm"
              >
                {item.attemptsUsed > 0 ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>تلاش مجدد / جزئیات</span>
                  </>
                ) : (
                  <>
                    <span>شروع آزمون</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </>
                )}
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Expandable Attempt History Strip */}
      {item.attempts.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/60">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            className="w-full px-5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <span className="tabular-nums">
              مشاهده تاریخچه تلاش‌ها ({formatPersianCount(item.attempts.length)})
            </span>
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {expanded && (
            <div className="px-5 pb-4 overflow-x-auto">
              <table className="w-full text-right text-xs bg-white rounded-xl border border-slate-200 overflow-hidden">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="py-2.5 px-3">تلاش</th>
                    <th className="py-2.5 px-3">تاریخ</th>
                    <th className="py-2.5 px-3">نمره</th>
                    <th className="py-2.5 px-3">مدت</th>
                    <th className="py-2.5 px-3">وضعیت</th>
                    <th className="py-2.5 px-3 text-left">کارنامه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {item.attempts.map((att) => {
                    const isActive = att.status === 'in_progress';
                    return (
                      <tr key={att.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          تلاش {formatPersianCount(att.attemptNumber)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {formatJalaliDateTime(att.submittedAt || att.startedAt)}
                        </td>
                        <td className="py-2.5 px-3 font-extrabold">
                          {isActive ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span className={att.passed ? 'text-emerald-700' : 'text-rose-700'}>
                              {formatPersianNumber(att.scorePercent, 1)}٪
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {isActive ? 'در حال برگزاری' : formatExamDurationSeconds(att.timeSpentSeconds)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isActive ? (
                            <span className="text-amber-700 font-bold">ناتمام</span>
                          ) : att.passed ? (
                            <span className="text-emerald-700 font-bold">قبول‌شده</span>
                          ) : (
                            <span className="text-rose-700 font-bold">مردود</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-left whitespace-nowrap">
                          <Link
                            href={`/exams/attempts/${att.id}`}
                            className="font-bold text-emerald-700 hover:underline"
                          >
                            {isActive ? 'ادامه' : 'مشاهده کارنامه'}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
