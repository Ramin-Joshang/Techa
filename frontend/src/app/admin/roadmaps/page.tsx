'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AdminRoadmapDto } from '@techa/shared';
import {
  CheckCircle2,
  Clock,
  Compass,
  Edit3,
  ExternalLink,
  EyeOff,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Target,
  Trash2,
} from 'lucide-react';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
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
import { PLACEMENT_LEVEL_META, adminRoadmapsClient } from '../../../lib/roadmaps-placement-client';

function AdminRoadmapsContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('roadmaps:manage');

  const [roadmaps, setRoadmaps] = useState<AdminRoadmapDto[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [publishedFilter, setPublishedFilter] = useState<'all' | 'true' | 'false'>('all');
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
  const [deleteTarget, setDeleteTarget] = useState<AdminRoadmapDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadRoadmaps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminRoadmapsClient.listRoadmaps({
        page,
        limit: 20,
        q: debouncedSearch || undefined,
        isPublished: publishedFilter === 'all' ? undefined : publishedFilter === 'true',
      });
      setRoadmaps(res.items || []);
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
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست نقشه‌های راه');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, publishedFilter]);

  useEffect(() => {
    void loadRoadmaps();
  }, [loadRoadmaps]);

  const handleTogglePublish = async (rm: AdminRoadmapDto) => {
    if (!canManage || togglingMap[rm.id]) return;
    setTogglingMap((prev) => ({ ...prev, [rm.id]: true }));
    try {
      const updated = await adminRoadmapsClient.updateRoadmap(rm.id, {
        isPublished: !rm.isPublished,
      });
      setRoadmaps((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(
        updated.isPublished
          ? `نقشه راه «${updated.title}» منتشر شد.`
          : `نقشه راه «${updated.title}» به پیش‌نویس تغییر یافت.`
      );
    } catch (err) {
      toast.error(
        'تغییر وضعیت انتشار ناموفق بود',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setTogglingMap((prev) => ({ ...prev, [rm.id]: false }));
    }
  };

  const handleDeleteRoadmap = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminRoadmapsClient.deleteRoadmap(deleteTarget.id);
      toast.success(`نقشه راه «${deleteTarget.title}» با موفقیت حذف شد.`);
      setDeleteTarget(null);
      await loadRoadmaps();
    } catch (err) {
      toast.error('حذف نقشه راه ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="مدیریت نقشه‌های راه یادگیری"
        description="طراحی مسیرهای شغلی و مهارتی چندفازی، اتصال گره‌های مهارت به دوره‌های واقعی تکا و همگام‌سازی با آزمون‌های تعیین سطح."
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'نقشه‌های راه یادگیری' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void loadRoadmaps()}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی
            </AdminButton>
            {canManage && (
              <Link
                href="/admin/roadmaps/new"
                className="inline-flex items-center justify-center gap-2 rounded-lg font-medium min-h-[36px] px-3 py-1.5 text-xs bg-[#042A1B] hover:bg-[#063b26] text-white transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>ایجاد نقشه راه جدید</span>
              </Link>
            )}
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <AdminInput
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو بر اساس عنوان یا اسلاگ نقشه راه..."
            className="pr-9"
          />
        </div>

        <AdminSelect
          value={publishedFilter}
          onChange={(e) => {
            setPublishedFilter(e.target.value as 'all' | 'true' | 'false');
            setPage(1);
          }}
        >
          <option value="all">همه وضعیت‌های انتشار</option>
          <option value="true">فقط منتشرشده</option>
          <option value="false">فقط پیش‌نویس</option>
        </AdminSelect>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span>در حال دریافت نقشه‌های راه...</span>
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadRoadmaps()} />
      ) : roadmaps.length === 0 ? (
        <AdminEmptyState
          title="هنوز نقشه راهی ایجاد نشده است"
          description="اولین نقشه راه یادگیری را بسازید و مهارت‌های آن را به دوره‌های تکا متصل کنید."
          icon={<Compass className="w-6 h-6" />}
          action={
            canManage ? (
              <Link
                href="/admin/roadmaps/new"
                className="inline-flex items-center gap-2 rounded-lg bg-[#042A1B] hover:bg-[#063b26] text-white px-4 py-2 text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>ساخت اولین نقشه راه</span>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {roadmaps.map((rm) => {
            const levelLabel = PLACEMENT_LEVEL_META[rm.level]?.shortLabel || rm.level;
            return (
              <div
                key={rm.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-3.5 h-10 rounded-full shrink-0 mt-0.5"
                        style={{ backgroundColor: rm.accentColor || '#7AE36A' }}
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/admin/roadmaps/${rm.id}`}
                          className="text-base font-bold text-slate-950 hover:text-emerald-700 transition-colors block truncate"
                        >
                          {rm.title}
                        </Link>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                          <code dir="ltr" className="font-mono text-[11px] text-slate-600">
                            /{rm.slug}
                          </code>
                          <span>·</span>
                          <span>سطح {levelLabel}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canManage || togglingMap[rm.id]}
                      onClick={() => void handleTogglePublish(rm)}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 px-2.5 py-1 rounded-lg border transition-colors ${
                        rm.isPublished
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                      } disabled:opacity-60`}
                    >
                      {rm.isPublished ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span>{rm.isPublished ? 'منتشرشده' : 'پیش‌نویس'}</span>
                    </button>
                  </div>

                  {rm.subtitle && (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {rm.subtitle}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatPersianNumber(rm.phasesCount)} فاز</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Target className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatPersianNumber(rm.nodesCount)} گره مهارت</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatPersianNumber(rm.estimatedTotalHours)} ساعت</span>
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/roadmaps/${rm.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#042A1B] hover:bg-[#063b26] text-white px-3 py-1.5 text-xs font-semibold transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#7AE36A]" />
                      <span>ویرایشگر بصری فازها</span>
                    </Link>
                    {rm.isPublished && (
                      <Link
                        href={`/roadmaps/${rm.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2.5 py-1.5 text-xs font-medium"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>مشاهده</span>
                      </Link>
                    )}
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rm)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 px-2.5 py-1.5 text-xs font-medium transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <AdminPagination pagination={pagination} onPageChange={(next) => setPage(next)} />
      )}

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteRoadmap()}
        title="حذف نقشه راه"
        message={
          deleteTarget
            ? `آیا از حذف نقشه راه «${deleteTarget.title}» مطمئن هستید؟ در صورت اتصال به آزمون تعیین سطح فعال، ابتدا اتصال را بردارید.`
            : ''
        }
        confirmLabel="حذف نقشه راه"
        isLoading={deleting}
        variant="danger"
      />
    </div>
  );
}

export default function AdminRoadmapsPage() {
  return (
    <AdminGuard requiredPermission="roadmaps:read">
      <AdminRoadmapsContent />
    </AdminGuard>
  );
}
