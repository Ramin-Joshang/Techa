'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, HelpCircle, Sparkles } from 'lucide-react';
import type { PublicRoadmapListItemDto } from '@techa/shared';

interface LandingFaqAndCtaProps {
  flagshipRoadmap: PublicRoadmapListItemDto | null;
}

const FAQ_ITEMS = [
  {
    q: 'آیا برای شروع یادگیری در تکا نیاز به پیش‌زمینه برنامه‌نویسی دارم؟',
    a: 'خیر. اگر تازه‌کار هستی، در آزمون تعیین سطح گزینه شروع از صفر را انتخاب می‌کنی تا مسیر مناسب بدون فشار اضافی برایت چیده شود و کد تخفیف شروع دوره هم بلافاصله فعال شود.',
  },
  {
    q: 'تفاوت دوره‌های تکا با آموزش‌های ویدیویی معمولی چیست؟',
    a: 'در تکا به‌جای تماشای منفعل ویدیو، با سندباکس زنده داخل مرورگر کد می‌زنی، تمرین‌های ۴ سطحی با بازبینی منتور انجام می‌دهی، آزمون زمان‌دار با کارنامه مبحثی داری و مستقیماً به بانک سوالات مصاحبه متصل می‌شوی.',
  },
  {
    q: 'سیستم بازبینی منتور روی تمرین‌ها چطور کار می‌کند؟',
    a: 'پس از ارسال راه‌حل، منتور کد تو را بررسی می‌کند و نظر دقیق می‌نویسد. اگر نیاز به بهبود باشد نسخه جدید ارسال می‌کنی تا تاریخچه کامل پیشرفت و تایید نهایی استاد ثبت شود.',
  },
  {
    q: 'دسترسی به بانک مصاحبه فنی ۴ فازی برای چه کسانی باز است؟',
    a: 'فاز اول (غربالگری و مبانی) سوالات عمومی رایگان دارد. فازهای عمیق‌تر و کدنویسی زنده برای خریداران دوره‌های مرتبط باز می‌شوند و فاز شبیه‌ساز ارشد برای فارغ‌التحصیلان دوره یا دسترسی تاییدشده فعال است.',
  },
  {
    q: 'کد تخفیف خوش‌آمدگویی بعد از تعیین سطح کجا نمایش داده می‌شود؟',
    a: 'بلافاصله در صفحه نتیجه تعیین سطح نمایش داده می‌شود، در بخش اعلان‌های حساب کاربری هم ذخیره می‌شود و با یک کلیک می‌توانی آن را کپی یا مستقیم در تسویه‌حساب اعمال کنی.',
  },
];

export default function LandingFaqAndCta({ flagshipRoadmap }: LandingFaqAndCtaProps) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  const placementHref = flagshipRoadmap?.placementTest
    ? `/placement/${flagshipRoadmap.placementTest.slug}`
    : '/placement';

  return (
    <section
      aria-label="سوالات متداول و شروع یادگیری"
      className="relative overflow-hidden bg-gradient-to-b from-[#041f15] to-[#02120c] py-16 text-white sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* FAQ Header */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
            <HelpCircle className="h-4 w-4" />
            <span>سوالات متداول</span>
          </div>
          <h2 className="mt-2.5 text-balance text-2xl font-black text-white sm:text-4xl">
            پاسخ شفاف به سوال‌هایی که قبل از شروع داری
          </h2>
        </div>

        {/* Accessible Accordion */}
        <div className="mt-10 space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `landing-faq-panel-${idx}`;
            const buttonId = `landing-faq-btn-${idx}`;
            return (
              <div
                key={item.q}
                className={`overflow-hidden rounded-2xl border transition-colors ${
                  isOpen
                    ? 'border-[#7AE36A]/35 bg-white/[0.05]'
                    : 'border-white/10 bg-white/[0.025] hover:border-white/20'
                }`}
              >
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-right sm:px-6"
                >
                  <span className="text-sm font-extrabold leading-6 text-white">{item.q}</span>
                  <ChevronDown
                    className={`h-4.5 w-4.5 shrink-0 text-[#7AE36A] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="border-t border-white/8 px-5 pb-5 pt-3.5 text-xs leading-7 text-emerald-50/80 sm:px-6 sm:text-[13px]"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Final High-Converting CTA Band */}
        <div className="relative mt-16 overflow-hidden rounded-3xl border border-[#7AE36A]/30 bg-gradient-to-br from-[#073321] via-[#042417] to-[#02120c] px-6 py-12 text-center shadow-2xl sm:px-10 sm:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-[#7AE36A]/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-emerald-400/12 blur-3xl"
          />

          <div className="relative z-10 mx-auto max-w-2xl">
            <h2 className="text-balance text-2xl font-black leading-tight text-white sm:text-4xl">
              مسیر حرفه‌ای خودت را امروز با یک قدم دقیق شروع کن
            </h2>
            <p className="mt-4 text-sm leading-7 text-emerald-50/80 sm:text-[15px]">
              ظرف ۵ دقیقه سطح واقعی‌ات را بسنج، نقشه راه شخصی‌سازی‌شده بگیر و با کد تخفیف اختصاصی
              وارد اولین درس تعاملی شو.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={placementHref}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#7AE36A] px-7 py-3.5 text-sm font-black text-[#042A1B] shadow-[0_12px_32px_rgba(122,227,106,0.22)] transition-all hover:-translate-y-0.5 hover:bg-[#8bef7c] sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                <span>تعیین سطح رایگان</span>
              </Link>
              <Link
                href="/docs"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] px-7 py-3.5 text-sm font-bold text-white transition-colors hover:border-[#7AE36A]/50 hover:bg-white/[0.12] sm:w-auto"
              >
                <span>مشاهده دوره‌ها</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
