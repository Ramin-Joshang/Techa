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
  CourseOutlineWithProgress,
  CourseProgressProvider,
} from '../../../components/docs/CourseProgressClient';
import CourseCoverMedia from '../../../components/docs/CourseCoverMedia';
import CoursePurchaseCard from '../../../components/docs/CoursePurchaseCard';
import CourseExercisesSummarySection from '../../../components/docs/exercises/CourseExercisesSummarySection';
import CourseExamsSummarySection from '../../../components/docs/exams/CourseExamsSummarySection';
import CourseInterviewsSummarySection from '../../../components/interviews/CourseInterviewsSummarySection';
import QaSectionWidget from '../../../components/qa/QaSectionWidget';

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
    <div className="w-full max-w-6xl mx-auto space-y-8">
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

      <CourseProgressProvider
        courseId={course.id}
        initialProgress={initialCourseProgress}
        serverResolved={progressResolved}
      >
        {/* Light Editorial Course Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-white text-slate-900 border border-slate-200/90 shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-emerald-100/45 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -right-24 h-72 w-72 rounded-full bg-indigo-100/40 blur-3xl"
          />

          <div className="relative p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Editorial Overview Column */}
            <div className="lg:col-span-7 xl:col-span-8 flex flex-col justify-between space-y-6 lg:py-2">
              <div className="space-y-4">
                {/* Unboxed Metadata Strip */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-600 font-medium tabular-nums">
                  <span className="text-indigo-600 font-extrabold">سطح {levelLabel}</span>

                  {course.stats?.totalChapters !== undefined && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{formatPersianCount(course.stats.totalChapters)} فصل</span>
                      </span>
                    </>
                  )}

                  {course.stats?.totalLessons !== undefined && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{formatPersianCount(course.stats.totalLessons)} درس</span>
                      </span>
                    </>
                  )}

                  {exercisesCount > 0 && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Code2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{formatPersianCount(exercisesCount)} تمرین</span>
                      </span>
                    </>
                  )}

                  {examsCount > 0 && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{formatPersianCount(examsCount)} آزمون</span>
                      </span>
                    </>
                  )}

                  {readingDurationText && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span>{readingDurationText} مطالعه</span>
                      </span>
                    </>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl lg:text-[36px] font-black text-slate-900 tracking-tight leading-[1.22] text-balance">
                  {course.title}
                </h1>

                <p className="text-sm sm:text-[15.5px] text-slate-600 leading-7 max-w-2xl">
                  {course.summary}
                </p>
              </div>

              {/* Quiet Secondary Hero Links (No Duplicate Primary CTA) */}
              <div className="space-y-4 pt-1">
                <CourseHeroPrimaryCta
                  courseSlug={courseSlug}
                  firstLessonSlug={firstLesson?.slug ?? null}
                />

                {publishedDate && (
                  <p className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500 tabular-nums">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>آخرین انتشار: {publishedDate}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Unified Course Cover + Action / Enrolled Progress Card */}
            <div
              id="course-purchase"
              className="lg:col-span-5 xl:col-span-4 rounded-2xl overflow-hidden bg-white border border-slate-200/90 shadow-lg shadow-slate-900/[0.06]"
            >
              <CourseCoverMedia
                title={course.title}
                slug={course.slug}
                coverStorageKey={course.coverStorageKey}
                icon={course.icon}
                className="h-44 sm:h-48 border-b border-slate-100"
              />

              <CoursePurchaseCard
                courseId={course.id}
                courseSlug={course.slug}
                courseTitle={course.title}
                price={course.price}
                discountPrice={course.discountPrice}
                isFree={course.isFree}
                firstLessonSlug={firstLesson?.slug ?? null}
                embedded
              />
            </div>
          </div>
        </section>

        {/* Course Description & Learning Fit (Airy Page-Level Sections, Zero Nested Box Clutter) */}
        {(course.description ||
          (course.prerequisites && course.prerequisites.length > 0) ||
          (course.targetAudience && course.targetAudience.length > 0)) && (
          <section className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-7">
            {course.description && (
              <div className="space-y-3">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight">
                  معرفی و اهداف دوره
                </h2>
                <div className="text-sm sm:text-[15px] text-slate-700 leading-8 whitespace-pre-line max-w-4xl">
                  {course.description}
                </div>
              </div>
            )}

            {(course.prerequisites?.length > 0 || course.targetAudience?.length > 0) && (
              <div
                className={`grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 ${
                  course.description ? 'pt-6 border-t border-slate-100' : ''
                }`}
              >
                {course.prerequisites && course.prerequisites.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>پیش‌نیازهای پیشنهادی</span>
                    </div>
                    <ul className="space-y-2.5 text-[13.5px] text-slate-600">
                      {course.prerequisites.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0 mt-2.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {course.targetAudience && course.targetAudience.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
                      <Users className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>این دوره مناسب چه کسانی است؟</span>
                    </div>
                    <ul className="space-y-2.5 text-[13.5px] text-slate-600">
                      {course.targetAudience.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0 mt-2.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Practical Exercises Summary */}
        <CourseExercisesSummarySection courseSlug={course.slug} courseTitle={course.title} />

        {/* Paid Chapter & Final Exams Summary */}
        <CourseExamsSummarySection courseSlug={course.slug} courseTitle={course.title} />

        {/* Technical Interview Questions Summary */}
        <CourseInterviewsSummarySection courseSlug={course.slug} courseTitle={course.title} />

        {/* Course Curriculum */}
        <section id="course-curriculum" className="scroll-mt-24 space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold text-slate-950 tracking-tight flex items-center gap-2">
              <Layers className="h-5 w-5 text-emerald-600" />
              <span>سرفصل‌ها و درس‌های دوره</span>
            </h2>
          </div>

          <CourseOutlineWithProgress
            courseSlug={courseSlug}
            chapters={safeChapters}
          />
        </section>

        {/* Unified Course Q&A (Pre-purchase & Accessible Lesson Questions) */}
        <QaSectionWidget
          mode="course"
          courseId={course.id}
          courseSlug={course.slug}
          courseTitle={course.title}
          courseIsFree={course.isFree}
        />

        {/* Topic Tags */}
        {course.tags && course.tags.length > 0 && (
          <footer className="pt-5 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 font-semibold">مباحث مرتبط:</span>
            {course.tags.map((tag) => (
              <Link
                key={tag}
                href={`/docs?tag=${encodeURIComponent(tag)}`}
                className="text-xs font-mono bg-white text-slate-700 px-2.5 py-1 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200/80 transition-colors"
                dir="ltr"
              >
                #{tag}
              </Link>
            ))}
          </footer>
        )}
      </CourseProgressProvider>
    </div>
  );
}
