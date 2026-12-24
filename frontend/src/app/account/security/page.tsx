'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { AccountSessionDto } from '@techa/shared';
import {
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  accountClient,
  formatPersianDate,
  formatPersianRelative,
} from '../../../lib/learning-client';
import { useToast } from '../../../components/ui/ToastProvider';
import ConfirmModal from '../../../components/ui/ConfirmModal';

function DeviceIcon({ type }: { type: AccountSessionDto['deviceType'] }) {
  if (type === 'mobile') return <Smartphone className="h-5 w-5 text-slate-600" />;
  if (type === 'tablet') return <Tablet className="h-5 w-5 text-slate-600" />;
  return <Monitor className="h-5 w-5 text-slate-600" />;
}

export default function AccountSecurityPage() {
  const toast = useToast();

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<AccountSessionDto[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  // Confirm modal state
  const [revokeTarget, setRevokeTarget] = useState<AccountSessionDto | null>(null);
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    setSessionsError(null);
    try {
      const result = await accountClient.listSessions();
      setSessions(result.sessions);
    } catch (err) {
      setSessionsError(
        err instanceof Error ? err.message : 'امکان دریافت فهرست نشست‌های فعال وجود ندارد.'
      );
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const hasMinLen = newPassword.length >= 12;
  const hasLetter = /[A-Za-z\u0600-\u06FF]/.test(newPassword);
  const hasDigit = /[0-9]/.test(newPassword);
  const matchesConfirm = confirmNewPassword.length > 0 && newPassword === confirmNewPassword;
  const isDifferentFromCurrent =
    newPassword.length > 0 && currentPassword.length > 0 && newPassword !== currentPassword;

  const canSubmitPassword =
    currentPassword.length > 0 &&
    hasMinLen &&
    hasLetter &&
    hasDigit &&
    matchesConfirm &&
    isDifferentFromCurrent;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitPassword) {
      toast.error('لطفاً تمام الزامات امنیتی رمز عبور جدید را تکمیل کنید.');
      return;
    }

    setChangingPassword(true);
    try {
      const result = await accountClient.changePassword({
        currentPassword,
        newPassword,
        confirmNewPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      toast.success(
        result.message ||
          'رمز عبور شما با موفقیت تغییر یافت. نشست فعلی فعال باقی ماند و سایر دستگاه‌ها خارج شدند.'
      );
      await loadSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در تغییر رمز عبور.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleConfirmRevokeSingle = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await accountClient.revokeSession(revokeTarget.id);
      setSessions((prev) => prev.filter((s) => s.id !== revokeTarget.id));
      toast.info('نشست انتخاب‌شده با موفقیت خاتمه یافت.');
      setRevokeTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در لغو نشست.');
    } finally {
      setRevoking(false);
    }
  };

  const handleConfirmRevokeAllOthers = async () => {
    setRevoking(true);
    try {
      const res = await accountClient.revokeOtherSessions();
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      toast.success(res.message || 'تمامی سایر نشست‌ها با موفقیت خارج شدند.');
      setRevokeAllOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در خروج از سایر دستگاه‌ها.');
    } finally {
      setRevoking(false);
    }
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-7 max-w-4xl">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          امنیت حساب و نشست‌های فعال
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          رمز عبور خود را به‌روزرسانی کنید و دستگاه‌هایی که به حساب شما وارد شده‌اند را مدیریت نمایید.
        </p>
      </header>

      {/* Change Password Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-950">تغییر رمز عبور</h2>
            <p className="mt-0.5 text-xs leading-6 text-slate-600">
              پس از تغییر رمز عبور، نشست فعلی شما فعال باقی می‌ماند و تمامی نشست‌های دیگر در سایر دستگاه‌ها به‌صورت خودکار خارج می‌شوند.
            </p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="sec-current-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              رمز عبور فعلی
            </label>
            <div className="relative max-w-md">
              <input
                id="sec-current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'مخفی کردن رمز فعلی' : 'نمایش رمز فعلی'}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sec-new-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                رمز عبور جدید
              </label>
              <div className="relative">
                <input
                  id="sec-new-password"
                  type={showNew ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'مخفی کردن رمز جدید' : 'نمایش رمز جدید'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="sec-confirm-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                تکرار رمز عبور جدید
              </label>
              <input
                id="sec-confirm-password"
                type={showNew ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>
          </div>

          {/* Password Requirements Checklist */}
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
            {[
              { ok: hasMinLen, label: 'حداقل ۱۲ کاراکتر' },
              { ok: hasLetter && hasDigit, label: 'شامل ترکیبی از حروف و اعداد' },
              { ok: matchesConfirm, label: 'تطابق رمز جدید و تکرار آن' },
              { ok: isDifferentFromCurrent, label: 'متفاوت با رمز عبور فعلی' },
            ].map((rule) => (
              <li
                key={rule.label}
                className={`flex items-center gap-2 ${
                  rule.ok ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                }`}
              >
                {rule.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                )}
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={changingPassword || !canSubmitPassword}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors disabled:opacity-50 shadow-sm"
            >
              {changingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{changingPassword ? 'در حال تغییر رمز...' : 'به‌روزرسانی رمز عبور'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Active Sessions Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-950">نشست‌های فعال حساب</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              فهرست مرورگرها و دستگاه‌هایی که هم‌اکنون به حساب شما دسترسی دارند.
            </p>
          </div>

          {otherSessionsCount > 0 && (
            <button
              type="button"
              onClick={() => setRevokeAllOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
            >
              <ShieldAlert className="h-4 w-4" />
              <span>خروج از همه سایر دستگاه‌ها ({otherSessionsCount.toLocaleString('fa-IR')})</span>
            </button>
          )}
        </div>

        {loadingSessions ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[0, 1].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : sessionsError ? (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-rose-700">{sessionsError}</p>
            <button
              type="button"
              onClick={() => void loadSessions()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>تلاش مجدد</span>
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      session.isCurrent
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <DeviceIcon type={session.deviceType} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-950">
                        {session.deviceName || `${session.browser} روی ${session.os}`}
                      </p>
                      {session.isCurrent && (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200/80">
                          نشست فعلی
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span>{session.browser}</span>
                      <span>·</span>
                      <span>{session.os}</span>
                      {session.ipAddress && (
                        <>
                          <span>·</span>
                          <span className="font-mono tabular-nums" dir="ltr">
                            IP: {session.ipAddress}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      ورود: {formatPersianDate(session.createdAt, true)} · آخرین فعالیت:{' '}
                      {formatPersianRelative(session.lastActiveAt || session.createdAt)}
                    </p>
                  </div>
                </div>

                {!session.isCurrent && (
                  <button
                    type="button"
                    onClick={() => setRevokeTarget(session)}
                    className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>خاتمه نشست</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Confirm Single Session Revoke */}
      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="خاتمه نشست دستگاه"
        description={`آیا مطمئن هستید که می‌خواهید نشست «${revokeTarget?.deviceName || ''}» را لغو کنید؟ این دستگاه فوراً از حساب کاربری خارج می‌شود.`}
        confirmLabel="خاتمه نشست"
        cancelLabel="انصراف"
        variant="danger"
        isLoading={revoking}
        onConfirm={() => void handleConfirmRevokeSingle()}
        onCancel={() => {
          if (!revoking) setRevokeTarget(null);
        }}
      />

      {/* Confirm Revoke All Other Sessions */}
      <ConfirmModal
        open={revokeAllOpen}
        title="خروج از همه سایر دستگاه‌ها"
        description="تمام نشست‌های فعال به‌جز همین دستگاه فعلی بلافاصله لغو خواهند شد. آیا ادامه می‌دهید؟"
        confirmLabel="خروج از سایر دستگاه‌ها"
        cancelLabel="انصراف"
        variant="danger"
        isLoading={revoking}
        onConfirm={() => void handleConfirmRevokeAllOthers()}
        onCancel={() => {
          if (!revoking) setRevokeAllOpen(false);
        }}
      />
    </div>
  );
}
