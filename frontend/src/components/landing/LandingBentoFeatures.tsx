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
  { label: 'آسان', tone: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  { label: 'متوسط', tone: 'border-blue-200 bg-blue-50 text-blue-700' },
  { label: 'سخت', tone: 'border-amber-200 bg-amber-50 text-amber-700' },
  { label: 'چالشی', tone: 'border-violet-200 bg-violet-50 text-violet-700' },
];

const EXAM_TOPICS = [
  { label: 'مبانی و منطق کد', pct: 95, bar: 'bg-blue-600' },
  { label: 'مدیریت State و هوک‌ها', pct: 86, bar: 'bg-indigo-600' },
  { label: 'بهینه‌سازی عملکرد', pct: 82, bar: 'bg-violet-500' },
];

const TRIPLE_TRACK = [
  { label: 'دروس', pct: 75, bar: 'bg-blue-600', text: 'text-blue-700' },
  { label: 'تمرین‌ها', pct: 60, bar: 'bg-indigo-600', text: 'text-indigo-700' },
  { label: 'آزمون‌ها', pct: 100, bar: 'bg-emerald-600', text: 'text-emerald-700' },
];

export default function LandingBentoFeatures() {
  return (
    <section
      aria-label="امکانات تعاملی اکوسیستم تکا"
      className="relative bg-white py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="max-w-2xl">
          <p className="text-xs font-bold text-indigo-600">محیط یادگیری عملی</p>
          <h2 className="mt-2.5 text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
            همه‌چیز برای یادگیری عمیق، در یک محیط یکپارچه
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
            به‌جای جابه‌جایی بین ویدیو، ادیتور و گروه‌های پراکنده، اینجا از نوشتن اولین خط کد تا بازبینی
            منتور و قبولی در آزمون کنار هم قرار گرفته است.
          </p>
        </div>

        {/* Asymmetric 12-Column Light Bento Grid */}
        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1 (lg:col-span-7): Interactive Mini-Sandbox */}
          <div className="flex flex-col rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/5 sm:p-6 lg:col-span-7">
            <div className="mb-4">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600">
                <Code2 className="h-4 w-4" />
                <span>سندباکس زنده داخل درس</span>
              </div>
              <h3 className="mt-1.5 text-lg font-extrabold text-slate-900">
                کد را همین‌جا ویرایش کن و اجرا را ببین
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                بدون نصب هیچ ابزاری؛ تمام کدها در محیط کاملاً ایزوله اجرا می‌شوند.
              </p>
            </div>
            <div className="flex-1">
              <LandingBentoMiniSandbox />
            </div>
          </div>

          {/* Card 2 (lg:col-span-5): 4-Tier Exercises + Mentor Review */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/5 sm:p-6 lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                <span>تمرین ۴ سطحی + بررسی منتور</span>
              </div>
              <h3 className="mt-1.5 text-lg font-extrabold text-slate-900">
                تمرینی که فقط جواب نمی‌بینی، بازخورد واقعی می‌گیری
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                هر فصل تمرین‌های درجه‌بندی‌شده دارد و کد تو توسط منتور با تاریخچه نسخه‌ها بررسی می‌شود.
              </p>

              {/* 4 Distinct Tier Pills */}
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

            {/* White Mini Mentor Review Card */}
            <div className="mt-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">تمرین: پیاده‌سازی Debounce</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  تایید استاد
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                  بازخورد منتور
                </span>
                <span className="text-[10px] text-slate-500 tabular-nums">نسخه ۲</span>
              </div>
              <p className="mt-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                پاک‌سازی{' '}
                <code dir="ltr" className="rounded bg-white px-1 font-mono text-indigo-600">
                  clearTimeout
                </code>{' '}
                داخل{' '}
                <code dir="ltr" className="rounded bg-white px-1 font-mono text-indigo-600">
                  useEffect
                </code>{' '}
                دقیق انجام شده و از نشت حافظه جلوگیری می‌کند.
              </p>
              <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                <span>نسخه ۱: نیاز به اصلاح</span>
                <span className="font-bold text-emerald-700">نسخه ۲: تایید نهایی</span>
              </div>
            </div>
          </div>

          {/* Card 3 (lg:col-span-4): Analytical Exams with Score Ring */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/5 sm:p-6 lg:col-span-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-600">
                <Timer className="h-4 w-4" />
                <span>آزمون زمان‌دار تحلیلی</span>
              </div>
              <h3 className="mt-1.5 text-base font-extrabold text-slate-900">
                کارنامه دقیق به تفکیک مبحث
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                بعد از هر آزمون، دقیقاً می‌دانی در کدام مفاهیم قوی هستی و چه بخشی نیاز به مرور دارد.
              </p>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold text-slate-900">آزمون فصل ۲</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">نتیجه تحلیلی مبحث‌به‌مبحث</p>
                </div>
                {/* Clean SVG Score Ring */}
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                  <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                    <circle
                      cx="18"
                      cy="18"
                      r="15"
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15"
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray="83 100"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-black text-indigo-700 tabular-nums">
                    ۸۸٪
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {EXAM_TOPICS.map((topic) => (
                  <div key={topic.label}>
                    <div className="flex items-center justify-between text-[10px] text-slate-600">
                      <span>{topic.label}</span>
                      <span className="font-bold text-slate-900 tabular-nums">{topic.pct}٪</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${topic.bar}`}
                        style={{ width: `${topic.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 4 (lg:col-span-4): Free Learning Tools (Warm Amber Subtle Accents) */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/5 sm:p-6 lg:col-span-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-600">
                <HelpCircle className="h-4 w-4" />
                <span>ابزارهای رایگان حساب کاربری</span>
              </div>
              <h3 className="mt-1.5 text-base font-extrabold text-slate-900">
                کوئیز، یادداشت شخصی و نشان‌گذاری
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                فقط با ثبت‌نام رایگان، روی هر درس نکته ثبت کن و مفاهیم کلیدی را برای مرور نگه دار.
              </p>
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50/90 text-amber-600">
                  <HelpCircle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">کوئیز تعاملی داخل درس</p>
                  <p className="text-[10px] text-slate-500">تثبیت فوری هر مبحث بعد از مطالعه</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50/90 text-amber-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">یادداشت‌های شخصی همگام</p>
                  <p className="text-[10px] text-slate-500">خلاصه‌نویسی اختصاصی کنار هر درس</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50/90 text-amber-600">
                  <Bookmark className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">نشان‌گذاری درس‌های مهم</p>
                  <p className="text-[10px] text-slate-500">دسترسی سریع قبل از مصاحبه یا امتحان</p>
                </div>
              </div>
            </div>
          </div>

          {/* Card 5 (lg:col-span-4): Triple-Track Progress + Mechanical White Ctrl+K Keycaps */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/5 sm:p-6 lg:col-span-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                <Search className="h-4 w-4 text-indigo-600" />
                <span>رصد سه‌گانه پیشرفت و جستجو</span>
              </div>
              <h3 className="mt-1.5 text-base font-extrabold text-slate-900">
                تصویر واقعی از میزان تسلط تو
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                دروس، تمرین‌ها و آزمون‌ها جداگانه اندازه‌گیری می‌شوند تا پیشرفت واقعی را ببینی.
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {/* 3 Color-Coded Progress Bars */}
              <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
                {TRIPLE_TRACK.map((track) => (
                  <div key={track.label}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-700">{track.label}</span>
                      <span className={`font-black tabular-nums ${track.text}`}>{track.pct}٪</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${track.bar}`}
                        style={{ width: `${track.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Crisp Mechanical White Ctrl + K Keycaps */}
              <button
                type="button"
                onClick={openGlobalSearch}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-right shadow-sm transition-all hover:border-indigo-300 hover:shadow"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">جستجوی سراسری در کل تکا</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">کلیک کن یا از صفحه‌کلید بزن</p>
                </div>
                <span dir="ltr" className="inline-flex shrink-0 items-center gap-1 font-mono">
                  <kbd className="rounded-lg border border-slate-200 border-b-2 border-b-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-800 shadow-sm">
                    Ctrl
                  </kbd>
                  <span className="text-xs text-slate-400">+</span>
                  <kbd className="rounded-lg border border-slate-200 border-b-2 border-b-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-800 shadow-sm">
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
