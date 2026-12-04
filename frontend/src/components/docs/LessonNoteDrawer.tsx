'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Loader2,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { useLessonLearning } from './LessonLearningContext';
import { formatPersianRelative } from '../../lib/learning-client';
import ConfirmModal from '../ui/ConfirmModal';

const MAX_NOTE_LENGTH = 10000;

export default function LessonNoteDrawer() {
  const ctx = useLessonLearning();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const open = Boolean(ctx?.noteDrawerOpen);
  const setOpen = ctx?.setNoteDrawerOpen;

  useEffect(() => {
    if (!open || !setOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDeleteOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, setOpen, confirmDeleteOpen]);

  if (!ctx || !open) return null;

  const {
    lessonTitle,
    noteTitle,
    noteContent,
    noteUpdatedAt,
    hasSavedNote,
    noteSaveStatus,
    deletingNote,
    updateNoteDraft,
    handleSaveNoteNow,
    handleDeleteNote,
    setNoteDrawerOpen,
  } = ctx;

  const statusText =
    noteSaveStatus === 'saving'
      ? 'در حال ذخیره خودکار...'
      : noteSaveStatus === 'saved'
        ? 'ذخیره شد'
        : noteSaveStatus === 'dirty'
          ? 'تغییرات ذخیره‌نشده...'
          : noteSaveStatus === 'error'
            ? 'خطا در ذخیره خودکار'
            : noteUpdatedAt
              ? `آخرین ویرایش: ${formatPersianRelative(noteUpdatedAt)}`
              : 'ذخیره خودکار فعال است';

  const onConfirmDelete = async () => {
    const ok = await handleDeleteNote();
    if (ok) {
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[70] flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-note-drawer-title"
        onClick={() => setNoteDrawerOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-r border-slate-200"
        >
          {/* Drawer Header */}
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-emerald-700 shrink-0" />
                <h2
                  id="lesson-note-drawer-title"
                  className="text-base font-extrabold text-slate-950"
                >
                  یادداشت شخصی من
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 truncate">{lessonTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setNoteDrawerOpen(false)}
              aria-label="بستن پنل یادداشت"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Live Save Status Bar */}
          <div className="flex items-center justify-between gap-2 px-5 py-2.5 bg-slate-50/90 border-b border-slate-100 text-[11px]">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                noteSaveStatus === 'error'
                  ? 'text-rose-600'
                  : noteSaveStatus === 'saved'
                    ? 'text-emerald-700'
                    : 'text-slate-500'
              }`}
            >
              {noteSaveStatus === 'saving' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>{statusText}</span>
            </span>

            <Link
              href="/account/notes"
              onClick={() => setNoteDrawerOpen(false)}
              className="font-semibold text-emerald-700 hover:text-emerald-800"
            >
              همه یادداشت‌ها
            </Link>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div>
              <label
                htmlFor="lesson-note-title-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                عنوان یادداشت (اختیاری)
              </label>
              <input
                id="lesson-note-title-input"
                type="text"
                maxLength={150}
                value={noteTitle}
                onChange={(e) => updateNoteDraft({ title: e.target.value })}
                placeholder="مثلاً: جمع‌بندی و نکات کلیدی این جلسه"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="lesson-note-content-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  متن یادداشت
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {noteContent.length.toLocaleString('fa-IR')} /{' '}
                  {MAX_NOTE_LENGTH.toLocaleString('fa-IR')}
                </span>
              </div>
              <textarea
                id="lesson-note-content-input"
                rows={14}
                maxLength={MAX_NOTE_LENGTH}
                value={noteContent}
                onChange={(e) => updateNoteDraft({ content: e.target.value })}
                placeholder="نکات مهم، سوال‌ها یا خلاصه شخصی خود از این درس را اینجا یادداشت کنید..."
                className="w-full min-h-[280px] flex-1 rounded-xl border border-slate-200 px-3.5 py-3 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-y"
              />
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-slate-100 bg-white">
            {hasSavedNote ? (
              <button
                type="button"
                disabled={deletingNote || noteSaveStatus === 'saving'}
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>حذف یادداشت</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">فقط برای شما قابل مشاهده است</span>
            )}

            <button
              type="button"
              disabled={noteSaveStatus === 'saving' || deletingNote}
              onClick={() => void handleSaveNoteNow()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#042A1B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#053723] transition-colors disabled:opacity-60"
            >
              {noteSaveStatus === 'saving' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5 text-[#7AE36A]" />
              )}
              <span>ذخیره یادداشت</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="حذف یادداشت شخصی"
        description="آیا از حذف یادداشت این درس مطمئن هستید؟ این عملیات قابل بازگشت نیست."
        confirmLabel="حذف یادداشت"
        cancelLabel="انصراف"
        variant="danger"
        isLoading={deletingNote}
        onConfirm={() => void onConfirmDelete()}
        onCancel={() => {
          if (!deletingNote) setConfirmDeleteOpen(false);
        }}
      />
    </>
  );
}
