'use client';

import React, { useEffect, useState } from 'react';
import { Code2, Sparkles } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { exercisesClient } from '../../../lib/exercises-client';

interface LessonExercisesQuickJumpProps {
  lessonId: string;
}

export default function LessonExercisesQuickJump({ lessonId }: LessonExercisesQuickJumpProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [counts, setCounts] = useState<{
    totalCount: number;
    freeCount: number;
    isPurchased: boolean;
  } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    exercisesClient
      .getLessonExercises(lessonId)
      .then((res) => {
        if (!active || !res || res.totalCount === 0) {
          if (active) setCounts(null);
          return;
        }
        const freeCount = res.exercises.filter((ex) => ex.isFreePreview).length;
        setCounts({
          totalCount: res.totalCount,
          freeCount,
          isPurchased: res.isPurchased,
        });
      })
      .catch(() => {
        if (active) setCounts(null);
      });

    return () => {
      active = false;
    };
  }, [lessonId, authLoading, isAuthenticated]);

  if (!counts || counts.totalCount === 0) {
    return null;
  }

  const handleJump = () => {
    const el = document.getElementById('lesson-exercises');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <button
      type="button"
      onClick={handleJump}
      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100/80 hover:border-emerald-300 transition-colors tabular-nums"
    >
      <Code2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
      <span>تمرین‌های این درس ({counts.totalCount.toLocaleString('fa-IR')})</span>
      {!counts.isPurchased && counts.freeCount > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
          <Sparkles className="h-2.5 w-2.5 text-emerald-100" />
          <span>{counts.freeCount.toLocaleString('fa-IR')} رایگان</span>
        </span>
      )}
    </button>
  );
}
