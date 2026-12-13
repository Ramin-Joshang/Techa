'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { CourseOutlinePublicDto, CourseProgressDto } from '@techa/shared';
import { AlertCircle, ArrowLeft, CheckCircle2, Play } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  isCourseNotPurchasedError,
  learningClient,
} from '../../lib/learning-client';
import { formatPersianCount } from '../../lib/format-duration';
import CourseOutlineList from './CourseOutlineList';

interface CourseProgressContextValue {
  progress: CourseProgressDto | null;
  isLoading: boolean;
  hasResolved: boolean;
  refreshProgress: () => Promise<CourseProgressDto | null>;
}

const CourseProgressContext = createContext<CourseProgressContextValue>({
  progress: null,
  isLoading: false,
  hasResolved: false,
  refreshProgress: async () => null,
});

export function useCourseProgress(): CourseProgressContextValue {
  return useContext(CourseProgressContext);
}

export function CourseProgressProvider({
  courseId,
  initialProgress = null,
  serverResolved = false,
  children,
}: {
  courseId: string;
  initialProgress?: CourseProgressDto | null;
  serverResolved?: boolean;
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [progress, setProgress] = useState<CourseProgressDto | null>(
    serverResolved ? initialProgress : null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [hasResolved, setHasResolved] = useState(serverResolved);
  const [hydratedCourseId, setHydratedCourseId] = useState<string | null>(
    serverResolved ? courseId : null
  );

  useEffect(() => {
    if (serverResolved) {
      setProgress(initialProgress);
      setHasResolved(true);
      setHydratedCourseId(courseId);
      setIsLoading(false);
    }
  }, [courseId, initialProgress, serverResolved]);

  const refreshProgress = useCallback(async (): Promise<CourseProgressDto | null> => {
    if (!isAuthenticated || !courseId) {
      setProgress(null);
      setHasResolved(true);
      return null;
    }
    setIsLoading(true);
    try {
      const data = await learningClient.getCourseProgress(courseId);
      setProgress(data);
      setHasResolved(true);
      setHydratedCourseId(courseId);
      return data;
    } catch (err) {
      // Silently ignore 403 COURSE_NOT_PURCHASED — user simply hasn't enrolled yet
      if (isCourseNotPurchasedError(err)) {
        setProgress(null);
      } else {
        setProgress(null);
      }
      setHasResolved(true);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [courseId, isAuthenticated]);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return;

    if (!isAuthenticated || !courseId) {
      setProgress(null);
      setIsLoading(false);
      setHasResolved(true);
      return;
    }

    // If SSR already resolved this course's enrollment/progress for this user, skip redundant refetch flash
    if (serverResolved && hydratedCourseId === courseId) {
      setHasResolved(true);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    learningClient
      .getCourseProgress(courseId)
      .then((data) => {
        if (!cancelled) {
          setProgress(data);
          setHydratedCourseId(courseId);
          setHasResolved(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (isCourseNotPurchasedError(err)) {
            setProgress(null);
          } else {
            setProgress(null);
          }
          setHydratedCourseId(courseId);
          setHasResolved(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courseId, isAuthenticated, authLoading, serverResolved, hydratedCourseId]);

  const value = useMemo(
    () => ({ progress, isLoading, hasResolved, refreshProgress }),
    [progress, isLoading, hasResolved, refreshProgress]
  );

  return (
    <CourseProgressContext.Provider value={value}>
      {children}
    </CourseProgressContext.Provider>
  );
}

export function CourseHeroProgressBar({
  courseSlug,
}: {
  courseSlug: string;
}) {
  const { progress } = useContext(CourseProgressContext);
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

export function CourseHeroPrimaryCta({
  courseSlug,
  firstLessonSlug,
}: {
  courseSlug: string;
  firstLessonSlug: string | null;
}) {
  const { progress } = useContext(CourseProgressContext);

  if (!firstLessonSlug) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-xs sm:text-sm text-white/85 font-medium">
        <AlertCircle className="h-4 w-4 text-[#7AE36A] shrink-0" />
        <span>سرفصل‌ها و درس‌های این دوره هنوز منتشر نشده است</span>
      </div>
    );
  }

  const isEnrolled = Boolean(progress);
  const isCompleted = Boolean(progress && progress.progressPercent >= 100);
  const targetSlug = progress?.lastLessonSlug || firstLessonSlug;
  const href = `/docs/${courseSlug}/${targetSlug}`;
  const label = isEnrolled
    ? isCompleted
      ? 'مرور دوره'
      : 'ادامه یادگیری'
    : 'شروع یادگیری از درس اول';

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 rounded-xl bg-[#7AE36A] hover:bg-[#6acf5a] text-[#042A1B] px-6 py-3 text-sm font-extrabold transition-colors"
    >
      <span>{label}</span>
      <ArrowLeft className="h-4 w-4" />
    </Link>
  );
}

export function CourseOutlineWithProgress({
  courseSlug,
  chapters,
}: {
  courseSlug: string;
  chapters: CourseOutlinePublicDto['chapters'];
}) {
  const { progress } = useContext(CourseProgressContext);
  return (
    <CourseOutlineList
      courseSlug={courseSlug}
      chapters={chapters}
      completedLessonIds={progress?.completedLessonIds}
    />
  );
}
