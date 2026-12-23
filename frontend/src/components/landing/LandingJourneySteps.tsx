import React from 'react';
import {
  ArrowLeft,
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
    title: 'تعیین سطح و ترسیم مسیر',
    subtitle: 'نقطه شروع دقیق در ۵ دقیقه',
    description:
      'با آزمون هوشمند سطح فعلی تو سنجیده می‌شود، فازهای مناسب نمایش داده می‌شوند و کد تخفیف خوش‌آمدگویی فعال می‌شود.',
    tag: 'شروع هدفمند',
  },
  {
    step: '۰۲',
    icon: Code2,
    title: 'یادگیری زنده و تمرین منتورمحور',
    subtitle: 'از مطالعه تا کدنویسی واقعی',
    description:
      'داخل هر درس کد را در سندباکس ایزوله اجرا کن و تمرین‌های ۴ سطحی را با تاریخچه نسخه و بازخورد منتور پیش ببر.',
    tag: 'مهارت عملی',
  },
  {
    step: '۰۳',
    icon: MessageSquareText,
    title: 'آزمون تحلیلی و رفع اشکال سریع',
    subtitle: 'تثبیت عمیق بدون نقطه کور',
    description:
      'کارنامه مبحث‌به‌مبحث نقاط ضعف را نشان می‌دهد و هر سوالی داشتی در سیستم پرسش و پاسخ یکپارچه پاسخ دقیق می‌گیری.',
    tag: 'تسلط کامل',
  },
  {
    step: '۰۴',
    icon: Briefcase,
    title: 'بانک مصاحبه ۴ فازی و آمادگی استخدام',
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
      className="relative overflow-hidden bg-gradient-to-b from-[#03140d] via-[#041d13] to-[#03140d] py-16 text-white sm:py-20 lg:py-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-64 w-[44rem] -translate-x-1/2 rounded-full bg-[#7AE36A]/6 blur-[110px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
            <ClipboardCheck className="h-4 w-4" />
            <span>چرخه یادگیری تا استخدام</span>
          </div>
          <h2 className="mt-2.5 text-balance text-2xl font-black leading-tight text-white sm:text-4xl">
            از اولین خط کد تا قبولی در مصاحبه، در ۴ گام شفاف
          </h2>
          <p className="mt-3 text-sm leading-7 text-emerald-50/75 sm:text-[15px]">
            هر بخش تکا دقیقاً طوری طراحی شده که مرحله بعد را تغذیه کند؛ هیچ حلقه‌ای از زنجیره تبدیل
            دانش به شغل گم نمی‌شود.
          </p>
        </div>

        <div className="relative mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {JOURNEY_STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="relative flex flex-col">
                <div className="group flex h-full flex-col rounded-3xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7AE36A]/35 hover:bg-white/[0.055]">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#7AE36A]/25 bg-[#7AE36A]/10 text-[#7AE36A]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-2xl font-black text-white/15 transition-colors group-hover:text-[#7AE36A]/40 tabular-nums">
                      {item.step}
                    </span>
                  </div>

                  <p className="mt-5 text-[11px] font-bold text-[#7AE36A]">{item.tag}</p>
                  <h3 className="mt-1.5 text-base font-black leading-snug text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[11px] font-semibold text-emerald-100/60">
                    {item.subtitle}
                  </p>
                  <p className="mt-3 flex-1 text-xs leading-6 text-emerald-50/75">
                    {item.description}
                  </p>
                </div>

                {/* Desktop directional connector toward next step in RTL */}
                {idx < JOURNEY_STEPS.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-3.5 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full border border-[#7AE36A]/25 bg-[#042115] p-1 text-[#7AE36A]/70 lg:flex"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
