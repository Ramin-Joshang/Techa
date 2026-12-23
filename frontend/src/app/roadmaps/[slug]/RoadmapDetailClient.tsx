'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronRight, Loader2, Target } from 'lucide-react';
import type { PublicRoadmapDetailDto } from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  formatPersianInt,
  roadmapsClient,
} from '../../../lib/roadmaps-placement-client';
import InteractiveRoadmapExplorer from '../../../components/roadmap/InteractiveRoadmapExplorer';
import RoadmapInterviewCapstone from '../../../components/interviews/RoadmapInterviewCapstone';

export default function RoadmapDetailClient({
  slug,
  initialNodeId = null,
}: {
  slug: string;
  initialNodeId?: string | null;
}) {
  const [roadmap, setRoadmap] = useState<PublicRoadmapDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRoadmap = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await roadmapsClient.getRoadmapBySlug(slug);
      setRoadmap(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'نقشه راه مورد نظر یافت نشد.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRoadmap();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال همگام‌سازی نقشه راه با پیشرفت شما...</p>
      </div>
    );
  }

  if (error || !roadmap) {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 max-w-md w-full text-center space-y-4">
          <AlertCircle className="h-9 w-9 text-amber-600 mx-auto" />
          <h1 className="text-lg font-black text-slate-950">نقشه راه یافت نشد</h1>
          <p className="text-xs sm:text-sm text-slate-600">{error}</p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void loadRoadmap()}
              className="px-4 py-2 rounded-xl bg-[#042A1B] text-[#7AE36A] text-xs font-bold"
            >
              تلاش مجدد
            </button>
            <Link
              href="/roadmaps"
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
            >
              بازگشت به نقشه‌های راه
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const levelMeta = PLACEMENT_LEVEL_META[roadmap.level] || PLACEMENT_LEVEL_META.all;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Roadmap Hero Banner */}
      <section className="bg-[#042A1B] text-white py-12 sm:py-16 border-b border-[#7AE36A]/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
          <nav aria-label="مسیر صفحه" className="flex items-center gap-1.5 text-xs text-white/65">
            <Link href="/roadmaps" className="hover:text-[#7AE36A] transition-colors">
              نقشه‌های راه
            </Link>
            <ChevronRight className="h-3.5 w-3.5 rotate-180 text-white/40" />
            <span className="text-white font-semibold truncate">{roadmap.title}</span>
          </nav>

          <div className="grid lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-[#7AE36A] tabular-nums">
                <span>{levelMeta.label}</span>
                <span className="text-white/30" aria-hidden="true">
                  ·
                </span>
                <span>{formatPersianInt(roadmap.phases.length)} فاز یادگیری</span>
                <span className="text-white/30" aria-hidden="true">
                  ·
                </span>
                <span>{formatPersianInt(roadmap.stats.totalNodesCount)} مهارت کلیدی</span>
                {roadmap.estimatedTotalHours > 0 && (
                  <>
                    <span className="text-white/30" aria-hidden="true">
                      ·
                    </span>
                    <span>حدود {formatPersianInt(roadmap.estimatedTotalHours)} ساعت</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight text-balance">
                {roadmap.title}
              </h1>

              {roadmap.subtitle && (
                <p className="text-sm sm:text-base font-semibold text-white/90">{roadmap.subtitle}</p>
              )}

              {roadmap.description && (
                <p className="text-xs sm:text-sm text-white/75 max-w-3xl leading-relaxed">
                  {roadmap.description}
                </p>
              )}
            </div>

            {roadmap.placementTest && (
              <div className="lg:col-span-4 flex flex-col items-start lg:items-end gap-2">
                <Link
                  href={`/placement/${roadmap.placementTest.slug}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#7AE36A] text-[#042A1B] hover:bg-[#6acf5a] text-sm font-extrabold transition-colors"
                >
                  <Target className="h-4 w-4 shrink-0" />
                  <span>
                    {roadmap.latestPlacementSummary
                      ? 'مشاهده یا شرکت مجدد در تعیین سطح'
                      : `شروع تعیین سطح رایگان (${formatPersianInt(roadmap.placementTest.estimatedMinutes)} دقیقه)`}
                  </span>
                </Link>
                {roadmap.latestPlacementSummary && (
                  <Link
                    href={`/placement/result/${roadmap.latestPlacementSummary.attemptId}`}
                    className="text-xs text-[#7AE36A] hover:underline font-semibold"
                  >
                    مشاهده آخرین کارنامه تعیین سطح ({formatPersianInt(roadmap.latestPlacementSummary.overallScorePercent)}٪)
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Interactive Roadmap Explorer */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-12">
        <InteractiveRoadmapExplorer roadmap={roadmap} initialNodeId={initialNodeId} />
        <RoadmapInterviewCapstone />
      </main>
    </div>
  );
}
