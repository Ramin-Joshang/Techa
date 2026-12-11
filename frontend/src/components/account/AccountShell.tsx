'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  Code2,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  ReceiptText,
  Shield,
  ShieldCheck,
  ShoppingCart,
  StickyNote,
  User as UserIcon,
  X,
} from 'lucide-react';
import { hasAnyAdminAccess } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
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
          : 'h-10 w-10 text-sm';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'تصویر پروفایل'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-xl object-cover ring-1 ring-slate-200 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} shrink-0 rounded-xl bg-[#042A1B] text-[#7AE36A] font-bold flex items-center justify-center ring-1 ring-emerald-950/15 select-none`}
    >
      {initial}
    </div>
  );
}

export default function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();
  const toast = useToast();

  const [loggingOut, setLoggingOut] = useState(false);
  const [unreadExerciseFeedback, setUnreadExerciseFeedback] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [sidebarProfileOpen, setSidebarProfileOpen] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (mobileDrawerOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return undefined;
  }, [mobileDrawerOpen]);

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
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
          <p className="text-sm font-medium">در حال بارگذاری پنل کاربری...</p>
        </div>
      </div>
    );
  }

  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    user.phoneMasked ||
    'دانشجوی تکا';

  const hasAdmin = Boolean(user.status === 'active' && hasAnyAdminAccess(user.roles));

  const activeNavItem =
    ACCOUNT_NAV.find((item) =>
      item.exact
        ? pathname === item.href
        : pathname === item.href || pathname?.startsWith(`${item.href}/`)
    ) || ACCOUNT_NAV[0];

  const handleLogout = async () => {
    if (loggingOut) return;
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

  const renderSidebarNavContent = (isDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Collapsible User Profile Accordion */}
      <div className="p-3.5 border-b border-slate-100">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setSidebarProfileOpen((prev) => !prev)}
            aria-expanded={sidebarProfileOpen}
            className="w-full p-3 flex items-center justify-between gap-2.5 text-right hover:bg-slate-100/70 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <UserAvatar avatarUrl={user.avatarUrl} name={displayName} size="md" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-950 truncate">{displayName}</p>
                <p
                  className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums truncate"
                  dir="ltr"
                >
                  {user.phoneMasked}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                sidebarProfileOpen ? 'rotate-180 text-emerald-700' : ''
              }`}
            />
          </button>

          {sidebarProfileOpen && (
            <div className="border-t border-slate-200/80 bg-white p-1.5 flex flex-col gap-0.5">
              <Link
                href="/account/profile"
                onClick={() => isDrawer && setMobileDrawerOpen(false)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-800 transition-colors"
              >
                <UserIcon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>ویرایش پروفایل</span>
              </Link>
              <Link
                href="/account/security"
                onClick={() => isDrawer && setMobileDrawerOpen(false)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-800 transition-colors"
              >
                <Shield className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>امنیت و نشست‌ها</span>
              </Link>
              {hasAdmin && (
                <Link
                  href="/admin"
                  onClick={() => isDrawer && setMobileDrawerOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100/80 transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>ورود به پنل مدیریت</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50 text-right"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Account Panel Stacked Vertical Navigation */}
      <nav aria-label="منوی اختصاصی پنل کاربری" className="flex-1 overflow-y-auto p-3 flex flex-col gap-1">
        {ACCOUNT_NAV.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname?.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isDrawer && setMobileDrawerOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-[#042A1B] text-white'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-950'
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

      {/* Dedicated Account Footer Actions */}
      <div className="p-3 border-t border-slate-100 flex flex-col gap-1 shrink-0">
        <Link
          href="/docs"
          onClick={() => isDrawer && setMobileDrawerOpen(false)}
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100/80 transition-colors"
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>مشاهده دوره‌های سایت</span>
        </Link>
        {hasAdmin && (
          <Link
            href="/admin"
            onClick={() => isDrawer && setMobileDrawerOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 transition-colors"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>پنل مدیریت</span>
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50 text-right"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col print:min-h-0 print:bg-white">
      {/* Dedicated Student Account Top Bar (No Public Navigation Links) */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 print:hidden">
        <div className="h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Start (Right): Mobile Drawer Trigger + Account Panel Brand & Section Breadcrumb */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
              aria-label={mobileDrawerOpen ? 'بستن منوی پنل کاربری' : 'باز کردن منوی پنل کاربری'}
              aria-expanded={mobileDrawerOpen}
            >
              {mobileDrawerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <Link
              href="/account"
              className="inline-flex items-center gap-2 shrink-0"
              aria-label="پنل کاربری تکا"
            >
              <div className="relative h-8 w-8 rounded-xl bg-[#042A1B] flex items-center justify-center p-1.5 shrink-0">
                <Image
                  src="/images/favicon.svg"
                  alt="تکا"
                  width={20}
                  height={20}
                  className="object-contain"
                />
              </div>
              <span className="text-sm font-extrabold text-slate-950 whitespace-nowrap">
                پنل کاربری تکا
              </span>
            </Link>

            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-slate-600 truncate">
              {activeNavItem.label}
            </span>
          </div>

          {/* End (Left): Site Shortcut + Cart + Collapsible Profile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/docs"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5 text-emerald-700" />
              <span>مشاهده دوره‌ها</span>
            </Link>

            <Link
              href="/cart"
              aria-label="سبد خرید"
              className="relative inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition-colors shrink-0"
            >
              <ShoppingCart className="h-4 w-4" />
              {itemCount > 0 && (
                <span className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#042A1B] text-[#7AE36A] text-[10px] font-black flex items-center justify-center tabular-nums">
                  {itemCount > 9 ? '۹+' : itemCount.toLocaleString('fa-IR')}
                </span>
              )}
            </Link>

            {/* Collapsible Top-Bar User Profile Dropdown */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="گزینه‌های پروفایل"
                className="inline-flex items-center gap-2 h-9 pl-2.5 pr-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <UserAvatar avatarUrl={user.avatarUrl} name={displayName} size="sm" />
                <span className="hidden md:inline max-w-[120px] truncate">{displayName}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                    profileMenuOpen ? 'rotate-180 text-emerald-700' : ''
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-60 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden z-50"
                >
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900 truncate">{displayName}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5 text-right" dir="ltr">
                      {user.phoneMasked}
                    </p>
                  </div>
                  <div className="p-1.5 flex flex-col gap-0.5">
                    <Link
                      href="/account/profile"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-800 transition-colors"
                    >
                      <UserIcon className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>ویرایش پروفایل</span>
                    </Link>
                    <Link
                      href="/account/security"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-800 transition-colors"
                    >
                      <Shield className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>امنیت و نشست‌ها</span>
                    </Link>
                    {hasAdmin && (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                      >
                        <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span>پنل مدیریت</span>
                      </Link>
                    )}
                    <Link
                      href="/"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <ExternalLink className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>بازگشت به صفحه اصلی سایت</span>
                    </Link>
                  </div>
                  <div className="p-1.5 border-t border-slate-100">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب کاربری'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Right-Side Slide-Out Drawer (Dedicated Account Menu Only) */}
      <div
        aria-hidden={!mobileDrawerOpen}
        onClick={() => setMobileDrawerOpen(false)}
        className={`lg:hidden fixed inset-0 z-[65] bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-200 print:hidden ${
          mobileDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />
      <aside
        aria-label="منوی موبایل پنل کاربری"
        aria-hidden={!mobileDrawerOpen}
        className={`lg:hidden fixed inset-y-0 right-0 z-[70] w-[290px] max-w-[85vw] bg-white border-l border-slate-200 shadow-2xl flex flex-col transition-transform duration-200 ease-out print:hidden ${
          mobileDrawerOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-sm font-extrabold text-slate-950">پنل کاربری تکا</span>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="بستن منو"
            className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">{renderSidebarNavContent(true)}</div>
      </aside>

      {/* Workspace Body: Dedicated Desktop Right Sidebar + Main Content Canvas */}
      <div className="flex-1 flex items-stretch min-h-0 print:block">
        <aside className="hidden lg:flex w-64 shrink-0 sticky top-16 h-[calc(100dvh-4rem)] border-l border-slate-200 bg-white flex-col print:hidden">
          {renderSidebarNavContent(false)}
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-6xl mx-auto w-full print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
