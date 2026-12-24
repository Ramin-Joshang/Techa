'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Gift,
  HelpCircle,
  Loader2,
  Target,
} from 'lucide-react';
import type { PublicPlacementTestListItemDto } from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  formatPersianInt,
  placementClient,
} from '../../lib/roadmaps-placement-client';

export default function PlacementHubClient() {
  const [tests, setTests] = useState<PublicPlacementTestListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTests = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await placementClient.listPlacementTests();
      setTests(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت آزمون‌های تعیین سطح');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTests();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Light Editorial Hero Banner */}
      <section className="techa-page-hero py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <p className="text-xs font-bold text-indigo-600">
              ارزیابی رایگان، بدون استرس و هوشمند مهارت‌های برنامه‌نویسی
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 leading-tight text-balance">
              آزمون تعیین سطح هوشمند تکا
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              تنها در چند دقیقه سطح واقعی خود را در هر مهارت بسنجید. پس از اتمام آزمون، نقشه راه اختصاصی شما ساخته می‌شود تا دقیقاً بدانید از کدام دوره شروع کنید و زمانتان را روی مباحثی که بلدید هدر ندهید.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                شروع رایگان بدون نیاز به ثبت‌نام اولیه
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                امکان انتخاب «نمی‌دانم» بدون نمره منفی
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                مسیر ویژه برای شروع کاملاً از صفر
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main List */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
            <p className="text-sm font-medium">در حال بارگذاری آزمون‌های تعیین سطح...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-3 max-w-lg mx-auto">
            <AlertCircle className="h-8 w-8 text-amber-600 mx-auto" />
            <p className="text-sm font-bold text-slate-900">{error}</p>
            <button
              type="button"
              onClick={() => void loadTests()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              تلاش مجدد
            </button>
          </div>
        ) : tests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <HelpCircle className="h-9 w-9 text-slate-400 mx-auto" />
            <h2 className="text-base font-extrabold text-slate-900">
              در حال حاضر آزمون تعیین سطح فعالی منتشر نشده است
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              می‌توانید به‌صورت مستقیم نقشه‌های راه آموزشی یا کاتالوگ دوره‌های تکا را بررسی کنید.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <Link
                href="/roadmaps"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                مشاهده نقشه‌های راه
              </Link>
              <Link
                href="/docs"
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold"
              >
                کاتالوگ دوره‌ها
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tests.map((test) => (
              <article
                key={test.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5 hover:border-emerald-400 hover:shadow-md transition-all"
              >
                <div className="space-y-4">
                  {/* Quiet Metadata Header */}
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                    <Link
                      href={`/roadmaps/${test.roadmap.slug}`}
                      className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline truncate"
                    >
                      <Compass className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{test.roadmap.title}</span>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <span>{formatPersianInt(test.estimatedMinutes)} دقیقه</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-lg font-black text-slate-950 leading-snug">
                      {test.title}
                    </h2>
                    {test.description && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {test.description}
                      </p>
                    )}
                  </div>

                  {/* Key Facts */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                    <span>{formatPersianInt(test.questionsCount)} سوال هدفمند</span>
                    {test.allowZeroExperienceFastTrack && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>دارای گزینه شروع از صفر</span>
                      </>
                    )}
                  </div>

                  {test.hasWelcomeReward && test.welcomeDiscountPercent && (
                    <div className="rounded-xl bg-amber-50/90 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-900 font-semibold tabular-nums">
                      <Gift className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>
                        هدیه تکمیل آزمون: کد تخفیف اختصاصی{' '}
                        <strong>{formatPersianInt(test.welcomeDiscountPercent)}٪</strong> برای دوره پیشنهادی
                      </span>
                    </div>
                  )}

                  {test.userLatestAttempt && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 tabular-nums">
                        آخرین نتیجه:{' '}
                        <strong className="text-slate-950">
                          {PLACEMENT_LEVEL_META[test.userLatestAttempt.determinedLevel]?.shortLabel} (
                          {formatPersianInt(test.userLatestAttempt.overallScorePercent)}٪)
                        </strong>
                      </span>
                      <Link
                        href={`/placement/result/${test.userLatestAttempt.attemptId}`}
                        className="font-bold text-emerald-700 hover:underline shrink-0"
                      >
                        مشاهده کارنامه
                      </Link>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <Link
                    href={`/placement/${test.slug}`}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-extrabold transition-colors shadow-sm"
                  >
                    <Target className="h-4 w-4" />
                    <span>{test.userLatestAttempt ? 'مشاهده جزئیات و شرکت مجدد' : 'شروع تعیین سطح رایگان'}</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
