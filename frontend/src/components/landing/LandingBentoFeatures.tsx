'use client';

import React from 'react';
import {
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileText,
  HelpCircle,
  Search,
  Timer,
} from 'lucide-react';
import LandingBentoMiniSandbox from './LandingBentoMiniSandbox';

function openGlobalSearch() {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true })
  );
}

const EXERCISE_TIERS = [
  { label: 'آسان', tone: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' },
  { label: 'متوسط', tone: 'border-sky-400/30 bg-sky-400/10 text-sky-200' },
  { label: 'سخت', tone: 'border-amber-400/30 bg-amber-400/10 text-amber-200' },
  { label: 'چالشی', tone: 'border-rose-400/30 bg-rose-400/10 text-rose-200' },
];

const EXAM_TOPICS = [
  { label: 'مبانی و منطق کد', pct: 95 },
  { label: 'مدیریت State و هوک‌ها', pct: 86 },
  { label: 'بهینه‌سازی عملکرد', pct: 82 },
];

const TRIPLE_TRACK = [
  { label: 'دروس', pct: 75 },
  { label: 'تمرین‌ها', pct: 60 },
  { label: 'آزمون‌ها', pct: 100 },
];

export default function LandingBentoFeatures() {
  return (
    <section
      aria-label="امکانات تعاملی اکوسیستم تکا"
      className="relative bg-[#03140d] py-16 text-white sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section heading */}
        <div className="max-w-2xl">
          <p className="text-xs font-bold text-[#7AE36A]">محیط یادگیری عملی</p>
          <h2 className="mt-2.5 text-balance text-2xl font-black leading-tight text-white sm:text-4xl">
            همه‌چیز برای یادگیری عمیق، در یک محیط یکپارچه
          </h2>
          <p className="mt-3 text-sm leading-7 text-emerald-50/75 sm:text-[15px]">
            به‌جای جابه‌جایی بین ویدیو، ادیتور و گروه‌های پراکنده، اینجا از نوشتن اولین خط کد تا بازبینی
            منتور و قبولی در آزمون کنار هم قرار گرفته است.
          </p>
        </div>

        {/* Asymmetric 12-Column Glassmorphism Bento Grid */}
        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1 (lg:col-span-7): Live Runnable Mini-Sandbox */}
          <div className="flex flex-col rounded-3xl border border-white/10 bg-gradient-to-br from-[#062418]/90 via-[#041a12]/90 to-[#020f0a]/95 p-5 shadow-xl backdrop-blur-md sm:p-6 lg:col-span-7">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
                  <Code2 className="h-4 w-4" />
                  <span>سندباکس زنده داخل درس</span>
                </div>
                <h3 className="mt-1.5 text-lg font-black text-white">
                  کد را همین‌جا ویرایش کن و اجرا را ببین
                </h3>
                <p className="mt-1 text-xs leading-6 text-emerald-100/70">
                  بدون نصب هیچ ابزاری؛ تمام کدها در محیط کاملاً ایزوله اجرا می‌شوند.
                </p>
              </div>
            </div>
            <div className="flex-1">
              <LandingBentoMiniSandbox />
            </div>
          </div>

          {/* Card 2 (lg:col-span-5): 4-Tier Exercises + Mentor Code Review */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-gradient-to-br from-[#062418]/90 to-[#02110b]/95 p-5 shadow-xl backdrop-blur-md sm:p-6 lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
                <ClipboardCheck className="h-4 w-4" />
                <span>تمرین ۴ سطحی + بررسی منتور</span>
              </div>
              <h3 className="mt-1.5 text-lg font-black text-white">
                تمرینی که فقط جواب نمی‌بینی، بازخورد واقعی می‌گیری
              </h3>
              <p className="mt-2 text-xs leading-6 text-emerald-100/70">
                هر فصل تمرین‌های درجه‌بندی‌شده دارد و کد تو توسط منتور با تاریخچه نسخه‌ها بررسی می‌شود.
              </p>

              {/* 4 Tier Chips */}
              <div className="mt-5 flex flex-wrap gap-2">
                {EXERCISE_TIERS.map((tier) => (
                  <span
                    key={tier.label}
                    className={`rounded-xl border px-3 py-1 text-[11px] font-bold ${tier.tone}`}
                  >
                    {tier.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Mini Mentor Code-Review Preview */}
            <div className="mt-6 rounded-2xl border border-[#7AE36A]/20 bg-black/35 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-white">تمرین: پیاده‌سازی Debounce Hook</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#7AE36A]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#7AE36A]">
                  <CheckCircle2 className="h-3 w-3" />
                  نسخه ۲ · تایید استاد
                </span>
              </div>
              <div className="mt-3 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-[11px] leading-6 text-emerald-100/80">
                پاک‌سازی <code dir="ltr" className="font-mono text-[#7AE36A]">clearTimeout</code> داخل{' '}
                <code dir="ltr" className="font-mono text-[#7AE36A]">useEffect</code> دقیق انجام شده.
                ساختار تمیز است و از نشت حافظه جلوگیری می‌کند.
              </div>
              <div className="mt-3 flex items-center justify-between text-[10px] text-emerald-100/55 tabular-nums">
                <span>نسخه ۱: نیاز به اصلاح</span>
                <span className="font-bold text-[#7AE36A]">نسخه ۲: تایید نهایی</span>
              </div>
            </div>
          </div>

          {/* Card 3 (lg:col-span-4): Timed Analytical Exam Mini Scorecard */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md transition-colors hover:border-[#7AE36A]/25 sm:p-6 lg:col-span-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
                <Timer className="h-4 w-4" />
                <span>آزمون زمان‌دار تحلیلی</span>
              </div>
              <h3 className="mt-1.5 text-base font-black text-white">کارنامه دقیق به تفکیک مبحث</h3>
              <p className="mt-1.5 text-xs leading-6 text-emerald-100/70">
                بعد از هر آزمون، دقیقاً می‌دانی در کدام مفاهیم قوی هستی و چه بخشی نیاز به مرور دارد.
              </p>
            </div>

            <div className="mt-5 rounded-2xl border border-white/10 bg-black/30 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-100/75">نتیجه آزمون فصل ۲</span>
                <span className="text-sm font-black text-[#7AE36A] tabular-nums">۸۸٪ قبول‌شده</span>
              </div>
              <div className="mt-3.5 space-y-2.5">
                {EXAM_TOPICS.map((topic) => (
                  <div key={topic.label}>
                    <div className="flex items-center justify-between text-[10px] text-emerald-100/70">
                      <span>{topic.label}</span>
                      <span className="font-bold text-white tabular-nums">{topic.pct}٪</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#7AE36A]"
                        style={{ width: `${topic.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 4 (lg:col-span-4): Free Logged-in Tools */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md transition-colors hover:border-[#7AE36A]/25 sm:p-6 lg:col-span-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
                <HelpCircle className="h-4 w-4" />
                <span>ابزارهای رایگان حساب کاربری</span>
              </div>
              <h3 className="mt-1.5 text-base font-black text-white">
                کوئیز، یادداشت شخصی و نشان‌گذاری
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-emerald-100/70">
                فقط با ثبت‌نام رایگان، روی هر درس نکته ثبت کن و مفاهیم کلیدی را برای مرور نگه دار.
              </p>
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-white/8 bg-black/30 px-3.5 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#7AE36A]/12 text-[#7AE36A]">
                  <HelpCircle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">کوئیز تعاملی داخل درس</p>
                  <p className="text-[10px] text-emerald-100/60">تثبیت فوری هر مبحث بعد از مطالعه</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-white/8 bg-black/30 px-3.5 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400/12 text-sky-300">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">یادداشت‌های شخصی همگام</p>
                  <p className="text-[10px] text-emerald-100/60">خلاصه‌نویسی اختصاصی کنار هر درس</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-white/8 bg-black/30 px-3.5 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300">
                  <Bookmark className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">نشان‌گذاری درس‌های مهم</p>
                  <p className="text-[10px] text-emerald-100/60">دسترسی سریع قبل از مصاحبه یا امتحان</p>
                </div>
              </div>
            </div>
          </div>

          {/* Card 5 (lg:col-span-4): Triple-Track Progress + Ctrl+K Quick Search */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md transition-colors hover:border-[#7AE36A]/25 sm:p-6 lg:col-span-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
                <Search className="h-4 w-4" />
                <span>رصد سه‌گانه پیشرفت و جستجوی فوری</span>
              </div>
              <h3 className="mt-1.5 text-base font-black text-white">
                تصویر واقعی از میزان تسلط تو
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-emerald-100/70">
                دروس، تمرین‌ها و آزمون‌ها جداگانه اندازه‌گیری می‌شوند تا پیشرفت ظاهری نداشته باشی.
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {/* Triple-track summary */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-black/30 p-3 text-center">
                {TRIPLE_TRACK.map((track) => (
                  <div key={track.label} className="rounded-xl bg-white/[0.03] px-2 py-2.5">
                    <p className="text-sm font-black text-[#7AE36A] tabular-nums">{track.pct}٪</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-emerald-100/75">
                      {track.label}
                    </p>
                  </div>
                ))}
              </div>

              {/* Interactive Ctrl+K keycap visual */}
              <button
                type="button"
                onClick={openGlobalSearch}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#7AE36A]/25 bg-[#7AE36A]/8 px-4 py-3 text-right transition-colors hover:border-[#7AE36A]/50 hover:bg-[#7AE36A]/14"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">جستجوی سراسری در کل تکا</p>
                  <p className="mt-0.5 text-[10px] text-emerald-100/70">
                    کلیک کن یا از صفحه‌کلید بزن
                  </p>
                </div>
                <span dir="ltr" className="inline-flex shrink-0 items-center gap-1 font-mono">
                  <kbd className="rounded-lg border border-white/20 bg-black/50 px-2 py-1 text-[10px] font-bold text-white shadow-inner">
                    Ctrl
                  </kbd>
                  <span className="text-xs text-white/40">+</span>
                  <kbd className="rounded-lg border border-[#7AE36A]/45 bg-[#7AE36A]/20 px-2 py-1 text-[10px] font-bold text-[#7AE36A] shadow-inner">
                    K
                  </kbd>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
