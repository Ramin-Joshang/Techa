'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  Lock,
  PlayCircle,
  Server,
  ShieldCheck,
  Sparkles,
  Target,
  Workflow,
} from 'lucide-react';
import type { PublicRoadmapListItemDto, RoadmapNodePreviewDto } from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  ROADMAP_NODE_STATUS_META,
  formatPersianInt,
} from '../../lib/roadmaps-placement-client';

const FUTURE_TRACKS = [
  {
    key: 'backend-node',
    title: 'توسعه بک‌اند با Node.js و MongoDB',
    subtitle: 'REST API، امنیت، احراز هویت و مقیاس‌پذیری سرویس‌ها',
    icon: Server,
  },
  {
    key: 'react-next-pro',
    title: 'تخصصی React & Next.js',
    subtitle: 'معماری App Router، رندرینگ ترکیبی و بهینه‌سازی عملکرد',
    icon: Workflow,
  },
  {
    key: 'devops-deploy',
    title: 'مهندسی استقرار و DevOps',
    subtitle: 'Docker، CI/CD، مانیتورینگ و استقرار محصولات واقعی',
    icon: ShieldCheck,
  },
];

function NodeStatusIcon({ node }: { node: RoadmapNodePreviewDto }) {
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
    return <Lock className="h-4 w-4 text-slate-400 shrink-0" />;
  }
  return <Layers className="h-4 w-4 text-slate-400 shrink-0" />;
}

export default function FlagshipRoadmapShowcase({
  roadmap,
  variant = 'page',
  showFutureTracks = false,
}: {
  roadmap: PublicRoadmapListItemDto;
  variant?: 'page' | 'homepage';
  showFutureTracks?: boolean;
}) {
  const phases = useMemo(
    () =>
      [...(roadmap.phasesPreview || [])]
        .sort((a, b) => a.order - b.order)
        .map((phase) => ({
          ...phase,
          nodes: [...(phase.nodes || [])].sort((a, b) => a.order - b.order),
        })),
    [roadmap.phasesPreview]
  );

  const defaultPhaseId = useMemo(() => {
    const recommendedPhase = phases.find((p) =>
      p.nodes.some((n) => n.userStatus === 'recommended_start' || n.userStatus === 'in_progress')
    );
    return recommendedPhase?.phaseId || phases[0]?.phaseId || '';
  }, [phases]);

  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(defaultPhaseId);
  const activePhase =
    phases.find((p) => p.phaseId === selectedPhaseId) || phases[0] || null;

  const isHomepage = variant === 'homepage';
  const placementHref = roadmap.placementTest
    ? `/placement/${roadmap.placementTest.slug}`
    : '/placement';
  const roadmapHref = `/roadmaps/${roadmap.slug}`;
  const levelMeta = PLACEMENT_LEVEL_META[roadmap.level] || PLACEMENT_LEVEL_META.all;

  const totalPreviewHours = phases.reduce(
    (sum, phase) => sum + phase.nodes.reduce((s, n) => s + (n.estimatedHours || 0), 0),
    0
  );
  const displayHours =
    roadmap.estimatedTotalHours > 0 ? roadmap.estimatedTotalHours : totalPreviewHours;

  return (
    <section
      aria-label={`مسیر یادگیری ${roadmap.title}`}
      className={isHomepage ? 'py-16 sm:py-20 bg-slate-50/80 border-y border-slate-200/70' : ''}
    >
      <div className={isHomepage ? 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8' : ''}>
        <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.08)]">
          {/* Subtle atmospheric light radial accents */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full bg-indigo-100/50 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-emerald-100/45 blur-3xl"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 p-6 sm:p-8 lg:p-11 items-start">
            {/* Start Column: Identity, Metrics, Personal Summary & Dual CTAs */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-7">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600">
                  <Compass className="h-4 w-4" />
                  <span>{isHomepage ? 'نقشه راه شاخص تکا' : 'مسیر تخصصی فعال'}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">{levelMeta.shortLabel}</span>
                </div>

                <h2
                  className={`mt-3 font-black tracking-tight text-slate-900 leading-tight ${
                    isHomepage ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-[2.6rem]'
                  }`}
                >
                  {roadmap.title}
                </h2>

                <p className="mt-3.5 text-sm sm:text-[15px] leading-7 text-slate-600 max-w-xl">
                  {roadmap.subtitle ||
                    roadmap.description ||
                    'از مفاهیم پایه تا مهارت‌های حرفه‌ای بازار کار، با مسیر گام‌به‌گام و همگام با پیشرفت واقعی شما.'}
                </p>

                {roadmap.targetOutcome && (
                  <p className="mt-3 text-xs sm:text-[13px] text-emerald-700 font-semibold leading-6">
                    خروجی مسیر: {roadmap.targetOutcome}
                  </p>
                )}

                {/* Unboxed inline metadata row with middot separators */}
                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500 tabular-nums">
                  <span>{formatPersianInt(roadmap.phasesCount)} فاز آموزشی</span>
                  <span className="text-slate-300">·</span>
                  <span>{formatPersianInt(roadmap.coursesCount)} دوره تخصصی</span>
                  <span className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    حدود {formatPersianInt(displayHours)} ساعت
                  </span>
                </div>

                {/* Personalized progress strip when authenticated user has synced progress */}
                {roadmap.userSummary && (
                  <div className="mt-6 rounded-2xl border border-slate-200/90 bg-slate-50/90 p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">پیشرفت شخصی شما در این مسیر</span>
                      <span className="font-black text-emerald-700 tabular-nums">
                        {formatPersianInt(roadmap.userSummary.overallProgressPercent)}٪
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, roadmap.userSummary.overallProgressPercent))}%`,
                        }}
                      />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-600">
                      <span>
                        {formatPersianInt(roadmap.userSummary.masteredNodesCount)} مهارت مسلط
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        {formatPersianInt(roadmap.userSummary.inProgressNodesCount)} در حال یادگیری
                      </span>
                      {roadmap.userSummary.recommendedNodeTitle && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-indigo-700 font-semibold">
                            شروع پیشنهادی: {roadmap.userSummary.recommendedNodeTitle}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Dual Primary CTAs */}
              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3">
                <Link
                  href={placementHref}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white hover:bg-emerald-700 transition-colors shadow-sm whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>
                    {roadmap.placementTest
                      ? `تعیین سطح رایگان (${formatPersianInt(roadmap.placementTest.estimatedMinutes)} دقیقه)`
                      : 'شروع آزمون تعیین سطح'}
                  </span>
                </Link>

                <Link
                  href={roadmapHref}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-bold text-slate-800 hover:bg-slate-50 hover:border-indigo-300 hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>مشاهده نقشه تعاملی</span>
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                </Link>
              </div>
            </div>

            {/* End Column: Live Interactive Phase-by-Phase Pathway Preview */}
            <div className="lg:col-span-7 min-w-0">
              {phases.length > 0 ? (
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                    <span className="text-xs font-bold text-slate-900">
                      پیش‌نمایش زنده فازهای مسیر
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      برای دیدن جزئیات هر مهارت کلیک کنید
                    </span>
                  </div>

                  {/* Interactive Phase Selector Tabs */}
                  <div
                    role="tablist"
                    aria-label="فازهای نقشه راه"
                    className="mt-4 flex items-center gap-2 overflow-x-auto pb-1.5"
                  >
                    {phases.map((phase, idx) => {
                      const active = activePhase?.phaseId === phase.phaseId;
                      const masteredInPhase = phase.nodes.filter(
                        (n) => n.userStatus === 'mastered'
                      ).length;
                      return (
                        <button
                          key={phase.phaseId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedPhaseId(phase.phaseId)}
                          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 border ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50/60 hover:text-indigo-700 hover:border-indigo-200'
                          }`}
                        >
                          <span className="tabular-nums">فاز {formatPersianInt(idx + 1)}</span>
                          <span className={active ? 'text-indigo-200' : 'text-slate-300'}>·</span>
                          <span className="max-w-[140px] truncate">{phase.title}</span>
                          {masteredInPhase > 0 && (
                            <span
                              className={`text-[10px] font-black tabular-nums ${
                                active ? 'text-indigo-100' : 'text-emerald-700'
                              }`}
                            >
                              {formatPersianInt(masteredInPhase)}/{formatPersianInt(phase.nodes.length)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Phase Summary & Pathway Nodes */}
                  {activePhase && (
                    <div className="mt-4">
                      {activePhase.description && (
                        <p className="text-xs leading-6 text-slate-600 mb-3.5">
                          {activePhase.description}
                        </p>
                      )}

                      <div className="relative space-y-2.5">
                        {activePhase.nodes.map((node, nodeIdx) => {
                          const statusMeta =
                            ROADMAP_NODE_STATUS_META[node.userStatus] ||
                            ROADMAP_NODE_STATUS_META.upcoming;
                          const isRecommended = node.userStatus === 'recommended_start';
                          const isComingSoon =
                            node.statusType === 'coming_soon' || node.userStatus === 'coming_soon';
                          const nodeHref = `${roadmapHref}?node=${encodeURIComponent(node.nodeId)}`;

                          return (
                            <Link
                              key={node.nodeId}
                              href={nodeHref}
                              className={`group flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-all ${
                                isRecommended
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm hover:bg-indigo-700'
                                  : isComingSoon
                                    ? 'bg-white/60 border-dashed border-slate-300 text-slate-500 hover:bg-white'
                                    : node.userStatus === 'mastered'
                                      ? 'bg-emerald-50/70 border-emerald-200 text-slate-900 hover:bg-emerald-50 hover:border-emerald-300'
                                      : 'bg-white border-slate-200 text-slate-900 hover:border-indigo-300 hover:shadow-sm'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-black tabular-nums ${
                                    isRecommended
                                      ? 'bg-white/20 text-white'
                                      : node.userStatus === 'mastered'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {formatPersianInt(nodeIdx + 1)}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <NodeStatusIcon node={node} />
                                    <span className="text-xs sm:text-[13px] font-bold truncate">
                                      {node.title}
                                    </span>
                                  </div>
                                  <div
                                    className={`mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] ${
                                      isRecommended ? 'text-indigo-100' : 'text-slate-500'
                                    }`}
                                  >
                                    <span>{statusMeta.shortLabel}</span>
                                    {node.estimatedHours > 0 && (
                                      <>
                                        <span>·</span>
                                        <span className="tabular-nums">
                                          {formatPersianInt(node.estimatedHours)} ساعت
                                        </span>
                                      </>
                                    )}
                                    {node.courseProgressPercent > 0 && !isComingSoon && (
                                      <>
                                        <span>·</span>
                                        <span className="tabular-nums">
                                          پیشرفت {formatPersianInt(node.courseProgressPercent)}٪
                                        </span>
                                      </>
                                    )}
                                    {node.isOptional && (
                                      <>
                                        <span>·</span>
                                        <span>اختیاری</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <ArrowLeft
                                className={`h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-1 ${
                                  isRecommended ? 'text-white' : 'text-indigo-600'
                                }`}
                              />
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Footer Link Inside Pathway Panel */}
                  <div className="mt-4 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      همه مهارت‌ها بر اساس نتیجه تعیین سطح و پیشرفت دوره‌های شما به‌روز می‌شوند.
                    </span>
                    <Link
                      href={roadmapHref}
                      className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>باز کردن مسیر کامل</span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <Compass className="h-8 w-8 text-indigo-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-900">ساختار فازهای مسیر به‌زودی تکمیل می‌شود</p>
                  <p className="text-xs text-slate-500 mt-1">
                    برای مشاهده جزئیات وارد نقشه تعاملی شوید.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Subtle Future-Track Teasers (only shown on /roadmaps hub) */}
        {showFutureTracks && (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            {FUTURE_TRACKS.map((track) => {
              const Icon = track.icon;
              return (
                <div
                  key={track.key}
                  className="rounded-2xl border border-dashed border-slate-300 bg-white/90 p-5 flex items-start gap-3.5"
                >
                  <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{track.title}</h3>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{track.subtitle}</p>
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                      <Lock className="h-3 w-3" />
                      <span>به‌زودی منتشر می‌شود</span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
