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
    <div className="min-h-screen bg-[#03140d] text-white">
      {/* Flagship Cyber-Tech Hero */}
      <section className="relative overflow-hidden border-b border-[#7AE36A]/20 bg-gradient-to-b from-[#042A1B] via-[#042116] to-[#03140d]">
        <div className="pointer-events-none absolute -top-28 right-1/4 h-80 w-80 rounded-full bg-[#7AE36A]/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-10 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#7AE36A]">
                <Briefcase className="h-4 w-4" />
                <span>مسیر ۴ فازه استخدام و آمادگی مصاحبه فنی</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight text-balance">
                بانک سوالات مصاحبه و <span className="text-[#7AE36A]">شبیه‌ساز فنی تکا</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-200/85 max-w-2xl leading-8">
                از سوالات غربالگری جونیور تا تله‌های مصاحبه‌کننده، چالش‌های کدنویسی زنده درون سندباکس ایزوله و شبیه‌ساز زمان‌دار با کارنامه آمادگی ورود به بازار کار.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/interview-bank/mock"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#7AE36A] hover:bg-[#6ad45a] text-[#042A1B] text-sm font-extrabold transition-colors shadow-lg shadow-[#7AE36A]/15"
                >
                  <PlayCircle className="h-4 w-4" />
                  <span>شروع شبیه‌ساز مصاحبه</span>
                </Link>
                <Link
                  href="/account/interviews"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-sm font-bold transition-colors"
                >
                  <Sparkles className="h-4 w-4 text-[#7AE36A]" />
                  <span>کارنامه آمادگی من</span>
                </Link>
              </div>
            </div>

            {/* Readiness Meter Card */}
            <div className="lg:col-span-4">
              <div className="rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-300">شاخص آمادگی مصاحبه</span>
                    <div className="text-3xl font-black text-[#7AE36A] tabular-nums">
                      {formatFaNumber(summary?.readinessPercent ?? 0)}٪
                    </div>
                  </div>
                  {summary?.isInternshipGraduate && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/30 text-fuchsia-200 text-[11px] font-bold">
                      <GraduationCap className="h-3.5 w-3.5" />
                      <span>فارغ‌التحصیل</span>
                    </span>
                  )}
                </div>

                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-[#7AE36A] to-emerald-400 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(0, summary?.readinessPercent ?? 0))}%`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-xl bg-black/25 border border-white/10 px-2 py-2.5">
                    <div className="text-base font-black text-white tabular-nums">
                      {formatFaNumber(summary?.unlockedCount ?? 0)}
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5 inline-flex items-center gap-1">
                      <Unlock className="h-3 w-3 text-[#7AE36A]" />
                      <span>باز شده</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/25 border border-white/10 px-2 py-2.5">
                    <div className="text-base font-black text-[#7AE36A] tabular-nums">
                      {formatFaNumber(summary?.masteredCount ?? 0)}
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5 inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-[#7AE36A]" />
                      <span>مسلط</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/25 border border-white/10 px-2 py-2.5">
                    <div className="text-base font-black text-amber-300 tabular-nums">
                      {formatFaNumber(summary?.needsReviewCount ?? 0)}
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5 inline-flex items-center gap-1">
                      <RefreshCw className="h-3 w-3 text-amber-300" />
                      <span>مرور</span>
                    </div>
                  </div>
                </div>

                {!summary?.isAuthenticated && (
                  <Link
                    href="/login?next=/interview-bank"
                    className="flex items-center justify-between rounded-xl border border-[#7AE36A]/25 bg-[#7AE36A]/10 px-3.5 py-2.5 text-xs font-bold text-[#7AE36A] hover:bg-[#7AE36A]/15 transition-colors"
                  >
                    <span>برای ثبت پیشرفت و باز شدن سوالات وارد شوید</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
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
                  className={`text-right rounded-2xl border p-4 transition-all backdrop-blur-md ${
                    active
                      ? `${meta.borderActiveClass} ${meta.bgActiveClass} shadow-lg`
                      : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.07] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-black ${meta.accentClass}`}>
                      فاز {meta.step} · {meta.badgeLabel}
                    </span>
                    <span className="text-slate-300 tabular-nums font-bold">
                      {formatFaNumber(stat?.totalCount ?? 0)} سوال
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-white mt-2">{meta.shortTitle}</div>
                  <p className="text-[11px] text-slate-300/80 mt-1 line-clamp-2 leading-5">
                    {meta.subtitle}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#7AE36A] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-slate-300 tabular-nums">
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
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Instant Search */}
            <div className="lg:col-span-5 relative">
              <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="جستجو در عنوان، صورت سوال یا برچسب (مثلاً closure، hydration)..."
                className="w-full rounded-xl border border-white/15 bg-[#041a11] pr-10 pl-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7AE36A]/50 focus:border-[#7AE36A]"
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
                className="rounded-xl border border-white/15 bg-[#041a11] px-3 py-2.5 text-xs font-bold text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#7AE36A]/50"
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
                className="rounded-xl border border-white/15 bg-[#041a11] px-3 py-2.5 text-xs font-bold text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#7AE36A]/50"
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
                className="col-span-2 sm:col-span-1 rounded-xl border border-white/15 bg-[#041a11] px-3 py-2.5 text-xs font-bold text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#7AE36A]/50"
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
                  ? 'bg-[#7AE36A] text-[#042A1B] border-[#7AE36A]'
                  : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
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
                      ? 'bg-[#7AE36A] text-[#042A1B] border-[#7AE36A]'
                      : 'bg-white/[0.04] text-slate-200 border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  {INTERVIEW_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {/* Smart Toggle Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsHotOnly((v) => !v);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  isHotOnly
                    ? 'bg-orange-500/20 text-orange-200 border-orange-400/50'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
                }`}
              >
                <Flame className="h-3.5 w-3.5 text-orange-400" />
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
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5 text-amber-300" />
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
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#7AE36A]" />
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
                    ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5 text-sky-300" />
                <span>نشان‌شده‌ها</span>
              </button>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-[#7AE36A] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>پاک کردن فیلترها</span>
              </button>
            )}
          </div>
        </div>

        {/* Results Meta */}
        {!loading && data && (
          <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
            <span>
              نمایش {formatFaNumber(data.items.length)} از {formatFaNumber(data.pagination.total)} سوال
              {relatedCourseId ? ' (فیلترشده برای دوره انتخابی)' : ''}
            </span>
          </div>
        )}

        {/* Loading / Error / Empty / Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-300">
            <Loader2 className="h-8 w-8 animate-spin text-[#7AE36A]" />
            <p className="text-sm font-medium">در حال بارگذاری سوالات مصاحبه...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center space-y-3">
            <AlertCircle className="h-8 w-8 text-rose-300 mx-auto" />
            <p className="text-sm font-bold text-rose-100">{error}</p>
            <button
              type="button"
              onClick={() => void loadQuestions()}
              className="px-4 py-2 rounded-xl bg-[#7AE36A] text-[#042A1B] text-xs font-extrabold"
            >
              تلاش مجدد
            </button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center space-y-3">
            <Briefcase className="h-10 w-10 text-slate-500 mx-auto" />
            <h2 className="text-base font-extrabold text-white">سوالی با این فیلترها پیدا نشد</h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-6">
              {hasActiveFilters
                ? 'فیلترها را ساده‌تر کنید یا عبارت جستجو را تغییر دهید.'
                : 'هنوز سوالی در بانک مصاحبه منتشر نشده است. به‌زودی سوالات جدید اضافه می‌شوند.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7AE36A] text-[#042A1B] text-xs font-extrabold mt-2"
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
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-40 text-xs font-bold"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>صفحه قبل</span>
                </button>
                <span className="text-xs text-slate-300 font-bold tabular-nums">
                  صفحه {formatFaNumber(data.pagination.page)} از{' '}
                  {formatFaNumber(data.pagination.totalPages)}
                </span>
                <button
                  type="button"
                  disabled={!data.pagination.hasMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-40 text-xs font-bold"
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
