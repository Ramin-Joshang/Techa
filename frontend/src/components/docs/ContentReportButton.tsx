'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  FileEdit,
  Flag,
  HelpCircle,
  Loader2,
  Send,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { ContentReportCategory } from '@techa/shared';
import { submitContentReport } from '../../lib/platform-features-client';

interface ContentReportButtonProps {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  variant?: 'inline' | 'card';
}

const REPORT_CHIPS: Array<{
  value: ContentReportCategory;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: 'typo',
    label: 'غلط تایپی',
    hint: 'اشکال املایی، نگارشی یا نیم‌فاصله در متن',
    icon: FileEdit,
  },
  {
    value: 'outdated_code',
    label: 'آپدیت / خطای کد',
    hint: 'کد قدیمی، سینتکس اشتباه یا خطا در اجرا',
    icon: Code2,
  },
  {
    value: 'needs_simplification',
    label: 'نیاز به ساده‌سازی و بازنویسی',
    hint: 'توضیح بخش پیچیده است یا مثال شفاف‌تری لازم دارد',
    icon: Sparkles,
  },
  {
    value: 'broken_example',
    label: 'مثال / خروجی نامنطبق',
    hint: 'تصویر، خروجی یا سندباکس تعاملی درست کار نمی‌کند',
    icon: Wrench,
  },
  {
    value: 'other',
    label: 'سایر پیشنهادها',
    hint: 'هرگونه پیشنهاد دیگر برای بهبود این درس',
    icon: HelpCircle,
  },
];

export default function ContentReportButton({
  courseId,
  lessonId,
  lessonTitle,
  variant = 'inline',
}: ContentReportButtonProps) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ContentReportCategory>('typo');
  const [description, setDescription] = useState('');
  const [selectedSnippet, setSelectedSnippet] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleOpen = () => {
    const selectionText =
      typeof window !== 'undefined'
        ? (window.getSelection()?.toString() || '').trim().slice(0, 400)
        : '';
    setSelectedSnippet(selectionText);
    setSubmitted(false);
    setErrorMsg(null);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(focusTimer);
    };
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = description.trim();
    if (cleanDesc.length < 3) {
      setErrorMsg('لطفاً توضیح کوتاه حداقل ۳ کاراکتری وارد کنید.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const pageUrl =
        typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/';

      await submitContentReport({
        courseId,
        lessonId,
        pageUrl,
        category,
        description: cleanDesc,
        selectedSnippet: selectedSnippet.trim() || null,
      });

      setSubmitted(true);
      setDescription('');
      setSelectedSnippet('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ثبت گزارش ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const triggerNode =
    variant === 'card' ? (
      <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-slate-800">
            غلط تایپی، خطای کد یا بخش مبهمی در این درس دیدید؟
          </p>
          <p className="text-[11px] text-slate-500">
            در کمتر از ۱۰ ثانیه گزارش دهید تا تیم محتوای تکا سریعاً این درس را بهتر کند.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/70 text-slate-700 hover:text-emerald-900 text-xs font-bold transition-colors shrink-0"
        >
          <Flag className="w-3.5 h-3.5 text-emerald-700" />
          <span>گزارش خطا یا پیشنهاد بهبود</span>
        </button>
      </div>
    ) : (
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-emerald-800 hover:bg-emerald-50/70 border border-transparent hover:border-emerald-200 transition-colors"
      >
        <Flag className="w-3.5 h-3.5" />
        <span>گزارش خطا یا پیشنهاد بهبود</span>
      </button>
    );

  return (
    <>
      {triggerNode}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="content-report-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            dir="rtl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50/70">
              <div className="space-y-0.5 min-w-0">
                <h2
                  id="content-report-modal-title"
                  className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2"
                >
                  <Flag className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>گزارش سریع محتوا (۱۰ ثانیه‌ای)</span>
                </h2>
                <p className="text-xs text-slate-500 truncate">درس: {lessonTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            {submitted ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-slate-900">
                    گزارش شما با موفقیت ثبت شد!
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                    ممنون از کمک شما به ارتقای کیفیت مستندات تکا. تیم آموزش ما این مورد را بررسی و در صورت نیاز اصلاح می‌کند.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  بازگشت به درس
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-5 space-y-4">
                {/* 1-Click Category Chips */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    نوع مورد را انتخاب کنید:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {REPORT_CHIPS.map((chip) => {
                      const Icon = chip.icon;
                      const active = category === chip.value;
                      return (
                        <button
                          key={chip.value}
                          type="button"
                          onClick={() => setCategory(chip.value)}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-right transition-all ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              active ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-bold ${
                                active ? 'text-emerald-950' : 'text-slate-800'
                              }`}
                            >
                              {chip.label}
                            </div>
                            <div className="text-[10px] text-slate-500 leading-snug mt-0.5">
                              {chip.hint}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Captured Selected Text Snippet */}
                {selectedSnippet && (
                  <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2 flex items-start justify-between gap-2">
                    <div className="text-xs text-amber-950 min-w-0">
                      <span className="font-bold text-amber-800 block mb-0.5">
                        بخش انتخاب‌شده از متن درس:
                      </span>
                      <span className="line-clamp-2 italic">«{selectedSnippet}»</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSnippet('')}
                      className="p-1 text-amber-700 hover:bg-amber-100 rounded"
                      aria-label="حذف متن انتخاب‌شده"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Short Description */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="content-report-description"
                      className="text-xs font-bold text-slate-800"
                    >
                      توضیح کوتاه *
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {description.length.toLocaleString('fa-IR')} / ۱٬۰۰۰
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id="content-report-description"
                    rows={3}
                    maxLength={1000}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="مثلاً: در مثال دوم useEffect، آرایه وابستگی جا افتاده است یا این بخش نیاز به توضیح ساده‌تر دارد..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 leading-relaxed"
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || description.trim().length < 3}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition-colors"
                  >
                    {submitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>ارسال گزارش</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
