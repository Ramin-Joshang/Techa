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

  return (
    <section className="rounded-2xl border border-[#7AE36A]/25 bg-gradient-to-br from-[#042A1B] via-[#053321] to-[#031f14] p-6 sm:p-7 text-white shadow-lg overflow-hidden relative">
      <div className="pointer-events-none absolute -top-20 -left-20 h-52 w-52 rounded-full bg-[#7AE36A]/15 blur-3xl" />

      <div className="relative space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7AE36A]">
              <Briefcase className="h-4 w-4" />
              <span>بانک سوالات مصاحبه متصل به این دوره</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-snug">
              آمادگی مصاحبه «{courseTitle}» با {formatFaNumber(summary.totalCount)} سوال واقعی بازار کار
            </h2>
          </div>

          <Link
            href={`/interview-bank?relatedCourseId=${encodeURIComponent(summary.courseId)}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7AE36A] hover:bg-[#6ad45a] text-[#042A1B] text-xs sm:text-sm font-extrabold transition-colors shrink-0"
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
            return (
              <div
                key={phase}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 space-y-0.5"
              >
                <div className={`text-[11px] font-bold ${meta.accentClass}`}>
                  فاز {meta.step} · {meta.shortTitle}
                </div>
                <div className="text-lg font-black text-white tabular-nums">
                  {formatFaNumber(count)} <span className="text-[11px] font-medium text-slate-300">سوال</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* User Progress Strip & Free Sample Links */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Unlock className="h-3.5 w-3.5 text-[#7AE36A]" />
              <span>باز شده برای شما: {formatFaNumber(summary.unlockedCountForUser)} از {formatFaNumber(summary.totalCount)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              <span>مسلط شده: {formatFaNumber(summary.masteredCountForUser)} ({formatFaNumber(masteredPercent)}٪)</span>
            </span>
          </div>

          {summary.freeSampleQuestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-300 inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-[#7AE36A]" />
                <span>نمونه رایگان:</span>
              </span>
              {summary.freeSampleQuestions.slice(0, 2).map((q) => (
                <Link
                  key={q.id}
                  href={`/interview-bank/${q.slug}`}
                  className="inline-flex items-center gap-1.5 max-w-[260px] truncate px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white transition-colors"
                >
                  {q.isHot && <Flame className="h-3 w-3 text-orange-300 shrink-0" />}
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
