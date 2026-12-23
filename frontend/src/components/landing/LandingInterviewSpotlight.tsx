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
import type { LandingInterviewSampleDto } from '@techa/shared';
import {
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_PHASE_ORDER,
  INTERVIEW_SENIORITY_META,
  INTERVIEW_TYPE_LABELS,
} from '../../lib/interview-client';

interface LandingInterviewSpotlightProps {
  sampleQuestions: LandingInterviewSampleDto[];
}

export default function LandingInterviewSpotlight({
  sampleQuestions,
}: LandingInterviewSpotlightProps) {
  const hasLiveSamples = sampleQuestions.length > 0;

  return (
    <section
      aria-label="بانک مصاحبه فنی ۴ فازی"
      className="relative overflow-hidden bg-[#041f15] py-16 text-white sm:py-20 lg:py-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 top-1/3 h-80 w-80 rounded-full bg-fuchsia-500/8 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-8 h-80 w-80 rounded-full bg-[#7AE36A]/10 blur-[120px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
              <Briefcase className="h-4 w-4" />
              <span>بانک مصاحبه فنی و آمادگی استخدام</span>
            </div>
            <h2 className="mt-2.5 text-balance text-2xl font-black leading-tight text-white sm:text-4xl">
              آمادگی دقیق برای ۴ مرحله واقعی مصاحبه‌های فنی
            </h2>
            <p className="mt-3 text-sm leading-7 text-emerald-50/75 sm:text-[15px]">
              سوالات به‌جای حفظ‌کردن پاسخ‌های کلیشه‌ای، به ترتیب فرآیند واقعی استخدام چیده شده‌اند تا
              از غربالگری اولیه تا سناریوهای ارشد آماده باشی.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/interview-bank"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#7AE36A] px-5 py-3 text-xs font-black text-[#042A1B] transition-colors hover:bg-[#8bef7c]"
            >
              <span>ورود به بانک مصاحبه</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              href="/interview-bank/mock"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3 text-xs font-bold text-white transition-colors hover:border-[#7AE36A]/50 hover:bg-white/[0.12]"
            >
              <Timer className="h-4 w-4 text-[#7AE36A]" />
              <span>شبیه‌ساز مصاحبه</span>
            </Link>
          </div>
        </div>

        {/* 4-Phase Hiring Pipeline Strip */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {INTERVIEW_PHASE_ORDER.map((phaseKey) => {
            const meta = INTERVIEW_PHASE_META[phaseKey];
            return (
              <Link
                key={phaseKey}
                href={`/interview-bank?phase=${encodeURIComponent(phaseKey)}`}
                className={`group flex flex-col justify-between rounded-2xl border border-white/10 bg-black/25 p-5 backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/[0.06] ${meta.borderActiveClass.replace('border-', 'hover:border-')}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-xs font-black ${meta.accentClass} tabular-nums`}>
                      فاز {meta.step}
                    </span>
                    <span
                      dir="ltr"
                      className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-100/80"
                    >
                      {meta.badgeLabel}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-black text-white">{meta.shortTitle}</h3>
                  <p className="mt-1.5 text-xs leading-6 text-emerald-100/70">{meta.subtitle}</p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-200/80 transition-colors group-hover:text-[#7AE36A]">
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
              const seniority = INTERVIEW_SENIORITY_META[q.seniority];
              const phaseMeta = INTERVIEW_PHASE_META[q.phase];
              const isFree = q.accessPolicy === 'free';
              return (
                <Link
                  key={q.id}
                  href={`/interview-bank/${q.slug}`}
                  className="group flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.04] p-5 backdrop-blur-md transition-all hover:border-[#7AE36A]/45 hover:bg-white/[0.07]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                      <span
                        dir="ltr"
                        className="rounded-lg border border-white/12 bg-black/30 px-2 py-0.5 font-mono text-emerald-200"
                      >
                        {INTERVIEW_CATEGORY_LABELS[q.category] || q.category}
                      </span>
                      <span className={`rounded-lg border px-2 py-0.5 ${seniority.className}`}>
                        {seniority.label}
                      </span>
                      {q.isHot && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                          <Flame className="h-3 w-3" />
                          پرتکرار
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 line-clamp-2 text-sm font-extrabold leading-6 text-white transition-colors group-hover:text-[#9cf08e]">
                      {q.title}
                    </h3>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/8 pt-3 text-[11px]">
                    <span className="text-emerald-100/65">
                      {phaseMeta?.shortTitle} · {INTERVIEW_TYPE_LABELS[q.questionType]}
                    </span>
                    {isFree ? (
                      <span className="font-bold text-[#7AE36A]">مشاهده رایگان</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-100/70">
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
          <div className="mt-8 grid grid-cols-1 gap-4 rounded-3xl border border-white/10 bg-black/25 p-5 sm:p-6 md:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7AE36A]/12 text-[#7AE36A]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-white">خلاصه ۳۰ ثانیه‌ای مصاحبه</h3>
                <p className="mt-1 text-[11px] leading-5 text-emerald-100/65">
                  پاسخ موجز و استاندارد برای بیان مطمئن در جلسه فنی همراه با تله‌های رایج مصاحبه‌کننده.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300">
                <Code2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-white">سندباکس زنده دیباگ و خروجی کد</h3>
                <p className="mt-1 text-[11px] leading-5 text-emerald-100/65">
                  چالش‌های پیش‌بینی خروجی و کدنویسی زنده در محیط کاملاً ایزوله با مقایسه راه‌حل.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-400/12 text-fuchsia-300">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-white">اتصال هوشمند به دوره‌ها و نقشه راه</h3>
                <p className="mt-1 text-[11px] leading-5 text-emerald-100/65">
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
