'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Flame,
  Lock,
  RefreshCw,
} from 'lucide-react';
import type { LessonInterviewItemDto } from '@techa/shared';
import {
  INTERVIEW_PHASE_META,
  INTERVIEW_SENIORITY_LIGHT_META,
  interviewClient,
} from '../../lib/interview-client';

interface LessonInterviewsStripProps {
  lessonId: string;
}

export default function LessonInterviewsStrip({ lessonId }: LessonInterviewsStripProps) {
  const [items, setItems] = useState<LessonInterviewItemDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await interviewClient.getLessonInterviews(lessonId);
        if (active) setItems(res.items || []);
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoaded(true);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [lessonId]);

  if (!loaded || items.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-violet-200/90 bg-gradient-to-l from-violet-50/60 via-white to-slate-50/80 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900">
          <Briefcase className="h-4 w-4 text-violet-600" />
          <span>سوالات مصاحبه مرتبط با این درس</span>
        </div>
        <Link
          href="/interview-bank"
          className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 hover:text-violet-900 transition-colors"
        >
          <span>مشاهده بانک مصاحبه</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((item) => {
          const sen = INTERVIEW_SENIORITY_LIGHT_META[item.seniority];
          const phase = INTERVIEW_PHASE_META[item.phase];
          return (
            <Link
              key={item.id}
              href={`/interview-bank/${item.slug}`}
              className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white hover:border-violet-400 hover:bg-violet-50/30 px-3.5 py-2.5 transition-all"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                  <span>فاز {phase.step}</span>
                  <span>·</span>
                  <span className={`px-1.5 py-0.5 rounded border ${sen.className}`}>
                    {sen.label}
                  </span>
                  {item.isHot && <Flame className="h-3 w-3 text-amber-500" />}
                </div>
                <p className="text-xs font-bold text-slate-900 group-hover:text-violet-900 truncate">
                  {item.title}
                </p>
              </div>
              <div className="shrink-0">
                {item.userStatus === 'mastered' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : item.userStatus === 'needs_review' ? (
                  <RefreshCw className="h-4 w-4 text-amber-500" />
                ) : item.locked ? (
                  <Lock className="h-4 w-4 text-slate-400" />
                ) : (
                  <ArrowLeft className="h-4 w-4 text-slate-400 group-hover:text-violet-600" />
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
