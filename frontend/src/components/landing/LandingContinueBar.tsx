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
      className="relative z-20 border-b border-[#7AE36A]/20 bg-[#02170f]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7AE36A]/25 bg-[#7AE36A]/10 text-[#7AE36A]">
            {item.lastLessonTitle ? (
              <PlayCircle className="h-4.5 w-4.5" />
            ) : (
              <BookOpen className="h-4.5 w-4.5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-bold text-[#7AE36A]">ادامه مسیر شما</span>
              <span className="text-white/25">·</span>
              <span className="truncate font-semibold text-white">{item.courseTitle}</span>
              {item.lastLessonTitle && (
                <>
                  <span className="hidden text-white/25 sm:inline">·</span>
                  <span className="hidden truncate text-emerald-100/70 sm:inline">
                    {item.lastLessonTitle}
                  </span>
                </>
              )}
            </div>

            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10 sm:w-44">
                <div
                  className="h-full rounded-full bg-[#7AE36A] transition-all duration-500"
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-emerald-100/75 tabular-nums">
                {formatPersianInt(clampedProgress)}٪ تکمیل ({formatPersianInt(item.completedCount)} از{' '}
                {formatPersianInt(item.totalLessonsCount)} درس)
              </span>
            </div>
          </div>
        </div>

        <Link
          href={targetHref}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#7AE36A]/35 bg-[#7AE36A]/12 px-3.5 py-2 text-xs font-bold text-[#7AE36A] transition-colors hover:bg-[#7AE36A] hover:text-[#042A1B] sm:self-center"
        >
          <span>ادامه آخرین درس</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  );
}
