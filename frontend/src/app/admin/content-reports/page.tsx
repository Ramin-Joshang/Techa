'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Flag,
  Inbox,
  MessageSquare,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AdminContentReportStatsDto,
  ContentReportCategory,
  ContentReportItemDto,
  ContentReportStatus,
} from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient, getAdminErrorMessage } from '../../../lib/admin/admin-client';
import { formatPersianDateTime, formatPersianNumber } from '../../../lib/admin/admin-formatters';
import { PaginationMeta } from '../../../lib/admin/admin-types';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminModal,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';

const CATEGORY_LABELS: Record<ContentReportCategory, { label: string; badgeClass: string }> = {
  typo: {
    label: 'غلط تایپی',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  outdated_code: {
    label: 'آپدیت / خطای کد',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  needs_simplification: {
    label: 'نیاز به ساده‌سازی و بازنویسی',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  broken_example: {
    label: 'مثال / خروجی نامنطبق',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  other: {
    label: 'سایر پیشنهادها',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

const STATUS_LABELS: Record<
  ContentReportStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  open: {
    label: 'باز (در انتظار بررسی)',
    dotClass: 'bg-rose-600',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  in_progress: {
    label: 'در حال اصلاح',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  resolved: {
    label: 'حل‌شده',
    dotClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  dismissed: {
    label: 'ردشده',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

function AdminContentReportsContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();

  const canRead = hasPermission('content_reports:read');
  const canManage = hasPermission('content_reports:manage');

  const [stats, setStats] = useState<AdminContentReportStatsDto | null>(null);
  const [items, setItems] = useState<ContentReportItemDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Review / Update modal
  const [selectedReport, setSelectedReport] = useState<ContentReportItemDto | null>(null);
  const [editStatus, setEditStatus] = useState<ContentReportStatus>('open');
  const [editAdminNote, setEditAdminNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<ContentReportItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadData = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const [statsRes, listRes] = await Promise.all([
        adminClient.getContentReportStats(),
        adminClient.listContentReports({
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          q: debouncedQuery || undefined,
          page,
          limit: 20,
        }),
      ]);
      setStats(statsRes);
      setItems(listRes.items || []);
      setPagination(listRes.pagination);
    } catch (err) {
      setError(getAdminErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canRead, statusFilter, categoryFilter, debouncedQuery, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const notifySidebarBadge = () => {
    window.dispatchEvent(new Event('techa:admin-content-reports-updated'));
  };

  const openManageModal = (report: ContentReportItemDto) => {
    setSelectedReport(report);
    setEditStatus(report.status);
    setEditAdminNote(report.adminNote || '');
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !selectedReport) return;
    setSaving(true);
    try {
      await adminClient.updateContentReport(selectedReport.id, {
        status: editStatus,
        adminNote: editAdminNote.trim() || null,
      });
      toast.success('وضعیت گزارش محتوا با موفقیت به‌روزرسانی شد.');
      setSelectedReport(null);
      await loadData();
      notifySidebarBadge();
    } catch (err) {
      toast.error('خطا در ذخیره وضعیت گزارش', getAdminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReport = async () => {
    if (!canManage || !deleteTarget) return;
    setDeleting(true);
    try {
      await adminClient.deleteContentReport(deleteTarget.id);
      toast.success('گزارش با موفقیت حذف شد.');
      setDeleteTarget(null);
      await loadData();
      notifySidebarBadge();
    } catch (err) {
      toast.error('خطا در حذف گزارش', getAdminErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!canRead) {
    return (
      <AdminErrorState
        title="عدم دسترسی"
        message="شما مجوز مشاهده صف گزارش‌های محتوا را ندارید."
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="صف بررسی گزارش‌های محتوا"
        description="گزارش‌های سریع کاربران درباره غلط‌های تایپی، کدهای قدیمی یا نیاز به ساده‌سازی دروس را بررسی و مستقیم در ویرایشگر درس اصلاح کنید."
        breadcrumbs={[{ label: 'داشبورد', href: '/admin' }, { label: 'گزارش‌های محتوا' }]}
        actions={
          <AdminButton
            variant="outline"
            onClick={loadData}
            isLoading={loading}
            icon={<RefreshCw className="w-4 h-4" />}
          >
            بروزرسانی
          </AdminButton>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('');
            setPage(1);
          }}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            statusFilter === '' ? 'border-[#042A1B] ring-1 ring-[#042A1B]' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">مجموع گزارش‌ها</span>
            <Inbox className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 tabular-nums">
            {formatPersianNumber(stats?.total ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('open');
            setPage(1);
          }}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            statusFilter === 'open' ? 'border-rose-600 ring-1 ring-rose-600' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rose-700">باز (در انتظار بررسی)</span>
            <Flag className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.openCount ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('in_progress');
            setPage(1);
          }}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            statusFilter === 'in_progress'
              ? 'border-amber-500 ring-1 ring-amber-500'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-700">در حال اصلاح</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.inProgressCount ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('resolved');
            setPage(1);
          }}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            statusFilter === 'resolved'
              ? 'border-emerald-600 ring-1 ring-emerald-600'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-700">حل‌شده</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.resolvedCount ?? 0)}
          </div>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در متن گزارش، یادداشت مدیر یا آدرس صفحه..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="open">باز (در انتظار بررسی)</option>
          <option value="in_progress">در حال اصلاح</option>
          <option value="resolved">حل‌شده</option>
          <option value="dismissed">ردشده</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
        >
          <option value="">همه دسته‌بندی‌ها</option>
          <option value="typo">غلط تایپی</option>
          <option value="outdated_code">آپدیت / خطای کد</option>
          <option value="needs_simplification">نیاز به ساده‌سازی و بازنویسی</option>
          <option value="broken_example">مثال / خروجی نامنطبق</option>
          <option value="other">سایر پیشنهادها</option>
        </select>
      </div>

      {/* Reports List */}
      {error ? (
        <AdminErrorState message={error} onRetry={loadData} />
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="گزارشی برای نمایش وجود ندارد"
          description="با فیلترهای فعلی هیچ گزارش محتوایی ثبت نشده است."
        />
      ) : (
        <div className="space-y-3">
          {items.map((report) => {
            const cat = CATEGORY_LABELS[report.category] || CATEGORY_LABELS.other;
            const st = STATUS_LABELS[report.status] || STATUS_LABELS.open;

            return (
              <div
                key={report.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${cat.badgeClass}`}
                      >
                        {cat.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${st.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                        <span>{st.label}</span>
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatPersianDateTime(report.createdAt)}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                      <span>{report.courseTitle}</span>
                      <span className="text-slate-400">/</span>
                      <span className="text-emerald-800">{report.lessonTitle}</span>
                    </div>
                  </div>

                  {/* Direct Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/admin/lessons/${report.lessonId}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#042A1B] hover:bg-[#063b26] text-white text-xs font-bold transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>باز کردن ویرایشگر همین درس</span>
                    </Link>

                    {report.pageUrl && (
                      <Link
                        href={report.pageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>مشاهده درس</span>
                      </Link>
                    )}

                    {canManage && (
                      <>
                        <AdminButton
                          variant="outline"
                          size="sm"
                          onClick={() => openManageModal(report)}
                          icon={<MessageSquare className="w-3.5 h-3.5" />}
                        >
                          وضعیت و یادداشت
                        </AdminButton>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(report)}
                          title="حذف گزارش"
                          className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Selected Snippet if captured */}
                {report.selectedSnippet && (
                  <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 px-3.5 py-2 text-xs text-amber-950">
                    <span className="font-bold text-amber-800 ml-1.5">متن انتخاب‌شده:</span>
                    <span className="italic">«{report.selectedSnippet}»</span>
                  </div>
                )}

                {/* User Description */}
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap bg-slate-50/80 border border-slate-100 rounded-lg p-3.5">
                  {report.description}
                </p>

                {/* Admin Note & Reporter Meta */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      گزارش‌دهنده:{' '}
                      <strong className="text-slate-700">
                        {report.reporterName || report.reporterPhoneMasked || 'کاربر مهمان'}
                      </strong>
                    </span>
                    {report.resolvedAt && (
                      <span>
                        رسیدگی‌شده در{' '}
                        <strong className="text-slate-700">
                          {formatPersianDateTime(report.resolvedAt)}
                        </strong>
                        {report.resolvedByName ? ` توسط ${report.resolvedByName}` : ''}
                      </span>
                    )}
                  </div>

                  {report.adminNote && (
                    <div className="text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md max-w-md truncate">
                      یادداشت مدیر: {report.adminNote}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <AdminPagination pagination={pagination} onPageChange={(p) => setPage(p)} />
        </div>
      )}

      {/* STATUS & ADMIN NOTE MODAL */}
      <AdminModal
        open={!!selectedReport}
        onClose={() => setSelectedReport(null)}
        title="رسیدگی به گزارش محتوا"
        description={
          selectedReport
            ? `${selectedReport.courseTitle} — ${selectedReport.lessonTitle}`
            : undefined
        }
        maxWidthClass="max-w-lg"
        footer={
          <>
            <AdminButton variant="outline" onClick={() => setSelectedReport(null)} disabled={saving}>
              انصراف
            </AdminButton>
            <AdminButton variant="primary" isLoading={saving} onClick={handleSaveReport}>
              ذخیره وضعیت
            </AdminButton>
          </>
        }
      >
        {selectedReport && (
          <form onSubmit={handleSaveReport} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
              {selectedReport.description}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">وضعیت بررسی</label>
              <div className="grid grid-cols-2 gap-2">
                {(['open', 'in_progress', 'resolved', 'dismissed'] as ContentReportStatus[]).map(
                  (stKey) => {
                    const meta = STATUS_LABELS[stKey];
                    const active = editStatus === stKey;
                    return (
                      <button
                        key={stKey}
                        type="button"
                        onClick={() => setEditStatus(stKey)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-bold transition-all ${
                          active
                            ? 'border-[#042A1B] bg-[#042A1B] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${active ? 'bg-[#7AE36A]' : meta.dotClass}`}
                        />
                        <span>{meta.label}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="report-admin-note" className="block text-xs font-bold text-slate-800">
                یادداشت داخلی مدیر (اختیاری)
              </label>
              <textarea
                id="report-admin-note"
                rows={3}
                maxLength={1000}
                value={editAdminNote}
                onChange={(e) => setEditAdminNote(e.target.value)}
                placeholder="مثلاً: غلط تایپی در پاراگراف دوم اصلاح و نسخه جدید درس منتشر شد."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </form>
        )}
      </AdminModal>

      {/* DELETE CONFIRM MODAL */}
      <AdminConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteReport}
        variant="danger"
        isLoading={deleting}
        title="حذف گزارش محتوا"
        confirmLabel="حذف گزارش"
        message="آیا از حذف این گزارش محتوا اطمینان دارید؟ این عملیات قابل بازگشت نیست."
      />
    </div>
  );
}

export default function AdminContentReportsPage() {
  return (
    <AdminGuard requiredPermission="content_reports:read">
      <AdminContentReportsContent />
    </AdminGuard>
  );
}
