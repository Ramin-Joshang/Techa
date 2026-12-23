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
  Terminal,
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
      label:
        stats.coursesCount >= LANDING_TRUST_THRESHOLDS.courses
          ? `${formatPersianInt(stats.coursesCount)}+ دوره تخصصی پروژه‌محور`
          : 'دوره‌های تخصصی پروژه‌محور',
      sub: 'آموزش متنی-تعاملی همراه با تمرین عملی',
    },
    {
      key: 'exercises',
      icon: Code2,
      label:
        stats.exercisesCount >= LANDING_TRUST_THRESHOLDS.exercises
          ? `${formatPersianInt(stats.exercisesCount)}+ تمرین با بررسی منتور`
          : 'تمرین‌های ۴ سطحی با بررسی منتور',
      sub: 'بازخورد کد واقعی و مسیر اصلاح مرحله‌ای',
    },
    {
      key: 'interviews',
      icon: Briefcase,
      label:
        stats.interviewQuestionsCount >= LANDING_TRUST_THRESHOLDS.interviews
          ? `${formatPersianInt(stats.interviewQuestionsCount)}+ سوال مصاحبه ۴ فازی`
          : 'بانک مصاحبه فنی ۴ فازی',
      sub: 'از غربالگری تا شبیه‌ساز سناریوی ارشد',
    },
    {
      key: 'qa',
      icon: MessageSquareText,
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
      className="relative overflow-hidden bg-gradient-to-b from-[#03140d] via-[#042115] to-[#042A1B] text-white"
    >
      {/* Subtle architectural cyber grid & radial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(122,227,106,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(122,227,106,0.16) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 35%, #000 35%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 80% 70% at 50% 35%, #000 35%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-1/4 h-[26rem] w-[26rem] rounded-full bg-[#7AE36A]/10 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-16 -left-24 h-[28rem] w-[28rem] rounded-full bg-emerald-400/12 blur-[120px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-12 sm:px-6 sm:pb-16 sm:pt-16 lg:px-8 lg:pb-20 lg:pt-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          {/* Right Column (RTL Start): Value Proposition & High-Converting CTAs */}
          <div className="lg:col-span-6 xl:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#7AE36A]/30 bg-[#7AE36A]/10 px-3.5 py-1.5 text-xs font-bold text-[#9cf08e] backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#7AE36A]" />
              <span>اکوسیستم آموزش تا استخدام برنامه‌نویسی</span>
            </div>

            <h1 className="mt-6 text-balance text-4xl font-black leading-[1.2] tracking-tight text-white sm:text-5xl lg:text-[3.35rem]">
              کد بزن، بازخورد بگیر،{' '}
              <span className="bg-gradient-to-l from-[#7AE36A] via-[#9cf08e] to-emerald-300 bg-clip-text text-transparent">
                آماده مصاحبه شو
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-[15px] leading-8 text-emerald-50/80 sm:text-base">
              فراتر از دوره‌های ویدیویی: در تکا با محیط کدنویسی زنده یاد می‌گیری، تمرین‌های ۴ سطحی را با
              بررسی منتور حل می‌کنی و تا قبولی در مصاحبه فنی همراه تو هستیم.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={placementHref}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#7AE36A] px-6 py-3.5 text-sm font-black text-[#042A1B] shadow-[0_12px_32px_rgba(122,227,106,0.22)] transition-all hover:-translate-y-0.5 hover:bg-[#8bef7c]"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>تعیین سطح رایگان ({formatPersianInt(placementMinutes)} دقیقه)</span>
              </Link>

              <Link
                href="/docs"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] px-6 py-3.5 text-sm font-bold text-white backdrop-blur-md transition-colors hover:border-[#7AE36A]/50 hover:bg-white/[0.12]"
              >
                <span>مشاهده دوره‌ها</span>
                <ArrowLeft className="h-4 w-4 shrink-0" />
              </Link>
            </div>

            {/* Interactive Quick Search Hint (opens GlobalSearchModal) */}
            <div className="mt-6">
              <button
                type="button"
                onClick={openGlobalSearch}
                className="group inline-flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/25 px-4 py-2.5 text-xs text-emerald-100/70 backdrop-blur-md transition-colors hover:border-[#7AE36A]/40 hover:text-white"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[#7AE36A]" />
                  <span className="truncate">جستجوی سریع بین درس‌ها، سوالات مصاحبه و پرسش و پاسخ...</span>
                </span>
                <span
                  dir="ltr"
                  className="hidden shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-100/80 sm:inline-flex"
                >
                  Ctrl + K
                </span>
              </button>
            </div>
          </div>

          {/* Left Column (RTL End): Preserved Astronaut Asset + Tasteful Floating Glass HUD */}
          <div className="relative lg:col-span-6 xl:col-span-6">
            <div className="relative mx-auto flex aspect-square max-w-[340px] items-center justify-center sm:max-w-[440px] lg:max-w-[500px]">
              {/* Orbital glow rings behind astronaut */}
              <div
                aria-hidden="true"
                className="absolute inset-8 rounded-full border border-[#7AE36A]/15 bg-gradient-to-tr from-[#7AE36A]/8 via-transparent to-emerald-300/10 blur-[1px]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-16 rounded-full bg-[#7AE36A]/14 blur-3xl"
              />

              {/* Preserved Astronaut-on-the-moon Image */}
              <div className="animate-float-astronaut relative z-10 h-[82%] w-[82%]">
                <Image
                  src="/images/aster.png"
                  alt="فضانورد تکا روی ماه نماد مسیر یادگیری برنامه‌نویسی"
                  fill
                  priority
                  sizes="(max-width: 640px) 280px, (max-width: 1024px) 360px, 420px"
                  className="select-none object-contain drop-shadow-[0_28px_60px_rgba(0,0,0,0.68)]"
                />
              </div>

              {/* Floating Glass HUD 1: Live Sandbox */}
              <div className="animate-hud-float-slow absolute -right-1 top-6 z-20 hidden w-48 rounded-2xl border border-white/15 bg-[#041f15]/82 p-3 shadow-2xl backdrop-blur-xl sm:block lg:-right-4">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-100/90">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#7AE36A] opacity-60" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#7AE36A]" />
                    </span>
                    Sandbox زنده
                  </span>
                  <Terminal className="h-3.5 w-3.5 text-[#7AE36A]" />
                </div>
                <pre
                  dir="ltr"
                  className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-black/45 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-emerald-200/90"
                >
                  <code>{'const skill = "React";\nbuild(skill);'}</code>
                </pre>
              </div>

              {/* Floating Glass HUD 2: Mentor Code Review */}
              <div className="animate-hud-float-reverse absolute -left-1 bottom-20 z-20 hidden w-52 rounded-2xl border border-[#7AE36A]/25 bg-[#041f15]/85 p-3 shadow-2xl backdrop-blur-xl sm:block lg:-left-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#7AE36A]/15 text-[#7AE36A]">
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-white">بازبینی کد منتور</p>
                    <p className="mt-0.5 text-[10px] leading-4 text-emerald-100/75">
                      نسخه ۲ · تایید استاد و آماده مرحله بعد
                    </p>
                  </div>
                </div>
              </div>

              {/* Floating Glass HUD 3: Interview Readiness */}
              <div className="animate-hud-float-slow absolute bottom-3 right-6 z-20 hidden w-48 rounded-2xl border border-white/15 bg-[#041f15]/85 p-3 shadow-2xl backdrop-blur-xl md:block">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-emerald-100/80">آمادگی مصاحبه</span>
                  <span className="text-xs font-black text-[#7AE36A] tabular-nums">۹۲٪</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-[92%] rounded-full bg-gradient-to-l from-[#7AE36A] to-emerald-300" />
                </div>
                <p className="mt-1.5 text-[10px] text-emerald-100/60">سطح Job-Ready · فاز ۴</p>
              </div>
            </div>

            {/* Compact mobile capability summary strip */}
            <div className="mt-2 grid grid-cols-3 gap-2 sm:hidden">
              <div className="rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-2 text-center backdrop-blur-md">
                <p className="text-[10px] font-bold text-[#7AE36A]">Sandbox</p>
                <p className="mt-0.5 text-[10px] text-emerald-100/70">اجرای زنده</p>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-2 text-center backdrop-blur-md">
                <p className="text-[10px] font-bold text-[#7AE36A]">منتور</p>
                <p className="mt-0.5 text-[10px] text-emerald-100/70">بازبینی کد</p>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-2 text-center backdrop-blur-md">
                <p className="text-[10px] font-bold text-[#7AE36A]">مصاحبه</p>
                <p className="mt-0.5 text-[10px] text-emerald-100/70">۴ فاز واقعی</p>
              </div>
            </div>
          </div>
        </div>

        {/* Smart Threshold Trust & Capability Strip */}
        <div className="mt-12 grid grid-cols-1 gap-3 border-t border-white/10 pt-8 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
          {trustItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="flex items-start gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3.5 backdrop-blur-sm transition-colors hover:border-[#7AE36A]/25 hover:bg-white/[0.05]"
              >
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7AE36A]/20 bg-[#7AE36A]/10 text-[#7AE36A]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white tabular-nums sm:text-[13px]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-emerald-100/65">{item.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
