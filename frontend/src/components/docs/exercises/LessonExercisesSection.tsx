'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type {
  ExerciseDifficulty,
  LessonExerciseListItemDto,
  LessonExercisesResponseDto,
} from '@techa/shared';
import {
  ArrowLeft,
  BellDot,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Lightbulb,
  Lock,
  LogIn,
  Sparkles,
  Star,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
  EXERCISE_STATUS_META,
  exercisesClient,
} from '../../../lib/exercises-client';
import { useToast } from '../../ui/ToastProvider';
import ExerciseWorkspaceModal from './ExerciseWorkspaceModal';

type DifficultyFilter = 'all' | ExerciseDifficulty;

const DIFFICULTY_FILTERS: { key: DifficultyFilter; label: string }[] = [
  { key: 'all', label: 'همه سطوح' },
  { key: 'easy', label: 'آسان' },
  { key: 'medium', label: 'متوسط' },
  { key: 'hard', label: 'سخت' },
  { key: 'challenge', label: 'چالشی' },
];

interface LessonExercisesSectionProps {
  lessonId: string;
  courseSlug: string;
  lessonSlug: string;
  courseTitle?: string;
}

export default function LessonExercisesSection({
  lessonId,
  courseSlug,
  lessonSlug,
  courseTitle,
}: LessonExercisesSectionProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<LessonExercisesResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null);

  const deepLinkHandledRef = useRef(false);

  const loadExercises = useCallback(async () => {
    try {
      const res = await exercisesClient.getLessonExercises(lessonId);
      setData(res);
    } catch {
      // Fail quietly if exercises endpoint is unavailable — never break lesson reading
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  useEffect(() => {
    if (authLoading) return;
    void loadExercises();
  }, [authLoading, isAuthenticated, loadExercises]);

  // Handle ?exercise=<id> deep-link once exercises are loaded
  useEffect(() => {
    if (loading || !data || deepLinkHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('exercise');
    if (!targetId) return;

    deepLinkHandledRef.current = true;
    const matched = data.exercises.find((item) => item.id === targetId);
    if (!matched) return;

    if (!matched.locked && isAuthenticated) {
      setActiveExerciseId(matched.id);
    } else {
      const el = document.getElementById('lesson-exercises');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (!isAuthenticated) {
        toast.info('برای باز کردن فضای کاری تمرین، ابتدا وارد حساب کاربری خود شوید.');
      } else if (matched.locked) {
        toast.info('این تمرین ویژه دانشجویان ثبت‌نام‌شده در دوره است.');
      }
    }
  }, [loading, data, isAuthenticated, toast]);

  const filteredExercises = useMemo(() => {
    if (!data) return [];
    if (difficultyFilter === 'all') return data.exercises;
    return data.exercises.filter((ex) => ex.difficulty === difficultyFilter);
  }, [data, difficultyFilter]);

  const availableDifficulties = useMemo(() => {
    if (!data) return new Set<ExerciseDifficulty>();
    return new Set(data.exercises.map((ex) => ex.difficulty));
  }, [data]);

  const solvedCount = useMemo(() => {
    if (!data) return 0;
    return data.exercises.filter(
      (ex) => ex.submission?.status === 'approved' || ex.submission?.status === 'completed'
    ).length;
  }, [data]);

  const hasLockedExercises = useMemo(
    () => Boolean(data && !data.isPurchased && data.exercises.some((ex) => ex.locked)),
    [data]
  );

  // Zero clutter on lessons with no published exercises
  if (loading || !data || data.totalCount === 0) {
    return null;
  }

  const handleOpenExercise = (ex: LessonExerciseListItemDto) => {
    if (ex.locked) {
      toast.info('برای حل این تمرین و دریافت بازخورد استاد، ثبت‌نام در دوره الزامی است.');
      return;
    }
    if (!isAuthenticated) {
      toast.info('برای ذخیره کد و حل تمرین رایگان، وارد حساب کاربری خود شوید.');
      return;
    }
    setActiveExerciseId(ex.id);
  };

  return (
    <section
      id="lesson-exercises"
      aria-labelledby="lesson-exercises-heading"
      className="not-prose mt-10 pt-8 border-t border-slate-200/90 space-y-5"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#042A1B] text-[#7AE36A]">
              <Code2 className="h-4 w-4" />
            </span>
            <h2
              id="lesson-exercises-heading"
              className="text-xl font-black tracking-tight text-slate-950"
            >
              تمرین‌های عملی این درس
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            یادگیری واقعی با کدنویسی اتفاق می‌افتد؛ تمرین‌ها را در محیط کد زنده حل کنید و در تمرین‌های
            پروژه‌ای بازخورد مستقیم استاد بگیرید.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
          <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-700">
            {data.totalCount.toLocaleString('fa-IR')} تمرین
          </span>
          {data.isPurchased && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {solvedCount.toLocaleString('fa-IR')} از {data.totalCount.toLocaleString('fa-IR')} حل‌شده
            </span>
          )}
        </div>
      </div>

      {/* 4-Level Difficulty Filter Strip (only shown when 2+ exercises exist) */}
      {data.totalCount >= 2 && (
        <div
          role="tablist"
          aria-label="فیلتر سطح سختی تمرین‌ها"
          className="flex flex-wrap items-center gap-1.5"
        >
          {DIFFICULTY_FILTERS.map((filter) => {
            if (filter.key !== 'all' && !availableDifficulties.has(filter.key)) {
              return null;
            }
            const active = difficultyFilter === filter.key;
            return (
              <button
                key={filter.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDifficultyFilter(filter.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#042A1B] bg-[#042A1B] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-950'
                }`}
              >
                {filter.key !== 'all' && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? 'bg-[#7AE36A]' : EXERCISE_DIFFICULTY_META[filter.key].dotClass
                    }`}
                  />
                )}
                <span>{filter.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Exercises List */}
      <div className="space-y-3.5">
        {filteredExercises.map((ex, index) => {
          const diffMeta = EXERCISE_DIFFICULTY_META[ex.difficulty];
          const modeMeta = EXERCISE_REVIEW_MODE_META[ex.reviewMode];
          const statusMeta = ex.submission ? EXERCISE_STATUS_META[ex.submission.status] : null;
          const hasUnread = Boolean(ex.submission?.hasUnreadFeedback);

          return (
            <article
              key={ex.id}
              className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                ex.locked
                  ? 'border-slate-200/80 bg-slate-50/70'
                  : hasUnread
                    ? 'border-emerald-300 bg-emerald-50/30 hover:border-emerald-400'
                    : 'border-slate-200 bg-white hover:border-emerald-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  {/* Metadata Badges Row */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400 tabular-nums ml-1">
                      #{(index + 1).toLocaleString('fa-IR')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                      {diffMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${modeMeta.className}`}
                    >
                      {modeMeta.label}
                    </span>
                    {ex.isFreePreview && !data.isPurchased && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        <Sparkles className="h-3 w-3 text-emerald-600" />
                        رایگان
                      </span>
                    )}
                    {statusMeta && !ex.locked && (
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    )}
                    {hasUnread && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700">
                        <BellDot className="h-3 w-3" />
                        بازخورد جدید استاد
                      </span>
                    )}
                  </div>

                  {/* Title & Summary */}
                  <h3 className="text-base font-extrabold text-slate-950 leading-snug">
                    {ex.title}
                  </h3>
                  <p className="text-xs sm:text-sm leading-6 text-slate-600">{ex.summary}</p>

                  {/* Sub-metadata strip */}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                    {ex.hintsCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                        {ex.hintsCount.toLocaleString('fa-IR')} راهنمای مرحله‌ای
                      </span>
                    )}
                    {ex.checklistCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                        {ex.checklistCount.toLocaleString('fa-IR')} معیار ارزیابی
                      </span>
                    )}
                    {typeof ex.submission?.latestScore === 'number' && (
                      <span className="text-emerald-800 font-bold">
                        نمره: {ex.submission.latestScore.toLocaleString('fa-IR')} از ۱۰۰
                      </span>
                    )}
                    {typeof ex.submission?.latestRating === 'number' && (
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        <Star className="h-3.5 w-3.5 fill-amber-400" />
                        <span className="text-slate-700 font-bold">
                          {ex.submission.latestRating.toLocaleString('fa-IR')} از ۵
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Action Column */}
                <div className="flex items-center sm:self-center shrink-0">
                  {ex.locked ? (
                    <Link
                      href={`/docs/${courseSlug}#course-purchase`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:border-emerald-300 hover:text-emerald-900 transition-colors"
                    >
                      <Lock className="h-3.5 w-3.5 text-slate-400" />
                      <span>ویژه خریداران دوره</span>
                    </Link>
                  ) : !isAuthenticated ? (
                    <Link
                      href={`/login?redirect=${encodeURIComponent(
                        `/docs/${courseSlug}/${lessonSlug}?exercise=${ex.id}`
                      )}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800 transition-colors"
                    >
                      <LogIn className="h-3.5 w-3.5 text-[#7AE36A]" />
                      <span>
                        {ex.isFreePreview ? 'شروع تمرین رایگان' : 'ورود برای حل تمرین'}
                      </span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenExercise(ex)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors ${
                        hasUnread || ex.submission?.status === 'needs_revision'
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : ex.isFreePreview && !data.isPurchased
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'bg-[#042A1B] text-white hover:bg-[#053723]'
                      }`}
                    >
                      <span>
                        {hasUnread
                          ? 'مشاهده بازخورد استاد'
                          : ex.submission && ex.submission.status !== 'not_started'
                            ? 'ادامه حل تمرین'
                            : ex.isFreePreview && !data.isPurchased
                              ? 'شروع تمرین رایگان'
                              : 'شروع حل تمرین'}
                      </span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Conversion Paywall Banner for Non-Purchasers */}
      {hasLockedExercises && (
        <div className="rounded-2xl bg-[#042A1B] p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-emerald-900">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7AE36A]">
              <Lock className="h-3.5 w-3.5" />
              <span>باز کردن کامل تمرین‌های عملی و بازبینی کد توسط استاد</span>
            </div>
            <h3 className="text-base sm:text-lg font-black leading-snug">
              با ثبت‌نام در دوره {courseTitle ? `«${courseTitle}»` : 'آموزشی'}، به همه تمرین‌ها و
              راه‌حل‌های استاندارد دسترسی دائمی داشته باشید
            </h3>
            <p className="text-xs leading-6 text-emerald-100/80">
              محیط کدنویسی زنده با ذخیره خودکار، راهنماهای مرحله‌ای، مقایسه کد با راه‌حل استاندارد و
              دریافت بازخورد دقیق استاد روی تمرین‌های پروژه‌ای.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href={`/docs/${courseSlug}#course-purchase`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7AE36A] px-5 py-2.5 text-xs sm:text-sm font-black text-[#042A1B] hover:bg-[#8be97d] transition-colors"
            >
              <span>ثبت‌نام در دوره</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {!isAuthenticated && (
              <Link
                href={`/login?redirect=${encodeURIComponent(`/docs/${courseSlug}/${lessonSlug}`)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700/80 bg-emerald-950/60 px-4 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-900/60 transition-colors"
              >
                <span>ورود به حساب</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Exercise Workspace Modal */}
      {activeExerciseId && (
        <ExerciseWorkspaceModal
          exerciseId={activeExerciseId}
          onClose={() => setActiveExerciseId(null)}
          onProgressChanged={() => void loadExercises()}
        />
      )}
    </section>
  );
}
