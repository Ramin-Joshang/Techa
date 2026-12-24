'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { BookmarkItemDto } from '@techa/shared';
import {
  ArrowLeft,
  Bookmark,
  BookmarkX,
  Clock,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { formatPersianRelative, learningClient } from '../../../lib/learning-client';
import { useToast } from '../../../components/ui/ToastProvider';

export default function AccountBookmarksPage() {
  const toast = useToast();
  const [items, setItems] = useState<BookmarkItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [removingLessonId, setRemovingLessonId] = useState<string | null>(null);

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await learningClient.listBookmarks();
      setItems(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'امکان دریافت لیست نشان‌شده‌ها وجود ندارد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookmarks();
  }, [loadBookmarks]);

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      if (!map.has(item.courseId)) {
        map.set(item.courseId, item.courseTitle);
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCourseId !== 'all' && item.courseId !== selectedCourseId) return false;
      if (!q) return true;
      return (
        item.lessonTitle.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [items, searchInput, selectedCourseId]);

  const handleRemoveBookmark = async (item: BookmarkItemDto) => {
    setRemovingLessonId(item.lessonId);
    try {
      await learningClient.toggleBookmark(item.lessonId);
      setItems((prev) => prev.filter((b) => b.lessonId !== item.lessonId));
      toast.info('درس از لیست نشان‌شده‌ها حذف شد.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در حذف نشانک.');
    } finally {
      setRemovingLessonId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">نشان‌شده‌ها</h1>
          <p className="mt-1 text-sm text-slate-600">
            درس‌هایی که برای مطالعه مجدد یا مرور سریع ذخیره کرده‌اید.
          </p>
        </div>
        {!loading && (
          <p className="text-xs font-semibold text-slate-500 tabular-nums">
            {items.length.toLocaleString('fa-IR')} درس نشان‌شده
          </p>
        )}
      </header>

      {/* Search & Course Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو بر اساس عنوان درس یا دوره..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
          />
        </div>

        {courseOptions.length > 1 && (
          <select
            aria-label="فیلتر بر اساس دوره"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 sm:w-64"
          >
            <option value="all">همه دوره‌ها</option>
            {courseOptions.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadBookmarks()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center">
          <Bookmark className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {items.length === 0
              ? 'هنوز درسی را نشان نکرده‌اید'
              : 'موردی مطابق جستجوی شما پیدا نشد'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {items.length === 0
              ? 'در هر صفحه درس می‌توانید به‌صورت رایگان دکمه «نشان کردن» را بزنید تا اینجا ذخیره شود.'
              : 'عبارت جستجو یا دوره انتخاب‌شده را تغییر دهید.'}
          </p>
          {items.length === 0 && (
            <Link
              href="/docs"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <span>مرور دوره‌ها</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 bg-white divide-y divide-slate-100 overflow-hidden">
          {filteredItems.map((item) => {
            const isRemoving = removingLessonId === item.lessonId;
            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={item.lessonUrl}
                    className="text-base font-bold text-slate-950 hover:text-emerald-800 transition-colors block truncate"
                  >
                    {item.lessonTitle}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <Link
                      href={`/docs/${item.courseSlug}`}
                      className="font-medium text-slate-700 hover:text-emerald-700"
                    >
                      {item.courseTitle}
                    </Link>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {item.readingTimeMinutes.toLocaleString('fa-IR')} دقیقه مطالعه
                    </span>
                    <span>·</span>
                    <span>نشان‌شده {formatPersianRelative(item.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={item.lessonUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-emerald-300 hover:text-emerald-800 transition-colors"
                  >
                    <span>مطالعه درس</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={() => void handleRemoveBookmark(item)}
                    title="حذف از نشان‌شده‌ها"
                    aria-label={`حذف ${item.lessonTitle} از نشان‌شده‌ها`}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-50"
                  >
                    {isRemoving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <BookmarkX className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
