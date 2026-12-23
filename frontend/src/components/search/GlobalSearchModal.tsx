'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  CornerDownLeft,
  FileText,
  Flame,
  Hash,
  History,
  Layers,
  Loader2,
  MessageSquareText,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { QuickSearchResponseDto } from '@techa/shared';
import {
  clearRecentSearches,
  fetchQuickSearch,
  readRecentSearches,
  removeRecentSearch,
  saveRecentSearch,
  splitHighlightSegments,
} from '../../lib/platform-features-client';

interface GlobalSearchModalProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

type FlatNavItem =
  | {
      kind: 'course';
      key: string;
      url: string;
      title: string;
      subtitle: string;
      isFree: boolean;
      effectivePrice: number;
    }
  | {
      kind: 'chapter';
      key: string;
      url: string;
      title: string;
      breadcrumb: string;
    }
  | {
      kind: 'lesson';
      key: string;
      url: string;
      title: string;
      breadcrumb: string;
      isFree: boolean;
      readingTimeMinutes: number;
    }
  | {
      kind: 'tag';
      key: string;
      url: string;
      tag: string;
      coursesCount: number;
    }
  | {
      kind: 'qa';
      key: string;
      url: string;
      title: string;
      status: 'open' | 'solved' | 'closed';
      answersCount: number;
      courseTitle: string | null;
    }
  | {
      kind: 'interview';
      key: string;
      url: string;
      title: string;
      seniority: 'junior' | 'mid' | 'senior';
      isHot: boolean;
    };

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => splitHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="bg-emerald-200/80 text-emerald-950 rounded px-0.5 font-extrabold"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

export default function GlobalSearchModal({ open, onOpen, onClose }: GlobalSearchModalProps) {
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<QuickSearchResponseDto | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Global keyboard shortcut: Ctrl + K / Cmd + K (works in BOTH English & Persian layouts via e.code === 'KeyK')
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyK') {
        e.preventDefault();
        if (open) {
          onClose();
        } else {
          onOpen();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [open, onOpen, onClose]);

  // Focus input & load recent searches on open
  useEffect(() => {
    if (!open) return;
    setRecentSearches(readRecentSearches());
    setActiveIndex(0);
    const t = setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    // Prevent background scroll while open
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Debounced 200ms fetch
  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    const trimmed = query.trim();

    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchQuickSearch(trimmed, controller.signal);
        setResults(data);
        setActiveIndex(0);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : 'خطا در جستجو');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, trimmed.length === 0 ? 0 : 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  // Build flat keyboard-navigable items list
  const flatItems = useMemo<FlatNavItem[]>(() => {
    if (!results) return [];
    const list: FlatNavItem[] = [];

    for (const c of results.courses || []) {
      list.push({
        kind: 'course',
        key: `course:${c.id}`,
        url: c.url,
        title: c.title,
        subtitle: c.summary,
        isFree: c.isFree,
        effectivePrice: c.effectivePrice,
      });
    }
    for (const ch of results.chapters || []) {
      list.push({
        kind: 'chapter',
        key: `chapter:${ch.id}`,
        url: ch.url,
        title: ch.title,
        breadcrumb: `${ch.courseTitle} › سرفصل`,
      });
    }
    for (const l of results.lessons || []) {
      list.push({
        kind: 'lesson',
        key: `lesson:${l.id}`,
        url: l.url,
        title: l.title,
        breadcrumb: `${l.courseTitle} › ${l.chapterTitle}`,
        isFree: l.isFree,
        readingTimeMinutes: l.readingTimeMinutes,
      });
    }
    for (const t of results.tags || []) {
      list.push({
        kind: 'tag',
        key: `tag:${t.tag}`,
        url: t.url,
        tag: t.tag,
        coursesCount: t.coursesCount,
      });
    }
    for (const qaItem of results.qa || []) {
      list.push({
        kind: 'qa',
        key: `qa:${qaItem.id}`,
        url: qaItem.url,
        title: qaItem.title,
        status: qaItem.status,
        answersCount: qaItem.answersCount,
        courseTitle: qaItem.courseTitle,
      });
    }
    for (const iv of results.interviews || []) {
      list.push({
        kind: 'interview',
        key: `interview:${iv.id}`,
        url: iv.url,
        title: iv.title,
        seniority: iv.seniority,
        isHot: iv.isHot,
      });
    }

    return list;
  }, [results]);

  // Map keys to flat index for highlight sync
  const itemIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    flatItems.forEach((item, idx) => map.set(item.key, idx));
    return map;
  }, [flatItems]);

  const navigateToItem = useCallback(
    (item: FlatNavItem) => {
      const trimmed = query.trim();
      if (trimmed.length >= 2) {
        setRecentSearches(saveRecentSearch(trimmed));
      }
      onClose();
      router.push(item.url);
    },
    [query, onClose, router]
  );

  // Scroll active keyboard item into view
  useEffect(() => {
    if (!open || flatItems.length === 0) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-search-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open, flatItems.length]);

  const handleModalKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatItems[activeIndex];
      if (target) {
        navigateToItem(target);
      } else if (query.trim().length >= 2) {
        setRecentSearches(saveRecentSearch(query.trim()));
        onClose();
        router.push(`/docs?q=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  if (!open) return null;

  const trimmedQuery = query.trim();
  const hasAnyResults =
    (results?.courses?.length || 0) +
      (results?.chapters?.length || 0) +
      (results?.lessons?.length || 0) +
      (results?.tags?.length || 0) +
      (results?.qa?.length || 0) >
    0;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 sm:pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="جستجوی سریع در پلتفرم تکا"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleModalKeyDown}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[78vh] sm:max-w-2xl bg-white sm:rounded-2xl border-0 sm:border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Top Input Row */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 bg-white shrink-0">
          {loading ? (
            <Loader2 className="w-5 h-5 text-emerald-600 animate-spin shrink-0" />
          ) : (
            <Search className="w-5 h-5 text-emerald-700 shrink-0" />
          )}

          <input
            ref={inputRef}
            type="text"
            maxLength={80}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی آنی بین دوره‌ها، سرفصل‌ها، درس‌ها و تگ‌ها..."
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-900 placeholder-slate-400 focus:outline-none min-w-0"
            autoComplete="off"
            spellCheck={false}
          />

          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="پاک کردن متن جستجو"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono font-bold text-slate-500 hover:bg-slate-100 transition-colors shrink-0"
          >
            Esc
          </button>
        </div>

        {/* Results & Suggestions Body */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-5">
          {/* Recent Searches (when input empty) */}
          {trimmedQuery.length === 0 && recentSearches.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1.5">
                <div className="text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-400" />
                  <span>جستجوهای اخیر</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRecentSearches(clearRecentSearches())}
                  className="text-[11px] font-semibold text-slate-400 hover:text-red-600 inline-flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>پاک کردن همه</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 hover:border-emerald-300 hover:bg-emerald-50/50 transition-colors overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        inputRef.current?.focus();
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-emerald-900"
                    >
                      {term}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecentSearches(removeRecentSearch(term))}
                      className="pl-2 pr-1 py-1.5 text-slate-400 hover:text-red-600"
                      aria-label={`حذف ${term}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Error State */}
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 text-center">
              {errorMsg}
            </div>
          )}

          {/* Empty / No Match State */}
          {!loading && !errorMsg && trimmedQuery.length >= 2 && !hasAnyResults && (
            <div className="py-10 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Search className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                نتیجه‌ای برای «{trimmedQuery}» پیدا نشد
              </p>
              <p className="text-xs text-slate-500">
                عبارت دیگری مثل React، Next.js، TypeScript یا نام یک مبحث آموزشی را امتحان کنید.
              </p>
            </div>
          )}

          {/* Single-char hint */}
          {trimmedQuery.length === 1 && (
            <div className="px-2 py-1 text-xs text-slate-500">
              برای شروع جستجوی دقیق حداقل ۲ کاراکتر وارد کنید...
            </div>
          )}

          {/* Suggestions Header */}
          {results?.isSuggestions && hasAnyResults && (
            <div className="flex items-center gap-1.5 px-1.5 text-[11px] font-extrabold text-emerald-700">
              <Sparkles className="w-3.5 h-3.5" />
              <span>پیشنهادهای سریع برای شروع یادگیری</span>
            </div>
          )}

          {/* Group 1: Courses */}
          {results && results.courses.length > 0 && (
            <section className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                <span>دوره‌های آموزشی</span>
              </div>
              <div className="space-y-1">
                {results.courses.map((course) => {
                  const key = `course:${course.id}`;
                  const idx = itemIndexMap.get(key) ?? -1;
                  const active = idx === activeIndex;
                  const navItem = flatItems[idx];

                  return (
                    <button
                      key={key}
                      type="button"
                      data-search-idx={idx}
                      onMouseEnter={() => idx >= 0 && setActiveIndex(idx)}
                      onClick={() => navItem && navigateToItem(navItem)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                        active
                          ? 'bg-[#042A1B] text-white'
                          : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            active
                              ? 'bg-[#7AE36A]/20 text-[#7AE36A]'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            <HighlightedText text={course.title} query={trimmedQuery} />
                          </div>
                          <div
                            className={`text-xs truncate mt-0.5 ${
                              active ? 'text-white/75' : 'text-slate-500'
                            }`}
                          >
                            <HighlightedText text={course.summary} query={trimmedQuery} />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            course.isFree
                              ? active
                                ? 'bg-[#7AE36A] text-[#042A1B]'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : active
                                ? 'bg-white/15 text-white'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {course.isFree ? 'رایگان' : 'دوره پولی'}
                        </span>
                        <ArrowLeft
                          className={`w-4 h-4 ${active ? 'text-[#7AE36A]' : 'text-slate-300'}`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Group 2: Chapters */}
          {results && results.chapters.length > 0 && (
            <section className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-600" />
                <span>سرفصل‌ها و فصل‌ها</span>
              </div>
              <div className="space-y-1">
                {results.chapters.map((chapter) => {
                  const key = `chapter:${chapter.id}`;
                  const idx = itemIndexMap.get(key) ?? -1;
                  const active = idx === activeIndex;
                  const navItem = flatItems[idx];

                  return (
                    <button
                      key={key}
                      type="button"
                      data-search-idx={idx}
                      onMouseEnter={() => idx >= 0 && setActiveIndex(idx)}
                      onClick={() => navItem && navigateToItem(navItem)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                        active
                          ? 'bg-[#042A1B] text-white'
                          : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? 'bg-[#7AE36A]/20 text-[#7AE36A]' : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          <Layers className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            <HighlightedText text={chapter.title} query={trimmedQuery} />
                          </div>
                          <div
                            className={`text-[11px] truncate mt-0.5 ${
                              active ? 'text-white/70' : 'text-slate-500'
                            }`}
                          >
                            {chapter.courseTitle} › سرفصل دوره
                          </div>
                        </div>
                      </div>
                      <ArrowLeft
                        className={`w-4 h-4 shrink-0 ${active ? 'text-[#7AE36A]' : 'text-slate-300'}`}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Group 3: Lessons */}
          {results && results.lessons.length > 0 && (
            <section className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-700" />
                <span>درس‌ها و مستندات</span>
              </div>
              <div className="space-y-1">
                {results.lessons.map((lesson) => {
                  const key = `lesson:${lesson.id}`;
                  const idx = itemIndexMap.get(key) ?? -1;
                  const active = idx === activeIndex;
                  const navItem = flatItems[idx];

                  return (
                    <button
                      key={key}
                      type="button"
                      data-search-idx={idx}
                      onMouseEnter={() => idx >= 0 && setActiveIndex(idx)}
                      onClick={() => navItem && navigateToItem(navItem)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                        active
                          ? 'bg-[#042A1B] text-white'
                          : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            active
                              ? 'bg-[#7AE36A]/20 text-[#7AE36A]'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            <HighlightedText text={lesson.title} query={trimmedQuery} />
                          </div>
                          <div
                            className={`text-[11px] truncate mt-0.5 flex items-center gap-1.5 ${
                              active ? 'text-white/75' : 'text-slate-500'
                            }`}
                          >
                            <span className="truncate">
                              {lesson.courseTitle} › {lesson.chapterTitle}
                            </span>
                            <span className="opacity-50">·</span>
                            <span className="inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                              <Clock className="w-3 h-3" />
                              {lesson.readingTimeMinutes.toLocaleString('fa-IR')} دقیقه
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            lesson.isFree
                              ? active
                                ? 'bg-[#7AE36A] text-[#042A1B]'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : active
                                ? 'bg-white/15 text-white'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {lesson.isFree ? 'رایگان' : 'پولی'}
                        </span>
                        <ArrowLeft
                          className={`w-4 h-4 ${active ? 'text-[#7AE36A]' : 'text-slate-300'}`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Group 4: Tags */}
          {results && results.tags.length > 0 && (
            <section className="space-y-2">
              <div className="px-1.5 text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-violet-600" />
                <span>تگ‌ها و موضوعات</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {results.tags.map((tagItem) => {
                  const key = `tag:${tagItem.tag}`;
                  const idx = itemIndexMap.get(key) ?? -1;
                  const active = idx === activeIndex;
                  const navItem = flatItems[idx];

                  return (
                    <button
                      key={key}
                      type="button"
                      data-search-idx={idx}
                      onMouseEnter={() => idx >= 0 && setActiveIndex(idx)}
                      onClick={() => navItem && navigateToItem(navItem)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#042A1B] text-white border-[#042A1B]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60'
                      }`}
                    >
                      <Hash
                        className={`w-3.5 h-3.5 ${active ? 'text-[#7AE36A]' : 'text-slate-400'}`}
                      />
                      <span>
                        <HighlightedText text={tagItem.tag} query={trimmedQuery} />
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md tabular-nums ${
                          active ? 'bg-white/15 text-[#7AE36A]' : 'bg-white text-slate-500'
                        }`}
                      >
                        {tagItem.coursesCount.toLocaleString('fa-IR')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Group 5: Public Q&A Discussions */}
          {results && results.qa && results.qa.length > 0 && (
            <section className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                <MessageSquareText className="w-3.5 h-3.5 text-emerald-700" />
                <span>پرسش و پاسخ‌ها</span>
              </div>
              <div className="space-y-1">
                {results.qa.map((qaItem) => {
                  const key = `qa:${qaItem.id}`;
                  const idx = itemIndexMap.get(key) ?? -1;
                  const active = idx === activeIndex;
                  const navItem = flatItems[idx];

                  return (
                    <button
                      key={key}
                      type="button"
                      data-search-idx={idx}
                      onMouseEnter={() => idx >= 0 && setActiveIndex(idx)}
                      onClick={() => navItem && navigateToItem(navItem)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                        active
                          ? 'bg-[#042A1B] text-white'
                          : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            active
                              ? 'bg-[#7AE36A]/20 text-[#7AE36A]'
                              : qaItem.status === 'solved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {qaItem.status === 'solved' ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <MessageSquareText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            <HighlightedText text={qaItem.title} query={trimmedQuery} />
                          </div>
                          <div
                            className={`text-[11px] truncate mt-0.5 flex items-center gap-1.5 ${
                              active ? 'text-white/75' : 'text-slate-500'
                            }`}
                          >
                            <span>
                              {qaItem.status === 'solved' ? 'حل‌شده' : qaItem.hasInstructorReply ? 'پاسخ مدرس' : 'انجمن تکا'}
                            </span>
                            <span className="opacity-50">·</span>
                            <span className="tabular-nums">
                              {qaItem.answersCount.toLocaleString('fa-IR')} پاسخ
                            </span>
                            {qaItem.courseTitle && (
                              <>
                                <span className="opacity-50">·</span>
                                <span className="truncate">{qaItem.courseTitle}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <ArrowLeft
                        className={`w-4 h-4 shrink-0 ${active ? 'text-[#7AE36A]' : 'text-slate-300'}`}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Group 6: Technical Interview Questions */}
          {results && results.interviews && results.interviews.length > 0 && (
            <section className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-extrabold text-slate-500 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-emerald-700" />
                <span>سوالات مصاحبه</span>
              </div>
              <div className="space-y-1">
                {results.interviews.map((iv) => {
                  const key = `interview:${iv.id}`;
                  const idx = itemIndexMap.get(key) ?? -1;
                  const active = idx === activeIndex;
                  const navItem = flatItems[idx];
                  const seniorityLabel =
                    iv.seniority === 'senior'
                      ? 'سنیور'
                      : iv.seniority === 'mid'
                        ? 'میدلول'
                        : 'جونیور';

                  return (
                    <button
                      key={key}
                      type="button"
                      data-search-idx={idx}
                      onMouseEnter={() => idx >= 0 && setActiveIndex(idx)}
                      onClick={() => navItem && navigateToItem(navItem)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                        active
                          ? 'bg-[#042A1B] text-white'
                          : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            active
                              ? 'bg-[#7AE36A]/20 text-[#7AE36A]'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          <Briefcase className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            <HighlightedText text={iv.title} query={trimmedQuery} />
                          </div>
                          <div
                            className={`text-[11px] truncate mt-0.5 flex items-center gap-1.5 ${
                              active ? 'text-white/75' : 'text-slate-500'
                            }`}
                          >
                            <span>{seniorityLabel}</span>
                            {iv.isHot && (
                              <>
                                <span className="opacity-50">·</span>
                                <span className="inline-flex items-center gap-0.5 text-orange-500 font-bold">
                                  <Flame className="w-3 h-3" />
                                  <span>پرتکرار</span>
                                </span>
                              </>
                            )}
                            <span className="opacity-50">·</span>
                            <span dir="ltr" className="font-mono">
                              {iv.category}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ArrowLeft
                        className={`w-4 h-4 shrink-0 ${active ? 'text-[#7AE36A]' : 'text-slate-300'}`}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Keyboard Navigation Legend Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 shrink-0">
          <div className="hidden sm:flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">
                ↑
              </kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">
                ↓
              </kbd>
              <span>جابه‌جایی</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] inline-flex items-center">
                <CornerDownLeft className="w-3 h-3" />
              </kbd>
              <span>انتخاب</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">
                Esc
              </kbd>
              <span>بستن</span>
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mr-auto">
            جستجوی آنی پلتفرم تکا
          </div>
        </div>
      </div>
    </div>
  );
}
