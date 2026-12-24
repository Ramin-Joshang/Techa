'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Bookmark,
  Briefcase,
  CheckCircle2,
  Flame,
  GraduationCap,
  Loader2,
  PlayCircle,
  RefreshCw,
  Timer,
} from 'lucide-react';
import type { AccountInterviewsResponseDto } from '@techa/shared';
import {
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_SENIORITY_LIGHT_META,
  formatFaNumber,
  formatInterviewRelativeDate,
  interviewClient,
} from '../../../lib/interview-client';

export default function AccountInterviewsClient() {
  const [data, setData] = useState<AccountInterviewsResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await interviewClient.getAccountInterviews();
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'دریافت گزارش آمادگی مصاحبه ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال بارگذاری گزارش آمادگی مصاحبه شما...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-3">
        <AlertCircle className="h-8 w-8 text-rose-600 mx-auto" />
        <p className="text-sm font-bold text-rose-900">{error}</p>
        <button
          type="button"
          onClick={() => void loadData()}
          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition-colors"
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  const { overall, interviewAccess, hasFullAccess } = data;

  return (
    <div className="space-y-6">
      {/* Light Hero Summary Card */}
      <section className="rounded-3xl bg-gradient-to-l from-violet-50/80 via-white to-white border border-violet-200/80 text-slate-900 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-violet-700">
              <Briefcase className="h-4 w-4" />
              <span>مرکز آمادگی مصاحبه و ورود به بازار کار</span>
              {(interviewAccess.isInternshipGraduate || hasFullAccess) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-violet-100 border border-violet-200 text-violet-800 text-[11px]">
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>
                    {interviewAccess.isInternshipGraduate
                      ? 'فارغ‌التحصیل کارآموزی'
                      : 'دسترسی کامل تاییدشده'}
                  </span>
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950">
              شاخص آمادگی مصاحبه شما: {formatFaNumber(overall.readinessPercent)}٪
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-6 max-w-2xl">
              وضعیت تسلط شما روی ۴ فاز مصاحبه، لیست «مرور شب مصاحبه»، نشانک‌ها و تاریخچه شبیه‌سازها در این صفحه گردآوری شده است.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/interview-bank/mock"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-extrabold transition-colors shadow-sm"
            >
              <PlayCircle className="h-4 w-4" />
              <span>شبیه‌ساز مصاحبه</span>
            </Link>
            <Link
              href="/interview-bank"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition-colors"
            >
              <span>بانک سوالات</span>
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-2xl border border-emerald-200/80 bg-white p-4">
            <div className="text-2xl font-black text-emerald-600">
              {formatFaNumber(overall.masteredCount)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">مسلط شده از {formatFaNumber(overall.totalQuestions)}</div>
          </div>
          <div className="rounded-2xl border border-amber-200/80 bg-white p-4">
            <div className="text-2xl font-black text-amber-600">
              {formatFaNumber(overall.needsReviewCount)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">نیاز به مرور</div>
          </div>
          <div className="rounded-2xl border border-indigo-200/80 bg-white p-4">
            <div className="text-2xl font-black text-indigo-600">
              {formatFaNumber(overall.completedMocksCount)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">شبیه‌ساز تکمیل‌شده</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-2xl font-black text-slate-900">
              {formatFaNumber(overall.avgMockScorePercent)}٪
            </div>
            <div className="text-[11px] text-slate-500 mt-1">میانگین نمره شبیه‌ساز</div>
          </div>
        </div>
      </section>

      {/* Breakdown by Phase & Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">پیشرفت به تفکیک ۴ فاز مصاحبه</h2>
          <div className="space-y-3.5">
            {data.byPhase.map((entry) => {
              const meta = INTERVIEW_PHASE_META[entry.phase];
              const pct =
                entry.totalCount > 0
                  ? Math.round((entry.masteredCount / entry.totalCount) * 100)
                  : 0;
              return (
                <div key={entry.phase} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">{meta.title}</span>
                    <span className="text-slate-500 font-semibold tabular-nums">
                      {formatFaNumber(entry.masteredCount)} / {formatFaNumber(entry.totalCount)} ({formatFaNumber(pct)}٪)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">پیشرفت به تفکیک فناوری</h2>
          {data.byCategory.length === 0 ? (
            <p className="text-xs text-slate-500">هنوز سوالی ثبت نشده است.</p>
          ) : (
            <div className="space-y-3">
              {data.byCategory.map((entry) => (
                <div key={entry.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-slate-800" dir="ltr">
                      {INTERVIEW_CATEGORY_LABELS[entry.category]}
                    </span>
                    <span className="text-slate-500 tabular-nums font-semibold">
                      {formatFaNumber(entry.readinessPercent)}٪ ({formatFaNumber(entry.masteredCount)}/{formatFaNumber(entry.totalCount)})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${Math.min(100, entry.readinessPercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Night Before Interview Review List */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-amber-950 flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-amber-600" />
            <span>لیست مرور شب مصاحبه ({formatFaNumber(data.needsReviewItems.length)})</span>
          </h2>
          <Link
            href="/interview-bank?userStatus=needs_review"
            className="text-xs font-bold text-amber-800 hover:underline inline-flex items-center gap-1"
          >
            <span>مشاهده همه</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>

        {data.needsReviewItems.length === 0 ? (
          <p className="text-xs text-slate-600">
            سوالی در لیست مرور نیست. هر زمان سوالی را نیاز به تمرین بیشتر دیدید، دکمه «نیاز به مرور» را بزنید.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.needsReviewItems.map((item) => {
              const sen = INTERVIEW_SENIORITY_LIGHT_META[item.seniority];
              return (
                <Link
                  key={item.id}
                  href={`/interview-bank/${item.slug}`}
                  className="group rounded-xl border border-amber-200/80 bg-white hover:border-amber-400 p-4 space-y-1.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.5 rounded border font-bold ${sen.className}`}>
                        {sen.label}
                      </span>
                      <span className="font-mono text-slate-500" dir="ltr">
                        {INTERVIEW_CATEGORY_LABELS[item.category]}
                      </span>
                    </span>
                    {item.isHot && <Flame className="h-3.5 w-3.5 text-orange-500" />}
                  </div>
                  <p className="text-sm font-bold text-slate-900 group-hover:text-emerald-900">
                    {item.title}
                  </p>
                  {item.personalNote && (
                    <p className="text-[11px] text-slate-500 line-clamp-1">
                      یادداشت: {item.personalNote}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Bookmarks & Mock History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-sky-600" />
            <span>نشانک‌های مصاحبه ({formatFaNumber(data.bookmarkedItems.length)})</span>
          </h2>
          {data.bookmarkedItems.length === 0 ? (
            <p className="text-xs text-slate-500">هنوز سوالی نشانک‌گذاری نکرده‌اید.</p>
          ) : (
            <div className="space-y-2.5">
              {data.bookmarkedItems.slice(0, 8).map((item) => (
                <Link
                  key={item.id}
                  href={`/interview-bank/${item.slug}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 hover:border-emerald-400 px-3.5 py-2.5 text-xs transition-colors"
                >
                  <span className="font-bold text-slate-800 truncate">{item.title}</span>
                  <span className="shrink-0">
                    {item.status === 'mastered' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : item.status === 'needs_review' ? (
                      <RefreshCw className="h-4 w-4 text-amber-500" />
                    ) : (
                      <ArrowLeft className="h-4 w-4 text-slate-400" />
                    )}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Timer className="h-4 w-4 text-emerald-700" />
            <span>تاریخچه شبیه‌سازها</span>
          </h2>
          {data.mockSessions.length === 0 ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">هنوز در شبیه‌ساز مصاحبه شرکت نکرده‌اید.</p>
              <Link
                href="/interview-bank/mock"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-extrabold transition-colors shadow-sm"
              >
                <PlayCircle className="h-4 w-4" />
                <span>شروع اولین شبیه‌ساز</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.mockSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      <span>
                        {sess.config.category === 'all'
                          ? 'مصاحبه ترکیبی'
                          : INTERVIEW_CATEGORY_LABELS[sess.config.category]}
                      </span>
                      {sess.isDemoMode && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold">
                          دمو
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatInterviewRelativeDate(sess.startedAt)} ·{' '}
                      {formatFaNumber(sess.config.questionCount)} سوال
                    </div>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <div className="font-black text-emerald-800 text-sm">
                      {formatFaNumber(sess.readinessScorePercent)}٪
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {sess.status === 'completed' ? 'تکمیل‌شده' : 'ناتمام'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
