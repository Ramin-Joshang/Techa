'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  GraduationCap,
  Loader2,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Unlock,
} from 'lucide-react';
import {
  INTERVIEW_CATEGORIES,
  INTERVIEW_QUESTION_TYPES,
  INTERVIEW_SENIORITIES,
  type InterviewCategory,
  type InterviewListQuestionsResponseDto,
  type InterviewPhase,
  type InterviewQuestionType,
  type InterviewSeniority,
  type InterviewSortOption,
  type InterviewUserStatusFilter,
} from '@techa/shared';
import {
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_PHASE_ORDER,
  INTERVIEW_SENIORITY_META,
  INTERVIEW_SORT_LABELS,
  INTERVIEW_TYPE_LABELS,
  formatFaNumber,
  interviewClient,
} from '../../lib/interview-client';
import InterviewQuestionCard from '../../components/interviews/InterviewQuestionCard';

const VALID_CATEGORIES = new Set<string>(INTERVIEW_CATEGORIES);
const VALID_PHASES = new Set<string>(INTERVIEW_PHASE_ORDER);
const VALID_SENIORITIES = new Set<string>(INTERVIEW_SENIORITIES);
const VALID_TYPES = new Set<string>(INTERVIEW_QUESTION_TYPES);
const VALID_SORTS = new Set<string>(['recommended', 'hot', 'latest', 'popular']);
const VALID_USER_STATUSES = new Set<string>([
  'all',
  'unseen',
  'mastered',
  'needs_review',
  'bookmarked',
]);

export default function InterviewBankClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialPhase = searchParams.get('phase') || 'all';
  const initialCategory = searchParams.get('category') || 'all';
  const initialSeniority = searchParams.get('seniority') || 'all';
  const initialType = searchParams.get('questionType') || 'all';
  const initialSort = searchParams.get('sort') || 'recommended';
  const initialUserStatus = searchParams.get('userStatus') || 'all';
  const initialCourseId = searchParams.get('relatedCourseId') || '';
  const initialHot = searchParams.get('isHot') === 'true';
  const initialSearch = searchParams.get('search') || '';
  const initialPage = Math.max(1, Number(searchParams.get('page') || 1) || 1);

  const [phase, setPhase] = useState<InterviewPhase | 'all'>(
    VALID_PHASES.has(initialPhase) ? (initialPhase as InterviewPhase) : 'all'
  );
  const [category, setCategory] = useState<InterviewCategory | 'all'>(
    VALID_CATEGORIES.has(initialCategory) ? (initialCategory as InterviewCategory) : 'all'
  );
  const [seniority, setSeniority] = useState<InterviewSeniority | 'all'>(
    VALID_SENIORITIES.has(initialSeniority) ? (initialSeniority as InterviewSeniority) : 'all'
  );
  const [questionType, setQuestionType] = useState<InterviewQuestionType | 'all'>(
    VALID_TYPES.has(initialType) ? (initialType as InterviewQuestionType) : 'all'
  );
  const [sort, setSort] = useState<InterviewSortOption>(
    VALID_SORTS.has(initialSort) ? (initialSort as InterviewSortOption) : 'recommended'
  );
  const [userStatus, setUserStatus] = useState<InterviewUserStatusFilter>(
    VALID_USER_STATUSES.has(initialUserStatus)
      ? (initialUserStatus as InterviewUserStatusFilter)
      : 'all'
  );
  const [relatedCourseId, setRelatedCourseId] = useState<string>(initialCourseId);
  const [isHotOnly, setIsHotOnly] = useState<boolean>(initialHot);
  const [searchInput, setSearchInput] = useState<string>(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState<string>(initialSearch);
  const [page, setPage] = useState<number>(initialPage);

  const [data, setData] = useState<InterviewListQuestionsResponseDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (phase !== 'all') qs.set('phase', phase);
    if (category !== 'all') qs.set('category', category);
    if (seniority !== 'all') qs.set('seniority', seniority);
    if (questionType !== 'all') qs.set('questionType', questionType);
    if (sort !== 'recommended') qs.set('sort', sort);
    if (userStatus !== 'all') qs.set('userStatus', userStatus);
    if (relatedCourseId) qs.set('relatedCourseId', relatedCourseId);
    if (isHotOnly) qs.set('isHot', 'true');
    if (debouncedSearch) qs.set('search', debouncedSearch);
    if (page > 1) qs.set('page', String(page));
    const suffix = qs.toString();
    router.replace(`/interview-bank${suffix ? `?${suffix}` : ''}`, { scroll: false });
  }, [
    phase,
    category,
    seniority,
    questionType,
    sort,
    userStatus,
    relatedCourseId,
    isHotOnly,
    debouncedSearch,
    page,
    router,
  ]);

  const loadQuestions = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await interviewClient.listQuestions(
        {
          phase,
          category,
          seniority,
          questionType,
          sort,
          userStatus,
          relatedCourseId: relatedCourseId || undefined,
          isHot: isHotOnly ? true : undefined,
          search: debouncedSearch || undefined,
          page,
          limit: 12,
        },
        signal
      );
      setData(res);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'خطا در دریافت سوالات مصاحبه.');
    } finally {
      setLoading(false);
    }
  }, [phase, category, seniority, questionType, sort, userStatus, relatedCourseId, isHotOnly, debouncedSearch, page]);

  useEffect(() => {
    const controller = new AbortController();
    void loadQuestions(controller.signal);
    return () => controller.abort();
  }, [loadQuestions]);

  const resetFilters = () => {
    setPhase('all');
    setCategory('all');
    setSeniority('all');
    setQuestionType('all');
    setSort('recommended');
    setUserStatus('all');
    setRelatedCourseId('');
    setIsHotOnly(false);
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const hasActiveFilters =
    phase !== 'all' ||
    category !== 'all' ||
    seniority !== 'all' ||
    questionType !== 'all' ||
    userStatus !== 'all' ||
    Boolean(relatedCourseId) ||
    isHotOnly ||
    Boolean(debouncedSearch);

  const summary = data?.userSummary;

  const phaseMap = new Map(
    (data?.phaseSummary || []).map((entry) => [entry.phase, entry])
  );

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900">
      {/* Light Editorial Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-violet-50/60 via-white to-white">
        <div className="pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-violet-200/30 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-10 h-56 w-56 rounded-full bg-emerald-200/25 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-violet-700">
                <Briefcase className="h-4 w-4 text-violet-600" />
                <span>مسیر ۴ فازه استخدام و آمادگی مصاحبه فنی</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-[1.2] text-balance">
                بانک سوالات مصاحبه و <span className="text-violet-700">شبیه‌ساز فنی تکا</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-8">
                از سوالات غربالگری جونیور تا تله‌های مصاحبه‌کننده، چالش‌های کدنویسی زنده درون سندباکس ایزوله و شبیه‌ساز زمان‌دار با کارنامه آمادگی ورود به بازار کار.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/interview-bank/mock"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-extrabold transition-colors shadow-sm"
                >
                  <PlayCircle className="h-4 w-4" />
                  <span>شروع شبیه‌ساز مصاحبه</span>
                </Link>
                <Link
                  href="/account/interviews"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-bold transition-colors shadow-sm"
                >
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  <span>کارنامه آمادگی من</span>
                </Link>
              </div>
            </div>

            {/* Readiness Meter Card */}
            <div className="lg:col-span-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.1)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-500">شاخص آمادگی مصاحبه</span>
                    <div className="text-3xl font-black text-emerald-600 tabular-nums">
                      {formatFaNumber(summary?.readinessPercent ?? 0)}٪
                    </div>
                  </div>
                  {summary?.isInternshipGraduate && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-violet-700 text-[11px] font-bold">
                      <GraduationCap className="h-3.5 w-3.5" />
                      <span>فارغ‌التحصیل</span>
                    </span>
                  )}
                </div>

                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-emerald-600 to-emerald-400 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(0, summary?.readinessPercent ?? 0))}%`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2 py-2.5">
                    <div className="text-base font-black text-slate-900 tabular-nums">
                      {formatFaNumber(summary?.unlockedCount ?? 0)}
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5 inline-flex items-center gap-1">
                      <Unlock className="h-3 w-3 text-indigo-600" />
                      <span>باز شده</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-2 py-2.5">
                    <div className="text-base font-black text-emerald-700 tabular-nums">
                      {formatFaNumber(summary?.masteredCount ?? 0)}
                    </div>
                    <div className="text-[10px] text-emerald-800 mt-0.5 inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      <span>مسلط</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-2 py-2.5">
                    <div className="text-base font-black text-amber-700 tabular-nums">
                      {formatFaNumber(summary?.needsReviewCount ?? 0)}
                    </div>
                    <div className="text-[10px] text-amber-800 mt-0.5 inline-flex items-center gap-1">
                      <RefreshCw className="h-3 w-3 text-amber-600" />
                      <span>مرور</span>
                    </div>
                  </div>
                </div>

                {!summary?.isAuthenticated && (
                  <Link
                    href="/login?next=/interview-bank"
                    className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100/80 transition-colors"
                  >
                    <span>برای ثبت پیشرفت و باز شدن سوالات وارد شوید</span>
                    <ArrowLeft className="h-3.5 w-3.5 text-emerald-700" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* 4-Phase Visual Pipeline Selector */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {INTERVIEW_PHASE_ORDER.map((phaseKey) => {
              const meta = INTERVIEW_PHASE_META[phaseKey];
              const stat = phaseMap.get(phaseKey);
              const active = phase === phaseKey;
              const pct =
                stat && stat.totalCount > 0
                  ? Math.round((stat.masteredCount / stat.totalCount) * 100)
                  : 0;

              return (
                <button
                  key={phaseKey}
                  type="button"
                  onClick={() => {
                    setPhase(active ? 'all' : phaseKey);
                    setPage(1);
                  }}
                  className={`text-right rounded-2xl border p-4 transition-all ${
                    active
                      ? `${meta.borderActiveClass} ${meta.bgActiveClass} shadow-sm`
                      : 'border-slate-200 bg-white hover:bg-slate-50/80 hover:border-slate-300 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.05)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-black ${meta.accentClass}`}>
                      فاز {meta.step} · {meta.badgeLabel}
                    </span>
                    <span className="text-slate-500 tabular-nums font-bold">
                      {formatFaNumber(stat?.totalCount ?? 0)} سوال
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-2">{meta.shortTitle}</div>
                  <p className="text-[11px] text-slate-600 mt-1 line-clamp-2 leading-5">
                    {meta.subtitle}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-slate-600 tabular-nums">
                      {formatFaNumber(pct)}٪
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Filters & Question List */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Search & Filter Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Instant Search */}
            <div className="lg:col-span-5 relative">
              <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="جستجو در عنوان، صورت سوال یا برچسب (مثلاً closure، hydration)..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              />
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <select
                aria-label="فیلتر سطح ارشدیت"
                value={seniority}
                onChange={(e) => {
                  setSeniority(e.target.value as InterviewSeniority | 'all');
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              >
                <option value="all">همه سطوح</option>
                {INTERVIEW_SENIORITIES.map((s) => (
                  <option key={s} value={s}>
                    {INTERVIEW_SENIORITY_META[s].label}
                  </option>
                ))}
              </select>

              <select
                aria-label="فیلتر قالب سوال"
                value={questionType}
                onChange={(e) => {
                  setQuestionType(e.target.value as InterviewQuestionType | 'all');
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              >
                <option value="all">همه قالب‌ها</option>
                {INTERVIEW_QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {INTERVIEW_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>

              <select
                aria-label="مرتب‌سازی سوالات"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as InterviewSortOption);
                  setPage(1);
                }}
                className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              >
                {INTERVIEW_SORT_LABELS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Technology Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                category === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              همه فناوری‌ها
            </button>
            {INTERVIEW_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  dir="ltr"
                  onClick={() => {
                    setCategory(active ? 'all' : cat);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {INTERVIEW_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {/* Smart Toggle Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsHotOnly((v) => !v);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  isHotOnly
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                <span>فقط پرتکرارها</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUserStatus(userStatus === 'needs_review' ? 'all' : 'needs_review');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  userStatus === 'needs_review'
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
                <span>نیاز به مرور</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUserStatus(userStatus === 'mastered' ? 'all' : 'mastered');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  userStatus === 'mastered'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>مسلط شده</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUserStatus(userStatus === 'bookmarked' ? 'all' : 'bookmarked');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  userStatus === 'bookmarked'
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5 text-indigo-600" />
                <span>نشان‌شده‌ها</span>
              </button>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-violet-700 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>پاک کردن فیلترها</span>
              </button>
            )}
          </div>
        </div>

        {/* Results Meta */}
        {!loading && data && (
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums font-medium">
            <span>
              نمایش {formatFaNumber(data.items.length)} از {formatFaNumber(data.pagination.total)} سوال
              {relatedCourseId ? ' (فیلترشده برای دوره انتخابی)' : ''}
            </span>
          </div>
        )}

        {/* Loading / Error / Empty / Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-600">
            <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            <p className="text-sm font-medium">در حال بارگذاری سوالات مصاحبه...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-3">
            <AlertCircle className="h-8 w-8 text-rose-600 mx-auto" />
            <p className="text-sm font-bold text-rose-900">{error}</p>
            <button
              type="button"
              onClick={() => void loadQuestions()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
            >
              تلاش مجدد
            </button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-3 shadow-sm">
            <Briefcase className="h-10 w-10 text-slate-400 mx-auto" />
            <h2 className="text-base font-extrabold text-slate-900">سوالی با این فیلترها پیدا نشد</h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-6">
              {hasActiveFilters
                ? 'فیلترها را ساده‌تر کنید یا عبارت جستجو را تغییر دهید.'
                : 'هنوز سوالی در بانک مصاحبه منتشر نشده است. به‌زودی سوالات جدید اضافه می‌شوند.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold mt-2"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>نمایش همه سوالات</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.items.map((item) => (
                <InterviewQuestionCard key={item.id} item={item} />
              ))}
            </div>

            {data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-800 shadow-sm"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>صفحه قبل</span>
                </button>
                <span className="text-xs text-slate-600 font-bold tabular-nums">
                  صفحه {formatFaNumber(data.pagination.page)} از{' '}
                  {formatFaNumber(data.pagination.totalPages)}
                </span>
                <button
                  type="button"
                  disabled={!data.pagination.hasMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-800 shadow-sm"
                >
                  <span>صفحه بعد</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
