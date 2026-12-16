'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { AdminPlacementAnalyticsDto } from '@techa/shared';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Gift,
  Loader2,
  Lock,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import AdminGuard from '../../../../../components/admin/auth/AdminGuard';
import {
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
} from '../../../../../components/admin/ui/AdminPrimitives';
import { formatPersianDateTime, formatPersianNumber } from '../../../../../lib/admin/admin-formatters';
import {
  PLACEMENT_LEVEL_META,
  adminPlacementClient,
} from '../../../../../lib/roadmaps-placement-client';

function getAttemptStatusMeta(status: AdminPlacementAnalyticsDto['recentAttempts'][number]['status']) {
  switch (status) {
    case 'completed':
      return { label: 'تکمیل و ثبت‌شده', textClass: 'text-emerald-800', dotClass: 'bg-emerald-600' };
    case 'completed_guest_locked':
      return { label: 'قفل مهمان (در انتظار ورود)', textClass: 'text-amber-800', dotClass: 'bg-amber-500' };
    default:
      return { label: 'در حال انجام', textClass: 'text-slate-600', dotClass: 'bg-slate-400' };
  }
}

function AdminPlacementAnalyticsContent() {
  const params = useParams<{ id: string }>();
  const testId = params?.id || '';

  const [analytics, setAnalytics] = useState<AdminPlacementAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!testId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminPlacementClient.getAnalytics(testId);
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت آمار و آنالیتیکس تعیین سطح');
    } finally {
      setLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (loading && !analytics) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
        <span>در حال محاسبه آمار و تحلیل‌های آزمون تعیین سطح...</span>
      </div>
    );
  }

  if (error && !analytics) {
    return <AdminErrorState message={error} onRetry={() => void loadAnalytics()} />;
  }

  if (!analytics) return null;

  const { kpis, levelDistribution, weakestSkills, recentAttempts } = analytics;
  const totalLevels =
    levelDistribution.beginner + levelDistribution.intermediate + levelDistribution.advanced;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`آنالیتیکس و تبدیل: ${analytics.placementTestTitle}`}
        description={`نقشه راه متصل: ${analytics.roadmapTitle} — پایش نرخ تکمیل مهمان، تبدیل به ثبت‌نام، نقاط ضعف مهارتی و اثربخشی کد تخفیف`}
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'آزمون‌های تعیین سطح', href: '/admin/placement-tests' },
          { label: analytics.placementTestTitle },
          { label: 'آنالیتیکس و تبدیل' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/placement-tests/${analytics.placementTestId}/questions`}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
            >
              <ClipboardList className="w-4 h-4 text-emerald-700" />
              <span>بانک سوالات</span>
            </Link>
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void loadAnalytics()}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی
            </AdminButton>
          </div>
        }
      />

      {/* KPI Metrics Grid */}
      <section aria-label="شاخص‌های کلیدی عملکرد" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5 tabular-nums">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>شروع / تکمیل</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-xl font-black text-slate-950">
            {formatPersianNumber(kpis.totalCompleted)}
            <span className="text-xs font-medium text-slate-500 mr-1.5">
              از {formatPersianNumber(kpis.totalStarted)}
            </span>
          </div>
          <div className="text-[11px] font-semibold text-emerald-700">
            نرخ تکمیل: {formatPersianNumber(kpis.completionRatePercent)}٪
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>میانگین امتیاز</span>
            <BarChart3 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-black text-slate-950">
            {formatPersianNumber(kpis.averageScorePercent)}٪
          </div>
          <div className="text-[11px] text-slate-500">
            شروع از صفر: {formatPersianNumber(kpis.fastTrackCount)} نفر
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>تبدیل مهمان (Lead Gate)</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-700">
            {formatPersianNumber(kpis.guestClaimedCount)} ثبت‌نام
          </div>
          <div className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>در انتظار ورود: {formatPersianNumber(kpis.guestLockedCount)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>کدهای تخفیف صادرشده</span>
            <Gift className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-slate-950">
            {formatPersianNumber(kpis.couponsIssuedCount)}
          </div>
          <div className="text-[11px] font-semibold text-emerald-700">
            استفاده‌شده: {formatPersianNumber(kpis.couponsRedeemedCount)} کد
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-emerald-900 font-semibold">
            <span>تبدیل به خرید دوره</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-xl font-black text-emerald-800">
            {formatPersianNumber(kpis.conversionToPurchasePercent)}٪
          </div>
          <div className="text-[11px] text-emerald-800/80 flex items-center gap-1">
            <ShoppingBag className="w-3 h-3" />
            <span>خرید دوره پیشنهادی</span>
          </div>
        </div>
      </section>

      {/* Level Distribution + Weakest Skills Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Level Distribution */}
        <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-950">توزیع سطوح شرکت‌کنندگان</h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {formatPersianNumber(totalLevels)} نفر
            </span>
          </div>

          {totalLevels === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              هنوز آزمون تکمیل‌شده‌ای ثبت نشده است.
            </p>
          ) : (
            <div className="space-y-4 tabular-nums">
              {(
                [
                  { key: 'beginner', count: levelDistribution.beginner, bar: 'bg-emerald-600' },
                  { key: 'intermediate', count: levelDistribution.intermediate, bar: 'bg-sky-600' },
                  { key: 'advanced', count: levelDistribution.advanced, bar: 'bg-amber-500' },
                ] as const
              ).map((row) => {
                const pct = totalLevels > 0 ? Math.round((row.count / totalLevels) * 100) : 0;
                const meta = PLACEMENT_LEVEL_META[row.key];
                return (
                  <div key={row.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">{meta.shortLabel}</span>
                      <span className="text-slate-600">
                        {formatPersianNumber(row.count)} نفر ({formatPersianNumber(pct)}٪)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.bar}`}
                        style={{ width: `${Math.max(pct, row.count > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Weakest Skills Analysis */}
        <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-950">
                تحلیل نقاط ضعف مهارتی (کمترین میانگین نمره تا بیشترین)
              </h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {formatPersianNumber(weakestSkills.length)} مهارت
            </span>
          </div>

          {weakestSkills.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              داده‌ای برای تحلیل مهارت‌ها هنوز ثبت نشده است.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">مهارت</th>
                    <th className="py-2.5 px-4">دفعات ارزیابی</th>
                    <th className="py-2.5 px-4">میانگین نمره</th>
                    <th className="py-2.5 px-4">نرخ «نمی‌دانم»</th>
                    <th className="py-2.5 px-4">نرخ تسلط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {weakestSkills.map((sk) => (
                    <tr key={sk.skillKey} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{sk.title}</div>
                        <code className="text-[10px] font-mono text-slate-500" dir="ltr">
                          {sk.skillKey}
                        </code>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {formatPersianNumber(sk.attemptsCount)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-black ${
                            sk.averageScorePercent >= 70
                              ? 'text-emerald-700'
                              : sk.averageScorePercent >= 45
                                ? 'text-sky-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {formatPersianNumber(sk.averageScorePercent)}٪
                        </span>
                      </td>
                      <td className="py-3 px-4 text-amber-700 font-semibold">
                        {formatPersianNumber(sk.dontKnowRatePercent)}٪
                      </td>
                      <td className="py-3 px-4 text-emerald-700 font-semibold">
                        {formatPersianNumber(sk.masteryRatePercent)}٪
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Recent Attempts Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-slate-950">آخرین تلاش‌های ثبت‌شده (۲۵ مورد اخیر)</h2>
          </div>
        </div>

        {recentAttempts.length === 0 ? (
          <div className="p-8">
            <AdminEmptyState
              title="هنوز هیچ شرکت‌کننده‌ای ثبت نشده است"
              description="پس از شرکت اولین کاربر یا مهمان در این آزمون تعیین سطح، جزئیات تلاش‌ها در این جدول نمایش داده می‌شود."
              icon={<Target className="w-6 h-6" />}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">کاربر / مهمان</th>
                  <th className="py-2.5 px-4">وضعیت</th>
                  <th className="py-2.5 px-4">سطح تشخیصی</th>
                  <th className="py-2.5 px-4">امتیاز</th>
                  <th className="py-2.5 px-4">کد هدیه</th>
                  <th className="py-2.5 px-4">تاریخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {recentAttempts.map((att) => {
                  const statusMeta = getAttemptStatusMeta(att.status);
                  const levelMeta = PLACEMENT_LEVEL_META[att.determinedLevel];
                  return (
                    <tr key={att.attemptId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        {att.studentName || att.maskedPhone ? (
                          <div>
                            <div className="font-bold text-slate-900">
                              {att.studentName || 'دانشجوی تکا'}
                            </div>
                            {att.maskedPhone && (
                              <div className="text-[11px] font-mono text-slate-500" dir="ltr">
                                {att.maskedPhone}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500 font-medium">کاربر مهمان</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}>
                          <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold ${levelMeta.accentText}`}>
                            {levelMeta.shortLabel}
                          </span>
                          {att.isZeroExperienceFastTrack && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500">
                              <Sparkles className="w-3 h-3 text-emerald-600" />
                              <span>شروع از صفر</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 font-black text-slate-900">
                        {att.isZeroExperienceFastTrack
                          ? '—'
                          : `${formatPersianNumber(att.overallScorePercent)}٪`}
                      </td>

                      <td className="py-3 px-4">
                        {att.rewardCouponCode ? (
                          <code
                            dir="ltr"
                            className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded"
                          >
                            {att.rewardCouponCode}
                          </code>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {formatPersianDateTime(att.completedAt || att.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminPlacementAnalyticsPage() {
  return (
    <AdminGuard requiredPermission="placement:read">
      <AdminPlacementAnalyticsContent />
    </AdminGuard>
  );
}
