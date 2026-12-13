import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BookOpen,
  Clock,
  Layers,
  CheckCircle2,
  Users,
  ChevronLeft,
  Calendar,
  ClipboardCheck,
  Code2,
} from 'lucide-react';
import {
  getPublishedCourseDetail,
  getCourseOutline,
  getServerCourseProgress,
  isNotFoundError,
} from '../../../lib/server';
import { formatPersianCount, formatReadingDuration } from '../../../lib/format-duration';
import { buildPageMetadata, getSiteUrl } from '../../../lib/seo';
import {
  CourseHeroPrimaryCta,
  CourseHeroProgressBar,
  CourseOutlineWithProgress,
  CourseProgressProvider,
} from '../../../components/docs/CourseProgressClient';
import CourseCoverMedia from '../../../components/docs/CourseCoverMedia';
import CoursePurchaseCard from '../../../components/docs/CoursePurchaseCard';
import CourseExercisesSummarySection from '../../../components/docs/exercises/CourseExercisesSummarySection';
import CourseExamsSummarySection from '../../../components/docs/exams/CourseExamsSummarySection';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const courseSlug = resolvedParams?.slug || '';
  if (!courseSlug) return { title: 'مستندات تکا' };

  try {
    const course = await getPublishedCourseDetail(courseSlug);
    return buildPageMetadata({
      title: course.seo?.metaTitle || `${course.title} | مستندات تکا`,
      description: course.seo?.metaDescription || course.summary,
      path: `/docs/${course.slug}`,
      type: 'article',
      keywords: course.tags,
    });
  } catch (err: unknown) {
    if (isNotFoundError(err)) {
      return { title: 'دوره یافت نشد | تکا', robots: { index: false, follow: false } };
    }
    return { title: 'مستندات آموزشی | تکا' };
  }
}

interface CourseOverviewPageProps {
  params: Promise<{ slug: string }>;
}

const LEVEL_MAP: Record<string, string> = {
  beginner: 'مقدماتی',
  intermediate: 'متوسط',
  advanced: 'پیشرفته',
};

export default async function CourseOverviewPage({ params }: CourseOverviewPageProps) {
  const resolvedParams = await params;
  const courseSlug = resolvedParams?.slug || '';

  if (!courseSlug) {
    notFound();
  }

  let course;
  let outline;

  try {
    [course, outline] = await Promise.all([
      getPublishedCourseDetail(courseSlug),
      getCourseOutline(courseSlug),
    ]);
  } catch (err: unknown) {
    if (isNotFoundError(err)) {
      notFound();
    }
    throw err;
  }

  let progressResolved = false;
  let initialCourseProgress = null;
  try {
    const serverProgress = await getServerCourseProgress(course.id);
    progressResolved = serverProgress.resolved;
    initialCourseProgress = serverProgress.progress;
  } catch {
    progressResolved = false;
    initialCourseProgress = null;
  }

  const levelLabel = LEVEL_MAP[course.level] || course.level;
  const readingDurationText = formatReadingDuration(course.stats?.estimatedReadingTimeMinutes);
  const exercisesCount = course.exercisesCount ?? 0;
  const examsCount = course.examsCount ?? 0;

  const safeChapters = Array.isArray(outline?.chapters)
    ? outline.chapters.filter((ch): ch is NonNullable<typeof ch> => Boolean(ch))
    : [];

  // Find the first published lesson across any chapter
  const firstLesson = safeChapters
    .flatMap((ch) => (Array.isArray(ch.lessons) ? ch.lessons : []))
    .find((l) => Boolean(l?.slug));

  const parsedPublishedDate = course.publishedAt ? new Date(course.publishedAt) : null;
  const publishedDate =
    parsedPublishedDate && !Number.isNaN(parsedPublishedDate.getTime())
      ? new Intl.DateTimeFormat('fa-IR', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        }).format(parsedPublishedDate)
      : null;

  const siteUrl = getSiteUrl();

  const courseJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.summary,
    url: `${siteUrl}/docs/${courseSlug}`,
    inLanguage: 'fa-IR',
    provider: {
      '@type': 'Organization',
      name: 'TECHA',
      url: siteUrl,
    },
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'صفحه اصلی', item: `${siteUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'مستندات و دوره‌ها', item: `${siteUrl}/docs` },
      {
        '@type': 'ListItem',
        position: 3,
        name: course.title,
        item: `${siteUrl}/docs/${courseSlug}`,
      },
    ],
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* Breadcrumbs */}
      <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-emerald-700 transition-colors">
          صفحه اصلی
        </Link>
        <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
        <Link href="/docs" className="hover:text-emerald-700 transition-colors">
          مستندات و دوره‌ها
        </Link>
        <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
        <span className="text-slate-900 font-semibold truncate max-w-xs sm:max-w-md">
          {course.title}
        </span>
      </nav>

      {/* Course Hero Card */}
      <CourseProgressProvider
        courseId={course.id}
        initialProgress={initialCourseProgress}
        serverResolved={progressResolved}
      >
      <section className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs">
        <div className="bg-[#042A1B] text-white p-6 sm:p-8 lg:p-10 border-b border-[#7AE36A]/20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-8 space-y-5">
              {/* Unboxed Metadata Strip */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-white/80 font-medium tabular-nums">
                <span className="text-[#7AE36A] font-bold inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#7AE36A]" />
                  <span>سطح {levelLabel}</span>
                </span>

                {course.stats?.totalChapters !== undefined && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#7AE36A]" />
                      <span>{formatPersianCount(course.stats.totalChapters)} فصل</span>
                    </span>
                  </>
                )}

                {course.stats?.totalLessons !== undefined && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-[#7AE36A]" />
                      <span>{formatPersianCount(course.stats.totalLessons)} درس</span>
                    </span>
                  </>
                )}

                {exercisesCount > 0 && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Code2 className="h-3.5 w-3.5 text-[#7AE36A]" />
                      <span>{formatPersianCount(exercisesCount)} تمرین</span>
                    </span>
                  </>
                )}

                {examsCount > 0 && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1">
                      <ClipboardCheck className="h-3.5 w-3.5 text-[#7AE36A]" />
                      <span>{formatPersianCount(examsCount)} آزمون</span>
                    </span>
                  </>
                )}

                {readingDurationText ? (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#7AE36A]" />
                      <span>{readingDurationText} مطالعه</span>
                    </span>
                  </>
                ) : null}

                {publishedDate && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1 text-white/65">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>انتشار: {publishedDate}</span>
                    </span>
                  </>
                )}
              </div>

              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight text-balance">
                  {course.title}
                </h1>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-3xl">
                  {course.summary}
                </p>
              </div>

              {/* Primary Action CTA or Empty Lessons Guard */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <CourseHeroPrimaryCta
                  courseSlug={courseSlug}
                  firstLessonSlug={firstLesson?.slug ?? null}
                />

                <Link
                  href="/docs"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-3 text-xs sm:text-sm text-white font-semibold transition-colors"
                >
                  <span>بازگشت به فهرست دوره‌ها</span>
                </Link>
              </div>

              {/* Enrolled Student Course Progress Bar (silently hidden for non-enrolled users) */}
              <CourseHeroProgressBar courseSlug={courseSlug} />
            </div>

            {/* Course Visual Cover & Enrollment / Pricing Card */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl overflow-hidden border border-white/15 shadow-lg">
                <CourseCoverMedia
                  title={course.title}
                  slug={course.slug}
                  coverStorageKey={course.coverStorageKey}
                  icon={course.icon}
                  className="h-44 sm:h-48 lg:h-44"
                />
              </div>

              <div id="course-purchase">
                <CoursePurchaseCard
                  courseId={course.id}
                  courseSlug={course.slug}
                  courseTitle={course.title}
                  price={course.price}
                  discountPrice={course.discountPrice}
                  isFree={course.isFree}
                  firstLessonSlug={firstLesson?.slug ?? null}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Course Body Details */}
        <div className="p-6 sm:p-8 lg:p-10 space-y-8">
          {/* Course Detailed Description */}
          {course.description && (
            <section className="space-y-3">
              <h2 className="text-lg font-extrabold text-slate-950">معرفی و اهداف دوره</h2>
              <div className="text-sm sm:text-[15px] text-slate-700 leading-8 whitespace-pre-line bg-slate-50/80 p-5 rounded-2xl border border-slate-200/80 max-w-none">
                {course.description}
              </div>
            </section>
          )}

          {/* Prerequisites & Target Audience */}
          {(course.prerequisites?.length > 0 || course.targetAudience?.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {course.prerequisites && course.prerequisites.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>پیش‌نیازهای پیشنهادی</span>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-[13px] text-slate-600">
                    {course.prerequisites.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0 mt-2" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {course.targetAudience && course.targetAudience.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                    <Users className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>این دوره مناسب چه کسانی است؟</span>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-[13px] text-slate-600">
                    {course.targetAudience.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0 mt-2" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Practical Exercises Summary & Free Previews */}
          <CourseExercisesSummarySection courseSlug={course.slug} courseTitle={course.title} />

          {/* Paid Chapter & Final Exams Summary */}
          <CourseExamsSummarySection courseSlug={course.slug} courseTitle={course.title} />

          {/* Course Curriculum */}
          <section className="space-y-4 pt-2">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
              <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
                <Layers className="h-5 w-5 text-emerald-600" />
                <span>سرفصل‌ها و درس‌های دوره</span>
              </h2>
            </div>

            <CourseOutlineWithProgress
              courseSlug={courseSlug}
              chapters={safeChapters}
            />
          </section>

          {/* Tags */}
          {course.tags && course.tags.length > 0 && (
            <footer className="pt-6 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 font-semibold">مباحث مرتبط:</span>
              {course.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/docs?tag=${encodeURIComponent(tag)}`}
                  className="text-xs font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200/70 transition-colors"
                  dir="ltr"
                >
                  #{tag}
                </Link>
              ))}
            </footer>
          )}
        </div>
      </section>
      </CourseProgressProvider>
    </div>
  );
}
