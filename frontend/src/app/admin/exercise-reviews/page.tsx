'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import {
  AdminExerciseReviewQueueItemDto,
  AdminExerciseReviewStatsDto,
  EXERCISE_DIFFICULTIES,
  ExerciseDifficulty,
} from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import ExerciseReviewStudioModal from '../../../components/admin/exercises/ExerciseReviewStudioModal';
import {
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import { AdminInput, AdminSelect } from '../../../components/admin/ui/AdminFormFields';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient } from '../../../lib/admin/admin-client';
import {
  formatPersianDateTime,
  formatPersianNumber,
} from '../../../lib/admin/admin-formatters';
import { AdminCourseDto, PaginationMeta } from '../../../lib/admin/admin-types';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_STATUS_META,
} from '../../../lib/exercises-client';

type ReviewStatusFilter = 'submitted' | 'needs_revision' | 'approved' | 'all';
type DifficultyFilter = 'all' | ExerciseDifficulty;

const STATUS_TABS: { key: ReviewStatusFilter; label: string }[] = [
  { key: 'submitted', label: 'در انتظار بررسی' },
  { key: 'needs_revision', label: 'نیازمند اصلاح' },
  { key: 'approved', label: 'تایید شده' },
  { key: 'all', label: 'همه ارسال‌ها' },
];

function ExerciseReviewsQueueContent() {
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('exercise_reviews:manage');

  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('submitted');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [courseIdFilter, setCourseIdFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [page, setPage] = useState(1);

  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
  const [stats, setStats] = useState<AdminExerciseReviewStatsDto | null>(null);
  const [items, setItems] = useState<AdminExerciseReviewQueueItemDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!hasPermission('courses:read')) return;
    adminClient
      .listCourses({ limit: 100 })
      .then((res) => setCourses(res.items || []))
      .catch(() => setCourses([]));
  }, [hasPermission]);

  const loadStats = useCallback(async () => {
    try {
      const data = await adminClient.getExerciseReviewStats();
      setStats(data);
    } catch {
      // Non-blocking KPI refresh
    }
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listExerciseReviews({
        status: statusFilter,
        courseId: courseIdFilter || undefined,
        difficulty: difficultyFilter,
        q: debouncedQ || undefined,
        page,
        limit: 20,
        sort: 'latestSubmittedAt',
        order: sortOrder,
      });
      setItems(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری صف بازبینی تمرین‌ها');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, courseIdFilter, difficultyFilter, debouncedQ, page, sortOrder]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleRefreshAll = () => {
    void loadStats();
    void loadQueue();
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="صف بازبینی تمرین‌های دانشجویان"
        description="بررسی زنده کدهای ارسالی در محیط ایزوله، امتیازدهی سریع و ارسال بازخورد دقیق برای دانشجویان."
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'بازبینی تمرین‌ها' },
        ]}
        actions={
          <AdminButton
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            icon={<RefreshCw className="w-4 h-4" />}
          >
            بروزرسانی صف
          </AdminButton>
        }
      />

      {/* 4-Column KPI Strip */}
      <section aria-label="آمار صف بازبینی تمرین‌ها" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>در انتظار بررسی</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-950 tabular-nums">
            {stats ? formatPersianNumber(stats.pendingCount) : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
            <span>نیازمند اصلاح</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-rose-950 tabular-nums">
            {stats ? formatPersianNumber(stats.needsRevisionCount) : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>تایید شده امروز</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-950 tabular-nums">
            {stats ? formatPersianNumber(stats.approvedTodayCount) : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>کل بازبینی‌شده‌ها</span>
            <ClipboardCheck className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-950 tabular-nums">
            {stats ? formatPersianNumber(stats.totalReviewedCount) : '—'}
          </p>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="فیلتر وضعیت صف بازبینی"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#042A1B] text-white'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                  {tab.key === 'submitted' && stats && stats.pendingCount > 0 && (
                    <span
                      className={`mr-1.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        active ? 'bg-[#7AE36A] text-[#042A1B]' : 'bg-amber-200 text-amber-950'
                      }`}
                    >
                      {formatPersianNumber(stats.pendingCount)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <AdminInput
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="جستجوی دانشجو یا عنوان تمرین..."
              className="pr-9"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <AdminSelect
            aria-label="فیلتر دوره"
            value={courseIdFilter}
            onChange={(e) => {
              setCourseIdFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">همه دوره‌ها</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </AdminSelect>

          <AdminSelect
            aria-label="فیلتر سطح سختی"
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value as DifficultyFilter);
              setPage(1);
            }}
          >
            <option value="all">همه سطوح سختی</option>
            {EXERCISE_DIFFICULTIES.map((diff) => (
              <option key={diff} value={diff}>
                {EXERCISE_DIFFICULTY_META[diff].label}
              </option>
            ))}
          </AdminSelect>

          <AdminSelect
            aria-label="مرتب‌سازی صف"
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'asc' | 'desc');
              setPage(1);
            }}
          >
            <option value="asc">قدیمی‌ترین ارسال اول (نوبت صف)</option>
            <option value="desc">جدیدترین ارسال اول</option>
          </AdminSelect>
        </div>
      </div>

      {/* Queue List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={handleRefreshAll} />
      ) : items.length === 0 ? (
        <AdminEmptyState
          title={
            statusFilter === 'submitted'
              ? 'هیچ تمرینی در صف انتظار نیست!'
              : 'موردی با این فیلترها یافت نشد'
          }
          description={
            statusFilter === 'submitted'
              ? 'تمام تمرین‌های ارسال‌شده توسط دانشجویان بازبینی شده‌اند.'
              : 'فیلتر وضعیت، دوره یا سطح سختی را تغییر دهید.'
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4 font-bold">دانشجو</th>
                  <th className="py-3 px-4 font-bold">تمرین و درس</th>
                  <th className="py-3 px-4 font-bold">سطح سختی</th>
                  <th className="py-3 px-4 font-bold">نسخه / زمان ارسال</th>
                  <th className="py-3 px-4 font-bold">وضعیت / امتیاز</th>
                  <th className="py-3 px-4 font-bold text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const studentName =
                    [item.student.firstName, item.student.lastName].filter(Boolean).join(' ').trim() ||
                    item.student.maskedPhone;
                  const diffMeta = EXERCISE_DIFFICULTY_META[item.exercise.difficulty];
                  const statusMeta = EXERCISE_STATUS_META[item.status];
                  return (
                    <tr key={item.submissionId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{studentName}</div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5" dir="ltr">
                          {item.student.maskedPhone}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-slate-900 truncate">
                          {item.exercise.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.course.title} · {item.lesson.title}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                          {diffMeta.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <div className="font-bold text-slate-800">
                          نسخه {formatPersianNumber(item.currentRevision)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatPersianDateTime(item.latestSubmittedAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        {(typeof item.latestScore === 'number' ||
                          typeof item.latestRating === 'number') && (
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-600 tabular-nums">
                            {typeof item.latestScore === 'number' && (
                              <span className="font-bold text-emerald-800">
                                {formatPersianNumber(item.latestScore)}/۱۰۰
                              </span>
                            )}
                            {typeof item.latestRating === 'number' && (
                              <span className="inline-flex items-center gap-0.5 text-amber-500">
                                <Star className="w-3 h-3 fill-amber-400" />
                                <span className="text-slate-700 font-bold">
                                  {formatPersianNumber(item.latestRating)}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-left whitespace-nowrap">
                        <AdminButton
                          variant={item.status === 'submitted' ? 'primary' : 'outline'}
                          size="sm"
                          onClick={() => setActiveSubmissionId(item.submissionId)}
                          icon={<ArrowLeft className="w-3.5 h-3.5" />}
                        >
                          {item.status === 'submitted' ? 'بازبینی کد' : 'مشاهده / ویرایش'}
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-100">
            <AdminPagination pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}

      {/* 30-Second Code Review Studio Modal */}
      {activeSubmissionId && (
        <ExerciseReviewStudioModal
          submissionId={activeSubmissionId}
          canManage={canManage}
          onClose={() => setActiveSubmissionId(null)}
          onSubmissionReviewed={handleRefreshAll}
          onNavigateSubmission={(nextId) => setActiveSubmissionId(nextId)}
        />
      )}
    </div>
  );
}

export default function AdminExerciseReviewsPage() {
  return (
    <AdminGuard requiredPermission="exercise_reviews:read">
      <ExerciseReviewsQueueContent />
    </AdminGuard>
  );
}
