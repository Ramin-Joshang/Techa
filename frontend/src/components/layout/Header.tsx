'use client';

import React, { useState, useRef, useEffect } from 'react';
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
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  PhoneCall,
  Search,
  ShieldCheck,
  ShoppingCart,
  Target,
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

const NAV_LINKS = [
  { href: '/', label: 'صفحه اصلی', icon: Home },
  { href: '/docs', label: 'دوره‌ها', icon: BookOpen },
  { href: '/roadmaps', label: 'نقشه راه', icon: Compass },
  { href: '/placement', label: 'تعیین سطح', icon: Target },
  { href: '/interview-bank', label: 'بانک مصاحبه', icon: Briefcase },
  { href: '/qa', label: 'پرسش و پاسخ', icon: MessageSquareText },
  { href: '/about', label: 'درباره ما', icon: Info },
  { href: '/faq', label: 'سوالات متداول', icon: HelpCircle },
  { href: '/contact', label: 'تماس با ما', icon: PhoneCall },
];

export default function Header() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerProfileOpen, setDrawerProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isMac, setIsMac] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);

  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatarUrl]);

  // Close menus cleanly on navigation
  useEffect(() => {
    setDrawerOpen(false);
    setDrawerProfileOpen(false);
    setProfileOpen(false);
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

  // Close dropdown / drawer on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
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
  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.phoneMasked
    : '';
  const primaryRole = user?.roles?.[0] ? ROLE_LABELS[user.roles[0]] || user.roles[0] : 'کاربر';
  const avatarInitial = displayName ? displayName.trim().charAt(0) : 'ت';

  const openGlobalSearch = () => {
    setDrawerOpen(false);
    setProfileOpen(false);
    setSearchOpen(true);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setProfileOpen(false);
      setDrawerOpen(false);
      setDrawerProfileOpen(false);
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
    return pathname?.startsWith(path) ?? false;
  };

  return (
    <>
      <header className="sticky top-0 z-50 w-full bg-[#042A1B]/95 backdrop-blur-md border-b border-[#7AE36A]/20 shadow-md shadow-black/15 print:hidden">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Zone 1 (Right / Start): Mobile Drawer Toggle (< lg only) + Brand Logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-[#7AE36A] hover:border-[#7AE36A]/40 transition-colors shrink-0"
              aria-label={drawerOpen ? 'بستن منو' : 'باز کردن منو'}
              aria-expanded={drawerOpen}
              aria-controls="public-right-drawer"
            >
              {drawerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <Link
              href="/"
              className="flex items-center shrink-0 transition-opacity hover:opacity-90"
              aria-label="صفحه اصلی تکا"
            >
              <div className="relative w-24 h-7 sm:w-28 sm:h-8">
                <Image
                  src="/images/logo-light.svg"
                  alt="تکا - پلتفرم آموزش و کارآموزی برنامه‌نویسی وب"
                  fill
                  priority
                  className="object-contain"
                />
              </div>
            </Link>
          </div>

          {/* Zone 2 (Center): Clean Single-Line Desktop Navigation (lg+) */}
          <nav
            aria-label="ناوبری اصلی"
            className="hidden lg:flex items-center gap-4 xl:gap-6 min-w-0"
          >
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative py-1 text-[13px] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#7AE36A] font-bold'
                      : 'text-white/80 hover:text-white font-medium'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-[#7AE36A]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3 (Left / End): Compact Search + Cart + Auth / Minimal Profile Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Desktop Search Trigger (xl+) */}
            <button
              type="button"
              onClick={openGlobalSearch}
              className="hidden xl:inline-flex items-center gap-2 h-9 px-3 rounded-xl border bg-white/5 border-white/15 text-white/80 hover:text-white hover:bg-white/10 hover:border-[#7AE36A]/45 transition-colors whitespace-nowrap shrink-0"
              aria-label="جستجوی سریع (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-[#7AE36A] shrink-0" />
              <span className="text-xs font-medium text-white/75">جستجو...</span>
              <kbd
                dir="ltr"
                className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#053723] border border-[#7AE36A]/30 text-[10px] font-mono font-bold text-[#7AE36A]"
              >
                {isMac ? '⌘K' : 'Ctrl K'}
              </kbd>
            </button>

            {/* Icon-Only Search Trigger (< xl) */}
            <button
              type="button"
              onClick={openGlobalSearch}
              className="xl:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border bg-white/5 border-white/10 text-white/80 hover:text-[#7AE36A] hover:border-[#7AE36A]/35 transition-colors shrink-0"
              aria-label="جستجوی سریع"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Shopping Cart Trigger */}
            <Link
              href="/cart"
              aria-label={
                itemCount > 0
                  ? `سبد خرید (${itemCount.toLocaleString('fa-IR')} دوره)`
                  : 'سبد خرید'
              }
              className={`relative inline-flex items-center justify-center h-9 w-9 rounded-xl border transition-colors shrink-0 ${
                isActive('/cart') || isActive('/checkout')
                  ? 'bg-[#7AE36A]/15 border-[#7AE36A]/50 text-[#7AE36A]'
                  : 'bg-white/5 border-white/10 text-white/80 hover:text-[#7AE36A] hover:border-[#7AE36A]/35'
              }`}
            >
              <ShoppingCart className="h-4 w-4" />
              {itemCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7AE36A] text-[#042A1B] text-[10px] font-black flex items-center justify-center tabular-nums ring-2 ring-[#042A1B]"
                >
                  {itemCount > 9 ? '۹+' : itemCount.toLocaleString('fa-IR')}
                </span>
              )}
            </Link>

            {/* Notifications Bell (Authenticated Users Only) */}
            {isAuthenticated && user && <NotificationBell variant="dark" />}

            {/* Auth / Minimal Profile Dropdown */}
            {isAuthenticated && user ? (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label="منوی حساب کاربری"
                  className="inline-flex items-center gap-2 h-9 pl-2.5 pr-1.5 rounded-xl bg-[#053723] hover:bg-[#07442c] border border-[#7AE36A]/35 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {user.avatarUrl && !avatarFailed ? (
                    <img
                      src={user.avatarUrl}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="h-6 w-6 rounded-lg object-cover ring-1 ring-[#7AE36A]/40 shrink-0"
                    />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#7AE36A] text-[#042A1B] font-black text-xs shrink-0">
                      {avatarInitial}
                    </span>
                  )}
                  <span className="hidden sm:inline max-w-[110px] truncate">{displayName}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#7AE36A] transition-transform duration-200 ${
                      profileOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    aria-label="گزینه‌های حساب کاربری"
                    className="absolute left-0 top-full mt-2 w-56 rounded-2xl bg-white text-gray-900 shadow-2xl border border-gray-200 overflow-hidden z-50"
                  >
                    {/* Compact User Identity Header */}
                    <div className="bg-slate-50 px-3.5 py-3 border-b border-gray-100">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-gray-900 truncate">
                          {displayName}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                          {primaryRole}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-mono text-gray-500 text-right" dir="ltr">
                        {user.phoneMasked}
                      </p>
                    </div>

                    {/* Essential Account Actions Only */}
                    <div className="p-1.5 flex flex-col gap-0.5">
                      <Link
                        href="/account"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-gray-800 hover:bg-gray-50 hover:text-emerald-800 transition-colors"
                      >
                        <LayoutDashboard className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span>پنل کاربری</span>
                      </Link>

                      <Link
                        href="/account/notifications"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-gray-800 hover:bg-gray-50 hover:text-emerald-800 transition-colors"
                      >
                        <Bell className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span>اعلان‌های من</span>
                      </Link>

                      {hasAdmin && (
                        <Link
                          href="/admin"
                          role="menuitem"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                        >
                          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                          <span>پنل مدیریت</span>
                        </Link>
                      )}
                    </div>

                    {/* Logout Action */}
                    <div className="p-1.5 border-t border-gray-100">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-xl bg-[#7AE36A] text-[#042A1B] hover:bg-[#6acf5a] font-bold text-xs transition-all shadow-sm shadow-[#7AE36A]/20 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span>ورود / ثبت‌نام</span>
              </Link>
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

      {/* Mobile/Tablet Right-Side Slide-Out Drawer Backdrop (< lg only, rendered strictly while open) */}
      {drawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden fixed inset-0 z-[65] bg-slate-950/60 backdrop-blur-[2px] print:hidden"
        />
      )}

      {/* Mobile/Tablet Right-Side Slide-Out Navigation Drawer (< lg only) */}
      <aside
        id="public-right-drawer"
        aria-label="منوی موبایل صفحات"
        aria-hidden={!drawerOpen}
        className={`lg:hidden fixed inset-y-0 right-0 z-[70] w-[300px] sm:w-[320px] max-w-[86vw] bg-[#042A1B] text-white border-l border-[#7AE36A]/20 shadow-2xl flex flex-col transition-transform duration-200 ease-out print:hidden ${
          drawerOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Header */}
        <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <Link
            href="/"
            onClick={() => setDrawerOpen(false)}
            className="flex items-center shrink-0"
            aria-label="صفحه اصلی تکا"
          >
            <div className="relative w-24 h-7">
              <Image
                src="/images/logo-light.svg"
                alt="تکا"
                fill
                className="object-contain"
              />
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="بستن منو"
            className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-white/15 bg-white/5 text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 techa-dark-scrollbar">
          {/* Quick Search Trigger */}
          <button
            type="button"
            onClick={openGlobalSearch}
            className="w-full flex items-center justify-between gap-2 bg-[#053723] text-white/80 text-xs px-3.5 py-2.5 rounded-xl border border-[#7AE36A]/25 hover:border-[#7AE36A]/60 transition-colors text-right"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="h-4 w-4 text-[#7AE36A] shrink-0" />
              <span className="truncate">جستجو در دوره‌ها و درس‌ها...</span>
            </span>
          </button>

          {/* Minimal Collapsible User Profile Accordion inside Mobile Drawer */}
          <div className="rounded-xl border border-white/10 bg-[#053723]/70 overflow-hidden">
            {isAuthenticated && user ? (
              <>
                <button
                  type="button"
                  onClick={() => setDrawerProfileOpen((prev) => !prev)}
                  aria-expanded={drawerProfileOpen}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-3 text-right hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {user.avatarUrl && !avatarFailed ? (
                      <img
                        src={user.avatarUrl}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="h-9 w-9 rounded-xl object-cover ring-1 ring-[#7AE36A]/40 shrink-0"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7AE36A] text-[#042A1B] font-black text-sm shrink-0">
                        {avatarInitial}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{displayName}</p>
                      <p className="text-[11px] text-[#7AE36A]/85 truncate mt-0.5">
                        {primaryRole}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-[#7AE36A] shrink-0 transition-transform duration-200 ${
                      drawerProfileOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {drawerProfileOpen && (
                  <div className="border-t border-white/10 p-2 flex flex-col gap-1 bg-[#032115]/70">
                    <Link
                      href="/account"
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-white/90 hover:bg-white/10 transition-colors"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#7AE36A] shrink-0" />
                      <span>پنل کاربری</span>
                    </Link>
                    <Link
                      href="/account/notifications"
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-white/90 hover:bg-white/10 transition-colors"
                    >
                      <Bell className="h-4 w-4 text-[#7AE36A] shrink-0" />
                      <span>اعلان‌ها</span>
                    </Link>
                    {hasAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setDrawerOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-[#042A1B] bg-[#7AE36A] hover:bg-[#6acf5a] transition-colors"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>پنل مدیریت</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 hover:bg-rose-500/15 transition-colors disabled:opacity-50 text-right"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="p-3 space-y-2.5">
                <p className="text-xs text-white/75 leading-relaxed">
                  برای ذخیره پیشرفت دوره‌ها و حل تمرین‌ها وارد شوید.
                </p>
                <Link
                  href="/login"
                  onClick={() => setDrawerOpen(false)}
                  className="w-full flex items-center justify-center gap-2 bg-[#7AE36A] hover:bg-[#6acf5a] text-[#042A1B] py-2.5 rounded-xl font-bold text-xs transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  <span>ورود / ثبت‌نام</span>
                </Link>
              </div>
            )}
          </div>

          {/* Vertical Stacked Public Navigation Links */}
          <div className="space-y-1.5">
            <div className="px-2 text-[11px] font-semibold text-white/45">صفحات تکا</div>
            <nav aria-label="ناوبری موبایل" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#7AE36A]/15 text-[#7AE36A] border border-[#7AE36A]/30 font-bold'
                        : 'text-white/85 hover:bg-white/5 hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#7AE36A]' : 'text-white/55'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ChevronLeft
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[#7AE36A]' : 'text-white/30'
                      }`}
                    />
                  </Link>
                );
              })}

              <Link
                href="/cart"
                onClick={() => setDrawerOpen(false)}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  isActive('/cart') || isActive('/checkout')
                    ? 'bg-[#7AE36A]/15 text-[#7AE36A] border border-[#7AE36A]/30 font-bold'
                    : 'text-white/85 hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <ShoppingCart className="h-4 w-4 shrink-0 text-white/55" />
                  <span>سبد خرید</span>
                </span>
                {itemCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#7AE36A] text-[#042A1B] text-[10px] font-black tabular-nums">
                    {itemCount.toLocaleString('fa-IR')}
                  </span>
                )}
              </Link>
            </nav>
          </div>
        </div>

        {/* Drawer Support Footer */}
        <div className="px-4 py-3.5 border-t border-white/10 bg-[#032115] flex items-center justify-between text-white/70 text-xs shrink-0">
          <span>پشتیبانی آموزشی:</span>
          <a
            href="tel:02182800003"
            className="font-bold text-[#7AE36A] font-mono hover:underline"
            dir="ltr"
          >
            021-82800003
          </a>
        </div>
      </aside>
    </>
  );
}
