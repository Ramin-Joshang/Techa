import React from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Compass } from 'lucide-react';
import { getPublishedCourses } from '../../lib/server';
import DocCard from '../../components/docs/DocCard';
import LearningRoadmap from '../../components/roadmap/LearningRoadmap';
import { buildPageMetadata, getSiteUrl } from '../../lib/seo';

export const dynamic = 'force-dynamic';

export const metadata = buildPageMetadata({
  title: 'نقشه راه یادگیری و کارآموزی مهندسی وب | تکا',
  description:
    'مسیر گام‌به‌گام تبدیل شدن به مهندس نرم‌افزار وب در پلتفرم تکا؛ از HTML، CSS، JavaScript، Tailwind و React تا کارآموزی، استخدام و فریلنسری.',
  path: '/roadmap',
  keywords: ['نقشه راه برنامه‌نویسی', 'نقشه راه فرانت اند', 'کارآموزی وب', 'HTML', 'CSS', 'React'],
});

export default async function RoadmapPage() {
  let courses: Awaited<ReturnType<typeof getPublishedCourses>>['courses'] = [];
  try {
    const res = await getPublishedCourses({ limit: 24 });
    courses = res?.courses || [];
  } catch {
    courses = [];
  }

  const siteUrl = getSiteUrl();
  const roadmapJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'نقشه راه جامع مهندسی نرم‌افزار وب تکا',
    description:
      'مسیر ۷ مرحله‌ای یادگیری توسعه وب مدرن از HTML و CSS تا React، کارآموزی و ورود به بازار کار.',
    url: `${siteUrl}/roadmap`,
    inLanguage: 'fa-IR',
    step: [
      { '@type': 'HowToStep', position: 1, name: 'HTML5 و ساختار معنایی وب' },
      { '@type': 'HowToStep', position: 2, name: 'CSS3 و طراحی واکنش‌گرا' },
      { '@type': 'HowToStep', position: 3, name: 'JavaScript مدرن و تایپ‌اسکریپت' },
      { '@type': 'HowToStep', position: 4, name: 'Tailwind CSS و سیستم طراحی' },
      { '@type': 'HowToStep', position: 5, name: 'React 19 و معماری کامپوننت' },
      { '@type': 'HowToStep', position: 6, name: 'کارآموزی و پروژه تیمی واقعی' },
      { '@type': 'HowToStep', position: 7, name: 'استخدام حرفه‌ای و فریلنسری' },
    ],
  };

  return (
    <div className="w-full bg-slate-50 text-gray-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(roadmapJsonLd) }}
      />
      {/* Interactive 7-Stage Roadmap Hero */}
      <section className="bg-gradient-to-b from-indigo-50/60 via-white to-slate-50/80 text-slate-900 py-14 sm:py-16 border-b border-slate-200/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-4 max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700">
                <Compass className="h-4 w-4" />
                <span>مسیر ساختاریافته آموزش تا بازار کار</span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-slate-900 text-balance">
                نقشه راه جامع مهندسی نرم‌افزار وب
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                یادگیری بدون نقشه راه باعث سردرگمی میان ابزارهای پراکنده می‌شود. در تکا، مسیر یادگیری از مبانی وب تا پروژه‌های کارآموزی و بازار کار را در ۷ گام پیوسته و متصل به دوره‌های واقعی پلتفرم طراحی کرده‌ایم.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/docs?level=beginner"
                className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 text-white font-bold text-sm rounded-xl hover:bg-emerald-700 transition-colors shadow-sm"
              >
                <span>شروع از سطح مقدماتی</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 text-slate-900 font-semibold text-sm rounded-xl border border-slate-200 transition-colors shadow-sm"
              >
                <BookOpen className="h-4 w-4 text-indigo-600" />
                <span>مشاهده همه دوره‌ها</span>
              </Link>
            </div>
          </div>

          <LearningRoadmap courses={courses} />
        </div>
      </section>

      {/* Recommended Courses from Real Database */}
      {courses.length > 0 && (
        <section className="py-14 sm:py-16 bg-slate-50">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-gray-950">دوره‌های فعال در این مسیر</h2>
                <p className="text-sm text-gray-600 mt-1">
                  دوره‌های منتشرشده پلتفرم که هم‌اکنون می‌توانید مطالعه آن‌ها را آغاز کنید.
                </p>
              </div>
              <Link
                href="/docs"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800"
              >
                <span>مشاهده کاتالوگ کامل</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.slice(0, 6).map((course) => (
                <DocCard key={course.id} course={course} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
