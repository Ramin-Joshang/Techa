'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CourseExercisesSummaryDto, ExerciseDifficulty } from '@techa/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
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

  const completionPercent =
    summary.totalCount > 0
      ? Math.min(100, Math.round((summary.completedCount / summary.totalCount) * 100))
      : 0;

  return (
    <section
      id="course-exercises"
      aria-labelledby="course-exercises-heading"
      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#042A1B] text-[#7AE36A]">
              <Code2 className="h-4 w-4" />
            </span>
            <h2
              id="course-exercises-heading"
              className="text-lg sm:text-xl font-extrabold text-slate-950"
            >
              تمرین‌های عملی این دوره
            </h2>
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-800 tabular-nums">
              {summary.totalCount.toLocaleString('fa-IR')} تمرین
            </span>
            {!summary.isPurchased && summary.freePreviewCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 tabular-nums">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                {summary.freePreviewCount.toLocaleString('fa-IR')} تمرین رایگان (دمو)
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            تمامی تمرین‌ها در محیط کدنویسی زنده اجرا می‌شوند و شامل راهنمای مرحله‌ای، راه‌حل استاندارد
            و بازبینی استاد در پروژه‌های منتخب هستند.
          </p>
        </div>

        {/* 4-Level Difficulty Breakdown */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 tabular-nums">
          {DIFFICULTY_ORDER.map((diff) => {
            const count = summary.byDifficulty[diff] || 0;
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

      {/* Enrolled Student Progress Bar */}
      {summary.isPurchased && (
        <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>پیشرفت شما در تمرین‌های دوره</span>
            </span>
            <span className="text-emerald-800 tabular-nums">
              {summary.completedCount.toLocaleString('fa-IR')} از{' '}
              {summary.totalCount.toLocaleString('fa-IR')} حل‌شده ({completionPercent.toLocaleString('fa-IR')}٪)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-emerald-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Sample Exercises Grid */}
      {summary.sampleExercises.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {summary.sampleExercises.map((ex) => {
            const diffMeta = EXERCISE_DIFFICULTY_META[ex.difficulty];
            const modeMeta = EXERCISE_REVIEW_MODE_META[ex.reviewMode];
            const isFreeDemo = ex.isFreePreview && !summary.isPurchased;
            const isLocked = !summary.isPurchased && !ex.isFreePreview;
            const exerciseUrl = `/docs/${courseSlug}/${ex.lessonSlug}?exercise=${encodeURIComponent(
              ex.id
            )}`;

            return (
              <article
                key={ex.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isLocked
                    ? 'border-slate-200/80 bg-white/70'
                    : 'border-slate-200 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${diffMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                      {diffMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${modeMeta.className}`}
                    >
                      {modeMeta.shortLabel}
                    </span>
                    {isFreeDemo && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                        <Sparkles className="h-3 w-3 text-emerald-600" />
                        رایگان
                      </span>
                    )}
                    {isLocked && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                        <Lock className="h-2.5 w-2.5" />
                        ویژه خریداران دوره
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-extrabold text-slate-950 line-clamp-1">
                    {ex.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-5">{ex.summary}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-500 truncate">
                    درس: {ex.lessonTitle}
                  </span>

                  {isLocked ? (
                    <a
                      href="#course-purchase"
                      className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-emerald-800 shrink-0"
                    >
                      <Lock className="h-3 w-3" />
                      <span>ثبت‌نام برای دسترسی</span>
                    </a>
                  ) : (
                    <Link
                      href={exerciseUrl}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors shrink-0 ${
                        isFreeDemo
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-[#042A1B] text-white hover:bg-[#053723]'
                      }`}
                    >
                      <span>{isFreeDemo ? 'امتحان تمرین رایگان' : 'حل تمرین'}</span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Subtle conversion footer when non-buyer has locked exercises */}
      {!summary.isPurchased && summary.totalCount > summary.freePreviewCount && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-900/15 bg-[#042A1B] px-4 py-3.5 text-white">
          <div className="text-xs leading-6 text-emerald-50">
            با ثبت‌نام در دوره {courseTitle ? `«${courseTitle}»` : ''} به هر{' '}
            <strong className="text-[#7AE36A] tabular-nums">
              {summary.totalCount.toLocaleString('fa-IR')} تمرین
            </strong>
            ، راه‌حل‌های استاندارد و بازبینی کد توسط استاد دسترسی کامل خواهید داشت.
          </div>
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
