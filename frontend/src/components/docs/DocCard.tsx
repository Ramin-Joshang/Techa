import React from 'react';
import Link from 'next/link';
import {
  computeCoursePricing,
  type CourseProgressSummaryItemDto,
  type CoursePublicDto,
} from '@techa/shared';
import { BookOpen, Clock, ArrowLeft, Layers, CheckCircle2, Code2, ClipboardCheck } from 'lucide-react';
import CourseCoverMedia from './CourseCoverMedia';
import { formatPersianCount, formatReadingDuration } from '../../lib/format-duration';
import { formatToman } from '../../lib/commerce-client';

const LEVEL_MAP: Record<string, { label: string; dot: string; text: string }> = {
  beginner: { label: 'مقدماتی', dot: 'bg-emerald-500', text: 'text-emerald-800' },
  intermediate: { label: 'متوسط', dot: 'bg-amber-500', text: 'text-amber-800' },
  advanced: { label: 'پیشرفته', dot: 'bg-rose-500', text: 'text-rose-800' },
  all_levels: { label: 'همه سطوح', dot: 'bg-sky-500', text: 'text-sky-800' },
};

interface DocCardProps {
  course: CoursePublicDto;
  progress?: CourseProgressSummaryItemDto;
  progressLoading?: boolean;
}

export default function DocCard({ course, progress, progressLoading = false }: DocCardProps) {
  const levelInfo = LEVEL_MAP[course.level] || {
    label: course.level,
    dot: 'bg-slate-400',
    text: 'text-slate-700',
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
      className="group relative flex flex-col h-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition-all duration-200 hover:border-emerald-500/70 hover:shadow-lg hover:shadow-emerald-950/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
          {/* Unboxed Metadata Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`font-bold inline-flex items-center gap-1.5 ${levelInfo.text}`}>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${levelInfo.dot}`} />
              <span>سطح {levelInfo.label}</span>
            </span>

            <div className="flex flex-wrap items-center gap-2 text-slate-500 font-medium tabular-nums shrink-0">
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-slate-400" />
                <span>{formatPersianCount(totalChapters)} فصل</span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                <span>{formatPersianCount(totalLessons)} درس</span>
              </span>
              {exercisesCount > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <Code2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{formatPersianCount(exercisesCount)} تمرین</span>
                  </span>
                </>
              )}
              {examsCount > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                    <ClipboardCheck className="h-3.5 w-3.5 text-sky-600" />
                    <span>{formatPersianCount(examsCount)} آزمون</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Title */}
          <h3 className="text-lg font-extrabold text-slate-950 group-hover:text-emerald-700 transition-colors line-clamp-2 leading-snug">
            {course.title}
          </h3>

          {/* Summary */}
          <p className="text-[13.5px] text-slate-600 line-clamp-2 leading-relaxed text-right">
            {course.summary}
          </p>
        </div>

        {/* Enrolled Progress Strip (ONLY shown when user has purchased/enrolled in this course) */}
        {progress && (
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-[11px] mb-1.5 tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                {isCompleted && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                <span>
                  {formatPersianCount(progress.completedCount)} از{' '}
                  {formatPersianCount(progress.totalLessonsCount)} درس
                </span>
              </span>
              <span className="font-bold text-emerald-700">
                {formatPersianCount(progress.progressPercent)}٪
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isCompleted ? 'bg-emerald-600' : 'bg-[#042A1B]'
                }`}
                style={{
                  width: `${Math.min(100, Math.max(0, progress.progressPercent))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Footer: Pricing + Duration + CTA */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col gap-3">
          {/* Pricing Row */}
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            {progressLoading ? (
              <div className="h-5 w-28 rounded-md bg-slate-200/80 animate-pulse" />
            ) : isEnrolled ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>ثبت‌نام شده</span>
              </span>
            ) : pricing.isFree ? (
              <span className="text-sm font-black text-emerald-700">رایگان</span>
            ) : (
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[15px] font-black text-slate-950">
                  {formatToman(pricing.effectivePrice)}
                </span>
                {pricing.discountPrice !== null && pricing.discountPercent > 0 && (
                  <>
                    <span className="text-xs font-medium text-slate-400 line-through">
                      {formatToman(pricing.price, { showUnit: false })}
                    </span>
                    <span className="text-[11px] font-extrabold text-rose-600">
                      {formatPersianCount(pricing.discountPercent)}٪ تخفیف
                    </span>
                  </>
                )}
              </div>
            )}

            {course.tags && course.tags.length > 0 && (
              <span
                className="text-[11px] font-mono text-slate-400 truncate max-w-[110px]"
                dir="ltr"
              >
                #{course.tags[0]}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            {readingDuration ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium tabular-nums">
                <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{readingDuration} مطالعه</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400 font-medium">سرفصل‌ها در حال تکمیل</span>
            )}

            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 group-hover:-translate-x-1 transition-transform shrink-0 whitespace-nowrap">
              <span>{isEnrolled ? (isCompleted ? 'مرور دوره' : 'ادامه یادگیری') : 'مشاهده دوره'}</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
