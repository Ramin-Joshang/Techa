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
      className="relative bg-white py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* FAQ Header */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-600">
            <HelpCircle className="h-4 w-4 text-indigo-600" />
            <span>سوالات متداول</span>
          </div>
          <h2 className="mt-2.5 text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
            پاسخ شفاف به سوال‌هایی که قبل از شروع داری
          </h2>
        </div>

        {/* Crisp Bordered White Accordion */}
        <div className="mt-10 space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `landing-faq-panel-${idx}`;
            const buttonId = `landing-faq-btn-${idx}`;
            return (
              <div
                key={item.q}
                className={`overflow-hidden rounded-2xl border bg-white transition-all ${
                  isOpen
                    ? 'border-indigo-200 shadow-sm ring-1 ring-indigo-500/30'
                    : 'border-slate-200 hover:border-slate-300'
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
                  <span className="text-sm font-extrabold leading-6 text-slate-900">{item.q}</span>
                  <ChevronDown
                    className={`h-[18px] w-[18px] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="border-t border-slate-100 px-5 pb-5 pt-3.5 text-xs leading-relaxed text-slate-600 sm:px-6 sm:text-[13px]"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bright Editorial Final CTA Card (Strictly Light Mode) */}
        <div className="relative mt-16 overflow-hidden rounded-[32px] border border-slate-200/90 bg-gradient-to-br from-slate-50 via-white to-indigo-50/70 px-6 py-12 text-center shadow-xl shadow-slate-900/5 sm:px-10 sm:py-14">
          {/* Subtle top multi-accent gradient line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-indigo-500 via-sky-500 to-emerald-500"
          />

          {/* Faint geometric grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
              maskImage: 'radial-gradient(ellipse 75% 75% at 50% 50%, #000 35%, transparent 100%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 75% 75% at 50% 50%, #000 35%, transparent 100%)',
            }}
          />

          <div className="relative z-10 mx-auto max-w-2xl">
            <h2 className="text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
              مسیر حرفه‌ای خودت را امروز با یک قدم دقیق شروع کن
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              ظرف ۵ دقیقه سطح واقعی‌ات را بسنج، نقشه راه شخصی‌سازی‌شده بگیر و با کد تخفیف اختصاصی
              وارد اولین درس تعاملی شو.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={placementHref}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-700 sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                <span>شروع تعیین سطح رایگان</span>
              </Link>
              <Link
                href="/docs"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-7 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 sm:w-auto"
              >
                <span>مشاهده نقشه راه و دوره‌ها</span>
                <ArrowLeft className="h-4 w-4 text-slate-500" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
