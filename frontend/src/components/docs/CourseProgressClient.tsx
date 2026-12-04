'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import type { CourseOutlinePublicDto, CourseProgressDto } from '@techa/shared';
import { ArrowLeft, CheckCircle2, Play } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  isCourseNotPurchasedError,
  learningClient,
} from '../../lib/learning-client';
import { formatPersianCount } from '../../lib/format-duration';
import CourseOutlineList from './CourseOutlineList';

const CourseProgressContext = createContext<CourseProgressDto | null>(null);

export function CourseProgressProvider({
  courseId,
  children,
}: {
  courseId: string;
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading } = useAuth();
  const [progress, setProgress] = useState<CourseProgressDto | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (isLoading) return;

    if (!isAuthenticated || !courseId) {
      setProgress(null);
      return;
    }

    learningClient
      .getCourseProgress(courseId)
      .then((data) => {
        if (!cancelled) setProgress(data);
      })
      .catch((err) => {
        // Silently ignore 403 COURSE_NOT_PURCHASED — user simply hasn't enrolled yet
        if (!cancelled) {
          if (isCourseNotPurchasedError(err)) {
            setProgress(null);
          } else {
            setProgress(null);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [courseId, isAuthenticated, isLoading]);

  return (
    <CourseProgressContext.Provider value={progress}>
      {children}
    </CourseProgressContext.Provider>
  );
}

export function CourseHeroProgressBar({
  courseSlug,
}: {
  courseSlug: string;
}) {
  const progress = useContext(CourseProgressContext);
  if (!progress) return null;

  const isCompleted = progress.progressPercent >= 100;
  const continueHref = progress.lastLessonSlug
    ? `/docs/${courseSlug}/${progress.lastLessonSlug}`
    : `/docs/${courseSlug}`;

  return (
    <div className="rounded-xl bg-white/10 border border-white/15 p-4 space-y-2.5 max-w-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#7AE36A]">
          {isCompleted ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" />
          )}
          <span>{isCompleted ? 'این دوره را تکمیل کرده‌اید' : 'پیشرفت شما در این دوره'}</span>
        </span>
        <span className="font-bold text-white tabular-nums">
          {formatPersianCount(progress.completedCount)} از{' '}
          {formatPersianCount(progress.totalLessonsCount)} درس (
          {formatPersianCount(progress.progressPercent)}٪)
        </span>
      </div>

      <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#7AE36A] transition-all duration-500"
          style={{ width: `${Math.min(100, Math.max(0, progress.progressPercent))}%` }}
        />
      </div>

      {progress.lastLessonSlug && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-white/75 truncate">
            آخرین درس مشاهده‌شده:{' '}
            <span className="font-semibold text-white">{progress.lastLessonTitle}</span>
          </p>
          <Link
            href={continueHref}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#7AE36A] hover:text-white transition-colors shrink-0"
          >
            <span>ادامه از آخرین درس</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}

export function CourseOutlineWithProgress({
  courseSlug,
  chapters,
}: {
  courseSlug: string;
  chapters: CourseOutlinePublicDto['chapters'];
}) {
  const progress = useContext(CourseProgressContext);
  return (
    <CourseOutlineList
      courseSlug={courseSlug}
      chapters={chapters}
      completedLessonIds={progress?.completedLessonIds}
    />
  );
}
