'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CourseExercisesSummaryDto, ExerciseDifficulty } from '@techa/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  EXERCISE_DIFFICULTY_META,
  exercisesClient,
} from '../../../lib/exercises-client';

interface CourseExercisesSummarySectionProps {
  courseSlug: string;
  courseTitle?: string;
}

const DIFFICULTY_ORDER: ExerciseDifficulty[] = ['easy', 'medium', 'hard', 'challenge'];

export default function CourseExercisesSummarySection({
  courseSlug,
  courseTitle,
}: CourseExercisesSummarySectionProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [summary, setSummary] = useState<CourseExercisesSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    exercisesClient
      .getCourseExercisesSummary(courseSlug)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        if (active) setSummary(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseSlug, authLoading, isAuthenticated]);

  if (loading || !summary || summary.totalCount === 0) {
    return null;
  }

  const solvedCount = summary.solvedCount ?? summary.completedCount ?? 0;
  const freePreviewCount = summary.freePreviewCount ?? summary.freeCount ?? 0;
  const countsByDifficulty = summary.byDifficulty ?? summary.countsByDifficulty ?? {
    easy: 0,
    medium: 0,
    hard: 0,
    challenge: 0,
  };
  const completionPercent =
    typeof summary.progressPercent === 'number'
      ? Math.min(100, Math.max(0, summary.progressPercent))
      : summary.totalCount > 0
        ? Math.min(100, Math.round((solvedCount / summary.totalCount) * 100))
        : 0;

  return (
    <section
      id="course-exercises"
      aria-labelledby="course-exercises-heading"
      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6 space-y-4"
    >
      {/* Compact Header & Difficulty Breakdown */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#042A1B] text-[#7AE36A] shrink-0">
            <Code2 className="h-4.5 w-4.5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="course-exercises-heading"
                className="text-base sm:text-lg font-extrabold text-slate-950"
              >
                تمرین‌های عملی این دوره
              </h2>
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-800 tabular-nums">
                {summary.totalCount.toLocaleString('fa-IR')} تمرین
              </span>
              {!summary.isPurchased && freePreviewCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 tabular-nums">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  {freePreviewCount.toLocaleString('fa-IR')} تمرین رایگان
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              تمرین‌های هر درس داخل صفحه همان درس در محیط کدنویسی زنده در دسترس هستند.
            </p>
          </div>
        </div>

        {/* Subtle 4-Level Difficulty Breakdown */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 tabular-nums">
          {DIFFICULTY_ORDER.map((diff) => {
            const count = countsByDifficulty[diff] || 0;
            if (count === 0) return null;
            const meta = EXERCISE_DIFFICULTY_META[diff];
            return (
              <span
                key={diff}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${meta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                <span>{meta.label}:</span>
                <span>{count.toLocaleString('fa-IR')}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Purchased User: Overall Exercise Progress Card */}
      {summary.isPurchased ? (
        <div className="rounded-xl border border-emerald-200/90 bg-white p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>پیشرفت کلی شما در تمرین‌های دوره</span>
            </span>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-emerald-800">
                {solvedCount.toLocaleString('fa-IR')} از{' '}
                {summary.totalCount.toLocaleString('fa-IR')} تمرین حل‌شده (
                {completionPercent.toLocaleString('fa-IR')}٪)
              </span>
              <Link
                href="/account/exercises"
                className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-950 transition-colors"
              >
                <span>تمرین‌های من</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={completionPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="درصد پیشرفت تمرین‌های دوره"
            className="h-2 w-full rounded-full bg-emerald-100 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
      ) : (
        /* Non-buyer: Concise Enrollment Note */
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-900/15 bg-[#042A1B] px-4 py-3 text-white">
          <p className="text-xs leading-6 text-emerald-50">
            با ثبت‌نام در دوره {courseTitle ? `«${courseTitle}»` : ''} به تمام{' '}
            <strong className="text-[#7AE36A] tabular-nums">
              {summary.totalCount.toLocaleString('fa-IR')} تمرین عملی
            </strong>
            ، راهنمای مرحله‌ای، راه‌حل استاندارد و بازبینی استاد دسترسی کامل خواهید داشت.
          </p>
          <a
            href="#course-purchase"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#7AE36A] px-4 py-2 text-xs font-black text-[#042A1B] hover:bg-[#8be97d] transition-colors shrink-0"
          >
            <span>ثبت‌نام در دوره</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </section>
  );
}
