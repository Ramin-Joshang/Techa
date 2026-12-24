'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Mail,
  MapPin,
  PhoneCall,
  Send,
} from 'lucide-react';

export default function Footer() {
  const pathname = usePathname();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  if (
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/account') ||
    pathname?.startsWith('/exercises') ||
    pathname?.startsWith('/exams/attempts')
  ) {
    return null;
  }

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email.trim() && email.includes('@')) {
      setSubscribed(true);
      setEmail('');
    }
  };

  return (
    <footer className="relative overflow-hidden border-t border-slate-200/80 bg-slate-50/90 pb-10 pt-16 text-slate-700 print:hidden">
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Crisp Light Newsletter Card */}
        <div className="relative mb-14 flex flex-col items-center justify-between gap-6 overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-9 lg:flex-row">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-500 via-teal-500 to-indigo-500"
          />

          <div className="max-w-xl text-center lg:text-right">
            <h3 className="mb-1 text-lg font-black text-slate-900 sm:text-2xl">
              عضویت در خبرنامه آموزشی تکا
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              از انتشار دوره‌های جدید، سوالات تازه بانک مصاحبه و به‌روزرسانی‌های نقشه راه مطلع شوید.
            </p>
          </div>

          <div className="w-full lg:w-auto">
            {subscribed ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-bold text-emerald-800 sm:text-sm">
                <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-emerald-600" />
                <span>با تشکر! عضویت شما با موفقیت ثبت شد.</span>
              </div>
            ) : (
              <form
                onSubmit={handleNewsletterSubmit}
                className="flex w-full max-w-full flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 sm:flex-row lg:w-[400px]"
              >
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  dir="ltr"
                  className="w-full bg-transparent px-3.5 py-2 text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 sm:w-auto sm:text-sm"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>عضویت</span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Main 4-Column Light Footer Grid */}
        <div className="grid grid-cols-1 gap-10 border-b border-slate-200/80 pb-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
          {/* Column 1: Brand & Mission */}
          <div className="space-y-4">
            <Link href="/" className="inline-block">
              <div className="relative h-10 w-36">
                <Image
                  src="/images/logo-dark.svg"
                  alt="تکا - سامانه آموزشی برنامه‌نویسی"
                  fill
                  className="object-contain"
                />
              </div>
            </Link>
            <p className="text-right text-xs leading-relaxed text-slate-600 sm:text-sm">
              اکوسیستم آموزش تا استخدام تکا؛ از اولین خط کد در سندباکس زنده تا بازخورد منتور،
              پرسش و پاسخ یکپارچه و قبولی در مصاحبه فنی.
            </p>
          </div>

          {/* Column 2: Education */}
          <div className="space-y-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              <span>مستندات و دوره‌ها</span>
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-600 sm:text-sm">
              <li>
                <Link href="/" className="transition-colors hover:text-emerald-700">
                  صفحه اصلی
                </Link>
              </li>
              <li>
                <Link href="/docs" className="transition-colors hover:text-emerald-700">
                  کاتالوگ کامل دوره‌ها
                </Link>
              </li>
              <li>
                <Link href="/roadmaps" className="transition-colors hover:text-emerald-700">
                  نقشه راه تخصصی
                </Link>
              </li>
              <li>
                <Link href="/placement" className="transition-colors hover:text-emerald-700">
                  آزمون تعیین سطح رایگان
                </Link>
              </li>
              <li>
                <Link href="/docs?level=beginner" className="transition-colors hover:text-emerald-700">
                  دوره‌های سطح مقدماتی
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Career & Community */}
          <div className="space-y-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <GraduationCap className="h-4 w-4 text-indigo-600" />
              <span>بازار کار و راهنما</span>
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-600 sm:text-sm">
              <li>
                <Link href="/interview-bank" className="transition-colors hover:text-emerald-700">
                  بانک سوالات مصاحبه
                </Link>
              </li>
              <li>
                <Link
                  href="/interview-bank/mock"
                  className="transition-colors hover:text-emerald-700"
                >
                  شبیه‌ساز مصاحبه
                </Link>
              </li>
              <li>
                <Link href="/qa" className="transition-colors hover:text-emerald-700">
                  پرسش و پاسخ یکپارچه
                </Link>
              </li>
              <li>
                <Link href="/about" className="transition-colors hover:text-emerald-700">
                  درباره آکادمی تکا
                </Link>
              </li>
              <li>
                <Link href="/faq" className="transition-colors hover:text-emerald-700">
                  پرسش‌های متداول
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact */}
          <div className="space-y-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <PhoneCall className="h-4 w-4 text-emerald-600" />
              <span>ارتباط با تکا</span>
            </h4>
            <ul className="space-y-3 text-xs text-slate-600 sm:text-sm">
              <li className="flex items-start gap-2.5">
                <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="block text-[11px] text-slate-400">شماره تماس ثابت:</span>
                  <a
                    href="tel:02182800003"
                    className="font-mono font-bold tracking-wider text-slate-900 transition-colors hover:text-emerald-700"
                    dir="ltr"
                  >
                    021-82800003
                  </a>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="block text-[11px] text-slate-400">پست الکترونیکی:</span>
                  <a
                    href="mailto:info@techa.ir"
                    className="font-mono font-semibold text-slate-900 transition-colors hover:text-emerald-700"
                  >
                    info@techa.ir
                  </a>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="block text-[11px] text-slate-400">آدرس:</span>
                  <span>تهران، خیابان آزادی، مجموعه دانشگاهی و شتابدهنده تکا</span>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="flex flex-col items-center justify-between gap-3 pt-8 text-xs text-slate-500 sm:flex-row">
          <p>
            تمامی حقوق مادی و معنوی این سامانه متعلق به{' '}
            <strong className="font-bold text-slate-800">تکا (TECHA)</strong> می‌باشد.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/contact" className="transition-colors hover:text-slate-800">
              تماس با ما
            </Link>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>استانداردهای مدرن وب</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
