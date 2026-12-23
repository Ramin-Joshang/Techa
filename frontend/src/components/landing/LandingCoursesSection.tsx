import React from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { LANDING_TRUST_THRESHOLDS, type CoursePublicDto } from '@techa/shared';
import CoursesProgressGrid from '../docs/CoursesProgressGrid';
import { formatPersianInt } from '../../lib/roadmaps-placement-client';

interface LandingCoursesSectionProps {
  courses: CoursePublicDto[];
  totalCoursesCount: number;
}

export default function LandingCoursesSection({
  courses,
  totalCoursesCount,
}: LandingCoursesSectionProps) {
  const showCount = totalCoursesCount >= LANDING_TRUST_THRESHOLDS.courses;

  return (
    <section
      aria-label="دوره‌های تخصصی تکا"
      className="relative border-y border-slate-200/80 bg-[#f6f9f7] py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
              <BookOpen className="h-4 w-4" />
              <span>
                {showCount
                  ? `${formatPersianInt(totalCoursesCount)}+ دوره فعال و در حال به‌روزرسانی`
                  : 'کاتالوگ دوره‌های تخصصی'}
              </span>
            </div>
            <h2 className="mt-2.5 text-balance text-2xl font-black leading-tight text-slate-900 sm:text-4xl">
              دوره‌هایی که برای یادگیری واقعی ساخته شده‌اند
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600 sm:text-[15px]">
              هر دوره شامل آموزش گام‌به‌گام، سندباکس اجرای زنده، تمرین‌های ۴ سطحی، آزمون تحلیلی و اتصال
              مستقیم به سوالات مصاحبه است.
            </p>
          </div>

          <Link
            href="/docs"
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-2xl border border-emerald-700/20 bg-white px-5 py-3 text-xs font-extrabold text-emerald-900 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-600/50 hover:bg-emerald-50 sm:self-auto"
          >
            <span>مشاهده همه دوره‌ها</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10">
          {courses.length > 0 ? (
            <CoursesProgressGrid courses={courses} />
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-emerald-700/70" />
              <p className="mt-3 text-sm font-bold text-slate-800">
                دوره‌های تخصصی به‌زودی در این بخش منتشر می‌شوند.
              </p>
              <Link
                href="/docs"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
              >
                <span>رفتن به کاتالوگ دوره‌ها</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
