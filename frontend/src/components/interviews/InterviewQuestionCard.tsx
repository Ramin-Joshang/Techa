'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  Flame,
  Lock,
  RefreshCw,
  Terminal,
  Unlock,
} from 'lucide-react';
import type { InterviewQuestionListItemDto } from '@techa/shared';
import {
  INTERVIEW_ACCESS_META,
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_SENIORITY_META,
  INTERVIEW_TYPE_LABELS,
  formatFaNumber,
} from '../../lib/interview-client';

interface InterviewQuestionCardProps {
  item: InterviewQuestionListItemDto;
}

export default function InterviewQuestionCard({ item }: InterviewQuestionCardProps) {
  const [previewOpen, setPreviewOpen] = useState(false);

  const phaseMeta = INTERVIEW_PHASE_META[item.phase];
  const seniorityMeta = INTERVIEW_SENIORITY_META[item.seniority];
  const accessMeta = INTERVIEW_ACCESS_META[item.accessPolicy];
  const status = item.userProgress?.status || 'unseen';
  const isBookmarked = Boolean(item.userProgress?.isBookmarked);
  const canInlinePreview = !item.locked && Boolean(item.quickAnswer30sPreview);

  return (
    <article className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white hover:border-violet-300 hover:shadow-[0_8px_24px_-8px_rgba(15,23,42,0.1)] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] p-5 transition-all duration-200">
      <div className="space-y-3.5">
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`font-extrabold ${phaseMeta.accentClass}`}>
              فاز {phaseMeta.step}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-slate-600 font-semibold" dir="ltr">
              {INTERVIEW_CATEGORY_LABELS[item.category]}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className={`px-2 py-0.5 rounded-md border font-bold ${seniorityMeta.className}`}>
              {seniorityMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {item.isHot && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 font-bold"
                title="سوال پرتکرار در مصاحبه‌های واقعی"
              >
                <Flame className="h-3 w-3 text-amber-500" />
                <span>پرتکرار</span>
              </span>
            )}
            {isBookmarked && (
              <Bookmark className="h-3.5 w-3.5 text-violet-600 fill-violet-600" aria-label="نشان‌شده" />
            )}
          </div>
        </div>

        {/* Title */}
        <Link href={`/interview-bank/${item.slug}`} className="block space-y-2">
          <h3 className="text-base sm:text-[17px] font-extrabold text-slate-900 group-hover:text-violet-700 transition-colors leading-7">
            {item.title}
          </h3>
          {item.summary && (
            <p className="text-xs sm:text-[13px] text-slate-600 line-clamp-2 leading-6">
              {item.summary}
            </p>
          )}
        </Link>

        {/* Format & Status Row */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-700 font-medium">
            {item.questionType === 'coding_challenge' ? (
              <Code2 className="h-3 w-3 text-indigo-600" />
            ) : item.questionType === 'output_prediction' ? (
              <Terminal className="h-3 w-3 text-amber-600" />
            ) : null}
            <span>{INTERVIEW_TYPE_LABELS[item.questionType]}</span>
          </span>

          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${accessMeta.className}`}>
            {item.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            <span>{item.locked ? accessMeta.shortLabel : 'باز شده'}</span>
          </span>

          {status === 'mastered' && (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>مسلط</span>
            </span>
          )}
          {status === 'needs_review' && (
            <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
              <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
              <span>نیاز به مرور</span>
            </span>
          )}
        </div>

        {/* Inline 30s Preview (only when unlocked) */}
        {canInlinePreview && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-violet-700 hover:text-violet-900 transition-colors"
            >
              {previewOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>{previewOpen ? 'بستن پیش‌نمایش ۳۰ ثانیه‌ای' : 'پیش‌نمایش پاسخ ۳۰ ثانیه‌ای'}</span>
            </button>
            {previewOpen && (
              <div className="mt-2 rounded-xl border border-violet-200/80 bg-violet-50/60 px-3.5 py-2.5 text-xs text-slate-700 leading-6">
                {item.quickAnswer30sPreview}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3.5 w-3.5" />
            {formatFaNumber(item.viewsCount)}
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {formatFaNumber(item.masteredCount)}
          </span>
        </div>

        <Link
          href={`/interview-bank/${item.slug}`}
          className="inline-flex items-center gap-1.5 font-extrabold text-violet-700 hover:text-slate-900 transition-colors"
        >
          <span>{item.locked ? 'مشاهده شرایط دسترسی' : 'مطالعه و تمرین'}</span>
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
