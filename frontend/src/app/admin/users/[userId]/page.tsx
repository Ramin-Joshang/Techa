'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LockOpen,
  LogOut,
  Plus,
  ReceiptText,
  Save,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  Trash2,
  UserCheck,
  UserCog,
  XCircle,
} from 'lucide-react';
import {
  ACCOUNT_STATUSES,
  AccountStatus,
  ENROLLMENT_SOURCES,
  EnrollmentSource,
  USER_ROLES,
  UserRole,
} from '@techa/shared';
import AdminGuard from '../../../../components/admin/auth/AdminGuard';
import {
  AdminField,
  AdminInput,
  AdminSelect,
  AdminTextarea,
} from '../../../../components/admin/ui/AdminFormFields';
import {
  AccountStatusLabel,
  AdminButton,
  AdminConfirmModal,
  AdminErrorState,
  AdminPageHeader,
} from '../../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../../components/admin/ui/ToastProvider';
import { useAdminAuth } from '../../../../context/AdminAuthContext';
import { adminClient } from '../../../../lib/admin/admin-client';
import {
  ACCOUNT_STATUS_LABELS,
  USER_ROLE_LABELS,
  formatPersianDateTime,
  formatPersianNumber,
} from '../../../../lib/admin/admin-formatters';
import { formatToman } from '../../../../lib/commerce-client';
import {
  AdminCourseDto,
  AdminUserDetailDto,
  AdminUserEnrollmentItemDto,
  AdminUserSessionDto,
} from '../../../../lib/admin/admin-types';

const ENROLLMENT_SOURCE_LABELS: Record<EnrollmentSource, string> = {
  purchase: 'خرید آنلاین',
  admin_grant: 'اعطای ادمین',
  scholarship: 'بورسیه / هدیه',
  free_enrollment: 'ثبت‌نام رایگان',
};

const ORDER_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  paid: { label: 'پرداخت‌شده', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending: { label: 'در انتظار پرداخت', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  failed: { label: 'ناموفق', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: 'لغوشده', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  refunded: { label: 'مستردشده', className: 'bg-sky-50 text-sky-700 border-sky-200' },
};

function UserDetailContent() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params?.userId;
  const { user: currentAdmin, hasPermission, hasRole } = useAdminAuth();
  const toast = useAdminToast();

  const isSuperAdmin = hasRole('super_admin');
  const canManageStatus = hasPermission('users:manage_status');
  const canManageRoles = hasPermission('users:manage_roles');
  const canRevokeSessions = hasPermission('users:revoke_sessions');

  const [detail, setDetail] = useState<AdminUserDetailDto | null>(null);
  const [sessions, setSessions] = useState<AdminUserSessionDto[]>([]);
  const [allCourses, setAllCourses] = useState<AdminCourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Super-admin profile & credentials editor
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [bio, setBio] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [profileReason, setProfileReason] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  // Course enrollment grant / revoke
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [grantSource, setGrantSource] = useState<EnrollmentSource>('admin_grant');
  const [grantingCourse, setGrantingCourse] = useState(false);
  const [revokeCourseTarget, setRevokeCourseTarget] = useState<AdminUserEnrollmentItemDto | null>(
    null
  );
  const [revokingCourse, setRevokingCourse] = useState(false);

  // Status update form
  const [selectedStatus, setSelectedStatus] = useState<AccountStatus>('active');
  const [statusReason, setStatusReason] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);

  // Role update form
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>([]);
  const [roleReason, setRoleReason] = useState('');
  const [rolesSaving, setRolesSaving] = useState(false);

  // Sessions revoke
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('admin_session_revocation');
  const [revoking, setRevoking] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  // Delete user modal (super_admin only)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingUser, setDeletingUser] = useState(false);

  const syncFormFields = useCallback((res: AdminUserDetailDto) => {
    setDetail(res);
    setFirstName(res.user.firstName || '');
    setLastName(res.user.lastName || '');
    setPhoneInput(res.user.phoneE164 || '');
    setBio(res.user.bio || '');
    setPhoneVerified(Boolean(res.user.phoneVerifiedAt));
    setNewPassword('');
    setProfileReason('');
    setSelectedStatus(res.user.status);
    setSelectedRoles(res.user.roles);
  }, []);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [userRes, sessionsRes, coursesRes] = await Promise.all([
        adminClient.getUserDetail(userId),
        adminClient.getUserSessions(userId),
        canManageStatus
          ? adminClient.listCourses({ limit: 100 }).catch(() => null)
          : Promise.resolve(null),
      ]);
      syncFormFields(userRes);
      setSessions(sessionsRes);
      if (coursesRes?.items) {
        setAllCourses(coursesRes.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات کاربر');
    } finally {
      setLoading(false);
    }
  }, [userId, canManageStatus, syncFormFields]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeEnrolledCourseIds = useMemo(() => {
    return new Set(
      (detail?.enrollments || [])
        .filter((e) => e.status === 'active')
        .map((e) => e.courseId)
    );
  }, [detail?.enrollments]);

  const grantableCourses = useMemo(() => {
    return allCourses.filter((c) => !activeEnrolledCourseIds.has(c.id));
  }, [allCourses, activeEnrolledCourseIds]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !isSuperAdmin) return;

    if (newPassword && newPassword.length < 8) {
      toast.error('رمز عبور جدید نامعتبر است', 'رمز عبور باید حداقل ۸ کاراکتر باشد.');
      return;
    }

    setProfileSaving(true);
    try {
      const payload: Record<string, unknown> = {
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
        bio: bio.trim() || null,
        phoneVerified,
      };
      if (phoneInput.trim() && phoneInput.trim() !== (detail.user.phoneE164 || '')) {
        payload.phone = phoneInput.trim();
      }
      if (newPassword.trim()) {
        payload.newPassword = newPassword;
      }
      if (profileReason.trim()) {
        payload.reason = profileReason.trim();
      }

      const updated = await adminClient.updateUserProfile(detail.user.id, payload);
      setDetail((prev) => (prev ? { ...prev, user: updated } : prev));
      setFirstName(updated.firstName || '');
      setLastName(updated.lastName || '');
      setPhoneInput(updated.phoneE164 || '');
      setBio(updated.bio || '');
      setPhoneVerified(Boolean(updated.phoneVerifiedAt));
      setNewPassword('');
      setProfileReason('');
      toast.success(
        newPassword
          ? 'اطلاعات و رمز عبور کاربر بروزرسانی شد و نشست‌های فعال باطل گردید'
          : 'اطلاعات پروفایل کاربر با موفقیت ذخیره شد'
      );
      if (newPassword) {
        await loadData();
      }
    } catch (err) {
      toast.error('ویرایش اطلاعات ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleUnlockAccount = async () => {
    if (!detail || !isSuperAdmin) return;
    setUnlocking(true);
    try {
      const updated = await adminClient.updateUserProfile(detail.user.id, {
        unlockAccount: true,
        reason: 'رفع قفل ورود توسط مدیر ارشد',
      });
      setDetail((prev) => (prev ? { ...prev, user: updated } : prev));
      toast.success('قفل ورود حساب کاربری برداشته شد');
    } catch (err) {
      toast.error('رفع قفل حساب ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setUnlocking(false);
    }
  };

  const handleGrantCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !selectedCourseId) {
      toast.error('لطفاً ابتدا یک دوره را انتخاب کنید');
      return;
    }

    setGrantingCourse(true);
    try {
      await adminClient.grantUserEnrollment(detail.user.id, {
        courseId: selectedCourseId,
        source: grantSource,
      });
      setSelectedCourseId('');
      toast.success('دسترسی دوره با موفقیت برای کاربر فعال شد');
      await loadData();
    } catch (err) {
      toast.error('اعطای دسترسی دوره ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setGrantingCourse(false);
    }
  };

  const handleQuickRegrantCourse = async (courseId: string) => {
    if (!detail) return;
    setGrantingCourse(true);
    try {
      await adminClient.grantUserEnrollment(detail.user.id, {
        courseId,
        source: 'admin_grant',
      });
      toast.success('دسترسی دوره مجدداً فعال شد');
      await loadData();
    } catch (err) {
      toast.error('فعال‌سازی مجدد دسترسی ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setGrantingCourse(false);
    }
  };

  const handleConfirmRevokeCourse = async () => {
    if (!detail || !revokeCourseTarget) return;
    setRevokingCourse(true);
    try {
      await adminClient.revokeUserEnrollment(detail.user.id, revokeCourseTarget.courseId);
      setRevokeCourseTarget(null);
      toast.success('دسترسی کاربر به دوره با موفقیت لغو شد');
      await loadData();
    } catch (err) {
      toast.error('لغو دسترسی دوره ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setRevokingCourse(false);
    }
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (statusReason.trim().length < 3) {
      toast.error('دلیل تغییر وضعیت الزامی است', 'لطفاً حداقل ۳ کاراکتر توضیح وارد کنید.');
      return;
    }

    setStatusSaving(true);
    try {
      const updated = await adminClient.updateUserStatus(detail.user.id, {
        status: selectedStatus,
        reason: statusReason.trim(),
      });
      setDetail((prev) => (prev ? { ...prev, user: updated } : prev));
      setStatusReason('');
      toast.success('وضعیت حساب کاربری بروزرسانی شد');
    } catch (err) {
      toast.error('بروزرسانی وضعیت ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setStatusSaving(false);
    }
  };

  const handleToggleRole = (role: UserRole) => {
    setSelectedRoles((prev) => {
      if (prev.includes(role)) {
        if (prev.length === 1) return prev;
        return prev.filter((r) => r !== role);
      }
      return [...prev, role];
    });
  };

  const handleRolesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (selectedRoles.length === 0) {
      toast.error('حداقل یک نقش باید انتخاب شود');
      return;
    }
    if (roleReason.trim().length < 3) {
      toast.error('دلیل تغییر نقش الزامی است', 'لطفاً حداقل ۳ کاراکتر توضیح وارد کنید.');
      return;
    }

    setRolesSaving(true);
    try {
      const updated = await adminClient.updateUserRoles(detail.user.id, {
        roles: selectedRoles,
        reason: roleReason.trim(),
      });
      setDetail((prev) => (prev ? { ...prev, user: updated } : prev));
      setSelectedRoles(updated.roles);
      setRoleReason('');
      toast.success('نقش‌های کاربری با موفقیت بروزرسانی شد');
    } catch (err) {
      toast.error('تغییر نقش ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setRolesSaving(false);
    }
  };

  const handleRevokeSingleSession = async (sessionId: string) => {
    if (!detail) return;
    setRevokingSessionId(sessionId);
    try {
      await adminClient.revokeSingleUserSession(detail.user.id, sessionId);
      toast.success('نشست انتخاب‌شده با موفقیت باطل شد');
      await loadData();
    } catch (err) {
      toast.error('لغو نشست ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!detail) return;
    if (revokeReason.trim().length < 3) {
      toast.error('دلیل لغو نشست‌ها الزامی است', 'لطفاً حداقل ۳ کاراکتر توضیح وارد کنید.');
      return;
    }
    setRevoking(true);
    try {
      const res = await adminClient.revokeUserSessions(detail.user.id, revokeReason.trim());
      toast.success(
        'نشست‌های فعال کاربر لغو شد',
        `تعداد ${formatPersianNumber(res.revokedCount)} نشست باطل گردید.`
      );
      setRevokeModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error('لغو نشست‌ها ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setRevoking(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!detail || !isSuperAdmin) return;
    if (deleteReason.trim().length < 3) {
      toast.error('دلیل حذف الزامی است', 'لطفاً حداقل ۳ کاراکتر توضیح وارد کنید.');
      return;
    }
    if (deleteConfirmText.trim() !== 'DELETE') {
      toast.error('تأیید حذف کامل نیست', 'لطفاً عبارت DELETE را دقیقاً وارد کنید.');
      return;
    }

    setDeletingUser(true);
    try {
      await adminClient.deleteUser(detail.user.id, { reason: deleteReason.trim() });
      toast.success('حساب کاربری با موفقیت حذف شد');
      router.replace('/admin/users');
    } catch (err) {
      toast.error('حذف کاربر ناموفق بود', err instanceof Error ? err.message : undefined);
      setDeletingUser(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-14 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-lg" />
      </div>
    );
  }

  if (error || !detail) {
    return <AdminErrorState message={error || 'کاربر یافت نشد.'} onRetry={loadData} />;
  }

  const targetUser = detail.user;
  const fullName = [targetUser.firstName, targetUser.lastName].filter(Boolean).join(' ').trim();
  const isSelf = currentAdmin?.id === targetUser.id;
  const targetIsSuperAdmin = targetUser.roles.includes('super_admin');
  const blockedSuperAdminModification = targetIsSuperAdmin && !isSuperAdmin;
  const isLockedNow =
    Boolean(targetUser.lockedUntil && new Date(targetUser.lockedUntil).getTime() > Date.now()) ||
    (targetUser.failedLoginCount || 0) > 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={fullName || `کاربر ${targetUser.phoneE164 || targetUser.maskedPhone}`}
        description={`شناسه: ${targetUser.id} · ثبت‌نام: ${formatPersianDateTime(targetUser.createdAt)}`}
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'کاربران', href: '/admin/users' },
          { label: fullName || targetUser.maskedPhone },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && !isSelf && (
              <AdminButton
                variant="danger"
                size="sm"
                onClick={() => {
                  setDeleteReason('');
                  setDeleteConfirmText('');
                  setDeleteModalOpen(true);
                }}
                icon={<Trash2 className="w-3.5 h-3.5" />}
              >
                حذف کاربر
              </AdminButton>
            )}
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <ArrowRight className="w-4 h-4" />
              <span>بازگشت به فهرست</span>
            </Link>
          </div>
        }
      />

      {isSelf && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            شما در حال مشاهده پروفایل حساب خودتان هستید. غیرفعال‌سازی، کاهش نقش یا حذف حساب خودتان توسط سرور محدود شده است.
          </span>
        </div>
      )}

      {/* KPI & Account Identity Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 block">
            {isSuperAdmin ? 'شماره تماس کامل' : 'شماره تماس'}
          </span>
          <strong dir="ltr" className="font-mono text-sm text-slate-950 block">
            {isSuperAdmin && targetUser.phoneE164 ? targetUser.phoneE164 : targetUser.maskedPhone}
          </strong>
          <div className="pt-1">
            <AccountStatusLabel status={targetUser.status} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1 tabular-nums">
          <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
            <span>دوره‌های فعال</span>
          </span>
          <strong className="text-xl font-black text-slate-950 block">
            {formatPersianNumber(detail.stats.enrolledCoursesCount)}
          </strong>
          <span className="text-[11px] text-slate-500 block">
            {formatPersianNumber(detail.stats.completedLessonsCount)} درس تکمیل‌شده
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1 tabular-nums">
          <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <ReceiptText className="w-3.5 h-3.5 text-emerald-600" />
            <span>مجموع خرید</span>
          </span>
          <strong className="text-base font-black text-slate-950 block">
            {formatToman(detail.stats.totalSpentToman, { freeLabel: '۰ تومان' })}
          </strong>
          <span className="text-[11px] text-slate-500 block">
            {formatPersianNumber(detail.stats.paidOrdersCount)} سفارش موفق از{' '}
            {formatPersianNumber(detail.stats.ordersCount)}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1 tabular-nums">
          <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-amber-600" />
            <span>فعالیت مطالعه</span>
          </span>
          <div className="flex items-center gap-3 pt-1 text-xs font-bold text-slate-800">
            <span className="inline-flex items-center gap-1">
              <Bookmark className="w-3.5 h-3.5 text-amber-500" />
              {formatPersianNumber(detail.stats.bookmarksCount)} نشانک
            </span>
            <span className="inline-flex items-center gap-1">
              <StickyNote className="w-3.5 h-3.5 text-emerald-600" />
              {formatPersianNumber(detail.stats.notesCount)} یادداشت
            </span>
          </div>
          <span className="text-[11px] text-slate-500 block">
            آخرین ورود: {formatPersianDateTime(targetUser.lastLoginAt)}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1 tabular-nums col-span-2 lg:col-span-1">
          <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-slate-600" />
            <span>امنیت و نشست‌ها</span>
          </span>
          <strong className="text-xl font-black text-slate-950 block">
            {formatPersianNumber(detail.activeSessionsCount)} نشست فعال
          </strong>
          <span className="text-[11px] text-slate-500 block">
            {targetUser.hasPassword ? 'دارای رمز عبور' : 'ورود با OTP (بدون رمز)'}
          </span>
        </div>
      </div>

      {/* Super Admin Full Profile & Credentials Editor */}
      {isSuperAdmin && (
        <form
          onSubmit={handleProfileSubmit}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <UserCog className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-900">
                ویرایش کامل مشخصات و اعتبارنامه کاربر (دسترسی مدیر ارشد)
              </h2>
            </div>

            {isLockedNow && (
              <AdminButton
                type="button"
                variant="outline"
                size="sm"
                isLoading={unlocking}
                onClick={handleUnlockAccount}
                icon={<LockOpen className="w-3.5 h-3.5" />}
              >
                رفع قفل ورود ({formatPersianNumber(targetUser.failedLoginCount || 0)} تلاش ناموفق)
              </AdminButton>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <AdminField label="نام">
              <AdminInput
                value={firstName}
                maxLength={80}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="نام کاربر"
              />
            </AdminField>

            <AdminField label="نام خانوادگی">
              <AdminInput
                value={lastName}
                maxLength={80}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="نام خانوادگی کاربر"
              />
            </AdminField>

            <AdminField label="شماره موبایل">
              <AdminInput
                dir="ltr"
                className="font-mono text-xs"
                value={phoneInput}
                maxLength={24}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+989123456789"
              />
            </AdminField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminField label="معرفی کوتاه (Bio)">
              <AdminTextarea
                rows={2}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="توضیح کوتاه پروفایل کاربر..."
              />
            </AdminField>

            <div className="space-y-3">
              <AdminField
                label="تعیین یا بازنشانی رمز عبور جدید (اختیاری)"
                hint="در صورت وارد کردن (حداقل ۸ کاراکتر)، رمز عبور جدید ثبت شده و تمام نشست‌های فعلی کاربر باطل می‌شوند."
              >
                <AdminInput
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={newPassword}
                  maxLength={128}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="خالی بگذارید تا تغییر نکند..."
                />
              </AdminField>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={phoneVerified}
                  onChange={(e) => setPhoneVerified(e.target.checked)}
                />
                <span>شماره موبایل کاربر تأییدشده باشد</span>
              </label>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex-1 max-w-md">
              <AdminField label="یادداشت ممیزی تغییر (اختیاری)">
                <AdminInput
                  value={profileReason}
                  maxLength={500}
                  onChange={(e) => setProfileReason(e.target.value)}
                  placeholder="مثال: اصلاح شماره تماس بنا به درخواست کاربر"
                />
              </AdminField>
            </div>
            <AdminButton
              type="submit"
              variant="primary"
              isLoading={profileSaving}
              icon={<Save className="w-4 h-4" />}
            >
              ذخیره مشخصات کاربر
            </AdminButton>
          </div>
        </form>
      )}

      {/* Course Enrollments & Access Manager */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-900">
                دوره‌های ثبت‌نام‌شده و مدیریت دسترسی کاربر
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              مشاهده پیشرفت یادگیری در هر دوره، اعطای دسترسی مستقیم به دوره‌های جدید یا لغو دسترسی فعلی
            </p>
          </div>

          {canManageStatus && (
            <form
              onSubmit={handleGrantCourse}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <AdminSelect
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="min-w-[220px]"
              >
                <option value="">انتخاب دوره برای اعطای دسترسی...</option>
                {grantableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </AdminSelect>

              <AdminSelect
                value={grantSource}
                onChange={(e) => setGrantSource(e.target.value as EnrollmentSource)}
                className="sm:w-40"
              >
                {ENROLLMENT_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {ENROLLMENT_SOURCE_LABELS[src]}
                  </option>
                ))}
              </AdminSelect>

              <AdminButton
                type="submit"
                variant="primary"
                size="sm"
                isLoading={grantingCourse}
                disabled={!selectedCourseId}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                اعطای دسترسی
              </AdminButton>
            </form>
          )}
        </div>

        {detail.enrollments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            این کاربر هنوز در هیچ دوره‌ای ثبت‌نام نکرده است. از فرم بالا می‌توانید به هر دوره‌ای دسترسی اعطا کنید.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-semibold">عنوان دوره</th>
                  <th className="px-4 py-3 font-semibold">وضعیت دسترسی</th>
                  <th className="px-4 py-3 font-semibold">نحوه ثبت‌نام</th>
                  <th className="px-4 py-3 font-semibold">پیشرفت یادگیری</th>
                  <th className="px-4 py-3 font-semibold">تاریخ ثبت‌نام</th>
                  <th className="px-4 py-3 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.enrollments.map((enr) => {
                  const isActive = enr.status === 'active';
                  return (
                    <tr key={enr.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{enr.courseTitle}</div>
                        {enr.courseSlug && (
                          <Link
                            href={`/docs/${enr.courseSlug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-700 hover:underline mt-0.5"
                            dir="ltr"
                          >
                            <span>/docs/{enr.courseSlug}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>فعال</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>لغوشده</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                        {ENROLLMENT_SOURCE_LABELS[enr.source] || enr.source}
                      </td>
                      <td className="px-4 py-3.5 min-w-[160px] tabular-nums">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-600">
                            {formatPersianNumber(enr.completedCount)} از{' '}
                            {formatPersianNumber(enr.totalLessonsCount)} درس
                          </span>
                          <span className="font-bold text-emerald-700">
                            {formatPersianNumber(enr.progressPercent)}٪
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${Math.min(100, Math.max(0, enr.progressPercent))}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-500 tabular-nums">
                        {formatPersianDateTime(enr.enrolledAt)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {canManageStatus &&
                          (isActive ? (
                            <button
                              type="button"
                              onClick={() => setRevokeCourseTarget(enr)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>لغو دسترسی</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={grantingCourse}
                              onClick={() => void handleQuickRegrantCourse(enr.courseId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold transition-colors disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>فعال‌سازی مجدد</span>
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Orders History */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-bold text-slate-900">سفارش‌ها و تراکنش‌های کاربر</h2>
          </div>
          <Link
            href="/admin/orders"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            مدیریت کل سفارش‌ها
          </Link>
        </div>

        {detail.recentOrders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            هیچ سفارشی برای این کاربر ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-semibold">شماره سفارش</th>
                  <th className="px-4 py-3 font-semibold">تعداد دوره</th>
                  <th className="px-4 py-3 font-semibold">مبلغ نهایی</th>
                  <th className="px-4 py-3 font-semibold">وضعیت</th>
                  <th className="px-4 py-3 font-semibold">تاریخ ثبت</th>
                  <th className="px-4 py-3 font-semibold">جزئیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.recentOrders.map((ord) => {
                  const st = ORDER_STATUS_LABELS[ord.status] || {
                    label: ord.status,
                    className: 'bg-slate-100 text-slate-600 border-slate-200',
                  };
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900" dir="ltr">
                        {ord.orderNumber}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700">
                        {formatPersianNumber(ord.itemsCount)} دوره
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                        {formatToman(ord.finalAmount, { freeLabel: 'رایگان' })}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${st.className}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatPersianDateTime(ord.paidAt || ord.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          href={`/admin/orders/${ord.id}`}
                          className="text-emerald-700 hover:underline font-semibold"
                        >
                          مشاهده سفارش
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Status & RBAC Role Management Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleStatusSubmit}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserCheck className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-slate-900">مدیریت وضعیت حساب</h2>
          </div>

          <AdminField label="وضعیت حساب کاربری" required>
            <AdminSelect
              disabled={!canManageStatus || blockedSuperAdminModification || isSelf}
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as AccountStatus)}
            >
              {ACCOUNT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ACCOUNT_STATUS_LABELS[st]}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="دلیل تغییر وضعیت (ثبت در Audit Log)" required>
            <AdminTextarea
              rows={2}
              disabled={!canManageStatus || blockedSuperAdminModification || isSelf}
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder="دلیل تعلیق، فعال‌سازی یا مسدودسازی را بنویسید (حداقل ۳ کاراکتر)..."
            />
          </AdminField>

          {canManageStatus && !blockedSuperAdminModification && !isSelf ? (
            <AdminButton type="submit" variant="primary" isLoading={statusSaving}>
              ذخیره تغییر وضعیت
            </AdminButton>
          ) : (
            <p className="text-xs text-slate-500">
              {blockedSuperAdminModification
                ? 'فقط مدیر ارشد سیستم امکان تغییر وضعیت مدیر ارشد دیگر را دارد.'
                : 'تغییر وضعیت برای این حساب مجاز نیست.'}
            </p>
          )}
        </form>

        <form
          onSubmit={handleRolesSubmit}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-slate-900">مدیریت نقش‌های RBAC</h2>
          </div>

          <div className="space-y-2">
            {USER_ROLES.map((role) => {
              const checked = selectedRoles.includes(role);
              const disableSuperRole = role === 'super_admin' && !isSuperAdmin;
              const disabled =
                !canManageRoles || blockedSuperAdminModification || isSelf || disableSuperRole;

              return (
                <label
                  key={role}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                    checked
                      ? 'border-emerald-300 bg-emerald-50/60 text-slate-900 font-semibold'
                      : 'border-slate-200 bg-slate-50/40 text-slate-700'
                  } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => handleToggleRole(role)}
                    />
                    <span>{USER_ROLE_LABELS[role]}</span>
                  </div>
                  <span dir="ltr" className="font-mono text-[11px] text-slate-400">
                    {role}
                  </span>
                </label>
              );
            })}
          </div>

          <AdminField label="دلیل تغییر نقش (ثبت در Audit Log)" required>
            <AdminTextarea
              rows={2}
              disabled={!canManageRoles || blockedSuperAdminModification || isSelf}
              value={roleReason}
              onChange={(e) => setRoleReason(e.target.value)}
              placeholder="علت اعطا یا سلب نقش را توضیح دهید..."
            />
          </AdminField>

          {canManageRoles && !blockedSuperAdminModification && !isSelf ? (
            <AdminButton type="submit" variant="primary" isLoading={rolesSaving}>
              ذخیره نقش‌های کاربری
            </AdminButton>
          ) : (
            <p className="text-xs text-slate-500">
              {blockedSuperAdminModification
                ? 'تغییر نقش مدیر ارشد سیستم فقط توسط مدیر ارشد دیگر امکان‌پذیر است.'
                : 'تغییر نقش برای این حساب مجاز نیست.'}
            </p>
          )}
        </form>
      </div>

      {/* Sessions Management */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-slate-600" />
              <h2 className="text-sm font-bold text-slate-900">تاریخچه نشست‌های احراز هویت</h2>
            </div>
            <p className="text-xs text-slate-500">
              امکان لغو تکی هر نشست فعال یا لغو یکجای تمام نشست‌های کاربر
            </p>
          </div>
          {canRevokeSessions && !blockedSuperAdminModification && detail.activeSessionsCount > 0 && (
            <AdminButton
              variant="danger"
              size="sm"
              onClick={() => setRevokeModalOpen(true)}
              icon={<LogOut className="w-3.5 h-3.5" />}
            >
              لغو همه نشست‌های فعال ({formatPersianNumber(detail.activeSessionsCount)})
            </AdminButton>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            هیچ نشستی برای این کاربر ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-semibold">وضعیت نشست</th>
                  <th className="px-4 py-3 font-semibold">زمان صدور</th>
                  <th className="px-4 py-3 font-semibold">آخرین استفاده</th>
                  <th className="px-4 py-3 font-semibold">انقضا</th>
                  <th className="px-4 py-3 font-semibold">User Agent</th>
                  <th className="px-4 py-3 font-semibold">دلیل / عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => {
                  const isRevoked = Boolean(s.revokedAt);
                  const isExpired = new Date(s.expiresAt).getTime() <= Date.now();
                  const isActiveSession = !isRevoked && !isExpired;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isRevoked ? (
                          <span className="text-red-700 font-medium">لغوشده</span>
                        ) : isExpired ? (
                          <span className="text-slate-500">منقضی‌شده</span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">فعال</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatPersianDateTime(s.issuedAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatPersianDateTime(s.lastUsedAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatPersianDateTime(s.expiresAt)}
                      </td>
                      <td
                        className="px-4 py-3 max-w-xs truncate font-mono text-[11px] text-slate-500"
                        dir="ltr"
                      >
                        {s.userAgent || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isActiveSession && canRevokeSessions && !blockedSuperAdminModification ? (
                          <button
                            type="button"
                            disabled={revokingSessionId === s.id}
                            onClick={() => void handleRevokeSingleSession(s.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold transition-colors disabled:opacity-50"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>
                              {revokingSessionId === s.id ? 'در حال لغو...' : 'لغو نشست'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-slate-600">
                            {s.revokeReason || (s.revokedAt ? formatPersianDateTime(s.revokedAt) : '—')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Danger Zone: Delete User (Super Admin Only) */}
      {isSuperAdmin && !isSelf && (
        <section className="rounded-lg border border-red-200 bg-red-50/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-red-900">منطقه حساس: حذف کامل حساب کاربری</h2>
            <p className="text-xs text-red-800/80 leading-relaxed">
              حذف کاربر غیرقابل‌بازگشت است و تمام نشست‌ها، ثبت‌نام دوره‌ها، پیشرفت یادگیری، نشانک‌ها و
              یادداشت‌های این کاربر پاک می‌شوند (سوابق مالی سفارش‌ها برای ممیزی حفظ می‌گردد).
            </p>
          </div>
          <AdminButton
            variant="danger"
            onClick={() => {
              setDeleteReason('');
              setDeleteConfirmText('');
              setDeleteModalOpen(true);
            }}
            icon={<Trash2 className="w-4 h-4" />}
          >
            حذف کامل کاربر
          </AdminButton>
        </section>
      )}

      {/* Revoke All Sessions Confirm Modal */}
      <AdminConfirmModal
        open={revokeModalOpen}
        onClose={() => setRevokeModalOpen(false)}
        onConfirm={handleRevokeAllSessions}
        isLoading={revoking}
        variant="danger"
        title="لغو همه نشست‌های فعال کاربر"
        confirmLabel="لغو همه نشست‌ها"
        message={`تمامی ${formatPersianNumber(detail.activeSessionsCount)} نشست فعال این کاربر بلافاصله منقضی خواهند شد.`}
      >
        <AdminField label="دلیل لغو نشست‌ها (الزامی)" required>
          <AdminTextarea
            rows={2}
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="مثلاً: درخواست امنیتی کاربر یا تغییر نقش"
          />
        </AdminField>
      </AdminConfirmModal>

      {/* Revoke Course Access Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(revokeCourseTarget)}
        onClose={() => setRevokeCourseTarget(null)}
        onConfirm={handleConfirmRevokeCourse}
        isLoading={revokingCourse}
        variant="danger"
        title="لغو دسترسی به دوره"
        confirmLabel="تأیید و لغو دسترسی"
        message={
          revokeCourseTarget
            ? `آیا مطمئن هستید که می‌خواهید دسترسی کاربر به دوره «${revokeCourseTarget.courseTitle}» را لغو کنید؟ پس از لغو، کاربر دیگر به عنوان دانشجوی این دوره شناخته نمی‌شود.`
            : ''
        }
      />

      {/* Delete User Confirm Modal */}
      <AdminConfirmModal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmDeleteUser}
        isLoading={deletingUser}
        variant="danger"
        title="حذف کامل حساب کاربری"
        confirmLabel="حذف دائمی کاربر"
        message={`این عملیات غیرقابل‌بازگشت است و حساب «${fullName || targetUser.phoneE164 || targetUser.maskedPhone}» را برای همیشه حذف می‌کند.`}
      >
        <div className="space-y-3">
          <AdminField label="دلیل حذف کاربر (الزامی - ثبت در گزارش ممیزی)" required>
            <AdminTextarea
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="علت حذف حساب را بنویسید (حداقل ۳ کاراکتر)..."
            />
          </AdminField>
          <AdminField label="برای تأیید نهایی عبارت DELETE را وارد کنید" required>
            <AdminInput
              dir="ltr"
              className="font-mono text-xs"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
            />
          </AdminField>
        </div>
      </AdminConfirmModal>
    </div>
  );
}

export default function AdminUserDetailPage() {
  return (
    <AdminGuard requiredPermission="users:read">
      <UserDetailContent />
    </AdminGuard>
  );
}
