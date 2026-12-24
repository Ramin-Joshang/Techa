import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  ChevronLeft,
  Layers,
} from 'lucide-react';
import {
  getPublishedCourseDetail,
  getPublishedLessonDetail,
  getCourseOutline,
  getServerLessonUserState,
  isNotFoundError,
} from '../../../../lib/server';
import ContentBlocksRenderer from '../../../../components/docs/content/ContentBlocksRenderer';
import { extractLessonHeadings } from '../../../../components/docs/content/heading-utils';
import LessonTableOfContents from '../../../../components/docs/LessonTableOfContents';
import LessonWorkspaceClient from '../../../../components/docs/LessonWorkspaceClient';
import LessonLearningBar from '../../../../components/docs/LessonLearningBar';
import LessonExercisesSection from '../../../../components/docs/exercises/LessonExercisesSection';
import LessonExercisesQuickJump from '../../../../components/docs/exercises/LessonExercisesQuickJump';
import {
  LessonReadingProgress,
  CopyLessonLinkButton,
} from '../../../../components/docs/LessonReadingTools';
import ContentReportButton from '../../../../components/docs/ContentReportButton';
import LessonInterviewsStrip from '../../../../components/interviews/LessonInterviewsStrip';
import QaSectionWidget from '../../../../components/qa/QaSectionWidget';
import { formatPersianCount, formatReadingDuration } from '../../../../lib/format-duration';
import { buildPageMetadata, getSiteUrl } from '../../../../lib/seo';

interface LessonPageProps {
  params: Promise<{
    slug: string;
    lessonSlug: string;
  }>;
}

export async function generateMetadata({ params }: LessonPageProps) {
  const resolvedParams = await params;
  const courseSlug = resolvedParams?.slug || '';
  const lessonSlug = resolvedParams?.lessonSlug || '';

  if (!courseSlug || !lessonSlug) return { title: 'مستندات تکا' };

  try {
    const lesson = await getPublishedLessonDetail(courseSlug, lessonSlug);
    return buildPageMetadata({
      title: lesson.seo?.metaTitle || `${lesson.title} | مستندات تکا`,
      description:
        lesson.seo?.metaDescription ||
        `مطالعه درس «${lesson.title}» همراه با توضیحات ساختاریافته و مثال‌های تعاملی کدنویسی در پلتفرم تکا.`,
      path: `/docs/${courseSlug}/${lessonSlug}`,
      type: 'article',
    });
  } catch (err: unknown) {
    if (isNotFoundError(err)) {
      return { title: 'درس یافت نشد | تکا', robots: { index: false, follow: false } };
    }
    return { title: 'مستندات آموزشی | تکا' };
  }
}

export default async function LessonPage({ params }: LessonPageProps) {
  const resolvedParams = await params;
  const courseSlug = resolvedParams?.slug || '';
  const lessonSlug = resolvedParams?.lessonSlug || '';

  if (!courseSlug || !lessonSlug) {
    notFound();
  }

  let lesson;
  let outline;
  let courseIsFree = true;

  try {
    const [lessonRes, outlineRes, courseRes] = await Promise.all([
      getPublishedLessonDetail(courseSlug, lessonSlug),
      getCourseOutline(courseSlug),
      getPublishedCourseDetail(courseSlug).catch(() => null),
    ]);
    lesson = lessonRes;
    outline = outlineRes;
    courseIsFree = courseRes ? Boolean(courseRes.isFree) : true;
  } catch (err: unknown) {
    if (isNotFoundError(err)) {
      notFound();
    }
    throw err;
  }

  const { resolved: userStateResolved, userState: initialUserState } =
    await getServerLessonUserState(lesson.id);

  // Sequential lesson navigation & current chapter info
  const flatLessons: Array<{ title: string; slug: string; chapterTitle: string }> = [];
  if (outline?.chapters) {
    for (const chapter of outline.chapters) {
      if (chapter.lessons) {
        for (const l of chapter.lessons) {
          flatLessons.push({
            title: l.title,
            slug: l.slug,
            chapterTitle: chapter.title,
          });
        }
      }
    }
  }

  const currentIndex = flatLessons.findIndex((l) => l.slug === lessonSlug);
  const currentChapterTitle =
    currentIndex !== -1 ? flatLessons[currentIndex].chapterTitle : null;
  const prevLesson = currentIndex > 0 ? flatLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex !== -1 && currentIndex < flatLessons.length - 1
      ? flatLessons[currentIndex + 1]
      : null;
  const lessonNumber = currentIndex !== -1 ? currentIndex + 1 : lesson.order || 1;
  const totalLessons = flatLessons.length;
  const readingDurationText = formatReadingDuration(lesson.readingTimeMinutes);

  // Extract all h2 & h3 heading anchors consistently with ContentBlocksRenderer
  const headings = extractLessonHeadings(lesson.contentBlocks).filter(
    (h) => h.level === 2 || h.level === 3
  );

  const siteUrl = getSiteUrl();

  const techArticleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: lesson.title,
    description:
      lesson.seo?.metaDescription ||
      `درس ${lesson.title} از دوره ${outline?.course?.title || courseSlug} در مستندات تکا`,
    url: `${siteUrl}/docs/${courseSlug}/${lessonSlug}`,
    articleSection: outline?.course?.title,
    inLanguage: 'fa-IR',
    publisher: {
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
      { '@type': 'ListItem', position: 2, name: 'مستندات', item: `${siteUrl}/docs` },
      {
        '@type': 'ListItem',
        position: 3,
        name: outline?.course?.title || courseSlug,
        item: `${siteUrl}/docs/${courseSlug}`,
      },
      {
        '@type': 'ListItem',
        position: 4,
        name: lesson.title,
        item: `${siteUrl}/docs/${courseSlug}/${lessonSlug}`,
      },
    ],
  };

  return (
    <>
      <LessonReadingProgress />
      <LessonWorkspaceClient
        outline={outline}
        courseSlug={courseSlug}
        courseTitle={outline?.course?.title}
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        initialUserState={initialUserState}
        serverResolved={userStateResolved}
        headings={headings}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(techArticleJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
        />

        <article className="space-y-8">
          {/* Breadcrumbs */}
          <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <Link href="/" className="hover:text-emerald-700 transition-colors">
              صفحه اصلی
            </Link>
            <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            <Link href="/docs" className="hover:text-emerald-700 transition-colors">
              مستندات
            </Link>
            <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            <Link
              href={`/docs/${courseSlug}`}
              className="hover:text-emerald-700 transition-colors truncate max-w-[180px]"
            >
              {outline?.course?.title || courseSlug}
            </Link>
            <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-900 font-semibold truncate max-w-[200px] sm:max-w-xs">
              {lesson.title}
            </span>
          </nav>

          {/* Lesson Header */}
          <header className="space-y-4 pb-7 border-b border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {currentChapterTitle ? (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-800">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{currentChapterTitle}</span>
                </span>
              ) : (
                <span />
              )}

              {totalLessons > 0 && (
                <span className="text-xs font-bold text-slate-500 tabular-nums">
                  درس {formatPersianCount(lessonNumber)} از {formatPersianCount(totalLessons)}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-slate-950 tracking-tight leading-[1.25] text-balance">
              {lesson.title}
            </h1>

            {/* Reading Metadata & Quick Utilities */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 tabular-nums">
                <Link
                  href={`/docs/${courseSlug}`}
                  className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-bold transition-colors"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>نمای کلی دوره</span>
                </Link>

                {readingDurationText && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <span>{readingDurationText} مطالعه</span>
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <LessonExercisesQuickJump lessonId={lesson.id} />
                <ContentReportButton
                  courseId={lesson.courseId}
                  lessonId={lesson.id}
                  lessonTitle={lesson.title}
                  variant="inline"
                />
                <CopyLessonLinkButton />
              </div>
            </div>

            {/* Interactive Learning Actions (Purchase-gated completion + Free Bookmarks & Notes) */}
            <div className="pt-1">
              <LessonLearningBar variant="toolbar" />
            </div>

            {/* Inline Table of Contents for Mobile/Tablet/Laptop (< xl) */}
            <LessonTableOfContents headings={headings} variant="inline" />
          </header>

          {/* Main Content Blocks (14 Blocks including Secure Quiz) */}
          <section className="prose prose-slate max-w-none">
            <ContentBlocksRenderer
              blocks={lesson.contentBlocks}
              schemaVersion={lesson.contentSchemaVersion}
              courseSlug={courseSlug}
              lessonSlug={lessonSlug}
            />
          </section>

          {/* Lesson Practical Exercises & Interactive Workspace */}
          <LessonExercisesSection
            lessonId={lesson.id}
            courseSlug={courseSlug}
            lessonSlug={lessonSlug}
            courseTitle={outline?.course?.title}
          />

          {/* Bottom Lesson Completion & Engagement Strip */}
          <LessonLearningBar variant="footer" />

          {/* Related Technical Interview Questions */}
          <LessonInterviewsStrip lessonId={lesson.id} />

          {/* Quick 10-Second Content Feedback Card */}
          <ContentReportButton
            courseId={lesson.courseId}
            lessonId={lesson.id}
            lessonTitle={lesson.title}
            variant="card"
          />

          {/* Contextual Lesson Q&A */}
          <QaSectionWidget
            mode="lesson"
            courseId={lesson.courseId}
            courseSlug={courseSlug}
            courseTitle={outline?.course?.title || courseSlug}
            courseIsFree={courseIsFree}
            lessonId={lesson.id}
            lessonSlug={lessonSlug}
            lessonTitle={lesson.title}
          />

          {/* Sequential Prev / Next Lesson Navigation */}
          <footer className="pt-8 mt-4 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {prevLesson ? (
              <Link
                href={`/docs/${courseSlug}/${prevLesson.slug}`}
                className="group flex items-center gap-3.5 p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 transition-all text-right"
              >
                <ArrowRight className="h-5 w-5 text-slate-400 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all shrink-0" />
                <div className="space-y-1 min-w-0">
                  <span className="text-[11px] font-bold text-slate-400 block">
                    درس قبلی
                  </span>
                  <span className="text-sm font-extrabold text-slate-900 group-hover:text-emerald-950 transition-colors truncate block">
                    {prevLesson.title}
                  </span>
                </div>
              </Link>
            ) : (
              <Link
                href={`/docs/${courseSlug}`}
                className="group flex items-center gap-3.5 p-4 sm:p-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 hover:bg-slate-100/70 transition-colors text-right"
              >
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-slate-700 transition-colors shrink-0" />
                <div className="space-y-1 min-w-0">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    شروع دوره
                  </span>
                  <span className="text-xs font-bold text-slate-700 truncate block">
                    بازگشت به صفحه معرفی دوره
                  </span>
                </div>
              </Link>
            )}

            {nextLesson ? (
              <Link
                href={`/docs/${courseSlug}/${nextLesson.slug}`}
                className="group flex items-center justify-between gap-3.5 p-4 sm:p-5 rounded-2xl border border-emerald-700/10 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all text-right"
              >
                <div className="space-y-1 min-w-0">
                  <span className="text-[11px] font-bold text-emerald-100 block">
                    درس بعدی
                  </span>
                  <span className="text-sm font-extrabold text-white truncate block">
                    {nextLesson.title}
                  </span>
                </div>
                <ArrowLeft className="h-5 w-5 text-white group-hover:-translate-x-1 transition-transform shrink-0" />
              </Link>
            ) : (
              <Link
                href={`/docs/${courseSlug}`}
                className="group flex items-center justify-between gap-3.5 p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 hover:border-emerald-400 transition-colors text-right"
              >
                <div className="space-y-1 min-w-0">
                  <span className="text-[11px] font-bold text-emerald-700 block">
                    پایان سرفصل‌های دوره
                  </span>
                  <span className="text-sm font-extrabold text-emerald-950 truncate block">
                    مرور سرفصل‌ها و آزمون‌های دوره
                  </span>
                </div>
                <ArrowLeft className="h-4 w-4 text-emerald-700 group-hover:-translate-x-1 transition-transform shrink-0" />
              </Link>
            )}
          </footer>
        </article>
      </LessonWorkspaceClient>
    </>
  );
}
