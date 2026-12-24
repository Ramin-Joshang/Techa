'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { AccountProfileDto } from '@techa/shared';
import {
  Camera,
  Check,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { accountClient, formatPersianDate } from '../../../lib/learning-client';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/ToastProvider';
import { UserAvatar } from '../../../components/account/AccountShell';

const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_BIO_LENGTH = 500;

export default function AccountProfilePage() {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<AccountProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await accountClient.getProfile();
      setProfile(data);
      setFirstName(data.firstName || '');
      setLastName(data.lastName || '');
      setBio(data.bio || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'امکان دریافت اطلاعات پروفایل وجود ندارد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleAvatarSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
      toast.error('فقط فرمت‌های تصویری JPG، PNG و WebP مجاز هستند.');
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      toast.error('حجم تصویر پروفایل نباید بیشتر از ۲ مگابایت باشد.');
      return;
    }

    setUploadingAvatar(true);
    try {
      const result = await accountClient.uploadAvatar(file);
      setProfile(result.profile);
      await refreshUser();
      toast.success('تصویر پروفایل با موفقیت به‌روزرسانی شد.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در بارگذاری تصویر پروفایل.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!profile?.avatarUrl) return;
    setRemovingAvatar(true);
    try {
      const updated = await accountClient.updateProfile({ avatarUrl: null });
      setProfile(updated);
      await refreshUser();
      toast.info('تصویر پروفایل حذف شد.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در حذف تصویر پروفایل.');
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedFirst = firstName.trim();
    if (trimmedFirst.length < 2) {
      toast.error('نام باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    if (bio.trim().length > MAX_BIO_LENGTH) {
      toast.error('بیوگرافی نمی‌تواند بیش از ۵۰۰ کاراکتر باشد.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await accountClient.updateProfile({
        firstName: trimmedFirst,
        lastName: lastName.trim() || null,
        bio: bio.trim() || null,
      });
      setProfile(updated);
      setFirstName(updated.firstName || '');
      setLastName(updated.lastName || '');
      setBio(updated.bio || '');
      await refreshUser();
      toast.success('تغییرات پروفایل با موفقیت ذخیره شد.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات پروفایل.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-44 rounded-xl bg-slate-200/80" />
        <div className="h-40 rounded-2xl border border-slate-200 bg-white" />
        <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-rose-700">
          {error || 'امکان بارگذاری پروفایل وجود ندارد.'}
        </p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const displayName =
    [firstName || profile.firstName, lastName || profile.lastName].filter(Boolean).join(' ') ||
    profile.phoneMasked;

  return (
    <div className="space-y-6 max-w-3xl">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">پروفایل کاربری</h1>
        <p className="mt-1 text-sm text-slate-600">
          تصویر پروفایل، نام نمایشی و معرفی کوتاه خود را مدیریت کنید.
        </p>
      </header>

      {/* Avatar Section */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6">
        <h2 className="text-sm font-bold text-slate-950">تصویر پروفایل</h2>
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-5">
          <UserAvatar avatarUrl={profile.avatarUrl} name={displayName} size="xl" />

          <div className="flex-1 min-w-0">
            <p className="text-xs leading-6 text-slate-600">
              فرمت‌های مجاز: <span className="font-semibold text-slate-800">JPG، PNG و WebP</span>{' '}
              — حداکثر حجم مجاز <span className="font-semibold text-slate-800">۲ مگابایت</span>.
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleAvatarSelected(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingAvatar || removingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors disabled:opacity-60"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                <span>{uploadingAvatar ? 'در حال بارگذاری...' : 'انتخاب تصویر جدید'}</span>
              </button>

              {profile.avatarUrl && (
                <button
                  type="button"
                  disabled={uploadingAvatar || removingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors disabled:opacity-60"
                >
                  {removingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>حذف تصویر</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Profile Info Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200/90 bg-white p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-950">اطلاعات فردی</h2>
          <p className="text-xs text-slate-500">
            عضویت از <span className="font-medium text-slate-700">{formatPersianDate(profile.createdAt)}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-first-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              نام <span className="text-rose-600">*</span>
            </label>
            <input
              id="profile-first-name"
              type="text"
              required
              minLength={2}
              maxLength={50}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="نام خود را وارد کنید"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          <div>
            <label
              htmlFor="profile-last-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              نام خانوادگی
            </label>
            <input
              id="profile-last-name"
              type="text"
              maxLength={50}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="نام خانوادگی (اختیاری)"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            شماره موبایل تاییدشده
          </label>
          <input
            type="text"
            readOnly
            disabled
            dir="ltr"
            value={profile.phoneMasked}
            className="w-full sm:max-w-xs rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-500 cursor-not-allowed text-left"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="profile-bio"
              className="block text-xs font-semibold text-slate-700"
            >
              بیوگرافی کوتاه
            </label>
            <span
              className={`text-[11px] tabular-nums ${
                bio.length > MAX_BIO_LENGTH ? 'text-rose-600 font-bold' : 'text-slate-400'
              }`}
            >
              {bio.length.toLocaleString('fa-IR')} / {MAX_BIO_LENGTH.toLocaleString('fa-IR')}
            </span>
          </div>
          <textarea
            id="profile-bio"
            rows={4}
            maxLength={MAX_BIO_LENGTH}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="درباره مسیر یادگیری، حوزه علاقه‌مندی یا مهارت‌های خود بنویسید..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm leading-6 text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-y"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60 shadow-sm"
          >
            {savingProfile ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{savingProfile ? 'در حال ذخیره...' : 'ذخیره اطلاعات پروفایل'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
