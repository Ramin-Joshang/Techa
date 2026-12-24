'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Code2,
  Compass,
  Loader2,
  PlayCircle,
  ShoppingCart,
  Target,
  X,
} from 'lucide-react';
import type { PublicRoadmapDetailDto, RoadmapNodeSyncedDto } from '@techa/shared';
import {
  ROADMAP_NODE_STATUS_META,
  formatPersianInt,
  formatToman,
} from '../../lib/roadmaps-placement-client';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../ui/ToastProvider';

interface InteractiveRoadmapExplorerProps {
  roadmap: PublicRoadmapDetailDto;
  compactHeader?: boolean;
  initialNodeId?: string | null;
}

function renderStatusIcon(status: RoadmapNodeSyncedDto['userStatus'], className = 'h-4 w-4') {
  switch (status) {
    case 'mastered':
      return <CheckCircle2 className={`${className} text-emerald-600`} />;
    case 'recommended_start':
      return <Compass className={`${className} text-indigo-600`} />;
    case 'in_progress':
      return <PlayCircle className={`${className} text-sky-600`} />;
    case 'coming_soon':
      return <Clock className={`${className} text-slate-400`} />;
    default:
      return <Circle className={`${className} text-slate-400`} />;
  }
}

export default function InteractiveRoadmapExplorer({
  roadmap,
  compactHeader = false,
  initialNodeId = null,
}: InteractiveRoadmapExplorerProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { addCourse, isInCart, pendingCourseId } = useCart();
  const toast = useToast();

  const [selectedNode, setSelectedNode] = useState<RoadmapNodeSyncedDto | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'recommended_start' | 'in_progress' | 'mastered' | 'upcoming'
  >('all');

  useEffect(() => {
    if (!initialNodeId) return;
    for (const phase of roadmap.phases || []) {
      const matched = (phase.nodes || []).find((n) => n.nodeId === initialNodeId);
      if (matched) {
        setSelectedNode(matched);
        break;
      }
    }
  }, [initialNodeId, roadmap.phases]);

  useEffect(() => {
    if (!selectedNode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedNode(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedNode]);

  const handleAddToCart = async (courseId: string) => {
    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/roadmaps/${roadmap.slug}`)}`);
      return;
    }
    try {
      await addCourse(courseId);
      toast.success('دوره به سبد خرید اضافه شد.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'خطا در افزودن دوره به سبد خرید.');
    }
  };

  const filteredPhases = roadmap.phases
    .map((phase) => ({
      ...phase,
      nodes:
        statusFilter === 'all'
          ? phase.nodes
          : phase.nodes.filter((n) => n.userStatus === statusFilter),
    }))
    .filter((phase) => phase.nodes.length > 0);

  return (
    <div className="space-y-8">
      {/* Live Personalization Summary Strip */}
      <section
        aria-label="خلاصه پیشرفت نقشه راه"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            {!compactHeader && (
              <p className="text-xs font-bold text-emerald-700">
                وضعیت همگام‌سازی زنده با دوره‌ها و تعیین سطح شما
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700 tabular-nums">
              <span>
                پیشرفت کل:{' '}
                <strong className="font-black text-slate-950">
                  {formatPersianInt(roadmap.stats.overallProgressPercent)}٪
                </strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span>
                مهارت‌های مسلط‌شده:{' '}
                <strong className="font-bold text-emerald-700">
                  {formatPersianInt(roadmap.stats.masteredNodesCount)}
                </strong>{' '}
                از {formatPersianInt(roadmap.stats.totalNodesCount)}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span>
                زمان مطالعه باقی‌مانده:{' '}
                <strong className="font-bold text-slate-900">
                  حدود {formatPersianInt(roadmap.stats.remainingEstimatedHours)} ساعت
                </strong>
              </span>
              {roadmap.stats.remainingPaidCoursesCount > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    سرمایه‌گذاری دوره‌های باقی‌مانده ({formatPersianInt(roadmap.stats.remainingPaidCoursesCount)} دوره):{' '}
                    <strong className="font-bold text-slate-900">
                      {formatToman(roadmap.stats.remainingPaidCoursesTotalToman)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {roadmap.recommendedStartNode?.courseSlug && (
              <Link
                href={`/docs/${roadmap.recommendedStartNode.courseSlug}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-extrabold transition-colors shadow-sm whitespace-nowrap"
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>
                  {roadmap.recommendedStartNode.isEnrolled
                    ? `ادامه: ${roadmap.recommendedStartNode.title}`
                    : `شروع از: ${roadmap.recommendedStartNode.title}`}
                </span>
              </Link>
            )}
            {roadmap.placementTest && (
              <Link
                href={`/placement/${roadmap.placementTest.slug}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Target className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  {roadmap.latestPlacementSummary ? 'تعیین سطح مجدد' : 'آزمون تعیین سطح رایگان'}
                </span>
              </Link>
            )}
          </div>
        </div>

        {/* Clean Progress Track */}
        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, roadmap.stats.overallProgressPercent))}%` }}
          />
        </div>

        {/* Interactive Status Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="فیلتر مهارت‌ها">
            {(
              [
                { id: 'all', label: 'همه گام‌ها' },
                { id: 'recommended_start', label: 'شروع پیشنهادی' },
                { id: 'in_progress', label: 'در حال یادگیری' },
                { id: 'mastered', label: 'مسلط‌شده' },
                { id: 'upcoming', label: 'پیشِ رو' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-slate-500">
            برای مشاهده جزئیات مهارت و دوره مرتبط، روی هر گام کلیک کنید.
          </p>
        </div>
      </section>

      {/* Interactive Phase Timeline */}
      {filteredPhases.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">مهارتی با این وضعیت در نقشه راه یافت نشد.</p>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            نمایش تمام گام‌های نقشه راه
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredPhases.map((phase, phaseIndex) => {
            const masteredInPhase = phase.nodes.filter((n) => n.userStatus === 'mastered').length;
            return (
              <section
                key={phase.phaseId}
                aria-label={phase.title}
                className="relative"
              >
                {/* Phase Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4 pb-3 border-b border-slate-200">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-black text-emerald-700 tabular-nums">
                        {String(phaseIndex + 1).padStart(2, '0')}.
                      </span>
                      <h2 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight">
                        {phase.title}
                      </h2>
                    </div>
                    {phase.description && (
                      <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
                        {phase.description}
                      </p>
                    )}
                  </div>

                  <div className="text-xs text-slate-500 font-medium tabular-nums shrink-0">
                    {formatPersianInt(masteredInPhase)} از {formatPersianInt(phase.nodes.length)} مهارت تکمیل‌شده
                  </div>
                </div>

                {/* Phase Nodes Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {phase.nodes.map((node, nodeIdx) => {
                    const statusMeta = ROADMAP_NODE_STATUS_META[node.userStatus];
                    const isRecommended = node.userStatus === 'recommended_start';

                    return (
                      <button
                        key={node.nodeId}
                        type="button"
                        onClick={() => setSelectedNode(node)}
                        className={`group text-right rounded-2xl border p-5 transition-all duration-150 flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isRecommended
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-md hover:bg-indigo-700'
                            : `${statusMeta.cardBorderClass} hover:border-indigo-300 hover:shadow-sm`
                        }`}
                      >
                        <div className="space-y-3 w-full">
                          {/* Dual-coded status row (icon + explicit label, unboxed typography) */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold">
                              {isRecommended ? (
                                <Compass className="h-4 w-4 shrink-0 text-white" />
                              ) : (
                                renderStatusIcon(node.userStatus, 'h-4 w-4 shrink-0')
                              )}
                              <span className={isRecommended ? 'text-indigo-100' : statusMeta.textClass}>
                                {statusMeta.label}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                isRecommended ? 'text-white/60' : 'text-slate-400'
                              }`}
                            >
                              {String(phaseIndex + 1).padStart(2, '0')}.{String(nodeIdx + 1).padStart(2, '0')}
                            </span>
                          </div>

                          {/* Skill Title & Short Description */}
                          <div className="space-y-1.5">
                            <h3
                              className={`text-base font-extrabold leading-snug ${
                                isRecommended
                                  ? 'text-white'
                                  : 'text-slate-950 group-hover:text-emerald-800'
                              }`}
                            >
                              {node.title}
                            </h3>
                            {node.description && (
                              <p
                                className={`text-xs leading-relaxed line-clamp-2 ${
                                  isRecommended ? 'text-white/75' : 'text-slate-600'
                                }`}
                              >
                                {node.description}
                              </p>
                            )}
                          </div>

                          {/* Course Progress or Placement Score Bar */}
                          {(node.courseProgressPercent > 0 || node.placementScorePercent !== null) && (
                            <div className="space-y-1.5 pt-1">
                              <div
                                className={`flex items-center justify-between text-[11px] tabular-nums ${
                                  isRecommended ? 'text-white/75' : 'text-slate-500'
                                }`}
                              >
                                {node.courseProgressPercent > 0 ? (
                                  <span>پیشرفت دوره: {formatPersianInt(node.courseProgressPercent)}٪</span>
                                ) : (
                                  <span>نمره تعیین سطح: {formatPersianInt(node.placementScorePercent)}٪</span>
                                )}
                                {node.placementScorePercent !== null && node.courseProgressPercent > 0 && (
                                  <span>تعیین سطح: {formatPersianInt(node.placementScorePercent)}٪</span>
                                )}
                              </div>
                              <div
                                className={`h-1.5 w-full rounded-full overflow-hidden ${
                                  isRecommended ? 'bg-white/15' : 'bg-slate-200/80'
                                }`}
                              >
                                <div
                                  className={`h-full rounded-full ${
                                      node.userStatus === 'mastered'
                                        ? 'bg-emerald-600'
                                        : isRecommended
                                          ? 'bg-white'
                                          : 'bg-indigo-600'
                                  }`}
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.max(
                                        node.courseProgressPercent,
                                        node.placementScorePercent ?? 0
                                      )
                                    )}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Unboxed Footer Metadata */}
                        <div
                          className={`w-full pt-3 border-t flex items-center justify-between gap-2 text-xs ${
                            isRecommended
                              ? 'border-white/15 text-white/80'
                              : 'border-slate-200/70 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 truncate tabular-nums">
                            {node.estimatedHours > 0 && (
                              <span>{formatPersianInt(node.estimatedHours)} ساعت</span>
                            )}
                            {node.estimatedHours > 0 && node.course && <span aria-hidden="true">·</span>}
                            {node.course ? (
                              <span className="truncate font-semibold">
                                {node.isEnrolled
                                  ? 'خریداری‌شده'
                                  : node.course.isFree
                                    ? 'رایگان'
                                    : formatToman(node.course.effectivePrice)}
                              </span>
                            ) : (
                              <span>در حال تولید محتوا</span>
                            )}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 font-bold shrink-0 ${
                              isRecommended ? 'text-white' : 'text-indigo-600'
                            }`}
                          >
                            <span>جزئیات</span>
                            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Responsive Skill Detail Side Drawer (Desktop) / Bottom Sheet (Mobile) */}
      {selectedNode && (
        <div
          className="fixed inset-0 z-[80] flex items-end lg:items-stretch lg:justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="roadmap-drawer-title"
        >
          <div
            aria-hidden="true"
            onClick={() => setSelectedNode(null)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
          />

          <div className="relative z-10 w-full max-h-[88dvh] lg:max-h-none lg:h-full lg:w-[460px] bg-white text-slate-900 rounded-t-3xl lg:rounded-t-none lg:rounded-r-none border-t lg:border-t-0 lg:border-r border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70">
              <div className="inline-flex items-center gap-2 text-xs font-bold">
                {renderStatusIcon(selectedNode.userStatus, 'h-4 w-4')}
                <span className={ROADMAP_NODE_STATUS_META[selectedNode.userStatus].textClass}>
                  {ROADMAP_NODE_STATUS_META[selectedNode.userStatus].label}
                </span>
                {selectedNode.isOptional && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500 font-medium">مهارت اختیاری</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                aria-label="بستن جزئیات مهارت"
                className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="space-y-2">
                <h3
                  id="roadmap-drawer-title"
                  className="text-xl font-black text-slate-950 leading-snug"
                >
                  {selectedNode.title}
                </h3>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                  {selectedNode.estimatedHours > 0 && (
                    <span>زمان تقریبی یادگیری: {formatPersianInt(selectedNode.estimatedHours)} ساعت</span>
                  )}
                  {selectedNode.placementScorePercent !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        تسلط در تعیین سطح:{' '}
                        <strong className="text-slate-800">
                          {formatPersianInt(selectedNode.placementScorePercent)}٪
                        </strong>
                      </span>
                    </>
                  )}
                </div>
                {selectedNode.description && (
                  <p className="text-sm text-slate-600 leading-relaxed pt-1">
                    {selectedNode.description}
                  </p>
                )}
              </div>

              {/* Learning Outcomes */}
              {selectedNode.outcomes && selectedNode.outcomes.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-extrabold text-slate-900">
                    پس از یادگیری این مهارت چه توانایی‌هایی کسب می‌کنید؟
                  </h4>
                  <ul className="space-y-2">
                    {selectedNode.outcomes.map((outcome, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{outcome}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Linked Course Details */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <h4 className="text-xs font-extrabold text-slate-900">دوره تخصصی مرتبط در تکا</h4>

                {selectedNode.course ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-sm font-extrabold text-slate-950">
                        {selectedNode.course.title}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {selectedNode.course.summary}
                      </p>
                    </div>

                    {/* Clean Unboxed Course Metrics */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
                        {formatPersianInt(selectedNode.course.totalLessons)} درس
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Code2 className="h-3.5 w-3.5 text-emerald-700" />
                        {formatPersianInt(selectedNode.course.exercisesCount)} تمرین
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-700" />
                        {formatPersianInt(selectedNode.course.examsCount)} آزمون
                      </span>
                    </div>

                    {/* Price or Enrolled Status */}
                    <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      {selectedNode.isEnrolled ? (
                        <span className="text-xs font-bold text-emerald-700">
                          شما در این دوره ثبت‌نام کرده‌اید ({formatPersianInt(selectedNode.courseProgressPercent)}٪ تکمیل)
                        </span>
                      ) : selectedNode.course.isFree ? (
                        <span className="text-sm font-black text-emerald-700">دسترسی رایگان</span>
                      ) : (
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-base font-black text-slate-950">
                            {formatToman(selectedNode.course.effectivePrice)}
                          </span>
                          {selectedNode.course.discountPrice !== null && (
                            <span className="text-xs text-slate-400 line-through">
                              {formatToman(selectedNode.course.price)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
                    دوره تخصصی این مهارت در حال تدوین و آماده‌سازی توسط تیم آموزشی تکا است و به‌زودی به این نقشه راه متصل می‌شود.
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Drawer Footer Actions */}
            {selectedNode.course && (
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-white flex flex-col sm:flex-row gap-2.5 shrink-0">
                <Link
                  href={`/docs/${selectedNode.course.slug}`}
                  onClick={() => setSelectedNode(null)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-extrabold transition-colors shadow-sm"
                >
                  <span>
                    {selectedNode.isEnrolled ? 'مشاهده دوره و ادامه یادگیری' : 'مشاهده جزئیات دوره'}
                  </span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>

                {!selectedNode.isEnrolled && !selectedNode.course.isFree && (
                  <button
                    type="button"
                    disabled={pendingCourseId === selectedNode.course.id}
                    onClick={() => {
                      if (isInCart(selectedNode.course!.id)) {
                        setSelectedNode(null);
                        router.push('/cart');
                      } else {
                        void handleAddToCart(selectedNode.course!.id);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {pendingCourseId === selectedNode.course.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShoppingCart className="h-4 w-4 text-emerald-700" />
                    )}
                    <span>
                      {isInCart(selectedNode.course.id) ? 'مشاهده سبد خرید' : 'افزودن به سبد خرید'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
