import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Briefcase,
  Code2,
  Flame,
  Layers,
  Lock,
  Sparkles,
  Timer,
} from 'lucide-react';
import type { InterviewPhase, LandingInterviewSampleDto } from '@techa/shared';
import {
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_PHASE_ORDER,
  INTERVIEW_SENIORITY_LIGHT_META,
  INTERVIEW_TYPE_LABELS,
} from '../../lib/interview-client';

interface LandingInterviewSpotlightProps {
  sampleQuestions: LandingInterviewSampleDto[];
}

const PHASE_LIGHT_STYLE: Record<
  InterviewPhase,
  { stepText: string; badge: string; hoverBorder: string }
> = {
  phase_1_screening: {
    stepText: 'text-blue-600',
    badge: 'bg-blue-50 text-blue-700 border-blue-200/80',
    hoverBorder: 'hover:border-blue-300',
  },
  phase_2_core: {
    stepText: 'text-indigo-600',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    hoverBorder: 'hover:border-indigo-300',
  },
  phase_3_live_coding: {
    stepText: 'text-amber-600',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80',
    hoverBorder: 'hover:border-amber-300',
  },
  phase_4_mock_senior: {
    stepText: 'text-violet-600',
    badge: 'bg-violet-50 text-violet-700 border-violet-200/80',
    hoverBorder: 'hover:border-violet-300',
  },
};

export default function LandingInterviewSpotlight({
  sampleQuestions,
}: LandingInterviewSpotlightProps) {
  const hasLiveSamples = sampleQuestions.length > 0;

  return (
    <section
      aria-label="بانک مصاحبه فنی ۴ فازی"
      className="relative bg-white py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200/80 bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
              <Briefcase className="h-3.5 w-3.5" />
              <span>بانک مصاحبه فنی و آمادگی استخدام</span>
            </div>
            <h2 className="mt-3 text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
              آمادگی دقیق برای ۴ مرحله واقعی مصاحبه‌های فنی
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              سوالات به‌جای حفظ‌کردن پاسخ‌های کلیشه‌ای، به ترتیب فرآیند واقعی استخدام چیده شده‌اند تا
              از غربالگری اولیه تا سناریوهای ارشد آماده باشی.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/interview-bank"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-3 text-xs font-bold text-white shadow-md shadow-violet-600/20 transition-all hover:-translate-y-0.5 hover:bg-violet-700"
            >
              <span>ورود به بانک مصاحبه</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              href="/interview-bank/mock"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-xs font-bold text-slate-800 shadow-sm transition-colors hover:border-violet-300 hover:bg-violet-50/40"
            >
              <Timer className="h-4 w-4 text-violet-600" />
              <span>شبیه‌ساز مصاحبه</span>
            </Link>
          </div>
        </div>

        {/* 4-Phase Hiring Pipeline Cards */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {INTERVIEW_PHASE_ORDER.map((phaseKey) => {
            const meta = INTERVIEW_PHASE_META[phaseKey];
            const style = PHASE_LIGHT_STYLE[phaseKey];
            return (
              <Link
                key={phaseKey}
                href={`/interview-bank?phase=${encodeURIComponent(phaseKey)}`}
                className={`group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg hover:shadow-slate-900/5 ${style.hoverBorder}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-xs font-black tabular-nums ${style.stepText}`}>
                      فاز {meta.step}
                    </span>
                    <span
                      dir="ltr"
                      className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold ${style.badge}`}
                    >
                      {meta.badgeLabel}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-slate-900">{meta.shortTitle}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{meta.subtitle}</p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 transition-colors group-hover:text-violet-700">
                  <span>مشاهده سوالات</span>
                  <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>

        {/* Live Public Metadata Question Preview (zero locked answers exposed) */}
        {hasLiveSamples ? (
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {sampleQuestions.map((q) => {
              const seniority = INTERVIEW_SENIORITY_LIGHT_META[q.seniority];
              const phaseMeta = INTERVIEW_PHASE_META[q.phase];
              const isFree = q.accessPolicy === 'free';
              return (
                <Link
                  key={q.id}
                  href={`/interview-bank/${q.slug}`}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-lg hover:shadow-slate-900/5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                      <span
                        dir="ltr"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700"
                      >
                        {INTERVIEW_CATEGORY_LABELS[q.category] || q.category}
                      </span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 ${
                          q.seniority === 'senior'
                            ? 'border-violet-200 bg-violet-50 text-violet-700'
                            : seniority.className
                        }`}
                      >
                        {seniority.label}
                      </span>
                      {q.isHot && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700">
                          <Flame className="h-3 w-3" />
                          پرتکرار
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 line-clamp-2 text-sm font-extrabold leading-6 text-slate-900 transition-colors group-hover:text-violet-700">
                      {q.title}
                    </h3>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px]">
                    <span className="text-slate-500">
                      {phaseMeta?.shortTitle} · {INTERVIEW_TYPE_LABELS[q.questionType]}
                    </span>
                    {isFree ? (
                      <span className="font-bold text-emerald-700">مشاهده رایگان</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                        <Lock className="h-3 w-3" />
                        پاسخ تحلیلی
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5 sm:p-6 md:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">خلاصه ۳۰ ثانیه‌ای مصاحبه</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  پاسخ موجز و استاندارد برای بیان مطمئن در جلسه فنی همراه با تله‌های رایج مصاحبه‌کننده.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Code2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">
                  سندباکس زنده دیباگ و خروجی کد
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  چالش‌های پیش‌بینی خروجی و کدنویسی زنده در محیط کاملاً ایزوله با مقایسه راه‌حل.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">
                  اتصال هوشمند به دوره‌ها و نقشه راه
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  پیشرفت در دوره‌ها به‌صورت خودکار سطح دسترسی تو به فازهای پیشرفته‌تر را باز می‌کند.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
