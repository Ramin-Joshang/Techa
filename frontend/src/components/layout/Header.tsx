'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Target,
  Timer,
  User,
  X,
} from 'lucide-react';
import { hasAnyAdminAccess } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import GlobalSearchModal from '../search/GlobalSearchModal';
import NotificationBell from '../notifications/NotificationBell';

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'مدیر ارشد',
  admin: 'مدیر پلتفرم',
  content_manager: 'مدیر محتوا',
  content_editor: 'ویراستار محتوا',
  reviewer: 'بازبین محتوا',
  student: 'دانشجو',
  user: 'کاربر',
};

const XL_NAV_LINKS = [
  { href: '/docs', label: 'دوره‌ها' },
  { href: '/roadmaps', label: 'نقشه راه' },
  { href: '/placement', label: 'تعیین سطح' },
  { href: '/interview-bank', label: 'بانک مصاحبه' },
  { href: '/qa', label: 'پرسش و پاسخ' },
];

const LG_PRIMARY_LINKS = [
  { href: '/docs', label: 'دوره‌ها' },
  { href: '/roadmaps', label: 'نقشه راه' },
  { href: '/qa', label: 'پرسش و پاسخ' },
];

const LG_DROPDOWN_LINKS = [
  {
    href: '/placement',
    label: 'تعیین سطح رایگان',
    subtitle: 'تشخیص سطح و ترسیم نقشه راه در ۵ دقیقه',
    icon: Target,
    tone: 'bg-indigo-50 text-indigo-600',
  },
  {
    href: '/interview-bank',
    label: 'بانک سوالات مصاحبه',
    subtitle: 'سوالات ۴ فازی از غربالگری تا سنیور',
    icon: Briefcase,
    tone: 'bg-violet-50 text-violet-600',
  },
  {
    href: '/interview-bank/mock',
    label: 'شبیه‌ساز مصاحبه',
    subtitle: 'تمرین زمان‌دار و کارنامه آمادگی شغلی',
    icon: Timer,
    tone: 'bg-amber-50 text-amber-600',
  },
];

const MOBILE_SECTIONS = [
  {
    title: 'آموزش',
    items: [
      { href: '/docs', label: 'دوره‌ها', icon: BookOpen, tone: 'text-emerald-600' },
      { href: '/roadmaps', label: 'نقشه راه', icon: Compass, tone: 'text-indigo-600' },
      { href: '/placement', label: 'تعیین سطح رایگان', icon: Target, tone: 'text-blue-600' },
    ],
  },
  {
    title: 'بازار کار و جامعه',
    items: [
      { href: '/interview-bank', label: 'بانک مصاحبه', icon: Briefcase, tone: 'text-violet-600' },
      { href: '/interview-bank/mock', label: 'شبیه‌ساز مصاحبه', icon: Timer, tone: 'text-amber-600' },
      { href: '/qa', label: 'پرسش و پاسخ', icon: MessageSquareText, tone: 'text-indigo-600' },
    ],
  },
];

export default function Header() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isMac, setIsMac] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatarUrl]);

  // Auto-close all menus on navigation
  useEffect(() => {
    setDrawerOpen(false);
    setProfileOpen(false);
    setMoreOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (drawerOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return undefined;
  }, [drawerOpen]);

  // Close dropdowns / drawer on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
        setMoreOpen(false);
        setSearchOpen(false);
        setDrawerOpen(false);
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
    if (typeof navigator !== 'undefined') {
      setIsMac(/Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  // Dedicated Admin, Student Account, Full-Page Exercise IDE & Distraction-Free Exam Room shells provide their own navigation
  if (
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/account') ||
    pathname?.startsWith('/exercises') ||
    pathname?.startsWith('/exams/attempts')
  ) {
    return null;
  }

  const hasAdmin = Boolean(user && user.status === 'active' && hasAnyAdminAccess(user.roles));
  const fullName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.phoneMasked
    : '';
  const firstName = user?.firstName?.trim() || fullName;
  const primaryRole = user?.roles?.[0] ? ROLE_LABELS[user.roles[0]] || user.roles[0] : 'کاربر';
  const avatarInitial = fullName ? fullName.trim().charAt(0) : 'ت';

  const openGlobalSearch = () => {
    setDrawerOpen(false);
    setProfileOpen(false);
    setMoreOpen(false);
    setSearchOpen(true);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setProfileOpen(false);
      setDrawerOpen(false);
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const isActive = (path: string) => {
    if (path === '/') return pathname === '/';
    if (path === '/roadmaps') {
      return pathname === '/roadmap' || (pathname?.startsWith('/roadmaps') ?? false);
    }
    if (path === '/interview-bank/mock') {
      return pathname?.startsWith('/interview-bank/mock') ?? false;
    }
    if (path === '/interview-bank') {
      return (pathname?.startsWith('/interview-bank') ?? false) && !(pathname?.startsWith('/interview-bank/mock') ?? false);
    }
    return pathname?.startsWith(path) ?? false;
  };

  const isDropdownActive =
    (pathname?.startsWith('/placement') ?? false) ||
    (pathname?.startsWith('/interview-bank') ?? false);

  return (
    <>
      <header className="sticky top-0 z-40 h-16 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Right Zone (RTL Start): Mobile Toggle + Logo + Desktop Nav */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-5 lg:gap-6">
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen((prev) => !prev)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 lg:hidden"
                aria-label={drawerOpen ? 'بستن منو' : 'باز کردن منو'}
                aria-expanded={drawerOpen}
                aria-controls="public-right-drawer"
              >
                {drawerOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
              </button>

              <Link
                href="/"
                className="flex shrink-0 items-center transition-opacity hover:opacity-90"
                aria-label="صفحه اصلی تکا"
              >
                <div className="relative h-7 w-24 sm:h-8 sm:w-28">
                  <Image
                    src="/images/logo-dark.svg"
                    alt="تکا - اکوسیستم آموزش برنامه‌نویسی وب"
                    fill
                    priority
                    className="object-contain"
                  />
                </div>
              </Link>
            </div>

            {/* Wide Desktop Navigation (xl >= 1280px): 5 Crisp Single-Line Links */}
            <nav aria-label="ناوبری اصلی" className="hidden items-center gap-1 xl:flex">
              {XL_NAV_LINKS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors ${
                      active
                        ? 'bg-emerald-50 font-semibold text-emerald-700'
                        : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Small Desktop / 13-inch Laptop Navigation (lg 1024px–1279px): 3 Links + Smart Dropdown */}
            <nav aria-label="ناوبری اصلی لپ‌تاپ" className="hidden items-center gap-1 lg:flex xl:hidden">
              {LG_PRIMARY_LINKS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors ${
                      active
                        ? 'bg-emerald-50 font-semibold text-emerald-700'
                        : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <div ref={moreRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMoreOpen((prev) => !prev)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors ${
                    isDropdownActive || moreOpen
                      ? 'bg-emerald-50 font-semibold text-emerald-700'
                      : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <span>مسیر و مصاحبه</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      moreOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {moreOpen && (
                  <div
                    role="menu"
                    aria-label="مسیر و مصاحبه"
                    className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10"
                  >
                    {LG_DROPDOWN_LINKS.map((sub) => {
                      const SubIcon = sub.icon;
                      const active = isActive(sub.href);
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          role="menuitem"
                          onClick={() => setMoreOpen(false)}
                          className={`flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                            active ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div
                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${sub.tone}`}
                          >
                            <SubIcon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-bold ${
                                active ? 'text-emerald-700' : 'text-slate-900'
                              }`}
                            >
                              {sub.label}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">{sub.subtitle}</p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Left Zone (RTL End): Utility Icons & Profile / Login */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Compact Search Trigger (xl+ shows label + Ctrl+K badge) */}
            <button
              type="button"
              onClick={openGlobalSearch}
              className="hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50/80 px-3 text-slate-600 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 xl:inline-flex"
              aria-label="جستجوی سریع (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-xs font-medium">جستجو</span>
              <kbd
                dir="ltr"
                className="inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500"
              >
                {isMac ? '⌘K' : 'Ctrl+K'}
              </kbd>
            </button>

            {/* Icon-Only Search Trigger (< xl) */}
            <button
              type="button"
              onClick={openGlobalSearch}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 xl:hidden"
              aria-label="جستجوی سریع"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Notification Bell (Authenticated Users Only) */}
            {isAuthenticated && user && <NotificationBell variant="light" />}

            {/* Cart Icon with Badge */}
            <Link
              href="/cart"
              aria-label={
                itemCount > 0
                  ? `سبد خرید (${itemCount.toLocaleString('fa-IR')} دوره)`
                  : 'سبد خرید'
              }
              className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                isActive('/cart') || isActive('/checkout')
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <ShoppingCart className="h-4 w-4" />
              {itemCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -left-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-black text-white ring-2 ring-white tabular-nums"
                >
                  {itemCount > 9 ? '۹+' : itemCount.toLocaleString('fa-IR')}
                </span>
              )}
            </Link>

            {/* User Profile Dropdown / Login CTA */}
            {isAuthenticated && user ? (
              <div ref={profileRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label="منوی حساب کاربری"
                  className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 xl:pl-2.5 xl:pr-1.5"
                >
                  {user.avatarUrl && !avatarFailed ? (
                    <img
                      src={user.avatarUrl}
                      alt={fullName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="h-6 w-6 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-black text-white">
                      {avatarInitial}
                    </span>
                  )}
                  <span className="hidden max-w-[96px] truncate xl:inline">{firstName}</span>
                  <ChevronDown
                    className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform duration-200 xl:inline ${
                      profileOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    aria-label="گزینه‌های حساب کاربری"
                    className="absolute left-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl shadow-slate-900/10"
                  >
                    <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-slate-900">{fullName}</span>
                        <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                          {primaryRole}
                        </span>
                      </div>
                      <p className="mt-0.5 text-right font-mono text-[11px] text-slate-500" dir="ltr">
                        {user.phoneMasked}
                      </p>
                    </div>

                    <div className="flex flex-col gap-0.5 p-1.5">
                      <Link
                        href="/account"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-emerald-700"
                      >
                        <LayoutDashboard className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>پروفایل و دوره‌های من</span>
                      </Link>

                      <Link
                        href="/account/notifications"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-emerald-700"
                      >
                        <Bell className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>اعلان‌های من</span>
                      </Link>

                      {hasAdmin && (
                        <Link
                          href="/admin"
                          role="menuitem"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                        >
                          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                          <span>پنل مدیریت</span>
                        </Link>
                      )}
                    </div>

                    <div className="border-t border-slate-100 p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Compact Icon Login (< sm) to guarantee zero overflow at 320px */}
                <Link
                  href="/login"
                  aria-label="ورود یا ثبت‌نام"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition-colors hover:bg-emerald-700 sm:hidden"
                >
                  <User className="h-4 w-4" />
                </Link>

                {/* Full Compact Emerald Login CTA (sm+) */}
                <Link
                  href="/login"
                  className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition-colors hover:bg-emerald-700 sm:inline-flex"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" />
                  <span>ورود / ثبت‌نام</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Global Instant Search Modal (Ctrl + K / Cmd + K) */}
      <GlobalSearchModal
        open={searchOpen}
        onOpen={openGlobalSearch}
        onClose={() => setSearchOpen(false)}
      />

      {/* Mobile/Tablet RTL Slide-Over Drawer Backdrop (< lg only) */}
      {drawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-[65] bg-slate-900/40 backdrop-blur-sm lg:hidden print:hidden"
        />
      )}

      {/* Mobile/Tablet Light RTL Slide-Over Drawer (< lg only) */}
      <aside
        id="public-right-drawer"
        aria-label="منوی موبایل صفحات"
        aria-hidden={!drawerOpen}
        className={`fixed inset-y-0 right-0 z-[70] flex w-[300px] max-w-[88vw] flex-col border-l border-slate-200 bg-white text-slate-900 shadow-2xl transition-transform duration-200 ease-out sm:w-[330px] lg:hidden print:hidden ${
          drawerOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Top Bar */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 px-4">
          <Link
            href="/"
            onClick={() => setDrawerOpen(false)}
            className="flex shrink-0 items-center"
            aria-label="صفحه اصلی تکا"
          >
            <div className="relative h-7 w-24">
              <Image src="/images/logo-dark.svg" alt="تکا" fill className="object-contain" />
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="بستن منو"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* User Summary Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
            {isAuthenticated && user ? (
              <div className="flex items-center gap-3">
                {user.avatarUrl && !avatarFailed ? (
                  <img
                    src={user.avatarUrl}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-black text-white">
                    {avatarInitial}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-slate-900">{fullName}</p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-emerald-700">
                    {primaryRole}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-bold text-slate-900">به تکا خوش آمدید</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  برای ذخیره پیشرفت دوره‌ها، حل تمرین و دریافت کد تخفیف وارد شوید.
                </p>
              </div>
            )}
          </div>

          {/* Search Button */}
          <button
            type="button"
            onClick={openGlobalSearch}
            className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right text-xs font-medium text-slate-500 shadow-sm transition-colors hover:border-slate-300 hover:text-slate-900"
          >
            <Search className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="truncate">جستجو در دوره‌ها، مصاحبه و Q&amp;A...</span>
          </button>

          {/* Categorized Navigation Groups */}
          {MOBILE_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1.5">
              <p className="px-2 text-[11px] font-bold text-slate-400">{section.title}</p>
              <nav aria-label={section.title} className="flex flex-col gap-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs transition-colors ${
                        active
                          ? 'bg-emerald-50 font-bold text-emerald-700'
                          : 'font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-emerald-600' : item.tone
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ChevronLeft
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                      />
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}

          {/* Account Group */}
          <div className="space-y-1.5 border-t border-slate-100 pt-4">
            <p className="px-2 text-[11px] font-bold text-slate-400">حساب کاربری</p>
            <div className="flex flex-col gap-1">
              {isAuthenticated && user ? (
                <>
                  <Link
                    href="/account"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <span className="inline-flex items-center gap-3">
                      <LayoutDashboard className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>پروفایل و دوره‌های من</span>
                    </span>
                    <ChevronLeft className="h-3.5 w-3.5 text-slate-300" />
                  </Link>
                  <Link
                    href="/account/notifications"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <span className="inline-flex items-center gap-3">
                      <Bell className="h-4 w-4 shrink-0 text-indigo-600" />
                      <span>اعلان‌ها</span>
                    </span>
                    <ChevronLeft className="h-3.5 w-3.5 text-slate-300" />
                  </Link>
                  {hasAdmin && (
                    <Link
                      href="/admin"
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-200"
                    >
                      <span className="inline-flex items-center gap-3">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>پنل مدیریت</span>
                      </span>
                      <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-right text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4 shrink-0" />
                    <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/cart"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <span className="inline-flex items-center gap-3">
                    <ShoppingCart className="h-4 w-4 shrink-0 text-slate-500" />
                    <span>سبد خرید</span>
                  </span>
                  {itemCount > 0 && (
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white tabular-nums">
                      {itemCount.toLocaleString('fa-IR')}
                    </span>
                  )}
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Prominent Emerald Bottom CTA */}
        <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 p-4">
          {isAuthenticated && user ? (
            <Link
              href="/placement"
              onClick={() => setDrawerOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition-colors hover:bg-emerald-700"
            >
              <Target className="h-4 w-4" />
              <span>تعیین سطح رایگان</span>
            </Link>
          ) : (
            <Link
              href="/login"
              onClick={() => setDrawerOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition-colors hover:bg-emerald-700"
            >
              <LogIn className="h-4 w-4" />
              <span>ورود / ثبت‌نام در تکا</span>
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}
