'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ContinueLearningItemDto } from '@techa/shared';
import { ArrowLeft, Play } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatPersianRelative, learningClient } from '../../lib/learning-client';
import { formatPersianCount } from '../../lib/format-duration';

/**
 * Shown at the top of the /docs catalog ONLY when the user is authenticated
 * AND has at least one active enrolled course. Never renders for guests or non-enrolled users.
 */
interface ContinueLearningBannerProps {
  initialItem?: ContinueLearningItemDto | null;
  serverResolved?: boolean;
}

export default function ContinueLearningBanner({
  initialItem = null,
  serverResolved = false,
}: ContinueLearningBannerProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const [item, setItem] = useState<ContinueLearningItemDto | null>(
    serverResolved ? initialItem : null
  );

  useEffect(() => {
    if (serverResolved) {
      setItem(initialItem);
    }
  }, [initialItem, serverResolved]);

  useEffect(() => {
    let cancelled = false;
    if (isLoading) return;
    if (!isAuthenticated) {
      setItem(null);
      return;
    }
    if (serverResolved) return;

    learningClient
      .getContinueLearning(1)
      .then((items) => {
        if (!cancelled) setItem(items[0] ?? null);
      })
      .catch(() => {
        if (!cancelled) setItem(null);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isLoading, serverResolved]);

  if (!item) return null;

  return (
    <section
      aria-label="ادامه یادگیری"
      className="rounded-2xl bg-[#042A1B] text-white p-5 sm:p-6 border border-emerald-950/30 flex flex-col md:flex-row md:items-center justify-between gap-5"
    >
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#7AE36A]">
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>ادامه آخرین دوره شما</span>
          <span className="text-white/30">·</span>
          <span className="text-emerald-100/75 font-normal">
            {formatPersianRelative(item.lastAccessedAt)}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2.5">
          <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
            {item.courseTitle}
          </h2>
          {item.lastLessonTitle && (
            <p className="text-xs text-emerald-100/80 truncate">
              آخرین درس: <span className="font-semibold text-white">{item.lastLessonTitle}</span>
            </p>
          )}
        </div>

        <div className="max-w-md pt-1">
          <div className="flex items-center justify-between text-[11px] text-emerald-100/80 mb-1.5 tabular-nums">
            <span>
              {formatPersianCount(item.completedCount)} از{' '}
              {formatPersianCount(item.totalLessonsCount)} درس تکمیل‌شده
            </span>
            <span className="font-bold text-[#7AE36A]">
              {formatPersianCount(item.progressPercent)}٪
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7AE36A] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, item.progressPercent))}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <Link
          href="/account/courses"
          className="rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors"
        >
          دوره‌های من
        </Link>
        <Link
          href={item.continueUrl}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#7AE36A] hover:bg-[#8ef07f] px-4 py-2.5 text-xs font-extrabold text-[#042A1B] transition-colors"
        >
          <span>ادامه یادگیری</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  );
}
