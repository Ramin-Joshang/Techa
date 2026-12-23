'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  isSafeNotificationActionUrl,
  type AdminNotificationUserOptionDto,
  type NotificationBroadcastDto,
  type NotificationTargetType,
  type NotificationType,
  type RoadmapNodeLevel,
  type UserRole,
} from '@techa/shared';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient } from '../../../lib/admin/admin-client';
import { formatPersianNumber, USER_ROLE_LABELS } from '../../../lib/admin/admin-formatters';
import type { AdminCourseDto } from '../../../lib/admin/admin-types';
import {
  NOTIFICATION_TARGET_LABELS,
  NOTIFICATION_TYPE_META,
  adminNotificationsClient,
  formatRelativePersianTime,
} from '../../../lib/notifications-client';
import { AdminButton, AdminPageHeader } from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';

const TYPE_OPTIONS: NotificationType[] = [
  'announcement',
  'coupon',
  'placement',
  'exam',
  'order',
  'exercise_review',
  'system',
];

const TARGET_OPTIONS: NotificationTargetType[] = [
  'all',
  'course_buyers',
  'placement_level',
  'role',
  'specific_users',
];

const ROLE_OPTIONS: UserRole[] = [
  'student',
  'content_editor',
  'content_manager',
  'admin',
  'super_admin',
];

const LEVEL_OPTIONS: Array<{ value: RoadmapNodeLevel; label: string }> = [
  { value: 'beginner', label: 'مقدماتی' },
  { value: 'intermediate', label: 'متوسط' },
  { value: 'advanced', label: 'پیشرفته' },
];

export default function AdminNotificationsClient() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canSend = hasPermission('notifications:send');

  // Form state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationType>('announcement');
  const [actionUrl, setActionUrl] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [couponCode, setCouponCode] = useState('');

  // Targeting state
  const [targetType, setTargetType] = useState<NotificationTargetType>('all');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [selectedLevel, setSelectedLevel] = useState<RoadmapNodeLevel>('beginner');
  const [selectedUsers, setSelectedUsers] = useState<AdminNotificationUserOptionDto[]>([]);

  // Supporting selectors
  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userResults, setUserResults] = useState<AdminNotificationUserOptionDto[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  // Live recipient preview
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sending, setSending] = useState(false);

  // Broadcast history
  const [broadcasts, setBroadcasts] = useState<NotificationBroadcastDto[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Custom delete/recall modal (no window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<NotificationBroadcastDto | null>(null);
  const [recallDelivered, setRecallDelivered] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const loadHistory = useCallback(async (pageNum: number) => {
    setHistoryLoading(true);
    try {
      const res = await adminNotificationsClient.listBroadcasts({ page: pageNum, limit: 12 });
      setBroadcasts(res.items || []);
      setHistoryTotalPages(res.pagination?.totalPages || 1);
    } catch (err) {
      toast.error('خطا در دریافت تاریخچه اعلان‌ها', err instanceof Error ? err.message : undefined);
    } finally {
      setHistoryLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadHistory(historyPage);
  }, [historyPage, loadHistory]);

  useEffect(() => {
    adminClient
      .listCourses({ limit: 100 })
      .then((res) => setCourses(res.items || []))
      .catch(() => {
        // Non-blocking selector fetch
      });
  }, []);

  // Debounced user search for specific_users target
  useEffect(() => {
    if (targetType !== 'specific_users') return;
    const trimmed = userSearch.trim();
    if (trimmed.length < 2) {
      setUserResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const res = await adminNotificationsClient.searchUsers(trimmed);
        if (!cancelled) setUserResults(res || []);
      } catch {
        if (!cancelled) setUserResults([]);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [targetType, userSearch]);

  const buildTargetPayload = useCallback(() => {
    if (targetType === 'course_buyers') {
      return selectedCourseId ? { targetType, courseId: selectedCourseId } : null;
    }
    if (targetType === 'role') {
      return { targetType, role: selectedRole };
    }
    if (targetType === 'placement_level') {
      return { targetType, placementLevel: selectedLevel };
    }
    if (targetType === 'specific_users') {
      return selectedUsers.length > 0
        ? { targetType, userIds: selectedUsers.map((u) => u.id) }
        : null;
    }
    return { targetType: 'all' as const };
  }, [targetType, selectedCourseId, selectedRole, selectedLevel, selectedUsers]);

  const handlePreviewCount = async () => {
    const targetPayload = buildTargetPayload();
    if (!targetPayload) {
      toast.warning('لطفاً ابتدا گیرندگان هدف را انتخاب کنید.');
      return;
    }
    setPreviewLoading(true);
    try {
      const res = await adminNotificationsClient.previewCount(targetPayload);
      setPreviewCount(res.recipientCount);
    } catch (err) {
      setPreviewCount(null);
      toast.error('محاسبه تعداد گیرندگان ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    setPreviewCount(null);
  }, [targetType, selectedCourseId, selectedRole, selectedLevel, selectedUsers]);

  const handleAddUser = (user: AdminNotificationUserOptionDto) => {
    setSelectedUsers((prev) => (prev.some((u) => u.id === user.id) ? prev : [...prev, user]));
  };

  const handleRemoveUser = (id: string) => {
    setSelectedUsers((prev) => prev.filter((u) => u.id !== id));
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSend || sending) return;

    const trimmedTitle = title.trim();
    const trimmedMessage = message.trim();
    const trimmedUrl = actionUrl.trim();

    if (trimmedTitle.length < 2) {
      toast.warning('عنوان اعلان باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    if (trimmedMessage.length < 3) {
      toast.warning('متن اعلان باید حداقل ۳ کاراکتر باشد.');
      return;
    }
    if (trimmedUrl && !isSafeNotificationActionUrl(trimmedUrl)) {
      toast.error('لینک عملیات باید مسیر داخلی معتبر (شروع با /) یا آدرس https:// باشد.');
      return;
    }

    const targetPayload = buildTargetPayload();
    if (!targetPayload) {
      toast.warning('لطفاً فیلد مربوط به جامعه هدف را تکمیل کنید.');
      return;
    }

    setSending(true);
    try {
      const res = await adminNotificationsClient.send({
        ...targetPayload,
        type,
        title: trimmedTitle,
        message: trimmedMessage,
        actionUrl: trimmedUrl || null,
        actionLabel: actionLabel.trim() || null,
        couponCode: couponCode.trim() ? couponCode.trim().toUpperCase() : null,
      });
      toast.success(
        `اعلان برای ${formatPersianNumber(res.recipientCount)} کاربر ارسال شد.`
      );
      setTitle('');
      setMessage('');
      setActionUrl('');
      setActionLabel('');
      setCouponCode('');
      setSelectedUsers([]);
      setPreviewCount(null);
      setHistoryPage(1);
      loadHistory(1);
    } catch (err) {
      toast.error('ارسال اعلان ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await adminNotificationsClient.deleteBroadcast(deleteTarget.id, recallDelivered);
      toast.success(
        recallDelivered
          ? `اعلان و ${formatPersianNumber(res.recalledCount)} نسخه ارسال‌شده حذف شدند.`
          : 'رکورد ارسال از تاریخچه حذف شد.'
      );
      setDeleteTarget(null);
      loadHistory(historyPage);
    } catch (err) {
      toast.error('حذف اعلان ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const actionUrlInvalid =
    actionUrl.trim().length > 0 && !isSafeNotificationActionUrl(actionUrl.trim());

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="اعلان‌ها و پیام‌رسان داخلی"
        description="ارسال اعلان هدفمند درون‌برنامه‌ای به گروه‌های مختلف کاربران و بررسی نرخ مطالعه."
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'اعلان‌ها و پیام‌رسان' },
        ]}
        actions={
          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => loadHistory(historyPage)}
            icon={<RefreshCw className={`w-4 h-4 ${historyLoading ? 'animate-spin' : ''}`} />}
          >
            بروزرسانی تاریخچه
          </AdminButton>
        }
      />

      {/* Composer */}
      {canSend ? (
        <form
          onSubmit={handleSend}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-6"
        >
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <div className="h-9 w-9 rounded-xl bg-[#042A1B] text-[#7AE36A] flex items-center justify-center shrink-0">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">ارسال اعلان جدید</h2>
              <p className="text-xs text-slate-500">
                پیام بلافاصله در زنگوله هدر و صفحه اعلان‌های پنل کاربری گیرندگان نمایش داده می‌شود.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Message content */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    عنوان اعلان <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={160}
                    placeholder="مثلاً: انتشار فصل جدید دوره جاوااسکریپت"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    نوع اعلان
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as NotificationType)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  >
                    {TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {NOTIFICATION_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  متن پیام <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={1000}
                  rows={4}
                  placeholder="متن کامل و شفاف پیام را برای کاربران بنویسید..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-6 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                <div className="mt-1 text-left text-[11px] text-slate-400 tabular-nums">
                  {formatPersianNumber(message.length)} / ۱٬۰۰۰
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    لینک عملیات (اختیاری)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                    placeholder="/roadmaps یا https://..."
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 ${
                      actionUrlInvalid
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-600/20'
                    }`}
                  />
                  {actionUrlInvalid && (
                    <p className="mt-1 text-xs text-rose-600">
                      فقط مسیر داخلی (شروع با /) یا آدرس امن https:// مجاز است.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    متن دکمه لینک (اختیاری)
                  </label>
                  <input
                    type="text"
                    value={actionLabel}
                    onChange={(e) => setActionLabel(e.target.value)}
                    maxLength={80}
                    placeholder="مثلاً: مشاهده نقشه راه"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              {type === 'coupon' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    کد تخفیف مرتبط (اختیاری، برای دکمه کپی سریع)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    maxLength={40}
                    placeholder="TECHA-WELCOME15"
                    className="w-full sm:w-72 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              )}
            </div>

            {/* Targeting */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  جامعه هدف (گیرندگان)
                </label>
                <div className="space-y-1.5">
                  {TARGET_OPTIONS.map((opt) => (
                    <label
                      key={opt}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        targetType === opt
                          ? 'bg-white border-emerald-500 text-emerald-900 shadow-xs'
                          : 'bg-white/60 border-slate-200 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="targetType"
                        checked={targetType === opt}
                        onChange={() => setTargetType(opt)}
                        className="accent-emerald-700"
                      />
                      <span>{NOTIFICATION_TARGET_LABELS[opt]}</span>
                    </label>
                  ))}
                </div>
              </div>

              {targetType === 'course_buyers' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    انتخاب دوره
                  </label>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="">یک دوره را انتخاب کنید...</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetType === 'role' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    انتخاب نقش کاربری
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {USER_ROLE_LABELS[r] || r}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetType === 'placement_level' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    سطح ثبت‌شده در تعیین سطح
                  </label>
                  <select
                    value={selectedLevel}
                    onChange={(e) => setSelectedLevel(e.target.value as RoadmapNodeLevel)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                  >
                    {LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl.value} value={lvl.value}>
                        {lvl.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetType === 'specific_users' && (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="جستجو با نام یا شماره موبایل..."
                      className="w-full rounded-xl border border-slate-300 bg-white pr-9 pl-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                    />
                    {searchingUsers && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>

                  {userResults.length > 0 && (
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                      {userResults.map((u) => {
                        const already = selectedUsers.some((s) => s.id === u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            disabled={already}
                            onClick={() => handleAddUser(u)}
                            className="w-full flex items-center justify-between px-3 py-2 text-right text-xs hover:bg-slate-50 disabled:opacity-50"
                          >
                            <span className="font-semibold text-slate-900 truncate">
                              {u.fullName}
                            </span>
                            <span dir="ltr" className="font-mono text-[11px] text-slate-500 shrink-0 mr-2">
                              {u.maskedPhone}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {selectedUsers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedUsers.map((u) => (
                        <span
                          key={u.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100/80 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-900"
                        >
                          <span>{u.fullName}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveUser(u.id)}
                            aria-label={`حذف ${u.fullName}`}
                            className="hover:text-rose-700"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <AdminButton
                  variant="outline"
                  size="sm"
                  onClick={handlePreviewCount}
                  isLoading={previewLoading}
                  icon={<Users className="w-4 h-4" />}
                >
                  برآورد تعداد گیرندگان
                </AdminButton>

                {previewCount !== null && (
                  <span className="text-xs font-extrabold text-emerald-800 tabular-nums">
                    {formatPersianNumber(previewCount)} گیرنده
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <AdminButton
              type="submit"
              variant="primary"
              isLoading={sending}
              disabled={actionUrlInvalid}
              icon={<Send className="w-4 h-4" />}
            >
              ارسال اعلان
            </AdminButton>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          شما دسترسی مشاهده تاریخچه اعلان‌ها را دارید اما مجوز ارسال اعلان جدید ندارید.
        </div>
      )}

      {/* History */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-700" />
            <span>تاریخچه ارسال‌های گروهی</span>
          </h2>
        </div>

        {historyLoading ? (
          <div className="py-12 flex flex-col items-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
            <span className="text-xs">در حال دریافت تاریخچه...</span>
          </div>
        ) : broadcasts.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            هنوز اعلان گروهی ارسال نشده است.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {broadcasts.map((b) => {
              const typeMeta = NOTIFICATION_TYPE_META[b.type] || NOTIFICATION_TYPE_META.system;
              return (
                <div key={b.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-semibold ${typeMeta.badgeClass}`}>
                        {typeMeta.shortLabel}
                      </span>
                      <span>·</span>
                      <span>{NOTIFICATION_TARGET_LABELS[b.targetType]}</span>
                      {b.targetMeta?.courseTitle && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-slate-700">
                            {b.targetMeta.courseTitle}
                          </span>
                        </>
                      )}
                      {b.targetMeta?.role && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-slate-700">
                            {USER_ROLE_LABELS[b.targetMeta.role] || b.targetMeta.role}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{formatRelativePersianTime(b.createdAt)}</span>
                    </div>

                    <h3 className="mt-1.5 text-sm font-bold text-slate-900">{b.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600 line-clamp-2">
                      {b.message}
                    </p>
                  </div>

                  {/* Read-rate bar */}
                  <div className="w-full lg:w-56 shrink-0 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 tabular-nums">
                        {formatPersianNumber(b.readCount)} از {formatPersianNumber(b.recipientCount)} خوانده
                      </span>
                      <span className="font-black text-emerald-800 tabular-nums">
                        {formatPersianNumber(b.readRatePercent)}٪
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(0, b.readRatePercent))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {canSend && (
                    <div className="shrink-0 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setRecallDelivered(true);
                          setDeleteTarget(b);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف / بازپس‌گیری</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {historyTotalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between">
            <AdminButton
              variant="outline"
              size="sm"
              disabled={historyPage <= 1 || historyLoading}
              onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
              icon={<ChevronRight className="w-4 h-4" />}
            >
              قبلی
            </AdminButton>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              صفحه {formatPersianNumber(historyPage)} از {formatPersianNumber(historyTotalPages)}
            </span>
            <AdminButton
              variant="outline"
              size="sm"
              disabled={historyPage >= historyTotalPages || historyLoading}
              onClick={() => setHistoryPage((p) => Math.min(historyTotalPages, p + 1))}
              icon={<ChevronLeft className="w-4 h-4" />}
            >
              بعدی
            </AdminButton>
          </div>
        )}
      </section>

      {/* Custom Recall/Delete Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">حذف اعلان گروهی</h3>
            <p className="text-sm text-slate-600 leading-6">
              آیا می‌خواهید اعلان «{deleteTarget.title}» حذف شود؟
            </p>
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={recallDelivered}
                onChange={(e) => setRecallDelivered(e.target.checked)}
                className="mt-0.5 accent-rose-600"
              />
              <span>
                نسخه‌های تحویل‌شده به صندوق اعلان کاربران نیز حذف (بازپس‌گیری) شوند.
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton
                variant="outline"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                انصراف
              </AdminButton>
              <AdminButton
                variant="danger"
                isLoading={deleting}
                onClick={handleConfirmDelete}
              >
                تأیید و حذف
              </AdminButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
