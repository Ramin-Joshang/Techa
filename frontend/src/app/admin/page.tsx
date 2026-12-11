'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpLeft,
  Banknote,
  BookOpen,
  ClipboardCheck,
  Code2,
  Database,
  FileText,
  Flag,
  History,
  Image as ImageIcon,
  Layers,
  MessageSquareText,
  Plus,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Tag,
  Users,
} from 'lucide-react';
import { AdminContentReportStatsDto, AdminExerciseReviewStatsDto } from '@techa/shared';
import AdminGuard, { AdminGuardLoadingSkeleton } from '../../components/admin/auth/AdminGuard';
import {
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AuditResultLabel,
  PublicationStatusLabel,
} from '../../components/admin/ui/AdminPrimitives';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { adminClient } from '../../lib/admin/admin-client';
import {
  AUDIT_ACTION_LABELS,
  USER_ROLE_LABELS,
  formatBytes,
  formatPersianDateTime,
  formatPersianNumber,
} from '../../lib/admin/admin-formatters';
import {
  AdminAuditLogDto,
  AdminCourseDto,
  AdminDashboardSummaryDto,
  ReadinessResponse,
} from '../../lib/admin/admin-types';
import { formatToman } from '../../lib/commerce-client';

const RESOURCE_TYPE_LABELS: Record<string, string> = {
  course: 'دوره',
  chapter: 'فصل',
  lesson: 'درس',
  media_asset: 'رسانه',
  site_page: 'صفحه سایت',
  site_settings: 'تنظیمات سایت',
  user: 'کاربر',
  revision: 'نسخه',
  order: 'سفارش',
  coupon: 'کد تخفیف',
  exercise: 'تمرین',
  exercise_submission: 'بازبینی تمرین',
  content_report: 'گزارش محتوا',
  sms_template: 'الگوی پیامک',
};

function getResourceHref(resourceType: string, resourceId: string): string | null {
  if (!resourceId) return null;
  switch (resourceType) {
    case 'course':
      return `/admin/courses/${resourceId}`;
    case 'chapter':
      return `/admin/chapters/${resourceId}`;
    case 'lesson':
      return `/admin/lessons/${resourceId}`;
    case 'site_page':
      return `/admin/pages/${resourceId}`;
    case 'site_settings':
      return '/admin/settings';
    case 'user':
      return `/admin/users/${resourceId}`;
    case 'media_asset':
      return '/admin/media';
    case 'order':
      return '/admin/orders';
    case 'coupon':
      return '/admin/coupons';
    case 'exercise':
      return '/admin/exercises';
    case 'exercise_submission':
      return '/admin/exercise-reviews';
    case 'content_report':
      return '/admin/content-reports';
    case 'sms_template':
      return '/admin/sms';
    default:
      return null;
  }
}

function calcPercent(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

function DashboardContent() {
  const { hasPermission } = useAdminAuth();
  const [summary, setSummary] = useState<AdminDashboardSummaryDto | null>(null);
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);
  const [reviewStats, setReviewStats] = useState<AdminExerciseReviewStatsDto | null>(null);
  const [reportStats, setReportStats] = useState<AdminContentReportStatsDto | null>(null);
  const [totalExercisesCount, setTotalExercisesCount] = useState<number | null>(null);
  const [recentCourses, setRecentCourses] = useState<AdminCourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canReadReviews = hasPermission('exercise_reviews:read');
  const canReadReports = hasPermission('content_reports:read');
  const canReadExercises = hasPermission('exercises:read');
  const canReadCourses = hasPermission('courses:read');

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [summaryData, readinessData] = await Promise.all([
          adminClient.getDashboardSummary(),
          adminClient.getReadiness(),
        ]);
        setSummary(summaryData);
        setReadiness(readinessData);

        const [reviewsRes, reportsRes, exercisesRes, coursesRes] = await Promise.allSettled([
          canReadReviews ? adminClient.getExerciseReviewStats() : Promise.resolve(null),
          canReadReports ? adminClient.getContentReportStats() : Promise.resolve(null),
          canReadExercises ? adminClient.listAllExercises({ limit: 1 }) : Promise.resolve(null),
          canReadCourses
            ? adminClient.listCourses({ limit: 5, sort: 'updatedAt', order: 'desc' })
            : Promise.resolve(null),
        ]);

        if (reviewsRes.status === 'fulfilled') setReviewStats(reviewsRes.value);
        if (reportsRes.status === 'fulfilled') setReportStats(reportsRes.value);
        if (exercisesRes.status === 'fulfilled' && exercisesRes.value) {
          setTotalExercisesCount(exercisesRes.value.pagination?.totalItems ?? 0);
        }
        if (coursesRes.status === 'fulfilled' && coursesRes.value) {
          setRecentCourses(coursesRes.value.items || []);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'خطا در بارگذاری خلاصه داشبورد');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canReadReviews, canReadReports, canReadExercises, canReadCourses]
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  if (loading) {
    return <AdminGuardLoadingSkeleton />;
  }

  if (error || !summary) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="داشبورد مدیریت"
          description="نمای کلی وضعیت دوره‌ها، تمرین‌ها، فروش، کاربران و صف‌های بررسی"
          breadcrumbs={[{ label: 'پنل مدیریت' }]}
        />
        <AdminErrorState
          message={error || 'اطلاعات داشبورد در دسترس نیست.'}
          onRetry={() => void loadDashboard(false)}
        />
      </div>
    );
  }

  const recentLogs = (summary.recentAuditLogs || []) as AdminAuditLogDto[];
  const coursesPublishedPct = calcPercent(summary.courses.published, summary.courses.total);
  const lessonsPublishedPct = calcPercent(summary.lessons.published, summary.lessons.total);
  const usersActivePct = calcPercent(summary.users.active, summary.users.total);
  const pagesPublishedPct = calcPercent(summary.pages.published, summary.pages.total);
  const pendingOrdersTotal = summary.sales
    ? summary.sales.pendingOrdersCount + summary.sales.underReviewOrdersCount
    : 0;

  const quickShortcuts: Array<{
    href: string;
    label: string;
    sublabel: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    {
      href: '/admin/courses/new',
      label: 'ایجاد دوره جدید',
      sublabel: 'تعریف سرفصل و قیمت‌گذاری دوره',
      icon: Plus,
      visible: hasPermission('courses:create'),
    },
    {
      href: '/admin/exercises',
      label: 'طرح و مدیریت تمرین‌ها',
      sublabel: 'ایجاد تمرین رایگان یا ویژه دانشجویان',
      icon: Code2,
      visible: hasPermission('exercises:read'),
    },
    {
      href: '/admin/exercise-reviews',
      label: 'صف بازبینی تمرین‌ها',
      sublabel: 'بررسی کد دانشجویان و ثبت بازخورد',
      icon: ClipboardCheck,
      visible: hasPermission('exercise_reviews:read'),
    },
    {
      href: '/admin/content-reports',
      label: 'گزارش‌های محتوا',
      sublabel: 'بررسی خطاهای تایپی و کد در دروس',
      icon: Flag,
      visible: hasPermission('content_reports:read'),
    },
    {
      href: '/admin/sms',
      label: 'پیامک و کاوه‌نگار',
      sublabel: 'اعتبار حساب و الگوهای OTP',
      icon: MessageSquareText,
      visible: hasPermission('sms:read'),
    },
    {
      href: '/admin/orders',
      label: 'سفارش‌ها و پرداخت‌ها',
      sublabel: 'تراکنش‌های درگاه سامان',
      icon: ReceiptText,
      visible: hasPermission('orders:read'),
    },
    {
      href: '/admin/coupons',
      label: 'کدهای تخفیف',
      sublabel: 'کمپین‌ها و کدهای اختصاصی',
      icon: Tag,
      visible: hasPermission('coupons:read'),
    },
    {
      href: '/admin/users',
      label: 'مدیریت کاربران',
      sublabel: 'نقش‌ها، ثبت‌نام‌ها و نشست‌ها',
      icon: Users,
      visible: hasPermission('users:read'),
    },
    {
      href: '/admin/media',
      label: 'کتابخانه رسانه',
      sublabel: 'تصاویر، ویدیوها و فایل‌های درسی',
      icon: ImageIcon,
      visible: hasPermission('media:read'),
    },
    {
      href: '/admin/pages',
      label: 'صفحات سایت',
      sublabel: 'درباره ما، سوالات متداول و نقشه راه',
      icon: FileText,
      visible: hasPermission('pages:read'),
    },
    {
      href: '/admin/settings',
      label: 'تنظیمات عمومی سایت',
      sublabel: 'برندینگ، سئو و پیکربندی کلان',
      icon: Settings,
      visible: hasPermission('settings:read'),
    },
    {
      href: '/admin/revisions',
      label: 'تاریخچه نسخه‌ها',
      sublabel: 'مقایسه و بازیابی تغییرات محتوا',
      icon: History,
      visible: hasPermission('revisions:read'),
    },
  ].filter((item) => item.visible);

  return (
    <div className="space-y-6">
      {/* Header */}
      <AdminPageHeader
        title="داشبورد مدیریت تکا"
        description="مرکز کنترل لحظه‌ای دوره‌ها، تمرین‌ها، صف‌های بررسی، فروش و وضعیت سلامت سرویس"
        breadcrumbs={[{ label: 'داشبورد' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              isLoading={refreshing}
              onClick={() => void loadDashboard(true)}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              به‌روزرسانی
            </AdminButton>
            {hasPermission('exercises:manage') && (
              <Link
                href="/admin/exercises"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Code2 className="w-4 h-4 text-emerald-700" />
                <span>طرح تمرین جدید</span>
              </Link>
            )}
            {hasPermission('courses:create') && (
              <Link
                href="/admin/courses/new"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#042A1B] hover:bg-[#063b26] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 text-[#7AE36A]" />
                <span>ایجاد دوره جدید</span>
              </Link>
            )}
          </div>
        }
      />

      {/* Primary KPI Grid (4 clean high-signal cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Courses KPI */}
        <Link
          href="/admin/courses"
          className="group bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">دوره‌های آموزشی</span>
              <BookOpen className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-slate-950 tabular-nums">
                {formatPersianNumber(summary.courses.total)}
              </span>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                {formatPersianNumber(coursesPublishedPct)}٪ منتشر شده
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${coursesPublishedPct}%` }}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span className="text-slate-700 font-medium">
              {formatPersianNumber(summary.courses.published)} منتشر
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatPersianNumber(summary.courses.draft)} پیش‌نویس</span>
            <span aria-hidden="true">·</span>
            <span>{formatPersianNumber(summary.courses.archived)} بایگانی</span>
          </div>
        </Link>

        {/* Lessons & Chapters KPI */}
        <Link
          href="/admin/courses"
          className="group bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">جلسات و سرفصل‌ها</span>
              <Layers className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-slate-950 tabular-nums">
                {formatPersianNumber(summary.lessons.total)}{' '}
                <span className="text-sm font-semibold text-slate-500">جلسه</span>
              </span>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                {formatPersianNumber(lessonsPublishedPct)}٪ منتشر
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#042A1B] transition-all"
                style={{ width: `${lessonsPublishedPct}%` }}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span className="text-slate-700 font-medium">
              {formatPersianNumber(summary.chapters.total)} فصل
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatPersianNumber(summary.lessons.published)} منتشر</span>
            <span aria-hidden="true">·</span>
            <span>{formatPersianNumber(summary.lessons.draft)} پیش‌نویس</span>
          </div>
        </Link>

        {/* Sales (if permitted) OR Media Library KPI */}
        {summary.sales && hasPermission('orders:read') ? (
          <Link
            href="/admin/orders"
            className="group bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">فروش تأییدشده</span>
                <Banknote className="w-4 h-4 text-emerald-700" />
              </div>
              <div className="mt-2.5 text-xl font-extrabold text-slate-950 tabular-nums truncate">
                {formatToman(summary.sales.totalRevenueToman, { freeLabel: '۰ تومان' })}
              </div>
              <div className="mt-1.5 text-xs text-emerald-700 font-semibold tabular-nums">
                ماه جاری:{' '}
                {formatToman(summary.sales.currentMonthRevenueToman, { freeLabel: '۰ تومان' })}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span className="text-slate-700 font-medium">
                {formatPersianNumber(summary.sales.paidOrdersCount)} سفارش موفق
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatPersianNumber(pendingOrdersTotal)} در انتظار</span>
            </div>
          </Link>
        ) : (
          <Link
            href="/admin/media"
            className="group bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">کتابخانه رسانه</span>
                <ImageIcon className="w-4 h-4 text-emerald-700" />
              </div>
              <div className="mt-2.5 text-2xl font-extrabold text-slate-950 tabular-nums">
                {formatPersianNumber(summary.media.total)}{' '}
                <span className="text-sm font-semibold text-slate-500">فایل</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span dir="ltr" className="font-mono text-slate-700 font-medium">
                {formatBytes(summary.media.totalBytes)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatPersianNumber(summary.pages.published)} صفحه منتشر</span>
            </div>
          </Link>
        )}

        {/* Users KPI */}
        <Link
          href={hasPermission('users:read') ? '/admin/users' : '/admin'}
          className="group bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">کاربران پلتفرم</span>
              <Users className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-slate-950 tabular-nums">
                {formatPersianNumber(summary.users.total)}
              </span>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                {formatPersianNumber(usersActivePct)}٪ فعال
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-600 transition-all"
                style={{ width: `${usersActivePct}%` }}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span className="text-slate-700 font-medium">
              {formatPersianNumber(summary.users.active)} فعال
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatPersianNumber(summary.users.admins)} مدیر/ویرایشگر</span>
          </div>
        </Link>
      </div>

      {/* Operational Action Queue Strip */}
      {(canReadReviews || canReadReports || canReadExercises || hasPermission('orders:read')) && (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {canReadReviews && (
            <Link
              href="/admin/exercise-reviews"
              className={`rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors ${
                (reviewStats?.pendingCount ?? 0) > 0
                  ? 'bg-amber-50/60 border-amber-200 hover:border-amber-300'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-600">بازبینی تمرین دانشجویان</div>
                <div className="mt-1 text-lg font-extrabold text-slate-950 tabular-nums">
                  {formatPersianNumber(reviewStats?.pendingCount ?? 0)}{' '}
                  <span className="text-xs font-medium text-slate-500">در انتظار بررسی</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  {formatPersianNumber(reviewStats?.totalReviewedCount ?? 0)} بررسی‌شده ·{' '}
                  {formatPersianNumber(reviewStats?.needsRevisionCount ?? 0)} نیازمند اصلاح
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  (reviewStats?.pendingCount ?? 0) > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <ClipboardCheck className="w-5 h-5" />
              </div>
            </Link>
          )}

          {canReadReports && (
            <Link
              href="/admin/content-reports"
              className={`rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors ${
                (reportStats?.openCount ?? 0) > 0
                  ? 'bg-rose-50/50 border-rose-200 hover:border-rose-300'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-600">گزارش‌های محتوای دروس</div>
                <div className="mt-1 text-lg font-extrabold text-slate-950 tabular-nums">
                  {formatPersianNumber(reportStats?.openCount ?? 0)}{' '}
                  <span className="text-xs font-medium text-slate-500">گزارش باز</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  {formatPersianNumber(reportStats?.inProgressCount ?? 0)} در حال بررسی ·{' '}
                  {formatPersianNumber(reportStats?.resolvedCount ?? 0)} برطرف شده
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  (reportStats?.openCount ?? 0) > 0
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Flag className="w-5 h-5" />
              </div>
            </Link>
          )}

          {canReadExercises && (
            <Link
              href="/admin/exercises"
              className="rounded-xl border border-slate-200 bg-white hover:border-emerald-300 p-4 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-600">بانک تمرین‌های کدنویسی</div>
                <div className="mt-1 text-lg font-extrabold text-slate-950 tabular-nums">
                  {formatPersianNumber(totalExercisesCount ?? 0)}{' '}
                  <span className="text-xs font-medium text-slate-500">تمرین ثبت‌شده</span>
                </div>
                <div className="mt-1 text-[11px] text-emerald-700 font-medium">
                  مدیریت و طرح تمرین جدید
                </div>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Code2 className="w-5 h-5" />
              </div>
            </Link>
          )}

          {summary.sales && hasPermission('orders:read') && (
            <Link
              href="/admin/orders"
              className="rounded-xl border border-slate-200 bg-white hover:border-slate-300 p-4 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-600">تراکنش‌های در انتظار بررسی</div>
                <div className="mt-1 text-lg font-extrabold text-slate-950 tabular-nums">
                  {formatPersianNumber(pendingOrdersTotal)}{' '}
                  <span className="text-xs font-medium text-slate-500">سفارش</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  تخفیف‌ها: {formatToman(summary.sales.totalDiscountToman, { freeLabel: '۰ تومان' })}
                </div>
              </div>
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <ReceiptText className="w-5 h-5" />
              </div>
            </Link>
          )}
        </section>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Primary Content Column (2/3 width on desktop) */}
        <div className="xl:col-span-2 space-y-6 min-w-0">
          {/* Recently Updated Courses Table */}
          {canReadCourses && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">آخرین دوره‌های بروزرسانی‌شده</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    دسترسی سریع به ویرایش اطلاعات و مدیریت سرفصل‌ها
                  </p>
                </div>
                <Link
                  href="/admin/courses"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  <span>همه دوره‌ها</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentCourses.length === 0 ? (
                <div className="p-8">
                  <AdminEmptyState
                    title="هنوز دوره‌ای ثبت نشده است"
                    description="با ایجاد اولین دوره آموزشی، سرفصل‌ها و درس‌های آن در این بخش نمایش داده می‌شوند."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="px-4 py-3 font-semibold">عنوان دوره</th>
                        <th className="px-4 py-3 font-semibold">وضعیت</th>
                        <th className="px-4 py-3 font-semibold">قیمت</th>
                        <th className="px-4 py-3 font-semibold">آخرین بروزرسانی</th>
                        <th className="px-4 py-3 font-semibold text-left">مدیریت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentCourses.map((course) => (
                        <tr key={course.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3">
                            <Link
                              href={`/admin/courses/${course.id}`}
                              className="font-bold text-slate-900 hover:text-emerald-700 block truncate max-w-[240px]"
                            >
                              {course.title}
                            </Link>
                            <span className="font-mono text-[11px] text-slate-400" dir="ltr">
                              /{course.slug}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <PublicationStatusLabel status={course.status} />
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-700 tabular-nums">
                            {course.isFree || !course.price
                              ? 'رایگان'
                              : formatToman(course.price, { freeLabel: 'رایگان' })}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-500 tabular-nums">
                            {formatPersianDateTime(course.updatedAt)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-left">
                            <Link
                              href={`/admin/courses/${course.id}`}
                              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-semibold"
                            >
                              <span>ویرایش و سرفصل</span>
                              <ArrowUpLeft className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Recent Activity Audit Log Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">آخرین رویدادها و تغییرات</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  گزارش زنده تغییرات ثبت‌شده در سامانه ممیزی
                </p>
              </div>
              {hasPermission('audit:read') && (
                <Link
                  href="/admin/audit-logs"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  <span>همه گزارش‌ها</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            {recentLogs.length === 0 ? (
              <div className="p-8">
                <AdminEmptyState
                  title="هنوز رویدادی ثبت نشده است"
                  description="با ایجاد یا ویرایش دوره‌ها، تمرین‌ها، رسانه‌ها و تنظیمات، فعالیت‌ها اینجا ثبت می‌شوند."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="px-4 py-3 font-semibold">عملیات</th>
                      <th className="px-4 py-3 font-semibold">بخش</th>
                      <th className="px-4 py-3 font-semibold">خلاصه تغییر</th>
                      <th className="px-4 py-3 font-semibold">نقش</th>
                      <th className="px-4 py-3 font-semibold">نتیجه</th>
                      <th className="px-4 py-3 font-semibold">زمان</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentLogs.map((log) => {
                      const href = getResourceHref(log.resourceType, log.resourceId);
                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                            {AUDIT_ACTION_LABELS[log.action] || log.action}
                          </td>
                          <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                            {href ? (
                              <Link
                                href={href}
                                className="text-emerald-700 hover:underline font-medium"
                              >
                                {RESOURCE_TYPE_LABELS[log.resourceType] || log.resourceType}
                              </Link>
                            ) : (
                              <span>
                                {RESOURCE_TYPE_LABELS[log.resourceType] || log.resourceType}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                            {log.changeSummary || '—'}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {USER_ROLE_LABELS[log.actorRole] || log.actorRole}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <AuditResultLabel result={log.result} />
                          </td>
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap tabular-nums">
                            {formatPersianDateTime(log.createdAt)}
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

        {/* Side Rail (1/3 width on desktop) */}
        <div className="space-y-6 min-w-0">
          {/* Quick Admin Shortcuts */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">دسترسی سریع بخش‌ها</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ابزارهای پرکاربرد بر اساس سطح دسترسی شما
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {quickShortcuts.slice(0, 8).map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-emerald-700" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{item.sublabel}</div>
                      </div>
                    </div>
                    <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Infrastructure & Content Readiness */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">وضعیت زیرساخت و محتوا</h2>
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-slate-400" />
                  <span>پایگاه داده MongoDB</span>
                </span>
                <span
                  className={`font-bold ${
                    readiness?.database === 'connected' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {readiness?.database === 'connected' ? 'متصل و پایدار' : 'قطع'}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 tabular-nums">
                <span className="text-slate-600">صفحات منتشرشده سایت</span>
                <span className="font-bold text-slate-900">
                  {formatPersianNumber(summary.pages.published)} از{' '}
                  {formatPersianNumber(summary.pages.total)} ({formatPersianNumber(pagesPublishedPct)}
                  ٪)
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 tabular-nums">
                <span className="text-slate-600">فایل‌های کتابخانه رسانه</span>
                <span className="font-bold text-slate-900">
                  {formatPersianNumber(summary.media.total)} فایل
                </span>
              </div>

              <div className="flex items-center justify-between pt-1 tabular-nums">
                <span className="text-slate-600">حجم کل رسانه‌ها</span>
                <span className="font-mono font-bold text-slate-900" dir="ltr">
                  {formatBytes(summary.media.totalBytes)}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <AdminGuard requiredPermission="dashboard:read">
      <DashboardContent />
    </AdminGuard>
  );
}
