'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Briefcase, CheckCircle2, Flame, Sparkles, Unlock } from 'lucide-react';
import type { CourseInterviewsSummaryDto } from '@techa/shared';
import {
  INTERVIEW_PHASE_META,
  INTERVIEW_PHASE_ORDER,
  formatFaNumber,
  interviewClient,
} from '../../lib/interview-client';

interface CourseInterviewsSummarySectionProps {
  courseSlug: string;
  courseTitle: string;
}

export default function CourseInterviewsSummarySection({
  courseSlug,
  courseTitle,
}: CourseInterviewsSummarySectionProps) {
  const [summary, setSummary] = useState<CourseInterviewsSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await interviewClient.getCourseSummary(courseSlug);
        if (active) setSummary(data);
      } catch {
        if (active) setSummary(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [courseSlug]);

  if (loading || !summary || summary.totalCount === 0) {
    return null;
  }

  const masteredPercent =
    summary.totalCount > 0 ? Math.round((summary.masteredCountForUser / summary.totalCount) * 100) : 0;

  const phaseLabelColors: Record<string, string> = {
    phase_1_screening: 'text-emerald-700',
    phase_2_core: 'text-indigo-700',
    phase_3_live_coding: 'text-amber-700',
    phase_4_mock_senior: 'text-violet-700',
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-violet-50/70 via-white to-slate-50 p-6 sm:p-7 text-slate-900 shadow-sm overflow-hidden relative">
      <div className="pointer-events-none absolute -top-20 -left-20 h-52 w-52 rounded-full bg-violet-200/35 blur-3xl" />

      <div className="relative space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700">
              <Briefcase className="h-4 w-4" />
              <span>بانک سوالات مصاحبه متصل به این دوره</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
              آمادگی مصاحبه «{courseTitle}» با {formatFaNumber(summary.totalCount)} سوال واقعی بازار کار
            </h2>
          </div>

          <Link
            href={`/interview-bank?relatedCourseId=${encodeURIComponent(summary.courseId)}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-extrabold transition-colors shadow-sm shrink-0"
          >
            <span>ورود به سوالات مصاحبه دوره</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>

        {/* Phase Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {INTERVIEW_PHASE_ORDER.map((phase) => {
            const meta = INTERVIEW_PHASE_META[phase];
            const count = summary.countsByPhase?.[phase] || 0;
            const labelTone = phaseLabelColors[phase] || 'text-violet-700';
            return (
              <div
                key={phase}
                className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 space-y-0.5 shadow-sm"
              >
                <div className={`text-[11px] font-bold ${labelTone}`}>
                  فاز {meta.step} · {meta.shortTitle}
                </div>
                <div className="text-lg font-black text-slate-900 tabular-nums">
                  {formatFaNumber(count)} <span className="text-[11px] font-medium text-slate-500">سوال</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* User Progress Strip & Free Sample Links */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-3 border-t border-slate-200/80">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Unlock className="h-3.5 w-3.5 text-violet-600" />
              <span>باز شده برای شما: {formatFaNumber(summary.unlockedCountForUser)} از {formatFaNumber(summary.totalCount)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>مسلط شده: {formatFaNumber(summary.masteredCountForUser)} ({formatFaNumber(masteredPercent)}٪)</span>
            </span>
          </div>

          {summary.freeSampleQuestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                <span>نمونه رایگان:</span>
              </span>
              {summary.freeSampleQuestions.slice(0, 2).map((q) => (
                <Link
                  key={q.id}
                  href={`/interview-bank/${q.slug}`}
                  className="inline-flex items-center gap-1.5 max-w-[260px] truncate px-3 py-1.5 rounded-lg bg-white hover:bg-violet-50 border border-slate-200 hover:border-violet-300 text-[11px] font-semibold text-slate-800 transition-colors"
                >
                  {q.isHot && <Flame className="h-3 w-3 text-amber-500 shrink-0" />}
                  <span className="truncate">{q.title}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
