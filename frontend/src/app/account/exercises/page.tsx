'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  AccountCourseItemDto,
  AccountExerciseItemDto,
  AccountExercisesResponseDto,
  ExerciseDifficulty,
  ExerciseSubmissionStatus,
} from '@techa/shared';
import {
  AlertTriangle,
  ArrowLeft,
  BellDot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
  EXERCISE_STATUS_META,
  exercisesClient,
} from '../../../lib/exercises-client';
import { accountClient, formatPersianRelative } from '../../../lib/learning-client';

type StatusFilter = 'all' | ExerciseSubmissionStatus;
type DifficultyFilter = 'all' | ExerciseDifficulty;

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'همه' },
  { key: 'submitted', label: 'در انتظار بررسی' },
  { key: 'needs_revision', label: 'نیازمند اصلاح' },
  { key: 'approved', label: 'تایید استاد' },
  { key: 'completed', label: 'حل‌شده' },
  { key: 'in_progress', label: 'در حال حل' },
];

const DIFFICULTY_OPTIONS: { key: DifficultyFilter; label: string }[] = [
  { key: 'all', label: 'همه سطوح سختی' },
  { key: 'easy', label: 'آسان' },
  { key: 'medium', label: 'متوسط' },
  { key: 'hard', label: 'سخت' },
  { key: 'challenge', label: 'چالشی' },
];

export default function AccountExercisesPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [courseIdFilter, setCourseIdFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const [courses, setCourses] = useState<AccountCourseItemDto[]>([]);
  const [data, setData] = useState<AccountExercisesResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    accountClient
      .getMyCourses({ status: 'all' })
      .then((res) => setCourses(res.items || []))
      .catch(() => setCourses([]));
  }, []);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await exercisesClient.getAccountExercises({
        courseId: courseIdFilter || undefined,
        status: statusFilter,
        difficulty: difficultyFilter,
        page,
        limit: 15,
      });
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'امکان دریافت لیست تمرین‌ها و بازخوردها وجود ندارد.'
      );
    } finally {
      setLoading(false);
    }
  }, [courseIdFilter, statusFilter, difficultyFilter, page]);

  useEffect(() => {
    void loadExercises();
  }, [loadExercises]);

  const handleStatusChange = (next: StatusFilter) => {
    setStatusFilter(next);
    setPage(1);
  };

  const handleDifficultyChange = (next: DifficultyFilter) => {
    setDifficultyFilter(next);
    setPage(1);
  };

  const handleCourseChange = (next: string) => {
    setCourseIdFilter(next);
    setPage(1);
  };

  const summary = data?.summary;
  const solvedTotal = (summary?.approvedCount ?? 0) + (summary?.completedCount ?? 0);
  const items: AccountExerciseItemDto[] = data?.items ?? [];
  const hasActiveFilters =
    statusFilter !== 'all' || difficultyFilter !== 'all' || Boolean(courseIdFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            تمرین‌ها و بازخوردهای من
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            وضعیت تمام تمرین‌های عملی شما، تاریخچه نسخه‌های ارسال‌شده و بازخوردهای مستقیم استاد.
          </p>
        </div>

        {(data?.unreadFeedbackCount ?? 0) > 0 && (
          <div className="inline-flex items-center gap-2 self-start rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-700">
            <BellDot className="h-4 w-4 shrink-0" />
            <span className="tabular-nums">
              {data!.unreadFeedbackCount.toLocaleString('fa-IR')} بازخورد جدید خوانده‌نشده
            </span>
          </div>
        )}
      </header>

      {/* 4-Column KPI Strip */}
      <section aria-label="خلاصه وضعیت تمرین‌ها" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>کل تمرین‌ها</span>
            <Code2 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2.5 text-2xl font-black text-slate-950 tabular-nums">
            {summary ? summary.total.toLocaleString('fa-IR') : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>تایید استاد و حل‌شده</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-2xl font-black text-emerald-950 tabular-nums">
            {summary ? solvedTotal.toLocaleString('fa-IR') : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>در انتظار بررسی</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 text-2xl font-black text-amber-950 tabular-nums">
            {summary ? summary.submittedCount.toLocaleString('fa-IR') : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
            <span>نیازمند اصلاح</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2.5 text-2xl font-black text-rose-950 tabular-nums">
            {summary ? summary.needsRevisionCount.toLocaleString('fa-IR') : '—'}
          </p>
        </div>
      </section>

      {/* Filter Controls */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="فیلتر وضعیت تمرین"
          className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleStatusChange(tab.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#042A1B] text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            aria-label="فیلتر بر اساس دوره"
            value={courseIdFilter}
            onChange={(e) => handleCourseChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 sm:w-64"
          >
            <option value="">همه دوره‌ها</option>
            {courses.map((course) => (
              <option key={course.courseId} value={course.courseId}>
                {course.courseTitle}
              </option>
            ))}
          </select>

          <select
            aria-label="فیلتر بر اساس سطح سختی"
            value={difficultyFilter}
            onChange={(e) => handleDifficultyChange(e.target.value as DifficultyFilter)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 sm:w-48"
          >
            {DIFFICULTY_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setDifficultyFilter('all');
                setCourseIdFilter('');
                setPage(1);
              }}
              className="text-xs font-bold text-emerald-800 hover:text-emerald-950 self-start sm:self-center px-2"
            >
              پاک کردن فیلترها
            </button>
          )}
        </div>
      </div>

      {/* Main List */}
      {loading ? (
        <div className="space-y-3.5 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadExercises()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#042A1B] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#053723] transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center">
          <Code2 className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {hasActiveFilters
              ? 'تمرینی با این فیلترها پیدا نشد'
              : 'هنوز تمرینی را شروع نکرده‌اید'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {hasActiveFilters
              ? 'فیلتر وضعیت، دوره یا سطح سختی را تغییر دهید.'
              : 'وارد یکی از دروس دوره‌های خود شوید و اولین تمرین عملی را در محیط کد زنده حل کنید.'}
          </p>
          {!hasActiveFilters && (
            <Link
              href="/account/courses"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#042A1B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#053723] transition-colors"
            >
              <span>رفتن به دوره‌های من</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-3.5">
            {items.map((item) => {
              const diffMeta = EXERCISE_DIFFICULTY_META[item.difficulty];
              const modeMeta = EXERCISE_REVIEW_MODE_META[item.reviewMode];
              const statusMeta = EXERCISE_STATUS_META[item.status];
              const workspaceUrl = `/docs/${item.courseSlug}/${item.lessonSlug}?exercise=${encodeURIComponent(
                item.exerciseId
              )}`;

              return (
                <article
                  key={item.submissionId}
                  className={`rounded-2xl border bg-white p-5 transition-colors ${
                    item.hasUnreadFeedback
                      ? 'border-emerald-300 ring-1 ring-emerald-200/60'
                      : 'border-slate-200/90 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-2.5 min-w-0 flex-1">
                      {/* Badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                          {diffMeta.label}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${modeMeta.className}`}
                        >
                          {modeMeta.shortLabel}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        {item.isFreePreview && item.isCoursePurchased === false && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            <Sparkles className="h-3 w-3 text-emerald-600" />
                            رایگان
                          </span>
                        )}
                        {item.hasUnreadFeedback && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700">
                            <BellDot className="h-3 w-3" />
                            بازخورد جدید استاد
                          </span>
                        )}
                      </div>

                      {/* Title & Breadcrumb */}
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {item.courseTitle} · {item.lessonTitle}
                        </p>
                        <h2 className="mt-0.5 text-base font-extrabold text-slate-950">
                          {item.exerciseTitle}
                        </h2>
                      </div>

                      {/* Mentor Feedback Preview */}
                      {item.latestFeedbackPreview && (
                        <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-2.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800 mb-1">
                            <MessageSquareText className="h-3.5 w-3.5 text-emerald-700" />
                            <span>آخرین بازخورد استاد</span>
                          </div>
                          <p className="text-xs leading-6 text-slate-700 line-clamp-2">
                            {item.latestFeedbackPreview}
                          </p>
                        </div>
                      )}

                      {/* Meta Strip */}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 tabular-nums">
                        {item.currentRevision > 0 && (
                          <span>نسخه {item.currentRevision.toLocaleString('fa-IR')}</span>
                        )}
                        {typeof item.latestScore === 'number' && (
                          <span className="text-emerald-800 font-bold">
                            نمره: {item.latestScore.toLocaleString('fa-IR')} از ۱۰۰
                          </span>
                        )}
                        {typeof item.latestRating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-500">
                            <Star className="h-3.5 w-3.5 fill-amber-400" />
                            <span className="text-slate-700 font-bold">
                              {item.latestRating.toLocaleString('fa-IR')} از ۵
                            </span>
                          </span>
                        )}
                        <span>
                          بروزرسانی: {formatPersianRelative(item.latestReviewedAt || item.updatedAt)}
                        </span>
                      </div>
                    </div>

                    {/* Action */}
                    <div className="flex items-center md:self-center shrink-0">
                      <Link
                        href={workspaceUrl}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors ${
                          item.hasUnreadFeedback || item.status === 'needs_revision'
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'bg-[#042A1B] text-white hover:bg-[#053723]'
                        }`}
                      >
                        <span>
                          {item.hasUnreadFeedback
                            ? 'مشاهده بازخورد و ادامه'
                            : item.status === 'needs_revision'
                              ? 'اصلاح و ارسال مجدد'
                              : 'باز کردن تمرین'}
                        </span>
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {data && data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                صفحه {data.pagination.page.toLocaleString('fa-IR')} از{' '}
                {data.pagination.totalPages.toLocaleString('fa-IR')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>قبلی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(data.pagination.totalPages, p + 1))}
                  disabled={page >= data.pagination.totalPages}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <span>بعدی</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
