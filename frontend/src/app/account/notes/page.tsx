'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { LessonNoteDto } from '@techa/shared';
import {
  ArrowLeft,
  Check,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { formatPersianRelative, learningClient } from '../../../lib/learning-client';
import { useToast } from '../../../components/ui/ToastProvider';
import ConfirmModal from '../../../components/ui/ConfirmModal';

const MAX_NOTE_LENGTH = 10000;

export default function AccountNotesPage() {
  const toast = useToast();
  const [items, setItems] = useState<LessonNoteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');

  // Inline / modal editor state
  const [editingNote, setEditingNote] = useState<LessonNoteDto | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm delete modal state
  const [deleteTarget, setDeleteTarget] = useState<LessonNoteDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await learningClient.listNotes();
      setItems(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'امکان دریافت یادداشت‌ها وجود ندارد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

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
        (item.title || '').toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.lessonTitle.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [items, searchInput, selectedCourseId]);

  const openEditor = (note: LessonNoteDto) => {
    setEditingNote(note);
    setEditTitle(note.title || '');
    setEditContent(note.content);
  };

  const closeEditor = () => {
    if (savingEdit) return;
    setEditingNote(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNote) return;

    const trimmedContent = editContent.trim();
    if (!trimmedContent) {
      toast.error('متن یادداشت نمی‌تواند خالی باشد. برای حذف از دکمه حذف استفاده کنید.');
      return;
    }

    setSavingEdit(true);
    try {
      const result = await learningClient.upsertLessonNote(editingNote.lessonId, {
        title: editTitle.trim() ? editTitle.trim() : null,
        content: editContent,
      });

      if (result.deleted) {
        setItems((prev) => prev.filter((item) => item.id !== editingNote.id));
        toast.info('یادداشت حذف شد.');
      } else if (result.note) {
        setItems((prev) =>
          prev.map((item) => (item.id === editingNote.id ? result.note! : item))
        );
        toast.success('یادداشت با موفقیت ذخیره شد.');
      }
      setEditingNote(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ذخیره یادداشت.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await learningClient.deleteNoteById(deleteTarget.id);
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast.info('یادداشت با موفقیت حذف شد.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در حذف یادداشت.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            یادداشت‌های من
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            تمامی خلاصه‌ها و نکات شخصی که در کنار درس‌ها نوشته‌اید.
          </p>
        </div>
        {!loading && (
          <p className="text-xs font-semibold text-slate-500 tabular-nums">
            {items.length.toLocaleString('fa-IR')} یادداشت ثبت‌شده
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
            placeholder="جستجو در عنوان، متن یادداشت یا نام درس..."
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-48 rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadNotes()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center">
          <StickyNote className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {items.length === 0
              ? 'هنوز یادداشتی ثبت نکرده‌اید'
              : 'یادداشتی مطابق جستجوی شما پیدا نشد'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {items.length === 0
              ? 'در صفحه هر درس می‌توانید از دکمه «یادداشت شخصی» استفاده کنید و نکات مهم را اینجا ببینید.'
              : 'عبارت جستجو یا فیلتر دوره را تغییر دهید.'}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((note) => (
            <article
              key={note.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition-colors hover:border-emerald-300"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-950 truncate">
                      {note.title || note.lessonTitle}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 truncate">
                      {note.courseTitle} · {note.lessonTitle}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatPersianRelative(note.updatedAt)}
                  </span>
                </div>

                {/* Plain text rendering ONLY (XSS safe — never dangerouslySetInnerHTML) */}
                <p className="mt-3.5 text-sm leading-7 text-slate-700 whitespace-pre-wrap line-clamp-5 break-words">
                  {note.content}
                </p>
              </div>

              <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <Link
                  href={note.lessonUrl}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                >
                  <span>رفتن به درس</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditor(note)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>ویرایش</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(note)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Edit Note Modal */}
      {editingNote && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-note-modal-title"
          onClick={closeEditor}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="min-w-0">
                <h2
                  id="edit-note-modal-title"
                  className="text-base font-extrabold text-slate-950"
                >
                  ویرایش یادداشت
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 truncate">
                  {editingNote.courseTitle} · {editingNote.lessonTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="بستن"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="edit-note-title"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  عنوان یادداشت (اختیاری)
                </label>
                <input
                  id="edit-note-title"
                  type="text"
                  maxLength={150}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="مثلاً: نکات کلیدی هوک useEffect"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="edit-note-content"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    متن یادداشت
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {editContent.length.toLocaleString('fa-IR')} /{' '}
                    {MAX_NOTE_LENGTH.toLocaleString('fa-IR')}
                  </span>
                </div>
                <textarea
                  id="edit-note-content"
                  rows={8}
                  maxLength={MAX_NOTE_LENGTH}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="یادداشت خود را اینجا بنویسید..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm leading-7 text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-y"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingEdit}
                onClick={closeEditor}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60 shadow-sm"
              >
                {savingEdit ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>ذخیره تغییرات</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف یادداشت شخصی"
        description={`آیا از حذف یادداشت مربوط به درس «${deleteTarget?.lessonTitle || ''}» مطمئن هستید؟ این عملیات قابل بازگشت نیست.`}
        confirmLabel="حذف یادداشت"
        cancelLabel="انصراف"
        variant="danger"
        isLoading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
