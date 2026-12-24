'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import type { AccountQaResponseDto } from '@techa/shared';
import {
  formatQaRelativeTime,
  QA_SCOPE_LABELS,
  QA_STATUS_META,
  qaClient,
} from '../../../lib/qa-client';
import QaQuestionCard from '../../../components/qa/QaQuestionCard';

export default function AccountQaClient() {
  const [data, setData] = useState<AccountQaResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'questions' | 'answers'>('questions');

  const loadAccountQa = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await qaClient.getAccountQa();
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در دریافت پرسش و پاسخ‌های شما');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccountQa();
  }, [loadAccountQa]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-xs font-semibold">در حال بارگذاری پرسش و پاسخ‌های شما...</p>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <p className="text-sm font-bold text-rose-800">{errorMsg || 'خطا در دریافت اطلاعات'}</p>
        <button
          type="button"
          onClick={() => void loadAccountQa()}
          className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700"
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  const statItems = [
    { label: 'سوال‌های من', value: data.stats.questionsCount },
    { label: 'حل‌شده', value: data.stats.solvedQuestionsCount },
    { label: 'پاسخ‌های من', value: data.stats.answersCount },
    { label: 'راه‌حل‌های تأییدشده', value: data.stats.acceptedAnswersCount },
    { label: 'آرای دریافتی', value: data.stats.totalUpvotesReceived },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight flex items-center gap-2">
            <MessageSquareText className="h-6 w-6 text-emerald-700" />
            <span>پرسش و پاسخ‌های من</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            مرور سوال‌هایی که پرسیده‌اید، پاسخ‌های شما و امتیازهای دریافتی در انجمن تکا.
          </p>
        </div>

        <Link
          href="/qa"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors whitespace-nowrap shadow-sm"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>ورود به مرکز پرسش و پاسخ</span>
        </Link>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {statItems.map((st) => (
          <div
            key={st.label}
            className="rounded-2xl border border-slate-200/90 bg-white px-4 py-4 space-y-1"
          >
            <p className="text-xs font-semibold text-slate-500">{st.label}</p>
            <p className="text-2xl font-black text-slate-950 tabular-nums">
              {st.value.toLocaleString('fa-IR')}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 w-fit">
        <button
          type="button"
          onClick={() => setTab('questions')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
            tab === 'questions'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          سوال‌های من ({data.myQuestions.length.toLocaleString('fa-IR')})
        </button>
        <button
          type="button"
          onClick={() => setTab('answers')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
            tab === 'answers'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          پاسخ‌های من ({data.myAnswers.length.toLocaleString('fa-IR')})
        </button>
      </div>

      {/* Tab Body */}
      {tab === 'questions' ? (
        data.myQuestions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 px-6 text-center space-y-3">
            <MessageSquareText className="h-9 w-9 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-800">هنوز سوالی ثبت نکرده‌اید</p>
            <p className="text-xs text-slate-500">
              هر زمان در درس‌ها یا کدنویسی به سوالی برخوردید، از صفحه درس یا مرکز پرسش و پاسخ
              بپرسید.
            </p>
            <Link
              href="/qa"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-sm"
            >
              <span>طرح سوال</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {data.myQuestions.map((q) => (
              <QaQuestionCard key={q.id} question={q} compact />
            ))}
          </div>
        )
      ) : data.myAnswers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 px-6 text-center space-y-3">
          <MessageSquareText className="h-9 w-9 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">هنوز به سوالی پاسخ نداده‌اید</p>
          <p className="text-xs text-slate-500">
            با پاسخ دادن به سوالات دیگران، دانش خود را تثبیت کنید و رأی مثبت دریافت کنید.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.myAnswers.map((ans) => {
            const stMeta = QA_STATUS_META[ans.questionStatus];
            return (
              <Link
                key={ans.id}
                href={`/qa/${ans.questionSlug}#answer-${ans.id}`}
                className="block rounded-2xl border border-slate-200/90 bg-white hover:border-emerald-300 p-4 sm:p-5 space-y-2 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className={stMeta.textClass}>{stMeta.label}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500">{QA_SCOPE_LABELS[ans.questionScope]}</span>
                    {ans.isAccepted && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>راه‌حل نهایی</span>
                        </span>
                      </>
                    )}
                    {ans.isInstructorReply && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                          <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                          <span>پاسخ مدرس</span>
                        </span>
                      </>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 tabular-nums">
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span>{ans.upvotesCount.toLocaleString('fa-IR')}</span>
                  </span>
                </div>

                <h3 className="text-sm font-extrabold text-slate-950">{ans.questionTitle}</h3>
                <p className="text-xs text-slate-600 leading-6 line-clamp-2">{ans.bodyExcerpt}</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  پاسخ داده‌شده {formatQaRelativeTime(ans.createdAt)}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
