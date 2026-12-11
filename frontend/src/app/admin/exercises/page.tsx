'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ClipboardCheck,
  Code2,
  Edit3,
  ExternalLink,
  Filter,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AdminExerciseDto,
  EXERCISE_DIFFICULTIES,
  EXERCISE_REVIEW_MODES,
} from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import {
  ExerciseEditorModal,
  EXERCISE_SUBMISSION_TYPE_LABELS,
} from '../../../components/admin/exercises/ExerciseEditorModal';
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
import {
  AdminCourseDto,
  AdminCourseOutlineItem,
  PaginationMeta,
} from '../../../lib/admin/admin-types';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
} from '../../../lib/exercises-client';

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  limit: 20,
  totalItems: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function AdminExercisesPage() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('exercises:manage');

  // Courses, chapters & dependent lessons for filter dropdowns
  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterOutline, setFilterOutline] = useState<AdminCourseOutlineItem[]>([]);
  const [filterChapterId, setFilterChapterId] = useState('');
  const [filterLessonId, setFilterLessonId] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState('all');
  const [filterReviewMode, setFilterReviewMode] = useState('all');
  const [filterFreePreview, setFilterFreePreview] = useState('all');
  const [filterPublished, setFilterPublished] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  // Table state
  const [exercises, setExercises] = useState<AdminExerciseDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingMap, setTogglingMap] = useState<Record<string, boolean>>({});

  // Editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<AdminExerciseDto | null>(null);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<AdminExerciseDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Load courses once
  useEffect(() => {
    adminClient
      .listCourses({ limit: 100, sort: 'title', order: 'asc' })
      .then((res) => setCourses(res.items || []))
      .catch(() => {
        // Non-fatal
      });
  }, []);

  // Load dependent chapters & lessons when course filter changes
  useEffect(() => {
    if (!filterCourseId) {
      setFilterOutline([]);
      setFilterChapterId('');
      setFilterLessonId('');
      return;
    }
    let active = true;
    adminClient
      .getCourseOutline(filterCourseId)
      .then((outline) => {
        if (active) setFilterOutline(Array.isArray(outline) ? outline : []);
      })
      .catch(() => {
        if (active) setFilterOutline([]);
      });
    return () => {
      active = false;
    };
  }, [filterCourseId]);

  const selectedFilterChapter = filterOutline.find((ch) => ch.id === filterChapterId) || null;
  const visibleFilterLessons = selectedFilterChapter
    ? selectedFilterChapter.lessons
    : filterOutline.flatMap((ch) => ch.lessons);

  // Debounce search text
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listAllExercises({
        courseId: filterCourseId || undefined,
        lessonId: filterLessonId || undefined,
        difficulty: filterDifficulty !== 'all' ? filterDifficulty : undefined,
        reviewMode: filterReviewMode !== 'all' ? filterReviewMode : undefined,
        isFreePreview: filterFreePreview !== 'all' ? filterFreePreview : undefined,
        isPublished: filterPublished !== 'all' ? filterPublished : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 20,
      });
      setExercises(res.items || []);
      setPagination(res.pagination || DEFAULT_PAGINATION);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست تمرین‌ها');
    } finally {
      setLoading(false);
    }
  }, [
    filterCourseId,
    filterLessonId,
    filterDifficulty,
    filterReviewMode,
    filterFreePreview,
    filterPublished,
    debouncedSearch,
    page,
  ]);

  useEffect(() => {
    void loadExercises();
  }, [loadExercises]);

  const handleResetFilters = () => {
    setFilterCourseId('');
    setFilterChapterId('');
    setFilterLessonId('');
    setFilterDifficulty('all');
    setFilterReviewMode('all');
    setFilterFreePreview('all');
    setFilterPublished('all');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    filterCourseId ||
      filterChapterId ||
      filterLessonId ||
      filterDifficulty !== 'all' ||
      filterReviewMode !== 'all' ||
      filterFreePreview !== 'all' ||
      filterPublished !== 'all' ||
      debouncedSearch
  );

  const handleQuickToggle = async (
    ex: AdminExerciseDto,
    field: 'isFreePreview' | 'isPublished'
  ) => {
    if (!canManage) return;
    const toggleKey = `${ex.id}:${field}`;
    if (togglingMap[toggleKey]) return;

    const nextValue = !ex[field];
    setTogglingMap((prev) => ({ ...prev, [toggleKey]: true }));
    setExercises((prev) =>
      prev.map((item) => (item.id === ex.id ? { ...item, [field]: nextValue } : item))
    );

    try {
      const updated = await adminClient.updateExercise(ex.id, { [field]: nextValue });
      setExercises((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(
        field === 'isFreePreview'
          ? nextValue
            ? 'تمرین به حالت رایگان (دمو) تغییر یافت'
            : 'تمرین به حالت ویژه خریداران دوره تغییر یافت'
          : nextValue
            ? 'تمرین منتشر شد'
            : 'تمرین به حالت پیش‌نویس تغییر یافت'
      );
    } catch (err) {
      // Revert optimistic update
      setExercises((prev) =>
        prev.map((item) => (item.id === ex.id ? { ...item, [field]: ex[field] } : item))
      );
      toast.error('خطا در بروزرسانی وضعیت تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setTogglingMap((prev) => {
        const next = { ...prev };
        delete next[toggleKey];
        return next;
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminClient.deleteExercise(deleteTarget.id);
      toast.success('تمرین با موفقیت حذف شد');
      setDeleteTarget(null);
      await loadExercises();
    } catch (err) {
      toast.error('خطا در حذف تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminGuard requiredPermission="exercises:read">
      <div className="space-y-6">
        <AdminPageHeader
          title="طرح و مدیریت تمرین‌ها"
          description="مدیریت متمرکز تمرین‌های کدنویسی، تعیین تمرین‌های رایگان (دمو) برای جذب دانشجویان، راهنماهای مرحله‌ای و راه‌حل استاندارد."
          breadcrumbs={[
            { label: 'داشبورد', href: '/admin' },
            { label: 'طرح و مدیریت تمرین‌ها' },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton
                variant="outline"
                size="sm"
                onClick={() => void loadExercises()}
                icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              >
                بروزرسانی
              </AdminButton>
              {canManage && (
                <AdminButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingExercise(null);
                    setEditorOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  طرح تمرین جدید
                </AdminButton>
              )}
            </div>
          }
        />

        {/* Filters Bar */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Filter className="w-4 h-4 text-emerald-700" />
              <span>فیلتر و جستجوی تمرین‌ها</span>
              <span className="text-slate-400 font-normal tabular-nums">
                ({formatPersianNumber(pagination.totalItems)} تمرین)
              </span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:text-rose-900"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>پاک کردن فیلترها</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              <AdminInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="جستجو در عنوان یا خلاصه تمرین..."
                className="pr-9"
              />
            </div>

            {/* Course Filter */}
            <AdminSelect
              value={filterCourseId}
              onChange={(e) => {
                setFilterCourseId(e.target.value);
                setFilterChapterId('');
                setFilterLessonId('');
                setPage(1);
              }}
              aria-label="فیلتر دوره"
            >
              <option value="">همه دوره‌ها</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </AdminSelect>

            {/* Dependent Chapter Filter */}
            <AdminSelect
              value={filterChapterId}
              disabled={!filterCourseId || filterOutline.length === 0}
              onChange={(e) => {
                setFilterChapterId(e.target.value);
                setFilterLessonId('');
                setPage(1);
              }}
              aria-label="فیلتر فصل"
            >
              <option value="">
                {!filterCourseId
                  ? 'ابتدا دوره انتخاب کنید'
                  : filterOutline.length === 0
                    ? 'فصلی ثبت نشده'
                    : 'همه فصل‌های این دوره'}
              </option>
              {filterOutline.map((chapter, idx) => (
                <option key={chapter.id} value={chapter.id}>
                  {formatPersianNumber(chapter.order || idx + 1)}. {chapter.title} (
                  {formatPersianNumber(chapter.lessons.length)} جلسه)
                </option>
              ))}
            </AdminSelect>

            {/* Dependent Lesson Filter */}
            <AdminSelect
              value={filterLessonId}
              disabled={!filterCourseId || visibleFilterLessons.length === 0}
              onChange={(e) => {
                setFilterLessonId(e.target.value);
                setPage(1);
              }}
              aria-label="فیلتر جلسه"
            >
              <option value="">
                {!filterCourseId
                  ? 'ابتدا دوره و فصل انتخاب کنید'
                  : filterChapterId
                    ? 'همه جلسات این فصل'
                    : 'همه جلسات این دوره'}
              </option>
              {filterChapterId
                ? visibleFilterLessons.map((lesson, idx) => (
                    <option key={lesson.id} value={lesson.id}>
                      {formatPersianNumber(lesson.order || idx + 1)}. {lesson.title}
                    </option>
                  ))
                : filterOutline.map((chapter) => (
                    <optgroup key={chapter.id} label={chapter.title}>
                      {chapter.lessons.map((lesson) => (
                        <option key={lesson.id} value={lesson.id}>
                          {lesson.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
            </AdminSelect>

            {/* Difficulty Filter */}
            <AdminSelect
              value={filterDifficulty}
              onChange={(e) => {
                setFilterDifficulty(e.target.value);
                setPage(1);
              }}
              aria-label="فیلتر سطح سختی"
            >
              <option value="all">همه سطوح سختی</option>
              {EXERCISE_DIFFICULTIES.map((diff) => (
                <option key={diff} value={diff}>
                  سطح: {EXERCISE_DIFFICULTY_META[diff].label}
                </option>
              ))}
            </AdminSelect>

            {/* Review Mode Filter */}
            <AdminSelect
              value={filterReviewMode}
              onChange={(e) => {
                setFilterReviewMode(e.target.value);
                setPage(1);
              }}
              aria-label="فیلتر حالت ارزیابی"
            >
              <option value="all">همه حالت‌های ارزیابی</option>
              {EXERCISE_REVIEW_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {EXERCISE_REVIEW_MODE_META[mode].label}
                </option>
              ))}
            </AdminSelect>

            {/* Free / Paid Filter */}
            <AdminSelect
              value={filterFreePreview}
              onChange={(e) => {
                setFilterFreePreview(e.target.value);
                setPage(1);
              }}
              aria-label="فیلتر دسترسی رایگان یا پولی"
            >
              <option value="all">همه دسترسی‌ها (رایگان و پولی)</option>
              <option value="true">فقط تمرین‌های رایگان (دمو)</option>
              <option value="false">فقط ویژه خریداران دوره</option>
            </AdminSelect>

            {/* Publish Status Filter */}
            <AdminSelect
              value={filterPublished}
              onChange={(e) => {
                setFilterPublished(e.target.value);
                setPage(1);
              }}
              aria-label="فیلتر وضعیت انتشار"
            >
              <option value="all">همه وضعیت‌های انتشار</option>
              <option value="true">منتشر شده</option>
              <option value="false">پیش‌نویس (مخفی)</option>
            </AdminSelect>
          </div>
        </section>

        {/* Table Content */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>در حال بارگذاری تمرین‌ها...</span>
          </div>
        ) : error ? (
          <AdminErrorState message={error} onRetry={() => void loadExercises()} />
        ) : exercises.length === 0 ? (
          <AdminEmptyState
            title="تمرینی یافت نشد"
            description={
              hasActiveFilters
                ? 'با فیلترهای انتخاب‌شده تمرینی مطابقت ندارد. فیلترها را تغییر دهید یا تمرین جدیدی طرح کنید.'
                : 'هنوز هیچ تمرینی در پلتفرم ثبت نشده است. اولین تمرین عملی را ایجاد کنید.'
            }
            action={
              canManage ? (
                <AdminButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingExercise(null);
                    setEditorOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  طرح اولین تمرین
                </AdminButton>
              ) : undefined
            }
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-500">
                    <th className="py-3 px-4">عنوان تمرین</th>
                    <th className="py-3 px-4">دوره و درس</th>
                    <th className="py-3 px-4">سطح و نوع</th>
                    <th className="py-3 px-4 text-center">رایگان (دمو)</th>
                    <th className="py-3 px-4 text-center">وضعیت انتشار</th>
                    <th className="py-3 px-4 text-center">ارسال‌ها</th>
                    <th className="py-3 px-4 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {exercises.map((ex) => {
                    const diffMeta = EXERCISE_DIFFICULTY_META[ex.difficulty];
                    const modeMeta = EXERCISE_REVIEW_MODE_META[ex.reviewMode];
                    const togglingFree = Boolean(togglingMap[`${ex.id}:isFreePreview`]);
                    const togglingPub = Boolean(togglingMap[`${ex.id}:isPublished`]);

                    return (
                      <tr
                        key={ex.id}
                        className="hover:bg-slate-50/70 transition-colors align-top"
                      >
                        {/* Title & Summary */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <Code2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span className="font-bold text-slate-900 line-clamp-1">
                                {ex.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-2 leading-5">
                              {ex.summary}
                            </p>
                            <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-400 tabular-nums pt-0.5">
                              <span>ترتیب: {formatPersianNumber(ex.order)}</span>
                              <span className="inline-flex items-center gap-0.5">
                                <Lightbulb className="w-3 h-3 text-amber-500" />
                                {formatPersianNumber(ex.hints?.length || 0)} راهنما
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <ClipboardCheck className="w-3 h-3 text-emerald-600" />
                                {formatPersianNumber(ex.checklist?.length || 0)} چک‌لیست
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Course & Lesson */}
                        <td className="py-3.5 px-4 max-w-[220px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-slate-800 line-clamp-1">
                              {ex.courseTitle || 'دوره نامشخص'}
                            </div>
                            <Link
                              href={`/admin/lessons/${ex.lessonId}`}
                              className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-900 hover:underline"
                            >
                              <span className="line-clamp-1">
                                {ex.lessonTitle || 'مشاهده درس'}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </Link>
                          </div>
                        </td>

                        {/* Difficulty & Review Mode */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col items-start gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                              {diffMeta.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${modeMeta.className}`}
                            >
                              {modeMeta.shortLabel}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {EXERCISE_SUBMISSION_TYPE_LABELS[ex.submissionType]}
                            </span>
                          </div>
                        </td>

                        {/* Quick Toggle: isFreePreview */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <button
                              type="button"
                              role="switch"
                              disabled={!canManage || togglingFree}
                              aria-checked={ex.isFreePreview}
                              aria-label="تغییر وضعیت رایگان تمرین"
                              onClick={() => void handleQuickToggle(ex, 'isFreePreview')}
                              className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors disabled:opacity-50 ${
                                ex.isFreePreview ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                  ex.isFreePreview ? '-translate-x-5' : '-translate-x-1'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[10px] font-bold inline-flex items-center gap-0.5 ${
                                ex.isFreePreview ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {ex.isFreePreview ? (
                                <>
                                  <Sparkles className="w-3 h-3" />
                                  رایگان
                                </>
                              ) : (
                                'پولی'
                              )}
                            </span>
                          </div>
                        </td>

                        {/* Quick Toggle: isPublished */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <button
                              type="button"
                              role="switch"
                              disabled={!canManage || togglingPub}
                              aria-checked={ex.isPublished}
                              aria-label="تغییر وضعیت انتشار تمرین"
                              onClick={() => void handleQuickToggle(ex, 'isPublished')}
                              className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors disabled:opacity-50 ${
                                ex.isPublished ? 'bg-[#042A1B]' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                  ex.isPublished ? '-translate-x-5' : '-translate-x-1'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[10px] font-bold ${
                                ex.isPublished ? 'text-slate-700' : 'text-amber-700'
                              }`}
                            >
                              {ex.isPublished ? 'منتشرشده' : 'پیش‌نویس'}
                            </span>
                          </div>
                        </td>

                        {/* Submissions Count */}
                        <td className="py-3.5 px-4 text-center tabular-nums font-semibold text-slate-700">
                          {formatPersianNumber(ex.submissionsCount ?? 0)}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {canManage && (
                              <>
                                <AdminButton
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setEditingExercise(ex);
                                    setEditorOpen(true);
                                  }}
                                  icon={<Edit3 className="w-3.5 h-3.5" />}
                                >
                                  ویرایش
                                </AdminButton>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(ex)}
                                  title="حذف تمرین"
                                  className="p-2 rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50 transition-colors"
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
              <AdminPagination pagination={pagination} onPageChange={(nextPage) => setPage(nextPage)} />
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <ExerciseEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        editingExercise={editingExercise}
        defaultCourseId={filterCourseId}
        defaultLessonId={filterLessonId}
        courses={courses}
        onSaved={() => {
          void loadExercises();
        }}
      />

      {/* Delete Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={deleting}
        variant="danger"
        title="حذف تمرین"
        message={
          deleteTarget
            ? `آیا از حذف تمرین «${deleteTarget.title}» و تمام ارسال‌های دانشجویی مرتبط با آن اطمینان دارید؟ این عملیات غیرقابل بازگشت است.`
            : ''
        }
      />
    </AdminGuard>
  );
}
