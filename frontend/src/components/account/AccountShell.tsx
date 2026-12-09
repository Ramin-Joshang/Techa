'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark,
  BookOpen,
  Code2,
  LayoutDashboard,
  Loader2,
  LogOut,
  ReceiptText,
  Shield,
  ShieldCheck,
  StickyNote,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { exercisesClient } from '../../lib/exercises-client';
import { useToast } from '../ui/ToastProvider';

const ACCOUNT_NAV = [
  { href: '/account', label: 'داشبورد', icon: LayoutDashboard, exact: true },
  { href: '/account/courses', label: 'دوره‌های من', icon: BookOpen, exact: false },
  { href: '/account/exercises', label: 'تمرین‌ها و بازخوردها', icon: Code2, exact: false },
  { href: '/account/orders', label: 'سفارش‌ها و فاکتورها', icon: ReceiptText, exact: false },
  { href: '/account/bookmarks', label: 'نشان‌شده‌ها', icon: Bookmark, exact: false },
  { href: '/account/notes', label: 'یادداشت‌های من', icon: StickyNote, exact: false },
  { href: '/account/profile', label: 'پروفایل', icon: UserIcon, exact: false },
  { href: '/account/security', label: 'امنیت و نشست‌ها', icon: Shield, exact: false },
] as const;

export function UserAvatar({
  avatarUrl,
  name,
  size = 'md',
}: {
  avatarUrl?: string | null;
  name?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initial = (name || 'ک').trim().charAt(0) || 'ک';

  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-14 w-14 text-lg'
        : size === 'xl'
          ? 'h-20 w-20 text-2xl'
          : 'h-11 w-11 text-sm';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'تصویر پروفایل'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-2xl object-cover ring-1 ring-slate-200 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} shrink-0 rounded-2xl bg-[#042A1B] text-[#7AE36A] font-bold flex items-center justify-center ring-1 ring-emerald-950/15 select-none`}
    >
      {initial}
    </div>
  );
}

export default function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);
  const [unreadExerciseFeedback, setUnreadExerciseFeedback] = useState(0);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const target = pathname && pathname.startsWith('/account') ? pathname : '/account';
      router.replace(`/login?redirect=${encodeURIComponent(target)}`);
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    let cancelled = false;
    exercisesClient
      .getAccountExercises({ limit: 1 })
      .then((res) => {
        if (!cancelled) {
          setUnreadExerciseFeedback(res.unreadFeedbackCount || 0);
        }
      })
      .catch(() => {
        // Non-critical badge fetch; ignore quietly
      });
    return () => {
      cancelled = true;
    };
  }, [isLoading, isAuthenticated, pathname]);

  if (isLoading || !isAuthenticated || !user) {
    return (
      <div className="min-h-[65vh] bg-slate-50/70 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
          <p className="text-sm font-medium">در حال بارگذاری حساب کاربری...</p>
        </div>
      </div>
    );
  }

  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    user.phoneMasked ||
    'دانشجوی تکا';

  const isAdmin =
    Array.isArray(user.roles) &&
    (user.roles.includes('admin') || user.roles.includes('super_admin'));

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.info('با موفقیت از حساب کاربری خارج شدید.');
      router.push('/');
    } catch {
      toast.error('خطا در خروج از حساب کاربری.');
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50/70 border-t border-slate-200/80 print:min-h-0 print:bg-white print:border-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-9 print:max-w-none print:p-0">
        {/* Mobile & Tablet Horizontal Navigation Strip */}
        <div className="lg:hidden mb-6 print:hidden">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar avatarUrl={user.avatarUrl} name={displayName} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-950 truncate">{displayName}</p>
                <p className="text-xs text-slate-500 font-mono tabular-nums" dir="ltr">
                  {user.phoneMasked}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>

          <nav
            aria-label="منوی حساب کاربری"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          >
            {ACCOUNT_NAV.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname?.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors shrink-0 ${
                    active
                      ? 'bg-[#042A1B] text-white'
                      : 'bg-white text-slate-600 border border-slate-200/90 hover:text-slate-950 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#7AE36A]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                  {item.href === '/account/exercises' && unreadExerciseFeedback > 0 && (
                    <span
                      className={`inline-flex min-w-4 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        active ? 'bg-[#7AE36A] text-[#042A1B]' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {unreadExerciseFeedback.toLocaleString('fa-IR')}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col lg:flex-row items-start gap-7 print:block">
          {/* Desktop Sticky Sidebar */}
          <aside className="hidden lg:flex w-64 shrink-0 flex-col sticky top-24 rounded-2xl border border-slate-200/90 bg-white overflow-hidden print:hidden">
            {/* User Identity Header */}
            <div className="p-5 border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white">
              <div className="flex items-center gap-3">
                <UserAvatar avatarUrl={user.avatarUrl} name={displayName} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-950 truncate">{displayName}</p>
                  <p
                    className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums truncate"
                    dir="ltr"
                  >
                    {user.phoneMasked}
                  </p>
                </div>
              </div>
              {user.bio && (
                <p className="mt-3 text-xs leading-5 text-slate-600 line-clamp-2">{user.bio}</p>
              )}
            </div>

            {/* Primary Navigation */}
            <nav aria-label="منوی حساب کاربری" className="p-2.5 flex flex-col gap-1">
              {ACCOUNT_NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#042A1B] text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[#7AE36A]' : 'text-slate-400'}`}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.href === '/account/exercises' && unreadExerciseFeedback > 0 && (
                      <span
                        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          active ? 'bg-[#7AE36A] text-[#042A1B]' : 'bg-rose-600 text-white'
                        }`}
                      >
                        {unreadExerciseFeedback.toLocaleString('fa-IR')}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Footer Utilities */}
            <div className="p-2.5 pt-2 border-t border-slate-100 flex flex-col gap-1">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold text-emerald-800 hover:bg-emerald-50/70 transition-colors"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>پنل مدیریت</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
              </button>
            </div>
          </aside>

          {/* Main Workspace Canvas */}
          <div className="flex-1 min-w-0 w-full">{children}</div>
        </div>
      </div>
    </div>
  );
}
