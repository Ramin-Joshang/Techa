'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AccountCourseItemDto } from '@techa/shared';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { accountClient, formatPersianRelative } from '../../../lib/learning-client';

type StatusFilter = 'all' | 'in_progress' | 'completed';

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'همه دوره‌ها' },
  { key: 'in_progress', label: 'در حال یادگیری' },
  { key: 'completed', label: 'تکمیل‌شده' },
];

const LEVEL_LABELS: Record<string, string> = {
  beginner: 'مقدماتی',
  intermediate: 'متوسط',
  advanced: 'پیشرفته',
};

export default function AccountCoursesPage() {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [items, setItems] = useState<AccountCourseItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await accountClient.getMyCourses({
        status,
        q: debouncedQuery || undefined,
      });
      setItems(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'امکان دریافت لیست دوره‌ها وجود ندارد.');
    } finally {
      setLoading(false);
    }
  }, [status, debouncedQuery]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">دوره‌های من</h1>
        <p className="mt-1 text-sm text-slate-600">
          دوره‌هایی که در آن‌ها ثبت‌نام کرده‌اید و میزان پیشرفت شما در هر دوره.
        </p>
      </header>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="فیلتر وضعیت دوره"
          className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 self-start"
        >
          {STATUS_TABS.map((tab) => {
            const active = status === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatus(tab.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو در دوره‌های من..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-2xl border border-slate-200 bg-white p-6" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadCourses()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {debouncedQuery || status !== 'all'
              ? 'دوره‌ای با این فیلتر پیدا نشد'
              : 'هنوز در هیچ دوره‌ای ثبت‌نام نکرده‌اید'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {debouncedQuery || status !== 'all'
              ? 'عبارت جستجو یا فیلتر وضعیت را تغییر دهید.'
              : 'برای شروع یادگیری ساختارمند، دوره‌های آموزشی تکا را مشاهده کنید.'}
          </p>
          {!debouncedQuery && status === 'all' && (
            <Link
              href="/docs"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <span>مشاهده دوره‌های آموزشی</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {items.map((course) => {
            const isCompleted = course.status === 'completed';
            return (
              <article
                key={course.enrollmentId}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 transition-colors hover:border-emerald-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <span>سطح {LEVEL_LABELS[course.courseLevel] || course.courseLevel}</span>
                      {(course.exercisesCount ?? 0) > 0 && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 tabular-nums">
                            <Code2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{(course.exercisesCount ?? 0).toLocaleString('fa-IR')} تمرین</span>
                          </span>
                        </>
                      )}
                      {(course.examsCount ?? 0) > 0 && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-sky-700 tabular-nums">
                            <ClipboardCheck className="h-3.5 w-3.5 text-sky-600" />
                            <span>{(course.examsCount ?? 0).toLocaleString('fa-IR')} آزمون</span>
                          </span>
                        </>
                      )}
                    </div>
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        تکمیل‌شده
                      </span>
                    ) : (
                      <span>
                        {course.lastAccessedAt
                          ? `آخرین بازدید ${formatPersianRelative(course.lastAccessedAt)}`
                          : 'در حال یادگیری'}
                      </span>
                    )}
                  </div>

                  <Link href={`/docs/${course.courseSlug}`} className="block mt-2.5 group">
                    <h2 className="text-lg font-extrabold text-slate-950 group-hover:text-emerald-800 transition-colors">
                      {course.courseTitle}
                    </h2>
                  </Link>
                  {course.courseSummary && (
                    <p className="mt-1.5 text-xs leading-6 text-slate-600 line-clamp-2">
                      {course.courseSummary}
                    </p>
                  )}

                  {/* Progress Meter */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="text-slate-600 tabular-nums">
                        {course.completedCount.toLocaleString('fa-IR')} از{' '}
                        {course.totalLessonsCount.toLocaleString('fa-IR')} درس
                      </span>
                      <span className="font-bold text-slate-950 tabular-nums">
                        {course.progressPercent.toLocaleString('fa-IR')}٪
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isCompleted ? 'bg-emerald-600' : 'bg-indigo-600'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, course.progressPercent))}%`,
                        }}
                      />
                    </div>
                    {course.lastLessonTitle && (
                      <p className="mt-2.5 text-xs text-slate-500 truncate">
                        آخرین درس: <span className="font-medium text-slate-700">{course.lastLessonTitle}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <Link
                    href={`/docs/${course.courseSlug}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-emerald-800 transition-colors"
                  >
                    <span>مشاهده دوره</span>
                  </Link>
                  <Link
                    href={course.continueUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors shadow-sm"
                  >
                    <span>{isCompleted ? 'مرور دوره' : 'ادامه یادگیری'}</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
