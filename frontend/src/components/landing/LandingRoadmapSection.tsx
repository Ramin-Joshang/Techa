'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Gift,
  Layers,
  Lock,
  PlayCircle,
  Route,
  Sparkles,
  Target,
} from 'lucide-react';
import type { PublicRoadmapListItemDto, RoadmapNodePreviewDto } from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  ROADMAP_NODE_STATUS_META,
  formatPersianInt,
} from '../../lib/roadmaps-placement-client';

interface LandingRoadmapSectionProps {
  flagshipRoadmap: PublicRoadmapListItemDto | null;
}

const PLACEMENT_BENEFITS = [
  {
    key: 'diagnose',
    icon: Target,
    iconTone: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    title: 'تشخیص نقاط ضعف در ۵ دقیقه',
    description: 'سوالات هوشمند سطح واقعی تو را می‌سنجند تا دوباره مباحث تکراری را نگذرانی.',
  },
  {
    key: 'roadmap',
    icon: Route,
    iconTone: 'bg-blue-50 text-blue-600 border-blue-100',
    title: 'نقشه راه شخصی‌سازی‌شده از صفر تا بازار کار',
    description: 'فازها، مهارت‌ها و دوره‌های پیشنهادی دقیقاً متناسب با هدف شغلی تو چیده می‌شوند.',
  },
  {
    key: 'coupon',
    icon: Gift,
    iconTone: 'bg-amber-50 text-amber-600 border-amber-100',
    title: 'کد تخفیف اختصاصی شروع دوره',
    description: 'بلافاصله پس از پایان تعیین سطح، کد تخفیف خوش‌آمدگویی برای شروع سریع فعال می‌شود.',
  },
];

function NodeDotIcon({ node }: { node: RoadmapNodePreviewDto }) {
  if (node.userStatus === 'mastered') {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
  }
  if (node.userStatus === 'recommended_start') {
    return <Target className="h-4 w-4 text-white shrink-0" />;
  }
  if (node.userStatus === 'in_progress') {
    return <PlayCircle className="h-4 w-4 text-indigo-600 shrink-0" />;
  }
  if (node.userStatus === 'coming_soon' || node.statusType === 'coming_soon') {
    return <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />;
  }
  return <Layers className="h-3.5 w-3.5 text-indigo-500 shrink-0" />;
}

export default function LandingRoadmapSection({ flagshipRoadmap }: LandingRoadmapSectionProps) {
  const phases = useMemo(
    () =>
      [...(flagshipRoadmap?.phasesPreview || [])]
        .sort((a, b) => a.order - b.order)
        .map((phase) => ({
          ...phase,
          nodes: [...(phase.nodes || [])].sort((a, b) => a.order - b.order),
        })),
    [flagshipRoadmap?.phasesPreview]
  );

  const defaultPhaseId = useMemo(() => {
    const recommendedPhase = phases.find((p) =>
      p.nodes.some((n) => n.userStatus === 'recommended_start' || n.userStatus === 'in_progress')
    );
    return recommendedPhase?.phaseId || phases[0]?.phaseId || '';
  }, [phases]);

  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(defaultPhaseId);
  const activePhase = phases.find((p) => p.phaseId === selectedPhaseId) || phases[0] || null;

  const placementHref = flagshipRoadmap?.placementTest
    ? `/placement/${flagshipRoadmap.placementTest.slug}`
    : '/placement';
  const roadmapHref = flagshipRoadmap ? `/roadmaps/${flagshipRoadmap.slug}` : '/roadmaps';
  const levelMeta = flagshipRoadmap
    ? PLACEMENT_LEVEL_META[flagshipRoadmap.level] || PLACEMENT_LEVEL_META.all
    : PLACEMENT_LEVEL_META.all;

  const totalPreviewHours = phases.reduce(
    (sum, phase) => sum + phase.nodes.reduce((s, n) => s + (n.estimatedHours || 0), 0),
    0
  );
  const displayHours =
    flagshipRoadmap && flagshipRoadmap.estimatedTotalHours > 0
      ? flagshipRoadmap.estimatedTotalHours
      : totalPreviewHours;

  return (
    <section
      aria-label="نقشه راه و آزمون تعیین سطح تکا"
      className="relative border-y border-slate-200/70 bg-slate-50/90 py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {flagshipRoadmap ? (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Right Column (RTL Start): Indigo/Blue Identity & Dual CTAs */}
            <div className="flex flex-col justify-between gap-7 lg:col-span-5">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                  <Compass className="h-3.5 w-3.5" />
                  <span>نقشه راه شاخص تکا</span>
                  <span className="text-indigo-300" aria-hidden="true">·</span>
                  <span>{levelMeta.shortLabel}</span>
                </div>

                <h2 className="mt-4 text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
                  {flagshipRoadmap.title}
                </h2>

                <p className="mt-3.5 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  {flagshipRoadmap.subtitle ||
                    flagshipRoadmap.description ||
                    'از مفاهیم پایه تا مهارت‌های حرفه‌ای بازار کار، با مسیر گام‌به‌گام و همگام با پیشرفت واقعی شما.'}
                </p>

                {flagshipRoadmap.targetOutcome && (
                  <p className="mt-3 text-xs font-semibold leading-6 text-indigo-700 sm:text-[13px]">
                    خروجی مسیر: {flagshipRoadmap.targetOutcome}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-medium text-slate-500 tabular-nums">
                  <span>{formatPersianInt(flagshipRoadmap.phasesCount)} فاز آموزشی</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span>{formatPersianInt(flagshipRoadmap.coursesCount)} دوره تخصصی</span>
                  {displayHours > 0 && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-blue-600" />
                        حدود {formatPersianInt(displayHours)} ساعت
                      </span>
                    </>
                  )}
                </div>

                {flagshipRoadmap.userSummary && (
                  <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">پیشرفت شخصی شما</span>
                      <span className="font-black text-indigo-600 tabular-nums">
                        {formatPersianInt(flagshipRoadmap.userSummary.overallProgressPercent)}٪
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, flagshipRoadmap.userSummary.overallProgressPercent))}%`,
                        }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                      <span>
                        {formatPersianInt(flagshipRoadmap.userSummary.masteredNodesCount)} مسلط
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span>
                        {formatPersianInt(flagshipRoadmap.userSummary.inProgressNodesCount)} در حال
                        یادگیری
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Link
                  href={placementHref}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-700"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>
                    {flagshipRoadmap.placementTest
                      ? `تعیین سطح رایگان (${formatPersianInt(flagshipRoadmap.placementTest.estimatedMinutes)} دقیقه)`
                      : 'شروع آزمون تعیین سطح'}
                  </span>
                </Link>

                <Link
                  href={roadmapHref}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition-colors hover:border-indigo-300 hover:bg-slate-50"
                >
                  <span>مشاهده نقشه تعاملی</span>
                  <ArrowLeft className="h-4 w-4 shrink-0 text-slate-500" />
                </Link>
              </div>
            </div>

            {/* Left Column (RTL End): Crisp White Interactive Mini-Pathway Card */}
            <div className="min-w-0 lg:col-span-7">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-md shadow-slate-900/5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                  <span className="text-xs font-extrabold text-slate-900">
                    پیش‌نمایش زنده فازهای مسیر
                  </span>
                  <span className="text-[11px] text-slate-500">
                    برای مشاهده جزئیات هر مهارت کلیک کنید
                  </span>
                </div>

                {phases.length > 0 ? (
                  <>
                    {/* Phase Tabs */}
                    <div
                      role="tablist"
                      aria-label="فازهای نقشه راه"
                      className="mt-4 flex items-center gap-2 overflow-x-auto pb-1.5"
                    >
                      {phases.map((phase, idx) => {
                        const isActive = activePhase?.phaseId === phase.phaseId;
                        const masteredCount = phase.nodes.filter(
                          (n) => n.userStatus === 'mastered'
                        ).length;
                        return (
                          <button
                            key={phase.phaseId}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setSelectedPhaseId(phase.phaseId)}
                            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                              isActive
                                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700'
                            }`}
                          >
                            <span className="tabular-nums">فاز {formatPersianInt(idx + 1)}</span>
                            <span className={isActive ? 'text-indigo-200' : 'text-slate-300'}>
                              ·
                            </span>
                            <span className="max-w-[140px] truncate">{phase.title}</span>
                            {masteredCount > 0 && (
                              <span
                                className={`text-[10px] font-black tabular-nums ${
                                  isActive ? 'text-white' : 'text-emerald-600'
                                }`}
                              >
                                {formatPersianInt(masteredCount)}/{formatPersianInt(phase.nodes.length)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Vertical Pathway Nodes with Indigo-200 Connector */}
                    {activePhase && (
                      <div className="mt-4">
                        {activePhase.description && (
                          <p className="mb-4 text-xs leading-relaxed text-slate-600">
                            {activePhase.description}
                          </p>
                        )}

                        <div className="relative space-y-2.5 pr-7">
                          {/* Vertical indigo-200 connector line */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute bottom-4 right-[11px] top-4 w-0.5 bg-indigo-200"
                          />

                          {activePhase.nodes.map((node) => {
                            const statusMeta =
                              ROADMAP_NODE_STATUS_META[node.userStatus] ||
                              ROADMAP_NODE_STATUS_META.upcoming;
                            const isRecommended = node.userStatus === 'recommended_start';
                            const isMastered = node.userStatus === 'mastered';
                            const isComingSoon =
                              node.statusType === 'coming_soon' || node.userStatus === 'coming_soon';
                            const nodeHref = `${roadmapHref}?node=${encodeURIComponent(node.nodeId)}`;

                            return (
                              <div key={node.nodeId} className="relative">
                                {/* Timeline node marker dot */}
                                <span
                                  aria-hidden="true"
                                  className={`absolute -right-[26px] top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 ${
                                    isMastered
                                      ? 'border-emerald-500 bg-emerald-50'
                                      : isRecommended
                                        ? 'border-indigo-600 bg-indigo-600 shadow-sm'
                                        : 'border-indigo-200 bg-white'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      isMastered
                                        ? 'bg-emerald-600'
                                        : isRecommended
                                          ? 'bg-white'
                                          : 'bg-indigo-400'
                                    }`}
                                  />
                                </span>

                                <Link
                                  href={nodeHref}
                                  className={`group flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-all ${
                                    isRecommended
                                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                                      : isMastered
                                        ? 'border-emerald-200 bg-emerald-50/40 text-slate-900 hover:border-emerald-300 hover:bg-emerald-50/70'
                                        : isComingSoon
                                          ? 'border-dashed border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-slate-50'
                                          : 'border-slate-200/90 bg-white text-slate-900 hover:border-indigo-300 hover:shadow-sm'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <NodeDotIcon node={node} />
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold sm:text-[13px]">
                                        {node.title}
                                      </p>
                                      <div
                                        className={`mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] ${
                                          isRecommended ? 'text-indigo-100' : 'text-slate-500'
                                        }`}
                                      >
                                        <span>{statusMeta.shortLabel}</span>
                                        {node.estimatedHours > 0 && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="tabular-nums">
                                              {formatPersianInt(node.estimatedHours)} ساعت
                                            </span>
                                          </>
                                        )}
                                        {node.isOptional && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span>اختیاری</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <ArrowLeft
                                    className={`h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5 ${
                                      isRecommended
                                        ? 'text-white'
                                        : 'text-slate-400 group-hover:text-indigo-600'
                                    }`}
                                  />
                                </Link>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="py-10 text-center text-xs text-slate-500">
                    فازهای این مسیر به‌زودی تکمیل و نمایش داده می‌شوند.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
            <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                  <Compass className="h-3.5 w-3.5" />
                  <span>مسیر هوشمند یادگیری</span>
                </div>
                <h2 className="mt-3 text-2xl font-black text-slate-900 sm:text-3xl">
                  از کجا شروع کنم؟ با تعیین سطح رایگان تکا دقیقاً می‌فهمی
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  حتی بدون پیش‌زمینه، آزمون کوتاه تعیین سطح بهترین نقطه شروع و اولویت یادگیری را برایت
                  مشخص می‌کند.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/placement"
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm shadow-emerald-600/20 transition-colors hover:bg-emerald-700"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>شروع تعیین سطح</span>
                </Link>
                <Link
                  href="/roadmaps"
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50"
                >
                  <span>مشاهده نقشه‌های راه</span>
                  <ArrowLeft className="h-4 w-4 text-slate-500" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* 3 Synchronized Placement & Roadmap Benefits */}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLACEMENT_BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div
                key={benefit.key}
                className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] transition-all hover:border-indigo-200 hover:shadow-md"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${benefit.iconTone}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900">{benefit.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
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
