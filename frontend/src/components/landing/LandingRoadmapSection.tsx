'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Compass, Gift, Route, Sparkles, Target } from 'lucide-react';
import type { PublicRoadmapListItemDto } from '@techa/shared';
import FlagshipRoadmapShowcase from '../roadmap/FlagshipRoadmapShowcase';

interface LandingRoadmapSectionProps {
  flagshipRoadmap: PublicRoadmapListItemDto | null;
}

const PLACEMENT_BENEFITS = [
  {
    key: 'diagnose',
    icon: Target,
    title: 'تشخیص نقاط ضعف در ۵ دقیقه',
    description: 'سوالات هوشمند سطح واقعی تو را می‌سنجند تا دوباره مباحث تکراری را نگذرانی.',
  },
  {
    key: 'roadmap',
    icon: Route,
    title: 'نقشه راه شخصی‌سازی‌شده از صفر تا بازار کار',
    description: 'فازها، مهارت‌ها و دوره‌های پیشنهادی دقیقاً متناسب با هدف شغلی تو چیده می‌شوند.',
  },
  {
    key: 'coupon',
    icon: Gift,
    title: 'کد تخفیف اختصاصی شروع دوره',
    description: 'بلافاصله پس از پایان تعیین سطح، کد تخفیف خوش‌آمدگویی برای شروع سریع فعال می‌شود.',
  },
];

export default function LandingRoadmapSection({ flagshipRoadmap }: LandingRoadmapSectionProps) {
  return (
    <section
      aria-label="نقشه راه و آزمون تعیین سطح تکا"
      className="relative bg-[#031F14] text-white"
    >
      {flagshipRoadmap ? (
        <FlagshipRoadmapShowcase roadmap={flagshipRoadmap} variant="homepage" />
      ) : (
        <div className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-[#7AE36A]/20 bg-gradient-to-br from-[#042A1B] via-[#062E1F] to-[#081A14] p-7 sm:p-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#7AE36A]/10 blur-3xl"
            />
            <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
                  <Compass className="h-4 w-4" />
                  <span>مسیر هوشمند یادگیری</span>
                </div>
                <h2 className="mt-3 text-2xl font-black text-white sm:text-3xl">
                  از کجا شروع کنم؟ با تعیین سطح رایگان تکا دقیقاً می‌فهمی
                </h2>
                <p className="mt-3 text-sm leading-7 text-emerald-50/75">
                  حتی بدون پیش‌زمینه، آزمون کوتاه تعیین سطح بهترین نقطه شروع و اولویت یادگیری را برایت
                  مشخص می‌کند.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/placement"
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#7AE36A] px-5 py-3 text-sm font-black text-[#042A1B] transition-colors hover:bg-[#8bef7c]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>شروع تعیین سطح</span>
                </Link>
                <Link
                  href="/roadmaps"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-bold text-white transition-colors hover:border-[#7AE36A]/50 hover:bg-white/[0.12]"
                >
                  <span>مشاهده نقشه‌های راه</span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3 Synchronized Placement & Roadmap Benefits */}
      <div
        className={`relative z-10 mx-auto max-w-7xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8 ${
          flagshipRoadmap ? '-mt-8 sm:-mt-12' : 'mt-6'
        }`}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLACEMENT_BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div
                key={benefit.key}
                className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.035] p-5 backdrop-blur-sm transition-colors hover:border-[#7AE36A]/30"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7AE36A]/25 bg-[#7AE36A]/10 text-[#7AE36A]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-white">{benefit.title}</h3>
                  <p className="mt-1.5 text-xs leading-6 text-emerald-100/70">
                    {benefit.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
