'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Gift,
  History,
  Loader2,
  RotateCcw,
  ShoppingCart,
  Target,
} from 'lucide-react';
import type { AccountRoadmapOverviewDto, PublicRoadmapDetailDto } from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  formatPersianInt,
  formatToman,
  roadmapsClient,
} from '../../../lib/roadmaps-placement-client';
import { useToast } from '../../../components/ui/ToastProvider';
import InteractiveRoadmapExplorer from '../../../components/roadmap/InteractiveRoadmapExplorer';

function formatPersianDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export default function AccountRoadmapClient() {
  const toast = useToast();

  const [overview, setOverview] = useState<AccountRoadmapOverviewDto | null>(null);
  const [selectedRoadmap, setSelectedRoadmap] = useState<PublicRoadmapDetailDto | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingRoadmap, setSwitchingRoadmap] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await roadmapsClient.getAccountRoadmap();
      setOverview(data);
      setSelectedRoadmap(data.primaryRoadmap);
      setSelectedSlug(data.primaryRoadmap?.slug ?? data.activeRoadmaps[0]?.slug ?? null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'خطا در دریافت اطلاعات نقشه راه شخصی شما.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSelectRoadmap = async (slug: string) => {
    if (slug === selectedSlug) return;
    setSelectedSlug(slug);
    setSwitchingRoadmap(true);
    try {
      const detail = await roadmapsClient.getRoadmapBySlug(slug);
      setSelectedRoadmap(detail);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'خطا در بارگذاری نقشه راه انتخاب‌شده.');
    } finally {
      setSwitchingRoadmap(false);
    }
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`کد تخفیف ${code} کپی شد.`);
    } catch {
      toast.info(`کد تخفیف: ${code}`);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">در حال همگام‌سازی نقشه راه اختصاصی شما...</p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-4">
        <AlertCircle className="h-8 w-8 text-amber-600 mx-auto" />
        <div className="space-y-1">
          <h1 className="text-base font-black text-slate-950">خطا در بارگذاری نقشه راه</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {error || 'امکان دریافت نقشه راه در این لحظه وجود ندارد.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const hasAnyRoadmaps = overview.activeRoadmaps.length > 0 || Boolean(selectedRoadmap);
  const masteredCount = overview.skillMasterySummary.filter((s) => s.isMastered).length;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
            <Compass className="h-4 w-4" />
            <span>همگام‌سازی زنده با دوره‌ها و تعیین سطح</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
            نقشه راه من
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
            وضعیت تسلط شما در هر مهارت به‌صورت خودکار بر اساس پیشرفت دوره‌ها و نتایج آزمون‌های
            تعیین سطح به‌روزرسانی می‌شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/placement"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-extrabold transition-colors shadow-sm"
          >
            <Target className="h-4 w-4" />
            <span>آزمون تعیین سطح رایگان</span>
          </Link>
          <Link
            href="/roadmaps"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-4 py-2.5 text-xs font-bold transition-colors"
          >
            <span>همه مسیرهای یادگیری</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Active Personal Welcome Coupons */}
      {overview.activeRewardCoupons && overview.activeRewardCoupons.length > 0 && (
        <section
          aria-label="کدهای تخفیف فعال شما"
          className="rounded-2xl border border-amber-200 bg-gradient-to-l from-amber-50/90 via-white to-emerald-50/40 p-5 sm:p-6 text-slate-900 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-amber-700">
              <Gift className="h-4 w-4" />
              <span>کدهای تخفیف فعال شما</span>
            </div>
            <span className="text-xs text-slate-600 tabular-nums">
              {formatPersianInt(overview.activeRewardCoupons.length)} کد قابل استفاده
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {overview.activeRewardCoupons.map((coupon) => (
              <div
                key={coupon.code}
                className="rounded-xl border border-amber-200/80 bg-white p-4 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-slate-900">
                      {formatPersianInt(coupon.discountPercent)}٪ تخفیف اختصاصی
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      اعتبار تا {formatPersianDate(coupon.expiresAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {coupon.isRoadmapWide || !coupon.courseTitle
                      ? 'قابل استفاده برای دوره‌های تخصصی این نقشه راه'
                      : `ویژه دوره «${coupon.courseTitle}»`}
                    {coupon.maxDiscountAmount
                      ? ` · سقف ${formatToman(coupon.maxDiscountAmount)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5">
                    <code dir="ltr" className="font-mono text-xs font-black text-emerald-800">
                      {coupon.code}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyCoupon(coupon.code)}
                      className="text-emerald-700 hover:text-emerald-900 transition-colors"
                      aria-label={`کپی کد ${coupon.code}`}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <Link
                    href={`/cart?coupon=${encodeURIComponent(coupon.code)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white transition-colors"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span>استفاده در سبد خرید</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Empty State when no published roadmaps exist or user hasn't started */}
      {!hasAnyRoadmaps ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
            <Compass className="h-6 w-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-base sm:text-lg font-black text-slate-950">
              هنوز نقشه راه فعالی برای شما تنظیم نشده است
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              با شرکت در آزمون تعیین سطح هوشمند (یا انتخاب گزینه «شروع از صفر») در کمتر از ۱۰ دقیقه
              مسیر یادگیری اختصاصی خودتان را بسازید.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/placement"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
            >
              <Target className="h-4 w-4" />
              <span>شروع آزمون تعیین سطح</span>
            </Link>
            <Link
              href="/roadmaps"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-5 py-2.5 text-xs sm:text-sm font-bold transition-colors"
            >
              <span>مشاهده نقشه‌های راه</span>
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Multi-Roadmap Switcher Strip */}
          {overview.activeRoadmaps.length > 1 && (
            <section aria-label="انتخاب نقشه راه فعال" className="space-y-2.5">
              <h2 className="text-xs font-bold text-slate-500">مسیرهای یادگیری شما</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {overview.activeRoadmaps.map((rm) => {
                  const active = rm.slug === selectedSlug;
                  const pct = rm.userSummary?.overallProgressPercent ?? 0;
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => void handleSelectRoadmap(rm.slug)}
                      className={`text-right rounded-2xl border p-4 transition-all space-y-2.5 ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-md'
                          : 'border-slate-200 bg-white hover:border-indigo-300 text-slate-900'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-extrabold leading-snug">{rm.title}</span>
                        <span
                          className={`text-xs font-black tabular-nums shrink-0 ${
                            active ? 'text-indigo-100' : 'text-emerald-700'
                          }`}
                        >
                          {formatPersianInt(pct)}٪
                        </span>
                      </div>
                      <div
                        className={`h-1.5 rounded-full overflow-hidden ${
                          active ? 'bg-white/20' : 'bg-slate-100'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full ${
                            active ? 'bg-white' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                      <p
                        className={`text-[11px] truncate ${
                          active ? 'text-indigo-100' : 'text-slate-500'
                        }`}
                      >
                        {rm.userSummary?.recommendedNodeTitle
                          ? `پیشنهاد بعدی: ${rm.userSummary.recommendedNodeTitle}`
                          : `${formatPersianInt(rm.coursesCount)} دوره آموزشی`}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Active Personalized Roadmap Explorer */}
          <section aria-label="نمای تعاملی نقشه راه" className="space-y-4">
            {switchingRoadmap ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                <span className="text-xs font-medium">در حال بارگذاری نقشه راه...</span>
              </div>
            ) : selectedRoadmap ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-950">
                      {selectedRoadmap.title}
                    </h2>
                    {selectedRoadmap.subtitle && (
                      <p className="text-xs text-slate-600 mt-0.5">{selectedRoadmap.subtitle}</p>
                    )}
                  </div>
                  <Link
                    href={`/roadmaps/${selectedRoadmap.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                  >
                    <span>نمایش تمام‌صفحه نقشه راه</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <InteractiveRoadmapExplorer roadmap={selectedRoadmap} compactHeader />
              </>
            ) : null}
          </section>
        </>
      )}

      {/* Skill Mastery Overview */}
      {overview.skillMasterySummary.length > 0 && (
        <section
          aria-label="خلاصه تسلط بر مهارت‌ها"
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-700" />
              <h2 className="text-base font-black text-slate-950">خلاصه تسلط بر مهارت‌ها</h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {formatPersianInt(masteredCount)} از{' '}
              {formatPersianInt(overview.skillMasterySummary.length)} مهارت مسلط
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {overview.skillMasterySummary.map((skill) => (
              <div
                key={`${skill.roadmapTitle}-${skill.skillKey}`}
                className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{skill.title}</span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold shrink-0 ${
                      skill.isMastered ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {skill.isMastered ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Target className="h-3.5 w-3.5" />
                    )}
                    <span className="tabular-nums">{formatPersianInt(skill.scorePercent)}٪</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      skill.isMastered ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, skill.scorePercent))}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 truncate">{skill.roadmapTitle}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Placement Test History */}
      <section
        aria-label="سوابق آزمون‌های تعیین سطح"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-black text-slate-950">سوابق آزمون‌های تعیین سطح</h2>
          </div>
          <Link
            href="/placement"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800"
          >
            شرکت در آزمون جدید
          </Link>
        </div>

        {overview.placementHistory.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                هنوز در هیچ آزمون تعیین سطحی شرکت نکرده‌اید
              </p>
              <p className="text-xs text-slate-600">
                با یک آزمون کوتاه رایگان، مهارت‌هایتان را بسنجید و نقطه شروع دقیق خود را روی نقشه
                راه ببینید.
              </p>
            </div>
            <Link
              href="/placement"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-extrabold shrink-0 transition-colors"
            >
              <Target className="h-3.5 w-3.5" />
              <span>شروع تعیین سطح</span>
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {overview.placementHistory.map((item) => {
              const lvl = PLACEMENT_LEVEL_META[item.determinedLevel];
              const hydratedCoupon = item.rewardCoupon;
              const couponIsUsed = Boolean(hydratedCoupon?.isUsed);
              const couponIsExpired = hydratedCoupon
                ? Boolean(hydratedCoupon.isExpired)
                : Boolean(
                    item.rewardCouponExpiresAt &&
                      new Date(item.rewardCouponExpiresAt).getTime() <= Date.now()
                  );
              const couponActive = Boolean(item.rewardCouponCode) && !couponIsUsed && !couponIsExpired;

              return (
                <div
                  key={item.attemptId}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <Link
                        href={`/placement/result/${item.attemptId}`}
                        className="text-sm font-extrabold text-slate-950 hover:text-emerald-700 transition-colors"
                      >
                        {item.placementTestTitle}
                      </Link>
                      <span className="text-slate-300">·</span>
                      <span className={`text-xs font-bold ${lvl.accentText}`}>
                        سطح {lvl.shortLabel}
                      </span>
                      {item.isZeroExperienceFastTrack && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            شروع از صفر
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                      <span>مسیر: {item.roadmapTitle}</span>
                      <span>·</span>
                      <span>
                        امتیاز:{' '}
                        <strong className="text-slate-900 font-bold">
                          {formatPersianInt(item.overallScorePercent)}٪
                        </strong>
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{formatPersianDate(item.completedAt)}</span>
                      </span>
                    </div>

                    {item.rewardCouponCode && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-semibold">
                          <Gift className="h-3.5 w-3.5 text-emerald-600" />
                          <span>کد هدیه:</span>
                        </span>
                        <code
                          dir="ltr"
                          className={`font-mono font-bold bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md ${
                            couponActive ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {item.rewardCouponCode}
                        </code>
                        {couponActive ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleCopyCoupon(item.rewardCouponCode!)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                            >
                              <Copy className="h-3 w-3" />
                              <span>کپی</span>
                            </button>
                            <Link
                              href={`/cart?coupon=${encodeURIComponent(item.rewardCouponCode)}`}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline"
                            >
                              <span>استفاده</span>
                            </Link>
                          </>
                        ) : couponIsUsed ? (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            (استفاده شده)
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">(منقضی شده)</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/placement/result/${item.attemptId}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:text-emerald-800 px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors"
                    >
                      <span>مشاهده کارنامه</span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
