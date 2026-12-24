'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CourseExercisesSummaryDto, ExerciseDifficulty } from '@techa/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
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
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 space-y-5"
    >
      {/* Header & Unboxed Difficulty Breakdown */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 shrink-0">
            <Code2 className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2
                id="course-exercises-heading"
                className="text-base sm:text-lg font-extrabold text-slate-950"
              >
                تمرین‌های عملی دوره
              </h2>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                {summary.totalCount.toLocaleString('fa-IR')} تمرین
                {!summary.isPurchased && freePreviewCount > 0
                  ? ` · ${freePreviewCount.toLocaleString('fa-IR')} تمرین رایگان`
                  : ''}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              تمرین‌های هر درس داخل صفحه همان درس در محیط کدنویسی زنده قابل حل و بررسی هستند.
            </p>
          </div>
        </div>

        {/* Clean Tabular Difficulty Breakdown */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold tabular-nums shrink-0">
          {DIFFICULTY_ORDER.map((diff) => {
            const count = countsByDifficulty[diff] || 0;
            if (count === 0) return null;
            const meta = EXERCISE_DIFFICULTY_META[diff];
            return (
              <span
                key={diff}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${meta.badgeClass}`}
              >
                <span>{meta.label}:</span>
                <span>{count.toLocaleString('fa-IR')}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Purchased User: Clean Exercise Progress Bar */}
      {summary.isPurchased ? (
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>پیشرفت کلی شما در تمرین‌ها</span>
            </span>
            <div className="flex items-center gap-3.5 tabular-nums">
              <span className="text-emerald-700">
                {solvedCount.toLocaleString('fa-IR')} از{' '}
                {summary.totalCount.toLocaleString('fa-IR')} تمرین حل‌شده (
                {completionPercent.toLocaleString('fa-IR')}٪)
              </span>
              <Link
                href="/account/exercises"
                className="inline-flex items-center gap-1 text-slate-700 hover:text-emerald-800 transition-colors"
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
            className="h-2 w-full rounded-full bg-slate-100 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs leading-6 text-slate-600">
            با ثبت‌نام در دوره {courseTitle ? `«${courseTitle}»` : ''} به تمام{' '}
            <strong className="text-slate-900 tabular-nums">
              {summary.totalCount.toLocaleString('fa-IR')} تمرین عملی
            </strong>
            ، راهنمای مرحله‌ای، راه‌حل استاندارد و بازبینی استاد دسترسی کامل خواهید داشت.
          </p>
          <a
            href="#course-purchase"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors shrink-0 whitespace-nowrap"
          >
            <span>ثبت‌نام در دوره</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </section>
  );
}
