'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { AdminExamDto, ExamType } from '@techa/shared';
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import AdminGuard, { AdminGuardLoadingSkeleton } from '../../../components/admin/auth/AdminGuard';
import ExamFormModal from '../../../components/admin/exams/ExamFormModal';
import { AdminInput, AdminSelect } from '../../../components/admin/ui/AdminFormFields';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient } from '../../../lib/admin/admin-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import type { AdminCourseDto, PaginationMeta } from '../../../lib/admin/admin-types';
import { adminExamsClient, EXAM_TYPE_META } from '../../../lib/exams-client';

function AdminExamsContent() {
  const searchParams = useSearchParams();
  const initialCourseId = searchParams?.get('courseId') || '';

  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('exams:manage');

  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
  const [filterCourseId, setFilterCourseId] = useState(initialCourseId);
  const [filterType, setFilterType] = useState<'all' | ExamType>('all');
  const [filterPublished, setFilterPublished] = useState<'all' | 'true' | 'false'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [exams, setExams] = useState<AdminExamDto[]>([]);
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
  const [togglingMap, setTogglingMap] = useState<Record<string, boolean>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<AdminExamDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminExamDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    adminClient
      .listCourses({ limit: 100, sort: 'title', order: 'asc' })
      .then((res) => setCourses(res.items || []))
      .catch(() => {
        // Non-fatal
      });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminExamsClient.listExams({
        page,
        limit: 20,
        courseId: filterCourseId || undefined,
        examType: filterType === 'all' ? undefined : filterType,
        isPublished: filterPublished === 'all' ? undefined : filterPublished === 'true',
        search: debouncedSearch || undefined,
      });
      setExams(res.items || []);
      const totalPages = Math.max(1, res.totalPages || 1);
      setPagination({
        page: res.page,
        limit: res.limit,
        totalItems: res.total,
        totalPages,
        hasNextPage: res.page < totalPages,
        hasPreviousPage: res.page > 1,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست آزمون‌ها');
    } finally {
      setLoading(false);
    }
  }, [page, filterCourseId, filterType, filterPublished, debouncedSearch]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const handleTogglePublish = async (exam: AdminExamDto) => {
    if (!canManage || togglingMap[exam.id]) return;
    setTogglingMap((prev) => ({ ...prev, [exam.id]: true }));
    try {
      const updated = await adminExamsClient.updateExam(exam.id, {
        isPublished: !exam.isPublished,
      });
      setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(updated.isPublished ? 'آزمون منتشر شد.' : 'آزمون به حالت پیش‌نویس تغییر یافت.');
    } catch (err) {
      toast.error(
        'تغییر وضعیت انتشار ناموفق بود',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setTogglingMap((prev) => ({ ...prev, [exam.id]: false }));
    }
  };

  const handleDeleteExam = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminExamsClient.deleteExam(deleteTarget.id);
      toast.success(`آزمون «${deleteTarget.title}» با موفقیت حذف شد.`);
      setDeleteTarget(null);
      await loadExams();
    } catch (err) {
      toast.error('حذف آزمون ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const resetFilters = () => {
    setFilterCourseId('');
    setFilterType('all');
    setFilterPublished('all');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    filterCourseId || filterType !== 'all' || filterPublished !== 'all' || debouncedSearch
  );

  const publishedCount = exams.filter((e) => e.isPublished).length;
  const totalQuestionsOnPage = exams.reduce((acc, e) => acc + (e.activeQuestionsCount || 0), 0);
  const totalParticipantsOnPage = exams.reduce((acc, e) => acc + (e.participantsCount || 0), 0);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="مدیریت آزمون‌ها و ارزیابی"
        description="ایجاد آزمون‌های پایان فصل و جامع دوره، مدیریت بانک سوالات، ورود گروهی JSON و تحلیل عملکرد دانشجویان."
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'آزمون‌ها و ارزیابی' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void loadExams()}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی
            </AdminButton>
            {canManage && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingExam(null);
                  setModalOpen(true);
                }}
                icon={<Plus className="w-4 h-4" />}
              >
                ساخت آزمون جدید
              </AdminButton>
            )}
          </div>
        }
      />

      {/* Quick KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">کل آزمون‌های فیلترشده</span>
          <p className="mt-1 text-xl font-black text-slate-900">
            {formatPersianNumber(pagination.totalItems)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">منتشرشده در این صفحه</span>
          <p className="mt-1 text-xl font-black text-emerald-700">
            {formatPersianNumber(publishedCount)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">سوالات فعال (این صفحه)</span>
          <p className="mt-1 text-xl font-black text-sky-700">
            {formatPersianNumber(totalQuestionsOnPage)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">شرکت‌کنندگان (این صفحه)</span>
          <p className="mt-1 text-xl font-black text-slate-900">
            {formatPersianNumber(totalParticipantsOnPage)}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <AdminInput
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="جستجو در عنوان یا توضیحات آزمون..."
              className="pr-9"
            />
          </div>

          <AdminSelect
            aria-label="فیلتر دوره"
            value={filterCourseId}
            onChange={(e) => {
              setFilterCourseId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">همه دوره‌ها</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </AdminSelect>

          <AdminSelect
            aria-label="فیلتر نوع آزمون"
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value as 'all' | ExamType);
              setPage(1);
            }}
          >
            <option value="all">همه انواع آزمون</option>
            <option value="chapter">آزمون پایان فصل</option>
            <option value="final">آزمون جامع دوره</option>
          </AdminSelect>

          <AdminSelect
            aria-label="فیلتر وضعیت انتشار"
            value={filterPublished}
            onChange={(e) => {
              setFilterPublished(e.target.value as 'all' | 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="true">منتشرشده</option>
            <option value="false">پیش‌نویس</option>
          </AdminSelect>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>پاک کردن فیلترها</span>
            </button>
          </div>
        )}
      </div>

      {/* Exams Table */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span>در حال دریافت آزمون‌ها...</span>
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadExams()} />
      ) : exams.length === 0 ? (
        <AdminEmptyState
          icon={<Award className="w-6 h-6" />}
          title={hasActiveFilters ? 'آزمونی با این فیلترها پیدا نشد' : 'هنوز هیچ آزمونی ثبت نشده است'}
          description={
            hasActiveFilters
              ? 'فیلترهای جستجو را تغییر دهید یا پاک کنید.'
              : 'اولین آزمون پایان فصل یا آزمون جامع دوره‌های خود را ایجاد کنید.'
          }
          action={
            canManage ? (
              <AdminButton
                variant="primary"
                onClick={() => {
                  setEditingExam(null);
                  setModalOpen(true);
                }}
                icon={<Plus className="w-4 h-4" />}
              >
                ساخت اولین آزمون
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <tr>
                  <th className="py-3 px-4">آزمون و دوره</th>
                  <th className="py-3 px-4">نوع</th>
                  <th className="py-3 px-4">قوانین</th>
                  <th className="py-3 px-4">بانک سوال</th>
                  <th className="py-3 px-4">شرکت‌کنندگان</th>
                  <th className="py-3 px-4">وضعیت</th>
                  <th className="py-3 px-4 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((exam) => {
                  const typeMeta = EXAM_TYPE_META[exam.examType];
                  const isToggling = Boolean(togglingMap[exam.id]);

                  return (
                    <tr key={exam.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 min-w-[230px]">
                        <div className="font-bold text-slate-900 leading-snug">{exam.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">
                            {exam.courseTitle || 'دوره'}
                          </span>
                          {exam.chapterTitle && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span>فصل: {exam.chapterTitle}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.shortLabel}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                        <div className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{formatPersianNumber(exam.durationMinutes)} دقیقه</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          حد نصاب {formatPersianNumber(exam.passingScorePercent)}٪ ·{' '}
                          {exam.maxAttempts === 0
                            ? 'تلاش نامحدود'
                            : `${formatPersianNumber(exam.maxAttempts)} تلاش`}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatPersianNumber(exam.activeQuestionsCount)} سوال فعال
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {exam.drawCount
                            ? `انتخاب ${formatPersianNumber(exam.drawCount)} از ${formatPersianNumber(exam.questionsCount)}`
                            : `کل بانک: ${formatPersianNumber(exam.questionsCount)}`}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <div className="inline-flex items-center gap-1 font-bold text-slate-900">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>{formatPersianNumber(exam.participantsCount)} نفر</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatPersianNumber(exam.attemptsCount)} تلاش ثبت‌شده
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => void handleTogglePublish(exam)}
                            disabled={isToggling}
                            title="تغییر وضعیت انتشار"
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              exam.isPublished
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            }`}
                          >
                            {isToggling ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : exam.isPublished ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{exam.isPublished ? 'منتشرشده' : 'پیش‌نویس'}</span>
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              exam.isPublished ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {exam.isPublished ? 'منتشرشده' : 'پیش‌نویس'}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-left">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/exams/${exam.id}/questions`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-800 transition-colors"
                          >
                            <ClipboardList className="w-3.5 h-3.5 text-emerald-700" />
                            <span>سوالات</span>
                          </Link>

                          <Link
                            href={`/admin/exams/${exam.id}/analytics`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-800 transition-colors"
                          >
                            <BarChart3 className="w-3.5 h-3.5 text-sky-700" />
                            <span>تحلیل</span>
                          </Link>

                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingExam(exam);
                                  setModalOpen(true);
                                }}
                                title="ویرایش تنظیمات آزمون"
                                aria-label="ویرایش تنظیمات آزمون"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(exam)}
                                title="حذف آزمون"
                                aria-label="حذف آزمون"
                                className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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
            <AdminPagination pagination={pagination} onPageChange={(next) => setPage(next)} />
          </div>
        </div>
      )}

      {/* Create / Edit Exam Modal */}
      <ExamFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingExam={editingExam}
        courses={courses}
        defaultCourseId={filterCourseId}
        onSaved={() => void loadExams()}
      />

      {/* Delete Exam Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteExam()}
        title="حذف آزمون"
        message={`آیا از حذف کامل آزمون «${deleteTarget?.title || ''}» مطمئن هستید؟ تمامی سوالات بانک و تاریخچه تلاش‌های این آزمون نیز حذف خواهند شد.`}
        confirmLabel="حذف کامل آزمون"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
}

export default function AdminExamsPage() {
  return (
    <AdminGuard requiredPermission="exams:read">
      <Suspense fallback={<AdminGuardLoadingSkeleton />}>
        <AdminExamsContent />
      </Suspense>
    </AdminGuard>
  );
}
