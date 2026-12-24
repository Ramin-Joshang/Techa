'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Loader2,
  Lock,
  MessageSquarePlus,
  MessageSquareText,
} from 'lucide-react';
import type { QaQuestionDetailDto, QaQuestionListItemDto, QaScope } from '@techa/shared';
import { qaClient } from '../../lib/qa-client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/ToastProvider';
import QaQuestionCard from './QaQuestionCard';
import QaComposerModal from './QaComposerModal';

interface QaSectionWidgetProps {
  mode: 'course' | 'lesson';
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  courseIsFree?: boolean;
  lessonId?: string;
  lessonSlug?: string;
  lessonTitle?: string;
}

export default function QaSectionWidget({
  mode,
  courseId,
  courseSlug,
  courseTitle,
  courseIsFree = true,
  lessonId,
  lessonSlug,
  lessonTitle,
}: QaSectionWidgetProps) {
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [scopeFilter, setScopeFilter] = useState<'all' | 'course' | 'lesson'>(
    mode === 'lesson' ? 'lesson' : 'all'
  );
  const [items, setItems] = useState<QaQuestionListItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const isStaff = Boolean(
    user?.roles?.some((r) => ['super_admin', 'admin', 'content_manager', 'content_editor'].includes(r))
  );

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const effectiveScope: QaScope | undefined =
        mode === 'lesson' ? 'lesson' : scopeFilter === 'all' ? undefined : scopeFilter;
      const res = await qaClient.listQuestions({
        courseId,
        lessonId: mode === 'lesson' ? lessonId : undefined,
        scope: effectiveScope,
        sort: 'active',
        limit: mode === 'lesson' ? 10 : 8,
      });
      setItems(res.items || []);
      setTotal(res.pagination?.total || 0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در دریافت پرسش و پاسخ‌ها');
    } finally {
      setLoading(false);
    }
  }, [courseId, lessonId, mode, scopeFilter]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const handleOpenAsk = () => {
    if (!isAuthenticated) {
      const returnPath =
        mode === 'lesson' && lessonSlug
          ? `/docs/${courseSlug}/${lessonSlug}`
          : `/docs/${courseSlug}`;
      toast.info('برای طرح سوال ابتدا وارد حساب کاربری خود شوید.');
      router.push(`/login?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }
    setComposerOpen(true);
  };

  const handleToggleVote = async (questionId: string) => {
    if (!isAuthenticated) {
      toast.info('برای رأی دادن ابتدا وارد حساب کاربری خود شوید.');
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

  const handleCreated = (created: QaQuestionDetailDto) => {
    void loadQuestions();
    toast.success('سوال شما ثبت شد.');
    router.push(`/qa/${created.slug}`);
  };

  const seeAllHref =
    mode === 'lesson' && lessonSlug
      ? `/qa?scope=lesson&courseSlug=${encodeURIComponent(courseSlug)}&lessonSlug=${encodeURIComponent(lessonSlug)}`
      : `/qa?courseSlug=${encodeURIComponent(courseSlug)}`;

  return (
    <section
      id={mode === 'lesson' ? 'lesson-qa' : 'course-qa'}
      className="scroll-mt-24 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-7 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>{mode === 'lesson' ? 'پرسش و پاسخ این درس' : 'پرسش و پاسخ دوره'}</span>
            {total > 0 && (
              <span className="text-xs font-bold text-slate-400 tabular-nums">
                ({total.toLocaleString('fa-IR')})
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500">
            {mode === 'lesson'
              ? !courseIsFree
                ? 'گفت‌وگو و رفع اشکال اختصاصی دانشجویان دارای اشتراک فعال دوره و مدرسان.'
                : 'سوال یا ابهام خود درباره این درس را بپرسید یا از پاسخ‌های قبلی استفاده کنید.'
              : 'سوالات پیش از خرید و پرسش‌های عمومی یا درسی این دوره در یک مکان.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenAsk}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors whitespace-nowrap shadow-sm"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>طرح سوال</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs (Course View Only) */}
      {mode === 'course' && (
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 w-fit">
          {[
            { id: 'all' as const, label: 'همه سوالات' },
            { id: 'course' as const, label: 'سوالات قبل از خرید' },
            { id: 'lesson' as const, label: 'پرسش‌های درس‌ها' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                scopeFilter === tab.id
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Privacy Notice for Non-Staff Viewing Paid Lesson */}
      {mode === 'lesson' && !courseIsFree && !isStaff && !isAuthenticated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
          <span className="inline-flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-700 shrink-0" />
            <span>پرسش و پاسخ‌های اختصاصی این درس فقط برای دانشجویان دوره قابل نمایش است.</span>
          </span>
          <Link
            href={`/docs/${courseSlug}#course-purchase`}
            className="font-extrabold text-emerald-800 hover:underline whitespace-nowrap"
          >
            مشاهده شرایط ثبت‌نام
          </Link>
        </div>
      )}

      {/* Body States */}
      {loading ? (
        <div className="py-10 flex flex-col items-center gap-2.5 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
          <span className="text-xs font-medium">در حال دریافت پرسش و پاسخ‌ها...</span>
        </div>
      ) : errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-xs font-semibold text-rose-800 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadQuestions()}
            className="underline font-bold shrink-0"
          >
            تلاش مجدد
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center space-y-2.5">
          <MessageSquareText className="h-7 w-7 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            هنوز سوالی در این بخش ثبت نشده است
          </p>
          <p className="text-xs text-slate-500">
            اولین نفری باشید که سوال خود را مطرح می‌کند تا مدرسان و سایر دانشجویان پاسخ دهند.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((q) => (
            <QaQuestionCard
              key={q.id}
              question={q}
              compact
              onToggleVote={handleToggleVote}
            />
          ))}
        </div>
      )}

      {/* Footer link to global hub */}
      {total > 0 && (
        <div className="pt-2 flex justify-end">
          <Link
            href={seeAllHref}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 hover:text-emerald-900 transition-colors"
          >
            <span>مشاهده همه در مرکز پرسش و پاسخ</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <QaComposerModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSubmitted={handleCreated}
        defaultScope={mode === 'lesson' ? 'lesson' : 'course'}
        lockScope={mode === 'lesson'}
        courseId={courseId}
        courseTitle={courseTitle}
        courseIsFree={courseIsFree}
        lessonId={lessonId}
        lessonTitle={lessonTitle}
      />
    </section>
  );
}
