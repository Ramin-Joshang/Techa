'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Power,
  Search,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { AdminCreateCouponDto, CouponDto, CouponType } from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminModal,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import {
  AdminField,
  AdminInput,
  AdminSelect,
} from '../../../components/admin/ui/AdminFormFields';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient } from '../../../lib/admin/admin-client';
import {
  formatPersianDateTime,
  formatPersianNumber,
} from '../../../lib/admin/admin-formatters';
import { AdminCourseDto, PaginationMeta } from '../../../lib/admin/admin-types';
import { formatToman } from '../../../lib/commerce-client';

interface CouponFormState {
  code: string;
  description: string;
  type: CouponType;
  value: string;
  maxDiscountAmount: string;
  minOrderAmount: string;
  usageLimit: string;
  perUserLimit: string;
  applicableCourseIds: string[];
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

function isoToDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function datetimeLocalToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function createInitialForm(coupon?: CouponDto | null): CouponFormState {
  if (!coupon) {
    return {
      code: '',
      description: '',
      type: 'percent',
      value: '20',
      maxDiscountAmount: '',
      minOrderAmount: '0',
      usageLimit: '',
      perUserLimit: '1',
      applicableCourseIds: [],
      startsAt: '',
      expiresAt: '',
      isActive: true,
    };
  }
  return {
    code: coupon.code,
    description: coupon.description || '',
    type: coupon.type,
    value: String(coupon.value),
    maxDiscountAmount: coupon.maxDiscountAmount !== null ? String(coupon.maxDiscountAmount) : '',
    minOrderAmount: String(coupon.minOrderAmount || 0),
    usageLimit: coupon.usageLimit !== null ? String(coupon.usageLimit) : '',
    perUserLimit: String(coupon.perUserLimit || 1),
    applicableCourseIds: [...(coupon.applicableCourseIds || [])],
    startsAt: isoToDatetimeLocal(coupon.startsAt),
    expiresAt: isoToDatetimeLocal(coupon.expiresAt),
    isActive: coupon.isActive,
  };
}

function CouponsContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('coupons:manage');

  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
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

  // Filters
  const [q, setQ] = useState('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [typeFilter, setTypeFilter] = useState<'' | CouponType>('');
  const [page, setPage] = useState(1);

  // Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponDto | null>(null);
  const [form, setForm] = useState<CouponFormState>(() => createInitialForm(null));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CouponDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listCoupons({
        page,
        limit: 20,
        q: q.trim() || undefined,
        isActive: activeFilter === '' ? undefined : activeFilter === 'true',
        type: typeFilter || undefined,
      });
      setCoupons(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت فهرست کدهای تخفیف');
    } finally {
      setLoading(false);
    }
  }, [page, q, activeFilter, typeFilter]);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  useEffect(() => {
    if (!canManage) return;
    adminClient
      .listCourses({ page: 1, limit: 100 })
      .then((res) => setCourses(res.items))
      .catch(() => {
        // Optional helper list for course scoping
      });
  }, [canManage]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(createInitialForm(null));
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (coupon: CouponDto) => {
    setEditingCoupon(coupon);
    setForm(createInitialForm(coupon));
    setFormError(null);
    setEditorOpen(true);
  };

  const handleToggleCourseScope = (courseId: string) => {
    setForm((prev) => {
      const exists = prev.applicableCourseIds.includes(courseId);
      return {
        ...prev,
        applicableCourseIds: exists
          ? prev.applicableCourseIds.filter((id) => id !== courseId)
          : [...prev.applicableCourseIds, courseId],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
      setFormError('کد تخفیف باید بین ۳ تا ۴۰ کاراکتر و فقط شامل حروف انگلیسی، عدد، خط تیره یا زیرخط باشد.');
      return;
    }

    const numericValue = Math.trunc(Number(form.value));
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      setFormError('مقدار تخفیف باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    if (form.type === 'percent' && (numericValue < 1 || numericValue > 100)) {
      setFormError('درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.');
      return;
    }

    const maxDiscount =
      form.type === 'percent' && form.maxDiscountAmount.trim() !== ''
        ? Math.max(0, Math.trunc(Number(form.maxDiscountAmount) || 0))
        : null;
    const minOrder = Math.max(0, Math.trunc(Number(form.minOrderAmount) || 0));
    const usageLimit =
      form.usageLimit.trim() !== '' ? Math.max(1, Math.trunc(Number(form.usageLimit) || 1)) : null;
    const perUserLimit = Math.max(1, Math.trunc(Number(form.perUserLimit) || 1));

    const startsAtIso = datetimeLocalToIso(form.startsAt);
    const expiresAtIso = datetimeLocalToIso(form.expiresAt);
    if (startsAtIso && expiresAtIso && new Date(expiresAtIso) <= new Date(startsAtIso)) {
      setFormError('تاریخ انقضا باید بعد از تاریخ شروع باشد.');
      return;
    }

    const payload: AdminCreateCouponDto = {
      code,
      description: form.description.trim(),
      type: form.type,
      value: numericValue,
      maxDiscountAmount: maxDiscount,
      minOrderAmount: minOrder,
      usageLimit,
      perUserLimit,
      applicableCourseIds: form.applicableCourseIds,
      startsAt: startsAtIso,
      expiresAt: expiresAtIso,
      isActive: form.isActive,
    };

    setSaving(true);
    try {
      if (editingCoupon) {
        await adminClient.updateCoupon(editingCoupon.id, payload);
        toast.success('کد تخفیف به‌روزرسانی شد', code);
      } else {
        await adminClient.createCoupon(payload);
        toast.success('کد تخفیف جدید ایجاد شد', code);
      }
      setEditorOpen(false);
      await loadCoupons();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ذخیره کد تخفیف ناموفق بود.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (coupon: CouponDto) => {
    setTogglingId(coupon.id);
    try {
      const updated = await adminClient.toggleCoupon(coupon.id, !coupon.isActive);
      setCoupons((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      toast.success(
        updated.isActive ? 'کد تخفیف فعال شد' : 'کد تخفیف غیرفعال شد',
        updated.code
      );
    } catch (err) {
      toast.error('تغییر وضعیت ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminClient.deleteCoupon(deleteTarget.id);
      toast.success('کد تخفیف حذف شد', deleteTarget.code);
      setDeleteTarget(null);
      await loadCoupons();
    } catch (err) {
      toast.error('حذف کد تخفیف ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="مدیریت کدهای تخفیف"
        description="ایجاد، زمان‌بندی، محدودسازی و مدیریت کدهای تخفیف درصدی و مبلغ ثابت"
        breadcrumbs={[{ label: 'داشبورد', href: '/admin' }, { label: 'کدهای تخفیف' }]}
        actions={
          canManage && (
            <AdminButton
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              icon={<Plus className="w-4 h-4" />}
            >
              کد تخفیف جدید
            </AdminButton>
          )
        }
      />

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative lg:col-span-2">
          <AdminInput
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="جستجو بر اساس کد یا توضیحات..."
            className="pl-9"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </div>

        <AdminSelect
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value as '' | 'true' | 'false');
            setPage(1);
          }}
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="true">فقط فعال</option>
          <option value="false">فقط غیرفعال</option>
        </AdminSelect>

        <AdminSelect
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as '' | CouponType);
            setPage(1);
          }}
        >
          <option value="">همه انواع تخفیف</option>
          <option value="percent">درصدی (%)</option>
          <option value="fixed">مبلغ ثابت (تومان)</option>
        </AdminSelect>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-12 bg-slate-100 rounded" />
          ))}
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={loadCoupons} />
      ) : coupons.length === 0 ? (
        <AdminEmptyState
          title="کد تخفیفی یافت نشد"
          description="هنوز کد تخفیفی ثبت نشده یا موردی مطابق فیلترهای انتخابی وجود ندارد."
          icon={<Tag className="w-6 h-6" />}
          action={
            canManage ? (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="w-4 h-4" />}
              >
                ایجاد اولین کد تخفیف
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-semibold">کد تخفیف</th>
                  <th className="px-4 py-3 font-semibold">مقدار تخفیف</th>
                  <th className="px-4 py-3 font-semibold">حداقل سفارش</th>
                  <th className="px-4 py-3 font-semibold">مصرف / سقف</th>
                  <th className="px-4 py-3 font-semibold">اعتبار زمانی</th>
                  <th className="px-4 py-3 font-semibold">وضعیت</th>
                  {canManage && <th className="px-4 py-3 font-semibold">عملیات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {coupons.map((coupon) => {
                  const isExpired = Boolean(
                    coupon.expiresAt && new Date(coupon.expiresAt).getTime() < nowMs
                  );
                  const isExhausted = Boolean(
                    coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit
                  );

                  return (
                    <tr key={coupon.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 max-w-xs">
                        <div className="font-mono font-extrabold text-sm text-slate-950" dir="ltr">
                          {coupon.code}
                        </div>
                        {coupon.description && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {coupon.description}
                          </p>
                        )}
                        {coupon.applicableCourseIds.length > 0 && (
                          <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                            محدود به {formatPersianNumber(coupon.applicableCourseIds.length)} دوره
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {coupon.type === 'percent' ? (
                          <div>
                            <span className="font-extrabold text-slate-900">
                              {formatPersianNumber(coupon.value)}٪
                            </span>
                            {coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount > 0 && (
                              <div className="text-[11px] text-slate-500">
                                سقف: {formatToman(coupon.maxDiscountAmount)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="font-extrabold text-slate-900">
                            {formatToman(coupon.value)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                        {coupon.minOrderAmount > 0
                          ? formatToman(coupon.minOrderAmount)
                          : 'بدون محدودیت'}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                        <div>
                          <span className="font-bold text-slate-900">
                            {formatPersianNumber(coupon.usedCount)}
                          </span>
                          {' / '}
                          <span>
                            {coupon.usageLimit !== null
                              ? formatPersianNumber(coupon.usageLimit)
                              : 'نامحدود'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          هر کاربر: {formatPersianNumber(coupon.perUserLimit)} بار
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 text-[11px] space-y-0.5">
                        <div>
                          <span className="text-slate-400">شروع: </span>
                          {coupon.startsAt ? formatPersianDateTime(coupon.startsAt) : 'فوری'}
                        </div>
                        <div>
                          <span className="text-slate-400">انقضا: </span>
                          {coupon.expiresAt ? formatPersianDateTime(coupon.expiresAt) : 'بدون انقضا'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {!coupon.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>غیرفعال</span>
                          </span>
                        ) : isExpired ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>منقضی‌شده</span>
                          </span>
                        ) : isExhausted ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>تکمیل ظرفیت</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>فعال</span>
                          </span>
                        )}
                      </td>

                      {canManage && (
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(coupon)}
                              className="p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                              title="ویرایش کد تخفیف"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={togglingId === coupon.id}
                              onClick={() => handleToggleStatus(coupon)}
                              className={`p-2 rounded-md border transition-colors ${
                                coupon.isActive
                                  ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800'
                                  : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                              }`}
                              title={coupon.isActive ? 'غیرفعال کردن' : 'فعال کردن'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(coupon)}
                              className="p-2 rounded-md border border-slate-200 bg-white hover:bg-red-50 text-slate-600 hover:text-red-700"
                              title="حذف کد تخفیف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <AdminPagination pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      <AdminModal
        open={editorOpen}
        onClose={() => !saving && setEditorOpen(false)}
        title={editingCoupon ? `ویرایش کد تخفیف ${editingCoupon.code}` : 'ایجاد کد تخفیف جدید'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AdminField label="کد تخفیف (انگلیسی)" required hint="مثال: TECHA20 یا NOROOZ1405">
              <AdminInput
                dir="ltr"
                value={form.code}
                maxLength={40}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="TECHA20"
                className="font-mono uppercase"
              />
            </AdminField>

            <AdminField label="توضیح کوتاه (اختیاری)">
              <AdminInput
                value={form.description}
                maxLength={300}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="تخفیف کمپین بهاره"
              />
            </AdminField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <AdminField label="نوع تخفیف" required>
              <AdminSelect
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as CouponType })}
              >
                <option value="percent">درصدی (%)</option>
                <option value="fixed">مبلغ ثابت (تومان)</option>
              </AdminSelect>
            </AdminField>

            <AdminField
              label={form.type === 'percent' ? 'درصد تخفیف (۱ تا ۱۰۰)' : 'مبلغ تخفیف (تومان)'}
              required
            >
              <AdminInput
                type="number"
                min={1}
                max={form.type === 'percent' ? 100 : 1000000000}
                dir="ltr"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
                className="font-mono"
              />
            </AdminField>

            {form.type === 'percent' ? (
              <AdminField label="سقف تخفیف (تومان — اختیاری)" hint="خالی = بدون سقف">
                <AdminInput
                  type="number"
                  min={0}
                  step={1000}
                  dir="ltr"
                  value={form.maxDiscountAmount}
                  onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
                  placeholder="مثلاً 200000"
                  className="font-mono"
                />
              </AdminField>
            ) : (
              <AdminField label="حداقل مبلغ سفارش (تومان)">
                <AdminInput
                  type="number"
                  min={0}
                  step={1000}
                  dir="ltr"
                  value={form.minOrderAmount}
                  onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })}
                  className="font-mono"
                />
              </AdminField>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {form.type === 'percent' && (
              <AdminField label="حداقل مبلغ سفارش (تومان)">
                <AdminInput
                  type="number"
                  min={0}
                  step={1000}
                  dir="ltr"
                  value={form.minOrderAmount}
                  onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })}
                  className="font-mono"
                />
              </AdminField>
            )}

            <AdminField label="سقف کل مصرف (اختیاری)" hint="خالی = نامحدود">
              <AdminInput
                type="number"
                min={1}
                dir="ltr"
                value={form.usageLimit}
                onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                placeholder="نامحدود"
                className="font-mono"
              />
            </AdminField>

            <AdminField label="سقف مصرف هر کاربر" required>
              <AdminInput
                type="number"
                min={1}
                max={100}
                dir="ltr"
                value={form.perUserLimit}
                onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })}
                className="font-mono"
              />
            </AdminField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AdminField label="تاریخ و ساعت شروع (اختیاری)">
              <AdminInput
                type="datetime-local"
                dir="ltr"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="font-mono text-xs"
              />
            </AdminField>

            <AdminField label="تاریخ و ساعت انقضا (اختیاری)">
              <AdminInput
                type="datetime-local"
                dir="ltr"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="font-mono text-xs"
              />
            </AdminField>
          </div>

          {courses.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  محدودیت به دوره‌های خاص (اختیاری)
                </span>
                <span className="text-[11px] text-slate-500">
                  {form.applicableCourseIds.length === 0
                    ? 'قابل استفاده برای همه دوره‌ها'
                    : `${formatPersianNumber(form.applicableCourseIds.length)} دوره انتخاب شده`}
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {courses.map((c) => {
                  const checked = form.applicableCourseIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                        checked ? 'bg-emerald-50 text-emerald-950 font-semibold' : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleCourseScope(c.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700"
                      />
                      <span className="truncate">{c.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-emerald-700"
            />
            <span className="text-xs font-semibold text-slate-800">کد تخفیف فعال باشد</span>
          </label>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <AdminButton
              type="button"
              variant="outline"
              onClick={() => setEditorOpen(false)}
              disabled={saving}
            >
              انصراف
            </AdminButton>
            <AdminButton type="submit" variant="primary" isLoading={saving}>
              {editingCoupon ? 'ذخیره تغییرات' : 'ایجاد کد تخفیف'}
            </AdminButton>
          </div>
        </form>
      </AdminModal>

      {/* Delete Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={deleting}
        variant="danger"
        title="حذف کد تخفیف"
        confirmLabel="حذف کد تخفیف"
        message={
          deleteTarget
            ? `آیا از حذف کد تخفیف «${deleteTarget.code}» اطمینان دارید؟ سفارش‌های قبلی که از این کد استفاده کرده‌اند همچنان سوابق مالی خود را حفظ خواهند کرد.`
            : ''
        }
      />
    </div>
  );
}

export default function AdminCouponsPage() {
  return (
    <AdminGuard requiredPermission="coupons:read">
      <CouponsContent />
    </AdminGuard>
  );
}
