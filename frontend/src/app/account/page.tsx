'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AccountOverviewDto } from '@techa/shared';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Play,
  RefreshCw,
  StickyNote,
} from 'lucide-react';
import { accountClient, formatPersianRelative } from '../../lib/learning-client';

function OverviewSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 w-52 rounded-xl bg-slate-200/80" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
        ))}
      </div>
      <div className="h-44 rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
        <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export default function AccountOverviewPage() {
  const [data, setData] = useState<AccountOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await accountClient.getOverview();
      setData(overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'امکان دریافت اطلاعات داشبورد وجود ندارد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (loading) {
    return <OverviewSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-rose-700">
          {error || 'خطا در بارگذاری اطلاعات داشبورد.'}
        </p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const firstName = data.profile.firstName?.trim() || 'دانشجوی عزیز';
  const { stats, continueLearning, recentBookmarks, recentNotes } = data;

  const kpis = [
    {
      label: 'دوره‌های ثبت‌نام‌شده',
      value: stats.enrolledCoursesCount,
      sub: `${stats.completedCoursesCount.toLocaleString('fa-IR')} دوره تکمیل‌شده`,
      href: '/account/courses',
      icon: BookOpen,
    },
    {
      label: 'درس‌های تکمیل‌شده',
      value: stats.completedLessonsCount,
      sub: 'پیشرفت ثبت‌شده در دوره‌ها',
      href: '/account/courses',
      icon: CheckCircle2,
    },
    {
      label: 'درس‌های نشان‌شده',
      value: stats.bookmarksCount,
      sub: 'آماده برای مطالعه بعدی',
      href: '/account/bookmarks',
      icon: Bookmark,
    },
    {
      label: 'یادداشت‌های شخصی',
      value: stats.notesCount,
      sub: 'خلاصه‌ها و نکات شما',
      href: '/account/notes',
      icon: StickyNote,
    },
  ];

  return (
    <div className="space-y-7">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            سلام، {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            خلاصه مسیر یادگیری، آخرین درس مشاهده‌شده و یادداشت‌های شخصی شما در تکا.
          </p>
        </div>
        <Link
          href="/docs"
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:border-slate-300 hover:bg-slate-50 transition-colors"
        >
          <Compass className="h-4 w-4 text-emerald-700" />
          <span>مرور همه دوره‌ها</span>
        </Link>
      </header>

      {/* 4-Column KPI Strip */}
      <section aria-label="آمار یادگیری" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="group rounded-2xl border border-slate-200/90 bg-white p-5 transition-colors hover:border-emerald-300"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">{item.label}</span>
                <Icon className="h-4 w-4 text-slate-400 group-hover:text-emerald-700 transition-colors" />
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 tabular-nums">
                {item.value.toLocaleString('fa-IR')}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 truncate">{item.sub}</p>
            </Link>
          );
        })}
      </section>

      {/* Focal Continue Learning Card */}
      <section aria-label="ادامه یادگیری">
        {continueLearning ? (
          <div className="rounded-2xl bg-gradient-to-l from-emerald-50/90 via-white to-white text-slate-900 p-6 sm:p-7 border border-emerald-200/80 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>ادامه آخرین درس مشاهده‌شده</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500 font-medium">
                    {formatPersianRelative(continueLearning.lastAccessedAt)}
                  </span>
                </div>

                <h2 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                  {continueLearning.courseTitle}
                </h2>
                {continueLearning.lastLessonTitle && (
                  <p className="mt-1.5 text-sm text-slate-600">
                    آخرین درس: <span className="font-bold text-slate-900">{continueLearning.lastLessonTitle}</span>
                  </p>
                )}

                <div className="mt-5 max-w-xl">
                  <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                    <span className="tabular-nums">
                      {continueLearning.completedCount.toLocaleString('fa-IR')} از{' '}
                      {continueLearning.totalLessonsCount.toLocaleString('fa-IR')} درس تکمیل‌شده
                    </span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {continueLearning.progressPercent.toLocaleString('fa-IR')}٪
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, continueLearning.progressPercent))}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                <Link
                  href={continueLearning.continueUrl}
                  className="inline-flex w-full lg:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 transition-colors shadow-sm"
                >
                  <span>ادامه یادگیری</span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                هنوز دوره فعالی در حساب شما ثبت نشده است
              </h2>
              <p className="mt-1 text-sm text-slate-600 leading-6">
                می‌توانید از کتابخانه دوره‌های تکا دیدن کنید، درس‌ها را نشان کنید و یادداشت شخصی بنویسید.
              </p>
            </div>
            <Link
              href="/docs"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors shrink-0 shadow-sm"
            >
              <span>مشاهده دوره‌ها</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        )}
      </section>

      {/* Two-Column Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Bookmarks */}
        <section className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-950">آخرین درس‌های نشان‌شده</h2>
            <Link
              href="/account/bookmarks"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <span>مشاهده همه</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentBookmarks.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2.5 text-sm font-medium text-slate-600">
                هنوز درسی را نشان نکرده‌اید
              </p>
              <p className="mt-1 text-xs text-slate-500">
                در هر درس می‌توانید دکمه «نشان کردن» را بزنید تا اینجا ذخیره شود.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentBookmarks.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.lessonUrl}
                    className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {item.lessonTitle}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{item.courseTitle}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3" />
                          {item.readingTimeMinutes.toLocaleString('fa-IR')} دقیقه
                        </span>
                      </p>
                    </div>
                    <ArrowLeft className="h-4 w-4 text-slate-300 shrink-0 mt-1" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Notes */}
        <section className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-950">آخرین یادداشت‌های شخصی</h2>
            <Link
              href="/account/notes"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <span>مشاهده همه</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentNotes.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <StickyNote className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2.5 text-sm font-medium text-slate-600">
                هنوز یادداشتی ثبت نکرده‌اید
              </p>
              <p className="mt-1 text-xs text-slate-500">
                در صفحه هر درس می‌توانید نکات کلیدی خود را در دفترچه یادداشت شخصی ذخیره کنید.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentNotes.map((note) => (
                <li key={note.id}>
                  <Link
                    href={note.lessonUrl}
                    className="block px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {note.title || note.lessonTitle}
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatPersianRelative(note.updatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-5 whitespace-pre-line">
                      {note.content}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400 truncate">
                      {note.courseTitle} · {note.lessonTitle}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
