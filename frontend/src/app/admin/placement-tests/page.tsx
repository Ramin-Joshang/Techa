'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AdminPlacementTestDto, AdminRoadmapDto } from '@techa/shared';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Edit3,
  ExternalLink,
  EyeOff,
  Gift,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import PlacementTestFormModal from '../../../components/admin/placement/PlacementTestFormModal';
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
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import type { PaginationMeta } from '../../../lib/admin/admin-types';
import {
  adminPlacementClient,
  adminRoadmapsClient,
} from '../../../lib/roadmaps-placement-client';

function AdminPlacementTestsContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('placement:manage');

  const [roadmaps, setRoadmaps] = useState<AdminRoadmapDto[]>([]);
  const [tests, setTests] = useState<AdminPlacementTestDto[]>([]);
  const [roadmapFilter, setRoadmapFilter] = useState('');
  const [publishedFilter, setPublishedFilter] = useState<'all' | 'true' | 'false'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<AdminPlacementTestDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminPlacementTestDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    adminRoadmapsClient
      .listRoadmaps({ limit: 100 })
      .then((res) => setRoadmaps(res.items || []))
      .catch(() => {
        // Non-fatal
      });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminPlacementClient.listTests({
        page,
        limit: 20,
        q: debouncedSearch || undefined,
        roadmapId: roadmapFilter || undefined,
        isPublished: publishedFilter === 'all' ? undefined : publishedFilter === 'true',
      });
      setTests(res.items || []);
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
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست آزمون‌های تعیین سطح');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, roadmapFilter, publishedFilter]);

  useEffect(() => {
    void loadTests();
  }, [loadTests]);

  const handleTogglePublish = async (test: AdminPlacementTestDto) => {
    if (!canManage || togglingMap[test.id]) return;
    setTogglingMap((prev) => ({ ...prev, [test.id]: true }));
    try {
      const updated = await adminPlacementClient.updateTest(test.id, {
        isPublished: !test.isPublished,
      });
      setTests((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(updated.isPublished ? 'آزمون تعیین سطح منتشر شد.' : 'آزمون به پیش‌نویس تغییر یافت.');
    } catch (err) {
      toast.error(
        'تغییر وضعیت انتشار ناموفق بود',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setTogglingMap((prev) => ({ ...prev, [test.id]: false }));
    }
  };

  const handleDeleteTest = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminPlacementClient.deleteTest(deleteTarget.id);
      toast.success(`آزمون «${deleteTarget.title}» با موفقیت حذف شد.`);
      setDeleteTarget(null);
      await loadTests();
    } catch (err) {
      toast.error('حذف آزمون ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="مدیریت آزمون‌های تعیین سطح هوشمند"
        description="ایجاد آزمون‌های تعیین سطح متصل به نقشه‌های راه، مدیریت بانک سوالات skill-bucket، ایمپورت گروهی JSON و تحلیل تبدیل به خرید."
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'آزمون‌های تعیین سطح' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void loadTests()}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی
            </AdminButton>
            {canManage && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingTest(null);
                  setModalOpen(true);
                }}
                icon={<Plus className="w-4 h-4" />}
              >
                ایجاد آزمون تعیین سطح
              </AdminButton>
            )}
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <AdminInput
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو بر اساس عنوان یا اسلاگ..."
            className="pr-9"
          />
        </div>

        <AdminSelect
          value={roadmapFilter}
          onChange={(e) => {
            setRoadmapFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">همه نقشه‌های راه</option>
          {roadmaps.map((rm) => (
            <option key={rm.id} value={rm.id}>
              {rm.title}
            </option>
          ))}
        </AdminSelect>

        <AdminSelect
          value={publishedFilter}
          onChange={(e) => {
            setPublishedFilter(e.target.value as 'all' | 'true' | 'false');
            setPage(1);
          }}
        >
          <option value="all">همه وضعیت‌های انتشار</option>
          <option value="true">منتشرشده</option>
          <option value="false">پیش‌نویس</option>
        </AdminSelect>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span>در حال دریافت آزمون‌های تعیین سطح...</span>
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadTests()} />
      ) : tests.length === 0 ? (
        <AdminEmptyState
          title="آزمون تعیین سطحی ثبت نشده است"
          description={
            roadmaps.length === 0
              ? 'ابتدا یک نقشه راه در بخش «نقشه‌های راه یادگیری» بسازید و سپس آزمون تعیین سطح آن را تعریف کنید.'
              : 'اولین آزمون تعیین سطح هوشمند را بسازید و به یکی از نقشه‌های راه متصل کنید.'
          }
          icon={<Target className="w-6 h-6" />}
          action={
            canManage ? (
              roadmaps.length === 0 ? (
                <Link
                  href="/admin/roadmaps/new"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#042A1B] hover:bg-[#063b26] text-white px-4 py-2 text-xs font-semibold"
                >
                  <Compass className="w-4 h-4" />
                  <span>ساخت نقشه راه</span>
                </Link>
              ) : (
                <AdminButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingTest(null);
                    setModalOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  ایجاد اولین آزمون تعیین سطح
                </AdminButton>
              )
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {tests.map((test) => (
            <div
              key={test.id}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xs"
            >
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-bold text-slate-950">{test.title}</h2>
                  <button
                    type="button"
                    disabled={!canManage || togglingMap[test.id]}
                    onClick={() => void handleTogglePublish(test)}
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-lg border transition-colors ${
                      test.isPublished
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    {test.isPublished ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    <span>{test.isPublished ? 'منتشرشده' : 'پیش‌نویس'}</span>
                  </button>
                  <code dir="ltr" className="text-[11px] font-mono text-slate-500">
                    /{test.slug}
                  </code>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <Compass className="w-3.5 h-3.5 text-emerald-700" />
                    <span>نقشه راه: {test.roadmapTitle || '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ClipboardList className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {formatPersianNumber(test.activeQuestionsCount)} از{' '}
                      {formatPersianNumber(test.questionsCount)} سوال فعال
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    <span>{formatPersianNumber(test.attemptsCount)} شرکت‌کننده</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{formatPersianNumber(test.estimatedMinutes)} دقیقه</span>
                  </span>
                  {test.rewardCouponConfig?.enabled && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <Gift className="w-3.5 h-3.5" />
                      <span>
                        کد تخفیف {formatPersianNumber(test.rewardCouponConfig.discountPercent)}٪ (
                        {formatPersianNumber(test.rewardCouponConfig.validHours)} ساعت)
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href={`/admin/placement-tests/${test.id}/questions`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#042A1B] hover:bg-[#063b26] text-white px-3.5 py-2 text-xs font-semibold transition-colors"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-[#7AE36A]" />
                  <span>بانک سوالات ({formatPersianNumber(test.questionsCount)})</span>
                </Link>

                <Link
                  href={`/admin/placement-tests/${test.id}/analytics`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-semibold transition-colors"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>آنالیتیکس و تبدیل</span>
                </Link>

                {test.isPublished && (
                  <Link
                    href={`/placement/${test.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2.5 py-2 text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>مشاهده</span>
                  </Link>
                )}

                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTest(test);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2.5 py-2 text-xs font-medium"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>ویرایش</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(test)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 px-2.5 py-2 text-xs font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <AdminPagination pagination={pagination} onPageChange={(next) => setPage(next)} />
      )}

      <PlacementTestFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingTest={editingTest}
        roadmaps={roadmaps}
        defaultRoadmapId={roadmapFilter}
        onSaved={() => void loadTests()}
      />

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteTest()}
        title="حذف آزمون تعیین سطح"
        message={
          deleteTarget
            ? `آیا از حذف آزمون «${deleteTarget.title}» مطمئن هستید؟ تمامی سوالات و سوابق مرتبط بررسی و در صورت امکان حذف می‌شوند.`
            : ''
        }
        confirmLabel="حذف آزمون"
        isLoading={deleting}
        variant="danger"
      />
    </div>
  );
}

export default function AdminPlacementTestsPage() {
  return (
    <AdminGuard requiredPermission="placement:read">
      <AdminPlacementTestsContent />
    </AdminGuard>
  );
}
