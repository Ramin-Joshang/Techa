'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  Loader2,
  Map,
  Target,
} from 'lucide-react';
import type { PublicRoadmapListItemDto } from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  formatPersianInt,
  roadmapsClient,
} from '../../lib/roadmaps-placement-client';
import FlagshipRoadmapShowcase from '../../components/roadmap/FlagshipRoadmapShowcase';

export default function RoadmapsHubClient() {
  const [roadmaps, setRoadmaps] = useState<PublicRoadmapListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>(
    'all'
  );

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await roadmapsClient.listRoadmaps();
      setRoadmaps(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت نقشه‌های راه');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const hasMultipleRoadmaps = roadmaps.length > 1;
  const flagshipRoadmap = roadmaps[0] || null;
  const secondaryRoadmaps = roadmaps.slice(1);

  const filteredSecondary =
    levelFilter === 'all'
      ? secondaryRoadmaps
      : secondaryRoadmaps.filter((rm) => rm.level === levelFilter || rm.level === 'all');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Light Editorial Header */}
      <section className="techa-page-hero py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <p className="text-xs font-bold text-indigo-600">
                مسیرهای یادگیری ساختاریافته و همگام با پیشرفت شما
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 leading-tight text-balance">
                نقشه‌های راه تعاملی تکا
              </h1>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
                به‌جای انتخاب پراکنده دوره‌ها، با یک نقشه مهندسی‌شده پیش بروید. وضعیت هر مهارت به‌صورت
                زنده با دوره‌های خریداری‌شده، پیشرفت درس‌ها و نتیجه آزمون تعیین سطح شما همگام می‌شود.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/placement"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-extrabold transition-colors shadow-sm whitespace-nowrap"
              >
                <Target className="h-4 w-4 shrink-0" />
                <span>تعیین سطح رایگان</span>
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
              >
                <span>کاتالوگ دوره‌ها</span>
                <ArrowLeft className="h-4 w-4 shrink-0" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
              <p className="text-sm font-medium">در حال بارگذاری نقشه راه...</p>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-3 max-w-lg mx-auto">
              <AlertCircle className="h-8 w-8 text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-slate-900">{error}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
              >
                تلاش مجدد
              </button>
            </div>
          ) : !flagshipRoadmap ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
              <Map className="h-9 w-9 text-slate-400 mx-auto" />
              <h2 className="text-base font-extrabold text-slate-900">
                هنوز نقشه راه منتشرشده‌ای وجود ندارد
              </h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                به‌زودی مسیرهای تخصصی منتشر می‌شوند. تا آن زمان می‌توانید کاتالوگ دوره‌ها را بررسی کنید.
              </p>
              <div className="pt-2">
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold"
                >
                  <span>مشاهده دوره‌ها</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Flagship Single-Track / Featured Roadmap Showcase */}
              <FlagshipRoadmapShowcase
                roadmap={flagshipRoadmap}
                variant="page"
                showFutureTracks={!hasMultipleRoadmaps}
              />

              {/* Adaptive Catalog Grid (shown automatically when 2+ roadmaps are published) */}
              {hasMultipleRoadmaps && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <h2 className="text-xl font-black text-slate-950">سایر مسیرهای یادگیری</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatPersianInt(filteredSecondary.length)} مسیر دیگر در این دسته‌بندی
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl w-fit">
                      {(
                        [
                          { id: 'all', label: 'همه سطوح' },
                          { id: 'beginner', label: 'مقدماتی' },
                          { id: 'intermediate', label: 'متوسط' },
                          { id: 'advanced', label: 'پیشرفته' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setLevelFilter(tab.id)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                            levelFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredSecondary.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                      مسیر دیگری با این فیلتر سطح پیدا نشد.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filteredSecondary.map((rm) => {
                        const levelMeta = PLACEMENT_LEVEL_META[rm.level] || PLACEMENT_LEVEL_META.all;
                        return (
                          <article
                            key={rm.id}
                            className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5 hover:border-emerald-400 hover:shadow-md transition-all"
                          >
                            <div className="space-y-4">
                              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                                <span className="font-bold text-emerald-700">
                                  {levelMeta.shortLabel}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span>{formatPersianInt(rm.phasesCount)} فاز</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatPersianInt(rm.nodesCount)} مهارت</span>
                                  {rm.estimatedTotalHours > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{formatPersianInt(rm.estimatedTotalHours)} ساعت</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-2">
                                <h3 className="text-lg font-black text-slate-950 leading-snug">
                                  <Link
                                    href={`/roadmaps/${rm.slug}`}
                                    className="hover:text-emerald-800 transition-colors"
                                  >
                                    {rm.title}
                                  </Link>
                                </h3>
                                {rm.subtitle && (
                                  <p className="text-xs font-semibold text-slate-700">
                                    {rm.subtitle}
                                  </p>
                                )}
                                {rm.description && (
                                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                                    {rm.description}
                                  </p>
                                )}
                              </div>

                              {rm.targetOutcome && (
                                <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex items-start gap-2">
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>خروجی مسیر: {rm.targetOutcome}</span>
                                </div>
                              )}

                              {rm.userSummary && (
                                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
                                  <div className="flex items-center justify-between text-xs tabular-nums">
                                    <span className="font-bold text-slate-800">پیشرفت شخصی شما</span>
                                    <span className="font-black text-emerald-700">
                                      {formatPersianInt(rm.userSummary.overallProgressPercent)}٪
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-indigo-600"
                                      style={{
                                        width: `${Math.min(100, rm.userSummary.overallProgressPercent)}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
                              <Link
                                href={`/roadmaps/${rm.slug}`}
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-extrabold transition-colors"
                              >
                                <Compass className="h-4 w-4 text-emerald-400" />
                                <span>مشاهده نقشه راه تعاملی</span>
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </Link>
                              {rm.placementTest && (
                                <Link
                                  href={`/placement/${rm.placementTest.slug}`}
                                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors tabular-nums"
                                >
                                  <Target className="h-3.5 w-3.5 text-emerald-700" />
                                  <span>
                                    تعیین سطح رایگان ({formatPersianInt(rm.placementTest.estimatedMinutes)} دقیقه)
                                  </span>
                                </Link>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
