'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, PlayCircle } from 'lucide-react';
import type { ContinueLearningItemDto } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import { learningClient } from '../../lib/learning-client';
import { formatPersianInt } from '../../lib/roadmaps-placement-client';

export default function LandingContinueBar() {
  const { isAuthenticated, isLoading } = useAuth();
  const [item, setItem] = useState<ContinueLearningItemDto | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    if (isLoading) {
      return;
    }

    if (!isAuthenticated) {
      setItem(null);
      setReady(true);
      return;
    }

    setReady(false);
    learningClient
      .getContinueLearning(1)
      .then((items) => {
        if (!active) return;
        setItem(items.length > 0 ? items[0] : null);
      })
      .catch(() => {
        if (!active) return;
        setItem(null);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, isLoading]);

  if (isLoading || !ready || !isAuthenticated || !item) {
    return null;
  }

  const clampedProgress = Math.min(100, Math.max(0, Math.round(item.progressPercent || 0)));
  const targetHref = item.continueUrl || `/docs/${item.courseSlug}`;

  return (
    <section
      aria-label="ادامه یادگیری شما"
      className="relative z-20 border-b border-slate-200/80 bg-white shadow-sm"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-indigo-600">
            {item.lastLessonTitle ? (
              <PlayCircle className="h-[18px] w-[18px]" />
            ) : (
              <BookOpen className="h-[18px] w-[18px]" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-bold text-slate-900">ادامه مسیر شما</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="truncate font-semibold text-slate-700">{item.courseTitle}</span>
              {item.lastLessonTitle && (
                <>
                  <span className="hidden text-slate-300 sm:inline" aria-hidden="true">·</span>
                  <span className="hidden truncate text-slate-500 sm:inline">
                    {item.lastLessonTitle}
                  </span>
                </>
              )}
            </div>

            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:w-44">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                {formatPersianInt(clampedProgress)}٪ تکمیل ({formatPersianInt(item.completedCount)} از{' '}
                {formatPersianInt(item.totalLessonsCount)} درس)
              </span>
            </div>
          </div>
        </div>

        <Link
          href={targetHref}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-slate-800 sm:self-center"
        >
          <span>ادامه درس</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  );
}
