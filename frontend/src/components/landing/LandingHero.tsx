'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Code2,
  MessageSquareText,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  LANDING_TRUST_THRESHOLDS,
  type LandingStatsDto,
  type PublicRoadmapListItemDto,
} from '@techa/shared';
import { formatPersianInt } from '../../lib/roadmaps-placement-client';

interface LandingHeroProps {
  stats: LandingStatsDto;
  flagshipRoadmap: PublicRoadmapListItemDto | null;
}

function openGlobalSearch() {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true })
  );
}

export default function LandingHero({ stats, flagshipRoadmap }: LandingHeroProps) {
  const placementHref = flagshipRoadmap?.placementTest
    ? `/placement/${flagshipRoadmap.placementTest.slug}`
    : '/placement';
  const placementMinutes = flagshipRoadmap?.placementTest?.estimatedMinutes || 5;

  const trustItems = [
    {
      key: 'courses',
      icon: BookOpen,
      iconTone: 'bg-blue-50 text-blue-600 border-blue-100',
      label:
        stats.coursesCount >= LANDING_TRUST_THRESHOLDS.courses
          ? `${formatPersianInt(stats.coursesCount)}+ دوره تخصصی پروژه‌محور`
          : 'دوره‌های تخصصی پروژه‌محور',
      sub: 'آموزش متنی-تعاملی همراه با تمرین عملی',
    },
    {
      key: 'exercises',
      icon: Code2,
      iconTone: 'bg-indigo-50 text-indigo-600 border-indigo-100',
      label:
        stats.exercisesCount >= LANDING_TRUST_THRESHOLDS.exercises
          ? `${formatPersianInt(stats.exercisesCount)}+ تمرین با بررسی منتور`
          : 'تمرین‌های ۴ سطحی با بررسی منتور',
      sub: 'بازخورد کد واقعی و مسیر اصلاح مرحله‌ای',
    },
    {
      key: 'interviews',
      icon: Briefcase,
      iconTone: 'bg-violet-50 text-violet-600 border-violet-100',
      label:
        stats.interviewQuestionsCount >= LANDING_TRUST_THRESHOLDS.interviews
          ? `${formatPersianInt(stats.interviewQuestionsCount)}+ سوال مصاحبه ۴ فازی`
          : 'بانک مصاحبه فنی ۴ فازی',
      sub: 'از غربالگری تا شبیه‌ساز سناریوی ارشد',
    },
    {
      key: 'qa',
      icon: MessageSquareText,
      iconTone: 'bg-emerald-50 text-emerald-600 border-emerald-100',
      label:
        stats.solvedQaCount >= LANDING_TRUST_THRESHOLDS.solvedQa
          ? `${formatPersianInt(stats.solvedQaCount)}+ پرسش حل‌شده تخصصی`
          : 'انجمن پرسش و پاسخ یکپارچه',
      sub: 'پاسخ‌گویی سریع مدرس‌ها و دانشجویان',
    },
  ];

  return (
    <section
      aria-label="معرفی اکوسیستم آموزشی تکا"
      className="relative overflow-hidden bg-white text-slate-900"
    >
      {/* Ultra-subtle architectural dot-grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse 85% 75% at 50% 30%, #000 30%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 75% at 50% 30%, #000 30%, transparent 100%)',
        }}
      />
      {/* Faint pastel ambient washes (balanced emerald + indigo) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-28 h-[28rem] w-[28rem] rounded-full bg-emerald-100/60 blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-8 h-[24rem] w-[24rem] rounded-full bg-indigo-100/55 blur-[100px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14 lg:px-8 lg:pb-20 lg:pt-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Right Column (RTL Start): Sharp Editorial Headline & Dual CTAs */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-700">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
              </span>
              <span>اکوسیستم آموزش تا استخدام برنامه‌نویسی</span>
            </div>

            <h1 className="mt-5 text-balance text-3xl font-black leading-[1.25] text-slate-900 sm:text-5xl lg:text-[3.25rem]">
              کد بزن، بازخورد بگیر،{' '}
              <span className="bg-gradient-to-l from-indigo-600 to-emerald-600 bg-clip-text text-transparent">
                آماده مصاحبه شو
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-slate-600 sm:text-base">
              فراتر از دوره‌های ویدیویی: در تکا با سندباکس زنده داخل مرورگر یاد می‌گیری، تمرین‌های ۴
              سطحی را با بررسی منتور حل می‌کنی و تا قبولی در مصاحبه فنی همراه تو هستیم.
            </p>

            {/* Primary & Secondary CTAs (Balanced Brand Emerald + Crisp White) */}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={placementHref}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-700"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>شروع تعیین سطح رایگان ({formatPersianInt(placementMinutes)} دقیقه)</span>
              </Link>

              <Link
                href="/docs"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50"
              >
                <span>مشاهده دوره‌ها</span>
                <ArrowLeft className="h-4 w-4 shrink-0 text-slate-500" />
              </Link>
            </div>

            {/* Crisp White Spotlight Search Bar (triggers Ctrl + K GlobalSearchModal) */}
            <div className="mt-6">
              <button
                type="button"
                onClick={openGlobalSearch}
                className="group inline-flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 shadow-sm transition-all hover:border-emerald-300 hover:text-slate-800 hover:shadow"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Search className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">
                    جستجوی سریع بین درس‌ها، سوالات مصاحبه و پرسش و پاسخ...
                  </span>
                </span>
                <kbd
                  dir="ltr"
                  className="hidden shrink-0 items-center rounded-lg border border-slate-200 border-b-2 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 sm:inline-flex"
                >
                  Ctrl + K
                </kbd>
              </button>
            </div>
          </div>

          {/* Left Column (RTL End): Architectural Framed Astronaut Showcase + White Frosted HUD */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-[340px] sm:max-w-[440px] lg:max-w-[480px]">
              {/* Architectural Showcase Window */}
              <div className="relative aspect-[4/4.1] overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-50 via-white to-indigo-50/75 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10">
                {/* Soft inner grid & gentle golden moon halo matching /images/aster.png */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
                    backgroundSize: '36px 36px',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-10 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-amber-200/40 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-6 top-6 h-40 w-40 rounded-full bg-indigo-200/45 blur-3xl"
                />

                {/* Top minimal editorial chrome inside showcase window */}
                <div className="relative z-10 flex items-center justify-between border-b border-slate-200/70 bg-white/70 px-4 py-2.5 backdrop-blur-sm">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                  </div>
                  <span dir="ltr" className="font-mono text-[10px] font-semibold text-slate-500">
                    techa.academy / workspace
                  </span>
                </div>

                {/* Preserved Astronaut-on-the-moon Image */}
                <div className="animate-float-astronaut relative z-10 mx-auto mt-2 h-[82%] w-[86%]">
                  <Image
                    src="/images/aster.png"
                    alt="فضانورد تکا روی ماه نماد مسیر یادگیری برنامه‌نویسی"
                    fill
                    priority
                    sizes="(max-width: 640px) 280px, (max-width: 1024px) 360px, 420px"
                    className="select-none object-contain drop-shadow-[0_20px_35px_rgba(15,23,42,0.18)]"
                  />
                </div>
              </div>

              {/* Floating Frosted White HUD 1: Top-Right Live Sandbox */}
              <div className="animate-hud-float-slow absolute -right-2 top-12 z-20 hidden w-48 rounded-2xl border border-slate-200/90 bg-white/95 p-3 text-slate-800 shadow-lg backdrop-blur-md sm:block lg:-right-5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                    <Code2 className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Live Sandbox</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Live
                  </span>
                </div>
                <pre
                  dir="ltr"
                  className="mt-2 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-slate-700"
                >
                  <code>{'const role = "Frontend";\nship(role);'}</code>
                </pre>
              </div>

              {/* Floating Frosted White HUD 2: Middle-Left Mentor Review */}
              <div className="animate-hud-float-reverse absolute -left-2 top-1/2 z-20 hidden -translate-y-1/2 items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-slate-800 shadow-lg backdrop-blur-md sm:flex lg:-left-6">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-900">کدریویو استاد</p>
                  <p className="text-[10px] font-medium text-emerald-700">تایید نهایی نسخه ۲</p>
                </div>
              </div>

              {/* Floating Frosted White HUD 3: Bottom-Right Interview Readiness */}
              <div className="animate-hud-float-slow absolute -right-1 bottom-6 z-20 hidden w-48 rounded-2xl border border-slate-200/90 bg-white/95 p-3 text-slate-800 shadow-lg backdrop-blur-md md:block lg:-right-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700">آمادگی مصاحبه</span>
                  <span className="text-xs font-black text-violet-600 tabular-nums">۹۲٪</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-[92%] rounded-full bg-violet-600" />
                </div>
                <p className="mt-1.5 text-[10px] text-slate-500">سطح Job-Ready · فاز ۴</p>
              </div>
            </div>

            {/* Simplified Mobile Capability Pills */}
            <div className="mt-4 grid grid-cols-3 gap-2 sm:hidden">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                <p className="text-[10px] font-bold text-indigo-600">Sandbox</p>
                <p className="mt-0.5 text-[10px] text-slate-500">اجرای زنده</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                <p className="text-[10px] font-bold text-emerald-600">کدریویو</p>
                <p className="mt-0.5 text-[10px] text-slate-500">تایید استاد</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                <p className="text-[10px] font-bold text-violet-600">مصاحبه</p>
                <p className="mt-0.5 text-[10px] text-slate-500">۴ فاز واقعی</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Smart Threshold Trust Strip */}
        <div className="mt-12 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-3 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4 lg:p-4">
          {trustItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white hover:shadow-sm"
              >
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${item.iconTone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 tabular-nums sm:text-[13px]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-5 text-slate-500">{item.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
