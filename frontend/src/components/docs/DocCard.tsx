import React from 'react';
import Link from 'next/link';
import {
  computeCoursePricing,
  type CourseProgressSummaryItemDto,
  type CoursePublicDto,
} from '@techa/shared';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  Layers,
} from 'lucide-react';
import CourseCoverMedia from './CourseCoverMedia';
import { formatPersianCount, formatReadingDuration } from '../../lib/format-duration';
import { formatToman } from '../../lib/commerce-client';

const LEVEL_MAP: Record<string, { label: string; tone: string }> = {
  beginner: { label: 'مقدماتی', tone: 'text-emerald-800' },
  intermediate: { label: 'متوسط', tone: 'text-amber-800' },
  advanced: { label: 'پیشرفته', tone: 'text-rose-800' },
  all_levels: { label: 'همه سطوح', tone: 'text-sky-800' },
};

interface DocCardProps {
  course: CoursePublicDto;
  progress?: CourseProgressSummaryItemDto;
  progressLoading?: boolean;
}

export default function DocCard({ course, progress, progressLoading = false }: DocCardProps) {
  const levelInfo = LEVEL_MAP[course.level] || {
    label: course.level,
    tone: 'text-slate-700',
  };

  const totalChapters = course.stats?.totalChapters ?? 0;
  const totalLessons = course.stats?.totalLessons ?? 0;
  const exercisesCount = course.exercisesCount ?? 0;
  const examsCount = course.examsCount ?? 0;
  const readingDuration = formatReadingDuration(course.stats?.estimatedReadingTimeMinutes);

  const pricing = computeCoursePricing({
    price: course.price,
    discountPrice: course.discountPrice,
    isFree: course.isFree,
  });

  const isEnrolled = Boolean(progress);
  const isCompleted = Boolean(progress && progress.progressPercent >= 100);
  const targetHref = `/docs/${course.slug}`;

  return (
    <Link
      href={targetHref}
      className="group relative flex flex-col h-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/70 hover:shadow-xl hover:shadow-emerald-950/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
    >
      {/* Course Cover Header */}
      <CourseCoverMedia
        title={course.title}
        slug={course.slug}
        coverStorageKey={course.coverStorageKey}
        icon={course.icon}
        className="h-44 border-b border-slate-100"
      />

      <div className="flex-1 flex flex-col justify-between p-5 sm:p-6">
        <div className="space-y-3">
          {/* Editorial Eyebrow: Level + Core Curriculum Counts */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className={`font-extrabold ${levelInfo.tone}`}>
              سطح {levelInfo.label}
            </span>

            <div className="flex items-center gap-2 text-slate-500 font-medium tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-slate-400" />
                <span>{formatPersianCount(totalChapters)} فصل</span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                <span>{formatPersianCount(totalLessons)} درس</span>
              </span>
            </div>
          </div>

          {/* Course Title */}
          <h3 className="text-[17px] sm:text-lg font-extrabold text-slate-950 group-hover:text-emerald-800 transition-colors line-clamp-2 leading-snug text-balance">
            {course.title}
          </h3>

          {/* Course Summary */}
          <p className="text-[13.5px] text-slate-600 line-clamp-2 leading-6 text-right">
            {course.summary}
          </p>

          {/* Practical Content Strip: Exercises, Exams & Reading Time */}
          {(exercisesCount > 0 || examsCount > 0 || readingDuration) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11.5px] text-slate-500 tabular-nums">
              {exercisesCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <Code2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>{formatPersianCount(exercisesCount)} تمرین</span>
                </span>
              )}
              {exercisesCount > 0 && (examsCount > 0 || readingDuration) && (
                <span className="text-slate-300" aria-hidden="true">·</span>
              )}
              {examsCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                  <ClipboardCheck className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                  <span>{formatPersianCount(examsCount)} آزمون</span>
                </span>
              )}
              {examsCount > 0 && readingDuration && (
                <span className="text-slate-300" aria-hidden="true">·</span>
              )}
              {readingDuration && (
                <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>{readingDuration}</span>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 space-y-3.5">
          {/* Enrolled Progress Strip (ONLY shown when user has purchased/enrolled) */}
          {progress && (
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] mb-1.5 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  {isCompleted && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                  <span>
                    {formatPersianCount(progress.completedCount)} از{' '}
                    {formatPersianCount(progress.totalLessonsCount)} درس
                  </span>
                </span>
                <span className="font-extrabold text-emerald-700">
                  {formatPersianCount(progress.progressPercent)}٪
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isCompleted ? 'bg-emerald-600' : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, progress.progressPercent))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Footer: Status / Pricing + Unified Course Link CTA */}
          <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0 tabular-nums">
              {progressLoading ? (
                <div className="h-5 w-24 rounded-md bg-slate-200/80 animate-pulse" />
              ) : isEnrolled ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{isCompleted ? 'تکمیل‌شده' : 'ثبت‌نام شده'}</span>
                </span>
              ) : pricing.isFree ? (
                <span className="text-sm font-black text-emerald-700">رایگان</span>
              ) : (
                <div className="flex flex-col">
                  {pricing.discountPrice !== null && pricing.discountPercent > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] leading-tight">
                      <span className="font-medium text-slate-400 line-through">
                        {formatToman(pricing.price, { showUnit: false })}
                      </span>
                      <span className="font-extrabold text-rose-600">
                        {formatPersianCount(pricing.discountPercent)}٪ تخفیف
                      </span>
                    </div>
                  )}
                  <span className="text-[15px] font-black text-slate-950 leading-snug">
                    {formatToman(pricing.effectivePrice)}
                  </span>
                </div>
              )}
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 group-hover:text-emerald-700 shrink-0 whitespace-nowrap transition-colors">
              <span>مشاهده دوره</span>
              <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-1" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
