'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { AdminInterviewGraduateDto } from '@techa/shared';
import { getAdminErrorMessage } from '../../../lib/admin/admin-client';
import {
  adminInterviewClient,
  formatFaNumber,
  formatInterviewRelativeDate,
} from '../../../lib/interview-client';
import type { PaginationMeta } from '../../../lib/admin/admin-types';
import {
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminModal,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';

export default function AdminInterviewsGraduatesTab() {
  const toast = useAdminToast();

  const [items, setItems] = useState<AdminInterviewGraduateDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [onlyApproved, setOnlyApproved] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Grant/Edit Access Modal
  const [targetUser, setTargetUser] = useState<AdminInterviewGraduateDto | null>(null);
  const [isGraduate, setIsGraduate] = useState(false);
  const [fullAccess, setFullAccess] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadGraduates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminInterviewClient.listGraduates({
        q: debouncedQuery || undefined,
        onlyApproved,
        page,
        limit: 20,
      });
      setItems(res.items || []);
      const pg = res.pagination;
      setPagination({
        page: pg.page,
        limit: pg.limit,
        totalItems: pg.total,
        totalPages: Math.max(1, pg.totalPages || 1),
        hasNextPage: pg.hasMore,
        hasPreviousPage: pg.page > 1,
      });
    } catch (err) {
      setError(getAdminErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, onlyApproved, page]);

  useEffect(() => {
    void loadGraduates();
  }, [loadGraduates]);

  const openEditModal = (user: AdminInterviewGraduateDto) => {
    setTargetUser(user);
    setIsGraduate(Boolean(user.interviewAccess.isInternshipGraduate));
    setFullAccess(Boolean(user.interviewAccess.fullAccessGranted));
    setNote(user.interviewAccess.note || '');
  };

  const handleSaveAccess = async () => {
    if (!targetUser) return;
    setSaving(true);
    try {
      await adminInterviewClient.updateUserInterviewAccess(targetUser.userId, {
        isInternshipGraduate: isGraduate,
        fullAccessGranted: fullAccess,
        note: note.trim() || null,
      });
      toast.success(
        isGraduate || fullAccess
          ? `دسترسی ویژه مصاحبه برای «${targetUser.fullName}» به‌روزرسانی و اعلان ارسال شد.`
          : `وضعیت دسترسی ویژه مصاحبه برای «${targetUser.fullName}» به‌روزرسانی شد.`
      );
      setTargetUser(null);
      await loadGraduates();
    } catch (err) {
      toast.error('خطا در ذخیره دسترسی کاربر', getAdminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو بر اساس نام یا شماره موبایل کاربر..."
            className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyApproved}
              onChange={(e) => {
                setOnlyApproved(e.target.checked);
                setPage(1);
              }}
              className="accent-fuchsia-700"
            />
            <span>فقط کاربران تاییدشده</span>
          </label>
          <AdminButton
            variant="outline"
            onClick={() => void loadGraduates()}
            isLoading={loading}
            icon={<RefreshCw className="w-4 h-4" />}
          >
            بروزرسانی
          </AdminButton>
        </div>
      </div>

      {error ? (
        <AdminErrorState message={error} onRetry={loadGraduates} />
      ) : loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="کاربری یافت نشد"
          description="با عبارت جستجو یا فیلتر انتخاب‌شده کاربری برای نمایش وجود ندارد."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-4 py-3">نام کاربر</th>
                  <th className="px-4 py-3">موبایل</th>
                  <th className="px-4 py-3">دوره / شبیه‌ساز</th>
                  <th className="px-4 py-3">وضعیت دسترسی</th>
                  <th className="px-4 py-3">تاریخ اعطا</th>
                  <th className="px-4 py-3 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((u) => {
                  const hasSpecial =
                    u.interviewAccess.isInternshipGraduate || u.interviewAccess.fullAccessGranted;
                  return (
                    <tr key={u.userId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-900">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-slate-600" dir="ltr">
                        {u.phoneMasked}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">
                        {formatFaNumber(u.enrolledCoursesCount)} دوره ·{' '}
                        {formatFaNumber(u.completedMockSessionsCount)} شبیه‌ساز
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {u.interviewAccess.isInternshipGraduate && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-800 font-bold">
                              <GraduationCap className="w-3 h-3" />
                              فارغ‌التحصیل کارآموزی
                            </span>
                          )}
                          {u.interviewAccess.fullAccessGranted && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                              <ShieldCheck className="w-3 h-3" />
                              دسترسی کامل
                            </span>
                          )}
                          {!hasSpecial && (
                            <span className="text-slate-400 font-medium">عادی</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500 tabular-nums">
                        {formatInterviewRelativeDate(u.interviewAccess.grantedAt)}
                      </td>
                      <td className="px-4 py-3 text-left">
                        <AdminButton variant="outline" size="sm" onClick={() => openEditModal(u)}>
                          مدیریت دسترسی
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100">
            <AdminPagination pagination={pagination} onPageChange={(p) => setPage(p)} />
          </div>
        </div>
      )}

      {/* Grant / Revoke Modal */}
      <AdminModal
        open={Boolean(targetUser)}
        onClose={() => setTargetUser(null)}
        title={targetUser ? `مدیریت دسترسی مصاحبه: ${targetUser.fullName}` : 'مدیریت دسترسی'}
        description="با فعال‌سازی هر کدام از گزینه‌های زیر، اعلان درون‌برنامه‌ای خودکار برای کاربر ارسال می‌شود."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <AdminButton variant="outline" onClick={() => setTargetUser(null)} disabled={saving}>
              انصراف
            </AdminButton>
            <AdminButton variant="primary" isLoading={saving} onClick={() => void handleSaveAccess()}>
              ذخیره دسترسی
            </AdminButton>
          </>
        }
      >
        <div className="space-y-4">
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={isGraduate}
              onChange={(e) => setIsGraduate(e.target.checked)}
              className="mt-0.5 accent-fuchsia-700"
            />
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-fuchsia-700" />
                <span>تایید به‌عنوان فارغ‌التحصیل دوره کارآموزی</span>
              </div>
              <p className="text-xs text-slate-500">
                تمام سوالات فاز ۴ ویژه فارغ‌التحصیلان و دسترسی نامحدود شبیه‌ساز مصاحبه باز می‌شود.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={fullAccess}
              onChange={(e) => setFullAccess(e.target.checked)}
              className="mt-0.5 accent-emerald-700"
            />
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>اعطای دسترسی کامل به بانک مصاحبه (VIP)</span>
              </div>
              <p className="text-xs text-slate-500">
                دسترسی بدون محدودیت به همه سوالات تمام فازها و شبیه‌ساز زمان‌دار، مستقل از خرید دوره‌ها.
              </p>
            </div>
          </label>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">یادداشت مدیریتی (اختیاری)</label>
            <textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: قبولی در پروژه نهایی کارآموزی دوره بهار ۱۴۰۵"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
