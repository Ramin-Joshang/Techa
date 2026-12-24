import React from 'react';
import {
  Briefcase,
  ClipboardCheck,
  Code2,
  Compass,
  MessageSquareText,
} from 'lucide-react';

const JOURNEY_STEPS = [
  {
    step: '۰۱',
    icon: Compass,
    badgeClass: 'bg-blue-50 text-blue-600 border-blue-100',
    tagClass: 'text-blue-600',
    title: 'تعیین سطح و ترسیم مسیر',
    subtitle: 'نقطه شروع دقیق در ۵ دقیقه',
    description:
      'با آزمون هوشمند سطح فعلی تو سنجیده می‌شود، فازهای مناسب نمایش داده می‌شوند و کد تخفیف خوش‌آمدگویی فعال می‌شود.',
    tag: 'شروع هدفمند',
  },
  {
    step: '۰۲',
    icon: Code2,
    badgeClass: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    tagClass: 'text-indigo-600',
    title: 'یادگیری زنده و تمرین منتورمحور',
    subtitle: 'از مطالعه تا کدنویسی واقعی',
    description:
      'داخل هر درس کد را در سندباکس ایزوله اجرا کن و تمرین‌های ۴ سطحی را با تاریخچه نسخه و بازخورد منتور پیش ببر.',
    tag: 'مهارت عملی',
  },
  {
    step: '۰۳',
    icon: MessageSquareText,
    badgeClass: 'bg-amber-50 text-amber-600 border-amber-100',
    tagClass: 'text-amber-600',
    title: 'آزمون تحلیلی و رفع اشکال سریع',
    subtitle: 'تثبیت عمیق بدون نقطه کور',
    description:
      'کارنامه مبحث‌به‌مبحث نقاط ضعف را نشان می‌دهد و هر سوالی داشتی در سیستم پرسش و پاسخ یکپارچه پاسخ دقیق می‌گیری.',
    tag: 'تسلط کامل',
  },
  {
    step: '۰۴',
    icon: Briefcase,
    badgeClass: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    tagClass: 'text-emerald-600',
    title: 'بانک مصاحبه ۴ فازی و استخدام',
    subtitle: 'عبور مطمئن از مصاحبه فنی',
    description:
      'از غربالگری اولیه و تله‌های مصاحبه‌کننده تا کدنویسی زنده و شبیه‌ساز ارشد تمرین کن تا کاملاً Job-Ready شوی.',
    tag: 'ورود به بازار کار',
  },
];

export default function LandingJourneySteps() {
  return (
    <section
      aria-label="مسیر ۴ مرحله‌ای آموزش تا استخدام"
      className="relative border-y border-slate-200/70 bg-stone-50/70 py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-600">
            <ClipboardCheck className="h-4 w-4 text-indigo-600" />
            <span>چرخه یادگیری تا استخدام</span>
          </div>
          <h2 className="mt-2.5 text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
            از یادگیری تا استخدام، در ۴ گام شفاف
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
            هر بخش تکا دقیقاً طوری طراحی شده که مرحله بعد را تغذیه کند؛ هیچ حلقه‌ای از زنجیره تبدیل
            دانش به شغل گم نمی‌شود.
          </p>
        </div>

        <div className="relative mt-12">
          {/* Horizontal dashed connector line on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-12 hidden border-t-2 border-dashed border-slate-300/80 lg:block"
          />

          <div className="relative z-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {JOURNEY_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="group flex h-full flex-col rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-slate-900/5"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl border ${item.badgeClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-xl border px-2.5 py-1 font-mono text-xs font-black tabular-nums ${item.badgeClass}`}
                    >
                      {item.step}
                    </span>
                  </div>

                  <p className={`mt-5 text-[11px] font-bold ${item.tagClass}`}>{item.tag}</p>
                  <h3 className="mt-1.5 text-base font-extrabold leading-snug text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[11px] font-medium text-slate-500">{item.subtitle}</p>
                  <p className="mt-3 flex-1 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
