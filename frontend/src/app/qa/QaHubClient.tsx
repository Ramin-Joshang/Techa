'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Hash,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  QaListStatusFilter,
  QaPopularTagDto,
  QaQuestionDetailDto,
  QaQuestionListItemDto,
  QaScope,
  QaSort,
} from '@techa/shared';
import { QA_SORT_OPTIONS, qaClient } from '../../lib/qa-client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/ToastProvider';
import QaQuestionCard from '../../components/qa/QaQuestionCard';
import QaComposerModal from '../../components/qa/QaComposerModal';

const SCOPE_TABS: Array<{ value: 'all' | QaScope; label: string }> = [
  { value: 'all', label: 'همه' },
  { value: 'general', label: 'عمومی' },
  { value: 'course', label: 'سوالات دوره‌ها' },
  { value: 'lesson', label: 'پرسش‌های درس‌ها' },
];

const STATUS_TABS: Array<{ value: QaListStatusFilter; label: string }> = [
  { value: 'all', label: 'همه وضعیت‌ها' },
  { value: 'solved', label: 'حل‌شده' },
  { value: 'unanswered', label: 'بی‌پاسخ' },
  { value: 'instructor_replied', label: 'پاسخ مدرس' },
];

export default function QaHubClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const initialScope = (searchParams.get('scope') as 'all' | QaScope) || 'all';
  const initialTag = searchParams.get('tag') || '';
  const initialSearch = searchParams.get('q') || '';
  const initialCourseSlug = searchParams.get('courseSlug') || '';
  const initialLessonSlug = searchParams.get('lessonSlug') || '';

  const [scope, setScope] = useState<'all' | QaScope>(
    ['all', 'general', 'course', 'lesson'].includes(initialScope) ? initialScope : 'all'
  );
  const [status, setStatus] = useState<QaListStatusFilter>('all');
  const [sort, setSort] = useState<QaSort>('active');
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<QaQuestionListItemDto[]>([]);
  const [popularTags, setPopularTags] = useState<QaPopularTagDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await qaClient.listQuestions({
        scope: scope === 'all' ? undefined : scope,
        status,
        sort,
        tag: selectedTag || undefined,
        search: debouncedSearch || undefined,
        courseSlug: initialCourseSlug || undefined,
        lessonSlug: initialLessonSlug || undefined,
        page,
        limit: 15,
        includeTags: true,
      });
      setItems(res.items || []);
      setTotal(res.pagination?.total || 0);
      setTotalPages(res.pagination?.totalPages || 0);
      if (res.popularTags) {
        setPopularTags(res.popularTags);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در دریافت لیست پرسش‌ها');
    } finally {
      setLoading(false);
    }
  }, [scope, status, sort, selectedTag, debouncedSearch, initialCourseSlug, initialLessonSlug, page]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const handleOpenAsk = () => {
    if (!isAuthenticated) {
      toast.info('برای طرح سوال جدید ابتدا وارد حساب کاربری خود شوید.');
      router.push(`/login?redirect=${encodeURIComponent('/qa')}`);
      return;
    }
    setComposerOpen(true);
  };

  const handleToggleVote = async (questionId: string) => {
    if (!isAuthenticated) {
      toast.info('برای رأی دادن به سوالات ابتدا وارد شوید.');
      return;
    }
    try {
      const res = await qaClient.toggleVote({ targetType: 'question', targetId: questionId });
      setItems((prev) =>
        prev.map((q) =>
          q.id === questionId
            ? { ...q, hasUserUpvoted: res.voted, upvotesCount: res.upvotesCount }
            : q
        )
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ثبت رأی');
    }
  };

  const handleTagSelect = (tag: string) => {
    setSelectedTag((prev) => (prev === tag ? '' : tag));
    setPage(1);
  };

  const handleCreated = (created: QaQuestionDetailDto) => {
    router.push(`/qa/${created.slug}`);
  };

  const hasActiveFilters =
    scope !== 'all' || status !== 'all' || Boolean(selectedTag) || Boolean(debouncedSearch) || Boolean(initialCourseSlug);

  return (
    <div className="min-h-dvh bg-slate-50">
      {/* Light Editorial Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/55 via-white to-white text-slate-900 border-b border-slate-200/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-indigo-200/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 right-1/4 h-56 w-56 rounded-full bg-emerald-200/20 blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-700">
                <MessageSquareText className="h-4 w-4 text-indigo-600" />
                <span>انجمن تخصصی برنامه‌نویسان تکا</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-[1.2] text-balance">
                مرکز پرسش و پاسخ یکپارچه
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-7">
                سوالات فنی، خطاهای کدنویسی و پرسش‌های مربوط به دوره‌ها را مطرح کنید تا مدرسان تکا و
                جامعه برنامه‌نویسان سریع و دقیق پاسخ دهند.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleOpenAsk}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black transition-colors whitespace-nowrap shadow-sm"
              >
                <MessageSquarePlus className="h-4 w-4" />
                <span>طرح سوال جدید</span>
              </button>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-sm font-bold transition-colors whitespace-nowrap shadow-sm"
              >
                <span>مشاهده دوره‌ها</span>
              </Link>
            </div>
          </div>

          {/* Embedded Search Bar */}
          <div className="mt-7 max-w-2xl relative">
            <Search className="h-4 w-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="جستجو در عنوان، متن یا برچسب سوالات (مثلاً useEffect، TypeScript، CORS)..."
              className="w-full rounded-2xl bg-white border border-slate-200 focus:border-emerald-600 pr-11 pl-10 py-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 shadow-sm"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="پاک کردن جستجو"
                className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Primary Questions Feed */}
          <div className="lg:col-span-9 space-y-5 min-w-0">
            {/* Filter & Sort Toolbar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Scope Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
                  {SCOPE_TABS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => {
                        setScope(t.value);
                        setPage(1);
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        scope === t.value
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Sort Select */}
                <div className="flex items-center gap-2 shrink-0">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as QaSort);
                      setPage(1);
                    }}
                    aria-label="مرتب‌سازی سوالات"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {QA_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status Filter Strip + Active Filter Clear */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  {STATUS_TABS.map((st) => (
                    <button
                      key={st.value}
                      type="button"
                      onClick={() => {
                        setStatus(st.value);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        status === st.value
                          ? 'bg-emerald-50 text-emerald-800 font-bold'
                          : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                  {selectedTag && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTag('');
                        setPage(1);
                      }}
                      className="inline-flex items-center gap-1 font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md hover:bg-rose-50 hover:text-rose-700"
                      dir="ltr"
                    >
                      <span>#{selectedTag}</span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                  <span>{total.toLocaleString('fa-IR')} سوال</span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setScope('all');
                        setStatus('all');
                        setSelectedTag('');
                        setSearchInput('');
                        setDebouncedSearch('');
                        setPage(1);
                        if (initialCourseSlug || initialLessonSlug) {
                          router.push('/qa');
                        }
                      }}
                      className="text-rose-600 hover:underline font-bold"
                    >
                      حذف فیلترها
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* List Body */}
            {loading ? (
              <div className="py-16 rounded-2xl border border-slate-200 bg-white flex flex-col items-center gap-3 text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
                <p className="text-xs font-semibold">در حال بارگذاری پرسش و پاسخ‌ها...</p>
              </div>
            ) : errorMsg ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
                <p className="text-sm font-bold text-rose-800">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => void fetchList()}
                  className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  تلاش مجدد
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 px-6 text-center space-y-3">
                <MessageSquareText className="h-10 w-10 text-slate-300 mx-auto" />
                <h2 className="text-base font-extrabold text-slate-900">
                  سوالی با این فیلترها پیدا نشد
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-6">
                  عبارت جستجو را تغییر دهید یا اولین سوال درباره این مبحث را همین حالا مطرح کنید تا
                  مدرسان تکا پاسخ دهند.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleOpenAsk}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors shadow-sm"
                  >
                    <MessageSquarePlus className="h-4 w-4" />
                    <span>طرح اولین سوال</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((q) => (
                  <QaQuestionCard
                    key={q.id}
                    question={q}
                    onToggleVote={handleToggleVote}
                    onTagClick={handleTagSelect}
                  />
                ))}
              </div>
            )}

            {/* Pagination */}
            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-3">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>قبلی</span>
                </button>
                <span className="text-xs font-bold text-slate-600 tabular-nums">
                  صفحه {page.toLocaleString('fa-IR')} از {totalPages.toLocaleString('fa-IR')}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <span>بعدی</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Right/End Sidebar: Popular Tags & Quick Guide */}
          <aside className="lg:col-span-3 space-y-5">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                <Hash className="h-4 w-4 text-emerald-600" />
                <span>برچسب‌های پرکاربرد</span>
              </div>
              {popularTags.length === 0 ? (
                <p className="text-xs text-slate-400">هنوز برچسبی ثبت نشده است.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {popularTags.map((t) => {
                    const active = selectedTag === t.tag;
                    return (
                      <button
                        key={t.tag}
                        type="button"
                        onClick={() => handleTagSelect(t.tag)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors ${
                          active
                            ? 'bg-slate-900 text-white font-bold'
                            : 'bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                        }`}
                        dir="ltr"
                      >
                        <span>#{t.tag}</span>
                        <span className="text-[10px] opacity-65 tabular-nums">
                          {t.count.toLocaleString('fa-IR')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-3">
              <h2 className="text-xs font-extrabold text-slate-900">راهنمای دریافت پاسخ سریع‌تر</h2>
              <ul className="space-y-2 text-xs text-slate-600 leading-6">
                <li>عنوان سوال را دقیق و شامل نام فناوری یا خطا بنویسید.</li>
                <li>کد حداقلی که مشکل را بازتولید می‌کند در بخش کد قرار دهید.</li>
                <li>در صورت وجود خطای مرورگر یا ترمینال، اسکرین‌شات آن را پیوست کنید.</li>
                <li>پس از حل مشکل، بهترین پاسخ را به عنوان «راه‌حل نهایی» تأیید کنید.</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>

      <QaComposerModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSubmitted={handleCreated}
        defaultScope="general"
      />
    </div>
  );
}
