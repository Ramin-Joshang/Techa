'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { AdminExamAnalyticsDto } from '@techa/shared';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Gift,
  Loader2,
  RefreshCw,
  Search,
  Target,
  Users,
  XCircle,
} from 'lucide-react';
import AdminGuard from '../../../../../components/admin/auth/AdminGuard';
import GrantExtraAttemptModal from '../../../../../components/admin/exams/GrantExtraAttemptModal';
import { AdminInput, AdminSelect } from '../../../../../components/admin/ui/AdminFormFields';
import {
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AdminPagination,
} from '../../../../../components/admin/ui/AdminPrimitives';
import { useAdminAuth } from '../../../../../context/AdminAuthContext';
import { formatPersianNumber } from '../../../../../lib/admin/admin-formatters';
import type { PaginationMeta } from '../../../../../lib/admin/admin-types';
import {
  adminExamsClient,
  EXAM_QUESTION_TYPE_LABELS,
  EXAM_TYPE_META,
  formatExamDurationSeconds,
  formatJalaliDateTime,
  formatPersianNumber as formatExamDecimal,
} from '../../../../../lib/exams-client';

function AdminExamAnalyticsContent() {
  const params = useParams<{ examId: string }>();
  const examId = params?.examId || '';

  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('exams:manage');

  const [analytics, setAnalytics] = useState<AdminExamAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [passedFilter, setPassedFilter] = useState<'all' | 'true' | 'false'>('all');
  const [page, setPage] = useState(1);

  const [grantTarget, setGrantTarget] = useState<{
    userId: string;
    studentName: string;
    studentPhoneMasked: string;
    currentExtraAttempts: number;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadAnalytics = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminExamsClient.getAnalytics(examId, {
        page,
        limit: 20,
        search: debouncedSearch || undefined,
        passed: passedFilter === 'all' ? undefined : passedFilter === 'true',
      });
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت آمار و تحلیل آزمون');
    } finally {
      setLoading(false);
    }
  }, [examId, page, debouncedSearch, passedFilter]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (loading && !analytics) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
        <span>در حال محاسبه آمار و تحلیل‌های آزمون...</span>
      </div>
    );
  }

  if (error && !analytics) {
    return <AdminErrorState message={error} onRetry={() => void loadAnalytics()} />;
  }

  if (!analytics) return null;

  const { exam, kpis, hardestQuestions, attempts } = analytics;
  const totalPages = Math.max(1, attempts.totalPages || 1);
  const paginationMeta: PaginationMeta = {
    page: attempts.page,
    limit: attempts.limit,
    totalItems: attempts.total,
    totalPages,
    hasNextPage: attempts.page < totalPages,
    hasPreviousPage: attempts.page > 1,
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`تحلیل و نتایج: ${exam.title}`}
        description={`${EXAM_TYPE_META[exam.examType].label} — دوره ${exam.courseTitle} · حد نصاب قبولی ${formatPersianNumber(exam.passingScorePercent)}٪`}
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'آزمون‌ها', href: '/admin/exams' },
          { label: exam.title },
          { label: 'تحلیل و شرکت‌کنندگان' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/exams/${exam.id}/questions`}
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

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Users className="w-4 h-4 text-emerald-700" />
            <span>شرکت‌کنندگان یکتا</span>
          </div>
          <p className="text-xl font-black text-slate-900">
            {formatPersianNumber(kpis.uniqueParticipants)} نفر
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Award className="w-4 h-4 text-sky-700" />
            <span>کل تلاش‌های ثبت‌شده</span>
          </div>
          <p className="text-xl font-black text-slate-900">
            {formatPersianNumber(kpis.totalSubmittedAttempts)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>نرخ قبولی</span>
          </div>
          <p className="text-xl font-black text-emerald-700">
            {formatExamDecimal(kpis.passRatePercent, 1)}٪
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Target className="w-4 h-4 text-sky-600" />
            <span>میانگین نمره</span>
          </div>
          <p className="text-xl font-black text-sky-700">
            {formatExamDecimal(kpis.averageScorePercent, 1)}٪
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Clock className="w-4 h-4 text-slate-500" />
            <span>میانگین زمان</span>
          </div>
          <p className="text-base font-extrabold text-slate-900 pt-1">
            {formatExamDurationSeconds(kpis.averageTimeSeconds)}
          </p>
        </div>
      </section>

      {/* Hardest Questions Panel */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4.5 h-4.5 text-amber-600" />
              <span>دشوارترین سوالات آزمون (کمترین نرخ پاسخ صحیح)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              سوالاتی که بیشترین خطا را میان دانشجویان داشته‌اند؛ مناسب برای بازنگری درس یا متن سوال.
            </p>
          </div>
        </div>

        {hardestQuestions.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            هنوز داده کافی از تلاش‌های ثبت‌شده برای تحلیل دشواری سوالات وجود ندارد.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {hardestQuestions.map((hq, idx) => {
              const isCritical = hq.accuracyPercent < 40;
              const isMid = hq.accuracyPercent >= 40 && hq.accuracyPercent < 70;
              const barColor = isCritical
                ? 'bg-rose-500'
                : isMid
                  ? 'bg-amber-500'
                  : 'bg-emerald-600';
              const textColor = isCritical
                ? 'text-rose-700'
                : isMid
                  ? 'text-amber-700'
                  : 'text-emerald-700';

              return (
                <div
                  key={hq.questionId}
                  className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-mono font-bold text-slate-700 tabular-nums">
                        #{formatPersianNumber(idx + 1)}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-semibold">
                        {EXAM_QUESTION_TYPE_LABELS[hq.type]}
                      </span>
                      {hq.lessonTitle && (
                        <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                          <BookOpen className="w-3 h-3" />
                          <span>{hq.lessonTitle}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2">
                      {hq.prompt}
                    </p>
                  </div>

                  <div className="md:w-56 shrink-0 space-y-1.5 tabular-nums">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        {formatPersianNumber(hq.correctAnswers)} از{' '}
                        {formatPersianNumber(hq.totalAnswers)} صحیح
                      </span>
                      <span className={`font-extrabold ${textColor}`}>
                        {formatExamDecimal(hq.accuracyPercent, 1)}٪
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, Math.max(0, hq.accuracyPercent))}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Searchable Student Attempts Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4.5 h-4.5 text-emerald-700" />
            <span>تاریخچه شرکت‌کنندگان و کارنامه‌ها</span>
          </h2>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <AdminInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="جستجوی نام یا موبایل دانشجو..."
                className="pr-9"
              />
            </div>

            <AdminSelect
              aria-label="فیلتر نتیجه آزمون"
              value={passedFilter}
              onChange={(e) => {
                setPassedFilter(e.target.value as 'all' | 'true' | 'false');
                setPage(1);
              }}
              className="sm:w-40"
            >
              <option value="all">همه نتایج</option>
              <option value="true">فقط قبول‌شده‌ها</option>
              <option value="false">فقط مردودها</option>
            </AdminSelect>
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>در حال بروزرسانی جدول...</span>
          </div>
        ) : attempts.items.length === 0 ? (
          <div className="p-8">
            <AdminEmptyState
              icon={<Users className="w-6 h-6" />}
              title="هیچ تلاشی یافت نشد"
              description={
                debouncedSearch || passedFilter !== 'all'
                  ? 'نتیجه‌ای با این فیلتر جستجو پیدا نشد.'
                  : 'هنوز هیچ دانشجویی در این آزمون شرکت نکرده است.'
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">دانشجو</th>
                    <th className="py-3 px-4">تلاش</th>
                    <th className="py-3 px-4">نمره</th>
                    <th className="py-3 px-4">نتیجه</th>
                    <th className="py-3 px-4">مدت زمان</th>
                    <th className="py-3 px-4">تاریخ ثبت</th>
                    <th className="py-3 px-4 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {attempts.items.map((row) => {
                    const isInProgress = row.status === 'in_progress';
                    return (
                      <tr key={row.attemptId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{row.studentName}</div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="text-[11px] font-mono text-slate-500" dir="ltr">
                              {row.studentPhoneMasked}
                            </span>
                            {row.extraAttemptsGranted > 0 && (
                              <span className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                +{formatPersianNumber(row.extraAttemptsGranted)} فرصت اضافه
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-700">
                          تلاش {formatPersianNumber(row.attemptNumber)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isInProgress ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <div>
                              <span
                                className={`font-extrabold ${
                                  row.passed ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {formatExamDecimal(row.scorePercent, 1)}٪
                              </span>
                              <span className="block text-[11px] text-slate-400">
                                {formatExamDecimal(row.earnedPoints, 2)} از{' '}
                                {formatExamDecimal(row.totalPoints, 2)}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isInProgress ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              <Clock className="w-3 h-3" />
                              <span>در حال برگزاری</span>
                            </span>
                          ) : row.passed ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>قبول‌شده</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                              <XCircle className="w-3 h-3" />
                              <span>
                                {row.autoSubmittedByTimeout ? 'مردود (اتمام زمان)' : 'مردود'}
                              </span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                          {isInProgress
                            ? '—'
                            : formatExamDurationSeconds(row.timeSpentSeconds)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                          {formatJalaliDateTime(row.submittedAt || row.startedAt)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-left">
                          <div className="inline-flex items-center gap-1.5">
                            {!isInProgress && (
                              <Link
                                href={`/exams/attempts/${row.attemptId}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-800 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>مشاهده کارنامه</span>
                              </Link>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() =>
                                  setGrantTarget({
                                    userId: row.userId,
                                    studentName: row.studentName,
                                    studentPhoneMasked: row.studentPhoneMasked,
                                    currentExtraAttempts: row.extraAttemptsGranted,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
                              >
                                <Gift className="w-3.5 h-3.5" />
                                <span>فرصت اضافه</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 pb-4">
              <AdminPagination pagination={paginationMeta} onPageChange={(next) => setPage(next)} />
            </div>
          </>
        )}
      </section>

      {/* Grant Extra Attempt Modal */}
      <GrantExtraAttemptModal
        open={Boolean(grantTarget)}
        onClose={() => setGrantTarget(null)}
        examId={exam.id}
        student={grantTarget}
        onGranted={() => void loadAnalytics()}
      />
    </div>
  );
}

export default function AdminExamAnalyticsPage() {
  return (
    <AdminGuard requiredPermission="exams:read">
      <AdminExamAnalyticsContent />
    </AdminGuard>
  );
}
