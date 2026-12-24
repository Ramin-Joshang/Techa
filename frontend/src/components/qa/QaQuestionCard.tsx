'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  CheckCircle2,
  Code2,
  Eye,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Pin,
  ShieldCheck,
} from 'lucide-react';
import type { QaQuestionListItemDto } from '@techa/shared';
import { formatQaRelativeTime, QA_SCOPE_LABELS, QA_STATUS_META } from '../../lib/qa-client';

interface QaQuestionCardProps {
  question: QaQuestionListItemDto;
  onToggleVote?: (questionId: string) => Promise<void> | void;
  onTagClick?: (tag: string) => void;
  compact?: boolean;
}

export default function QaQuestionCard({
  question,
  onToggleVote,
  onTagClick,
  compact = false,
}: QaQuestionCardProps) {
  const [voting, setVoting] = useState(false);
  const statusMeta = QA_STATUS_META[question.status];

  const handleVote = async () => {
    if (!onToggleVote || voting) return;
    setVoting(true);
    try {
      await onToggleVote(question.id);
    } finally {
      setVoting(false);
    }
  };

  return (
    <article
      className={`group flex items-stretch gap-3.5 sm:gap-4 rounded-2xl border bg-white transition-all duration-150 ${
        question.isPinned
          ? 'border-emerald-300/80 bg-emerald-50/15 hover:border-emerald-400'
          : 'border-slate-200/90 hover:border-emerald-300'
      } ${compact ? 'p-4' : 'p-4 sm:p-5'}`}
    >
      {/* Upvote Column */}
      <div className="flex flex-col items-center justify-start gap-2 shrink-0 w-12">
        <button
          type="button"
          onClick={handleVote}
          disabled={!onToggleVote || voting}
          aria-label={question.hasUserUpvoted ? 'برداشتن رأی مثبت' : 'رأی مثبت به سوال'}
          aria-pressed={question.hasUserUpvoted}
          className={`w-12 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors tabular-nums ${
            question.hasUserUpvoted
              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
              : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-800 hover:bg-emerald-50/60'
          } disabled:cursor-default`}
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span className="text-xs font-extrabold">{question.upvotesCount.toLocaleString('fa-IR')}</span>
        </button>

        <div
          className={`w-12 py-1.5 rounded-lg flex flex-col items-center justify-center text-[11px] font-bold tabular-nums ${
            question.status === 'solved'
              ? 'text-emerald-700 bg-emerald-50/80'
              : question.answersCount > 0
                ? 'text-slate-700 bg-slate-100/80'
                : 'text-slate-400'
          }`}
          title="تعداد پاسخ‌ها"
        >
          <span>{question.answersCount.toLocaleString('fa-IR')}</span>
          <span className="text-[10px] font-medium opacity-80">پاسخ</span>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
        <div className="space-y-1.5">
          {/* Quiet unboxed status kicker line */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-semibold">
            <span className={`inline-flex items-center gap-1 ${statusMeta.textClass}`}>
              {question.status === 'solved' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              <span>{statusMeta.label}</span>
            </span>

            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-500">{QA_SCOPE_LABELS[question.scope]}</span>

            {question.isPinned && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <Pin className="h-3 w-3" />
                  <span>سنجاق‌شده</span>
                </span>
              </>
            )}

            {question.hasInstructorReply && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                  <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                  <span>پاسخ مدرس</span>
                </span>
              </>
            )}

            {question.isEnrolledAuthor && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>دانشجوی دوره</span>
                </span>
              </>
            )}

            {question.visibility === 'enrolled_only' && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Lock className="h-3 w-3" />
                  <span>اختصاصی دانشجویان</span>
                </span>
              </>
            )}
          </div>

          <h3 className={`${compact ? 'text-[14.5px]' : 'text-[15.5px] sm:text-base'} font-extrabold text-slate-950 leading-snug`}>
            <Link
              href={`/qa/${question.slug}`}
              className="group-hover:text-emerald-800 transition-colors break-words"
            >
              {question.title}
            </Link>
          </h3>

          {!compact && (
            <p className="text-[13px] text-slate-600 leading-6 line-clamp-2 break-words">
              {question.bodyExcerpt}
            </p>
          )}
        </div>

        {/* Bottom metadata & tags row */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-[11.5px] text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            <span className="font-semibold text-slate-700 truncate max-w-[160px]">
              {question.author.displayName}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{formatQaRelativeTime(question.lastActivityAt)}</span>

            {question.course && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <Link
                  href={`/docs/${question.course.slug}`}
                  className="text-emerald-700 hover:text-emerald-900 font-medium truncate max-w-[180px]"
                >
                  {question.lesson ? `${question.course.title} › ${question.lesson.title}` : question.course.title}
                </Link>
              </>
            )}

            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye className="h-3.5 w-3.5 text-slate-400" />
              <span>{question.viewsCount.toLocaleString('fa-IR')}</span>
            </span>

            {question.hasCodeSnippet && (
              <span className="inline-flex items-center gap-1 text-slate-500" title="شامل قطعه کد">
                <Code2 className="h-3.5 w-3.5 text-emerald-600" />
              </span>
            )}
            {question.attachmentsCount > 0 && (
              <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums" title="تصویر پیوست">
                <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                <span>{question.attachmentsCount.toLocaleString('fa-IR')}</span>
              </span>
            )}
          </div>

          {question.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]" dir="ltr">
              {question.tags.slice(0, 4).map((tag) =>
                onTagClick ? (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick(tag)}
                    className="text-slate-500 hover:text-emerald-700 transition-colors"
                  >
                    #{tag}
                  </button>
                ) : (
                  <Link
                    key={tag}
                    href={`/qa?tag=${encodeURIComponent(tag)}`}
                    className="text-slate-500 hover:text-emerald-700 transition-colors"
                  >
                    #{tag}
                  </Link>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
